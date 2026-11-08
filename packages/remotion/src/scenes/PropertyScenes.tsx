import React from 'react'
import { Img, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { AREA_MAP_SIZE, offsetPx } from '@agc/shared/client'
import { mediaSrc } from '../util'
import { layoutFor } from '../layout'
import { EASE_OUT, revealStyle } from '../motion'
import { sceneTheme } from './Backdrop'
import { cardStyle, displayFamily, Frame, Label, Words, text, type ContentProps } from './parts'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

type SpecKind = 'beds' | 'baths' | 'area' | 'levels'
type Spec = { kind: SpecKind; value: string; label: string }

const SPEC_KINDS: SpecKind[] = ['beds', 'baths', 'area', 'levels']

function specs(value: unknown): Spec[] {
  if (!Array.isArray(value)) return []
  const out: Spec[] = []
  for (const row of value) {
    const item = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
    const kind = SPEC_KINDS.find((k) => k === item.kind)
    const v = text(item.value).trim()
    if (kind && v) out.push({ kind, value: v, label: text(item.label) })
  }
  return out.slice(0, 4)
}

/** Tinta legible sobre el color de acento (blanco sobre azules y oscuros, negro sobre claros). */
function inkOn(color: string): string {
  const hex = color.trim().replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(hex)) return '#fff'
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const luminance = 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!)
  return luminance > 0.4 ? '#111' : '#fff'
}

/** Iconos de línea sencillos (24×24). */
const ICONS: Record<SpecKind, React.ReactNode> = {
  beds: (
    <>
      <path d="M3 18V7" />
      <path d="M3 13h18v5" />
      <path d="M21 18v-3a3 3 0 0 0-3-3h-7v1" />
      <circle cx="7" cy="10" r="1.6" />
    </>
  ),
  baths: (
    <>
      <path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
      <path d="M7 12V6a2 2 0 0 1 3.5-1.3" />
      <path d="M8 19l-1 2M16 19l1 2" />
    </>
  ),
  area: (
    <>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </>
  ),
  levels: (
    <>
      <path d="M3 20h5v-5h5v-5h5V5h3" />
    </>
  ),
}

