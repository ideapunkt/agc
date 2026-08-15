import { NextResponse } from 'next/server'
import { redirect303 } from '@/server/http'
import { moreSceneStock, pickSceneStock, ReviewError } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const form = await req.formData()
  const action = String(form.get('action') || 'pick')
  const scene = Number(form.get('scene'))
  const stockId = String(form.get('stock_id') || '').trim()

  if (!Number.isInteger(scene) || scene < 0 || scene > 9) {
    return redirect303(req, `/app/videos/${id}?error=Escena%20inv%C3%A1lida`)
  }

  try {
    const pb = await authService()
    if (action === 'more') {
      await moreSceneStock(pb, account.accountId, id, scene)
    } else {
      if (!stockId) {
        return redirect303(req, `/app/videos/${id}?error=Falta%20el%20clip`)
      }
      await pickSceneStock(pb, account.accountId, id, scene, stockId)
    }
    return redirect303(req, `/app/videos/${id}`)
  } catch (err) {
    const message = err instanceof ReviewError || err instanceof Error ? err.message : 'Error'
    return redirect303(req, `/app/videos/${id}?error=${encodeURIComponent(message)}`)
  }
}
