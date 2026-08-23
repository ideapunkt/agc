export const DURATION_PRESETS = [
  { sec: 30, label: '30 segundos' },
  { sec: 45, label: '45 segundos' },
  { sec: 60, label: '1 minuto' },
  { sec: 90, label: '1 min 30 s' },
  { sec: 120, label: '2 minutos' },
  { sec: 180, label: '3 minutos' },
  { sec: 240, label: '4 minutos' },
] as const

export const DEFAULT_DURATION_SEC = 45
export const MIN_DURATION_SEC = 20
export const MAX_DURATION_SEC = 240
export const MAX_SCRIPT_SCENES = 16

export function parseDurationSec(raw?: string | number | null): number {
  const value = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim())
  if (!Number.isFinite(value)) return DEFAULT_DURATION_SEC
  return Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, Math.round(value)))
}

export function formatDurationLabel(sec: number): string {
  const duration = parseDurationSec(sec)
  const preset = DURATION_PRESETS.find((row) => row.sec === duration)
  if (preset) return preset.label
  if (duration < 60) return `${duration} s`
  const minutes = Math.floor(duration / 60)
  const rest = duration % 60
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`
}

/** ~150 palabras/minuto habladas. */
export function narrationBudget(sec?: string | number | null) {
  const durationSec = parseDurationSec(sec)
  const minWords = Math.max(60, Math.round(durationSec * 2.2))
  const maxWords = Math.max(minWords + 20, Math.round(durationSec * 2.9))
  const sceneMax = Math.min(MAX_SCRIPT_SCENES, Math.max(5, Math.round(durationSec / 8)))
  const sceneMin = Math.min(sceneMax, Math.max(4, Math.round(durationSec / 10)))
  return { durationSec, minWords, maxWords, sceneMin, sceneMax }
}

/** Duración del clip Seedance (el API acepta ~5–12 s). */
export function clipDurationSec(targetSec: number, sceneCount: number) {
  const per = parseDurationSec(targetSec) / Math.max(1, sceneCount)
  if (per <= 6) return 5
  if (per <= 9) return 8
  return 12
}

export function renderTimeoutMs(durationSec: number) {
  const minutes = Math.max(12, 8 + Math.ceil(parseDurationSec(durationSec) / 10))
  return minutes * 60 * 1000
}
