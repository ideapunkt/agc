export type MusicTrack = {
  key: string
  label: string
  note: string
  /** Archivo en packages/remotion/public/music/ */
  file: string
  volume: number
  title: string
  artist: string
  license: string
  sourceUrl: string
  /** Duración real de la pista (la composición hace loop si el video es más largo). */
  durationSec: number
}

const KM = {
  artist: 'Kevin MacLeod',
  license: 'CC BY 4.0',
  sourceUrl: 'https://incompetech.com/',
}

export const MUSIC_CATALOG: MusicTrack[] = [
  {
    key: 'none',
    label: 'Sin música',
    note: 'Solo voz',
    file: '',
    volume: 0,
    title: '',
    artist: '',
    license: '',
    sourceUrl: '',
    durationSec: 0,
  },
  {
    key: 'upbeat',
    label: 'Upbeat',
    note: 'Carefree · Kevin MacLeod · 3 min 25 s',
    file: 'upbeat.mp3',
    volume: 0.18,
    title: 'Carefree',
    durationSec: 205,
    ...KM,
  },
  {
    key: 'calm',
    label: 'Calm',
    note: 'Dreamy Flashback · Kevin MacLeod · 2 min 7 s',
    file: 'calm.mp3',
    volume: 0.16,
    title: 'Dreamy Flashback',
    durationSec: 127,
    ...KM,
  },
  {
    key: 'cinematic',
    label: 'Cinematic',
    note: 'Impact Moderato · Kevin MacLeod · 1 min 16 s',
    file: 'cinematic.mp3',
    volume: 0.16,
    title: 'Impact Moderato',
    durationSec: 76,
    ...KM,
  },
  {
    key: 'real_estate',
    label: 'Real estate',
    note: 'Somewhere Sunny · Kevin MacLeod · 59 s',
    file: 'real_estate.mp3',
    volume: 0.17,
    title: 'Somewhere Sunny',
    durationSec: 59,
    ...KM,
  },
  {
    key: 'corporate',
    label: 'Corporate',
    note: 'Local Forecast · Kevin MacLeod · 2 min 45 s',
    file: 'corporate.mp3',
    volume: 0.17,
    title: 'Local Forecast',
    durationSec: 165,
    ...KM,
  },
  {
    key: 'playful',
    label: 'Playful',
    note: 'Fluffing a Duck · Kevin MacLeod · 1 min 7 s',
    file: 'playful.mp3',
    volume: 0.18,
    title: 'Fluffing a Duck',
    durationSec: 67,
    ...KM,
  },
  {
    key: 'hopeful',
    label: 'Hopeful',
    note: 'Bright Wish · Kevin MacLeod · 41 s',
    file: 'hopeful.mp3',
    volume: 0.17,
    title: 'Bright Wish',
    durationSec: 41,
    ...KM,
  },
  {
    key: 'acoustic',
    label: 'Acoustic',
    note: 'Easy Lemon · Kevin MacLeod · 2 min 6 s',
    file: 'acoustic.mp3',
    volume: 0.17,
    title: 'Easy Lemon',
    durationSec: 126,
    ...KM,
  },
  {
    key: 'march',
    label: 'March',
    note: 'Bumbly March · Kevin MacLeod · 58 s',
    file: 'march.mp3',
    volume: 0.16,
    title: 'Bumbly March',
    durationSec: 58,
    ...KM,
  },
  {
    key: 'mystery',
    label: 'Mystery',
    note: 'Hidden Agenda · Kevin MacLeod · 2 min 15 s',
    file: 'mystery.mp3',
    volume: 0.15,
    title: 'Hidden Agenda',
    durationSec: 135,
    ...KM,
  },
]

export const DEFAULT_MUSIC_KEY = 'upbeat'

export function findMusic(key?: string | null) {
  const fallback = MUSIC_CATALOG.find((m) => m.key === DEFAULT_MUSIC_KEY)!
  if (!key) return fallback
  return MUSIC_CATALOG.find((m) => m.key === key) || fallback
}

/** Texto corto para la cortinilla de salida. Vacío si no hay pista. */
export function musicCreditLine(track?: MusicTrack | null) {
  if (!track || track.key === 'none' || !track.title || !track.artist) return ''
  return `${track.title} — ${track.artist}`
}

export function musicLicenseLine(track?: MusicTrack | null) {
  if (!track || track.key === 'none' || !track.license) return ''
  const host = track.sourceUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')
  return host ? `${track.license} · ${host}` : track.license
}
