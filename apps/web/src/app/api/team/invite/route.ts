import { NextRequest, NextResponse } from 'next/server'
import {
  AccountError,
  assertAccountOwner,
  createAccountInvite,
  revokeAccountInvite,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { publicOrigin, redirect303 } from '@/server/http'

export async function POST(req: NextRequest) {
  const { user, account } = await requireAccount()
  try {
    assertAccountOwner(account)
  } catch (err) {
    const message = err instanceof AccountError ? err.message : 'Sin permiso'
    if (req.headers.get('content-type')?.includes('application/json')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return redirect303(req, `/app/equipo?error=${encodeURIComponent(message)}`)
  }

  const pb = await authService()
  const contentType = req.headers.get('content-type') || ''

  if (contentType.includes('application/json')) {
    try {
      const body = (await req.json()) as { email?: string }
      const invite = await createAccountInvite(pb, {
        accountId: account.accountId,
        email: String(body.email || ''),
        invitedBy: user.id,
      })
      const url = `${publicOrigin(req)}/invite/${invite.token}`
      return NextResponse.json({
        ok: true,
        id: invite.id,
        email: invite.email,
        url,
        expiresAt: invite.expiresAt,
      })
    } catch (err) {
      const message = err instanceof AccountError || err instanceof Error ? err.message : 'Error'
      return NextResponse.json({ error: message }, { status: 400 })
    }
  }

  const form = await req.formData()
  const action = String(form.get('action') || '')
  if (action === 'revoke') {
    const inviteId = String(form.get('invite_id') || '')
    try {
      await revokeAccountInvite(pb, account.accountId, inviteId)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo revocar'
      return redirect303(req, `/app/equipo?error=${encodeURIComponent(message)}`)
    }
    return redirect303(req, '/app/equipo')
  }

  return redirect303(req, '/app/equipo')
}
