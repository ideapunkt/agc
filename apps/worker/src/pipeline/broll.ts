import { countWords } from '@agc/shared'

/** Palabras a partir de las que una escena (~5 s de voz) aguanta dos planos sin que el corte se sienta nervioso. */
export const BROLL_MIN_WORDS = 14

/**
 * ¿Lleva la escena un segundo clip (b-roll)? Solo si el look lo permite y la narración es lo bastante
 * larga: en frases cortas un solo plano se queda más tiempo y ahorra una descarga.
 */
export function wantsBroll(narration: string, lookBroll: boolean | undefined): boolean {
  return Boolean(lookBroll) && countWords(narration || '') >= BROLL_MIN_WORDS
}
