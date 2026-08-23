import { redirect303 } from '@/server/http'
import { regenerateSceneImage, ReviewError } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { formHasDraft, saveDraftFromForm } from '@/server/review-forms'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const form = await req.formData()
  const scene = Number(form.get('scene'))

  if (!Number.isInteger(scene) || scene < 0 || scene > 11) {
    return redirect303(req, `/app/videos/${id}?error=Escena%20inv%C3%A1lida`)
  }

  try {
    const pb = await authService()
    if (formHasDraft(form, 'scene_images')) {
      await saveDraftFromForm(pb, account.accountId, id, form, 'scene_images')
    }
    await regenerateSceneImage(pb, account.accountId, id, scene)
    return redirect303(req, `/app/videos/${id}?approved=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
