import React from 'react'
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion'
import { layoutFor } from '../layout'
import type { ResolvedLook } from '../look'
import { EASE_OUT, revealStyle } from '../motion'
import type { SceneProps } from '../types'
import type { SceneTheme } from './Backdrop'
import { loadFont as loadBebas } from '@remotion/google-fonts/BebasNeue'

export type ContentProps = { scene: SceneProps; vertical: boolean; look: ResolvedLook }

export function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback
}

export function list(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => text(v)).filter(Boolean) : []
}

export const FONT = 'ui-sans-serif, system-ui, sans-serif'
const CONDENSED_FALLBACK = '"Bebas Neue", "Oswald", Impact, "Arial Narrow", sans-serif'

/** Familia de las escenas gráficas del look. La condensada se carga solo cuando el look la pide. */
export function displayFamily(look: ResolvedLook): string {
  if (look.surface.display !== 'condensed') return FONT
  try {
    return `${loadBebas('normal', { weights: ['400'], subsets: ['latin'] }).fontFamily}, ${CONDENSED_FALLBACK}`
  } catch {
    return CONDENSED_FALLBACK
  }
}

/** Estilo de tarjeta del look. `emphasis` marca la segunda columna / el elemento destacado. */
export function cardStyle(look: ResolvedLook, emphasis = false) {
  const { ink, accent2, radius = 18, card = 'tint' } = look.surface
  const accent = look.accent
  const second = accent2 || accent
  if (card === 'solid') {
    return {
      box: { borderRadius: radius, background: emphasis ? second : accent, border: 'none' } as React.CSSProperties,
      fg: emphasis ? accent : ink,
      muted: emphasis ? accent : ink,
      badge: emphasis ? accent : second,
      badgeFg: emphasis ? second : accent,
    }
  }
  if (card === 'outline') {
    return {
      box: { borderRadius: radius, background: 'transparent', border: `2px solid ${emphasis ? accent : second}` } as React.CSSProperties,
      fg: ink,
      muted: `color-mix(in srgb, ${ink} 68%, transparent)`,
      badge: accent,
      badgeFg: '#fff',
    }
  }
  return {
    box: {
      borderRadius: radius,
      background: emphasis ? `color-mix(in srgb, ${accent} 20%, transparent)` : `color-mix(in srgb, ${ink} 7%, transparent)`,
      border: `2px solid ${emphasis ? accent : `color-mix(in srgb, ${ink} 14%, transparent)`}`,
    } as React.CSSProperties,
    fg: ink,
    muted: `color-mix(in srgb, ${ink} 68%, transparent)`,
    badge: accent,
    badgeFg: look.surface.tone === 'light' ? '#fff' : '#111',
  }
}

/** Contenedor común: respeta los márgenes de `layout.scene` y deja libre la zona de subtítulos. */
export const Frame: React.FC<{
  vertical: boolean
  align?: 'center' | 'flex-start'
  ink?: string
  /** Tipografía de la escena (`displayFamily(look)`). */
  font?: string
  children: React.ReactNode
}> = ({ vertical, align = 'center', ink = '#f4f0e8', font = FONT, children }) => {
  const L = layoutFor(vertical).scene
  return (
    <AbsoluteFill
      style={{
        // AbsoluteFill trae width/height 100%: sin esto los insets left/right/top/bottom se ignoran.
        width: 'auto',
        height: 'auto',
        left: L.padX,
        right: L.padX,
        top: L.top,
        bottom: L.bottom,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: align,
        gap: L.gap,
        fontFamily: font,
        color: ink,
        textTransform: font === FONT ? undefined : 'uppercase',
      }}
    >
      {children}
    </AbsoluteFill>
  )
}

export const Label: React.FC<{ value?: string; theme: SceneTheme; vertical: boolean; delay?: number }> = ({
  value,
  theme,
  vertical,
  delay = 0,
}) => {
  const frame = useCurrentFrame()
  if (!value) return null
  return (
    <div
      style={{
        fontSize: layoutFor(vertical).scene.label,
        letterSpacing: '0.22em',
        textTransform: 'uppercase',
        fontWeight: 700,
        color: theme.accent,
        ...revealStyle(frame, { delay, kind: 'snappy', dx: -22 }),
      }}
    >
      {value}
    </div>
  )
}

/** Texto palabra por palabra con entrada escalonada. */
export const Words: React.FC<{
  value: string
  size: number
  weight?: number
  delay?: number
  stagger?: number
  color?: string
  lineHeight?: number
  /** Color de acento para las últimas N palabras (solo si el texto tiene 3 o más). */
  accent?: { color: string; last: number }
}> = ({ value, size, weight = 800, delay = 0, stagger = 3, color, lineHeight = 1.08, accent }) => {
  const frame = useCurrentFrame()
  return (
    <div style={{ fontSize: size, fontWeight: weight, lineHeight, color, textWrap: 'balance' }}>
      {value.split(/\s+/).filter(Boolean).map((word, i, all) => (
        <span
          key={i}
          style={{
            display: 'inline-block',
            color: accent && all.length >= 3 && i >= all.length - accent.last ? accent.color : undefined,
            marginRight: '0.26em',
            ...revealStyle(frame, { delay: delay + i * stagger, kind: 'snappy', dy: 28 }),
          }}
        >
          {word}
        </span>
      ))}
    </div>
  )
}

export const AccentBar: React.FC<{ theme: SceneTheme; delay?: number; width?: number }> = ({ theme, delay = 10, width = 120 }) => {
  const frame = useCurrentFrame()
  const p = interpolate(frame, [delay, delay + 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE_OUT })
  return <div style={{ height: 6, width: width * p, background: theme.accent, borderRadius: 3 }} />
}

export const SubText: React.FC<{ value: string; size: number; theme: SceneTheme; delay: number }> = ({ value, size, theme, delay }) => {
  const frame = useCurrentFrame()
  return (
    <div style={{ fontSize: size, lineHeight: 1.3, color: theme.muted, ...revealStyle(frame, { delay, kind: 'editorial', dy: 14 }) }}>
      {value}
    </div>
  )
}
