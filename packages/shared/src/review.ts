import type PocketBase from 'pocketbase'
import { STOCK_CHOICES } from './constants'
import {
  approveStageInput,
  assetsDraftSchema,
  realEstateDraftSchema,
  socialDraftSchema,
  type AssetsDraft,
  type DraftStock,
  type RealEstateDraft,
  type ReviewGate,
  type SocialDraft,
  videoDraftSchema,
  type VideoDraft,
} from './schemas'
import { isKenBurnsVideoModel } from './models'
import { findStockCandidates, type StockCandidate } from './stock'

export class ReviewError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ReviewError'
  }
}

function toStock(row: StockCandidate): DraftStock {
  return {
    provider: row.provider,
    id: row.id,
    url: row.url,
    downloadUrl: row.downloadUrl,
    previewUrl: row.previewUrl,
    previewVideoUrl: row.previewVideoUrl,
    author: row.author,
    license: row.license,
  }
}

function usedStockIds(draft: AssetsDraft, exceptScene?: number) {
  return draft.scenes
    .map((scene, i) => (i === exceptScene ? '' : scene.stock?.id || ''))
    .filter(Boolean)
}

async function loadOwnedVideo(pb: PocketBase, accountId: string, videoId: string) {
  return pb.collection('videos').getFirstListItem(`id = "${videoId}" && account = "${accountId}"`)
}

async function loadAssetReview(pb: PocketBase, accountId: string, videoId: string) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  if (video.status !== 'awaiting_review' || video.review_gate !== 'assets') {
    throw new ReviewError('Este video no está en revisión de clips.')
  }
  const draft = assetsDraftSchema.parse(video.draft)
  const orientation = video.orientation as 'horizontal' | 'vertical'
  return { video, draft, orientation }
}

export async function refreshAssetsStock(
  draft: AssetsDraft,
  orientation: 'horizontal' | 'vertical',
  previous: AssetsDraft,
): Promise<AssetsDraft> {
  const out = structuredClone(draft)
  for (let i = 0; i < out.scenes.length; i++) {
    const scene = out.scenes[i]!
    const prevScene = previous.scenes[i]
    const queryChanged =
      !prevScene || prevScene.visualQuery.trim() !== scene.visualQuery.trim()
    if (!queryChanged && prevScene?.stock) {
      scene.stock = prevScene.stock
      scene.stockOptions = prevScene.stockOptions?.length
        ? prevScene.stockOptions
        : [prevScene.stock]
      continue
    }
    const found = await findStockCandidates(scene.visualQuery, orientation, {
      limit: STOCK_CHOICES,
      excludeIds: usedStockIds(out, i),
    })
    if (!found.length) throw new ReviewError(`Sin stock para "${scene.visualQuery}" en escena ${i + 1}`)
    const options = found.map(toStock)
    scene.stock = options[0]
    scene.stockOptions = options
  }
  return out
}

export async function pickSceneStock(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  sceneIndex: number,
  stockId: string,
) {
  const { video, draft } = await loadAssetReview(pb, accountId, videoId)
  const scene = draft.scenes[sceneIndex]
  if (!scene) throw new ReviewError('Escena inválida.')
  const options = scene.stockOptions?.length ? scene.stockOptions : scene.stock ? [scene.stock] : []
  const chosen = options.find((row) => row.id === stockId)
  if (!chosen) throw new ReviewError('Ese clip no está en las opciones de esta escena.')
  scene.stock = chosen
  if (!options.some((row) => row.id === chosen.id)) options.unshift(chosen)
  scene.stockOptions = options.slice(0, STOCK_CHOICES)
  await pb.collection('videos').update(video.id, { draft })
  return { video_id: video.id as string, scene: sceneIndex, stock_id: chosen.id }
}

export async function moreSceneStock(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  sceneIndex: number,
) {
  const { video, draft, orientation } = await loadAssetReview(pb, accountId, videoId)
  const scene = draft.scenes[sceneIndex]
  if (!scene) throw new ReviewError('Escena inválida.')
  const selected = scene.stock
  if (!selected) throw new ReviewError('Esta escena no tiene un clip elegido.')

  const exclude = new Set([
    ...usedStockIds(draft, sceneIndex),
    ...(scene.stockOptions ?? []).map((row) => row.id),
  ])
  const fresh = await findStockCandidates(scene.visualQuery, orientation, {
    limit: STOCK_CHOICES - 1,
    excludeIds: [...exclude],
  })
  if (!fresh.length) throw new ReviewError('No hay más clips para esta búsqueda.')

  const next = [selected, ...fresh.map(toStock)].filter(
    (row, i, arr) => arr.findIndex((item) => item.id === row.id) === i,
  )
  scene.stock = selected
  scene.stockOptions = next.slice(0, STOCK_CHOICES)
  await pb.collection('videos').update(video.id, { draft })
  return { video_id: video.id as string, scene: sceneIndex, stock_id: selected.id }
}

