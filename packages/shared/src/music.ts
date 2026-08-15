export type MusicTrack = {
  key: string
  label: string
  note: string
  /** Pixabay audio search query */
  query: string
  volume: number
}

export const MUSIC_CATALOG: MusicTrack[] = [
  {
    key: 'none',
    label: 'Sin música',
    note: 'Solo voz',
    query: '',
    volume: 0,
  },
  {
    key: 'upbeat',
    label: 'Upbeat',
    note: 'Corporate / energía media',
    query: 'corporate upbeat',
    volume: 0.12,
  },
  {
    key: 'calm',
    label: 'Calm',
    note: 'Suave, lifestyle',
    query: 'calm ambient piano',
    volume: 0.1,
  },
  {
    key: 'cinematic',
    label: 'Cinematic',
    note: 'Trailer ligero',
    query: 'cinematic documentary',
    volume: 0.11,
  },
  {
    key: 'real_estate',
    label: 'Real estate',
    note: 'Warm modern',
    query: 'soft house music',
    volume: 0.1,
  },
]

export const DEFAULT_MUSIC_KEY = 'upbeat'

export function findMusic(key?: string | null) {
  if (!key) return MUSIC_CATALOG.find((m) => m.key === DEFAULT_MUSIC_KEY)!
  return MUSIC_CATALOG.find((m) => m.key === key) || MUSIC_CATALOG[0]!
}
