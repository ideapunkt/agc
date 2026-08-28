import { createWriteStream } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { promisify } from 'node:util'
import type PocketBase from 'pocketbase'
import {
  appendProgress,
  emptyProgress,
  findBumper,
  getBrandLogo,
  normalizeContactPhone,
  normalizeContactUrl,
  type ProductionProgress,
  type ReviewGate,
} from '@agc/shared'

const exec = promisify(execFile)
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024

export type ProduceResult =
  | { paused: true; gate: ReviewGate }
  | { paused: false }
  | { abandoned: true }

export type JobRow = { id: string; video?: string; type?: string; payload?: unknown }

export type LogPatch = {
  status?: string
  phase?: string
  percent?: number
  etaSec?: number | null
  message: string
  line?: string
}

export type Logger = {
  log: (patch: LogPatch, opts?: { soft?: boolean }) => Promise<void>
  snapshot: () => ProductionProgress | null
  reset: (patch: LogPatch) => Promise<void>
}

/** Directorio de trabajo por video: public/ es lo que ve Remotion. */
export async function prepareWorkDir(videoId: string) {
  const workDir = join(tmpdir(), 'agc-work', videoId)
  const publicDir = join(workDir, 'public')
  await mkdir(publicDir, { recursive: true })
  return { workDir, publicDir }
}

export function createLogger(
  pb: PocketBase,
  videoId: string,
  initial: ProductionProgress | null,
): Logger {
  let progress = initial
  return {
    snapshot: () => progress,
    reset: async (patch) => {
      if (!(await runStillCurrent(pb))) return
      const now = new Date().toISOString()
      progress = {
        ...emptyProgress(),
        phase: patch.phase || 'tts',
        percent: patch.percent ?? 35,
        etaSec: patch.etaSec ?? null,
        startedAt: now,
        updatedAt: now,
        message: patch.message,
        lines: [{ t: now, text: patch.line ?? patch.message }],
      }
      await withRetry(() =>
        pb.collection('videos').update(videoId, {
          ...(patch.status ? { status: patch.status, stage: patch.status } : {}),
          progress,
          error: '',
        }),
      )
    },
    log: async (patch, opts = {}) => {
      if (!(await runStillCurrent(pb))) return
      progress = appendProgress(progress, patch)
      try {
        await withRetry(() =>
          pb.collection('videos').update(videoId, {
            ...(patch.status ? { status: patch.status, stage: patch.status } : {}),
            progress,
          }),
        )
      } catch (err) {
        const message = formatPbError(err)
        console.warn(`progress update falló: ${message}`)
        if (!opts.soft) throw err
      }
    },
  }
}

export async function pauseReview(
  pb: PocketBase,
  jobId: string,
  videoId: string,
  gate: ReviewGate,
) {
  await pb.collection('videos').update(videoId, {
    status: 'awaiting_review',
    stage: 'awaiting_review',
    review_gate: gate,
    error: '',
  })
  await pb.collection('jobs').update(jobId, { status: 'waiting', error: '' })
}

/** brand_name del dueño + logo del catálogo descargado al publicDir. */
export async function resolveBrand(
  pb: PocketBase,
  video: { user?: unknown; account?: unknown; [key: string]: unknown },
  logoKey: string,
  publicDir: string,
) {
  const user = await pb.collection('users').getOne(String(video.user))
  const brandName = String(user.brand_name || '').trim() || 'agc'
  const contactUrl = normalizeContactUrl(user.contact_url as string | undefined)
  const contactPhone = normalizeContactPhone(user.contact_phone as string | undefined)
  if (!logoKey) return { brandName, logoSrc: '', contactUrl, contactPhone }
  const found = await getBrandLogo(pb, String(video.account || video.user), logoKey)
  if (!found?.file) throw new Error(`No se encontró el logo "${logoKey}" en el catálogo.`)
  const logoSrc = await downloadProtectedFile(
    pb,
    found.record as { id: string; collectionId?: string; [key: string]: unknown },
    found.file,
    publicDir,
    'brand-logo',
  )
  return { brandName, logoSrc, contactUrl, contactPhone }
}

export function mergeProjectBrand(
  brand: Awaited<ReturnType<typeof resolveBrand>>,
  payload: { contact_url?: string; contact_phone?: string; bumper?: string },
) {
  return {
    brandName: brand.brandName,
    logoSrc: brand.logoSrc,
    contactUrl: normalizeContactUrl(payload.contact_url) || brand.contactUrl,
    contactPhone: normalizeContactPhone(payload.contact_phone) || brand.contactPhone,
    bumper: findBumper(payload.bumper),
  }
}

export async function downloadProtectedFile(
  pb: PocketBase,
  record: { id: string; collectionId?: string; [key: string]: unknown },
  filename: string,
  destDir: string,
  basenameStem: string,
) {
  const origin = pb.baseUrl.replace(/\/+$/, '')
  const token = await pb.files.getToken()
  const url = pb.files.getURL(record, filename, { token })
  const res = await fetch(url, {
    headers: { Origin: origin, Referer: `${origin}/_/` },
  })
  if (!res.ok) throw new Error(`No se pudo descargar ${filename} (${res.status})`)
  const ext = extname(filename) || '.png'
  const dest = join(destDir, `${basenameStem}${ext}`)
  await writeFile(dest, Buffer.from(await res.arrayBuffer()))
  return basename(dest)
}

export async function downloadFile(url: string, dest: string) {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`No se pudo descargar ${url.slice(0, 120)}`)
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(dest))
  return dest
}

