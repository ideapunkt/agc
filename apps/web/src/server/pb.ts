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
