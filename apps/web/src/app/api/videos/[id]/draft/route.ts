import { redirect303 } from '@/server/http'
import {
  ReviewError,
  selectCopyVariant,
  updateRealEstatePhotos,
  type ReviewGate,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { copyScenesFromForm, gateFromValue, photosFromForm, saveDraftFromForm } from '@/server/review-forms'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const form = await req.formData()
  const gate: ReviewGate = gateFromValue(form.get('gate'))

  try {
    const pb = await authService()
    if (gate === 'photo_order') {
      await updateRealEstatePhotos(pb, account.accountId, id, photosFromForm(form))
    } else if (gate === 'copy') {
      await selectCopyVariant(pb, account.accountId, id, String(form.get('copy_key') || ''), {
        title: String(form.get('copy_title') || '') || undefined,
        summary: String(form.get('copy_summary') || '') || undefined,
        narration: String(form.get('copy_narration') || '') || undefined,
        areaNarration: form.has('area_narration') ? String(form.get('area_narration') || '') : undefined,
        scenes: copyScenesFromForm(form),
      })
    } else {
      await saveDraftFromForm(pb, account.accountId, id, form, gate)
    }
    return redirect303(req, `/app/videos/${id}?saved=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
