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
  return (
    kind === 'dissolve' ||
    kind === 'slide' ||
    kind === 'wipe' ||
    kind === 'zoom' ||
    kind === 'flip' ||
    kind === 'clock' ||
    kind === 'iris' ||
    kind === 'blinds' ||
    kind === 'halftone'
  )
}

const isFootage = (type?: string) => !type || type === 'footage'

/**
 * Transición con la que entra la escena `index` (la que la une con la anterior). Un look con
 * `transitionPool` alterna sus transiciones de entrada para que el video no repita siempre la misma;
 * si su transición base no se solapa (cut, dip) o no hay pool, manda la base.
 */
export function pairTransition(
  look: { transition: LookTransition; transitionPool?: LookTransition[] },
  index: number,
  /** Tipos de la escena anterior y de la nueva (`undefined` = `footage`). */
  types?: { prev?: string; next?: string },
): LookTransition {
  // Entre un plano de video/foto y una escena gráfica las formas llamativas (giro, iris, reloj) rompen
  // el ritmo: se funde suave. Entre dos escenas del mismo tipo manda el look.
  if (types && index >= 1 && isOverlapTransition(look.transition) && isFootage(types.prev) !== isFootage(types.next)) {
    return 'dissolve'
  }
  const pool = (look.transitionPool || []).filter(isOverlapTransition)
  if (!pool.length || !isOverlapTransition(look.transition) || index < 1) return look.transition
  return pool[(index - 1) % pool.length]!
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
  if (kind === 'flip') {
    // Entra girando sobre su eje (Y en horizontal, X en vertical) mientras la anterior termina de girar.
    const angle = ((1 - p) * -80).toFixed(2)
    const axis = vertical ? 'rotateX' : 'rotateY'
    return { opacity: Math.min(1, p * 2.2), transform: `perspective(1400px) ${axis}(${vertical ? -Number(angle) : angle}deg)` }
  }
  if (kind === 'clock') {
    // Barrido de reloj: una máscara cónica abre la escena desde las 12 en sentido horario.
    const deg = (p * 360).toFixed(2)
    const mask = `conic-gradient(from 0deg at 50% 50%, #000 ${deg}deg, transparent ${deg}deg)`
    return { WebkitMaskImage: mask, maskImage: mask }
  }
  if (kind === 'iris') {
    // Iris: un círculo crece desde el centro hasta cubrir las esquinas (72 % del lado de referencia).
    return { clipPath: `circle(${(p * 72).toFixed(2)}% at 50% 50%)` }
  }
  if (kind === 'blinds') {
    // Persianas: cada lama se abre de un lado al otro (8 lamas), a la vez.
    const open = (p * 100).toFixed(2)
    const dir = vertical ? '180deg' : '90deg'
    return {
      WebkitMaskImage: `linear-gradient(${dir}, #000 ${open}%, transparent ${open}%)`,
      maskImage: `linear-gradient(${dir}, #000 ${open}%, transparent ${open}%)`,
      WebkitMaskSize: vertical ? '100% 12.5%' : '12.5% 100%',
      maskSize: vertical ? '100% 12.5%' : '12.5% 100%',
    }
  }
  if (kind === 'halftone') {
    // Puntos de media tinta: un círculo en cada celda cuadrada crece hasta tocar a los vecinos y cubrirlo todo.
    const r = (p * 100).toFixed(2)
    const mask = `radial-gradient(circle at 50% 50%, #000 ${r}%, transparent ${r}%)`
    const size = vertical ? '16.667% 9.375%' : '12.5% 22.222%'
    return { WebkitMaskImage: mask, maskImage: mask, WebkitMaskSize: size, maskSize: size }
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
  if (kind === 'flip') {
    const axis = vertical ? 'rotateX' : 'rotateY'
    return { opacity: Math.max(0, 1 - p * 1.2), transform: `perspective(1400px) ${axis}(${(vertical ? -1 : 1) * p * 80}deg)` }
  }
  return {}
}
