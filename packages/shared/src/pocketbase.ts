import PocketBase, { BaseAuthStore } from 'pocketbase'

/** Renueva el token si vence en menos de esto. El default de PocketBase es 7 días. */
const REFRESH_BEFORE_SEC = 30 * 60

const recovered = new WeakSet<PocketBase>()

function attachOrigin(pb: PocketBase) {
  const origin = pb.baseUrl.replace(/\/+$/, '')
  pb.beforeSend = (url, options) => {
    options.headers = Object.assign({}, options.headers, {
      Origin: origin,
      Referer: `${origin}/_/`,
    })
    return { url, options }
  }
  return pb
}

function superuserCredentials() {
  const email = process.env.POCKETBASE_ADMIN_EMAIL
  const password = process.env.POCKETBASE_ADMIN_PASSWORD
  if (!email || !password) {
    throw new Error('Faltan POCKETBASE_ADMIN_EMAIL / POCKETBASE_ADMIN_PASSWORD')
  }
  return { email, password }
}

function isSuperuserForbidden(err: unknown) {
  if (!err || typeof err !== 'object') return false
  const row = err as { status?: number; message?: string; response?: { message?: string } }
  if (row.status !== 403) return false
  const msg = `${row.message || ''} ${row.response?.message || ''}`
  return msg.includes('Only superusers')
}

async function loginSuperuser(pb: PocketBase) {
  const { email, password } = superuserCredentials()
  // El SDK no declara autoRefreshThreshold en RecordOptions, pero lo lee en superusuarios.
  await pb.collection('_superusers').authWithPassword(email, password, {
    autoRefreshThreshold: REFRESH_BEFORE_SEC,
  } as never)
}

function installSuperuserRecovery(pb: PocketBase) {
  if (recovered.has(pb)) return
  recovered.add(pb)
  const send = pb.send.bind(pb)
  let refreshing: Promise<void> | null = null

  pb.send = (async (path: string, options: Parameters<PocketBase['send']>[1]) => {
    try {
      return await send(path, options)
    } catch (err) {
      if (!isSuperuserForbidden(err) || String(path).includes('/auth-with-password')) throw err
      if (!refreshing) {
        console.warn('[agc] PocketBase rechazó la sesión de superusuario; vuelvo a entrar')
        refreshing = loginSuperuser(pb).finally(() => {
          refreshing = null
        })
      }
      await refreshing
      return await send(path, options)
    }
  }) as PocketBase['send']
}

export function pocketBaseUrl() {
  return (
    process.env.POCKETBASE_INTERNAL_URL ||
    process.env.POCKETBASE_URL ||
    'http://127.0.0.1:8090'
  ).replace(/\/+$/, '')
}

export function createServiceClient(url = pocketBaseUrl()) {
  const pb = new PocketBase(url, new BaseAuthStore())
  pb.autoCancellation(false)
  return attachOrigin(pb)
}

export async function authAsSuperuser(pb: PocketBase) {
  await loginSuperuser(pb)
  installSuperuserRecovery(pb)
  return pb
}
