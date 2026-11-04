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
    return redirect303(req, `/app/marca?error=${encodeURIComponent(message)}`)
  }

  const form = await req.formData()
  const key = String(form.get('key') || '').trim().toLowerCase()
  const label = String(form.get('label') || '').trim().slice(0, 80)
  const files = form.getAll('file').filter((item): item is File => item instanceof File && item.size > 0)

  if (!KEY_RE.test(key)) {
    return redirect303(
      req,
      '/app/marca?error=La%20clave%20del%20logo%20debe%20ser%20corta%20(a%2C%20b%2C%20brujula)',
    )
  }
  if (files.length === 0) {
    return redirect303(req, '/app/marca?error=Falta%20el%20archivo%20del%20logo')
  }

  const pb = await authService()
  const taken = new Set(
    (await pb.collection('brand_logos').getFullList({ filter: `account = "${account.accountId}"` })).map(
      (row) => String(row.key),
    ),
  )

  try {
    for (let index = 0; index < files.length; index++) {
      const file = files[index]
      if (!file) continue
      if (file.size > 2_097_152) {
        return redirect303(req, '/app/marca?error=El%20logo%20debe%20pesar%20menos%20de%202%20MB')
      }
      if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) {
        return redirect303(req, '/app/marca?error=Formato%20de%20logo%20no%20soportado')
      }
      const fileKey = allocLogoKey(key, file.name, index, files.length, taken)
      if (!fileKey) {
        return redirect303(req, `/app/marca?error=${encodeURIComponent(`Ya existe un logo con la clave "${key}"`)}`)
      }
      const fileLabel = (files.length === 1 ? label : '') || labelFromFile(file.name) || fileKey.toUpperCase()
      await pb.collection('brand_logos').create({
        user: user.id,
        account: account.accountId,
        key: fileKey,
        label: fileLabel.slice(0, 80),
        file,
      })
      taken.add(fileKey)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo guardar el logo'
    const friendly = /unique|duplicate/i.test(message)
      ? `Ya existe un logo con la clave "${key}"`
      : message
    return redirect303(req, `/app/marca?error=${encodeURIComponent(friendly)}`)
  }
  return redirect303(req, '/app/marca')
}

function labelFromFile(name: string) {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80)
}

function allocLogoKey(base: string, filename: string, index: number, total: number, taken: Set<string>) {
  if (total === 1) return taken.has(base) ? '' : base
  const stem = filename
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18)
  const seed = index === 0 ? base : stem || `${base}-${index + 1}`
  let candidate = seed.slice(0, 24)
  let n = 2
  while (taken.has(candidate) || !KEY_RE.test(candidate)) {
    candidate = `${base}-${n}`.slice(0, 24)
    n += 1
    if (n > 40) return ''
  }
  return candidate
}
