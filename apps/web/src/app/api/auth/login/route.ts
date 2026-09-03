import { NextRequest } from 'next/server'
import { COOKIE_NAME } from '@agc/shared'
import { publicAuthError, servicePb } from '@/server/pb'
import { SESSION_COOKIE_OPTS } from '@/server/auth'
import { redirect303 } from '@/server/http'

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const email = String(form.get('email') || '')
  const password = String(form.get('password') || '')
  const nextRaw = String(form.get('next') || '/app')
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/app'
  const pb = servicePb()
  try {
    const auth = await pb.collection('users').authWithPassword(email, password)
    const res = redirect303(req, next)
    res.cookies.set(COOKIE_NAME, auth.token, SESSION_COOKIE_OPTS)
    return res
  } catch (err) {
    const q = new URLSearchParams({
      error: publicAuthError(err, 'Email o contraseña incorrectos'),
    })
    if (next !== '/app') q.set('next', next)
    return redirect303(req, `/login?${q}`)
  }
}
