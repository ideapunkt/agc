import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  COOKIE_NAME,
  ensurePersonalAccount,
  getActiveAccountContext,
  type AccountContext,
} from '@agc/shared'
import { authService, getSessionUser } from './pb'

export const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24 * 7,
}

export const FLASH_COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 120,
}

export async function requireUser() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  return user
}

export async function requireAdmin() {
  const user = await requireUser()
  if (!user.is_admin) redirect('/app')
  return user
}

export async function requireAccount(): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>
  account: AccountContext
}> {
  const user = await requireUser()
  const pb = await authService()
  let account: AccountContext
  try {
    account = await getActiveAccountContext(pb, user.id)
  } catch {
    account = await ensurePersonalAccount(pb, user.id)
  }
  return { user, account }
}

export async function setSessionCookie(token: string) {
  const jar = await cookies()
  jar.set(COOKIE_NAME, token, SESSION_COOKIE_OPTS)
}

export async function clearSessionCookie() {
  const jar = await cookies()
  jar.delete(COOKIE_NAME)
}

export const FLASH_KEY = 'agc_flash_key'

export async function setFlashKey(raw: string) {
  const jar = await cookies()
  jar.set(FLASH_KEY, raw, FLASH_COOKIE_OPTS)
}

export async function consumeFlashKey() {
  const jar = await cookies()
  return jar.get(FLASH_KEY)?.value ?? null
}
