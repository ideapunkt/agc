import { NextResponse } from 'next/server'
import { env } from './env'

/** Origen público (nunca 0.0.0.0). Preferí APP_URL detrás de Coolify/Cloudflare. */
export function publicOrigin(req: Request): string {
  const fromEnv = env('APP_URL').replace(/\/+$/, '')
  if (fromEnv && !isLoopbackHost(fromEnv)) return fromEnv

  const proto = req.headers.get('x-forwarded-proto') || 'https'
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || ''
  if (host && !host.startsWith('0.0.0.0') && !host.startsWith('127.0.0.1')) {
    return `${proto}://${host}`
  }

  if (fromEnv) return fromEnv
  throw new Error('Falta APP_URL (ej. https://agc.ideapunkt.xyz) para redirects.')
}

function isLoopbackHost(url: string) {
  try {
    const { hostname } = new URL(url)
    return hostname === '0.0.0.0' || hostname === '127.0.0.1' || hostname === 'localhost'
  } catch {
    return true
  }
}

export function redirect303(req: Request, pathname: string) {
  return NextResponse.redirect(new URL(pathname, `${publicOrigin(req)}/`), 303)
}
