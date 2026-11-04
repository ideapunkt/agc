import React from 'react'
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { layoutFor } from '../layout'
import { EASE_OUT, revealStyle, springIn } from '../motion'
import { sceneTheme } from './Backdrop'
import { Frame, Label, displayFamily, SubText, list, text, type ContentProps } from './parts'

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace'
const SERIF = 'ui-serif, Georgia, "Times New Roman", serif'
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Color de una línea de terminal según su primer carácter. */
function lineColor(line: string) {
  if (/^[$>]/.test(line)) return '#7dd3fc'
  if (/^[✓✔+]/.test(line)) return '#6ee7a8'
  if (/^[!✗x]/.test(line)) return '#f87171'
  return 'rgba(244,240,232,0.82)'
}

/** Ventana de terminal/código: las líneas se escriben una tras otra y el borde brilla. */
export const TerminalScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const lines = list(scene.data?.lines).slice(0, 7).map((l) => l.slice(0, 64))
  const title = text(scene.data?.title, 'terminal')
  const perFrame = 1.6
  const gap = 5
  let cursor = 10
  const starts = lines.map((line) => {
    const start = cursor
    cursor += Math.ceil(line.length / perFrame) + gap
    return start
  })
  const font = L.body * 0.62
  const pulse = 0.55 + 0.45 * Math.sin(frame / 7)
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <div
        style={{
          borderRadius: 18,
          background: '#0b0c10',
          border: `2px solid color-mix(in srgb, ${theme.accent} ${Math.round(40 + pulse * 40)}%, transparent)`,
          boxShadow: `0 0 ${30 + pulse * 30}px color-mix(in srgb, ${theme.accent} 28%, transparent), 0 24px 60px rgba(0,0,0,0.35)`,
          overflow: 'hidden',
          textTransform: 'none',
          ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.94, dy: 24 }),
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 18px', background: '#15161c' }}>
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
            <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />
          ))}
          <span style={{ marginLeft: 12, fontFamily: MONO, fontSize: font * 0.62, color: 'rgba(244,240,232,0.5)' }}>{title}</span>
        </div>
        <div style={{ padding: '22px 26px 26px', fontFamily: MONO, fontSize: font, lineHeight: 1.55, minHeight: font * 1.55 * Math.max(3, lines.length) }}>
          {lines.map((line, i) => {
            const shown = Math.max(0, Math.min(line.length, Math.floor((frame - starts[i]!) * perFrame)))
            const typing = shown > 0 && shown < line.length
            return (
              <div key={i} style={{ color: lineColor(line), whiteSpace: 'pre-wrap', minHeight: font * 1.55 }}>
                {line.slice(0, shown)}
                {typing ? <span style={{ background: theme.accent, color: 'transparent' }}>▌</span> : null}
              </div>
            )
          })}
        </div>
      </div>
    </Frame>
  )
}

