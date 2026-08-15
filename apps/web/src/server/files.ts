import { NextResponse } from 'next/server'
import { authService } from '@/server/pb'

type Kind = 'mp4' | 'srt' | 'zip'

const CONTENT_TYPE: Record<Kind, string> = {
  mp4: 'video/mp4',
  srt: 'text/plain; charset=utf-8',
  zip: 'application/zip',
}

export async function streamVideoFile(req: Request, slug: string, kind: Kind, asDownload: boolean) {
  const pb = await authService()
  const video = await pb.collection('videos').getFirstListItem(`slug = "${slug}" && status = "ready"`)
  const filename = kind === 'mp4' ? video.mp4 : kind === 'zip' ? video.output_zip : video.srt
  if (!filename) {
    return NextResponse.json({ error: 'Archivo no disponible' }, { status: 404 })
  }

  const origin = pb.baseUrl.replace(/\/+$/, '')
  const fileToken = await pb.files.getToken()
  const url = pb.files.getURL(video, String(filename), { token: fileToken })
  const upstreamHeaders: Record<string, string> = {
    Origin: origin,
    Referer: `${origin}/_/`,
  }
  const range = req.headers.get('range')
  if (range) upstreamHeaders.Range = range

  const res = await fetch(url, { headers: upstreamHeaders })
  if (!res.ok && res.status !== 206) {
    return NextResponse.json({ error: 'No se pudo leer el archivo' }, { status: 502 })
  }

  const headers = new Headers()
  headers.set('Content-Type', CONTENT_TYPE[kind])
  headers.set('Cache-Control', 'private, max-age=3600')
  headers.set('Accept-Ranges', 'bytes')
  if (asDownload) {
    headers.set('Content-Disposition', `attachment; filename="${slug}.${kind}"`)
  }
  const length = res.headers.get('content-length')
  if (length) headers.set('Content-Length', length)
  const contentRange = res.headers.get('content-range')
  if (contentRange) headers.set('Content-Range', contentRange)

  return new NextResponse(res.body, { status: res.status, headers })
}
