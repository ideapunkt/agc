import { execFile } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import type PocketBase from 'pocketbase'
import {
  appendProgress,
  cleanRecordingDraft,
  cuesToSrt,
  wordsToCues,
  findVideoLook,
  normalizeOverlays,
  overlaysToFrames,
  parseVideoLookKey,
  proposeSegments,
  recordingDraftSchema,
  remotionLookProps,
  segmentsToFrames,
  type ProductionProgress,
  type RecordingDraft,
} from '@agc/shared'
import {
  createLogger,
  jobFetchSignal,
  ledger,
  pauseReview,
  prepareWorkDir,
  uploadRenderOutputs,
  withRetry,
  type JobRow,
  type ProduceResult,
} from './common.js'
import { planOverlays } from './plan-overlays.js'
import { renderOverlayVideo } from './render-overlay.js'
import { transcribeRecording } from './transcribe.js'

const run = promisify(execFile)
const FPS = 24
const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg'
const FFPROBE = () => process.env.FFPROBE_PATH || 'ffprobe'

/** Duración en segundos de un archivo de video o audio. */
export async function probeDurationSec(path: string): Promise<number> {
  const { stdout } = await run(FFPROBE(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], {
    timeout: 60_000,
  })
  const sec = Number(String(stdout).trim())
  if (!Number.isFinite(sec) || sec <= 0) throw new Error('No se pudo leer la duración de la grabación.')
  return sec
}

/** Descarga la grabación al disco por streaming (puede pesar cientos de MB). */
async function downloadUpload(pb: PocketBase, upload: Record<string, unknown>, dest: string) {
  const origin = pb.baseUrl.replace(/\/+$/, '')
  const token = await pb.files.getToken()
  const url = pb.files.getURL(upload as { id: string; collectionId?: string }, String(upload.file), { token })
  const res = await fetch(url, { headers: { Origin: origin, Referer: `${origin}/_/` }, signal: jobFetchSignal(15 * 60_000) })
  if (!res.ok || !res.body) throw new Error(`No se pudo descargar la grabación (${res.status})`)
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(dest))
}

/**
 * Deja la grabación lista para Remotion: H.264 + AAC a 24 fps y como mucho 1080 px de lado menor
 * (Chrome no reproduce de forma fiable lo que sale de un móvil: HEVC, fps variable, rotación).
 */
export async function normalizeRecording(input: string, output: string, vertical: boolean) {
  const scale = vertical ? "scale='min(1080,iw)':-2" : "scale=-2:'min(1080,ih)'"
  await run(
    FFMPEG(),
    ['-y', '-i', input, '-vf', scale, '-r', String(FPS), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output],
    { timeout: 30 * 60_000, maxBuffer: 16 * 1024 * 1024 },
  )
}

