import http from 'node:http'
import { appendProgress, authAsSuperuser, createServiceClient } from '@agc/shared'
import { startWorkDirCleanup } from './cleanup.js'
import { preflight } from './preflight.js'
import { claimNextJob, releaseOrphanClaims, releaseStaleClaims } from './queue.js'
import { produceVideo } from './pipeline/produce.js'
import { produceAiVideo } from './pipeline/produce-ai.js'
import { produceRealEstate } from './pipeline/produce-real-estate.js'
import { produceSocialPost } from './pipeline/produce-social.js'
import { produceRecording } from './pipeline/produce-recording.js'
import {
  abortRunIfStale,
  abortRunIfStopped,
  activeJobIds,
  activeRuns,
  endJobRun,
  isJobStoppedError,
  jobStillCurrent,
  runWithJob,
  startJobRun,
  type JobRow,
  type ProduceResult,
} from './pipeline/common.js'

const PORT = Number(process.env.PORT || 3001)
const CONCURRENCY = Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2))
const WORKER_ID = `worker-${process.pid}`

const checks = await preflight()
for (const warning of checks.warnings) console.warn(`[preflight] ${warning}`)
if (checks.errors.length) {
  for (const error of checks.errors) console.error(`[preflight] ${error}`)
  console.error('[preflight] El worker no arranca hasta resolver lo anterior.')
  process.exit(1)
}

startWorkDirCleanup()

const pb = createServiceClient()
await authAsSuperuser(pb)

let busy = 0
let claiming = false
let stopping = false
let schemaWarned = false
let staleSince = 0

function producerFor(type: string): ((job: JobRow) => Promise<ProduceResult>) | null {
  switch (type) {
    case 'produce_stock_video':
    case 'produce_video':
    case 'produce_news_video':
      return (job) => produceVideo(pb, job)
    case 'produce_ai_video':
      return (job) => produceAiVideo(pb, job)
    case 'produce_real_estate':
      return (job) => produceRealEstate(pb, job)
    case 'produce_social_post':
      return (job) => produceSocialPost(pb, job)
    case 'produce_recording':
      return (job) => produceRecording(pb, job)
    default:
      return null
  }
}

function isMissingSchema(err: unknown) {
  const msg = err && typeof err === 'object' ? (err as { message?: string }).message : ''
  return typeof msg === 'string' && msg.includes('Missing collection context')
}

function runTokenOf(job: JobRow) {
  return String(((job.payload as { run_token?: string } | undefined)?.run_token) || '')
}

async function tick() {
  try {
    await releaseStaleClaims(pb, WORKER_ID)
  } catch (err) {
    if (isMissingSchema(err)) {
      if (!schemaWarned) {
        console.error(
          '[worker] PocketBase no tiene la colección jobs. En Coolify tiene que correr el servicio migrate contra http://pocketbase:8090.',
        )
        schemaWarned = true
      }
      return
    }
    console.error(
      '[worker] no pude liberar claims viejos:',
      err instanceof Error ? err.message : err,
    )
  }

  if (busy > 0) {
    await abortRunIfStopped(pb)
    const stale = await abortRunIfStale(pb)
    if (stale) {
      if (!staleSince) staleSince = Date.now()
      else if (Date.now() - staleSince > 30_000) {
        console.error('watchdog · produce no abortó; el proceso sale para liberar el slot')
        process.exit(1)
      }
    } else {
      staleSince = 0
    }
  }
  if (stopping || busy >= CONCURRENCY || claiming) return

  claiming = true
  let job
  try {
    job = await claimNextJob(pb, WORKER_ID)
  } catch (err) {
    claiming = false
    if (isMissingSchema(err)) return
    throw err
  }
  if (!job) {
    claiming = false
    return
  }
  busy += 1
  claiming = false
  const type = String(job.type || 'produce_stock_video')
  const videoId = String(job.video || '')
  const runToken = runTokenOf(job)
  const guard = startJobRun(job.id, videoId, runToken)
  console.log(`job ${job.id} · ${type} · video=${videoId}`)
  try {
    await runWithJob(guard, async () => {
      await markJobClaimed(videoId, type)
      const produce = producerFor(type)
      if (!produce) throw new Error(`Tipo de job desconocido: ${type}`)
      const result = await produce(job)
      if ('abandoned' in result && result.abandoned) return
      if ('paused' in result && result.paused) return
      if (!(await jobStillCurrent(pb, job.id, runToken))) return
      await pb.collection('jobs').update(job.id, { status: 'done', error: '' })
    })
  } catch (err) {
    if (isJobStoppedError(err)) {
      console.log(`job ${job.id} detenido`)
      return
    }
    if (!(await jobStillCurrent(pb, job.id, runToken))) {
      console.log(`job ${job.id} abandonado · el humano cortó la corrida`)
      return
    }
    const message = briefJobError(formatJobError(err))
    console.error(`job ${job.id} falló:`, message)
    const attempts = Number(job.attempts || 0)
    const killed = isRenderProcessKilled(message)
    const giveUp = killed ? attempts >= 4 : attempts >= 2
    await pb.collection('jobs').update(job.id, {
      status: giveUp ? 'failed' : 'pending',
      error: message.slice(0, 3900),
      run_after: new Date(Date.now() + 15_000).toISOString(),
    })
    if (job.video) {
      let prevProgress = null
      try {
        const video = await pb.collection('videos').getOne(job.video as string)
        prevProgress = video.progress
      } catch {
        return
      }
      await pb.collection('videos').update(job.video as string, {
        status: giveUp ? 'failed' : 'queued',
        error: message.slice(0, 1900),
        progress: appendProgress(prevProgress, {
          phase: giveUp ? 'failed' : 'queued',
          percent: giveUp ? 0 : 4,
          etaSec: giveUp ? null : 30,
          message: giveUp ? 'Error en producción' : 'Reintentando',
          line: `error ${message.slice(0, 180)}`,
        }),
      })
    }
  } finally {
    endJobRun(job.id)
    busy -= 1
  }
}

