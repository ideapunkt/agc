import { copyFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { findMusic, musicCreditLine, musicLicenseLine } from '@agc/shared'

export type MusicBed = {
  src: string
  volume: number
  trackKey: string
  query: string
  credit: string
  license: string
  title: string
  artist: string
}

const CATALOG_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../packages/remotion/public/music',
)

function ensureCatalog() {
  const script = join(CATALOG_DIR, '../../../../scripts/ensure-music.mjs')
  const result = spawnSync('node', [script], { stdio: 'inherit' })
  if (result.status !== 0) {
    throw new Error('No se pudieron descargar las pistas de música')
  }
}

async function fileReady(path: string) {
  try {
    const info = await stat(path)
    return info.size > 1_200_000
  } catch {
    return false
  }
}

/**
 * Copia una cama del catálogo local al publicDir de Remotion.
 * Si falta el MP3 (deploy fresco), espera a que se baje desde Incompetech.
 */
export async function downloadMusicTrack(opts: {
  musicId?: string | null
  destDir: string
}): Promise<MusicBed | null> {
  const track = findMusic(opts.musicId)
  if (!track || track.key === 'none' || !track.file || track.volume <= 0) return null

  const source = join(CATALOG_DIR, track.file)
  if (!(await fileReady(source))) {
    console.log(`música ausente, descargando catálogo (${track.file})`)
    ensureCatalog()
  }
  if (!(await fileReady(source))) {
    console.warn(`música omitida: no está ${track.file} en el catálogo`)
    return null
  }

  const dest = join(opts.destDir, 'bgm.mp3')
  await copyFile(source, dest)
  return {
    src: 'bgm.mp3',
    volume: track.volume,
    trackKey: track.key,
    query: track.file,
    credit: musicCreditLine(track),
    license: musicLicenseLine(track),
    title: track.title,
    artist: track.artist,
  }
}
