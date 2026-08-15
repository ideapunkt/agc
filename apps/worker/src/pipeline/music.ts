import { join } from 'node:path'
import { findMusic } from '@agc/shared'
import { downloadFile } from './common.js'

export type MusicBed = { src: string; volume: number; trackKey: string; query: string }

/**
 * Resuelve la cama musical del video. Devuelve null cuando el track es "none",
 * cuando falta PIXABAY_API_KEY o cuando la búsqueda no trae audio: la música es
 * opcional y nunca debe tumbar un render.
 */
export async function downloadMusicTrack(opts: {
  musicId?: string | null
  destDir: string
}): Promise<MusicBed | null> {
  const track = findMusic(opts.musicId)
  if (!track || track.key === 'none' || !track.query || track.volume <= 0) return null

  const key = process.env.PIXABAY_API_KEY
  if (!key) {
    console.warn('música omitida: falta PIXABAY_API_KEY')
    return null
  }

  try {
    const url = new URL('https://pixabay.com/api/audio/')
    url.searchParams.set('key', key)
    url.searchParams.set('q', track.query)
    url.searchParams.set('per_page', '10')
    const res = await fetch(url)
    if (!res.ok) {
      console.warn(`música omitida: pixabay audio ${res.status}`)
      return null
    }
    const data = (await res.json()) as { hits?: Record<string, unknown>[] }
    const link = pickAudioUrl(data.hits ?? [])
    if (!link) {
      console.warn(`música omitida: sin resultados para "${track.query}"`)
      return null
    }
    const dest = join(opts.destDir, 'bgm.mp3')
    await downloadFile(link, dest)
    return { src: 'bgm.mp3', volume: track.volume, trackKey: track.key, query: track.query }
  } catch (err) {
    console.warn('música omitida:', err instanceof Error ? err.message : err)
    return null
  }
}

/** La API de audio de Pixabay no es estable en sus nombres de campo. */
function pickAudioUrl(hits: Record<string, unknown>[]) {
  for (const hit of hits) {
    const candidates = [
      hit.audio,
      hit.audio_url,
      hit.previewURL,
      hit.preview_url,
      (hit.audios as Record<string, { url?: string }> | undefined)?.mp3?.url,
    ]
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && /^https?:\/\//.test(candidate)) return candidate
    }
  }
  return ''
}
