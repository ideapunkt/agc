import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const form = await req.formData()
  const brandName = String(form.get('brand_name') || '').trim().slice(0, 80)
  const pb = await authService()
  await pb.collection('users').update(user.id, { brand_name: brandName })
  if (account.role === 'owner') {
    try {
      await pb.collection('accounts').update(account.accountId, { name: brandName || account.accountName })
    } catch {
      /* ignore */
    }
  }
  return redirect303(req, '/app')
}