export async function updateVideoDraft(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  draftRaw: unknown,
  gate?: ReviewGate,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  if (video.status !== 'awaiting_review') {
    throw new ReviewError('Este video no está esperando revisión.')
  }
  const activeGate = (gate || video.review_gate || 'script') as ReviewGate
  if (video.review_gate !== activeGate) {
    throw new ReviewError(`Gate actual: ${video.review_gate || 'ninguno'}`)
  }

  if (activeGate === 'script' || activeGate === 'scene_images' || activeGate === 'motion') {
    const previous = videoDraftSchema.safeParse(video.draft)
    const parsed = videoDraftSchema.parse({
      ...(previous.success ? previous.data : {}),
      ...(draftRaw as object),
    }) as VideoDraft
    if (activeGate === 'scene_images') {
      // Si cambió el imagePrompt hay que regenerar: soltamos la imagen vieja.
      parsed.scenes = parsed.scenes.map((scene, i) => {
        const before = previous.success ? previous.data.scenes[i] : undefined
        const changed = (before?.imagePrompt || '').trim() !== (scene.imagePrompt || '').trim()
        if (!changed) return scene
        return { ...scene, imageUploadId: undefined, imageUrl: undefined, imagePath: undefined }
      })
    }
    await pb.collection('videos').update(video.id, {
      draft: parsed,
      summary: parsed.summary.slice(0, 4000),
      source_title: (parsed.sourceTitle || video.source_title || '').slice(0, 300),
      source_excerpt: (parsed.sourceExcerpt || video.source_excerpt || '').slice(0, 4000),
      ...(parsed.sourceUrl ? { source_url: parsed.sourceUrl } : {}),
      ...(parsed.prompt ? { prompt: parsed.prompt } : {}),
    })
    return { video_id: video.id as string, draft: parsed, review_gate: activeGate }
  }

  if (activeGate === 'photo_order' || activeGate === 'copy') {
    const parsed = realEstateDraftSchema.parse(draftRaw) as RealEstateDraft
    await pb.collection('videos').update(video.id, {
      draft: parsed,
      summary: (parsed.summary || '').slice(0, 4000),
      source_title: (parsed.title || '').slice(0, 300),
    })
    return { video_id: video.id as string, draft: parsed, review_gate: activeGate }
  }

  if (activeGate === 'layout') {
    const parsed = socialDraftSchema.parse(draftRaw) as SocialDraft
    await pb.collection('videos').update(video.id, {
      draft: parsed,
      summary: parsed.caption.slice(0, 4000),
      source_title: parsed.title.slice(0, 300),
    })
    return { video_id: video.id as string, draft: parsed, review_gate: 'layout' as const }
  }

  const parsed = assetsDraftSchema.parse(draftRaw) as AssetsDraft
  const orientation = video.orientation as 'horizontal' | 'vertical'
  const previous = assetsDraftSchema.parse(video.draft || parsed)
  const refreshed = await refreshAssetsStock(parsed, orientation, previous)

  await pb.collection('videos').update(video.id, {
    draft: refreshed,
    summary: refreshed.summary.slice(0, 4000),
  })

  return { video_id: video.id as string, draft: refreshed, review_gate: 'assets' as const }
}

async function loadGateVideo(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  gate: ReviewGate,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  if (video.status !== 'awaiting_review' || video.review_gate !== gate) {
    throw new ReviewError(`Este video no está en revisión de ${gate}.`)
  }
  return video
}

