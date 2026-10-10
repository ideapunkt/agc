import { redirect303 } from '@/server/http'
import { findImageModel, requestPortraitVariant, ReviewError } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { formHasDraft, saveDraftFromForm } from '@/server/review-forms'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const form = await req.formData()
  const model = findImageModel(String(form.get('portrait_model') || '')).key

  try {
    const pb = await authService()
    const gate = form.get('gate') === 'scene_images' ? 'scene_images' : 'script'
    if (formHasDraft(form, gate)) {
      await saveDraftFromForm(pb, account.accountId, id, form, gate)
    }
    await requestPortraitVariant(pb, account.accountId, id, model)
    return redirect303(req, `/app/videos/${id}?approved=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
