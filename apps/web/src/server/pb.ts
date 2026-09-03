import 'server-only'
import { cookies } from 'next/headers'
import { COOKIE_NAME, createServiceClient } from '@agc/shared'
import { env } from './env'

export function servicePb() {
  return createServiceClient(env('POCKETBASE_URL', 'http://127.0.0.1:8090'))
}

export async function authService() {
  const pb = servicePb()
  const email = env('POCKETBASE_ADMIN_EMAIL')
  const password = env('POCKETBASE_ADMIN_PASSWORD')
  if (!email || !password) {
    throw new Error(
      'Faltan POCKETBASE_ADMIN_EMAIL o POCKETBASE_ADMIN_PASSWORD. Ponlas en el .env.local de la raíz del repo.',
    )
  }
  await pb.collection('_superusers').authWithPassword(email, password)
  return pb
}

export async function readSessionToken() {
  const jar = await cookies()
  return jar.get(COOKIE_NAME)?.value ?? null
}

/** Mensaje usable en el formulario. PocketBase suele devolver solo "Failed to create record." */
export function publicAuthError(err: unknown, fallback: string) {
  const data =
    err && typeof err === 'object' && 'data' in err
      ? (err as { data?: { message?: string; data?: Record<string, { message?: string; code?: string }> } }).data
      : undefined
  const fields = data?.data || {}
  if (fields.email?.code === 'validation_not_unique' || /already in use/i.test(fields.email?.message || '')) {
    return 'Ese email ya tiene cuenta. Entrá con la contraseña o recuperála en el admin de PocketBase.'
  }
  if (fields.username?.code === 'validation_not_unique') {
    return 'Ese nombre de usuario ya existe. Probá con otro email.'
  }
  const firstField = Object.values(fields).find((row) => row?.message)?.message
  if (firstField) return firstField
  const raw = data?.message || (err instanceof Error ? err.message : '')
  if (/Failed to authenticate/i.test(raw)) return fallback
  if (/Failed to create record/i.test(raw)) {
    return 'No se pudo crear la cuenta. Si ese email ya existe, usá Entrar. Si es nuevo, revisá que la contraseña tenga 8+ caracteres.'
  }
  if (raw && !/fetch|ECONN|network/i.test(raw)) return raw
  if (/fetch|ECONN|network/i.test(String(raw))) {
    return 'No se pudo hablar con la base. Revisá POCKETBASE_URL.'
  }
  return fallback
}

function usernameFromEmail(email: string) {
  const local = (email.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16)
  const suffix = Math.random().toString(36).slice(2, 8)
  return `${local || 'user'}_${suffix}`
}

export { usernameFromEmail }

export async function getSessionUser() {
  const token = await readSessionToken()
  if (!token) return null
  const pb = servicePb()
  pb.authStore.save(token, null)
  try {
    await pb.collection('users').authRefresh()
    return pb.authStore.model
  } catch {
    return null
  }
}
