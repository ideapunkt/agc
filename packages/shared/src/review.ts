import type PocketBase from 'pocketbase'
import { STOCK_CHOICES } from './constants'
import {
  approveStageInput,
  assetsDraftSchema,
  reopenStageInput,
  realEstateDraftSchema,
  realEstateZoneSchema,
  socialDraftSchema,
  type AssetsDraft,
  type DraftStock,
  type RealEstateDraft,
  type ReopenTarget,
  type ReviewGate,
  type SocialDraft,
  videoDraftSchema,
  type VideoDraft,
} from './schemas'
import {
  DEFAULT_VIDEO_MODEL_KEY,
  findVideoModel,
  isKenBurnsVideoModel,
  resolveAiVideoModel,
  sceneWantsMotion,
} from './models'
import { findStockCandidates, type StockCandidate } from './stock'
import { emptyProgress } from './progress'
import { parseCaptionLook, type CaptionLook } from './captions'
import { parseBumperLook } from './branding'
import { getBrandLogo, getBrandLogoById } from './logos'
import { findVideoLook, parseVideoLookKey } from './looks'
import { cleanRecordingDraft, recordingDraftSchema } from './recording'
import { realEstateTourDurationSec } from './duration'
import {
  assertTourCast,
  includedTourPhotos,
  tourNeedsVision,
} from './real-estate'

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

  if (activeGate === 'script' || activeGate === 'scene_images' || activeGate === 'motion' || activeGate === 'clips') {
    const previous = videoDraftSchema.safeParse(video.draft)
    const parsed = videoDraftSchema.parse({
      ...(previous.success ? previous.data : {}),
      ...(draftRaw as object),
    }) as VideoDraft
    if (activeGate === 'scene_images') {
      parsed.scenes = parsed.scenes.map((scene, i) => {
        const before = previous.success ? previous.data.scenes[i] : undefined
        const changed = (before?.imagePrompt || '').trim() !== (scene.imagePrompt || '').trim()
        if (!changed) return scene
        return {
          ...scene,
          imageUploadId: undefined,
          imageUrl: undefined,
          imagePath: undefined,
          clipPath: undefined,
          clipUrl: undefined,
          clipUploadId: undefined,
        }
      })
    }
    if (parsed.motionIntent === 'presenter' && previous.success && previous.data.presenter) {
      const choice = (draftRaw as { presenter?: { portraitUploadId?: string } })?.presenter?.portraitUploadId
      const options = previous.data.presenter.portraitOptions || []
      const picked = choice ? options.find((option) => option.uploadId === choice) : undefined
      parsed.presenter = {
        ...previous.data.presenter,
        ...parsed.presenter,
        person: parsed.presenter?.person?.trim() || previous.data.presenter.person,
        scenario: parsed.presenter?.scenario?.trim() || previous.data.presenter.scenario,
        portraitOptions: options,
        portraitRequest: undefined,
        ...(picked
          ? {
              portraitUploadId: picked.uploadId,
              portraitUrl: picked.url,
              portraitPath: undefined,
              avatarId: picked.avatarId || previous.data.presenter.avatarId,
            }
          : {
              portraitUploadId: previous.data.presenter.portraitUploadId,
              portraitUrl: previous.data.presenter.portraitUrl,
              portraitPath: previous.data.presenter.portraitPath,
              avatarId: previous.data.presenter.avatarId,
            }),
      }
    }
    if (parsed.motionIntent === 'presenter' && (activeGate === 'script' || activeGate === 'scene_images')) {
      const portraitChanged =
        previous.success &&
        (previous.data.presenter?.portraitUploadId || '') !== (parsed.presenter?.portraitUploadId || '')
      parsed.scenes = parsed.scenes.map((scene, i) => {
        const before = previous.success ? previous.data.scenes[i] : undefined
        const settingChanged = (before?.setting || '').trim() !== (scene.setting || '').trim()
        const actionChanged = (before?.action || '').trim() !== (scene.action || '').trim()
        const sourceChanged = (before?.visualSource || '') !== (scene.visualSource || '')
        if (portraitChanged && scene.visualSource === 'avatar') {
          return {
            ...scene,
            imageUploadId: undefined,
            imageUrl: undefined,
            imagePath: undefined,
            clipPath: undefined,
            clipUrl: undefined,
            clipUploadId: undefined,
          }
        }
        if (sourceChanged) {
          return {
            ...scene,
            imageUploadId: undefined,
            imageUrl: undefined,
            imagePath: undefined,
            clipPath: undefined,
            clipUrl: undefined,
            clipUploadId: undefined,
          }
        }
        if ((!settingChanged && !actionChanged) || scene.visualSource !== 'avatar') return scene
        return {
          ...scene,
          imageUploadId: undefined,
          imageUrl: undefined,
          imagePath: undefined,
          clipPath: undefined,
          clipUrl: undefined,
          clipUploadId: undefined,
        }
      })
    }
    if (activeGate === 'motion') {
      parsed.scenes = parsed.scenes.map((scene, i) => {
        const before = previous.success ? previous.data.scenes[i] : undefined
        const motionChanged = (before?.motionPrompt || '').trim() !== (scene.motionPrompt || '').trim()
        const modeChanged = (before?.motionMode || 'animate') !== (scene.motionMode || 'animate')
        if (!motionChanged && !modeChanged) return scene
        return { ...scene, clipPath: undefined, clipUrl: undefined, clipUploadId: undefined }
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

  if (activeGate === 'overlays') {
    const parsed = cleanRecordingDraft(recordingDraftSchema.parse(draftRaw))
    await pb.collection('videos').update(video.id, {
      draft: parsed,
      source_title: parsed.title.slice(0, 300),
    })
    return { video_id: video.id as string, draft: parsed, review_gate: 'overlays' as const }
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

/** Reordena, reetiqueta y cura el elenco de un proyecto real estate en gate=photo_order. */
function parseZone(value?: string) {
  const parsed = realEstateZoneSchema.safeParse(value)
  return parsed.success ? parsed.data : undefined
}

export async function updateRealEstatePhotos(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  photos: {
    uploadId: string
    label?: string
    order?: number
    visionNotes?: string
    included?: boolean
    zone?: string
  }[],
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
      next.push({
        ...existing,
        label: row.label ?? existing.label,
        visionNotes: row.visionNotes ?? existing.visionNotes,
        included: row.included ?? existing.included,
        zone: parseZone(row.zone) ?? existing.zone,
        order: i,
      })
      byId.delete(row.uploadId)
    })
  for (const leftover of byId.values()) {
    next.push({ ...leftover, order: next.length })
  }
  try {
    assertTourCast(next)
  } catch (err) {
    throw new ReviewError(err instanceof Error ? err.message : 'Elenco inválido.')
  }
  draft.photos = next
  draft.targetDurationSec = realEstateTourDurationSec(
    includedTourPhotos(next).length,
    video.bumper as string | undefined,
  )
  await pb.collection('videos').update(video.id, {
    draft,
    duration_sec: draft.targetDurationSec,
  })
  for (const photo of next) {
    await pb
      .collection('uploads')
      .update(photo.uploadId, {
        sort_order: photo.order,
        label: photo.label,
        vision_notes: photo.visionNotes,
      })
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
  edits?: {
    title?: string
    summary?: string
    narration?: string
    /** Locución de la escena de zona; vacía la quita del video. */
    areaNarration?: string
    scenes?: { narration: string; onScreenTitle?: string; photoUploadId?: string }[]
  },
) {
  const video = await loadGateVideo(pb, accountId, videoId, 'copy')
  const draft = realEstateDraftSchema.parse(video.draft)
  const variant = draft.copyVariants.find((row) => row.key === key)
  if (!variant) throw new ReviewError(`No existe la variante "${key}".`)
  if (edits?.title) variant.title = edits.title
  if (edits?.summary) variant.summary = edits.summary
  if (edits?.scenes) {
    variant.scenes = edits.scenes.map((scene) => ({
      narration: scene.narration,
      onScreenTitle: scene.onScreenTitle || '',
      photoUploadId: scene.photoUploadId,
    }))
    variant.narration = variant.scenes
      .map((scene) => scene.narration.trim())
      .filter(Boolean)
      .join(' ')
  } else if (edits?.narration) {
    variant.narration = edits.narration
  }
  if (draft.area && edits?.areaNarration !== undefined) draft.area.narration = edits.areaNarration.trim()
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
  opts?: { video_model?: string },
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
    try {
      assertTourCast(draft.photos)
    } catch (err) {
      throw new ReviewError(err instanceof Error ? err.message : 'Elenco inválido.')
    }
  }
  if (gate === 'copy') {
    const draft = realEstateDraftSchema.parse(video.draft)
    if (!draft.selectedCopyKey) throw new ReviewError('Elegí una variante de copy.')
  }
  if (gate === 'layout') {
    socialDraftSchema.parse(video.draft)
  }
  if (gate === 'overlays') {
    recordingDraftSchema.parse(video.draft)
  }
  if (gate === 'motion') {
    const draft = videoDraftSchema.parse(video.draft)
    for (let i = 0; i < draft.scenes.length; i++) {
      const scene = draft.scenes[i]!
      if (sceneWantsMotion(scene, video.video_model) && !scene.motionPrompt?.trim()) {
        throw new ReviewError(`Falta el movimiento de la escena ${i + 1}`)
      }
    }
  }
  if (gate === 'clips') {
    const draft = videoDraftSchema.parse(video.draft)
    for (let i = 0; i < draft.scenes.length; i++) {
      if (!draft.scenes[i]?.narration?.trim()) {
        throw new ReviewError(`Falta la locución de la escena ${i + 1}`)
      }
    }
  }

  const kind = String(video.kind || 'stock_video')
  let resumeFrom = resumeFromForGate(gate, kind, video.draft)
  let videoModelPatch: string | undefined
  if (gate === 'scene_images') {
    const draft = videoDraftSchema.parse(video.draft)
    if (draft.motionIntent === 'presenter') {
      resumeFrom = 'tts'
    } else if (draft.scenes.some((scene) => !scene.imageUploadId)) resumeFrom = 'images_continue'
    else if (!draft.scenes.some((scene) => sceneWantsMotion(scene, video.video_model))) {
      resumeFrom = 'ai_clips'
    }
  }
  if (gate === 'motion') {
    const draft = videoDraftSchema.parse(video.draft)
    const chosen = (opts?.video_model || '').trim()
    if (chosen) {
      videoModelPatch = resolveAiVideoModel({ motion: 'animate', video_model: chosen })
    }
    const model = videoModelPatch || String(video.video_model || '')
    const wants = draft.scenes.some((scene) => sceneWantsMotion(scene, model))
    if (!wants) resumeFrom = 'ai_clips'
    else if (isKenBurnsVideoModel(model)) {
      videoModelPatch = DEFAULT_VIDEO_MODEL_KEY
    }
  }

  return requeueWaitingJob(pb, video.id as string, resumeFrom, {
    ...(videoModelPatch ? { video_model: videoModelPatch } : {}),
  })
}

/** Suelta la still de una escena y reencola el job en gate=scene_images. */
/** Pide otra cara del presentador y deja el job pausado otra vez en el plan. */
export async function requestPortraitVariant(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  model: string,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  if (
    video.status !== 'awaiting_review' ||
    (video.review_gate !== 'script' && video.review_gate !== 'scene_images')
  ) {
    throw new ReviewError('La cara solo se puede cambiar en el plan o en las imágenes.')
  }
  const draft = videoDraftSchema.parse(video.draft)
  if (draft.motionIntent !== 'presenter' || !draft.presenter) {
    throw new ReviewError('Este video no tiene presentador.')
  }
  const options = draft.presenter.portraitOptions || []
  if (options.length >= 6) throw new ReviewError('Ya hay 6 caras. Elegí una.')
  const key = model.trim()
  if (!key) throw new ReviewError('Elegí un modelo de imagen.')
  draft.presenter.portraitRequest = { model: key }
  await pb.collection('videos').update(video.id, { draft })
  return requeueWaitingJob(pb, video.id as string, 'portrait')
}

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
    clipUploadId: undefined,
  }
  await pb.collection('videos').update(video.id, { draft })
  return requeueWaitingJob(pb, video.id as string, 'images')
}

/**
 * Pide reescribir una sola escena del guión de un video 100 % Remotion (gate=script).
 * El worker la regenera con el LLM y vuelve a pausar en el guión; el resto queda igual.
 */
export async function regenerateMotionScene(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  sceneIndex: number,
  hint?: string,
) {
  const video = await loadGateVideo(pb, accountId, videoId, 'script')
  const draft = videoDraftSchema.parse(video.draft)
  if (!Number.isInteger(sceneIndex) || sceneIndex < 0 || sceneIndex >= draft.scenes.length) {
    throw new ReviewError('Escena inválida')
  }
  // Las escenas de video de stock (sin tipo) también se reescriben; las de IA o presentador no.
  if (!draft.scenes[sceneIndex]!.type && (video.kind !== 'stock_video' || isPresenterDraft(draft))) {
    throw new ReviewError('Solo se pueden regenerar escenas de videos 100 % Remotion o de stock.')
  }
  return requeueWaitingJob(pb, video.id as string, 'scene', undefined, {
    regen_scene: sceneIndex,
    regen_hint: (hint || '').trim().slice(0, 300),
  })
}

const PROCESSING_STATUSES = new Set([
  'queued',
  'fetch',
  'script',
  'assets',
  'photos',
  'copy',
  'layout',
  'images',
  'ai_clips',
  'tts',
  'render',
])

const REVIEW_TARGETS = new Set<ReopenTarget>([
  'script',
  'assets',
  'photo_order',
  'copy',
  'layout',
  'scene_images',
  'motion',
])

const TARGETS_BY_KIND: Record<string, ReopenTarget[]> = {
  ai_video: ['script', 'scene_images', 'motion', 'ai_clips', 'tts'],
  stock_video: ['script', 'assets', 'tts'],
  real_estate: ['photo_order', 'copy', 'tts'],
  social_post: ['layout', 'render'],
}

export function reopenTargetsForKind(kind: string): ReopenTarget[] {
  return TARGETS_BY_KIND[kind] || TARGETS_BY_KIND.stock_video!
}

function isPresenterDraft(draft?: unknown) {
  return Boolean(draft && typeof draft === 'object' && (draft as { motionIntent?: string }).motionIntent === 'presenter')
}

function hasStills(draft: VideoDraft) {
  return draft.scenes.some((scene) => scene.imageUploadId || scene.imageUrl || scene.imagePath)
}

export function isProductionActive(status: string) {
  return PROCESSING_STATUSES.has(status)
}

/**
 * Reabre un proyecto listo, fallido, en revisión o trabado en producción
 * y lo deja en una etapa anterior. Un render colgado se interrumpe (nuevo run_token).
 */
export async function reopenVideoStage(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  raw: unknown,
) {
  const parsed = reopenStageInput.safeParse({
    ...(typeof raw === 'object' && raw ? raw : {}),
    video_id: videoId,
  })
  if (!parsed.success) {
    throw new ReviewError('Etapa inválida para reabrir.')
  }
  const input = parsed.data
  const video = await loadOwnedVideo(pb, accountId, videoId)
  const kind = String(video.kind || 'stock_video')
  const status = String(video.status || '')
  if (!video.draft) throw new ReviewError('Falta el borrador.')
  if (
    !['ready', 'failed', 'awaiting_review'].includes(status) &&
    !PROCESSING_STATUSES.has(status)
  ) {
    throw new ReviewError('Este proyecto no se puede reabrir ahora.')
  }

  const allowed = reopenTargetsForKind(kind)
  let target = input.target
  if (target === 'render' && kind !== 'social_post') target = 'tts'
  if (target === 'tts' && kind === 'social_post') target = 'render'
  if (!allowed.includes(target)) {
    throw new ReviewError(`Este proyecto no tiene la etapa "${input.target}".`)
  }

  const job = await loadLatestJob(pb, videoId)
  const clipRetry = target === 'ai_clips' && Boolean(input.clip_retry)
  const payloadPatch: Record<string, unknown> = {
    run_token: crypto.randomUUID(),
    clip_retry: clipRetry,
  }
  const videoPatch: Record<string, unknown> = {
    error: '',
    ...(clipRetry ? {} : { mode: 'guided' }),
    progress: {
      ...emptyProgress(),
      message: 'Reencolado',
      lines: [
        {
          t: new Date().toISOString(),
          text: 'reopen · consola limpia · no se reanuda el encode anterior',
        },
      ],
    },
  }

  if (kind === 'ai_video') {
    const draft = videoDraftSchema.parse(video.draft)
    if (target === 'scene_images' && !draft.scenes.length) {
      throw new ReviewError('No hay escenas para revisar.')
    }
    if ((target === 'motion' || target === 'ai_clips') && draft.motionIntent === 'presenter') {
      if (target === 'ai_clips' && input.clip_retry) target = 'tts'
      else throw new ReviewError('Este video es presentador y stock. Reabrí Imágenes o Voz.')
    }
    if ((target === 'motion' || target === 'ai_clips') && !hasStills(draft)) {
      throw new ReviewError('Todavía no hay stills. Reabrí Guión o Imágenes primero.')
    }

    if (target === 'motion' || target === 'ai_clips') {
      const nextModel = resolveAiVideoModel({
        motion: 'animate',
        video_model: input.video_model || String(video.video_model || ''),
      })
      videoPatch.video_model = nextModel
      payloadPatch.video_model = nextModel
      payloadPatch.motion = 'animate'
      draft.motionIntent = 'animate'
      draft.scenes = draft.scenes.map((scene) => ({
        ...scene,
        motionMode: scene.motionMode || 'animate',
      }))
    }

    if (target === 'motion' && input.refresh_motion) {
      draft.scenes = draft.scenes.map((scene) => ({
        ...scene,
        motionPrompt: undefined,
        clipPath: undefined,
        clipUrl: undefined,
        clipUploadId: undefined,
      }))
    }
    if (target === 'ai_clips' && input.rerun_all_clips) {
      draft.scenes = draft.scenes.map((scene) => ({
        ...scene,
        clipPath: undefined,
        clipUrl: undefined,
        clipUploadId: undefined,
      }))
    }
    videoPatch.draft = draft
    if (clipRetry && target === 'ai_clips') {
      const modelKey = String(videoPatch.video_model || video.video_model || '')
      const modelLabel = findVideoModel(modelKey).label
      videoPatch.progress = {
        ...emptyProgress(),
        phase: 'ai_clips',
        percent: 36,
        message: `Reintentando clips con ${modelLabel}`,
        lines: [
          {
            t: new Date().toISOString(),
            text: `clip_retry · ${modelKey} · guión y stills se conservan`,
          },
        ],
      }
    }

    const writeMotionFirst =
      target === 'motion' &&
      (Boolean(input.refresh_motion) ||
        draft.scenes.some(
          (scene) =>
            sceneWantsMotion(scene, videoPatch.video_model || video.video_model) &&
            !scene.motionPrompt?.trim(),
        ))
    if (writeMotionFirst) {
      videoPatch.status = 'queued'
      videoPatch.stage = 'queued'
      videoPatch.review_gate = ''
      payloadPatch.resume_from = 'motion'
      await pb.collection('videos').update(video.id, videoPatch)
      await pb.collection('jobs').update(job.id, {
        status: 'pending',
        payload: { ...((job.payload as Record<string, unknown>) || {}), ...payloadPatch },
        error: '',
        run_after: new Date().toISOString(),
        attempts: 0,
        claimed_by: '',
      })
      return {
        video_id: video.id as string,
        job_id: job.id as string,
        target,
        status: 'queued' as const,
        resume_from: 'motion' as const,
      }
    }
  }

  if (REVIEW_TARGETS.has(target)) {
    videoPatch.status = 'awaiting_review'
    videoPatch.stage = 'awaiting_review'
    videoPatch.review_gate = target
    payloadPatch.resume_from = resumeFromForGate(target as ReviewGate, kind, video.draft)
    await pb.collection('videos').update(video.id, videoPatch)
    await pb.collection('jobs').update(job.id, {
      status: 'waiting',
      payload: { ...((job.payload as Record<string, unknown>) || {}), ...payloadPatch },
      error: '',
      attempts: 0,
      claimed_by: '',
    })
    return {
      video_id: video.id as string,
      job_id: job.id as string,
      target,
      status: 'awaiting_review' as const,
      review_gate: target,
    }
  }

  const resumeFrom = target === 'ai_clips' ? 'ai_clips' : kind === 'social_post' ? 'render' : 'tts'
  const presenterVoice = resumeFrom === 'tts' && kind === 'ai_video' && isPresenterDraft(video.draft)
  videoPatch.status = resumeFrom === 'ai_clips' ? 'ai_clips' : presenterVoice ? 'tts' : 'queued'
  videoPatch.stage = resumeFrom === 'ai_clips' ? 'ai_clips' : presenterVoice ? 'tts' : 'queued'
  if (presenterVoice) {
    videoPatch.progress = {
      ...emptyProgress(),
      phase: 'tts',
      percent: 40,
      message: 'Reintentando la voz y el avatar',
      lines: [
        {
          t: new Date().toISOString(),
          text: 'presenter · voz y avatar · fotos y stock se conservan',
        },
      ],
    }
  }
  videoPatch.review_gate = ''
  payloadPatch.resume_from = resumeFrom
  await pb.collection('videos').update(video.id, videoPatch)
  await pb.collection('jobs').update(job.id, {
    status: 'pending',
    payload: { ...((job.payload as Record<string, unknown>) || {}), ...payloadPatch },
    error: '',
    run_after: new Date().toISOString(),
    attempts: 0,
    claimed_by: '',
  })
  return {
    video_id: video.id as string,
    job_id: job.id as string,
    target,
    status: 'queued' as const,
    resume_from: resumeFrom,
  }
}

/** Reencola Seedance desde cero. Conserva guión, stills y motionPrompt. */
export async function restartAiClipsStage(
  pb: PocketBase,
  accountId: string,
  videoId: string,
) {
  return reopenVideoStage(pb, accountId, videoId, { target: 'ai_clips' })
}

async function loadLatestJob(pb: PocketBase, videoId: string) {
  const jobs = await pb.collection('jobs').getList(1, 1, {
    filter: `video = "${videoId}"`,
    sort: '-created',
  })
  const job = jobs.items[0]
  if (!job) throw new ReviewError('No hay job para este video.')
  return job
}

async function requeueWaitingJob(
  pb: PocketBase,
  videoId: string,
  resumeFrom: string,
  videoFields?: { video_model?: string },
  extraPayload?: Record<string, unknown>,
) {
  const jobs = await pb.collection('jobs').getList(1, 1, {
    filter: `video = "${videoId}" && status = "waiting"`,
    sort: '-created',
  })
  const job = jobs.items[0]
  if (!job) throw new ReviewError('No hay job en espera para este video.')

  const payload = {
    ...((job.payload as Record<string, unknown>) || {}),
    resume_from: resumeFrom,
    ...(videoFields?.video_model ? { video_model: videoFields.video_model } : {}),
    ...(extraPayload || {}),
  }

  await pb.collection('videos').update(videoId, {
    status: 'queued',
    stage: 'queued',
    review_gate: '',
    error: '',
    progress: {
      ...emptyProgress(),
      message: 'Reencolado',
      lines: [
        {
          t: new Date().toISOString(),
          text: 'reopen · consola limpia · no se reanuda el encode anterior',
        },
      ],
    },
    ...(videoFields?.video_model ? { video_model: videoFields.video_model } : {}),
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

function resumeFromForGate(gate: ReviewGate, kind: string, draft?: unknown) {
  if (gate === 'script') {
    if (kind === 'ai_video') return 'images'
    return 'assets'
  }
  if (gate === 'assets') return 'tts'
  if (gate === 'photo_order') {
    const parsed = realEstateDraftSchema.safeParse(draft)
    if (parsed.success && tourNeedsVision(parsed.data.photos)) return 'photos'
    return 'copy'
  }
  if (gate === 'copy') return 'tts'
  if (gate === 'layout' || gate === 'overlays') return 'render'
  if (gate === 'scene_images') {
    if (kind === 'ai_video' && isPresenterDraft(draft)) return 'tts'
    if (kind === 'ai_video') return 'motion'
    return 'tts'
  }
  if (gate === 'motion') return 'ai_clips'
  if (gate === 'clips') return 'tts'
  return 'tts'
}

/** Sin SRT no se puede requemar: hay que retomar la producción que sí genera voz y subtítulos. */
export function resumeWithoutCaptionMaster(video: object) {
  const row = video as { kind?: unknown; draft?: unknown }
  const kind = String(row.kind || 'stock_video')
  const draft =
    row.draft && typeof row.draft === 'object' ? (row.draft as Record<string, unknown>) : null
  const scenes = Array.isArray(draft?.scenes) ? draft.scenes : []
  if (kind === 'ai_video') {
    if (!scenes.length) return 'start' as const
    if (draft?.motionIntent === 'presenter') {
      const ready = scenes.every((scene) => {
        if (!scene || typeof scene !== 'object') return false
        const row = scene as {
          visualSource?: unknown
          clipUploadId?: unknown
          clipPath?: unknown
          imageUploadId?: unknown
          imagePath?: unknown
        }
        if (row.visualSource === 'stock') return Boolean(row.clipUploadId || row.clipPath)
        return Boolean(row.imageUploadId || row.imagePath)
      })
      return ready ? ('tts' as const) : ('images' as const)
    }
    const hasImages = scenes.every((scene) => {
      if (!scene || typeof scene !== 'object') return false
      const row = scene as { imageUploadId?: unknown; imagePath?: unknown }
      return Boolean(row.imageUploadId || row.imagePath)
    })
    return hasImages ? ('tts' as const) : ('images' as const)
  }
  if (kind === 'real_estate') return draft ? ('tts' as const) : ('start' as const)
  if (!scenes.length) return 'start' as const
  const hasStock = scenes.every((scene) => {
    if (!scene || typeof scene !== 'object') return false
    const stock = (scene as { stock?: { id?: unknown } }).stock
    return Boolean(stock?.id)
  })
  return hasStock ? ('tts' as const) : ('assets' as const)
}

export async function applyCaptionLook(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  lookRaw: unknown,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  const kind = String(video.kind || 'stock_video')
  if (kind === 'social_post') {
    throw new ReviewError('Los posts no llevan subtítulos de locución.')
  }
  const look = parseCaptionLook(lookRaw)
  const status = String(video.status || '')
  if (PROCESSING_STATUSES.has(status)) {
    throw new ReviewError('Esperá a que termine el montaje para cambiar los subtítulos.')
  }

  const draft =
    video.draft && typeof video.draft === 'object'
      ? { ...(video.draft as Record<string, unknown>), captionLook: look }
      : { captionLook: look }
  const job = await loadLatestJob(pb, videoId)
  const payload: Record<string, unknown> = {
    ...((job.payload as Record<string, unknown>) || {}),
    captionLook: look,
  }

  if (status === 'awaiting_review') {
    await pb.collection('videos').update(video.id, { draft })
    await pb.collection('jobs').update(job.id, { payload })
    return { video_id: video.id as string, queued: false as const, restyle: false as const, captionLook: look }
  }

  if (status !== 'ready' && status !== 'failed') {
    throw new ReviewError('Este video no se puede reajustar ahora.')
  }

  const restyle = Boolean(String(video.srt || ''))
  const resumeFrom = restyle ? 'captions' : resumeWithoutCaptionMaster(video)
  payload.resume_from = resumeFrom
  await pb.collection('videos').update(video.id, {
    draft,
    status: 'queued',
    stage: 'queued',
    review_gate: '',
    error: '',
    progress: {
      ...emptyProgress(),
      message: restyle ? 'Requemando subtítulos' : 'Retomando producción',
      lines: [
        {
          t: new Date().toISOString(),
          text: restyle
            ? `captions · ${look.font} · ${look.sizePct}% · ${look.placement}`
            : `sin srt · ${resumeFrom} · ${look.font} · ${look.sizePct}% · ${look.placement}`,
        },
      ],
    },
  })
  await pb.collection('jobs').update(job.id, {
    status: 'pending',
    payload,
    error: '',
    run_after: new Date().toISOString(),
    attempts: 0,
    claimed_by: '',
  })
  return { video_id: video.id as string, queued: true as const, restyle, captionLook: look }
}

export async function applyBumperLook(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  lookRaw: unknown,
  logoRaw?: string,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  const kind = String(video.kind || 'stock_video')
  if (kind === 'social_post') {
    throw new ReviewError('Los posts no llevan cortinillas de video.')
  }
  const look = parseBumperLook(lookRaw)
  let logoKey: string | undefined
  if (logoRaw !== undefined) {
    const raw = logoRaw.trim()
    if (!raw) {
      logoKey = ''
    } else {
      const found =
        (await getBrandLogo(pb, accountId, raw)) || (await getBrandLogoById(pb, accountId, raw))
      if (!found) throw new ReviewError(`No existe el logo "${raw}" en tu catálogo.`)
      logoKey = found.key
    }
  }
  const status = String(video.status || '')
  if (PROCESSING_STATUSES.has(status)) {
    throw new ReviewError('Esperá a que termine el montaje para cambiar las cortinillas.')
  }

  const draft =
    video.draft && typeof video.draft === 'object'
      ? { ...(video.draft as Record<string, unknown>), bumperLook: look }
      : { bumperLook: look }
  const job = await loadLatestJob(pb, videoId)
  const payload: Record<string, unknown> = {
    ...((job.payload as Record<string, unknown>) || {}),
    bumperLook: look,
  }
  if (logoKey !== undefined) payload.logo_key = logoKey

  if (status === 'awaiting_review') {
    await pb.collection('videos').update(video.id, {
      draft,
      ...(logoKey !== undefined ? { logo_key: logoKey } : {}),
    })
    await pb.collection('jobs').update(job.id, { payload })
    return { video_id: video.id as string, queued: false as const, bumperLook: look }
  }

  throw new ReviewError(
    'Las cortinillas se arman antes del render. Reabrí la producción en montaje para aplicar un look nuevo.',
  )
}

export async function applyVideoLook(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  lookRaw: unknown,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  const kind = String(video.kind || 'stock_video')
  if (kind !== 'stock_video') {
    throw new ReviewError('El look editorial aplica a videos con stock.')
  }
  const look = findVideoLook(typeof lookRaw === 'string' ? lookRaw : parseVideoLookKey(lookRaw))
  const status = String(video.status || '')
  if (PROCESSING_STATUSES.has(status)) {
    throw new ReviewError('Esperá a que termine el montaje para cambiar el look.')
  }

  const draft =
    video.draft && typeof video.draft === 'object'
      ? { ...(video.draft as Record<string, unknown>), videoLook: look.key }
      : { videoLook: look.key }
  const job = await loadLatestJob(pb, videoId)
  const payload: Record<string, unknown> = {
    ...((job.payload as Record<string, unknown>) || {}),
    videoLook: look.key,
  }

  if (status === 'awaiting_review') {
    await pb.collection('videos').update(video.id, { draft })
    await pb.collection('jobs').update(job.id, { payload })
    return { video_id: video.id as string, queued: false as const, videoLook: look.key }
  }

  throw new ReviewError(
    'El look se aplica antes del render. Reabrí la producción en montaje para cambiarlo.',
  )
}

async function loadLatestJobOrNull(pb: PocketBase, videoId: string) {
  const jobs = await pb.collection('jobs').getList(1, 1, {
    filter: `video = "${videoId}"`,
    sort: '-created',
  })
  return jobs.items[0] || null
}

function withCancelToken(payload: unknown) {
  return {
    ...((payload as Record<string, unknown>) || {}),
    run_token: crypto.randomUUID(),
    cancelled: true,
  }
}

/**
 * Corta un job en curso: marca el video failed, invalida run_token para que
 * el worker aborte el fetch y no reencole.
 */
export async function stopVideoProduction(
  pb: PocketBase,
  accountId: string,
  videoId: string,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  const status = String(video.status || '')
  if (status === 'ready') {
    throw new ReviewError('Este proyecto ya está listo. Reabrí una etapa o borralo.')
  }
  const job = await loadLatestJobOrNull(pb, videoId)
  const now = new Date().toISOString()
  await pb.collection('videos').update(video.id, {
    status: 'failed',
    stage: 'failed',
    review_gate: '',
    error: 'Producción detenida',
    progress: {
      ...emptyProgress(),
      phase: 'failed',
      percent: 0,
      etaSec: null,
      startedAt: now,
      updatedAt: now,
      message: 'Producción detenida',
      lines: [{ t: now, text: 'stop · job cortado · el worker suelta el slot' }],
    },
  })
  if (job) {
    await pb.collection('jobs').update(job.id, {
      status: 'failed',
      payload: withCancelToken(job.payload),
      error: 'Producción detenida',
      claimed_by: '',
      run_after: now,
    })
  }
  return { video_id: video.id as string, status: 'failed' as const }
}

/** Detiene si hace falta y borra el proyecto (jobs y uploads en cascada). */
export async function deleteVideoProject(
  pb: PocketBase,
  accountId: string,
  videoId: string,
) {
  const video = await loadOwnedVideo(pb, accountId, videoId)
  const job = await loadLatestJobOrNull(pb, videoId)
  if (job && ['pending', 'claimed', 'waiting'].includes(String(job.status))) {
    await pb.collection('jobs').update(job.id, {
      status: 'failed',
      payload: withCancelToken(job.payload),
      error: 'Proyecto borrado',
      claimed_by: '',
    })
  }
  await pb.collection('videos').delete(video.id)
  return { video_id: videoId, deleted: true as const }
}
