import { createReadStream, existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { NextResponse } from 'next/server'
import { MUSIC_CATALOG } from '@agc/shared'
import { getSessionUser } from '@/server/pb'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function musicDir() {
  const fallback = join(process.cwd(), '../../packages/remotion/public/music')
  const candidates = [fallback, join(process.cwd(), 'packages/remotion/public/music')]
  return candidates.find((dir) => existsSync(dir)) ?? fallback
}

function parseRange(header: string | null, size: number) {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const hasStart = match[1] !== ''
  const hasEnd = match[2] !== ''
  let start = hasStart ? Number(match[1]) : 0
  let end = hasEnd ? Number(match[2]) : size - 1
  if (!hasStart && hasEnd) {
    const suffix = Number(match[2])
    start = Math.max(size - suffix, 0)
    end = size - 1
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null
  return { start, end: Math.min(end, size - 1) }
}

function webStream(path: string, start?: number, end?: number) {
  const node =
    start == null || end == null ? createReadStream(path) : createReadStream(path, { start, end })
  return Readable.toWeb(node) as ReadableStream<Uint8Array>
}

async function serveLocal(path: string, rangeHeader: string | null, headOnly: boolean) {
  const { size } = await stat(path)
  const range = parseRange(rangeHeader, size)
  const headers = new Headers({
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=86400',
  })
  if (range) {
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
    headers.set('Content-Length', String(range.end - range.start + 1))
    if (headOnly) return new NextResponse(null, { status: 206, headers })
    return new NextResponse(webStream(path, range.start, range.end), { status: 206, headers })
  }
  headers.set('Content-Length', String(size))
  if (headOnly) return new NextResponse(null, { status: 200, headers })
  return new NextResponse(webStream(path), { status: 200, headers })
}

async function serveRemote(url: string, rangeHeader: string | null, headOnly: boolean) {
  const res = await fetch(url, {
    method: headOnly && !rangeHeader ? 'HEAD' : 'GET',
    headers: {
      'User-Agent': 'AGC-music-preview/1.0',
      Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
      ...(rangeHeader ? { Range: rangeHeader } : {}),
    },
  })
  if (!res.ok && res.status !== 206) {
    return NextResponse.json({ error: 'Audio no disponible' }, { status: 502 })
  }
  const headers = new Headers({
    'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
    'Accept-Ranges': res.headers.get('Accept-Ranges') || 'bytes',
    'Cache-Control': 'private, max-age=86400',
  })
  const length = res.headers.get('Content-Length')
  if (length) headers.set('Content-Length', length)
  const contentRange = res.headers.get('Content-Range')
  if (contentRange) headers.set('Content-Range', contentRange)
  if (headOnly) {
    if (res.body) await res.body.cancel()
    return new NextResponse(null, { status: res.status, headers })
  }
  return new NextResponse(res.body, { status: res.status, headers })
}

async function resolveTrack(key: string) {
  return MUSIC_CATALOG.find((item) => item.key === key && item.file)
}

async function handle(req: Request, key: string, headOnly: boolean) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const track = await resolveTrack(key)
  if (!track) return NextResponse.json({ error: 'Pista no encontrada' }, { status: 404 })

  const local = join(musicDir(), track.file)
  const range = req.headers.get('range')
  if (existsSync(local)) return serveLocal(local, range, headOnly)
  if (track.remoteUrl) return serveRemote(track.remoteUrl, range, headOnly)
  return NextResponse.json({ error: 'Audio no disponible' }, { status: 404 })
}

export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params
  return handle(req, key, false)
}

export async function HEAD(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params
  return handle(req, key, true)
}