const Icon: React.FC<{ kind: SpecKind; size: number; color: string }> = ({ kind, size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    {ICONS[kind]}
  </svg>
)

/** Número que cuenta hasta su valor final; si no es numérico, se muestra tal cual. */
function counted(raw: string, frame: number, start: number): string {
  const match = raw.match(/^(\D*?)(\d[\d,.]*)(.*)$/)
  if (!match) return raw
  const [, prefix = '', digits = '', suffix = ''] = match
  const target = Number(digits.replace(/,/g, ''))
  if (!Number.isFinite(target) || digits.includes('.')) return raw
  const shown = Math.round(interpolate(frame, [start, start + 26], [0, target], { ...CLAMP, easing: EASE_OUT }))
  const withCommas = digits.includes(',') ? shown.toLocaleString('en-US') : String(shown)
  return `${prefix}${withCommas}${suffix}`
}

/**
 * Ficha de la propiedad sobre la foto de portada: ubicación y título arriba,
 * precio grande y tarjetas de recámaras, baños, superficie y niveles abajo.
 */
export const PropertySpecsScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const title = text(scene.data?.title)
  const location = text(scene.data?.location)
  const price = text(scene.data?.price)
  const items = specs(scene.data?.items)
  const card = cardStyle(look)
  // Claro por defecto: velo crema y tarjetas blancas; `tone: 'dark'` conserva el velo oscuro.
  const light = scene.data?.tone !== 'dark'
  const ink = light ? '#1b1d21' : '#f6f2ea'
  const iconSize = L.body * 1.05
  const wipe = interpolate(frame, [10, 34], [0, 100], { ...CLAMP, easing: EASE_OUT })

  return (
    <Frame vertical={vertical} align="flex-start" ink={ink} font={displayFamily(look)}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
        <div>
          <Label value={location || scene.label} theme={theme} vertical={vertical} />
          {title ? (
            <div style={{ marginTop: L.gap * 0.6 }}>
              <Words value={title} size={L.title * 0.78} delay={4} />
            </div>
          ) : null}
          <div
            style={{
              marginTop: L.gap * 0.8,
              height: 4,
              width: `${wipe * 0.4}%`,
              background: theme.accent,
              borderRadius: 2,
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: L.gap }}>
          {price ? (
            <div
              style={{
                alignSelf: 'flex-start',
                padding: '10px 26px',
                borderRadius: look.surface.radius ?? 14,
                background: theme.accent,
                color: inkOn(theme.accent),
                fontSize: L.title * 0.7,
                fontWeight: 900,
                letterSpacing: '0.01em',
                ...revealStyle(frame, { delay: 14, kind: 'bouncy', scale: 0.85, dy: 22 }),
              }}
            >
              {price}
            </div>
          ) : null}
          {items.length ? (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, 1fr)`, gap: L.gap * 0.7 }}>
              {items.map((item, i) => (
                <div
                  key={item.kind}
                  style={{
                    padding: vertical ? '16px 8px' : '18px 14px',
                    textAlign: 'center',
                    backdropFilter: 'blur(10px)',
                    boxShadow: light ? '0 8px 22px rgba(30,30,30,0.22)' : undefined,
                    ...card.box,
                    background: light ? 'rgba(255,255,255,0.92)' : 'rgba(10,10,12,0.55)',
                    border: `2px solid ${theme.accent}`,
                    color: ink,
                    ...revealStyle(frame, { delay: 20 + i * 6, kind: 'snappy', dy: 36 }),
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <Icon kind={item.kind} size={iconSize} color={theme.accent} />
                  </div>
                  <div style={{ fontSize: L.body * (item.value.length > 4 ? (vertical ? 0.78 : 0.95) : 1.05), fontWeight: 900, lineHeight: 1.1, marginTop: 6, whiteSpace: 'nowrap' }}>
                    {counted(item.value, frame, 24 + i * 6)}
                  </div>
                  <div style={{ fontSize: L.body * 0.5, letterSpacing: '0.12em', textTransform: 'uppercase', opacity: 0.78, marginTop: 4 }}>
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </Frame>
  )
}

// ───────────────────────── Mapa de la zona ─────────────────────────

type MapPoi = { name: string; category: string; lat: number; lng: number; minutes: number; mode: 'walk' | 'drive' }

function mapPois(value: unknown): MapPoi[] {
  if (!Array.isArray(value)) return []
  const out: MapPoi[] = []
  for (const row of value) {
    const item = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
    const lat = Number(item.lat)
    const lng = Number(item.lng)
    const minutes = Number(item.minutes)
    const name = text(item.name)
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue
    out.push({
      name,
      category: text(item.category),
      lat,
      lng,
      minutes: Number.isFinite(minutes) ? minutes : 0,
      mode: item.mode === 'drive' ? 'drive' : 'walk',
    })
  }
  return out.slice(0, 6)
}

/** Separa marcadores que quedarían encimados (entre sí y sobre el pin); esquemático, no cartográfico. */
function declutter<T extends { x: number; y: number }>(items: T[], pin: { x: number; y: number }, gap: number): T[] {
  const out = items.map((item) => ({ ...item }))
  for (let round = 0; round < 40; round++) {
    for (let i = 0; i < out.length; i++) {
      const others = [pin, ...out.filter((_, j) => j !== i)]
      for (const other of others) {
        const dx = out[i]!.x - other.x
        const dy = out[i]!.y - other.y
        const dist = Math.hypot(dx, dy) || 0.001
        if (dist < gap) {
          const push = (gap - dist) / 2 + 0.5
          const ux = dist < 0.01 ? Math.cos(i * 2.4) : dx / dist
          const uy = dist < 0.01 ? Math.sin(i * 2.4) : dy / dist
          out[i]!.x += ux * push
          out[i]!.y += uy * push
        }
      }
    }
  }
  return out
}

/**
 * Mapa de la zona: mapa oscuro centrado en la propiedad, línea que se dibuja hacia cada punto
 * de interés (con su tiempo a pie o en auto) y tarjetas numeradas que entran una a una.
 * El mapa es una imagen estática de Mapbox: los marcadores se proyectan con Web Mercator.
 */
export const AreaMapScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const mapSrc = text(scene.data?.mapSrc)
  const zoom = Number(scene.data?.zoom) || 14
  const center = { lat: Number(scene.data?.lat), lng: Number(scene.data?.lng) }
  const pois = mapPois(scene.data?.pois)
  const heading = text(scene.data?.heading, 'La zona')
  const walkLabel = text(scene.data?.walkLabel, 'a pie')
  const driveLabel = text(scene.data?.driveLabel, 'en auto')
  const unit = text(scene.data?.minLabel, 'min')
  // Claro por defecto (videos más luminosos); `tone: 'dark'` conserva la versión oscura.
  const light = scene.data?.tone !== 'dark'
  const P = light
    ? {
        bg: '#f3f0ea', bgRgb: '243,240,234', ink: '#1b1d21', chip: '#ffffff', chipInk: '#1b1d21',
        card: 'rgba(255,255,255,0.9)', cardBorder: 'rgba(20,22,26,0.12)', shadow: '0 6px 18px rgba(30,30,30,0.28)',
        pinShadow: '0 8px 24px rgba(30,30,30,0.35)', top: 0.7, credit: 0.6,
      }
    : {
        bg: '#0b0d10', bgRgb: '11,13,16', ink: '#f6f2ea', chip: '#f6f2ea', chipInk: '#111',
        card: 'rgba(246,242,234,0.08)', cardBorder: 'rgba(246,242,234,0.18)', shadow: '0 6px 18px rgba(0,0,0,0.45)',
        pinShadow: '0 8px 24px rgba(0,0,0,0.5)', top: 0.75, credit: 0.55,
      }
  const valid = Number.isFinite(center.lat) && Number.isFinite(center.lng)

  const scale = Math.max(width, height) / AREA_MAP_SIZE
  const ax = vertical ? width * 0.5 : width * 0.31
  const ay = vertical ? height * 0.36 : height * 0.5
  const drift = interpolate(frame, [0, Math.max(1, scene.durationInFrames)], [1, 1.035], CLAMP)
  const markers = valid ? declutter(
    pois.map((poi) => {
      const { dx, dy } = offsetPx(center, poi, zoom)
      return { poi, x: ax + dx * scale, y: ay + dy * scale }
    }),
    { x: ax, y: ay },
    vertical ? 58 : 52,
  ) : []
  const pulse = (frame % 48) / 48

  return (
    <div style={{ position: 'absolute', inset: 0, background: P.bg, fontFamily: displayFamily(look), color: P.ink }}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${drift})`, transformOrigin: `${ax}px ${ay}px` }}>
        {mapSrc ? (
          <Img
            src={mediaSrc(mapSrc)}
            style={{
              position: 'absolute',
              left: ax - (AREA_MAP_SIZE * scale) / 2,
              top: ay - (AREA_MAP_SIZE * scale) / 2,
              width: AREA_MAP_SIZE * scale,
              height: AREA_MAP_SIZE * scale,
              opacity: interpolate(frame, [0, 14], [0, 1], CLAMP),
            }}
          />
        ) : null}
        <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
          {markers.map((m, i) => {
            const start = 22 + i * 10
            const len = Math.hypot(m.x - ax, m.y - ay)
            const drawn = interpolate(frame, [start, start + 14], [len, 0], { ...CLAMP, easing: EASE_OUT })
            return (
              <line
                key={i}
                x1={ax}
                y1={ay}
                x2={m.x}
                y2={m.y}
                stroke={theme.accent}
                strokeWidth={3}
                strokeDasharray={`${len} ${len}`}
                strokeDashoffset={drawn}
                strokeLinecap="round"
                opacity={0.85}
              />
            )
          })}
        </svg>
        {markers.map((m, i) => {
          const start = 30 + i * 10
          const pop = interpolate(frame, [start, start + 10], [0, 1], { ...CLAMP, easing: EASE_OUT })
          const size = vertical ? 52 : 46
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: m.x - size / 2,
                top: m.y - size / 2,
                width: size,
                height: size,
                borderRadius: '50%',
                background: P.chip,
                color: P.chipInk,
                border: `3px solid ${theme.accent}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: size * 0.5,
                transform: `scale(${pop})`,
                opacity: pop,
                boxShadow: P.shadow,
              }}
            >
              {i + 1}
            </div>
          )
        })}
        {/* La propiedad: pin con onda que se expande. */}
        <div
          style={{
            position: 'absolute',
            left: ax - 70,
            top: ay - 70,
            width: 140,
            height: 140,
            borderRadius: '50%',
            border: `3px solid ${theme.accent}`,
            transform: `scale(${0.3 + pulse * 0.7})`,
            opacity: (1 - pulse) * 0.8,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: ax - 22,
            top: ay - 22,
            width: 44,
            height: 44,
            borderRadius: '50%',
            background: theme.accent,
            border: '5px solid #fff',
            boxShadow: P.pinShadow,
            transform: `scale(${interpolate(frame, [4, 16], [0, 1], { ...CLAMP, easing: EASE_OUT })})`,
          }}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: vertical
            ? `linear-gradient(180deg, rgba(${P.bgRgb},${P.top}) 0%, rgba(${P.bgRgb},0) 18%, rgba(${P.bgRgb},0) 52%, ${P.bg} 72%)`
            : `linear-gradient(90deg, rgba(${P.bgRgb},0) 58%, ${P.bg} 66%), linear-gradient(180deg, rgba(${P.bgRgb},${P.top}) 0%, rgba(${P.bgRgb},0) 22%)`,
        }}
      />

      <div style={{ position: 'absolute', left: L.padX, top: vertical ? height * 0.05 : height * 0.07 }}>
        <Label value={heading} theme={theme} vertical={vertical} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: vertical ? L.padX : width * 0.64,
          right: L.padX,
          top: vertical ? height * 0.64 : height * 0.09,
          display: 'grid',
          gridTemplateColumns: vertical ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
          gap: 12,
        }}
      >
        {pois.map((poi, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: vertical ? '12px 14px' : '12px 16px',
              borderRadius: look.surface.radius ?? 14,
              background: P.card,
              border: `1.5px solid ${P.cardBorder}`,
              ...revealStyle(frame, { delay: 34 + i * 10, kind: 'snappy', dx: vertical ? 0 : 40, dy: vertical ? 24 : 0 }),
            }}
          >
            <div
              style={{
                flex: 'none',
                width: vertical ? 38 : 40,
                height: vertical ? 38 : 40,
                borderRadius: '50%',
                background: theme.accent,
                color: inkOn(theme.accent),
                fontWeight: 900,
                fontSize: vertical ? 20 : 22,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {i + 1}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: vertical ? 23 : 26, fontWeight: 800, lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {poi.name}
              </div>
              <div style={{ fontSize: vertical ? 18 : 20, opacity: 0.75, marginTop: 2 }}>
                {poi.minutes} {unit} {poi.mode === 'walk' ? walkLabel : driveLabel}
                {poi.category ? ` · ${poi.category}` : ''}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ position: 'absolute', right: 14, top: 10, fontSize: 12, opacity: P.credit, letterSpacing: '0.04em' }}>
        © Mapbox © OpenStreetMap
      </div>
    </div>
  )
}
