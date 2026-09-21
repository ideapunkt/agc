/**
 * Cliente HTTP para la API de administración de PocketBase 0.23+.
 * Auth: POST /api/collections/_superusers/auth-with-password
 * Header: Authorization: Bearer <token>
 */
import { ExpectedError } from './errors.js'

export class PocketBaseError extends ExpectedError {
  constructor(message, info) {
    super(message)
    this.name = 'PocketBaseError'
    this.status = info.status
    this.method = info.method
    this.path = info.path
    this.response = info.body
  }
}

function formatFieldErrors(data, prefix = '') {
  if (!data || typeof data !== 'object') return []
  const lines = []
  for (const [key, value] of Object.entries(data)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && typeof value.message === 'string') {
      lines.push(`  · ${path}: ${value.message}${value.code ? ` (${value.code})` : ''}`)
    } else {
      lines.push(...formatFieldErrors(value, path))
    }
  }
  return lines
}

function buildMessage(method, path, status, body) {
  const head = `PocketBase ${status} en ${method} ${path}: ${body?.message ?? 'error desconocido'}`
  const details = formatFieldErrors(body?.data)
  return details.length ? `${head}\n${details.join('\n')}` : head
}

export function createClient({ url, adminEmail, adminPassword }) {
  if (!url) throw new ExpectedError('Falta POCKETBASE_URL en el entorno.')
  if (!adminEmail || !adminPassword) {
    throw new ExpectedError(
      'Faltan POCKETBASE_ADMIN_EMAIL / POCKETBASE_ADMIN_PASSWORD en el entorno.',
    )
  }

  const baseUrl = url.replace(/\/+$/, '')
  const originHeaders = {
    Origin: baseUrl,
    Referer: `${baseUrl}/_/`,
    'User-Agent': 'agc-pocketbase-client',
  }
  let token = null

  async function authenticate() {
    const candidates = [
      '/api/collections/_superusers/auth-with-password',
      '/api/admins/auth-with-password',
    ]
    let lastError = null
    for (const path of candidates) {
      const res = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...originHeaders },
        body: JSON.stringify({ identity: adminEmail, password: adminPassword }),
      })
      const body = await res.json().catch(() => null)
      if (res.ok && body?.token) {
        token = body.token
        return body.record || body.admin || null
      }
      lastError = new PocketBaseError(buildMessage('POST', path, res.status, body), {
        status: res.status,
        method: 'POST',
        path,
        body,
      })
      // 404 = endpoint inexistente (PB viejo / instancia sin _superusers); probar siguiente.
      if (res.status !== 404) break
    }
    throw lastError
  }

  async function ensureAuth() {
    if (!token) await authenticate()
    return token
  }

  async function request(method, path, opts = {}) {
    await ensureAuth()

    const url = new URL(baseUrl + path)
    for (const [key, value] of Object.entries(opts.query ?? {})) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      ...originHeaders,
    }
    let body = undefined
    if (opts.form) {
      body = opts.form
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }

    const res = await fetch(url, { method, headers, body })
    const text = await res.text()
    const parsed = text ? safeJson(text) : null

    if (res.status === 401 && opts.retryAuth !== false) {
      token = null
      return request(method, path, { ...opts, retryAuth: false })
    }
    if (!res.ok) {
      throw new PocketBaseError(buildMessage(method, path, res.status, parsed), {
        status: res.status,
        method,
        path,
        body: parsed,
      })
    }
    return parsed
  }

  return {
    baseUrl,
    authenticate,
    request,
    get: (path, query) => request('GET', path, { query }),
    post: (path, body) => request('POST', path, { body }),
    patch: (path, body) => request('PATCH', path, { body }),
    delete: (path) => request('DELETE', path),
    postForm: (path, form) => request('POST', path, { form }),
    patchForm: (path, form) => request('PATCH', path, { form }),
  }
}

function safeJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return { message: text.slice(0, 500) }
  }
}

export function pocketBaseUrlFromEnv() {
  return (
    process.env.POCKETBASE_INTERNAL_URL ||
    process.env.POCKETBASE_URL ||
    ''
  ).replace(/\/+$/, '')
}

export function clientFromEnv() {
  return createClient({
    url: pocketBaseUrlFromEnv(),
    adminEmail: process.env.POCKETBASE_ADMIN_EMAIL,
    adminPassword: process.env.POCKETBASE_ADMIN_PASSWORD,
  })
}
