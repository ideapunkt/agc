import { createWriteStream } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { findStockCandidate, type StockCandidate } from '@agc/shared'
import { jobFetchSignal } from './common.js'

export type StockClip = StockCandidate & { path: string }

export async function pickStock(opts: {
  query: string
  orientation: 'horizontal' | 'vertical'
  destDir: string
  index: number
}): Promise<StockClip> {
  const chosen = await findStockCandidate(opts.query, opts.orientation)
  if (!chosen) throw new Error(`Sin stock para "${opts.query}"`)
  return downloadStockClip(chosen, opts.destDir, opts.index)
}

export async function downloadStockClip(
  candidate: StockCandidate,
  destDir: string,
  index: number,
  suffix = '',
): Promise<StockClip> {
  await mkdir(destDir, { recursive: true })
  const filename = `scene-${index}${suffix}.${candidate.provider}.mp4`
  const path = join(destDir, filename)
  await downloadFile(candidate.downloadUrl, path)
  return { ...candidate, path }
}

async function downloadFile(url: string, dest: string) {
  const res = await fetch(url, { signal: jobFetchSignal(60_000) })
  if (!res.ok || !res.body) throw new Error(`No se pudo descargar ${url}`)
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(dest))
}
