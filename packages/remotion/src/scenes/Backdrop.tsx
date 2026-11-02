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
  return (
    <AbsoluteFill
      style={{
        background,
        ...(style === 'grid' ? { backgroundSize: '64px 64px, 64px 64px, auto, auto, auto' } : {}),
      }}
    />
  )
}
