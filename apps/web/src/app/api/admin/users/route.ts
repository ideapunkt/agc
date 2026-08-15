import { NextRequest } from 'next/server'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAdmin } from '@/server/auth'

export async function POST(req: NextRequest) {
  const admin = await requireAdmin()
  const form = await req.formData()
  const userId = String(form.get('user_id') || '').trim()
  if (!userId) return redirect303(req, '/admin')

  const pb = await authService()
  const action = String(form.get('action') || 'quota')

  if (action === 'toggle_admin') {
    if (userId === admin.id) {
      return redirect303(req, `/admin/users/${userId}?error=No+pod%C3%A9s+quitarte+tu+propio+admin`)
    }
    const target = await pb.collection('users').getOne(userId)
    const next = !target.is_admin
    await pb.collection('users').update(userId, { is_admin: next })
    await pb.collection('audit_log').create({
      user: admin.id,
      action: 'toggle_user_admin',
      target_type: 'user',
      target_id: userId,
      meta: { is_admin: next },
    })
  } else if (action === 'quota') {
    // Legacy: redirect quota edits to owned account
    const quota = Math.max(0, Number(form.get('quota_override') || 0))
    const accounts = await pb.collection('accounts').getList(1, 1, { filter: `owner = "${userId}"` })
    if (accounts.items[0]) {
      await pb.collection('accounts').update(accounts.items[0].id, { quota_override: quota })
      await pb.collection('audit_log').create({
        user: admin.id,
        action: 'update_account_quota',
        target_type: 'account',
        target_id: accounts.items[0].id,
        meta: { quota_override: quota, via: 'user' },
      })
    }
  }

  const returnTo = String(form.get('return_to') || '').trim()
  if (returnTo.startsWith('/admin')) return redirect303(req, returnTo)
  return redirect303(req, `/admin/users/${userId}`)
}
