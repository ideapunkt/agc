import { NextRequest, NextResponse } from 'next/server'
import { AccountError, createAccountInvite } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAdmin } from '@/server/auth'
import { publicOrigin } from '@/server/http'

export async function POST(req: NextRequest) {
  const admin = await requireAdmin()
  const body = (await req.json().catch(() => ({}))) as { email?: string; account_id?: string }
  const email = String(body.email || '').trim()
  const accountId = String(body.account_id || '').trim()
  if (!email || !accountId) {
    return NextResponse.json({ error: 'Faltan email o cuenta.' }, { status: 400 })
  }

  const pb = await authService()
  try {
    await pb.collection('accounts').getOne(accountId)
    const invite = await createAccountInvite(pb, {
      accountId,
      email,
      invitedBy: admin.id,
    })
    await pb.collection('audit_log').create({
      user: admin.id,
      action: 'admin_invite_member',
      target_type: 'account',
      target_id: accountId,
      meta: { email, invite_id: invite.id },
    })
    return NextResponse.json({
      ok: true,
      url: `${publicOrigin(req)}/invite/${invite.token}`,
      email: invite.email,
      expiresAt: invite.expiresAt,
    })
  } catch (err) {
    const message = err instanceof AccountError || err instanceof Error ? err.message : 'Error'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
