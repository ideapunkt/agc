import { createHmac, timingSafeEqual } from 'node:crypto'

const TTL_SEC = 6 * 60 * 60

function mediaSecret() {
  const secret = process.env.POCKETBASE_ADMIN_PASSWORD || ''
  if (secret.length < 8) throw new Error('Falta POCKETBASE_ADMIN_PASSWORD para firmar el archivo.')
  return secret
}

/** URL HTTPS temporal para que un proveedor externo lea un upload protegido. */
export function providerFileUrl(uploadId: string, ttlSec = TTL_SEC) {
  const exp = String(Math.floor(Date.now() / 1000) + ttlSec)
  const sig = signProviderFile(uploadId, exp)
  const base = (process.env.APP_URL || 'https://agc.ideapunkt.xyz').replace(/\/+$/, '')
  return `${base}/api/provider-files/${uploadId}?exp=${exp}&sig=${sig}`
}

export function verifyProviderFile(uploadId: string, exp: string, sig: string) {
  if (!/^\d{10}$/.test(exp)) return false
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false
  const expected = signProviderFile(uploadId, exp)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function signProviderFile(uploadId: string, exp: string) {
  return createHmac('sha256', mediaSecret()).update(`${uploadId}.${exp}`).digest('base64url')
}
