import http from 'node:http'
import { appendProgress, authAsSuperuser, createServiceClient } from '@agc/shared'
import { claimNextJob, releaseStaleClaims } from './queue.js'
import { produceVideo } from './pipeline/produce.js'
import { produceAiVideo } from './pipeline/produce-ai.js'
import { produceRealEstate } from './pipeline/produce-real-estate.js'
import { produceSocialPost } from './pipeline/produce-social.js'
import type { JobRow, ProduceResult } from './pipeline/common.js'

const PORT = Number(process.env.PORT || 3001)
const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY || 1)
const WORKER_ID = `worker-${process.pid}`

const pb = createServiceClient()
await authAsSuperuser(pb)

let busy = 0
let stopping = false
let schemaWarned = false

function producerFor(type: string): ((job: JobRow) => Promise<ProduceResult>) | null {
  switch (type) {
    // produce_video y produce_news_video son los tipos del fork original.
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
    default:
      return null
  }
}

function isMissingSchema(err: unknown) {
  const msg = err && typeof err === 'object' ? (err as { message?: string }).message : ''
  return typeof msg === 'string' && msg.includes('Missing collection context')
}

async function tick() {
  if (stopping || busy >= CONCURRENCY) return
  let job
  try {
    await releaseStaleClaims(pb, WORKER_ID)
    job = await claimNextJob(pb, WORKER_ID)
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
    throw err
  }
  if (!job) return
  busy += 1
  const type = String(job.type || 'produce_stock_video')
  console.log(`job ${job.id} · ${type} · video=${job.video || ''}`)
  try {
    const produce = producerFor(type)
    if (!produce) throw new Error(`Tipo de job desconocido: ${type}`)
    const result = await produce(job)
    if ('abandoned' in result && result.abandoned) return
    if ('paused' in result && result.paused) return
    await pb.collection('jobs').update(job.id, { status: 'done', error: '' })
  } catch (err) {
    const message = formatJobError(err)
    console.error(`job ${job.id} falló:`, message)
    const attempts = Number(job.attempts || 0)
    await pb.collection('jobs').update(job.id, {
      status: attempts >= 2 ? 'failed' : 'pending',
      error: message.slice(0, 3900),
      run_after: new Date(Date.now() + 15_000).toISOString(),
    })
    if (job.video) {
      let prevProgress = null
      try {
        const video = await pb.collection('videos').getOne(job.video as string)
        prevProgress = video.progress
      } catch {
        /* keep empty */
      }
      await pb.collection('videos').update(job.video as string, {
        status: attempts >= 2 ? 'failed' : 'queued',
        error: message.slice(0, 1900),
        progress: appendProgress(prevProgress, {
          phase: attempts >= 2 ? 'failed' : 'queued',
          percent: attempts >= 2 ? 0 : 4,
          etaSec: attempts >= 2 ? null : 30,
          message: attempts >= 2 ? 'Error en producción' : 'Reintentando',
          line: `error ${message.slice(0, 180)}`,
        }),
      })
    }
  } finally {
    busy -= 1
  }
}

setInterval(() => {
  tick().catch((err) => console.error(err))
}, 2000)

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ ok: true, service: 'worker', busy, stopping }))
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`agc worker ${WORKER_ID} health :${PORT}`)
})

process.on('SIGTERM', () => {
  stopping = true
  setTimeout(() => process.exit(0), 20_000).unref()
})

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
