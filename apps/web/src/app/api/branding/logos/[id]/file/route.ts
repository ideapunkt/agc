import { NextResponse } from 'next/server'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const pb = await authService()
  try {
    const logo = await pb
      .collection('brand_logos')
      .getFirstListItem(`id = "${id}" && account = "${account.accountId}"`)
    const file = String(logo.file || '')
    if (!file) return NextResponse.json({ error: 'Sin archivo' }, { status: 404 })

    // brand_logos.file es protected: Bearer no alcanza, hace falta file token.
    const origin = pb.baseUrl.replace(/\/+$/, '')
    const fileToken = await pb.files.getToken()
    const url = pb.files.getURL(logo, file, { token: fileToken })
    const res = await fetch(url, {
      headers: {
        Origin: origin,
        Referer: `${origin}/_/`,
      },
    })
    if (!res.ok || !res.body) {
      return NextResponse.json({ error: 'No se pudo leer' }, { status: 502 })
    }
    return new NextResponse(res.body, {
      headers: {
        'Content-Type': res.headers.get('Content-Type') || 'image/png',
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Logo no encontrado' }, { status: 404 })
  }
}
