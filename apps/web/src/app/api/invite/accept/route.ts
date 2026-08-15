import { NextRequest } from 'next/server'
import { AccountError, acceptAccountInvite } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireUser } from '@/server/auth'
import { redirect303 } from '@/server/http'

export async function POST(req: NextRequest) {
  const user = await requireUser()
  const form = await req.formData()
  const token = String(form.get('token') || '').trim()
  if (!token) return redirect303(req, '/app?error=Falta+token')

  const pb = await authService()
  try {
    await acceptAccountInvite(pb, token, user.id)
    return redirect303(req, '/app?invited=1')
  } catch (err) {
    const message = err instanceof AccountError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/invite/${encodeURIComponent(token)}?error=${encodeURIComponent(message)}`)
  }
}
