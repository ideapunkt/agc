import React from 'react'
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { layoutFor } from '../layout'
import { EASE_OUT, outProgress, revealStyle } from '../motion'
import type { MotionSceneType, SceneProps } from '../types'
import { sceneTheme } from './Backdrop'
import { ChartScene, CompareScene, KineticScene, TimelineScene } from './DataScenes'
import { GalleryScene, SplitScene } from './MediaScenes'
import { AreaMapScene, PropertySpecsScene } from './PropertyScenes'
import { BadgeScene, DialogScene, FrameScene, HighlightScene, ProgressScene, TerminalScene } from './RichScenes'
import { AccentBar, Frame, cardStyle, displayFamily, Label, SubText, Words, list, text, type ContentProps } from './parts'

const TitleScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <Words value={text(scene.data?.title, text(scene.data?.text))} size={L.title} delay={4} accent={{ color: theme.accent, last: 1 }} />
      <AccentBar theme={theme} />
      {text(scene.data?.subtitle) ? (
        <SubText value={text(scene.data?.subtitle)} size={L.body * 0.7} theme={theme} delay={16} />
      ) : null}
    </Frame>
  )
}

const StatScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const target = Number(scene.data?.value)
  const hasNumber = Number.isFinite(target)
  const shown = hasNumber
    ? Math.round(interpolate(frame, [6, 48], [0, target], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE_OUT }))
    : 0
  const display = hasNumber ? shown.toLocaleString('es-ES') : text(scene.data?.value)
  const { width } = useVideoConfig()
  // El número se ajusta al ancho disponible calculando con el valor final (dígitos tabulares: el ancho no baila).
  const finalText = hasNumber ? target.toLocaleString('es-ES') : text(scene.data?.value)
  const units = finalText.length + 0.5 * (text(scene.data?.prefix).length + text(scene.data?.suffix).length)
  const statSize = Math.min(L.stat, (width - 2 * L.padX) / Math.max(1, units * 0.62))
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <div
        style={{
          fontSize: statSize,
          whiteSpace: 'nowrap',
          fontWeight: 900,
          lineHeight: 0.95,
          letterSpacing: '-0.03em',
          fontVariantNumeric: 'lining-nums tabular-nums',
          ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.9, dy: 20 }),
        }}
      >
        <span style={{ color: theme.accent }}>{text(scene.data?.prefix)}</span>
        <span
          style={{
            backgroundImage:
              look.surface.tone === 'light'
                ? `linear-gradient(${look.surface.ink}, ${look.surface.ink})`
                : `linear-gradient(180deg, ${look.surface.ink} 35%, color-mix(in srgb, ${theme.accent} 70%, ${look.surface.ink}))`,
            WebkitBackgroundClip: 'text',
            color: 'transparent',
          }}
        >
          {display}
        </span>
        <span style={{ color: theme.accent, fontSize: '0.5em' }}>{text(scene.data?.suffix)}</span>
      </div>
      <AccentBar theme={theme} delay={14} />
      <SubText value={text(scene.data?.caption, text(scene.data?.label))} size={L.body} theme={theme} delay={20} />
    </Frame>
  )
}

const ListScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const items = list(scene.data?.items).slice(0, 6)
  const heading = text(scene.data?.heading, text(scene.data?.title))
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      {heading ? <Words value={heading} size={L.title * 0.78} delay={2} /> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: L.gap * 0.8, marginTop: 4 }}>
        {items.map((item, i) => {
          const card = cardStyle(look, false)
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                padding: '14px 22px 14px 16px',
                ...card.box,
                color: card.fg,
                fontSize: L.body * 0.92,
                fontWeight: 600,
                lineHeight: 1.2,
                ...revealStyle(frame, { delay: 14 + i * 7, kind: 'editorial', dx: -40 }),
              }}
            >
              <span
                style={{
                  flex: '0 0 auto',
                  width: L.body * 1.25,
                  height: L.body * 1.25,
                  borderRadius: '50%',
                  background: card.badge,
                  color: card.badgeFg,
                  fontSize: L.body * 0.7,
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {i + 1}
              </span>
              <span>{item}</span>
            </div>
          )
        })}
      </div>
    </Frame>
  )
}

const QuoteScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <div
        style={{
          fontSize: L.title * 2.2,
          lineHeight: 0.6,
          height: L.title * 0.9,
          fontFamily: 'ui-serif, Georgia, serif',
          color: theme.accent,
          ...revealStyle(frame, { delay: 0, kind: 'bouncy', scale: 0.7 }),
        }}
      >
        “
      </div>
      <Words
        value={text(scene.data?.text, text(scene.data?.quote))}
        size={L.title * 0.7}
        weight={600}
        delay={6}
        stagger={2}
        lineHeight={1.2}
      />
      {text(scene.data?.author) ? (
        <SubText value={`— ${text(scene.data?.author)}`} size={L.body * 0.7} theme={theme} delay={22} />
      ) : null}
    </Frame>
  )
}

const CtaScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const button = text(scene.data?.button)
  const contact = [text(scene.data?.url), text(scene.data?.phone)].filter(Boolean).join('  ·  ')
  const pulse = 1 + Math.sin(frame / 7) * 0.012 * outProgress(frame, 18, 34)
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      <Words value={text(scene.data?.title, text(scene.data?.text))} size={L.title} delay={4} />
      {button ? (
        <div
          style={{
            alignSelf: 'flex-start',
            padding: '14px 28px',
            borderRadius: 999,
            background: theme.accent,
            color: look.surface.tone === 'light' ? '#fff' : '#111',
            fontSize: L.body * 0.75,
            fontWeight: 800,
            ...revealStyle(frame, { delay: 18, kind: 'bouncy', scale: 0.8, dy: 16 }),
            transform: `${revealStyle(frame, { delay: 18, kind: 'bouncy', scale: 0.8, dy: 16 }).transform || ''} scale(${pulse.toFixed(4)})`,
          }}
        >
          {button}
        </div>
      ) : null}
      {contact ? <SubText value={contact} size={L.body * 0.62} theme={theme} delay={26} /> : null}
    </Frame>
  )
}

const REGISTRY: Partial<Record<MotionSceneType, React.FC<ContentProps>>> = {
  title: TitleScene,
  stat: StatScene,
  list: ListScene,
  quote: QuoteScene,
  cta: CtaScene,
  compare: CompareScene,
  chart: ChartScene,
  timeline: TimelineScene,
  kinetic: KineticScene,
  terminal: TerminalScene,
  badge: BadgeScene,
  progress: ProgressScene,
  highlight: HighlightScene,
  frame: FrameScene,
  dialog: DialogScene,
  split: SplitScene,
  gallery: GalleryScene,
  property_specs: PropertySpecsScene,
  area_map: AreaMapScene,
}

/** ¿La escena es gráfica (se dibuja por código) en lugar de un plano de video? */
export function isContentScene(scene: SceneProps): boolean {
  return Boolean(scene.type && REGISTRY[scene.type])
}

export const ContentScene: React.FC<ContentProps> = (props) => {
  const Component = props.scene.type ? REGISTRY[props.scene.type] : undefined
  return Component ? <Component {...props} /> : null
}
