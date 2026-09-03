import { applyVideoLook, parseVideoLookKey, ReviewError } from '@agc/shared'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  try {
    const form = await req.formData()
    const pb = await authService()
    await applyVideoLook(pb, account.accountId, id, parseVideoLookKey(String(form.get('video_look') || '')))
    return redirect303(req, `/app/videos/${id}?saved=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
