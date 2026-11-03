import React from 'react'
import { interpolate, useCurrentFrame } from 'remotion'
import { layoutFor } from '../layout'
import { EASE_OUT, revealStyle } from '../motion'
import { sceneTheme } from './Backdrop'
import { AccentBar, Frame, cardStyle, displayFamily, Label, Words, list, text, type ContentProps } from './parts'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

type Side = { title: string; points: string[] }

function side(value: unknown): Side {
  const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return { title: text(row.title), points: list(row.points).slice(0, 4) }
}

/** Dos columnas lado a lado (en vertical, una sobre otra). */
export const CompareScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const sides = [side(scene.data?.left), side(scene.data?.right)]
  const heading = text(scene.data?.heading)
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      {heading ? <Words value={heading} size={L.title * 0.62} delay={2} /> : null}
      <div style={{ display: 'flex', flexDirection: vertical ? 'column' : 'row', gap: L.gap * 1.4 }}>
        {sides.map((col, i) => {
          const card = cardStyle(look, i === 1)
          return (
          <div
            key={i}
            style={{
              flex: 1,
              padding: '22px 26px',
              ...card.box,
              color: card.fg,
              ...revealStyle(frame, { delay: 8 + i * 8, kind: 'editorial', dx: i === 0 ? -36 : 36, dy: vertical ? 24 : 0 }),
            }}
          >
            <div style={{ fontSize: L.body * 0.9, fontWeight: 800, marginBottom: 12, color: look.surface.card === 'solid' ? card.fg : i === 1 ? theme.accent : theme.ink }}>
              {col.title}
            </div>
            {col.points.map((point, p) => (
              <div
                key={p}
                style={{
                  fontSize: L.body * 0.62,
                  lineHeight: 1.25,
                  marginTop: 8,
                  color: card.muted,
                  ...revealStyle(frame, { delay: 18 + i * 8 + p * 5, kind: 'snappy', dy: 10 }),
                }}
              >
                {point}
              </div>
            ))}
          </div>
          )
        })}
      </div>
    </Frame>
  )
}

type Bar = { label: string; value: number }

function bars(value: unknown): Bar[] {
  if (!Array.isArray(value)) return []
  return value
    .map((row) => {
      const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
      return { label: text(r.label), value: Number(r.value) }
    })
    .filter((row) => row.label && Number.isFinite(row.value) && row.value >= 0)
    .slice(0, 5)
}

/** Barras horizontales que crecen y cuentan; todas escaladas al valor máximo. */
export const ChartScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const items = bars(scene.data?.items)
  const unit = text(scene.data?.unit)
  const max = Math.max(1, ...items.map((row) => row.value))
  const heading = text(scene.data?.heading)
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      {heading ? <Words value={heading} size={L.title * 0.62} delay={2} /> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: L.gap * 0.9 }}>
        {items.map((row, i) => {
          const start = 10 + i * 6
          const p = interpolate(frame, [start, start + 28], [0, 1], { ...CLAMP, easing: EASE_OUT })
          const shown = Math.round(row.value * p)
          return (
            <div key={i} style={{ ...revealStyle(frame, { delay: start - 4, kind: 'snappy', dx: -24 }) }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: L.body * 0.62, marginBottom: 6 }}>
                <span style={{ fontWeight: 600 }}>{row.label}</span>
                <span style={{ fontWeight: 800, color: theme.accent, fontVariantNumeric: 'lining-nums tabular-nums' }}>
                  {shown.toLocaleString('es-ES')}
                  {unit}
                </span>
              </div>
              <div style={{ height: 18, borderRadius: 9, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${((row.value / max) * 100 * p).toFixed(2)}%`,
                    borderRadius: 9,
                    background: theme.accent,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </Frame>
  )
}

type Step = { label: string; text: string }

function steps(value: unknown): Step[] {
  if (!Array.isArray(value)) return []
  return value
    .map((row) => {
      const r = (row && typeof row === 'object' ? row : typeof row === 'string' ? { label: row } : {}) as Record<string, unknown>
      return { label: text(r.label), text: text(r.text) }
    })
    .filter((row) => row.label)
    .slice(0, 5)
}

/** Hitos conectados por una línea que se dibuja (en fila en horizontal, en columna en vertical). */
export const TimelineScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const items = steps(scene.data?.steps)
  const heading = text(scene.data?.heading)
  const draw = interpolate(frame, [6, 6 + items.length * 9], [0, 1], { ...CLAMP, easing: EASE_OUT })
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      {heading ? <Words value={heading} size={L.title * 0.62} delay={2} /> : null}
      <div style={{ position: 'relative', display: 'flex', flexDirection: vertical ? 'column' : 'row', gap: L.gap * 1.2, marginTop: 10 }}>
        <div
          style={{
            position: 'absolute',
            background: 'rgba(255,255,255,0.16)',
            ...(vertical ? { left: 9, top: 9, bottom: 9, width: 4 } : { left: 9, right: 9, top: 9, height: 4 }),
          }}
        >
          <div
            style={{
              background: theme.accent,
              ...(vertical ? { width: '100%', height: `${draw * 100}%` } : { height: '100%', width: `${draw * 100}%` }),
            }}
          />
        </div>
        {items.map((step, i) => (
          <div
            key={i}
            style={{
              position: 'relative',
              flex: vertical ? undefined : 1,
              display: 'flex',
              flexDirection: vertical ? 'row' : 'column',
              alignItems: vertical ? 'center' : 'flex-start',
              gap: 16,
              ...revealStyle(frame, { delay: 8 + i * 9, kind: 'bouncy', scale: 0.9, dy: vertical ? 0 : 16, dx: vertical ? -20 : 0 }),
            }}
          >
            <span style={{ flex: '0 0 auto', width: 22, height: 22, borderRadius: 11, background: theme.accent, border: `4px solid ${theme.bg}` }} />
            <div>
              <div style={{ fontSize: L.body * 0.72, fontWeight: 800 }}>{step.label}</div>
              {step.text ? <div style={{ fontSize: L.body * 0.52, color: theme.muted, marginTop: 4 }}>{step.text}</div> : null}
            </div>
          </div>
        ))}
      </div>
    </Frame>
  )
}

/** Frase clave grande, palabra a palabra; las palabras de `emphasis` salen en el color de acento. */
export const KineticScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const emphasis = new Set(list(scene.data?.emphasis).map((w) => w.toLowerCase()))
  const words = text(scene.data?.text).split(/\s+/).filter(Boolean)
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <div style={{ fontSize: L.title * 1.2, fontWeight: 900, lineHeight: 1.04, letterSpacing: '-0.02em' }}>
        {words.map((word, i) => {
          const hot = emphasis.has(word.toLowerCase().replace(/[.,;:!?¡¿"]/g, ''))
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                marginRight: '0.24em',
                color: hot ? theme.accent : undefined,
                ...revealStyle(frame, { delay: 4 + i * 4, kind: hot ? 'bouncy' : 'snappy', dy: 34, scale: hot ? 0.8 : 0.95 }),
              }}
            >
              {word}
            </span>
          )
        })}
      </div>
      <AccentBar theme={theme} delay={8 + words.length * 4} />
    </Frame>
  )
}