type IconShape = { fill?: string; stroke?: string }
const ICONS: Record<string, IconShape[]> = {
  bolt: [{ fill: 'M13 2 4 14h7l-1 8 9-12h-7z' }],
  star: [{ fill: 'M12 2l3 6.9 7.5.7-5.7 5 1.8 7.4L12 18l-6.6 4 1.8-7.4-5.7-5 7.5-.7z' }],
  heart: [{ fill: 'M12 21s-7.5-4.6-9.5-9.2C1 8 3.2 4.5 6.8 4.5c2 0 3.5 1 5.2 3 1.7-2 3.2-3 5.2-3 3.6 0 5.8 3.5 4.3 7.3C19.5 16.4 12 21 12 21z' }],
  shield: [{ fill: 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5z' }, { stroke: 'M8.5 12l2.5 2.5 4.5-5' }],
  flame: [{ fill: 'M12 2c1 4-3 5.5-3 9.5a3 3 0 0 0 6 0c0-1.2-.5-2-1-3 3 1.5 5 4.2 5 7.5a7 7 0 0 1-14 0c0-5 4-7 7-14z' }],
  clock: [{ stroke: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' }, { stroke: 'M12 7v5l3 2' }],
  chart: [{ fill: 'M5 20V11h4v9zM10 20V4h4v16zM15 20v-6h4v6z' }],
  lock: [{ fill: 'M6 10h12v10H6z' }, { stroke: 'M8 10V7a4 4 0 0 1 8 0v3' }],
  check: [{ stroke: 'M5 12.5l4.5 4.5L19 7.5' }],
}
export const ICON_KEYS = Object.keys(ICONS)

const Icon: React.FC<{ name: string; size: number; color: string; inner: string }> = ({ name, size, color, inner }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    {(ICONS[name] || ICONS.star!).map((shape, i) =>
      shape.fill ? (
        <path key={i} d={shape.fill} fill={color} />
      ) : (
        <path key={i} d={shape.stroke} stroke={shape.fill ? color : inner === 'none' ? color : inner} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      ),
    )}
  </svg>
)

/** Tarjeta "icono de app" con rótulo de capítulo arriba y título en serif cursiva debajo. */
export const BadgeScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const { width, height } = useVideoConfig()
  const box = Math.min(width, height) * (vertical ? 0.4 : 0.34)
  const icon = text(scene.data?.icon, 'star')
  const kicker = text(scene.data?.kicker, scene.label || '')
  const title = text(scene.data?.title)
  const pop = springIn(frame, 3, 'bouncy')
  const gradient = `linear-gradient(180deg, ${theme.accent}, color-mix(in srgb, ${theme.accent} 55%, ${theme.ink}))`
  const serif: React.CSSProperties = {
    fontFamily: SERIF,
    fontStyle: 'italic',
    fontWeight: 800,
    textTransform: 'uppercase',
    letterSpacing: '-0.01em',
    textAlign: 'center',
    background: gradient,
    WebkitBackgroundClip: 'text',
    color: 'transparent',
  }
  return (
    <Frame vertical={vertical} align="center" ink={look.surface.ink} font={displayFamily(look)}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: L.gap * 1.2 }}>
        {kicker ? <div style={{ ...serif, fontSize: L.title * 0.9, ...revealStyle(frame, { delay: 0, kind: 'snappy', dy: -24 }) }}>{kicker}</div> : null}
        <div
          style={{
            width: box,
            height: box,
            borderRadius: box * 0.23,
            background: '#ffffff',
            boxShadow: '0 28px 70px rgba(0,0,0,0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${0.6 + 0.4 * pop})`,
            opacity: Math.min(1, pop * 1.4),
          }}
        >
          <div
            style={{
              width: box * 0.74,
              height: box * 0.74,
              borderRadius: box * 0.17,
              background: theme.accent,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={icon} size={box * 0.46} color="#fff" inner="#fff" />
          </div>
        </div>
        {title ? <div style={{ ...serif, fontSize: L.title * 0.9, ...revealStyle(frame, { delay: 12, kind: 'editorial', dy: 24 }) }}>{title}</div> : null}
      </div>
    </Frame>
  )
}

/** Progreso: anillo con porcentaje que se llena, o barra con marco que se dibuja. */
export const ProgressScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const { width, height } = useVideoConfig()
  const value = Math.max(0, Math.min(100, Number(scene.data?.value) || 0))
  const p = interpolate(frame, [8, 54], [0, 1], { ...clamp, easing: EASE_OUT })
  const shown = Math.round(value * p)
  const caption = text(scene.data?.caption)
  const heading = text(scene.data?.heading)
  if (scene.data?.style === 'bar') {
    const total = Number(scene.data?.total) || 0
    const done = total ? Math.round((value / 100) * total * p) : null
    const frameDraw = interpolate(frame, [40, 64], [0, 1], { ...clamp, easing: EASE_OUT })
    return (
      <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
        <Label value={scene.label} theme={theme} vertical={vertical} />
        <div style={{ position: 'relative', background: '#0b0c10', borderRadius: 18, padding: '34px 36px', color: '#f4f0e8', textTransform: 'none', ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.95, dy: 20 }) }}>
          <div style={{ fontFamily: MONO, fontSize: L.body * 0.7, color: '#5ad1e6', marginBottom: 22 }}>
            {done !== null ? `${done} of ${total} · ` : ''}
            {shown}%
          </div>
          <div style={{ height: 22, borderRadius: 11, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ width: `${shown}%`, height: '100%', borderRadius: 11, background: '#1fb6d4' }} />
          </div>
          <div style={{ position: 'absolute', inset: -10, borderRadius: 26, border: `5px solid ${theme.accent}`, clipPath: `inset(0 ${(1 - frameDraw) * 100}% 0 0)` }} />
        </div>
        {heading ? <div style={{ fontSize: L.body, fontWeight: 800, ...revealStyle(frame, { delay: 14, kind: 'snappy', dy: 18 }) }}>{heading}</div> : null}
        {caption ? <SubText value={caption} size={L.body * 0.7} theme={theme} delay={20} /> : null}
      </Frame>
    )
  }
  const size = Math.min(width, height) * (vertical ? 0.5 : 0.42)
  const stroke = size * 0.1
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  return (
    <Frame vertical={vertical} align="center" ink={look.surface.ink} font={displayFamily(look)}>
      <div style={{ display: 'flex', flexDirection: vertical ? 'column' : 'row', alignItems: 'center', gap: L.gap * 2 }}>
        <div style={{ position: 'relative', width: size, height: size, ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.85 }) }}>
          <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`color-mix(in srgb, ${look.surface.ink} 14%, transparent)`} strokeWidth={stroke} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={theme.accent} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - (value / 100) * p)} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.26, fontWeight: 900, fontVariantNumeric: 'lining-nums tabular-nums' }}>{shown}%</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: L.gap * 0.6, alignItems: vertical ? 'center' : 'flex-start', textAlign: vertical ? 'center' : 'left' }}>
          <Label value={scene.label} theme={theme} vertical={vertical} />
          {heading ? <div style={{ fontSize: L.title * 0.8, fontWeight: 800, lineHeight: 1.1, ...revealStyle(frame, { delay: 10, kind: 'snappy', dy: 20 }) }}>{heading}</div> : null}
          {caption ? <SubText value={caption} size={L.body * 0.75} theme={theme} delay={18} /> : null}
        </div>
      </div>
    </Frame>
  )
}

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Tarjeta de texto (captura de un mensaje o documento) con frases que se subrayan con marcador. */
export const HighlightScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const body = text(scene.data?.text)
  const marked = new Set(list(scene.data?.marks).flatMap((m) => m.split(/\s+/).map(bare)).filter(Boolean))
  const source = text(scene.data?.source)
  const words = body.split(/\s+/).filter(Boolean)
  let order = 0
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <div style={{ background: '#ffffff', color: '#14171c', textTransform: 'none', borderRadius: 22, padding: '34px 38px', boxShadow: '0 26px 60px rgba(0,0,0,0.28)', ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.95, dy: 26 }) }}>
        {source ? <div style={{ fontSize: L.body * 0.5, fontWeight: 700, color: '#6b7280', marginBottom: 14 }}>{source}</div> : null}
        <div style={{ fontSize: L.body * 0.82, lineHeight: 1.4, fontWeight: 500 }}>
          {words.map((w, i) => {
            const hit = marked.has(bare(w))
            const at = 26 + order * 5
            if (hit) order += 1
            const sweep = hit ? interpolate(frame, [at, at + 10], [0, 100], { ...clamp, easing: EASE_OUT }) : 0
            return (
              <span
                key={i}
                style={{
                  marginRight: '0.28em',
                  display: 'inline-block',
                  backgroundImage: hit ? `linear-gradient(#fde68a, #fde68a)` : undefined,
                  backgroundRepeat: 'no-repeat',
                  backgroundSize: `${sweep}% 100%`,
                  fontWeight: hit ? 800 : 500,
                }}
              >
                {w}
              </span>
            )
          })}
        </div>
      </div>
    </Frame>
  )
}

