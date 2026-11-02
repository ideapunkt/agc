import React from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import type { ResolvedLook } from '../look'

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
  return (
    <AbsoluteFill
      style={{
        background,
        ...(style === 'grid' ? { backgroundSize: '64px 64px, 64px 64px, auto, auto, auto' } : {}),
      }}
    >
      {style === 'flat' ? null : (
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
      )}
    </AbsoluteFill>
  )
}
