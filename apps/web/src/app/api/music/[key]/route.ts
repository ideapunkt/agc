import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextResponse } from 'next/server'
import { findMusic } from '@agc/shared'
import { requireAccount } from '@/server/auth'

function musicDir() {
  const fallback = join(process.cwd(), '../../packages/remotion/public/music')
  const candidates = [fallback, join(process.cwd(), 'packages/remotion/public/music')]
  return candidates.find((dir) => existsSync(dir)) ?? fallback
}

export async function GET(_req: Request, ctx: { params: Promise<{ key: string }> }) {
  await requireAccount()
  const { key } = await ctx.params
  const track = findMusic(key)
  if (!track || track.key !== key || !track.file) {
    return NextResponse.json({ error: 'Pista no encontrada' }, { status: 404 })
  }

  try {
    const buf = await readFile(join(musicDir(), track.file))
    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(buf.byteLength),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=86400',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Audio no disponible' }, { status: 404 })
  }
}
