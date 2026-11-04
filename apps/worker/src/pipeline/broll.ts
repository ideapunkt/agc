import { countWords } from '@agc/shared'

/** Palabras a partir de las que una escena (~5 s de voz) aguanta dos planos sin que el corte se sienta nervioso. */
export const BROLL_MIN_WORDS = 14

/**
 * ¿Lleva la escena un segundo clip (b-roll)? Solo si el look lo permite y la narración es lo bastante
 * larga: en frases cortas un solo plano se queda más tiempo y ahorra una descarga.
 */
/** Clips de una escena: 1, 2 (≥ 14 palabras), 3 (≥ 28) o 4 (≥ 42); cada plano aguanta ~3 s de voz como mínimo. */
export function brollClipCount(narration: string, lookBroll: boolean | undefined): number {
  if (!lookBroll) return 1
  return Math.min(4, 1 + Math.floor(countWords(narration || '') / BROLL_MIN_WORDS))
}

export function wantsBroll(narration: string, lookBroll: boolean | undefined): boolean {
  return Boolean(lookBroll) && countWords(narration || '') >= BROLL_MIN_WORDS
}