/** Reordena y reetiqueta las fotos de un proyecto real estate en gate=photo_order. */
export async function updateRealEstatePhotos(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  photos: { uploadId: string; label?: string; order?: number }[],
) {
  const video = await loadGateVideo(pb, accountId, videoId, 'photo_order')
  const draft = realEstateDraftSchema.parse(video.draft)
  const byId = new Map(draft.photos.map((photo) => [photo.uploadId, photo]))
  const next: RealEstateDraft['photos'] = []
  photos
    .map((row, i) => ({ ...row, order: row.order ?? i }))
    .sort((a, b) => a.order - b.order)
    .forEach((row, i) => {
      const existing = byId.get(row.uploadId)
      if (!existing) throw new ReviewError(`La foto ${row.uploadId} no está en este proyecto.`)
      next.push({ ...existing, label: row.label ?? existing.label, order: i })
      byId.delete(row.uploadId)
    })
  for (const leftover of byId.values()) {
    next.push({ ...leftover, order: next.length })
  }
  draft.photos = next
  await pb.collection('videos').update(video.id, { draft })
  for (const photo of next) {
    await pb
      .collection('uploads')
      .update(photo.uploadId, { sort_order: photo.order, label: photo.label })
      .catch(() => undefined)
  }
  return { video_id: video.id as string, photos: next }
}

/** Elige (y opcionalmente edita) una variante de copy en gate=copy. */
export async function selectCopyVariant(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  key: string,
  edits?: { title?: string; summary?: string; narration?: string },
) {
  const video = await loadGateVideo(pb, accountId, videoId, 'copy')
  const draft = realEstateDraftSchema.parse(video.draft)
  const variant = draft.copyVariants.find((row) => row.key === key)
  if (!variant) throw new ReviewError(`No existe la variante "${key}".`)
  if (edits?.title) variant.title = edits.title
  if (edits?.summary) variant.summary = edits.summary
  if (edits?.narration) variant.narration = edits.narration
  draft.selectedCopyKey = variant.key
  draft.title = variant.title
  draft.summary = variant.summary
  await pb.collection('videos').update(video.id, {
    draft,
    summary: variant.summary.slice(0, 4000),
    source_title: variant.title.slice(0, 300),
  })
  return { video_id: video.id as string, selected_copy_key: variant.key, draft }
}

export async function approveVideoStage(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  gate: ReviewGate = 'script',
) {
  approveStageInput.parse({ video_id: videoId, gate })
  const video = await loadOwnedVideo(pb, accountId, videoId)
  if (video.status !== 'awaiting_review') {
    throw new ReviewError('Este video no está esperando revisión.')
  }
  if (video.review_gate !== gate) {
    throw new ReviewError(`Se esperaba gate "${video.review_gate}", recibí "${gate}".`)
  }
  if (!video.draft) throw new ReviewError('Falta el borrador.')

  if (gate === 'assets') {
    const draft = assetsDraftSchema.parse(video.draft)
    for (let i = 0; i < draft.scenes.length; i++) {
      if (!draft.scenes[i]?.stock) {
        throw new ReviewError(`Falta clip de stock en escena ${i + 1}`)
      }
    }
  }
  if (gate === 'photo_order') {
    const draft = realEstateDraftSchema.parse(video.draft)
    if (!draft.photos.length) throw new ReviewError('Faltan fotos ordenadas.')
  }
  if (gate === 'copy') {
    const draft = realEstateDraftSchema.parse(video.draft)
    if (!draft.selectedCopyKey) throw new ReviewError('Elegí una variante de copy.')
  }
  if (gate === 'layout') {
    socialDraftSchema.parse(video.draft)
  }
  if (gate === 'motion') {
    const draft = videoDraftSchema.parse(video.draft)
    for (let i = 0; i < draft.scenes.length; i++) {
      if (!draft.scenes[i]?.motionPrompt?.trim()) {
        throw new ReviewError(`Falta la acción de animación en la escena ${i + 1}`)
      }
    }
  }

  const kind = String(video.kind || 'stock_video')
  let resumeFrom = resumeFromForGate(gate, kind)
  if (gate === 'scene_images') {
    const draft = videoDraftSchema.parse(video.draft)
    if (draft.scenes.some((scene) => !scene.imageUploadId)) resumeFrom = 'images_continue'
    else if (isKenBurnsVideoModel(String(video.video_model || ''))) resumeFrom = 'tts'
  }

  return requeueWaitingJob(pb, video.id as string, resumeFrom)
}