export async function ensureUploadableMp4(inputPath: string) {
  const before = (await stat(inputPath)).size
  console.log(`mp4 renderizado ${Math.round(before / 1024 / 1024)} MB`)
  if (before <= MAX_UPLOAD_BYTES) return inputPath

  const out = join(dirname(inputPath), 'final-upload.mp4')
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  await exec(
    ffmpeg,
    [
      '-y',
      '-i',
      inputPath,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '28',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      out,
    ],
    { timeout: 180_000 },
  )
  const after = (await stat(out)).size
  console.log(`mp4 comprimido ${Math.round(before / 1024 / 1024)} → ${Math.round(after / 1024 / 1024)} MB`)
  if (after > MAX_UPLOAD_BYTES) {
    throw new Error(
      `El MP4 pesa ${Math.round(after / 1024 / 1024)} MB y el servidor rechaza la subida (413).`,
    )
  }
  return out
}

/** Sube el mp4 (con subtítulos), el master limpio y el srt. */
export async function uploadRenderOutputs(
  pb: PocketBase,
  videoId: string,
  slug: string,
  mp4Path: string,
  srtPath: string,
  cleanPath?: string,
) {
  const uploadPath = await ensureUploadableMp4(mp4Path)
  const mp4Bytes = await readFile(uploadPath)
  await withRetry(() =>
    pb.collection('videos').update(videoId, {
      mp4: new File([mp4Bytes], `${slug}.mp4`, { type: 'video/mp4' }),
    }),
  )
  if (cleanPath) {
    try {
      const cleanBytes = await readFile(await ensureUploadableMp4(cleanPath))
      await withRetry(() =>
        pb.collection('videos').update(videoId, {
          mp4_clean: new File([cleanBytes], `${slug}-clean.mp4`, { type: 'video/mp4' }),
        }),
      )
    } catch (err) {
      console.warn('mp4_clean omitido:', err instanceof Error ? err.message : err)
    }
  }
  const srtBytes = await readFile(srtPath)
  await withRetry(() =>
    pb.collection('videos').update(videoId, {
      srt: new File([srtBytes], `${slug}.srt`, { type: 'text/plain' }),
    }),
  )
  return Math.round(mp4Bytes.length / 1024 / 1024)
}

export type LedgerKind =
  | 'openrouter'
  | 'elevenlabs'
  | 'pexels'
  | 'pixabay'
  | 'image_gen'
  | 'video_gen'

export async function ledger(
  pb: PocketBase,
  userId: string,
  videoId: string,
  kind: LedgerKind,
  units: number,
  meta: Record<string, unknown>,
) {
  try {
    let accountId = ''
    try {
      const video = await pb.collection('videos').getOne(videoId)
      accountId = String(video.account || '')
    } catch {
      /* ignore */
    }
    await withRetry(() =>
      pb.collection('usage_ledger').create({
        user: userId,
        account: accountId || undefined,
        video: videoId,
        kind,
        units,
        meta,
      }),
    )
  } catch (err) {
    console.warn(`ledger ${kind} omitido:`, formatPbError(err))
  }
}

export async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fn()
    } catch (err) {
      last = err
      const status = (err as { status?: number })?.status
      const retryable = !status || status === 429 || status >= 500
      if (!retryable || i === tries - 1) throw err
      await new Promise((resolve) => setTimeout(resolve, 700 * (i + 1)))
    }
  }
  throw last
}

export function formatPbError(err: unknown) {
  if (!err || typeof err !== 'object') return String(err)
  const row = err as {
    message?: string
    status?: number
    url?: string
    response?: { message?: string }
  }
  const status = row.status ? ` ${row.status}` : ''
  const msg = row.response?.message || row.message || String(err)
  return `PocketBase${status}: ${msg}`
}

type RunGuard = {
  jobId: string
  videoId: string
  runToken: string
  abort: AbortController
}

let currentRun: RunGuard | null = null

export function startJobRun(jobId: string, videoId: string, runToken: string) {
  currentRun?.abort.abort()
  currentRun = {
    jobId,
    videoId,
    runToken,
    abort: new AbortController(),
  }
  return currentRun
}

export function endJobRun(jobId: string) {
  if (currentRun?.jobId === jobId) currentRun = null
}

export function abortJobRun() {
  currentRun?.abort.abort()
}

export function jobRunSignal() {
  return currentRun?.abort.signal
}

/** Señal para fetch: corta si el humano detuvo el job o si se cumple el timeout. */
export function jobFetchSignal(timeoutMs = 180_000): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs)
  const job = currentRun?.abort.signal
  return job ? AbortSignal.any([job, timeout]) : timeout
}

export function isAbortError(err: unknown) {
  if (!err || typeof err !== 'object') return false
  const name = (err as { name?: string }).name || ''
  const message = String((err as { message?: string }).message || '')
  return name === 'AbortError' || message.toLowerCase().includes('aborted')
}

export async function jobStillCurrent(
  pb: PocketBase,
  jobId: string,
  runToken: string,
) {
  try {
    const fresh = await pb.collection('jobs').getOne(jobId)
    const status = String(fresh.status || '')
    if (status === 'failed' || status === 'done') return false
    const token = String(
      ((fresh.payload as { run_token?: string } | undefined)?.run_token) || '',
    )
    if (!runToken) return !token
    return token === runToken
  } catch {
    return false
  }
}

async function runStillCurrent(pb: PocketBase) {
  if (!currentRun) return true
  return jobStillCurrent(pb, currentRun.jobId, currentRun.runToken)
}

export async function abortRunIfStopped(pb: PocketBase) {
  if (!currentRun) return false
  const live = await jobStillCurrent(pb, currentRun.jobId, currentRun.runToken)
  if (live) return false
  currentRun.abort.abort()
  return true
}

