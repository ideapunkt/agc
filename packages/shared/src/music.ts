export type MusicTrack = {
  key: string
  label: string
  note: string
  /** Archivo en packages/remotion/public/music/ */
  file: string
  volume: number
}

export const MUSIC_CATALOG: MusicTrack[] = [
  {
    key: 'none',
    label: 'Sin música',
    note: 'Solo voz',
    file: '',
    volume: 0,
  },
  {
    key: 'upbeat',
    label: 'Upbeat',
    note: 'Pulso, energía media',
    file: 'upbeat.mp3',
    volume: 0.14,
  },
  {
    key: 'calm',
    label: 'Calm',
    note: 'Pads suaves',
    file: 'calm.mp3',
    volume: 0.12,
  },
  {
    key: 'cinematic',
    label: 'Cinematic',
    note: 'Drone / trailer ligero',
    file: 'cinematic.mp3',
    volume: 0.13,
  },
  {
    key: 'real_estate',
    label: 'Real estate',
    note: 'Mayor, cálido',
    file: 'real_estate.mp3',
    volume: 0.12,
  },
]

export const DEFAULT_MUSIC_KEY = 'upbeat'

export function findMusic(key?: string | null) {
  if (!key) return MUSIC_CATALOG.find((m) => m.key === DEFAULT_MUSIC_KEY)!
  return MUSIC_CATALOG.find((m) => m.key === key) || MUSIC_CATALOG[0]!
}
