import { NextRequest } from 'next/server'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAdmin } from '@/server/auth'

export async function POST(req: NextRequest) {
  const admin = await requireAdmin()
  const form = await req.formData()
  const accountId = String(form.get('account_id') || '').trim()
  if (!accountId) return redirect303(req, '/admin')

  const quota = Math.max(0, Math.floor(Number(form.get('quota_override') || 0)))
  const pb = await authService()
  await pb.collection('accounts').update(accountId, { quota_override: quota })
  await pb.collection('audit_log').create({
    user: admin.id,
    action: 'update_account_quota',
    target_type: 'account',
    target_id: accountId,
    meta: { quota_override: quota },
  })

  const returnTo = String(form.get('return_to') || '').trim()
  if (returnTo.startsWith('/admin')) return redirect303(req, returnTo)
  return redirect303(req, '/admin')
}
