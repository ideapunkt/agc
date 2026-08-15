import { NextResponse } from 'next/server'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { account } = await requireAccount()
  const { id } = await ctx.params
  const thumb = new URL(req.url).searchParams.get('thumb') || ''
  const pb = await authService()

  try {
    const upload = await pb
      .collection('uploads')
      .getFirstListItem(`id = "${id}" && account = "${account.accountId}"`)
    const file = String(upload.file || '')
    if (!file) return NextResponse.json({ error: 'Sin archivo' }, { status: 404 })

    // uploads.file es protected: hace falta file token, no alcanza el Bearer.
    const origin = pb.baseUrl.replace(/\/+$/, '')
    const fileToken = await pb.files.getToken()
    const url = pb.files.getURL(upload, file, {
      token: fileToken,
      ...(thumb ? { thumb } : {}),
    })
    const res = await fetch(url, { headers: { Origin: origin, Referer: `${origin}/_/` } })
    if (!res.ok || !res.body) {
      return NextResponse.json({ error: 'No se pudo leer' }, { status: 502 })
    }
    return new NextResponse(res.body, {
      headers: {
        'Content-Type': res.headers.get('Content-Type') || 'image/jpeg',
        'Cache-Control': 'private, max-age=3600',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Foto no encontrada' }, { status: 404 })
  }
}