/** Audio mono ligero para la transcripción (Scribe no necesita el video). */
async function extractAudio(input: string, output: string) {
  await run(FFMPEG(), ['-y', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', output], { timeout: 10 * 60_000 })
}

/** Grabación subida → transcripción → gráficos propuestos → pausa en `overlays` → render con subtítulos. */
export async function produceRecording(pb: PocketBase, job: JobRow): Promise<ProduceResult> {
  const videoId = String(job.video || '')
  if (!videoId) throw new Error('Job sin video asociado')
  const video = await pb.collection('videos').getOne(videoId)
  const payload = (job.payload ?? {}) as { upload_id?: string; title?: string; language?: string; resume_from?: string }
  const resumeFrom = payload.resume_from || 'start'
  const orientation = (video.orientation as 'horizontal' | 'vertical') || 'vertical'
  const vertical = orientation === 'vertical'
  const language = String(payload.language || video.language || 'es')
  const manifest = (video.manifest || {}) as { videoLook?: unknown; captionLook?: unknown }
  const look = findVideoLook(parseVideoLookKey(manifest.videoLook))

  const { workDir, publicDir } = await prepareWorkDir(videoId)
  const logger = createLogger(pb, videoId, (video.progress || null) as ProductionProgress | null)
  const { log } = logger
  try {
    const existing = resumeFrom === 'render' && video.draft ? recordingDraftSchema.parse(video.draft) : null
    const uploadId = existing?.uploadId || String(payload.upload_id || '')
    if (!uploadId) throw new Error('Este video no tiene grabación.')
    const upload = await pb.collection('uploads').getOne(uploadId)
    if (!upload.file) throw new Error('La grabación no tiene archivo.')

    await log({ status: 'script', phase: 'script', percent: 5, etaSec: 120, message: 'Preparando la grabación', line: `download ${String(upload.file)}` })
    const rawPath = join(workDir, `raw${extname(String(upload.file)) || '.mp4'}`)
    await downloadUpload(pb, upload as Record<string, unknown>, rawPath)
    const mediaName = 'recording.mp4'
    const mediaPath = join(publicDir, mediaName)
    await normalizeRecording(rawPath, mediaPath, vertical)
    await rm(rawPath, { force: true })
    const durationSec = await probeDurationSec(mediaPath)

    let draft: RecordingDraft
    if (existing) {
      draft = cleanRecordingDraft({ ...existing, durationSec })
    } else {
      await log({ phase: 'script', percent: 25, etaSec: 90, message: 'Transcribiendo', line: `scribe · ${durationSec.toFixed(0)} s` })
      const audioPath = join(workDir, 'audio.mp3')
      await extractAudio(mediaPath, audioPath)
      const transcript = await transcribeRecording({
        bytes: await readFile(audioPath),
        filename: 'audio.mp3',
        contentType: 'audio/mpeg',
        language: language.slice(0, 2),
      })
      await ledger(pb, video.user, videoId, 'elevenlabs', Math.round(durationSec), { step: 'scribe', seconds: Math.round(durationSec) })
      await log({ phase: 'script', percent: 55, etaSec: 40, message: 'Planificando gráficos', line: `words ${transcript.words.length}` })
      const overlays = await planOverlays({ words: transcript.words, totalSec: durationSec, language, vertical })
      await ledger(pb, video.user, videoId, 'openrouter', 1, { step: 'plan_overlays' })
      const proposal = proposeSegments(overlays, durationSec, look.surface.tone)
      draft = cleanRecordingDraft(
        recordingDraftSchema.parse({
          title: String(payload.title || video.prompt || '').slice(0, 300),
          language,
          durationSec,
          uploadId,
          words: transcript.words,
          overlays: proposal.overlays,
          segments: proposal.segments,
        }),
      )
      await pb.collection('videos').update(videoId, { draft, source_title: draft.title })
      await log({ phase: 'script', percent: 70, etaSec: 20, message: 'Borrador listo', line: `overlays ${overlays.length} · tramos ${proposal.segments.length}` })
      await pauseReview(pb, job.id, videoId, 'overlays')
      return { paused: true, gate: 'overlays' }
    }

    // Render: subtítulos con palabra activa y gráficos sobre la grabación.
    const cues = wordsToCues(draft.words, FPS)
    const totalFrames = Math.max(1, Math.round(draft.durationSec * FPS))
    const outputPath = join(workDir, 'final.mp4')
    await log({ status: 'render', phase: 'render', percent: 72, etaSec: Math.round(durationSec * 2), message: 'Montando el video', line: `remotion · ${look.key} · ${orientation} · ${draft.overlays.length} gráficos · ${draft.segments.length} tramos` })
    await renderOverlayVideo({
      publicDir,
      outputPath,
      props: {
        orientation,
        videoSrc: mediaName,
        durationInFrames: totalFrames,
        overlays: overlaysToFrames(normalizeOverlays(draft.overlays, draft.durationSec), FPS),
        segments: segmentsToFrames(draft.segments, FPS),
        videoLook: remotionLookProps(look),
        captions: cues,
        ...(manifest.captionLook ? { captionLook: manifest.captionLook } : {}),
      },
      onProgress: (p) => log({ phase: 'render', percent: 72 + Math.round(p.percent * 0.22), etaSec: p.etaSec, message: 'Montando el video', line: `render ${p.percent}%` }, { soft: true }),
    })
    const srtPath = join(workDir, 'captions.srt')
    await writeFile(srtPath, cuesToSrt(cues, FPS), 'utf8')
    await log({ phase: 'render', percent: 95, etaSec: 10, message: 'Subiendo el video', line: 'upload mp4' })
    const mb = await uploadRenderOutputs(pb, videoId, String(video.slug), outputPath, srtPath)
    await withRetry(() =>
      pb.collection('videos').update(videoId, {
        status: 'ready',
        stage: 'ready',
        review_gate: '',
        error: '',
        draft,
        summary: cues.slice(0, 40).map((c) => c.text).join(' ').slice(0, 4000),
        source_title: draft.title.slice(0, 300),
        manifest: {
          ...manifest,
          kind: 'recording',
          title: draft.title,
          language: draft.language,
          videoLook: look.key,
          durationSec: draft.durationSec,
          overlays: draft.overlays.length,
          segments: draft.segments.length,
        },
        progress: appendProgress(logger.snapshot(), { phase: 'ready', percent: 100, etaSec: 0, message: 'Video listo', line: `ready ${video.slug}.mp4 · ${mb} MB` }),
      }),
    )
    return { paused: false }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}
