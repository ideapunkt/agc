export const BUMPER_MODES = ['none', 'in_out', 'out'] as const
export type BumperMode = (typeof BUMPER_MODES)[number]

export const BUMPER_CATALOG: { key: BumperMode; label: string; note: string }[] = [
  { key: 'none', label: 'Sin cortinillas', note: 'Empieza y termina en el contenido' },
  { key: 'out', label: 'Solo salida', note: 'Pack shot al cierre' },
  { key: 'in_out', label: 'Entrada y salida', note: 'Apertura + pack shot' },
]

export const DEFAULT_BUMPER: BumperMode = 'out'
export const INTRO_FRAMES = 48
export const OUTRO_FRAMES = 72

export function findBumper(key?: string | null): BumperMode {
  const k = String(key || '').trim()
  return (BUMPER_MODES as readonly string[]).includes(k) ? (k as BumperMode) : DEFAULT_BUMPER
}

export function bumperExtraFrames(mode?: string | null) {
  const bumper = findBumper(mode)
  if (bumper === 'in_out') return INTRO_FRAMES + OUTRO_FRAMES
  if (bumper === 'out') return OUTRO_FRAMES
  return 0
}

export function normalizeContactUrl(raw?: string | null) {
  const value = String(raw || '').trim()
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value.slice(0, 200)
  return `https://${value}`.slice(0, 200)
}

export function normalizeContactPhone(raw?: string | null) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40)
}

export function displayContactUrl(url: string) {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}
