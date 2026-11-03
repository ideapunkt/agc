import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { VIDEO_FPS } from '../config'

// Mosaico de ruido de 220 px generado una sola vez por el navegador; se desplaza por pasos para que el grano "hierva".
const NOISE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='2.2 0 0 0 -0.6  2.2 0 0 0 -0.6  2.2 0 0 0 -0.6  0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")"

const SHIFTS: [number, number][] = [
  [0, 0],
  [-61, 37],
  [83, -45],
  [-29, -77],
  [52, 91],
  [-96, 14],
]

/** Posición del mosaico de grano en el fotograma `frame`: cambia cada 2 fotogramas, en bucle de 6 posiciones. */
export function grainShift(frame: number): [number, number] {
  return SHIFTS[Math.floor(Math.max(0, frame) / 2) % SHIFTS.length]!
}

/** Grano de película: ruido fino superpuesto (`overlay`) con la intensidad del look (0 a 1). */
export const Grain: React.FC<{ amount: number }> = ({ amount }) => {
  const frame = useCurrentFrame()
  if (amount <= 0) return null
  const [x, y] = grainShift(frame)
  return (
    <AbsoluteFill
      style={{
        backgroundImage: NOISE,
        backgroundSize: '220px 220px',
        backgroundPosition: `${x}px ${y}px`,
        mixBlendMode: 'overlay',
        opacity: Math.min(1, amount),
        pointerEvents: 'none',
      }}
    />
  )
}

/**
 * Intensidad de la viñeta en el fotograma `frame`. Con `pulse` respira ±20 % con un periodo de unos
 * 5 s, como un objetivo que se abre y se cierra; sin él es la fija del look.
 */
export function vignetteAmount(base: number, frame: number, pulse = false): number {
  if (!pulse || base <= 0) return base
  return base * (1 + 0.2 * Math.sin((2 * Math.PI * frame) / (VIDEO_FPS * 5)))
}
