import { NextRequest } from 'next/server'
import {
  AccountError,
  assertAccountOwner,
  setMemberStatus,
  updateMemberLabel,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { redirect303 } from '@/server/http'

export async function POST(req: NextRequest) {
  const { user, account } = await requireAccount()
  try {
    assertAccountOwner(account)
  } catch (err) {
    const message = err instanceof AccountError ? err.message : 'Sin permiso'
    return redirect303(req, `/app/equipo?error=${encodeURIComponent(message)}`)
  }

  const form = await req.formData()
  const memberId = String(form.get('member_id') || '')
  const action = String(form.get('action') || '')
  if (!memberId) return redirect303(req, '/app/equipo?error=Falta+miembro')

  const pb = await authService()
  try {
    if (action === 'pause') {
      await setMemberStatus(pb, {
        accountId: account.accountId,
        memberId,
        status: 'paused',
        actorUserId: user.id,
      })
    } else if (action === 'resume') {
      await setMemberStatus(pb, {
        accountId: account.accountId,
        memberId,
        status: 'active',
        actorUserId: user.id,
      })
    } else if (action === 'remove') {
      await setMemberStatus(pb, {
        accountId: account.accountId,
        memberId,
        status: 'removed',
        actorUserId: user.id,
      })
    } else if (action === 'edit') {
      await updateMemberLabel(pb, {
        accountId: account.accountId,
        memberId,
        label: String(form.get('label') || ''),
      })
    } else {
      return redirect303(req, '/app/equipo?error=Acci%C3%B3n+inv%C3%A1lida')
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo actualizar'
    return redirect303(req, `/app/equipo?error=${encodeURIComponent(message)}`)
  }

  return redirect303(req, '/app/equipo')
}
