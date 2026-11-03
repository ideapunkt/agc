import React from 'react'
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { lookOverMedia, type ResolvedLook } from '../look'
import { ContentScene } from '../scenes/ContentScenes'
import type { OverlayProps } from '../types'

/** Centro vertical de cada zona fija, en fracción de la altura; el resto de zonas de la plataforma queda libre. */
const ANCHOR_CENTER = { top: 0.24, middle: 0.46, bottom: 0.62 } as const
/** Las escenas gráficas centran su contenido hacia el 43 % de la altura. */
const SCENE_CENTER = 0.43
const FADE = 6

/** Escala y desplazamiento (px) con los que el contenido de una escena cabe en la zona `anchor`. */
export function overlayPlacement(anchor: OverlayProps['anchor'], height: number, vertical: boolean) {
  const scale = vertical ? 0.62 : 0.7
  return { scale, dy: Math.round((ANCHOR_CENTER[anchor || 'middle'] - SCENE_CENTER) * height) }
}

const OverlayItem: React.FC<{ overlay: OverlayProps; vertical: boolean; look: ResolvedLook }> = ({ overlay, vertical, look }) => {
  const { height } = useVideoConfig()
  const span = overlay.endFrame - overlay.startFrame
  const frame = useCurrentFrame()
  const { scale, dy } = overlayPlacement(overlay.anchor, height, vertical)
  const opacity = interpolate(frame, [0, FADE, span - FADE, span], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  return (
    <AbsoluteFill style={{ opacity, transform: `translateY(${dy}px) scale(${scale})`, transformOrigin: '50% 43%' }}>
      {/* Velo suave tras el gráfico: la tinta clara se lee también sobre planos claros. */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 78% 36% at 50% 43%, rgba(6,6,8,0.62), rgba(6,6,8,0) 72%)' }} />
      <ContentScene
        scene={{
          type: overlay.type,
          label: overlay.label,
          data: overlay.data,
          audioSrc: '',
          durationInFrames: span,
          captions: [],
        }}
        vertical={vertical}
        look={look}
      />
    </AbsoluteFill>
  )
}

/** Dibuja los overlays gráficos sobre lo que haya debajo; cada uno es una `Sequence` en su zona. */
export const OverlayLayer: React.FC<{ overlays: OverlayProps[]; vertical: boolean; look: ResolvedLook }> = ({
  overlays,
  vertical,
  look,
}) => {
  const over = lookOverMedia(look)
  return (
    <>
      {overlays.map((overlay, i) => (
        <Sequence key={i} from={overlay.startFrame} durationInFrames={Math.max(1, overlay.endFrame - overlay.startFrame)}>
          <OverlayItem overlay={overlay} vertical={vertical} look={over} />
        </Sequence>
      ))}
    </>
  )
}
