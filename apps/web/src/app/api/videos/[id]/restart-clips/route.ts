import { redirect303 } from '@/server/http'
import { restartAiClipsStage, ReviewError } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  try {
    const pb = await authService()
    await restartAiClipsStage(pb, account.accountId, id)
    return redirect303(req, `/app/videos/${id}?restarted=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
