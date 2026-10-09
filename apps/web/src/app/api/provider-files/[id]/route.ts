import { NextResponse } from 'next/server'
import { getUpload, fetchUploadBytes, verifyProviderFile } from '@agc/shared'
import { authService } from '@/server/pb'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const url = new URL(req.url)
  const exp = url.searchParams.get('exp') || ''
  const sig = url.searchParams.get('sig') || ''
  if (!verifyProviderFile(id, exp, sig)) {
    return NextResponse.json({ error: 'Enlace vencido' }, { status: 404 })
  }

  try {
    const pb = await authService()
    const upload = await getUpload(pb, id)
    const { bytes, contentType } = await fetchUploadBytes(pb, upload)
    const name = upload.fileName.toLowerCase()
    const type = name.endsWith('.mp3')
      ? 'audio/mpeg'
      : name.endsWith('.wav')
        ? 'audio/wav'
        : contentType || 'application/octet-stream'
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': type,
        'Content-Length': String(bytes.length),
        'Cache-Control': 'private, max-age=300',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 })
  }
}
