import { NextRequest } from 'next/server'
import { generateApiKey, COOKIE_NAME, ensurePersonalAccount } from '@agc/shared'
import { authService, servicePb } from '@/server/pb'
import { FLASH_COOKIE_OPTS, FLASH_KEY, SESSION_COOKIE_OPTS } from '@/server/auth'
import { redirect303 } from '@/server/http'
import { env } from '@/server/env'

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData()
    const name = String(form.get('name') || '').trim()
    const email = String(form.get('email') || '').trim()
    const password = String(form.get('password') || '')
    const nextRaw = String(form.get('next') || '/app')
    const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/app'
    if (password.length < 8) {
      return redirect303(req, `/register?error=La+contraseña+debe+tener+8+caracteres&next=${encodeURIComponent(next)}`)
    }

    const admin = await authService()
    const existing = await admin.collection('users').getList(1, 1)
    const isFirst = existing.totalItems === 0

    const isInviteSignup = next.startsWith('/invite/')
    await admin.collection('users').create({
      email,
      password,
      passwordConfirm: password,
      name,
      emailVisibility: false,
      // Solo el primer usuario (o el email de admin de instancia) es superadmin.
      // Quienes entran por invitación de equipo nunca ven /admin.
      is_admin: !isInviteSignup && (isFirst || email === env('POCKETBASE_ADMIN_EMAIL')),
    })

    const userPb = servicePb()
    const auth = await userPb.collection('users').authWithPassword(email, password)
    const account = await ensurePersonalAccount(admin, auth.record.id)
    const key = generateApiKey()
    await admin.collection('api_keys').create({
      user: auth.record.id,
      account: account.accountId,
      key_hash: key.hash,
      prefix: key.prefix,
    })
    await admin.collection('audit_log').create({
      user: auth.record.id,
      action: 'register',
      target_type: 'user',
      target_id: auth.record.id,
      meta: { account_id: account.accountId },
    })
    const res = redirect303(req, next)
    res.cookies.set(COOKIE_NAME, auth.token, SESSION_COOKIE_OPTS)
    res.cookies.set(FLASH_KEY, key.raw, FLASH_COOKIE_OPTS)
    return res
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo crear la cuenta'
    return redirect303(req, `/register?error=${encodeURIComponent(message)}`)
  }
}
