import type React from 'react'
import { resolveLook, VIDEO_FPS } from './look'
import type { VideoLookProps } from './types'

export function transitionOverlapFrames(look?: VideoLookProps) {
  const resolved = resolveLook(look)
  if (resolved.transition === 'cut') return 0
  return Math.max(0, Math.round((resolved.transitionSec || 0) * VIDEO_FPS))
}

export type LookTransition = NonNullable<VideoLookProps['transition']>

/** Transiciones que entran sobre la cola visual de la escena anterior (sin mover el audio). */

export function isOverlapTransition(kind: LookTransition) {
  return kind === 'dissolve' || kind === 'slide' || kind === 'wipe' || kind === 'zoom'
}

/** Estilo de la escena entrante según el progreso `p` (0→1) de la transición. */

export function enterStyle(kind: LookTransition, p: number, vertical: boolean): React.CSSProperties {
  if (p >= 1) return {}
  const rest = (1 - p) * 100
  if (kind === 'slide') {
    return { transform: vertical ? `translateY(${rest}%)` : `translateX(${rest}%)` }
  }
  if (kind === 'wipe') {
    return { clipPath: vertical ? `inset(0 0 ${rest}% 0)` : `inset(0 ${rest}% 0 0)` }
  }
  if (kind === 'zoom') {
    return { opacity: p, transform: `scale(${(1 + (1 - p) * 0.18).toFixed(4)})` }
  }
  return { opacity: p }
}

/** Movimiento de la escena saliente mientras la nueva la cubre (parallax suave en slide). */

export function tailStyle(kind: LookTransition, p: number, vertical: boolean): React.CSSProperties {
  if (kind === 'slide') {
    const shift = (-p * 22).toFixed(2)
    return { transform: vertical ? `translateY(${shift}%)` : `translateX(${shift}%)` }
  }
  if (kind === 'zoom') return { transform: `scale(${(1 - p * 0.05).toFixed(4)})` }
  return {}
}
