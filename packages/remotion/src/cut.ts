import type { CaptionCue } from './types'

const SENTENCE_END = /[.!?…]["')»”]*$/
const CLAUSE_END = /[,;:—–]$/

/**
 * Fotograma donde una escena con dos clips cambia del A al B. Sin subtítulos es el 46 % de siempre.
 * Con subtítulos se busca una frontera de frase o de palabra cerca de ese punto, para que el
 * plano cambie cuando cambia la idea: pesa más cortar tras un punto, algo menos tras una coma.
 */
export function pickCutFrame(captions: CaptionCue[] | undefined, duration: number, beatFrames?: number[], ratio = 0.46): number {
  const fallback = Math.max(12, Math.round(duration * ratio))
  if (!captions?.length || duration < 72) return duration < 72 ? fallback : snapToBeat(fallback, beatFrames, Math.max(24, Math.round(duration * Math.min(0.25, ratio * 0.55))), duration - 24)
  const target = duration * ratio
  const lo = Math.max(24, Math.round(duration * Math.min(0.25, ratio * 0.55)))
  const hi = duration - 24
  let best = fallback
  let bestScore = Infinity
  const consider = (frame: number, text: string, bonus: number) => {
    if (frame < lo || frame > hi) return
    const strength = SENTENCE_END.test(text.trim()) ? bonus : CLAUSE_END.test(text.trim()) ? bonus * 0.6 : 0
    const score = Math.abs(frame - target) - strength * duration
    if (score < bestScore) {
      bestScore = score
      best = frame
    }
  }
  for (const [i, cue] of captions.entries()) {
    const next = captions[i + 1]
    // Entre dos cuñas, a mitad del hueco; la última cuña cierra la escena y no es frontera.
    if (next) consider(Math.round((cue.endFrame + next.startFrame) / 2), cue.text, 0.2)
    for (const [j, word] of (cue.words || []).entries()) {
      if (j < (cue.words?.length || 0) - 1) consider(word.endFrame, word.text, 0.14)
    }
  }
  // Si lo mejor cae lejos del centro y no es frontera fuerte, mejor el corte de siempre.
  const chosen = Math.abs(best - target) > duration * 0.22 ? fallback : best
  return snapToBeat(chosen, beatFrames, lo, hi)
}

/** Pega el corte al pulso de la música si hay uno a ≤ 6 fotogramas (0,25 s), sin salirse del rango válido. */
export function snapToBeat(frame: number, beatFrames: number[] | undefined, lo: number, hi: number): number {
  if (!beatFrames?.length) return frame
  let best = frame
  let bestDist = 7
  for (const beat of beatFrames) {
    const dist = Math.abs(beat - frame)
    if (dist < bestDist && beat >= lo && beat <= hi) {
      best = beat
      bestDist = dist
    }
  }
  return best
}

/**
 * Fotogramas de corte de una escena con `clips` planos (2–4): cada corte busca su frontera de frase cerca
 * de k/clips de la duración. Si dos cortes quedan a menos de 30 fotogramas, se descarta el segundo.
 */
export function pickCutFrames(captions: CaptionCue[] | undefined, duration: number, clips: number, beatFrames?: number[]): number[] {
  if (clips <= 2) return [pickCutFrame(captions, duration, beatFrames)]
  const cuts: number[] = []
  for (let k = 1; k < clips; k++) {
    const frame = pickCutFrame(captions, duration, beatFrames, k / clips)
    const last = cuts[cuts.length - 1] ?? 0
    if (frame - last >= 30 && duration - frame >= 30) cuts.push(frame)
  }
  return cuts.length ? cuts : [pickCutFrame(captions, duration, beatFrames)]
}
