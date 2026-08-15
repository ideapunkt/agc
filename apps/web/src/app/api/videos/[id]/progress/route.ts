import { NextResponse } from 'next/server'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const pb = await authService()
  const video = await pb
    .collection('videos')
    .getFirstListItem(`id = "${id}" && account = "${account.accountId}"`)
  return NextResponse.json({
    status: video.status,
    stage: video.stage,
    progress: video.progress,
    error: video.error || null,
  })
}