try {
  await releaseOrphanClaims(pb, WORKER_ID)
} catch (err) {
  console.warn('boot reencola omitido:', err instanceof Error ? err.message : err)
}

setInterval(() => {
  tick().catch((err) => console.error(err))
}, 2000)

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(
    JSON.stringify({
      ok: true,
      service: 'worker',
      busy,
      concurrency: CONCURRENCY,
      stopping,
      jobs: activeJobIds(),
    }),
  )
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`agc worker ${WORKER_ID} health :${PORT}`)
})

process.on('SIGTERM', () => {
  if (stopping) return
  stopping = true
  console.warn('[worker] SIGTERM · reencolo el job en curso')
  void releaseJobsForShutdown().finally(() => {
    process.exit(0)
  })
})

async function releaseJobsForShutdown() {
  const pending = activeRuns().map(async (run) => {
    run.abort.abort()
    try {
      const job = await pb.collection('jobs').getOne(run.jobId)
      if (String(job.status) !== 'claimed') return
      let rendering = false
      if (run.videoId) {
        try {
          const video = await pb.collection('videos').getOne(run.videoId)
          rendering = String((video.progress as { phase?: string } | null)?.phase || '') === 'render'
        } catch {
          rendering = false
        }
      }
      await pb.collection('jobs').update(run.jobId, {
        status: 'pending',
        claimed_by: '',
        error: '',
        payload: {
          ...((job.payload as Record<string, unknown>) || {}),
          run_token: crypto.randomUUID(),
          ...(rendering ? { assemble: 'ffmpeg', resume_from: 'tts' } : {}),
        },
        run_after: new Date().toISOString(),
      })
      if (run.videoId) {
        await pb.collection('videos').update(run.videoId, {
          status: 'queued',
          stage: 'queued',
          error: '',
        })
      }
    } catch (err) {
      console.error('[worker] no pude reencolar al apagar:', err instanceof Error ? err.message : err)
    }
  })
  await Promise.race([
    Promise.all(pending),
    new Promise((resolve) => setTimeout(resolve, 15_000)),
  ])
}

function isRenderProcessKilled(message: string) {
  return (
    /Compositor (?:exited|quit) with signal SIG(TERM|KILL)/.test(message) ||
    /renderMedia\(\) got cancelled/.test(message)
  )
}

function briefJobError(message: string) {
  const cut = message.split(' at ')[0]?.trim() || message
  return cut.slice(0, 500)
}

function firstPhase(type: string) {
  if (type === 'produce_real_estate') return 'photos'
  if (type === 'produce_social_post') return 'layout'
  if (type === 'produce_recording') return 'script'
  return 'script'
}

async function markJobClaimed(videoId: string, type: string) {
  if (!videoId) return
  try {
    const video = await pb.collection('videos').getOne(videoId)
    const queued = String(video.status || '') === 'queued'
    const phase = firstPhase(type)
    await pb.collection('videos').update(videoId, {
      ...(queued ? { status: phase, stage: phase, error: '' } : {}),
      progress: appendProgress(video.progress, {
        phase: queued ? phase : undefined,
        percent: queued ? 4 : undefined,
        etaSec: queued ? 40 : undefined,
        message: queued ? 'Worker tomó el job' : String((video.progress as { message?: string } | null)?.message || 'Worker tomó el job'),
        line: `claimed ${WORKER_ID} · ${type}`,
      }),
    })
  } catch (err) {
    console.warn('claim progress omitido:', err instanceof Error ? err.message : err)
  }
}

function formatJobError(err: unknown) {
  if (!err || typeof err !== 'object') return String(err)
  const row = err as {
    message?: string
    status?: number
    response?: { message?: string }
    originalError?: { status?: number }
  }
  const status = row.status || row.originalError?.status
  const msg = row.response?.message || row.message || String(err)
  if (status) return `PocketBase ${status}: ${msg}`
  return msg
}
