import { redirect303 } from '@/server/http'
import { regenerateMotionScene, ReviewError } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { formHasDraft, saveDraftFromForm } from '@/server/review-forms'

/** Reescribe una escena del guión 100 % Remotion; guarda antes lo que ya editaste en el formulario. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const form = await req.formData()
  const scene = Number(form.get('scene'))

  if (!Number.isInteger(scene) || scene < 0) {
    return redirect303(req, `/app/videos/${id}?error=Escena%20inv%C3%A1lida`)
  }

  try {
    const pb = await authService()
    if (formHasDraft(form, 'script')) {
      await saveDraftFromForm(pb, account.accountId, id, form, 'script')
    }
    await regenerateMotionScene(pb, account.accountId, id, scene, String(form.get(`scene_${scene}_hint`) || ''))
    return redirect303(req, `/app/videos/${id}?approved=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
