import { basename, join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import type PocketBase from 'pocketbase'
import { appendProgress, estimateVoiceRenderSec, type ProjectKind } from '@agc/shared'
import { captionsToSrt, synthesizeScene } from './tts.js'
import { msToFrames, renderAgcVideo, secondsToFrames, type RenderProps } from './render.js'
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
 * Cola común de las tres variantes de video: voz por escena, música, render de
 * Remotion, subida del MP4/SRT y cierre del registro.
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
  title: string
  summary: string
  sourceDomain?: string
  prompt?: string
  scenes: RenderableScene[]
}) {
  const { log } = opts.logger
  const sceneCount = opts.scenes.length
  if (!sceneCount) throw new Error('No hay escenas para renderizar')
  const voiceEta = estimateVoiceRenderSec(sceneCount)
  await log({
    status: 'tts',
    phase: 'tts',
    percent: 35,
    etaSec: voiceEta,
    message: 'Sintetizando voz',
    line: `tts start · ${sceneCount} escenas · eta ~${Math.round(voiceEta / 60)} min`,
  })

  const scenesOut: RenderProps['scenes'] = []
  const srtScenes: { captions: { text: string; startMs: number; endMs: number }[]; offsetSec: number }[] = []
  const manifestScenes: Array<Record<string, unknown>> = []
  let offsetSec = 0

  for (let i = 0; i < sceneCount; i++) {
    const scene = opts.scenes[i]!
    await log({
      status: 'tts',
      phase: 'tts',
      percent: 35 + Math.round((i / sceneCount) * 10),
      etaSec: Math.max(60, (sceneCount - i) * 12 + 240),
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

    scenesOut.push({
      ...(media.videoSrc ? { videoSrc: media.videoSrc } : {}),
      ...(media.imageSrc ? { imageSrc: media.imageSrc } : {}),
      audioSrc: basename(tts.audioPath),
      durationInFrames: secondsToFrames(tts.durationSec),
      onScreenTitle: scene.onScreenTitle,
      captions: tts.captions.map((c) => ({
        text: c.text,
        startFrame: msToFrames(c.startMs),
        endFrame: Math.max(msToFrames(c.startMs) + 1, msToFrames(c.endMs)),
      })),
    })
    srtScenes.push({ captions: tts.captions, offsetSec })
    manifestScenes.push({
      index: i,
      narration: scene.narration,
      visualQuery: scene.visualQuery || '',
      onScreenTitle: scene.onScreenTitle || '',
      durationSec: tts.durationSec,
      ...(media.videoSrc ? { videoPath: media.videoSrc } : {}),
      ...(media.imageSrc ? { imagePath: media.imageSrc } : {}),
      ...(media.stock ? { stock: media.stock } : {}),
    })
    offsetSec += tts.durationSec
  }

  const music = await downloadMusicTrack({ musicId: opts.musicId, destDir: opts.publicDir })
  if (music) {
    await log({
      phase: 'render',
      percent: 57,
      message: 'Música lista',
      line: `music ${music.trackKey} · vol ${music.volume} · "${music.query}"`,
    })
  }

  await log({
    status: 'render',
    phase: 'render',
    percent: 58,
    etaSec: Math.max(180, Math.round(offsetSec * 8)),
    message: 'Empaquetando composición Remotion',
    line: `remotion bundle · ${opts.orientation} · ${Math.round(offsetSec)}s · ${scenesOut.length} seq`,
  })

  const outputPath = join(opts.workDir, 'final.mp4')
  await renderAgcVideo({
    outputPath,
    publicDir: opts.publicDir,
    props: {
      title: opts.title,
      sourceDomain: opts.sourceDomain || '',
      orientation: opts.orientation,
      brandName: opts.brandName,
      logoSrc: opts.logoSrc || undefined,
      contactUrl: opts.contactUrl || undefined,
      contactPhone: opts.contactPhone || undefined,
      bumper: opts.bumper || 'none',
      musicSrc: music?.src,
      musicVolume: music?.volume,
      scenes: scenesOut,
    },
    onProgress: (info) => {
      const line =
        info.stitchStage === 'bundling'
          ? 'webpack bundle remotion'
          : `remotion ${info.stitchStage} · frames ${info.renderedFrames}/${info.encodedFrames} · ${info.percent}%`
      void log(
        {
          status: 'render',
          phase: 'render',
          percent: 58 + Math.round(info.percent * 0.4),
          etaSec: info.etaSec,
          message:
            info.stitchStage === 'muxing' ? 'Muxing audio + video' : `Render ${info.percent}%`,
          line,
        },
        { soft: true },
      )
    },
  })

  const srtPath = join(opts.workDir, 'captions.srt')
  await writeFile(srtPath, captionsToSrt(srtScenes), 'utf8')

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
  )

  await withRetry(() =>
    opts.pb.collection('videos').update(opts.videoId, {
      status: 'ready',
      stage: 'ready',
      review_gate: '',
      error: '',
      duration_sec: Math.round(offsetSec * 10) / 10,
      progress: appendProgress(opts.logger.snapshot(), {
        phase: 'ready',
        percent: 100,
        etaSec: 0,
        message: 'Video listo',
        line: `ready ${opts.slug}.mp4 · ${Math.round(offsetSec)}s · ${megabytes} MB`,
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
        scenes: manifestScenes,
      },
    }),
  )
  return { durationSec: offsetSec }
}
