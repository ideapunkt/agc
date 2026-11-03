import React from 'react'
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { layoutFor } from '../layout'
import type { ResolvedLook } from '../look'
import { EASE_OUT } from '../motion'

/** Paleta de las escenas gráficas: fondo e tinta del look, acento del look. */
export function sceneTheme(look: ResolvedLook) {
  const { bg, ink, tone } = look.surface
  return {
    bg,
    bg2: `color-mix(in srgb, ${look.accent} ${tone === 'light' ? 14 : 22}%, ${bg})`,
    ink,
    muted: `color-mix(in srgb, ${ink} 68%, transparent)`,
    accent: look.accent,
  }
}
export type SceneTheme = ReturnType<typeof sceneTheme>

/** Fondo generado por código: degradado con dos luces del color de acento que derivan lentamente. */
export const Backdrop: React.FC<{ look: ResolvedLook }> = ({ look }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const theme = sceneTheme(look)
  const t = frame / 24
  const ax = 28 + Math.sin(t * 0.55) * 10
  const ay = 24 + Math.cos(t * 0.4) * 8
  const bx = 76 + Math.cos(t * 0.45) * 9
  const by = 78 + Math.sin(t * 0.5) * 8
  const { style, tone } = look.surface
  const glow = `radial-gradient(60% 55% at ${ax}% ${ay}%, ${theme.bg2} 0%, transparent 70%), radial-gradient(50% 45% at ${bx}% ${by}%, color-mix(in srgb, ${look.accent} ${tone === 'light' ? 10 : 16}%, transparent) 0%, transparent 72%)`
  const grid = `linear-gradient(${theme.ink}10 1px, transparent 1px), linear-gradient(90deg, ${theme.ink}10 1px, transparent 1px)`
  const background =
    style === 'flat'
      ? theme.bg
      : style === 'grid'
        ? `${grid}, ${glow}, ${theme.bg}`
        : `${glow}, ${theme.bg}`
  const ring = look.surface.ink
  const motif = look.surface.motif ?? (style === 'flat' ? 'none' : 'rings')
  return (
    <AbsoluteFill
      style={{
        background,
        ...(style === 'grid' ? { backgroundSize: '64px 64px, 64px 64px, auto, auto, auto' } : {}),
      }}
    >
      {motif === 'rings' ? (
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0 }}>
          {[34, 22, 12].map((r, i) => (
            <circle
              key={r}
              cx={88 + Math.sin(t * 0.3 + i) * 2}
              cy={92 + Math.cos(t * 0.25 + i) * 2}
              r={r * (1 + Math.sin(t * 0.4 + i) * 0.03)}
              fill="none"
              stroke={ring}
              strokeOpacity={0.07 + i * 0.02}
              strokeWidth={0.25}
            />
          ))}
        </svg>
      ) : null}
      {motif === 'circles' ? (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', inset: 0 }}>
          {(() => {
            const base = height * (width < height ? 0.84 : 0.8)
            const left = width * 0.05
            const corner = Math.min(width, height) * 0.05
            const r = Math.min(width, height) * 0.04
            return (
              <>
                <path
                  d={`M ${left} 0 V ${base - corner} Q ${left} ${base} ${left + corner} ${base} H ${width - left}`}
                  fill="none"
                  stroke={look.surface.accent2 || look.accent}
                  strokeWidth={3}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={1 - Math.min(1, frame / 40)}
                />
                {[0.28, 0.46, 0.64].map((fx, i) => {
                  const pop = Math.min(1, Math.max(0, (frame - 10 - i * 6) / 14))
                  return <circle key={fx} cx={width * fx} cy={base - r - 6 + Math.sin(t * 0.8 + i) * 2} r={r * pop} fill={look.accent} />
                })}
              </>
            )
          })()}
        </svg>
      ) : null}
      {motif === 'rule' || motif === 'diagonal' || motif === 'frame' || motif === 'dots' ? (
        <ShapeMotif motif={motif} look={look} />
      ) : null}
    </AbsoluteFill>
  )
}

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Motivos de fondo propios de cada look, dibujados en píxeles reales del cuadro. */
const ShapeMotif: React.FC<{ motif: 'rule' | 'diagonal' | 'frame' | 'dots'; look: ResolvedLook }> = ({ motif, look }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const vertical = height > width
  const short = Math.min(width, height)
  const { ink } = look.surface
  const accent2 = look.surface.accent2 || look.accent
  const draw = (delay: number, span = 26) => interpolate(frame, [delay, delay + span], [0, 1], { ...clamp, easing: EASE_OUT })

  if (motif === 'rule') {
    // Doble filete de cabecera de periódico, bajo la zona del título de apertura.
    const y = height * (vertical ? 0.125 : 0.17)
    const x1 = width * 0.06
    const x2 = width * 0.94
    const a = draw(2)
    const b = draw(10)
    return (
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <line x1={x1} x2={x1 + (x2 - x1) * a} y1={y} y2={y} stroke={look.accent} strokeWidth={4} />
        <line x1={x1} x2={x1 + (x2 - x1) * b} y1={y + 11} y2={y + 11} stroke={ink} strokeOpacity={0.4} strokeWidth={1.5} />
      </svg>
    )
  }

  if (motif === 'diagonal') {
    const slide = (1 - draw(0, 30)) * width * 0.35
    const pts = (dx: number, dy: number) =>
      `${width * 0.52 + dx},${height + dy} ${width + dx},${height * 0.64 + dy} ${width + dx},${height * 0.8 + dy} ${width * 0.82 + dx},${height + dy}`
    return (
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <polygon points={pts(slide, 0)} fill={look.accent} fillOpacity={0.16} />
        <polygon points={pts(slide * 1.4 + width * 0.1, height * 0.03)} fill={accent2} fillOpacity={0.22} transform="translate(0,0)" />
      </svg>
    )
  }

  if (motif === 'frame') {
    // Esquinas de visor dentro de las franjas del letterbox.
    const barPct = parseFloat(layoutFor(vertical).letterbox.barHeight) / 100
    const bar = look.letterbox ? height * barPct : 0
    const m = short * 0.055
    const len = short * 0.075
    const grow = draw(0, 22)
    const o = (1 - grow) * m * 0.8
    const l = len * (0.4 + 0.6 * grow)
    const left = m - o
    const right = width - m + o
    const top = bar + m - o
    const bottom = height - bar - m + o
    const corner = (x: number, y: number, sx: number, sy: number, key: string) => (
      <path key={key} d={`M ${x + sx * l} ${y} H ${x} V ${y + sy * l}`} fill="none" stroke={ink} strokeOpacity={0.5 * grow} strokeWidth={2.5} />
    )
    return (
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {corner(left, top, 1, 1, 'tl')}
        {corner(right, top, -1, 1, 'tr')}
        {corner(left, bottom, 1, -1, 'bl')}
        {corner(right, bottom, -1, -1, 'br')}
      </svg>
    )
  }

  // dots: retícula de puntos en la esquina superior derecha que aparece en diagonal.
  const step = short * 0.034
  const size = 6
  const x0 = width - width * 0.06 - (size - 1) * step
  const y0 = height * (vertical ? 0.07 : 0.1)
  const cells: React.ReactNode[] = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const p = draw((r + c) * 1.6, 12)
      cells.push(<circle key={`${r}-${c}`} cx={x0 + c * step} cy={y0 + r * step} r={short * 0.0042 * p} fill={ink} fillOpacity={0.2} />)
    }
  }
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
      {cells}
    </svg>
  )
}
