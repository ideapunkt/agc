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
/** Tope del slideshow inmobiliario: 24 fotos × 10 s = 4 min. */
export const REAL_ESTATE_MAX_TOUR_PHOTOS = 24
/** Debe coincidir con packages/remotion (24 fps, intro 48, outro 96). */
export const VIDEO_FPS = 24
export const INTRO_SEC = 2
export const OUTRO_SEC = 4
/** Silencio al final de cada toma: la locución cabe DENTRO del clip, no lo alarga. */
export const SPEECH_TAIL_SEC = 1.2
/** Palabras por segundo, voces enérgicas en español. */
const WORDS_PER_SEC = 2.8

export function bumperDurationSec(mode?: string | null) {
  if (mode === 'in_out') return INTRO_SEC + OUTRO_SEC
  if (mode === 'out') return OUTRO_SEC
  return 0
}

export function parseDurationSec(raw?: string | number | null): number {
  const value = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim())
  if (!Number.isFinite(value)) return DEFAULT_DURATION_SEC
  return Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, Math.round(value)))
}

/** Duración del recorrido: una toma Ken Burns por foto del elenco. */
export function realEstateTourDurationSec(photoCount: number, bumper?: string | null) {
  const clipSec = nativeClipSec('ken_burns')
  const total = Math.max(1, photoCount) * clipSec + bumperDurationSec(bumper)
  return parseDurationSec(total)
}

export function formatDurationLabel(sec: number) {
  const duration = parseDurationSec(sec)
  const preset = DURATION_PRESETS.find((row) => row.sec === duration)
  if (preset) return preset.label
  if (duration < 60) return `${duration} s`
  const minutes = Math.floor(duration / 60)
  const rest = duration % 60
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`
}

/** Duraciones que cada familia de modelos suele aceptar en OpenRouter. */
export function modelClipDurations(model?: string | null): number[] {
  const key = (model || '').toLowerCase()
  if (key.includes('veo')) return [4, 6, 8]
  if (key.includes('sora')) return [4, 8, 12]
  if (key.includes('seedance')) return [5, 8, 10, 12]
  if (key.includes('ken_burns') || key === 'none' || !key.trim()) return [10]
  return [5, 8, 10]
}

/**
 * Clip nativo: 10 s si el modelo lo permite, si no el máximo (Veo = 8).
 * El audio se escribe para caber dentro de este clip.
 */
export function nativeClipSec(model?: string | null): number {
  const allowed = modelClipDurations(model)
  if (allowed.includes(10)) return 10
  const atLeastTen = allowed.filter((sec) => sec >= 10)
  if (atLeastTen.length) return Math.min(...atLeastTen)
  return Math.max(...allowed)
}

export function snapClipSec(model: string | null | undefined, wanted?: number): number {
  const allowed = modelClipDurations(model)
  const target = wanted && wanted > 0 ? wanted : nativeClipSec(model)
  return allowed.reduce((best, sec) =>
    Math.abs(sec - target) < Math.abs(best - target) ? sec : best,
  )
}

export type ScenePlan = {
  durationSec: number
  clipSec: number
  speechSec: number
  sceneCount: number
  sceneMin: number
  sceneMax: number
  minWords: number
  maxWords: number
  wordsPerScene: number
}

/**
 * El clip manda: N escenas = duración objetivo / segundos nativos del modelo.
 * 60 s con clips de 10 s → 6 tomas; con Veo a 8 s → 7 u 8.
 */
export function scenePlan(opts: {
  durationSec?: string | number | null
  videoModel?: string | null
  bumper?: string | null
  /** Si viene, manda sobre el clip nativo del modelo (looks de stock). */
  clipSec?: number
}): ScenePlan {
  const durationSec = parseDurationSec(opts.durationSec)
  const clipSec =
    opts.clipSec && opts.clipSec > 0
      ? Math.min(12, Math.max(4, Math.round(opts.clipSec)))
      : nativeClipSec(opts.videoModel)
  const contentSec = Math.max(clipSec, durationSec - bumperDurationSec(opts.bumper))
  const sceneCount = Math.min(
    MAX_SCRIPT_SCENES,
    Math.max(4, Math.round(contentSec / clipSec)),
  )
  const speechSec = Math.max(3.2, Math.round((clipSec - SPEECH_TAIL_SEC) * 10) / 10)
  const wordsPerScene = Math.max(8, Math.round(speechSec * WORDS_PER_SEC))
  const minWords = sceneCount * Math.max(7, Math.round(speechSec * 2.5))
  const maxWords = sceneCount * Math.round(speechSec * 3.1)
  return {
    durationSec,
    clipSec,
    speechSec,
    sceneCount,
    sceneMin: sceneCount,
    sceneMax: sceneCount,
    minWords,
    maxWords,
    wordsPerScene,
  }
}

export function narrationBudget(
  sec?: string | number | null,
  videoModel?: string | null,
  bumper?: string | null,
  clipSec?: number,
) {
  return scenePlan({ durationSec: sec, videoModel, bumper, clipSec })
}

/** @deprecated usá nativeClipSec / snapClipSec. Se mantiene para callers viejos. */
export function clipDurationSec(targetSec: number, sceneCount: number, videoModel?: string | null) {
  if (videoModel) return nativeClipSec(videoModel)
  const per = parseDurationSec(targetSec) / Math.max(1, sceneCount)
  if (per <= 6) return 5
  if (per <= 9) return 8
  return 12
}

export function renderTimeoutMs(durationSec: number) {
  const minutes = Math.max(12, 8 + Math.ceil(parseDurationSec(durationSec) / 10))
  return minutes * 60 * 1000
}
