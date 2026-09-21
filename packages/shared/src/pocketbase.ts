import PocketBase from 'pocketbase'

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

export function pocketBaseUrl() {
  return (
    process.env.POCKETBASE_INTERNAL_URL ||
    process.env.POCKETBASE_URL ||
    'http://127.0.0.1:8090'
  ).replace(/\/+$/, '')
}

export function createServiceClient(url = pocketBaseUrl()) {
  const pb = new PocketBase(url)
  pb.autoCancellation(false)
  return attachOrigin(pb)
}

export async function authAsSuperuser(pb: PocketBase) {
  const email = process.env.POCKETBASE_ADMIN_EMAIL
  const password = process.env.POCKETBASE_ADMIN_PASSWORD
  if (!email || !password) {
    throw new Error('Faltan POCKETBASE_ADMIN_EMAIL / POCKETBASE_ADMIN_PASSWORD')
  }
  await pb.collection('_superusers').authWithPassword(email, password)
  return pb
}
