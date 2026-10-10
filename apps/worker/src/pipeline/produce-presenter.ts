import { execFile } from 'node:child_process'
import { access, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import type PocketBase from 'pocketbase'
import {
  avatarFileUrl,
  countWords,
  getAccountAvatar,
  nativeClipSec,
  parseDurationSec,
  SPEECH_TAIL_SEC,
  providerFileUrl,
  videoDraftSchema,
  resolveBumperLook,
  resumeWithoutCaptionMaster,
  type ProductionProgress,
  type VideoDraft,
} from '@agc/shared'
import { scenePictureDuration } from './assemble.js'
import {
  createLogger,
  ledger,
  mergeProjectBrand,
  pauseReview,
  prepareWorkDir,
  resolveBrand,
  withProgressHeartbeat,
  type JobRow,
  type Logger,
  type ProduceResult,
} from './common.js'
import { generateImage, generateTalkingAvatar } from './openrouter.js'
import { persistSceneAudio, persistSceneClip, persistSceneImage, restoreSceneClip, restoreSceneImage } from './images.js'
import { writeNarration, writePresenterShotList } from './script.js'
import { pickStock } from './stock.js'
import { synthesizeScene, type TtsResult } from './tts.js'
import { resolveCaptionLook, restyleCaptionsIfRequested } from './restyle-captions.js'
import { voiceAndRender } from './voice-render.js'

const exec = promisify(execFile)

/**
 * Presentador + stock. La cara se genera (o se reusa) una vez.
 * Cada toma del avatar se viste con otro lugar, ropa y fondo, y HeyGen
 * la sincroniza con el audio de ElevenLabs. El resto son clips de stock.
 */
export async function producePresenterVideo(pb: PocketBase, job: JobRow): Promise<ProduceResult> {
  const videoId = String(job.video || '')
  if (!videoId) throw new Error('Job sin video asociado')
  const video = await pb.collection('videos').getOne(videoId)
  const payload = (job.payload ?? {}) as {
    prompt?: string
    orientation?: 'horizontal' | 'vertical'
    language?: string
    voice?: string
    logo_key?: string
    music_id?: string
    image_model?: string
    person?: string
    scenario?: string
    avatar_id?: string
    contact_url?: string
    contact_phone?: string
    bumper?: string
    mode?: 'auto' | 'guided'
    resume_from?: 'start' | 'images' | 'images_continue' | 'tts' | 'captions' | 'portrait'
    target_duration_sec?: number
    captionLook?: unknown
    bumperLook?: unknown
  }
  const prompt = String(payload.prompt || video.prompt || '').trim()
  if (!prompt) throw new Error('Este proyecto no tiene prompt')
  const orientation = (payload.orientation || video.orientation) as 'horizontal' | 'vertical'
  const language = String(payload.language || video.language || 'es')
  const voice = String(payload.voice || video.voice_id || '')
  const logoKey = String(payload.logo_key || video.logo_key || '').trim().toLowerCase()
  const musicId = String(payload.music_id || video.music_id || 'cinematic')
  const imageModel = String(payload.image_model || video.image_model || '')
  const mode = (payload.mode || video.mode || 'auto') as 'auto' | 'guided'
  let resumeFrom = payload.resume_from || 'start'
  const durationSec = parseDurationSec(
    payload.target_duration_sec ?? (video.draft as VideoDraft | undefined)?.targetDurationSec,
  )
  const userId = String(video.user)
  const accountId = String(video.account || video.user)
  const scenario = String(payload.scenario || '').trim()
  const personInput = String(payload.person || '').trim()
  const avatarIdInput = String(payload.avatar_id || '').trim()

  const { workDir, publicDir } = await prepareWorkDir(videoId)
  const logger = createLogger(pb, videoId, (video.progress || null) as ProductionProgress | null)
  const { log } = logger
  const captionLook = resolveCaptionLook(video, payload)
  let draft: VideoDraft | undefined

  try {
    if (await restyleCaptionsIfRequested({ pb, logger, videoId, video, payload })) {
      return { paused: false }
    }
    if (resumeFrom === 'captions') {
      resumeFrom = resumeWithoutCaptionMaster(video) as typeof resumeFrom
    }
    if (resumeFrom === 'images_continue') resumeFrom = 'images'
    const brand = mergeProjectBrand(await resolveBrand(pb, video, logoKey, publicDir), payload)
    const bumperLook = resolveBumperLook(video, payload, brand.bumperLook)

    if (resumeFrom === 'portrait' && video.draft) {
      draft = videoDraftSchema.parse(video.draft)
      const request = draft.presenter?.portraitRequest
      if (!draft.presenter || !request?.model) throw new Error('No hay pedido de otra cara')
      const variant = await generatePortraitVariant({
        pb,
        log,
        userId,
        accountId,
        videoId,
        publicDir,
        imageModel: request.model,
        orientation,
        person: draft.presenter.person,
      })
      const redress = draft.scenes.some(
        (scene) => scene.visualSource !== 'stock' && (scene.imageUploadId || scene.imageUrl || scene.imagePath),
      )
      const options = [...(draft.presenter.portraitOptions || []), variant].slice(-6)
      draft.presenter = {
        ...draft.presenter,
        avatarId: variant.avatarId || draft.presenter.avatarId,
        portraitPath: variant.file,
        portraitUploadId: variant.uploadId,
        portraitUrl: variant.uploadId ? `/api/uploads/${variant.uploadId}/file` : '',
        portraitOptions: options,
        portraitRequest: undefined,
      }
      for (const scene of draft.scenes) {
        if (scene.visualSource !== 'avatar') continue
        scene.imagePath = undefined
        scene.imageUrl = undefined
        scene.imageUploadId = undefined
        scene.clipPath = undefined
        scene.clipUrl = undefined
        scene.clipUploadId = undefined
      }
      await pb.collection('videos').update(videoId, { draft })
      if (redress) {
        await buildLooks({
          pb,
          log,
          draft,
          userId,
          accountId,
          videoId,
          publicDir,
          imageModel,
          orientation,
        })
        await pb.collection('videos').update(videoId, { draft })
        await pauseReview(pb, job.id, videoId, 'scene_images')
        return { paused: true, gate: 'scene_images' }
      }
      await pauseReview(pb, job.id, videoId, 'script')
      return { paused: true, gate: 'script' }
    }

    if (resumeFrom !== 'start' && video.draft) {
      draft = videoDraftSchema.parse(video.draft)
    } else {
      const saved = avatarIdInput ? await getAccountAvatar(pb, accountId, avatarIdInput) : null
      const person = saved?.person || personInput
      if (!scenario) throw new Error('Falta el escenario del presentador')
      if (!person) throw new Error('Falta la descripción de la persona')
      await log({
        status: 'script',
        phase: 'script',
        percent: 8,
        etaSec: 40,
        message: 'Armando presentador y tomas de stock',
        line: `presenter · plan · ${person.slice(0, 60)}`,
      })
      const script = await withProgressHeartbeat(
        log,
        { phase: 'script', percent: 10, etaSec: 35, message: 'Esperando el plan', line: 'openrouter · plan presentador' },
        () => writePresenterShotList({ prompt, language, person, scenario, durationSec, bumper: brand.bumper }),
      )
      const portrait = await ensurePortrait({
        pb,
        log,
        userId,
        accountId,
        videoId,
        publicDir,
        imageModel,
        orientation,
        person,
        savedAvatarId: saved?.id,
      })
      draft = {
        title: script.title,
        summary: script.summary,
        sourceTitle: '',
        sourceExcerpt: '',
        prompt,
        language,
        musicId,
        targetDurationSec: durationSec,
        motionIntent: 'presenter',
        captionLook,
        bumperLook,
        presenter: {
          person,
          scenario,
          avatarId: portrait.avatarId,
          portraitPath: portrait.file,
          portraitUploadId: portrait.uploadId,
          portraitUrl: portrait.uploadId ? `/api/uploads/${portrait.uploadId}/file` : '',
          portraitOptions: portrait.uploadId
            ? [
                {
                  uploadId: portrait.uploadId,
                  url: `/api/uploads/${portrait.uploadId}/file`,
                  model: imageModel || undefined,
                  avatarId: portrait.avatarId || undefined,
                },
              ]
            : [],
        },
        scenes: script.scenes.map((scene) => ({
          narration: '',
          visualQuery: scene.visualQuery,
          onScreenTitle: scene.onScreenTitle || '',
          imagePrompt: scene.imagePrompt || scene.setting || scenario,
          visualSource: scene.visualSource === 'stock' ? 'stock' : 'avatar',
          setting: scene.setting || scenario,
          action: scene.action || '',
        })),
      }
      await pb.collection('videos').update(videoId, {
        summary: draft.summary.slice(0, 4000),
        source_title: draft.title.slice(0, 300),
        draft,
        video_model: 'heygen/avatar-iv',
      })
      await log({
        phase: 'script',
        percent: 18,
        message: script.fallback ? 'Plan de respaldo listo' : 'Plan de presentador listo',
        line: `presenter ${draft.scenes.filter((s) => s.visualSource === 'avatar').length} avatar · ${draft.scenes.filter((s) => s.visualSource === 'stock').length} stock · avatar=${portrait.avatarId || 'nuevo'}`,
      })
      if (mode === 'guided') {
        await pauseReview(pb, job.id, videoId, 'script')
        return { paused: true, gate: 'script' }
      }
    }

    if (!draft.presenter) throw new Error('Falta el presentador en el borrador')

    await buildLooks({
      pb,
      log,
      draft,
      userId,
      accountId,
      videoId,
      publicDir,
      imageModel,
      orientation,
    })
    await pb.collection('videos').update(videoId, { draft })
    if (mode === 'guided' && resumeFrom !== 'tts') {
      await pauseReview(pb, job.id, videoId, 'scene_images')
      return { paused: true, gate: 'scene_images' }
    }

    await speakAndRender({
      pb,
      logger,
      log,
      draft,
      videoId,
      userId,
      accountId,
      publicDir,
      workDir,
      orientation,
      language,
      voice,
      brand,
      musicId,
      durationSec,
      prompt,
      captionLook,
      bumperLook,
      slug: String(video.slug),
    })
    return { paused: false }
  } finally {
    if (draft) await pb.collection('videos').update(videoId, { draft }).catch(() => undefined)
  }
}

async function ensurePortrait(opts: {
  pb: PocketBase
  log: Logger['log']
  userId: string
  accountId: string
  videoId: string
  publicDir: string
  imageModel: string
  orientation: 'horizontal' | 'vertical'
  person: string
  savedAvatarId?: string
}) {
  if (opts.savedAvatarId) {
    const avatar = await getAccountAvatar(opts.pb, opts.accountId, opts.savedAvatarId)
    const url = await avatarFileUrl(opts.pb, avatar)
    const origin = opts.pb.baseUrl.replace(/\/+$/, '')
    const res = await fetch(url, { headers: { Origin: origin, Referer: `${origin}/_/` } })
    if (!res.ok) throw new Error('No se pudo leer el avatar guardado')
    const bytes = Buffer.from(await res.arrayBuffer())
    const contentType = res.headers.get('content-type') || 'image/jpeg'
    const file = await writePortrait(opts.publicDir, bytes, contentType)
    const uploadId = await persistSceneImage(opts.pb, {
      userId: opts.userId,
      accountId: opts.accountId,
      videoId: opts.videoId,
      publicDir: opts.publicDir,
      file,
      label: avatar.name || 'avatar',
      sortOrder: 0,
    })
    return { file, uploadId: uploadId || '', avatarId: avatar.id, bytes, contentType }
  }

  await opts.log({
    status: 'images',
    phase: 'images',
    percent: 14,
    message: 'Generando la cara del presentador',
    line: `portrait · ${opts.imageModel || 'default'}`,
  })
  const generated = await generateImage({
    model: opts.imageModel || undefined,
    orientation: opts.orientation,
    prompt: `Photorealistic portrait photo, one person only, facing the camera, head and shoulders, mouth closed, relaxed expression, even soft light, plain neutral gray background, no text, no logo, no extra people. Person: ${opts.person}`,
  })
  if (!generated) throw new Error('No se pudo generar el retrato del presentador')
  const file = await writePortrait(opts.publicDir, generated.bytes, generated.contentType)
  const uploadId = await persistSceneImage(opts.pb, {
    userId: opts.userId,
    accountId: opts.accountId,
    videoId: opts.videoId,
    publicDir: opts.publicDir,
    file,
    label: avatarName(opts.person),
    sortOrder: 0,
  })
  await ledger(opts.pb, opts.userId, opts.videoId, 'image_gen', 1, { phase: 'portrait' })
  const ext = generated.contentType.includes('png') ? '.png' : '.jpg'
  const created = await opts.pb.collection('avatars').create({
    user: opts.userId,
    account: opts.accountId,
    name: avatarName(opts.person),
    person: opts.person.slice(0, 2000),
    file: new File([generated.bytes], `portrait${ext}`, { type: generated.contentType }),
  })
  return {
    file,
    uploadId: uploadId || '',
    avatarId: String(created.id),
    bytes: generated.bytes,
    contentType: generated.contentType,
  }
}

async function generatePortraitVariant(opts: {
  pb: PocketBase
  log: Logger['log']
  userId: string
  accountId: string
  videoId: string
  publicDir: string
  imageModel: string
  orientation: 'horizontal' | 'vertical'
  person: string
}) {
  await opts.log({
    status: 'images',
    phase: 'images',
    percent: 14,
    message: 'Generando otra cara del presentador',
    line: `portrait variant · ${opts.imageModel}`,
  })
  const generated = await generateImage({
    model: opts.imageModel || undefined,
    orientation: opts.orientation,
    prompt: `Photorealistic portrait photo, one person only, facing the camera, head and shoulders, mouth closed, relaxed expression, even soft light, plain neutral gray background, no text, no logo, no extra people. Person: ${opts.person}`,
  })
  if (!generated) throw new Error('No se pudo generar otra cara del presentador')
  const file = await writePortrait(opts.publicDir, generated.bytes, generated.contentType)
  const uploadId = await persistSceneImage(opts.pb, {
    userId: opts.userId,
    accountId: opts.accountId,
    videoId: opts.videoId,
    publicDir: opts.publicDir,
    file,
    label: `cara · ${opts.imageModel}`,
    sortOrder: 0,
  })
  await ledger(opts.pb, opts.userId, opts.videoId, 'image_gen', 1, { phase: 'portrait_variant', model: opts.imageModel })
  const ext = generated.contentType.includes('png') ? '.png' : '.jpg'
  const created = await opts.pb.collection('avatars').create({
    user: opts.userId,
    account: opts.accountId,
    name: avatarName(opts.person),
    person: opts.person.slice(0, 2000),
    file: new File([generated.bytes], `portrait${ext}`, { type: generated.contentType }),
  })
  return {
    file,
    uploadId: uploadId || '',
    url: uploadId ? `/api/uploads/${uploadId}/file` : '',
    model: opts.imageModel,
    avatarId: String(created.id),
  }
}

async function buildLooks(opts: {
  pb: PocketBase
  log: Logger['log']
  draft: VideoDraft
  userId: string
  accountId: string
  videoId: string
  publicDir: string
  imageModel: string
  orientation: 'horizontal' | 'vertical'
}) {
  const portraitPath = await portraitOnDisk(opts.pb, opts.draft, opts.publicDir)
  const portraitUrl = dataUrl(await readFile(portraitPath), mimeOf(portraitPath))
  const total = opts.draft.scenes.length
  await opts.log({
    status: 'images',
    phase: 'images',
    percent: 22,
    message: 'Vistiendo al presentador y bajando stock',
    line: `presenter looks · ${total} escenas`,
  })
  for (let i = 0; i < total; i++) {
    const scene = opts.draft.scenes[i]!
    if (scene.visualSource === 'stock') {
      if (scene.clipPath && (await exists(join(opts.publicDir, scene.clipPath)))) continue
      if (scene.clipUploadId) {
        const restored = await restoreSceneClip(opts.pb, scene.clipUploadId, opts.publicDir, `scene-${i}`)
        if (restored) {
          scene.clipPath = restored
          continue
        }
      }
      const clip = await pickStock({
        query: scene.visualQuery,
        orientation: opts.orientation,
        destDir: opts.publicDir,
        index: i,
      })
      scene.clipPath = basename(clip.path)
      const uploadId = await persistSceneClip(opts.pb, {
        userId: opts.userId,
        accountId: opts.accountId,
        videoId: opts.videoId,
        publicDir: opts.publicDir,
        file: scene.clipPath,
        label: `stock escena ${i + 1}`,
        sortOrder: 100 + i,
      })
      if (uploadId) scene.clipUploadId = uploadId
      await ledger(opts.pb, opts.userId, opts.videoId, clip.provider === 'pixabay' ? 'pixabay' : 'pexels', 1, {
        scene: i,
        provider: clip.provider,
      })
      await opts.log({
        phase: 'images',
        percent: 24 + Math.round(((i + 1) / total) * 12),
        message: `Stock escena ${i + 1}`,
        line: `stock ${i + 1} · ${clip.provider} · ${scene.visualQuery}`,
      })
      continue
    }
    if (scene.imagePath && (await exists(join(opts.publicDir, scene.imagePath)))) continue
    if (scene.imageUploadId) {
      const restored = await restoreSceneImage(opts.pb, scene.imageUploadId, opts.publicDir, `scene-${i}`)
      if (restored) {
        scene.imagePath = restored
        continue
      }
    }
    const setting = (scene.setting || opts.draft.presenter?.scenario || '').trim()
    const dressed = await generateImage({
      model: opts.imageModel || undefined,
      orientation: opts.orientation,
      referenceDataUrls: [portraitUrl],
      prompt: [
        'Use the reference photo as the exact same person. Keep the face, age and identity identical. Change wardrobe, location, background and the pose that matches the action. The person is in a medium close-up, about to speak, mouth nearly closed. No text, no logos, no extra people.',
        `Wardrobe, place and background: ${setting}.`,
        `Action of this shot: ${(scene.action || 'stands facing the camera, calm, ready to speak').trim()}.`,
        scene.imagePrompt?.trim() && scene.imagePrompt.trim() !== setting
          ? `Extra direction from the editor: ${scene.imagePrompt.trim()}`
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    })
    if (!dressed) throw new Error(`No se pudo vestir al presentador en la escena ${i + 1}`)
    const ext = dressed.contentType.includes('png') ? '.png' : '.jpg'
    const file = `scene-${i}${ext}`
    await writeFile(join(opts.publicDir, file), dressed.bytes)
    scene.imagePath = file
    const uploadId = await persistSceneImage(opts.pb, {
      userId: opts.userId,
      accountId: opts.accountId,
      videoId: opts.videoId,
      publicDir: opts.publicDir,
      file,
      label: scene.onScreenTitle || `presentador ${i + 1}`,
      sortOrder: i + 1,
    })
    if (uploadId) {
      scene.imageUploadId = uploadId
      scene.imageUrl = `/api/uploads/${uploadId}/file`
    }
    await ledger(opts.pb, opts.userId, opts.videoId, 'image_gen', 1, { scene: i, phase: 'wardrobe' })
    await opts.log({
      phase: 'images',
      percent: 24 + Math.round(((i + 1) / total) * 12),
      message: `Presentador vestido · escena ${i + 1}`,
      line: `wardrobe ${i + 1} · ${setting.slice(0, 80)}`,
    })
  }
}

async function speakAndRender(opts: {
  pb: PocketBase
  logger: Logger
  log: Logger['log']
  draft: VideoDraft
  videoId: string
  userId: string
  accountId: string
  publicDir: string
  workDir: string
  orientation: 'horizontal' | 'vertical'
  language: string
  voice: string
  brand: ReturnType<typeof mergeProjectBrand>
  musicId: string
  durationSec: number
  prompt: string
  captionLook: ReturnType<typeof resolveCaptionLook>
  bumperLook: ReturnType<typeof resolveBumperLook>
  slug: string
}) {
  const speechSec = Math.max(4, nativeClipSec('ken_burns') - SPEECH_TAIL_SEC)
  if (opts.draft.scenes.some((scene) => countWords(scene.narration) < 6)) {
    await opts.log({
      phase: 'script',
      percent: 40,
      message: 'Escribiendo locución',
      line: `locución presentador · ${opts.draft.scenes.length} escenas`,
    })
    const narrations = await writeNarration({
      prompt: opts.prompt,
      language: opts.language,
      title: opts.draft.title,
      summary: opts.draft.summary,
      scenes: opts.draft.scenes.map((scene) => ({
        onScreenTitle: scene.onScreenTitle,
        imagePrompt: scene.setting || scene.imagePrompt,
        visualQuery: scene.visualQuery,
        speechSec,
        words: Math.max(8, Math.round(speechSec * 2.6)),
      })),
    })
    opts.draft.scenes = opts.draft.scenes.map((scene, i) => ({
      ...scene,
      narration: narrations[i] || scene.narration,
    }))
    await opts.pb.collection('videos').update(opts.videoId, { draft: opts.draft })
    await ledger(opts.pb, opts.userId, opts.videoId, 'openrouter', 1, { phase: 'narration' })
  }

  const prebuilt: TtsResult[] = []
  for (let i = 0; i < opts.draft.scenes.length; i++) {
    const scene = opts.draft.scenes[i]!
    const tts = await synthesizeScene({
      text: scene.narration,
      destDir: opts.publicDir,
      index: i,
      voiceId: opts.voice || undefined,
    })
    await ledger(opts.pb, opts.userId, opts.videoId, 'elevenlabs', tts.characters, { scene: i })
    prebuilt.push(tts)
    if (scene.visualSource !== 'avatar') continue
    if (scene.clipUploadId && !(scene.clipPath && (await exists(join(opts.publicDir, scene.clipPath))))) {
      const restored = await restoreSceneClip(opts.pb, scene.clipUploadId, opts.publicDir, `scene-${i}-avatar`)
      if (restored) scene.clipPath = restored
    }
    if (scene.clipPath && (await exists(join(opts.publicDir, scene.clipPath)))) {
      await opts.log({
        phase: 'ai_clips',
        message: `Avatar de la escena ${i + 1} ya estaba listo`,
        line: `heygen ${i + 1} · clip conservado`,
      })
      continue
    }
    const paddedName = `scene-${i}-avatar-audio.mp3`
    const paddedPath = join(opts.publicDir, paddedName)
    const paddedSec = tts.durationSec + SPEECH_TAIL_SEC
    await padAudio(tts.audioPath, paddedPath, SPEECH_TAIL_SEC, paddedSec)
    const imageFile = scene.imagePath || ''
    const imagePath = imageFile ? join(opts.publicDir, imageFile) : ''
    if (!imageFile || !(await exists(imagePath))) {
      throw new Error(`La escena ${i + 1} no tiene foto del presentador`)
    }
    if (!scene.imageUploadId) {
      const imageUploadId = await persistSceneImage(opts.pb, {
        userId: opts.userId,
        accountId: opts.accountId,
        videoId: opts.videoId,
        publicDir: opts.publicDir,
        file: imageFile,
        label: scene.onScreenTitle || `presentador ${i + 1}`,
        sortOrder: i + 1,
      })
      if (imageUploadId) scene.imageUploadId = imageUploadId
    }
    const audioUploadId = await persistSceneAudio(opts.pb, {
      userId: opts.userId,
      accountId: opts.accountId,
      videoId: opts.videoId,
      publicDir: opts.publicDir,
      file: paddedName,
      label: `audio avatar ${i + 1}`,
      sortOrder: 300 + i,
    })
    if (!scene.imageUploadId || !audioUploadId) {
      throw new Error(`No se pudo publicar la foto o el audio de la escena ${i + 1}`)
    }
    const clip = await generateTalkingAvatar({
      imageUrl: providerFileUrl(scene.imageUploadId),
      audioUrl: providerFileUrl(audioUploadId),
      prompt: `The person speaks to camera. ${scene.setting || ''}`.trim(),
      orientation: opts.orientation,
      durationSec: paddedSec,
    })
    if (!clip.ok) throw new Error(`Avatar escena ${i + 1}: ${clip.error}`)
    const file = `scene-${i}-avatar.mp4`
    await writeFile(join(opts.publicDir, file), clip.bytes)
    scene.clipPath = file
    const uploadId = await persistSceneClip(opts.pb, {
      userId: opts.userId,
      accountId: opts.accountId,
      videoId: opts.videoId,
      publicDir: opts.publicDir,
      file,
      label: `avatar escena ${i + 1}`,
      sortOrder: 200 + i,
    })
    if (uploadId) scene.clipUploadId = uploadId
    await ledger(opts.pb, opts.userId, opts.videoId, 'video_gen', 1, { scene: i, model: 'heygen/avatar-iv' })
    await opts.log({
      phase: 'ai_clips',
      percent: 48 + Math.round(((i + 1) / opts.draft.scenes.length) * 10),
      message: `Avatar hablando · escena ${i + 1}`,
      line: `heygen ${i + 1} · audio ${tts.durationSec.toFixed(1)}s · clip ${paddedSec.toFixed(1)}s`,
    })
  }
  await opts.pb.collection('videos').update(opts.videoId, { draft: opts.draft })

  await voiceAndRender({
    pb: opts.pb,
    logger: opts.logger,
    videoId: opts.videoId,
    userId: opts.userId,
    slug: opts.slug,
    kind: 'ai_video',
    workDir: opts.workDir,
    publicDir: opts.publicDir,
    orientation: opts.orientation,
    language: opts.language,
    voice: opts.voice,
    brandName: opts.brand.brandName,
    logoSrc: opts.brand.logoSrc,
    contactUrl: opts.brand.contactUrl,
    contactPhone: opts.brand.contactPhone,
    bumper: opts.brand.bumper,
    musicId: opts.draft.musicId || opts.musicId,
    targetDurationSec: opts.durationSec,
    title: opts.draft.title,
    summary: opts.draft.summary,
    prompt: opts.prompt,
    captionLook: opts.captionLook,
    bumperLook: opts.bumperLook,
    videoModel: 'heygen/avatar-iv',
    defaultClipSec: 12,
    scenes: opts.draft.scenes.map((scene, i) => ({
      narration: scene.narration,
      onScreenTitle: scene.onScreenTitle,
      visualQuery: scene.visualQuery,
      prebuiltAudio: prebuilt[i],
      resolveMedia: async () => ({
        ...(scene.clipPath ? { videoSrc: scene.clipPath } : {}),
        ...(scene.imagePath ? { imageSrc: scene.imagePath } : {}),
      }),
    })),
  })
}

async function portraitOnDisk(pb: PocketBase, draft: VideoDraft, publicDir: string) {
  const file = draft.presenter?.portraitPath
  if (file && (await exists(join(publicDir, file)))) return join(publicDir, file)
  const uploadId = draft.presenter?.portraitUploadId
  if (!uploadId) throw new Error('No está el retrato del presentador')
  const restored = await restoreSceneImage(pb, uploadId, publicDir, 'portrait')
  if (!restored) throw new Error('No se pudo recuperar el retrato del presentador')
  if (draft.presenter) draft.presenter.portraitPath = restored
  return join(publicDir, restored)
}

async function writePortrait(dir: string, bytes: Buffer, contentType: string) {
  const ext = contentType.includes('png') ? '.png' : '.jpg'
  const file = `portrait${ext}`
  await writeFile(join(dir, file), bytes)
  return file
}

async function padAudio(input: string, output: string, padSec: number, totalSec: number) {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  await exec(
    ffmpeg,
    [
      '-y',
      '-i',
      input,
      '-af',
      `apad=pad_dur=${padSec.toFixed(3)}`,
      '-t',
      totalSec.toFixed(3),
      '-c:a',
      'libmp3lame',
      '-q:a',
      '4',
      output,
    ],
    { timeout: 30_000 },
  )
}

function avatarName(person: string) {
  const line = person.split(/[.\n]/)[0]?.trim() || 'Presentador'
  return line.slice(0, 60)
}

function mimeOf(path: string) {
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.mp3')) return 'audio/mpeg'
  return 'image/jpeg'
}

function dataUrl(bytes: Buffer, contentType: string) {
  return `data:${contentType};base64,${bytes.toString('base64')}`
}

async function exists(path: string) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}