/** Suelta la still de una escena y reencola el job en gate=scene_images. */
export async function regenerateSceneImage(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  sceneIndex: number,
) {
  if (!Number.isInteger(sceneIndex) || sceneIndex < 0 || sceneIndex > 15) {
    throw new ReviewError('Escena inválida')
  }
  const video = await loadGateVideo(pb, accountId, videoId, 'scene_images')
  const draft = videoDraftSchema.parse(video.draft)
  const scene = draft.scenes[sceneIndex]
  if (!scene) throw new ReviewError(`No existe la escena ${sceneIndex + 1}`)
  draft.scenes[sceneIndex] = {
    ...scene,
    imageUploadId: undefined,
    imageUrl: undefined,
    imagePath: undefined,
    clipPath: undefined,
    clipUrl: undefined,
  }
  await pb.collection('videos').update(video.id, { draft })
  return requeueWaitingJob(pb, video.id as string, 'images')
}

/**
 * Reencola Seedance desde cero. Conserva guión, stills y motionPrompt;
 * solo suelta clipPath para volver a animar.
 */
export async function restartAiClipsStage(
  pb: PocketBase,
  accountId: string,
  videoId: string,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  if (String(video.kind || '') !== 'ai_video') {
    throw new ReviewError('Solo aplica a video IA.')
  }
  if (!video.draft) throw new ReviewError('Falta el borrador.')
  const draft = videoDraftSchema.parse(video.draft)
  if (draft.scenes.every((scene) => !scene.imageUploadId && !scene.imageUrl && !scene.imagePath)) {
    throw new ReviewError('Todavía no hay stills para animar.')
  }
  if (isKenBurnsVideoModel(String(video.video_model || ''))) {
    throw new ReviewError('Este proyecto usa solo paneo; no hay clips que regenerar.')
  }

  draft.scenes = draft.scenes.map((scene) => ({
    ...scene,
    clipPath: undefined,
    clipUrl: undefined,
  }))

  const jobs = await pb.collection('jobs').getList(1, 8, {
    filter: `video = "${videoId}"`,
    sort: '-created',
  })
  const job = jobs.items.find((row) =>
    ['waiting', 'pending', 'claimed', 'failed'].includes(String(row.status)),
  )
  if (!job) throw new ReviewError('No hay job para reencolar.')

  const payload = {
    ...((job.payload as Record<string, unknown>) || {}),
    resume_from: 'ai_clips',
    run_token: crypto.randomUUID(),
  }

  await pb.collection('videos').update(video.id, {
    draft,
    status: 'queued',
    stage: 'queued',
    review_gate: '',
    error: '',
  })
  await pb.collection('jobs').update(job.id, {
    status: 'pending',
    payload,
    error: '',
    run_after: new Date().toISOString(),
    attempts: 0,
    claimed_by: '',
  })

  return {
    video_id: video.id as string,
    job_id: job.id as string,
    resume_from: 'ai_clips' as const,
  }
}

async function requeueWaitingJob(pb: PocketBase, videoId: string, resumeFrom: string) {
  const jobs = await pb.collection('jobs').getList(1, 1, {
    filter: `video = "${videoId}" && status = "waiting"`,
    sort: '-created',
  })
  const job = jobs.items[0]
  if (!job) throw new ReviewError('No hay job en espera para este video.')

  const payload = {
    ...((job.payload as Record<string, unknown>) || {}),
    resume_from: resumeFrom,
  }

  await pb.collection('videos').update(videoId, {
    status: 'queued',
    stage: 'queued',
    review_gate: '',
    error: '',
  })
  await pb.collection('jobs').update(job.id, {
    status: 'pending',
    payload,
    error: '',
    run_after: new Date().toISOString(),
    attempts: 0,
    claimed_by: '',
  })

  return {
    video_id: videoId,
    job_id: job.id as string,
    status: 'pending' as const,
    stage: 'queued' as const,
    resume_from: resumeFrom,
  }
}

function resumeFromForGate(gate: ReviewGate, kind: string) {
  if (gate === 'script') {
    if (kind === 'ai_video') return 'images'
    return 'assets'
  }
  if (gate === 'assets') return 'tts'
  if (gate === 'photo_order') return 'copy'
  if (gate === 'copy') return 'tts'
  if (gate === 'layout') return 'render'
  if (gate === 'scene_images') {
    if (kind === 'ai_video') return 'motion'
    return 'tts'
  }
  if (gate === 'motion' || gate === 'clips') return 'ai_clips'
  return 'tts'
}
