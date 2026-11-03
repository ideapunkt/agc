import type { CSSProperties } from 'react'
import { Easing, interpolate, spring } from 'remotion'
import { VIDEO_FPS } from './config'

/** Curvas de spring con carácter. `editorial` es suave, `snappy` entra rápido con poco rebote. */
export type MotionKind = 'editorial' | 'snappy' | 'bouncy'

type SpringConfig = { damping: number; stiffness: number; mass: number }

/** Carácter de movimiento de un look: reescribe los tres resortes y la duración de cada uno. */
export type MotionPreset = 'standard' | 'crisp' | 'smooth' | 'lively'

const SPRING_PRESETS: Record<MotionPreset, { springs: Record<MotionKind, SpringConfig>; frames: Record<MotionKind, number> }> = {
  standard: {
    springs: {
      editorial: { damping: 22, stiffness: 120, mass: 0.9 },
      snappy: { damping: 20, stiffness: 220, mass: 0.7 },
      bouncy: { damping: 11, stiffness: 160, mass: 0.8 },
    },
    frames: { editorial: 22, snappy: 22, bouncy: 30 },
  },
  // Seco y rápido, sin rebote: titulares de prensa, minimalismo.
  crisp: {
    springs: {
      editorial: { damping: 28, stiffness: 200, mass: 0.8 },
      snappy: { damping: 30, stiffness: 300, mass: 0.7 },
      bouncy: { damping: 20, stiffness: 200, mass: 0.8 },
    },
    frames: { editorial: 16, snappy: 14, bouncy: 20 },
  },
  // Lento y amortiguado: corporativo, cine.
  smooth: {
    springs: {
      editorial: { damping: 26, stiffness: 90, mass: 1 },
      snappy: { damping: 24, stiffness: 150, mass: 0.9 },
      bouncy: { damping: 18, stiffness: 110, mass: 0.9 },
    },
    frames: { editorial: 28, snappy: 24, bouncy: 32 },
  },
  // Rebote visible: redes sociales.
  lively: {
    springs: {
      editorial: { damping: 15, stiffness: 150, mass: 0.8 },
      snappy: { damping: 13, stiffness: 240, mass: 0.7 },
      bouncy: { damping: 8, stiffness: 170, mass: 0.8 },
    },
    frames: { editorial: 24, snappy: 22, bouncy: 34 },
  },
}

/**
 * Preset activo de la composición. Remotion renderiza una composición por página, así que un valor
 * de módulo fijado al montar `NewsVideo` evita pasar el look por los ~40 puntos que usan `revealStyle`.
 */
let activePreset: MotionPreset = 'standard'
export function setMotionPreset(preset?: MotionPreset) {
  activePreset = preset && preset in SPRING_PRESETS ? preset : 'standard'
}
export function motionTiming(kind: MotionKind, preset: MotionPreset = activePreset) {
  const p = SPRING_PRESETS[preset]
  return { config: p.springs[kind], durationInFrames: p.frames[kind] }
}

/** Curva ease in-out para movimientos largos (Ken Burns) en lugar de interpolación lineal. */
export const EASE_SLOW = Easing.bezier(0.45, 0, 0.55, 1)
export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1)

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Progreso 0→1 con spring. Puede pasarse un poco de 1 en `bouncy`. */
export function springIn(frame: number, delay = 0, kind: MotionKind = 'editorial'): number {
  return spring({
    frame: Math.max(0, frame - delay),
    fps: VIDEO_FPS,
    config: motionTiming(kind).config,
    durationInFrames: motionTiming(kind).durationInFrames,
  })
}

/** Progreso 0→1 de una salida con ease-out entre dos frames. */
export function outProgress(frame: number, from: number, to: number): number {
  return interpolate(frame, [from, to], [0, 1], { ...CLAMP, easing: EASE_OUT })
}

export type RevealOptions = {
  delay?: number
  kind?: MotionKind
  /** Desplazamiento inicial en px (se anima a 0). */
  dx?: number
  dy?: number
  /** Escala inicial (se anima a 1). */
  scale?: number
  /** Opacidad final de reposo (por defecto 1). */
  maxOpacity?: number
  /** Cuadro de salida opcional: [inicio, fin]. */
  exit?: [number, number]
  exitDx?: number
  exitDy?: number
}

/**
 * Estilo de entrada (y salida opcional) para un elemento ya posicionado.
 * Solo añade opacity + transform: no toca left/top/right/bottom, así el layout
 * que se ajusta a mano sigue intacto.
 */
export function revealStyle(frame: number, opts: RevealOptions = {}): CSSProperties {
  const {
    delay = 0,
    kind = 'editorial',
    dx = 0,
    dy = 0,
    scale = 1,
    maxOpacity = 1,
    exit,
    exitDx = 0,
    exitDy = 0,
  } = opts
  const p = springIn(frame, delay, kind)
  const out = exit ? outProgress(frame, exit[0], exit[1]) : 0
  const opacity = Math.min(1, Math.max(0, p * 1.6)) * (1 - out) * maxOpacity
  const x = (1 - p) * dx + out * exitDx
  const y = (1 - p) * dy + out * exitDy
  const s = scale + (1 - scale) * p
  const parts: string[] = []
  if (x !== 0 || y !== 0) parts.push(`translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`)
  if (s !== 1) parts.push(`scale(${s.toFixed(4)})`)
  return { opacity, transform: parts.length ? parts.join(' ') : undefined }
}

export type CameraMove = {
  zoomIn: boolean
  /** Punto focal del zoom, en % del cuadro (entre 35 y 65 para no destapar bordes). */
  originX: number
  originY: number
  /** Multiplicador de la cantidad de zoom: <1 más lento, >1 más rápido. */
  speed: number
  /** Dirección del desplazamiento lateral y vertical (-1, 0 o 1). */
  panX: number
  panY: number
}

const FOCAL_POINTS: [number, number][] = [
  [50, 50],
  [38, 45],
  [62, 45],
  [45, 38],
  [55, 62],
  [40, 60],
]

/**
 * Movimiento de cámara de la escena `index`, determinista: cada escena mira a un punto distinto,
 * con velocidad y deriva propias, en vez de repetir el mismo zoom centrado. Alterna entrar/salir.
 */
export function cameraMove(index: number, offset = 0): CameraMove {
  const n = index * 2 + offset
  const focal = FOCAL_POINTS[(index * 5 + offset * 3) % FOCAL_POINTS.length]!
  return {
    zoomIn: (index + offset) % 2 === 0,
    originX: focal[0],
    originY: focal[1],
    speed: [1, 0.8, 1.25, 0.9, 1.15][n % 5]!,
    panX: [1, -1, 0, -1, 1][(n + 1) % 5]!,
    panY: [0, 1, -1, 1, 0][(n + 2) % 5]!,
  }
}

/** Escala y desplazamiento (en %) en el progreso `p` (0→1) del movimiento; el desplazamiento crece con el zoom. */
export function cameraPose(move: CameraMove, p: number, amount: number, base = 1) {
  const a = amount * move.speed
  const from = move.zoomIn ? base : base + a
  const to = move.zoomIn ? base + a : base
  const scale = from + (to - from) * p
  const drift = (scale - 1) * 12 * (move.zoomIn ? 1 : -1)
  return { scale, x: drift * move.panX + 0, y: drift * move.panY * 0.6 + 0 }
}
