import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { bumperLookFromFields } from '@agc/shared'

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const form = await req.formData()
  const brandName = String(form.get('brand_name') || '').trim().slice(0, 80)
  const contactUrl = String(form.get('contact_url') || '').trim().slice(0, 200)
  const contactPhone = String(form.get('contact_phone') || '').trim().slice(0, 40)
  const bumperLook = bumperLookFromFields({
    bgColor: String(form.get('bumper_bg') || ''),
    logoSizePct: String(form.get('bumper_logo_pct') || ''),
    contactSizePct: String(form.get('bumper_contact_pct') || ''),
  })
  const pb = await authService()
  await pb.collection('users').update(user.id, { brand_name: brandName })
  try {
    await pb.collection('users').update(user.id, {
      contact_url: contactUrl,
      contact_phone: contactPhone,
    })
  } catch {
    /* 010_contact no aplicada: el contacto viaja por proyecto */
  }
  try {
    await pb.collection('users').update(user.id, { bumper_look: bumperLook })
  } catch {
    /* 014_bumper_look no aplicada */
  }
  if (account.role === 'owner') {
    try {
      await pb.collection('accounts').update(account.accountId, { name: brandName || account.accountName })
    } catch {
      /* ignore */
    }
  }
  return redirect303(req, '/app/marca')
}
