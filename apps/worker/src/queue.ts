import type PocketBase from 'pocketbase'
import type { ProductionProgress } from '@agc/shared'

const PROGRESS_FRESH_MS = 90_000

export async function releaseOrphanClaims(pb: PocketBase, workerId: string) {
  const page = await pb.collection('jobs').getList(1, 50, {
    filter: 'status = "claimed"',
    sort: 'claimed_at',
  })
  for (const job of page.items) {
    if (String(job.claimed_by) === workerId) continue
    console.warn(`job ${job.id} claimed huérfano · se reencola al arrancar`)
    await pb.collection('jobs').update(job.id, {
      status: 'pending',
      claimed_by: '',
      error: 'worker reiniciado; se reencola el montaje',
      run_after: new Date().toISOString(),
    })
  }
}

export async function releaseStaleClaims(pb: PocketBase, workerId: string, maxAgeMs = 2 * 60 * 1000) {
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString()
  const page = await pb.collection('jobs').getList(1, 20, {
    filter: `status = "claimed" && claimed_at != "" && claimed_at < "${cutoff}"`,
    sort: 'claimed_at',
  })
  for (const job of page.items) {
    if (String(job.claimed_by) === workerId) continue
    if (await jobProgressIsFresh(pb, String(job.video || ''))) continue
    console.warn(`job ${job.id} claimed huérfano · se reencola`)
    await pb.collection('jobs').update(job.id, {
      status: 'pending',
      claimed_by: '',
      error: 'worker anterior no terminó; se reencola el montaje',
      run_after: new Date().toISOString(),
    })
  }
}

async function jobProgressIsFresh(pb: PocketBase, videoId: string) {
  if (!videoId) return false
  try {
    const video = await pb.collection('videos').getOne(videoId)
    const progress = (video.progress || null) as ProductionProgress | null
    const updated = Date.parse(progress?.updatedAt || video.updated || '')
    return Number.isFinite(updated) && Date.now() - updated < PROGRESS_FRESH_MS
  } catch {
    return false
  }
}

export async function claimNextJob(pb: PocketBase, workerId: string) {
  const now = new Date().toISOString()
  const page = await pb.collection('jobs').getList(1, 5, {
    filter: `status = "pending" && (run_after = "" || run_after <= "${now}")`,
    sort: 'created',
  })
  for (const job of page.items) {
    const attempts = Number(job.attempts || 0) + 1
    await pb.collection('jobs').update(job.id, {
      status: 'claimed',
      claimed_by: workerId,
      claimed_at: now,
      attempts,
    })
    const claimed = await pb.collection('jobs').getOne(job.id)
    if (claimed.claimed_by === workerId && claimed.status === 'claimed') return claimed
  }
  return null
}
