import { NextResponse } from 'next/server'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { assertAccountCanProduce, AccountError } from '@agc/shared'

const KEY_RE = /^[a-z0-9_-]{1,24}$/

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  try {
    assertAccountCanProduce(account)
  } catch (err) {
    const message = err instanceof AccountError ? err.message : 'Sin acceso'
    return redirect303(req, `/app?error=${encodeURIComponent(message)}`)
  }

  const form = await req.formData()
  const key = String(form.get('key') || '').trim().toLowerCase()
  const label = String(form.get('label') || '').trim().slice(0, 80) || key.toUpperCase()
  const file = form.get('file')

  if (!KEY_RE.test(key)) {
    return redirect303(
      req,
      '/app?error=La%20clave%20del%20logo%20debe%20ser%20corta%20(a%2C%20b%2C%20brujula)',
    )
  }
  if (!(file instanceof File) || file.size === 0) {
    return redirect303(req, '/app?error=Falta%20el%20archivo%20del%20logo')
  }
  if (file.size > 2_097_152) {
    return redirect303(req, '/app?error=El%20logo%20debe%20pesar%20menos%20de%202%20MB')
  }
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) {
    return redirect303(req, '/app?error=Formato%20de%20logo%20no%20soportado')
  }

  const pb = await authService()
  try {
    await pb.collection('brand_logos').create({
      user: user.id,
      account: account.accountId,
      key,
      label,
      file,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo guardar el logo'
    const friendly = /unique|duplicate/i.test(message)
      ? `Ya existe un logo con la clave "${key}"`
      : message
    return redirect303(req, `/app?error=${encodeURIComponent(friendly)}`)
  }
  return redirect303(req, '/app')
}
