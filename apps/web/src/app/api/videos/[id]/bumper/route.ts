import { applyBumperLook, bumperLookFromFields, ReviewError } from '@agc/shared'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  try {
    const form = await req.formData()
    const pb = await authService()
    await applyBumperLook(
      pb,
      account.accountId,
      id,
      bumperLookFromFields({
        bgColor: String(form.get('bumper_bg') || ''),
        logoSizePct: String(form.get('bumper_logo_pct') || ''),
        contactSizePct: String(form.get('bumper_contact_pct') || ''),
      }),
      form.has('logo') ? String(form.get('logo') || '') : undefined,
    )
    return redirect303(req, `/app/videos/${id}?saved=1`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
