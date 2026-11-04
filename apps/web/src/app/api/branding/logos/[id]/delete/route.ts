import { NextResponse } from 'next/server'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  if (!id) return redirect303(req, '/app/marca?error=Logo%20no%20encontrado')

  const pb = await authService()
  try {
    const logo = await pb
      .collection('brand_logos')
      .getFirstListItem(`id = "${id}" && account = "${account.accountId}"`)
    await pb.collection('brand_logos').delete(logo.id)
  } catch {
    return redirect303(req, '/app/marca?error=Logo%20no%20encontrado')
  }
  return redirect303(req, '/app/marca')
}
