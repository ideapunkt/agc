import { applyCaptionLook, captionLookFromFields, ReviewError } from '@agc/shared'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  try {
    const form = await req.formData()
    const pb = await authService()
    const result = await applyCaptionLook(
      pb,
      account.accountId,
      id,
      captionLookFromFields({
        font: String(form.get('caption_font') || ''),
        sizePct: String(form.get('caption_size_pct') || ''),
        placement: String(form.get('caption_placement') || ''),
        highlight: String(form.get('caption_highlight') || ''),
      }),
    )
    const q = !result.queued ? 'saved=1' : result.restyle ? 'captions=1' : 'resumed=1'
    return redirect303(req, `/app/videos/${id}?${q}`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
