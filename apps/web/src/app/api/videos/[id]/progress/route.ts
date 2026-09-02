import { NextResponse } from 'next/server'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { loadProductionQueue } from '@/server/queue'

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const pb = await authService()
  const video = await pb
    .collection('videos')
    .getFirstListItem(`id = "${id}" && account = "${account.accountId}"`)
  const draft = (video.draft || {}) as {
    scenes?: { onScreenTitle?: string; imageUrl?: string; clipPath?: string }[]
  }
  const stills = (draft.scenes || []).map((scene, index) => ({
    index,
    title: scene.onScreenTitle || `Escena ${index + 1}`,
    imageUrl: scene.imageUrl || '',
    hasClip: Boolean(scene.clipPath),
  }))
  const queue = await loadProductionQueue(pb, account.accountId, id)
  return NextResponse.json({
    status: video.status,
    stage: video.stage,
    review_gate: video.review_gate || '',
    slug: video.slug || '',
    progress: video.progress,
    error: video.error || null,
    video_model: video.video_model || '',
    stills,
    queue,
  })
}
