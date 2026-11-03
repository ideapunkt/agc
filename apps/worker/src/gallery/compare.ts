/** Diferencia entre dos imágenes RGB del mismo tamaño (bytes crudos rgb24). */
export type ImageDiff = {
  /** Diferencia media por canal, de 0 a 1. */
  mean: number
  /** Fracción de píxeles con algún canal distinto en más de `PIXEL_TOLERANCE`. */
  changed: number
}

const PIXEL_TOLERANCE = 32

export function diffRgb(a: Buffer, b: Buffer): ImageDiff {
  if (a.length !== b.length || a.length % 3 !== 0) throw new Error('Las imágenes no tienen el mismo tamaño')
  let sum = 0
  let changed = 0
  for (let i = 0; i < a.length; i += 3) {
    let worst = 0
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a[i + c]! - b[i + c]!)
      sum += d
      if (d > worst) worst = d
    }
    if (worst > PIXEL_TOLERANCE) changed++
  }
  return { mean: sum / a.length / 255, changed: changed / (a.length / 3) }
}

/**
 * Umbrales. Dos renders iguales dan imágenes idénticas (0 % de diferencia medido), así que quedan
 * ajustados para notar hasta un cambio de radio de tarjeta (~0,17 % de píxeles) y tolerar solo
 * diferencias mínimas de codificación entre equipos.
 */
export const MAX_MEAN = 0.0005
export const MAX_CHANGED = 0.0005

export function isRegression(diff: ImageDiff) {
  return diff.mean > MAX_MEAN || diff.changed > MAX_CHANGED
}
