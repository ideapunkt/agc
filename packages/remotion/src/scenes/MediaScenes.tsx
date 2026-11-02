import React from 'react'
import { Img, interpolate, useCurrentFrame } from 'remotion'
import { layoutFor } from '../layout'
import { EASE_OUT, revealStyle } from '../motion'
import { mediaSrc } from '../util'
import { sceneTheme } from './Backdrop'
import { AccentBar, Frame, cardStyle, displayFamily, Label, SubText, Words, list, text, type ContentProps } from './parts'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Imagen en una tarjeta redondeada: se revela con un recorte lateral y respira con un zoom lento. */
const Picture: React.FC<{ src: string; radius: number; delay?: number; from?: 'left' | 'right' | 'bottom'; style?: React.CSSProperties }> = ({
  src,
  radius,
  delay = 0,
  from = 'left',
  style,
}) => {
  const frame = useCurrentFrame()
  const p = interpolate(frame, [delay, delay + 20], [0, 1], { ...clamp, easing: EASE_OUT })
  const inset = (1 - p) * 100
  const clip = from === 'left' ? `inset(0 ${inset}% 0 0)` : from === 'right' ? `inset(0 0 0 ${inset}%)` : `inset(${inset}% 0 0 0)`
  const zoom = 1.02 + Math.min(1, frame / 240) * 0.08
  return (
    <div style={{ overflow: 'hidden', borderRadius: radius, boxShadow: '0 24px 60px rgba(0,0,0,0.3)', clipPath: clip, ...style }}>
      <Img src={mediaSrc(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
    </div>
  )
}

/** Imagen propia a un lado, texto al otro. `data.image` es el archivo; `data.side` = left | right. */
export const SplitScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const image = text(scene.data?.image, list(scene.data?.images)[0] || '')
  const left = scene.data?.side !== 'right'
  const title = text(scene.data?.title)
  const body = text(scene.data?.body, text(scene.data?.subtitle))
  const copy = (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: L.gap, justifyContent: 'center', minWidth: 0 }}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      {title ? <Words value={title} size={L.title * (vertical ? 0.85 : 0.8)} delay={6} accent={{ color: theme.accent, last: 1 }} /> : null}
      <AccentBar theme={theme} delay={14} />
      {body ? <SubText value={body} size={L.body * 0.75} theme={theme} delay={20} /> : null}
    </div>
  )
  const pic = image ? (
    <Picture src={image} radius={26} from={vertical ? 'bottom' : left ? 'left' : 'right'} style={vertical ? { height: '42%', flex: '0 0 auto' } : { flex: 1, minHeight: 0, alignSelf: 'stretch' }} />
  ) : null
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <div style={{ display: 'flex', flexDirection: vertical ? 'column' : left ? 'row' : 'row-reverse', gap: L.gap * 1.6, height: '100%', alignItems: 'stretch' }}>
        {pic}
        {copy}
      </div>
    </Frame>
  )
}

/** Dos a cuatro imágenes propias en cuadrícula, entrando una a una con un giro leve. */
export const GalleryScene: React.FC<ContentProps> = ({ scene, vertical, look }) => {
  const frame = useCurrentFrame()
  const theme = sceneTheme(look)
  const L = layoutFor(vertical).scene
  const images = list(scene.data?.images).slice(0, 4)
  const heading = text(scene.data?.heading, text(scene.data?.title))
  const tilt = [-2.2, 1.8, 1.4, -1.6]
  return (
    <Frame vertical={vertical} ink={look.surface.ink} font={displayFamily(look)}>
      <Label value={scene.label} theme={theme} vertical={vertical} />
      {heading ? <Words value={heading} size={L.title * 0.7} delay={2} /> : null}
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: images.length === 1 ? '1fr' : '1fr 1fr', gridAutoRows: '1fr', gap: L.gap * 0.8 }}>
        {images.map((src, i) => {
          const r = revealStyle(frame, { delay: 8 + i * 8, kind: 'bouncy', scale: 0.9, dy: 30 })
          return (
            <div key={i} style={{ ...r, transform: `${r.transform || ''} rotate(${tilt[i]}deg)`, minHeight: 0 }}>
              <Picture src={src} radius={20} delay={8 + i * 8} from="bottom" style={{ width: '100%', height: '100%' }} />
            </div>
          )
        })}
      </div>
    </Frame>
  )
}
