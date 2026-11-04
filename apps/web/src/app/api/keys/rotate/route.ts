import { NextRequest } from 'next/server'
import { generateApiKey } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount, setFlashKey } from '@/server/auth'
import { redirect303 } from '@/server/http'

export async function POST(req: NextRequest) {
  const { user, account } = await requireAccount()
  const pb = await authService()
  const active = await pb.collection('api_keys').getFullList({
    filter: `user = "${user.id}" && revoked_at = null`,
  })
  const now = new Date().toISOString()
  for (const key of active) {
    await pb.collection('api_keys').update(key.id, { revoked_at: now })
  }
  const next = generateApiKey()
  await pb.collection('api_keys').create({
    user: user.id,
    account: account.accountId,
    key_hash: next.hash,
    prefix: next.prefix,
  })
  await pb.collection('audit_log').create({
    user: user.id,
    action: 'rotate_api_key',
    target_type: 'api_key',
    meta: { account_id: account.accountId },
  })
  await setFlashKey(next.raw)
  return redirect303(req, '/app/conexion')
}
