/**
 * Modos de composición de un video con persona (9.4b). El video base nunca se desmonta, así el audio sigue
 * en los modos sin imagen; lo que cambia es la ventana por la que se ve y el color de fondo.
 *   full    video a pantalla completa
 *   window  fondo de color y el video dentro de una ventana de borde superior curvo, abajo
 *   graphic solo fondo de color (la persona no se ve; se oye su voz)
 */
export type CompositionMode = 'full' | 'window' | 'graphic'
export type ModeBackground = 'light' | 'dark'

export type ModeSegment = {
  startFrame: number
  endFrame: number
  mode: CompositionMode
  /** Color del fondo que asoma en `window` y `graphic`. */
  background?: ModeBackground
}

/** Ventana del video en fracciones del cuadro. `radius` es el radio del borde superior (fracción del ancho). */
export type WindowRect = { top: number; height: number; side: number; radius: number }

export const TRANSITION_FRAMES = 10

export function modeRect(mode: CompositionMode, vertical: boolean): WindowRect {
  if (mode === 'full') return { top: 0, height: 1, side: 0, radius: 0 }
  if (mode === 'window') {
    return vertical
      ? { top: 0.5, height: 0.5, side: 0.06, radius: 0.5 }
      : { top: 0.34, height: 0.66, side: 0.2, radius: 0.3 }
  }
  // graphic: la ventana se cierra hacia abajo hasta desaparecer.
  return { top: 1, height: 0, side: 0.06, radius: 0.5 }
}

export function blendRect(a: WindowRect, b: WindowRect, p: number): WindowRect {
  const mix = (x: number, y: number) => x + (y - x) * p
  return { top: mix(a.top, b.top), height: mix(a.height, b.height), side: mix(a.side, b.side), radius: mix(a.radius, b.radius) }
}

/** Segmento activo en `frame` y, si acaba de empezar, el anterior y el progreso (0→1) de la transición entre ellos. */
export function modeAt(segments: ModeSegment[], frame: number): { current: ModeSegment; previous?: ModeSegment; progress: number } {
  const sorted = [...segments].sort((a, b) => a.startFrame - b.startFrame)
  const fallback: ModeSegment = { startFrame: 0, endFrame: Infinity, mode: 'full' }
  let index = -1
  for (const [i, s] of sorted.entries()) if (frame >= s.startFrame) index = i
  const current = index >= 0 ? sorted[index]! : fallback
  const previous = index > 0 ? sorted[index - 1] : index === 0 ? fallback : undefined
  const progress = Math.min(1, Math.max(0, (frame - current.startFrame) / TRANSITION_FRAMES))
  return { current, previous: progress < 1 ? previous : undefined, progress }
}

/** Ventana en `frame`: la del modo actual, o el tramo de transición desde la del anterior. */
export function rectAt(segments: ModeSegment[], frame: number, vertical: boolean, ease: (p: number) => number = (p) => p): WindowRect {
  const { current, previous, progress } = modeAt(segments, frame)
  const target = modeRect(current.mode, vertical)
  return previous ? blendRect(modeRect(previous.mode, vertical), target, ease(progress)) : target
}

/** Fondo en `frame`: el del modo actual (el cambio de color acompaña a la ventana, sin transición propia). */
export function backgroundAt(segments: ModeSegment[], frame: number): ModeBackground {
  const { current, previous, progress } = modeAt(segments, frame)
  // Mientras entra `window`/`graphic` desde `full`, el color nuevo ya manda; al salir a `full` da igual.
  return (progress >= 0.5 || !previous ? current.background : previous.background) || 'light'
}

/** Valida y ordena segmentos: sin solapes, dentro del largo del video. */
export function normalizeSegments(raw: ModeSegment[] | undefined, totalFrames: number): ModeSegment[] {
  if (!raw?.length) return []
  const clean = raw
    .filter((s) => ['full', 'window', 'graphic'].includes(s.mode) && Number.isFinite(s.startFrame))
    .map((s) => ({ ...s, startFrame: Math.max(0, Math.round(s.startFrame)), endFrame: Math.min(totalFrames, Math.round(s.endFrame)) }))
    .filter((s) => s.endFrame > s.startFrame)
    .sort((a, b) => a.startFrame - b.startFrame)
  const out: ModeSegment[] = []
  for (const s of clean) {
    const prev = out[out.length - 1]
    out.push(prev && s.startFrame < prev.endFrame ? { ...s, startFrame: prev.endFrame } : s)
  }
  return out.filter((s) => s.endFrame > s.startFrame)
}

/**
 * Estilo de subtítulo por modo: en `full` van abajo con sombra sobre la imagen; en `window` suben al
 * hueco de arriba, sobre el fondo de color y en tinta que contraste con él; en `graphic`, sin persona, se
 * centran y crecen para ser el contenido.
 */
export function captionStyleFor(
  mode: CompositionMode,
  background: ModeBackground,
): { placement: 'bottom' | 'center' | 'top'; sizeScale: number; ink?: string } {
  if (mode === 'full') return { placement: 'bottom', sizeScale: 1 }
  const ink = background === 'dark' ? '#f4f1ea' : '#1b1b1f'
  return mode === 'window' ? { placement: 'top', sizeScale: 1, ink } : { placement: 'center', sizeScale: 1.5, ink }
}
