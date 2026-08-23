import { copyFile, access } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { findMusic } from '@agc/shared'

export type MusicBed = { src: string; volume: number; trackKey: string; query: string }

const CATALOG_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../packages/remotion/public/music',
)

/**
 * Copia una cama del catálogo local al publicDir de Remotion.
 * Ya no depende de Pixabay (la API de audio devolvía 403).
 */
export async function downloadMusicTrack(opts: {
  musicId?: string | null
  destDir: string
}): Promise<MusicBed | null> {
  const track = findMusic(opts.musicId)
  if (!track || track.key === 'none' || !track.file || track.volume <= 0) return null

  let source = join(CATALOG_DIR, track.file)
  try {
    await access(source)
  } catch {
    spawnSync('node', [join(CATALOG_DIR, '../../../../scripts/ensure-music.mjs')], {
      stdio: 'inherit',
    })
    try {
      await access(source)
    } catch {
      console.warn(`música omitida: no está ${track.file} en el catálogo`)
      return null
    }
  }

  const dest = join(opts.destDir, 'bgm.mp3')
  await copyFile(source, dest)
  return { src: 'bgm.mp3', volume: track.volume, trackKey: track.key, query: track.file }
}
