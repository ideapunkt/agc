import type PocketBase from 'pocketbase'
import type { ProductionProgress, ProductionQueue } from '@agc/shared'

/** Quién ocupa el único slot del worker y cuántos pending hay delante. */
export async function loadProductionQueue(
  pb: PocketBase,
  accountId: string,
  videoId: string,
): Promise<ProductionQueue> {
  const empty: ProductionQueue = { pendingAhead: 0, blocking: null }
  try {
    const claimed = await pb.collection('jobs').getList(1, 8, {
      filter: 'status = "claimed"',
      sort: '-claimed_at',
    })
    if (claimed.items.some((job) => String(job.video || '') === videoId)) return empty

    const pending = await pb.collection('jobs').getList(1, 40, {
      filter: 'status = "pending"',
      sort: 'created',
    })
    const index = pending.items.findIndex((job) => String(job.video || '') === videoId)
    const pendingAhead = index >= 0 ? index : pending.items.length

    let blocking: ProductionQueue['blocking'] = null
    for (const job of claimed.items) {
      const otherId = String(job.video || '')
      if (!otherId || otherId === videoId) continue
      try {
        const video = await pb.collection('videos').getOne(otherId)
        const progress = (video.progress || {}) as ProductionProgress
        const sameAccount = String(video.account || '') === accountId
        blocking = {
          videoId: sameAccount ? otherId : '',
          sameAccount,
          claimedAt: String(job.claimed_at || video.updated || ''),
          phase: String(progress.phase || video.status || ''),
        }
      } catch {
        blocking = {
          videoId: '',
          sameAccount: false,
          claimedAt: String(job.claimed_at || ''),
          phase: 'claimed',
        }
      }
      break
    }
    return { pendingAhead, blocking }
  } catch {
    return empty
  }
}
