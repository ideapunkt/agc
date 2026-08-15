import { createHash, randomBytes } from 'node:crypto'
import { API_KEY_PREFIX } from './constants'

export function generateApiKey(): { raw: string; hash: string; prefix: string } {
  const raw = `${API_KEY_PREFIX}${randomBytes(24).toString('hex')}`
  return { raw, hash: hashApiKey(raw), prefix: raw.slice(0, 12) }
}

export function hashApiKey(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

export function looksLikeApiKey(value: string): boolean {
  return value.startsWith(API_KEY_PREFIX) && value.length >= 20
}
