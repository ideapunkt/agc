import { redirect303 } from '@/server/http'
import { reopenVideoStage, ReviewError, type ReopenTarget } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  try {
    const form = await req.formData()
    const pb = await authService()
    await reopenVideoStage(pb, account.accountId, id, {
      target: String(form.get('target') || '') as ReopenTarget,
      video_model: String(form.get('video_model') || '') || undefined,
      refresh_motion: form.get('refresh_motion') === '1' || form.get('refresh_motion') === 'on',
      rerun_all_clips: form.get('rerun_all_clips') === '1' || form.get('rerun_all_clips') === 'on',
      clip_retry: form.get('clip_retry') === '1',
    })
    return redirect303(req, `/app/videos/${id}?reopened=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