/** Frase dentro de un marco que se dibuja solo alrededor del texto (un trazo que recorre el borde). */
export const FrameScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const body = text(scene.data?.text, text(scene.data?.title))
  const caption = text(scene.data?.caption)
  const draw = interpolate(frame, [4, 36], [0, 1], { ...clamp, easing: EASE_OUT })
  return (
    <Frame vertical={vertical} align="center" ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <div style={{ position: 'relative', padding: `${L.gap * 1.6}px ${L.gap * 1.8}px`, alignSelf: 'stretch' }}>
        {/* Cuatro trazos que se dibujan en orden (arriba, derecha, abajo, izquierda) y cierran el marco. */}
        {(() => {
          const t = 6
          const seg = (i: number) => Math.min(1, Math.max(0, draw * 4 - i))
          const line: React.CSSProperties = { position: 'absolute', background: theme.accent }
          return (
            <>
              <div style={{ ...line, left: 0, top: 0, height: t, width: '100%', transformOrigin: 'left', transform: `scaleX(${seg(0)})` }} />
              <div style={{ ...line, right: 0, top: 0, width: t, height: '100%', transformOrigin: 'top', transform: `scaleY(${seg(1)})` }} />
              <div style={{ ...line, right: 0, bottom: 0, height: t, width: '100%', transformOrigin: 'right', transform: `scaleX(${seg(2)})` }} />
              <div style={{ ...line, left: 0, bottom: 0, width: t, height: '100%', transformOrigin: 'bottom', transform: `scaleY(${seg(3)})` }} />
            </>
          )
        })()}
        <div
          style={{
            fontSize: L.title * 0.8,
            lineHeight: 1.12,
            fontWeight: 800,
            textAlign: 'center',
            ...revealStyle(frame, { delay: 14, kind: 'editorial', dy: 14 }),
          }}
        >
          {body}
        </div>
      </div>
      {caption ? <SubText value={caption} size={L.body * 0.7} theme={theme} delay={30} /> : null}
    </Frame>
  )
}

