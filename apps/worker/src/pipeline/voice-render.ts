import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import type PocketBase from 'pocketbase'
import {
  appendProgress,
  estimateVoiceRenderSec,
  INTRO_SEC,
  nativeClipSec,
  parseCaptionLook,
  parseBumperLook,
  type CaptionLook,
  type BumperLook,
  type ProjectKind,
} from '@agc/shared'
import { assembleTimeline, fitSpeechToClip, scenePictureDuration } from './assemble.js'
import { captionsToSrt, synthesizeScene, type Caption } from './tts.js'
import { downloadMusicTrack } from './music.js'
import { ledger, uploadRenderOutputs, withRetry, type Logger } from './common.js'

export type SceneMedia = {
  videoSrc?: string
  imageSrc?: string
  stock?: { provider: string; id: string; url: string; author: string; license?: string }
}

export type RenderableScene = {
  narration: string
  onScreenTitle?: string
  visualQuery?: string
  /** Descarga o genera el asset visual justo antes del TTS de esa escena. */
  resolveMedia: (index: number) => Promise<SceneMedia>
}

/**
 * Voz por escena y montaje ffmpeg: el clip fija la duración; la locución se
 * encaja (silencio o atempo). Concat → subtítulos. Sin Chrome/Remotion.
 */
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
  videoModel?: string | null
  defaultClipSec?: number
}) {
  const { log, reset } = opts.logger
  const sceneCount = opts.scenes.length
  if (!sceneCount) throw new Error('No hay escenas para renderizar')
  const defaultClipSec = opts.defaultClipSec || nativeClipSec(opts.videoModel)
  const voiceEta = estimateVoiceRenderSec(sceneCount)
  await reset({
    status: 'tts',
    phase: 'tts',
    percent: 35,
    etaSec: voiceEta,
    message: 'Sintetizando voz',
    line: `tts start · ${sceneCount} escenas · montaje ffmpeg · consola nueva`,
  })

  const assembled: {
    videoPath?: string
    imagePath?: string
    audioPath: string
    audioSec: number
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
    const tts = await synthesizeScene({
      text: scene.narration,
      destDir: opts.publicDir,
      index: i,
      voiceId: opts.voice || undefined,
    })
    await ledger(opts.pb, opts.userId, opts.videoId, 'elevenlabs', tts.characters, { scene: i })
    await log({
      phase: 'tts',
      percent: 40 + Math.round(((i + 1) / sceneCount) * 16),
      message: `Audio listo ${i + 1}/${sceneCount}`,
      line: `tts ok scene ${i + 1} · ${tts.durationSec.toFixed(1)}s · ${tts.characters} chars`,
    })

    const videoPath = media.videoSrc ? join(opts.publicDir, media.videoSrc) : undefined
    const imagePath = media.imageSrc ? join(opts.publicDir, media.imageSrc) : undefined
    const pictureDur = await scenePictureDuration({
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
      imagePath,
      audioPath: fittedPath,
      audioSec: fitted.durationSec,
    })
    srtScenes.push({ captions: fitted.captions, offsetSec })
    manifestScenes.push({
      index: i,
      narration: scene.narration,
      visualQuery: scene.visualQuery || '',
      onScreenTitle: scene.onScreenTitle || '',
      durationSec: pictureDur,
      ...(media.videoSrc ? { videoPath: media.videoSrc } : {}),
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

  await log({
    status: 'render',
    phase: 'render',
    percent: 58,
    etaSec: Math.max(60, Math.round(offsetSec * 2)),
    message: 'Montando escenas con ffmpeg',
    line: `ffmpeg · ${opts.orientation} · ${sceneCount} tomas · clip ${defaultClipSec}s`,
  })

  const assembledOut = await assembleTimeline({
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
    onProgress: async (message, line, percent) => {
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
    },
  })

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
        assemble: 'ffmpeg',
        captionLook: parseCaptionLook(opts.captionLook),
        bumperLook: parseBumperLook(opts.bumperLook),
        scenes: manifestScenes,
      },
    }),
  )
  return { durationSec: assembledOut.durationSec }
}
