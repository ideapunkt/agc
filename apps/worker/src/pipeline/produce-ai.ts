import { access, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type PocketBase from 'pocketbase'
import {
  composeImagePrompt,
  composeMotionPrompt,
  composeTextToVideoPrompt,
  DEFAULT_IMAGE_MODEL_KEY,
  DEFAULT_STYLE_KEY,
  DEFAULT_VIDEO_MODEL_KEY,
  SPEECH_TAIL_SEC,
  nativeClipSec,
  countWords,
  fallbackVideoModel,
  findVisualStyle,
  isKenBurnsVideoModel,
  parseDurationSec,
  sceneWantsMotion,
  videoDraftSchema,
  resolveBumperLook,
  resumeWithoutCaptionMaster,
  type ProductionProgress,
  type VideoDraft,
} from '@agc/shared'
import { writeMotionActions, writeNarration, writeShotList } from './script.js'
import { persistSceneClip, persistSceneImage, resolveSceneImage, restoreSceneClip, restoreSceneImage, stillDataUrlForVideo } from './images.js'
import { generateVideo, summarizeVideoGenError, videoGenErrorKind } from './openrouter.js'
import {
  createLogger,
  ledger,
  pauseReview,
  mergeProjectBrand,
  prepareWorkDir,
  resolveBrand,
  withProgressHeartbeat,
  type JobRow,
  type Logger,
  type ProduceResult,
} from './common.js'
import { voiceAndRender } from './voice-render.js'
import { producePresenterVideo } from './produce-presenter.js'
import { scenePictureDuration } from './assemble.js'
import { resolveCaptionLook, restyleCaptionsIfRequested } from './restyle-captions.js'

/** prompt → plan de tomas → stills → clips → locución → voz + montaje. */
export async function produceAiVideo(pb: PocketBase, job: JobRow): Promise<ProduceResult> {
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
    video_model?: string
    visual_style?: string
    motion?: 'animate' | 'ken_burns' | 'presenter'
    contact_url?: string
    contact_phone?: string
    bumper?: string
    mode?: 'auto' | 'guided'
    resume_from?: 'start' | 'images' | 'images_continue' | 'motion' | 'ai_clips' | 'tts' | 'captions'
    clip_retry?: boolean
    run_token?: string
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
  const imageModel = String(
    payload.image_model || video.image_model || process.env.OPENROUTER_IMAGE_MODEL || DEFAULT_IMAGE_MODEL_KEY,
  )
  const videoModel = String(
    (payload.clip_retry && payload.video_model) ||
      video.video_model ||
      payload.video_model ||
      process.env.OPENROUTER_VIDEO_MODEL ||
      DEFAULT_VIDEO_MODEL_KEY,
  )
  const style = findVisualStyle(
    payload.visual_style || video.visual_style || DEFAULT_STYLE_KEY,
  )
  const mode = (payload.mode || video.mode || 'auto') as 'auto' | 'guided'
  let resumeFrom = payload.resume_from || 'start'
  const runToken = String(payload.run_token || '')
  const durationSec = parseDurationSec(
    payload.target_duration_sec ?? (video.draft as VideoDraft | undefined)?.targetDurationSec,
  )
  const userId = String(video.user)
  const accountId = String(video.account || video.user)
  const useKenBurns = isKenBurnsVideoModel(videoModel)
  const presenter =
    payload.motion === 'presenter' ||
    (video.draft as { motionIntent?: string } | undefined)?.motionIntent === 'presenter'
  if (presenter) return producePresenterVideo(pb, job)
  if (payload.clip_retry && videoModel !== String(video.video_model || '')) {
    await pb.collection('videos').update(videoId, { video_model: videoModel })
  }

  const { workDir, publicDir } = await prepareWorkDir(videoId)
  const logger = createLogger(pb, videoId, (video.progress || null) as ProductionProgress | null)
  const { log } = logger
  const captionLook = resolveCaptionLook(video, payload)
  let draft: VideoDraft | undefined

  try {
    if (
      await restyleCaptionsIfRequested({
        pb,
        logger,
        videoId,
        video,
        payload,
      })
    ) {
      return { paused: false }
    }
    if (resumeFrom === 'captions') {
      resumeFrom = resumeWithoutCaptionMaster(video) as typeof resumeFrom
    }
    const brand = mergeProjectBrand(await resolveBrand(pb, video, logoKey, publicDir), payload)
    const bumperLook = resolveBumperLook(video, payload, brand.bumperLook)

    if (resumeFrom !== 'start' && video.draft) {
      draft = videoDraftSchema.parse(video.draft)
      if (!draft.visualStyle) {
        draft.visualStyle = style.key
        draft.styleLabel = style.label
      }
      if (!draft.targetDurationSec) draft.targetDurationSec = durationSec
    } else {
      await log({
        status: 'script',
        phase: 'script',
        percent: 8,
        etaSec: 30,
        message: 'Armando el plan de tomas',
        line: `openrouter · plan visual · ${nativeClipSec(videoModel)}s/clip · ${prompt.slice(0, 72)}`,
      })
      const script = await withProgressHeartbeat(
        log,
        {
          phase: 'script',
          percent: 10,
          etaSec: 35,
          message: 'Esperando el plan de tomas',
          line: 'openrouter · plan visual',
        },
        () =>
          writeShotList({
            prompt,
            language,
            style,
            durationSec,
            videoModel,
            bumper: brand.bumper,
          }),
      )
      draft = {
        title: script.title,
        summary: script.summary,
        sourceTitle: '',
        sourceExcerpt: '',
        prompt,
        language,
        musicId,
        targetDurationSec: durationSec,
        visualStyle: style.key,
        styleLabel: style.label,
        motionIntent: useKenBurns ? 'ken_burns' : 'animate',
        cast: script.cast || [],
        captionLook,
        bumperLook,
        scenes: script.scenes.map((s) => ({
          narration: s.narration,
          visualQuery: s.visualQuery,
          onScreenTitle: s.onScreenTitle || '',
          imagePrompt: s.imagePrompt || s.visualQuery,
          motionMode: useKenBurns ? 'ken_burns' : 'animate',
        })),
      }
      await pb.collection('videos').update(videoId, {
        summary: draft.summary.slice(0, 4000),
        source_title: draft.title.slice(0, 300),
        draft,
        image_model: imageModel,
        video_model: videoModel,
      })
      await log({
        phase: 'script',
        percent: 16,
        etaSec: 8,
        message: script.fallback ? 'Plan de respaldo listo para revisar' : 'Plan de tomas listo',
        line: script.fallback
          ? `plan fallback local · ${draft.scenes.length} escenas · OpenRouter no respondió a tiempo`
          : `plan ${draft.scenes.length} escenas · ${durationSec}s · style=${style.key} · image=${imageModel} · video=${videoModel}`,
      })
      if (!script.fallback) {
        await ledger(pb, userId, videoId, 'openrouter', 1, { model: process.env.OPENROUTER_MODEL })
      }

      if (mode === 'guided') {
        await pauseReview(pb, job.id, videoId, 'script')
        return { paused: true, gate: 'script' }
      }
    }

    if (payload.clip_retry && resumeFrom === 'ai_clips') {
      await log({
        status: 'ai_clips',
        phase: 'ai_clips',
        percent: 36,
        etaSec: draft.scenes.length * 90,
        message: `Reintentando clips con ${videoModel}`,
        line: `clip_retry · ${videoModel} · guión y stills se conservan`,
      })
    }

    if (resumeFrom !== 'tts' && resumeFrom !== 'ai_clips' && resumeFrom !== 'motion') {
      const total = draft.scenes.length
      await log({
        status: 'images',
        phase: 'images',
        percent: 20,
        etaSec: total * 18,
        message: `Generando stills · ${style.label}`,
        line: `image_gen · ${total} escenas · ${style.key} · ${imageModel}`,
      })
      for (let i = 0; i < total; i++) {
        const scene = draft.scenes[i]!
        if (scene.imageUploadId) continue
        if (scene.imagePath && (await exists(join(publicDir, scene.imagePath)))) {
          const uploadId = await persistSceneImage(pb, {
            userId,
            accountId,
            videoId,
            publicDir,
            file: scene.imagePath,
            label: scene.onScreenTitle || `escena ${i + 1}`,
            sortOrder: i,
          })
          if (uploadId) {
            scene.imageUploadId = uploadId
            scene.imageUrl = `/api/uploads/${uploadId}/file`
            await pb.collection('videos').update(videoId, { draft })
          }
          continue
        }
        await log({
          status: 'images',
          phase: 'images',
          percent: 20 + Math.round((i / total) * 14),
          etaSec: (total - i) * 18,
          message: `Generando still ${i + 1} de ${total}`,
          line: `image_gen start ${i + 1}/${total} · ${imageModel}`,
        })
        console.log(`still ${i + 1}/${total} · pidiendo ${imageModel}`)
        const image = await resolveSceneImage({
          imagePrompt: composeImagePrompt({
            scenePrompt: scene.imagePrompt || scene.visualQuery,
            style,
            cast: draft.cast,
            orientation,
          }),
          visualQuery: scene.visualQuery,
          title: scene.onScreenTitle || draft.title,
          orientation,
          destDir: publicDir,
          stem: `scene-${i}`,
          model: imageModel,
        })
        scene.imagePath = image.file
        if (image.source === 'ai') {
          await ledger(pb, userId, videoId, 'image_gen', 1, { scene: i, model: imageModel, style: style.key })
        }
        const uploadId = await persistSceneImage(pb, {
          userId,
          accountId,
          videoId,
          publicDir,
          file: image.file,
          label: scene.onScreenTitle || `escena ${i + 1}`,
          sortOrder: i,
        })
        if (uploadId) {
          scene.imageUploadId = uploadId
          scene.imageUrl = `/api/uploads/${uploadId}/file`
        } else if (image.source === 'ai') {
          await log({
            status: 'images',
            phase: 'images',
            message: `Still ${i + 1} generada; no se pudo guardar en PocketBase`,
            line: `persist FAIL still ${i + 1} · se reintenta al final`,
          })
        }
        await log({
          status: 'images',
          phase: 'images',
          percent: 20 + Math.round(((i + 1) / total) * 14),
          etaSec: (total - i - 1) * 18,
          message: `Still ${i + 1}/${total} lista`,
          line: `image ${i + 1}/${total} · ${image.source} · ${image.file}`,
        })
        await pb.collection('videos').update(videoId, { draft })
        console.log(`still ${i + 1}/${total} · ${image.source} · ${image.file}`)
      }

      if (mode === 'guided' && resumeFrom === 'images') {
        await pauseReview(pb, job.id, videoId, 'scene_images')
        return { paused: true, gate: 'scene_images' }
      }
    }

    for (let i = 0; i < draft.scenes.length; i++) {
      const scene = draft.scenes[i]!
      if (scene.imagePath && (await exists(join(publicDir, scene.imagePath)))) continue
      if (scene.imageUploadId) {
        const restored = await restoreSceneImage(pb, scene.imageUploadId, publicDir, `scene-${i}`)
        if (restored) {
          scene.imagePath = restored
          continue
        }
      }
      const image = await resolveSceneImage({
        imagePrompt: composeImagePrompt({
          scenePrompt: scene.imagePrompt || scene.visualQuery,
          style,
          cast: draft.cast,
          orientation,
        }),
        visualQuery: scene.visualQuery,
        title: scene.onScreenTitle || draft.title,
        orientation,
        destDir: publicDir,
        stem: `scene-${i}`,
        model: imageModel,
      })
      scene.imagePath = image.file
      if (image.source === 'ai') {
        const uploadId = await persistSceneImage(pb, {
          userId,
          accountId,
          videoId,
          publicDir,
          file: image.file,
          label: scene.onScreenTitle || `escena ${i + 1}`,
          sortOrder: i,
        })
        if (uploadId) {
          scene.imageUploadId = uploadId
          scene.imageUrl = `/api/uploads/${uploadId}/file`
        }
      }
    }
    await pb.collection('videos').update(videoId, { draft })

    for (let i = 0; i < draft.scenes.length; i++) {
      const scene = draft.scenes[i]!
      if (scene.clipPath && (await exists(join(publicDir, scene.clipPath)))) continue
      if (!scene.clipUploadId) continue
      const restored = await restoreSceneClip(pb, scene.clipUploadId, publicDir, `clip-${i}`)
      if (restored) scene.clipPath = restored
    }
    const clipsReady = draft.scenes.filter(
      (scene) => scene.clipPath && scene.clipPath.length > 0,
    ).length
    await pb.collection('videos').update(videoId, { draft })
    await log({
      phase: resumeFrom === 'tts' ? 'tts' : 'ai_clips',
      message: `${clipsReady} de ${draft.scenes.length} clips listos para el montaje`,
      line: `clips listos ${clipsReady}/${draft.scenes.length} · upload=${draft.scenes.filter((s) => s.clipUploadId).length}`,
    })

    const motionMissing =
      !useKenBurns &&
      resumeFrom !== 'tts' &&
      draft.scenes.some(
        (scene) => sceneWantsMotion(scene, videoModel) && !scene.motionPrompt?.trim(),
      )
    if (!useKenBurns && resumeFrom !== 'tts' && (resumeFrom !== 'ai_clips' || motionMissing)) {
      const animateScenes = draft.scenes
        .map((scene, i) => ({ scene, i }))
        .filter(({ scene }) => sceneWantsMotion(scene, videoModel))
      const missingMotion = animateScenes.some(({ scene }) => !scene.motionPrompt?.trim())
      if (missingMotion) {
        await log({
          status: 'images',
          phase: 'motion',
          percent: 34,
          etaSec: 20,
          message: 'Escribiendo el movimiento de cada escena',
          line: `motion · ${animateScenes.length} escenas · ${language}`,
        })
        const actions = await writeMotionActions({
          language,
          styleLabel: style.label,
          scenes: draft.scenes.map((scene) => ({
            narration: scene.narration,
            imagePrompt: scene.imagePrompt,
            onScreenTitle: scene.onScreenTitle,
            motionMode: scene.motionMode,
          })),
        })
        draft.scenes = draft.scenes.map((scene, i) => {
          if (!sceneWantsMotion(scene, videoModel)) {
            return { ...scene, motionMode: 'ken_burns' }
          }
          return {
            ...scene,
            motionMode: scene.motionMode || 'animate',
            motionPrompt: scene.motionPrompt?.trim() || actions[i] || scene.narration,
          }
        })
        await pb.collection('videos').update(videoId, { draft })
        await ledger(pb, userId, videoId, 'openrouter', 1, { phase: 'motion' })
      }
      if (mode === 'guided' && resumeFrom !== 'ai_clips') {
        await pauseReview(pb, job.id, videoId, 'motion')
        return { paused: true, gate: 'motion' }
      }
    }

    if (!useKenBurns && resumeFrom !== 'tts') {
      if (!(await jobStillCurrent(pb, job.id, runToken))) return { abandoned: true }
      const animateIdx = draft.scenes
        .map((scene, i) => ({ scene, i }))
        .filter(({ scene }) => sceneWantsMotion(scene, videoModel))
      const total = animateIdx.length
      if (total > 0) {
        await log({
          status: 'ai_clips',
          phase: 'ai_clips',
          percent: 36,
          etaSec: total * 90,
          message: `Animando stills · ${videoModel}`,
          line: `video_gen · ${videoModel} · style=${style.key} · ${total} de ${draft.scenes.length} escenas`,
        })
      }
      for (let n = 0; n < animateIdx.length; n++) {
        const { scene, i } = animateIdx[n]!
        if (scene.clipPath && (await exists(join(publicDir, scene.clipPath)))) continue
        if (scene.clipUploadId) continue
        const imageFile = scene.imagePath
        if (!imageFile) {
          await log({
            status: 'ai_clips',
            phase: 'ai_clips',
            message: `Escena ${i + 1} sin still: no se puede animar`,
            line: `video ${i + 1}/${draft.scenes.length} SKIP · sin imagen · ${videoModel}`,
          })
          continue
        }
        const imageAbs = join(publicDir, imageFile)
        const dataUrl = await stillDataUrlForVideo(imageAbs, publicDir, orientation)
        await log({
          status: 'ai_clips',
          phase: 'ai_clips',
          message: `Animando escena ${i + 1} (${n + 1} de ${total})`,
          line: `video_gen start ${i + 1}/${draft.scenes.length} · ${videoModel}`,
        })
        console.log(`clip ${i + 1}/${draft.scenes.length} · pidiendo ${videoModel}`)
        const clipSec = nativeClipSec(videoModel)
        const clip = await requestAnimatedClip({
          videoModel,
          style,
          orientation,
          dataUrl,
          clipSec,
          sceneIndex: i,
          sceneCount: draft.scenes.length,
          scenePrompt: scene.motionPrompt || scene.imagePrompt || scene.visualQuery || scene.narration,
          imagePrompt: scene.imagePrompt,
          log,
        })
        if (clip.ok) {
          if (!(await jobStillCurrent(pb, job.id, runToken))) return { abandoned: true }
          const dest = join(publicDir, `clip-${i}.mp4`)
          await writeFile(dest, clip.bytes)
          scene.clipPath = basename(dest)
          await pb.collection('videos').update(videoId, { draft })
          const clipUploadId = await persistSceneClip(pb, {
            userId,
            accountId,
            videoId,
            publicDir,
            file: scene.clipPath,
            label: `clip escena ${i + 1}`,
            sortOrder: 100 + i,
          })
          if (clipUploadId) {
            scene.clipUploadId = clipUploadId
            scene.clipUrl = `/api/uploads/${clipUploadId}/file`
          } else {
            await log({
              status: 'ai_clips',
              phase: 'ai_clips',
              message: `Clip ${i + 1} generado; no se pudo guardar en PocketBase`,
              line: `persist FAIL clip ${i + 1} · se reintenta al final`,
            })
          }
          await ledger(pb, userId, videoId, 'video_gen', 1, { scene: i, model: clip.model })
          await log({
            status: 'ai_clips',
            phase: 'ai_clips',
            percent: 36 + Math.round(((n + 1) / Math.max(1, total)) * 12),
            message: `Clip ${i + 1} animado`,
            line: `video ${i + 1}/${draft.scenes.length} · ${clip.model}`,
          })
          console.log(`clip ${i + 1}/${draft.scenes.length} · ${clip.model}`)
        } else {
          await log({
            status: 'ai_clips',
            phase: 'ai_clips',
            percent: 36 + Math.round(((n + 1) / Math.max(1, total)) * 12),
            message: `Clip ${i + 1} falló · paneo de emergencia`,
            line: `video ${i + 1}/${draft.scenes.length} FAIL · ${summarizeVideoGenError(clip.error)}`,
          })
          console.warn(`clip ${i + 1}/${draft.scenes.length} falló: ${clip.error}`)
        }
        await pb.collection('videos').update(videoId, { draft })
      }
    }

    if (!(await jobStillCurrent(pb, job.id, runToken))) return { abandoned: true }

    if (draft.scenes.some((scene) => countWords(scene.narration) < 6)) {
      const clipSec = nativeClipSec(videoModel)
      await log({
        phase: 'script',
        percent: 50,
        etaSec: 25,
        message: 'Escribiendo locución a la medida de cada toma',
        line: `locución · ${draft.scenes.length} escenas · clip ${clipSec}s`,
      })
      const timed = []
      for (let i = 0; i < draft.scenes.length; i++) {
        const scene = draft.scenes[i]!
        const videoPath =
          scene.clipPath && (await exists(join(publicDir, scene.clipPath)))
            ? join(publicDir, scene.clipPath)
            : undefined
        const pictureDur = await scenePictureDuration({ videoPath, defaultClipSec: clipSec })
        const speechSec = Math.max(3.2, Math.round((pictureDur - SPEECH_TAIL_SEC) * 10) / 10)
        timed.push({
          onScreenTitle: scene.onScreenTitle,
          imagePrompt: scene.imagePrompt,
          visualQuery: scene.visualQuery,
          speechSec,
          words: Math.max(8, Math.round(speechSec * 2.8)),
        })
      }
      const narrations = await writeNarration({
        prompt,
        language,
        title: draft.title,
        summary: draft.summary,
        scenes: timed,
      })
      draft.scenes = draft.scenes.map((scene, i) => ({
        ...scene,
        narration: narrations[i] || scene.narration,
      }))
      await pb.collection('videos').update(videoId, { draft })
      await ledger(pb, userId, videoId, 'openrouter', 1, { phase: 'narration' })
      await log({
        phase: 'script',
        percent: 52,
        message: 'Locución lista',
        line: `locución ${countWords(draft.scenes.map((s) => s.narration).join(' '))} pal · ${draft.scenes.length} tomas`,
      })
    }
    if (mode === 'guided' && resumeFrom !== 'tts' && !payload.clip_retry) {
      await pauseReview(pb, job.id, videoId, 'clips')
      return { paused: true, gate: 'clips' }
    }

    draft.captionLook = captionLook
    draft.bumperLook = bumperLook
    await voiceAndRender({
      pb,
      logger,
      videoId,
      userId,
      slug: String(video.slug),
      kind: 'ai_video',
      workDir,
      publicDir,
      orientation,
      language,
      voice,
      brandName: brand.brandName,
      logoSrc: brand.logoSrc,
      contactUrl: brand.contactUrl,
      contactPhone: brand.contactPhone,
      bumper: brand.bumper,
      musicId: draft.musicId || musicId,
      targetDurationSec: durationSec,
      title: draft.title,
      summary: draft.summary,
      sourceDomain: '',
      prompt,
      captionLook,
      bumperLook,
      videoModel,
      defaultClipSec: nativeClipSec(videoModel),
      scenes: draft.scenes.map((scene) => ({
        narration: scene.narration,
        onScreenTitle: scene.onScreenTitle,
        visualQuery: scene.visualQuery,
        resolveMedia: async () => {
          if (scene.clipPath && (await exists(join(publicDir, scene.clipPath)))) {
            return { videoSrc: scene.clipPath, imageSrc: scene.imagePath }
          }
          return { imageSrc: scene.imagePath }
        },
      })),
    })
    return { paused: false }
  } finally {
    if (draft) {
      await flushDraftUploads(pb, {
        draft,
        userId,
        accountId,
        videoId,
        publicDir,
      })
      await pb.collection('videos').update(videoId, { draft }).catch(() => undefined)
    }
    const unsaved = draft?.scenes.some(
      (scene) =>
        (scene.clipPath && !scene.clipUploadId) || (scene.imagePath && !scene.imageUploadId),
    )
    if (unsaved) {
      console.warn(`workDir conservado ${workDir}: hay stills o clips sin upload`)
    } else {
      console.log(`workDir conservado ${workDir}: clips y stills quedan para reutilizar`)
    }
  }
}

async function jobStillCurrent(pb: PocketBase, jobId: string, runToken: string) {
  try {
    const fresh = await pb.collection('jobs').getOne(jobId)
    const token = String(((fresh.payload as { run_token?: string } | undefined)?.run_token) || '')
    if (!runToken) return !token
    return token === runToken
  } catch {
    return false
  }
}

async function exists(path: string) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function flushDraftUploads(
  pb: PocketBase,
  opts: {
    draft: VideoDraft
    userId: string
    accountId: string
    videoId: string
    publicDir: string
  },
) {
  for (let i = 0; i < opts.draft.scenes.length; i++) {
    const scene = opts.draft.scenes[i]!
    if (scene.imagePath && !scene.imageUploadId && (await exists(join(opts.publicDir, scene.imagePath)))) {
      const uploadId = await persistSceneImage(pb, {
        userId: opts.userId,
        accountId: opts.accountId,
        videoId: opts.videoId,
        publicDir: opts.publicDir,
        file: scene.imagePath,
        label: scene.onScreenTitle || `escena ${i + 1}`,
        sortOrder: i,
      })
      if (uploadId) {
        scene.imageUploadId = uploadId
        scene.imageUrl = `/api/uploads/${uploadId}/file`
      }
    }
    if (scene.clipPath && !scene.clipUploadId && (await exists(join(opts.publicDir, scene.clipPath)))) {
      const uploadId = await persistSceneClip(pb, {
        userId: opts.userId,
        accountId: opts.accountId,
        videoId: opts.videoId,
        publicDir: opts.publicDir,
        file: scene.clipPath,
        label: `clip escena ${i + 1}`,
        sortOrder: 100 + i,
      })
      if (uploadId) {
        scene.clipUploadId = uploadId
        scene.clipUrl = `/api/uploads/${uploadId}/file`
      }
    }
  }
}

type ClipAttempt = {
  label: string
  model: string
  imageRole?: 'first_frame' | 'reference'
  textOnly?: boolean
}

/**
 * Seedance trata `first_frame` fotorrealista como foto de persona real y lo
 * corta. La still como `input_references` anima sin ese filtro; Veo / t2v
 * cubren el resto.
 */
async function requestAnimatedClip(opts: {
  videoModel: string
  style: ReturnType<typeof findVisualStyle>
  orientation: 'horizontal' | 'vertical'
  dataUrl: string
  clipSec: number
  sceneIndex: number
  sceneCount: number
  scenePrompt: string
  imagePrompt?: string
  log: Logger['log']
}): Promise<
  | { ok: true; bytes: Buffer; contentType: string; model: string }
  | { ok: false; error: string }
> {
  const alt = fallbackVideoModel(opts.videoModel)
  const seedance = opts.videoModel.startsWith('bytedance/')
  const attempts: ClipAttempt[] = seedance
    ? [
        { label: 'referencia', model: opts.videoModel, imageRole: 'reference' },
        { label: 'first_frame', model: opts.videoModel, imageRole: 'first_frame' },
      ]
    : [
        { label: 'first_frame', model: opts.videoModel, imageRole: 'first_frame' },
        { label: 'referencia', model: opts.videoModel, imageRole: 'reference' },
      ]
  if (alt && alt !== opts.videoModel) {
    attempts.push({ label: alt, model: alt, imageRole: 'first_frame' })
  }
  attempts.push({ label: 'texto→video', model: opts.videoModel, textOnly: true })
  if (alt && alt !== opts.videoModel) {
    attempts.push({ label: `texto→video ${alt}`, model: alt, textOnly: true })
  }

  let lastError = ''
  for (const attempt of attempts) {
    if (
      lastError &&
      videoGenErrorKind(lastError) === 'sensitive_image' &&
      attempt.imageRole === 'first_frame'
    ) {
      continue
    }
    const prompt = attempt.textOnly
      ? composeTextToVideoPrompt({
          scenePrompt: opts.scenePrompt,
          imagePrompt: opts.imagePrompt,
          style: opts.style,
        })
      : composeMotionPrompt({
          scenePrompt: opts.scenePrompt,
          imagePrompt: opts.imagePrompt,
          style: opts.style,
          imageRole: attempt.imageRole,
        })
    await opts.log({
      status: 'ai_clips',
      phase: 'ai_clips',
      message: `Escena ${opts.sceneIndex + 1}: ${attempt.model} · ${attempt.label}`,
      line: `video ${opts.sceneIndex + 1}/${opts.sceneCount} · ${attempt.model} · ${attempt.label}`,
    })
    const clip = await generateVideo({
      model: attempt.model,
      prompt,
      orientation: opts.orientation,
      firstFrameDataUrl: attempt.textOnly ? undefined : opts.dataUrl,
      imageRole: attempt.imageRole,
      durationSec: opts.clipSec,
    })
    if (clip.ok) {
      return { ...clip, model: attempt.model }
    }
    lastError = clip.error
    console.warn(
      `clip ${opts.sceneIndex + 1} ${attempt.label} falló: ${summarizeVideoGenError(clip.error)}`,
    )
  }
  return { ok: false, error: lastError || 'sin clip' }
}