/** Pregunta con 2 a 4 opciones que entran una a una; la elegida se rellena y se marca. */
export const DialogScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const question = text(scene.data?.question, text(scene.data?.title))
  const options = list(scene.data?.options).slice(0, 4)
  const picked = Math.max(1, Math.min(options.length, Math.round(Number(scene.data?.choice) || 1))) - 1
  const select = interpolate(frame, [44, 56], [0, 1], { ...clamp, easing: EASE_OUT })
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <div style={{ fontSize: L.body * 1.05, fontWeight: 800, lineHeight: 1.2, ...revealStyle(frame, { delay: 2, kind: 'editorial', dy: 16 }) }}>{question}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: L.gap * 0.7, marginTop: L.gap }}>
        {options.map((option, i) => {
          const chosen = i === picked
          const fill = chosen ? select : 0
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 18,
                padding: '20px 26px',
                borderRadius: look.surface.radius ?? 16,
                border: `3px solid ${chosen && fill > 0.5 ? theme.accent : `color-mix(in srgb, ${theme.ink} 28%, transparent)`}`,
                background: `color-mix(in srgb, ${theme.accent} ${Math.round(fill * 90)}%, transparent)`,
                color: fill > 0.6 ? theme.bg : theme.ink,
                fontSize: L.body * 0.78,
                fontWeight: 700,
                ...revealStyle(frame, { delay: 12 + i * 6, kind: 'snappy', dy: 18 }),
              }}
            >
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 34,
                  flexShrink: 0,
                  border: `3px solid ${fill > 0.6 ? theme.bg : theme.accent}`,
                  background: chosen ? (fill > 0.6 ? theme.bg : 'transparent') : 'transparent',
                }}
              />
              <span>{option}</span>
            </div>
          )
        })}
      </div>
    </Frame>
  )
}
