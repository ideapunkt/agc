import { deleteCustomLook } from '@agc/shared'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  try {
    await deleteCustomLook(await authService(), account.accountId, id)
    return redirect303(req, '/app/looks?deleted=1')
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/looks?error=${encodeURIComponent(message)}`)
  }
}
