import { basename, join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import type PocketBase from 'pocketbase'
import {
  appendProgress,
  estimateVoiceRenderSec,
  findVideoLook,
  INTRO_SEC,
  nativeClipSec,
  parseCaptionLook,
  parseBumperLook,
  remotionLookProps,
  usesRemotionAssembly,
  isMotionVisualMode,
  type CaptionLook,
  type BumperLook,
  type ProjectKind,
  type VideoLookKey,
  type VisualMode,
} from '@agc/shared'
import { assembleTimeline, fitSpeechToClip, scenePictureDuration } from './assemble.js'
import { assembleDesignedTimeline } from './assemble-designed.js'
import { captionsToSrt, synthesizeScene, type Caption } from './tts.js'
import { downloadMusicTrack } from './music.js'
import { analyzeBeats, beatFramesForScenes } from './beats.js'
import { recordRenderMetric } from '@agc/shared'
import { isJobStoppedError, ledger, uploadRenderOutputs, withRetry, type Logger } from './common.js'

export type SceneMedia = {
  videoSrc?: string
  videoSrcB?: string
  videoSrcExtra?: string[]
  imageSrc?: string
  stock?: { provider: string; id: string; url: string; author: string; license?: string }
}

export type RenderableScene = {
  narration: string
  /** Escena gráfica (modo `motion`): sin clip, la duración la fija la voz. */
  motion?: { type: string; label?: string; data?: Record<string, unknown> }
  /** Duración mínima de la toma gráfica (la voz sola la dejaría más corta que las fotos vecinas). */
  minPictureSec?: number
  onScreenTitle?: string
  visualQuery?: string
  /** Descarga o genera el asset visual justo antes del TTS de esa escena. */
  resolveMedia: (index: number) => Promise<SceneMedia>
  /** Audio ya medido. Si viene, no se vuelve a llamar a ElevenLabs. */
  prebuiltAudio?: {
    audioPath: string
    durationSec: number
    characters: number
    captions: Caption[]
  }
}

/**
 * Voz por escena y montaje ffmpeg: el clip fija la duración; la locución se
 * encaja (silencio o atempo). Concat → subtítulos. Sin Chrome/Remotion.
 */
const REMOTION_ATTEMPTS = 2

/** Remotion se intenta dos veces antes de rendirse; un corte del job nunca se reintenta. */
async function withRemotionRetry<T>(
  run: () => Promise<T>,
  log: Logger['log'],
  stats: { attempts: number },
): Promise<T> {
  const started = Date.now()
  for (let attempt = 1; ; attempt++) {
    stats.attempts = attempt
    try {
      const result = await run()
      console.log(`render remotion ok · intento ${attempt} · ${Math.round((Date.now() - started) / 1000)}s`)
      return result
    } catch (err) {
      if (isJobStoppedError(err) || attempt >= REMOTION_ATTEMPTS) throw err
      const message = err instanceof Error ? err.message : String(err)
      await log({
        status: 'render',
        phase: 'render',
        percent: 55,
        message: 'Remotion falló. Reintentando el render',
        line: `remotion intento ${attempt} falló · ${message.slice(0, 160)} · reintento`,
      })
    }
  }
}

export async function voiceAndRender(opts: {
  pb: PocketBase
  logger: Logger
  videoId: string
  userId: string
  slug: string
  kind: ProjectKind
  workDir: string
  publicDir: string
  orientation: 'horizontal' | 'vertical'
  language: string
  voice?: string
  brandName: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  bumper?: string
  musicId?: string | null
  targetDurationSec?: number
  title: string
  summary: string
  sourceDomain?: string
  prompt?: string
  scenes: RenderableScene[]
  captionLook?: CaptionLook
  bumperLook?: BumperLook
  videoLook?: VideoLookKey | string
  /** Tema extraído de una imagen de referencia: pisa el acento y el `surface` del look. */
  themeOverride?: { accent: string; surface: Record<string, unknown> }
  visualMode?: VisualMode
  videoModel?: string | null
  defaultClipSec?: number
  assemble?: 'remotion' | 'ffmpeg'
}) {
  const { log, reset } = opts.logger
  const sceneCount = opts.scenes.length
  if (!sceneCount) throw new Error('No hay escenas para renderizar')
  const defaultClipSec = opts.defaultClipSec || nativeClipSec(opts.videoModel)
  // Sin metraje no hay nada que montar con ffmpeg: el modo `motion` siempre usa Remotion.
  const motionOnly = isMotionVisualMode(opts.visualMode)
  const designed = usesRemotionAssembly(opts) && (opts.assemble !== 'ffmpeg' || motionOnly)
  const videoLook = designed ? findVideoLook(opts.videoLook) : null
  const voiceEta = estimateVoiceRenderSec(sceneCount)
  await reset({
    status: 'tts',
    phase: 'tts',
    percent: 35,
    etaSec: voiceEta,
    message: 'Sintetizando voz',
    line: `tts start · ${sceneCount} escenas · montaje ${designed ? `remotion ${videoLook?.key}` : 'ffmpeg'} · consola nueva`,
  })

  const assembled: {
    videoPath?: string
    videoPathB?: string
    videoPathExtra?: string[]
    imagePath?: string
    audioPath: string
    audioSec: number
    onScreenTitle?: string
    motion?: RenderableScene['motion']
    captions: Caption[]
  }[] = []
  const srtScenes: { captions: Caption[]; offsetSec: number }[] = []
  const manifestScenes: Array<Record<string, unknown>> = []
  const hasIntro = opts.bumper === 'in_out'
  let offsetSec = hasIntro ? INTRO_SEC : 0

  for (let i = 0; i < sceneCount; i++) {
    const scene = opts.scenes[i]!
    await log({
      status: 'tts',
      phase: 'tts',
      percent: 35 + Math.round((i / sceneCount) * 10),
      etaSec: Math.max(60, (sceneCount - i) * 12 + 120),
      message: `Escena ${i + 1}/${sceneCount}`,
      line: `media ${i + 1}/${sceneCount}${scene.visualQuery ? ` · ${scene.visualQuery}` : ''}`,
    })
    const media = await scene.resolveMedia(i)

    await log({
      status: 'tts',
      phase: 'tts',
      percent: 38 + Math.round((i / sceneCount) * 12),
      message: `Voz escena ${i + 1}/${sceneCount}`,
      line: `elevenlabs scene ${i + 1}/${sceneCount} · ${scene.narration.slice(0, 70)}`,
    })
    const tts =
      scene.prebuiltAudio ||
      (await synthesizeScene({
        text: scene.narration,
        destDir: opts.publicDir,
        index: i,
        voiceId: opts.voice || undefined,
      }))
    if (!scene.prebuiltAudio) {
      await ledger(opts.pb, opts.userId, opts.videoId, 'elevenlabs', tts.characters, { scene: i })
    }
    await log({
      phase: 'tts',
      percent: 40 + Math.round(((i + 1) / sceneCount) * 16),
      message: `Audio listo ${i + 1}/${sceneCount}`,
      line: `tts ok scene ${i + 1} · ${tts.durationSec.toFixed(1)}s · ${tts.characters} chars`,
    })

    const videoPath = media.videoSrc ? join(opts.publicDir, media.videoSrc) : undefined
    const imagePath = media.imageSrc ? join(opts.publicDir, media.imageSrc) : undefined
    const pictureDur = scene.motion
      ? Math.max(3, scene.minPictureSec || 0, Math.round((tts.durationSec + 0.6) * 10) / 10)
      : await scenePictureDuration({
          videoPath,
          defaultClipSec,
        })
    const fittedPath = join(opts.publicDir, `scene-${i}-fit.m4a`)
    const fitted = await fitSpeechToClip({
      input: tts.audioPath,
      output: fittedPath,
      targetSec: pictureDur,
      captions: tts.captions,
    })
    if (Math.abs(tts.durationSec - pictureDur) > 0.2) {
      await log({
        phase: 'tts',
        message: `Locución ajustada a ${pictureDur.toFixed(1)}s`,
        line: `fit audio ${i + 1} · tts ${tts.durationSec.toFixed(1)}s → clip ${pictureDur.toFixed(1)}s`,
      })
    }
    assembled.push({
      videoPath,
      videoPathB: media.videoSrcB ? join(opts.publicDir, media.videoSrcB) : undefined,
      videoPathExtra: media.videoSrcExtra?.map((src) => join(opts.publicDir, src)),
      imagePath,
      audioPath: fittedPath,
      audioSec: fitted.durationSec,
      onScreenTitle: scene.onScreenTitle,
      motion: scene.motion,
      captions: fitted.captions,
    })
    srtScenes.push({ captions: fitted.captions, offsetSec })
    manifestScenes.push({
      index: i,
      narration: scene.narration,
      visualQuery: scene.visualQuery || '',
      onScreenTitle: scene.onScreenTitle || '',
      ...(scene.motion ? { type: scene.motion.type, label: scene.motion.label || '', data: scene.motion.data || {} } : {}),
      durationSec: pictureDur,
      ...(media.videoSrc ? { videoPath: media.videoSrc } : {}),
      ...(media.videoSrcB ? { videoPathB: media.videoSrcB } : {}),
      ...(media.videoSrcExtra?.length ? { videoPathExtra: media.videoSrcExtra } : {}),
      ...(media.imageSrc ? { imagePath: media.imageSrc } : {}),
      ...(media.stock ? { stock: media.stock } : {}),
    })
    offsetSec += pictureDur
  }

  const music = await downloadMusicTrack({ musicId: opts.musicId, destDir: opts.publicDir })
  if (music) {
    await log({
      phase: 'render',
      percent: 57,
      message: 'Música lista',
      line: `music ${music.trackKey} · vol ${music.volume} · ${music.credit || music.query}`,
    })
  } else {
    await log({
      phase: 'render',
      percent: 57,
      message: 'Sin música de fondo',
      line: `music none · musicId=${opts.musicId || ''}`,
    })
  }

  const srtPath = join(opts.workDir, 'captions.srt')
  await writeFile(srtPath, captionsToSrt(srtScenes), 'utf8')

  const outputPath = join(opts.workDir, 'final.mp4')
  const logoPath = opts.logoSrc ? join(opts.publicDir, opts.logoSrc) : undefined
  const musicPath = music ? join(opts.publicDir, music.src) : undefined

  const onAssembleProgress = async (message: string, line: string, percent: number) => {
    await log(
      {
        status: 'render',
        phase: 'render',
        percent,
        message,
        line,
      },
      { soft: true },
    )
  }

  await log({
    status: 'render',
    phase: 'render',
    percent: 58,
    etaSec: Math.max(60, Math.round(offsetSec * (designed ? 4 : 2))),
    message: designed ? 'Montando look editorial' : 'Montando escenas con ffmpeg',
    line: designed
      ? `remotion · ${videoLook?.key} · ${opts.orientation} · ${sceneCount} tomas · clip ${defaultClipSec}s`
      : `ffmpeg · ${opts.orientation} · ${sceneCount} tomas · clip ${defaultClipSec}s`,
  })

  const ffmpegAssemble = () =>
    assembleTimeline({
      workDir: opts.workDir,
      orientation: opts.orientation,
      bumper: opts.bumper,
      logoPath,
      musicPath,
      musicVolume: music?.volume,
      outputPath,
      srtPath,
      scenes: assembled,
      defaultClipSec,
      captionLook: parseCaptionLook(opts.captionLook),
      bumperLook: parseBumperLook(opts.bumperLook),
      onProgress: onAssembleProgress,
    })

  const renderStarted = Date.now()
  const renderStats = { attempts: 0 }
  let fellBack = false
  const metricBase = {
    videoId: opts.videoId,
    scenes: sceneCount,
    orientation: opts.orientation,
    visualMode: opts.visualMode || 'motion_stock',
    look: videoLook?.key || '',
  }
  // Pulso de la música: los cortes de plano dentro de una escena se pegan a él (solo con look diseñado).
  let sceneBeats: number[][] = []
  if (designed && musicPath) {
    const grid = await analyzeBeats(musicPath)
    let start = 0
    sceneBeats = beatFramesForScenes(
      grid,
      24,
      assembled.map((scene) => {
        const durationInFrames = Math.max(1, Math.round(scene.audioSec * 24))
        const entry = { startFrame: start, durationInFrames }
        start += durationInFrames
        return entry
      }),
    )
    await log({ status: 'render', phase: 'render', percent: 58, message: 'Montando look editorial', line: grid.beats.length ? `beats · ${grid.bpm} bpm` : 'beats · sin pulso claro', }, { soft: true })
  }
  const assembledOut = designed
    ? await withRemotionRetry(() => assembleDesignedTimeline({
        workDir: opts.workDir,
        publicDir: opts.publicDir,
        outputPath,
        srtPath,
        orientation: opts.orientation,
        captionLook: parseCaptionLook(opts.captionLook),
        props: {
          title: opts.title,
          sourceDomain: opts.sourceDomain || '',
          orientation: opts.orientation,
          brandName: opts.brandName,
          logoSrc: opts.logoSrc,
          contactUrl: opts.contactUrl,
          contactPhone: opts.contactPhone,
          bumper: opts.bumper,
          bumperLook: parseBumperLook(opts.bumperLook),
          videoLook: videoLook
            ? (() => {
                const base = remotionLookProps(videoLook)
                const theme = opts.themeOverride
                return theme ? { ...base, accent: theme.accent, surface: { ...base.surface, ...theme.surface } } : base
              })()
            : undefined,
          showCaptions: true,
          captionLook: parseCaptionLook(opts.captionLook),
          musicSrc: music?.src,
          musicVolume: music?.volume,
          musicCredit: music?.credit,
          musicLicense: music?.license,
          scenes: assembled.map((scene, sceneIndex) => ({
            ...(scene.motion
              ? { type: scene.motion.type, label: scene.motion.label, data: scene.motion.data }
              : {}),
            videoSrc: scene.videoPath ? basename(scene.videoPath) : undefined,
            videoSrcB: scene.videoPathB ? basename(scene.videoPathB) : undefined,
            ...(scene.videoPathExtra?.length ? { videoSrcExtra: scene.videoPathExtra.map((path) => basename(path)) } : {}),
            imageSrc: scene.imagePath ? basename(scene.imagePath) : undefined,
            audioSrc: basename(scene.audioPath),
            durationInFrames: Math.max(1, Math.round(scene.audioSec * 24)),
            onScreenTitle: scene.onScreenTitle,
            ...(sceneBeats[sceneIndex]?.length ? { beatFrames: sceneBeats[sceneIndex] } : {}),
            captions: scene.captions.map((cue) => ({
              text: cue.text,
              startFrame: Math.max(0, Math.round((cue.startMs / 1000) * 24)),
              endFrame: Math.max(1, Math.round((cue.endMs / 1000) * 24)),
              ...(cue.words?.length
                ? {
                    words: cue.words.map((word) => ({
                      text: word.text,
                      startFrame: Math.max(0, Math.round((word.startMs / 1000) * 24)),
                      endFrame: Math.max(1, Math.round((word.endMs / 1000) * 24)),
                    })),
                  }
                : {}),
            })),
          })),
        },
        onProgress: onAssembleProgress,
      }), log, renderStats).catch(async (err) => {
        const message = err instanceof Error ? err.message : String(err)
        if (motionOnly || isJobStoppedError(err)) {
          if (!isJobStoppedError(err)) {
            await recordRenderMetric(opts.pb, { ...metricBase, engine: 'remotion', ok: false, fallback: false, attempts: renderStats.attempts, seconds: (Date.now() - renderStarted) / 1000, videoSeconds: 0, mp4Mb: 0, error: message })
          }
          throw err
        }
        fellBack = true
        await log({
          status: 'render',
          phase: 'render',
          percent: 58,
          message: 'Remotion se cortó. Montando con ffmpeg',
          line: `remotion abort · ${message.slice(0, 160)} · ffmpeg`,
        })
        return ffmpegAssemble()
      })
    : await ffmpegAssemble()

  await log({
    phase: 'render',
    percent: 98,
    etaSec: 20,
    message: 'Subiendo MP4',
    line: 'upload mp4',
  })
  const megabytes = await uploadRenderOutputs(
    opts.pb,
    opts.videoId,
    opts.slug,
    outputPath,
    srtPath,
    assembledOut.cleanPath,
  )
  await recordRenderMetric(opts.pb, {
    ...metricBase,
    engine: designed && !fellBack ? 'remotion' : 'ffmpeg',
    ok: true,
    fallback: fellBack,
    attempts: designed ? renderStats.attempts : 0,
    seconds: (Date.now() - renderStarted) / 1000,
    videoSeconds: assembledOut.durationSec,
    mp4Mb: megabytes,
  })

  await withRetry(() =>
    opts.pb.collection('videos').update(opts.videoId, {
      status: 'ready',
      stage: 'ready',
      review_gate: '',
      error: '',
      duration_sec: Math.round(assembledOut.durationSec * 10) / 10,
      progress: appendProgress(opts.logger.snapshot(), {
        phase: 'ready',
        percent: 100,
        etaSec: 0,
        message: 'Video listo',
        line: `ready ${opts.slug}.mp4 · ${Math.round(assembledOut.durationSec)}s · ${megabytes} MB`,
      }),
      summary: opts.summary.slice(0, 4000),
      source_title: opts.title.slice(0, 300),
      manifest: {
        title: opts.title,
        summary: opts.summary,
        language: opts.language,
        orientation: opts.orientation,
        kind: opts.kind,
        brandName: opts.brandName,
        hasLogo: Boolean(opts.logoSrc),
        contactUrl: opts.contactUrl || '',
        contactPhone: opts.contactPhone || '',
        bumper: opts.bumper || 'none',
        prompt: opts.prompt || '',
        sourceDomain: opts.sourceDomain || '',
        musicId: music?.trackKey || 'none',
        musicCredit: music?.credit || '',
        musicLicense: music?.license || '',
        targetDurationSec: Math.round(assembledOut.durationSec),
        assemble: designed ? 'remotion' : 'ffmpeg',
        captionLook: parseCaptionLook(opts.captionLook),
        bumperLook: parseBumperLook(opts.bumperLook),
        videoLook: videoLook?.key,
        visualMode: designed ? opts.visualMode : undefined,
        scenes: manifestScenes,
      },
    }),
  )
  return { durationSec: assembledOut.durationSec }
}
