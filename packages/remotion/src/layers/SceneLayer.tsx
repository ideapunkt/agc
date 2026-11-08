import React from 'react'
import { AbsoluteFill, Audio, interpolate, useCurrentFrame } from 'remotion'
import { layoutFor } from '../layout'
import { Grain, vignetteAmount } from './Grain'
import { lookOverMedia, type ResolvedLook } from '../look'
import { EASE_OUT, EASE_SLOW, revealStyle } from '../motion'
import { fontStack } from '../fonts'
import { enterStyle, isOverlapTransition, tailStyle, type LookTransition } from '../transitions'
import type { NewsVideoProps, SceneProps } from '../types'
import { mediaSrc } from '../util'
import { CaptionCueView } from './Captions'
import { Backdrop } from '../scenes/Backdrop'
import { BLEND_MODES } from '@agc/shared/client'
import { ContentScene, isContentScene } from '../scenes/ContentScenes'
import { Footage } from './Footage'
import { GradeLayer, ScrimLayer } from './Overlays'

export const SceneLayer: React.FC<{
  scene: SceneProps
  vertical: boolean
  index: number
  look: ResolvedLook
  fadeFrames: number
  showCaptions: boolean
  captionLook?: NewsVideoProps['captionLook']
  /** Frames de transición con los que esta escena entra sobre la anterior. */
  enterFrames?: number
  /** Si se define, la capa es la cola visual (sin audio ni textos) de una escena que ya terminó. */
  tailFrames?: number
  /** Transición de esta escena (entrada, o la de la escena que la cubre si es cola). Por defecto la del look. */
  transition?: LookTransition
}> = ({
  scene,
  vertical,
  index,
  look,
  fadeFrames,
  showCaptions,
  captionLook,
  enterFrames = 0,
  tailFrames,
  transition = look.transition,
}) => {
  const frame = useCurrentFrame()
  const duration = scene.durationInFrames
  const tail = tailFrames !== undefined
  const layout = layoutFor(vertical)
  const content = isContentScene(scene)
  const hasMedia = Boolean(scene.videoSrc || scene.imageSrc)
  // Mapa de zona en versión clara: subtítulos con tinta oscura para que se lean sobre el fondo crema.
  const lightMap = (scene.type === 'area_map' || scene.type === 'property_specs') && scene.data?.tone !== 'dark'
  const lightBackdrop = content && !hasMedia && look.surface.tone === 'light'
  // Gráfico sobre foto: siempre texto claro sobre velo oscuro, aunque el look sea claro.
  const photoGraphic = content && hasMedia
  const blendRaw = content && hasMedia ? scene.data?.blend : undefined
  const blend = typeof blendRaw === 'string' && (BLEND_MODES as readonly string[]).includes(blendRaw) ? blendRaw : undefined
  const graphicLook: typeof look = photoGraphic ? lookOverMedia(look) : look
  const active = tail ? undefined : scene.captions.find((c) => frame >= c.startFrame && frame < c.endFrame)
  const edge = transition === 'dip' ? Math.max(1, Math.round(fadeFrames * 0.7)) : fadeFrames
  const clampOpts = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
  let opacity = 1
  let motion: React.CSSProperties = {}
  if (tail) {
    const p = interpolate(frame, [0, tailFrames], [0, 1], { ...clampOpts, easing: EASE_OUT })
    motion = tailStyle(transition, p, vertical)
  } else if (isOverlapTransition(transition) && enterFrames > 0) {
    const p = interpolate(frame, [0, enterFrames], [0, 1], {
      ...clampOpts,
      easing: transition === 'dissolve' ? EASE_SLOW : EASE_OUT,
    })
    motion = enterStyle(transition, p, vertical)
  } else if (transition === 'dip' && edge > 0) {
    const fadeIn = interpolate(frame, [0, edge], [0, 1], clampOpts)
    const fadeOut = interpolate(frame, [duration - edge, duration], [1, 0], clampOpts)
    opacity = fadeIn * fadeOut
  } else if (transition === 'dissolve' && index === 0 && edge > 0) {
    opacity = interpolate(frame, [0, edge], [0, 1], clampOpts)
  }

  const sceneTitleMotion = revealStyle(frame, {
    delay: 6,
    kind: 'editorial',
    dy: 16,
    exit: [Math.max(24, duration - 18), duration - 6],
    exitDy: -8,
  })

  return (
    <AbsoluteFill style={{ opacity, ...motion }}>
      <AbsoluteFill
        style={{
          filter: `contrast(${look.grade.contrast}) saturate(${look.grade.saturate}) brightness(${look.grade.brightness})`,
        }}
      >
        {content && !hasMedia ? (
          <Backdrop look={look} />
        ) : blend ? (
          <>
            <Backdrop look={look} />
            <AbsoluteFill style={{ mixBlendMode: blend as React.CSSProperties['mixBlendMode'] }}>
              <Footage scene={scene} frame={frame} look={look} index={index} frameOffset={tail ? duration : 0} />
            </AbsoluteFill>
          </>
        ) : (
          <Footage scene={scene} frame={frame} look={look} index={index} frameOffset={tail ? duration : 0} />
        )}
      </AbsoluteFill>
      <GradeLayer look={look} />
      {lightBackdrop ? null : <ScrimLayer look={look} />}
      {look.vignette > 0 && !lightBackdrop ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at center, transparent ${Math.round((1 - look.vignette) * 55)}%, rgba(0,0,0,${vignetteAmount(look.vignette, frame, look.vignettePulse).toFixed(3)}) 100%)`,
          }}
        />
      ) : null}
      {look.grain && look.grain > 0 ? <Grain amount={look.grain} /> : null}
      {look.letterbox ? (
        <>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: layout.letterbox.barHeight,
              background: '#050505',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: layout.letterbox.barHeight,
              background: '#050505',
            }}
          />
        </>
      ) : null}
      {photoGraphic && scene.type === 'property_specs' ? (
        <AbsoluteFill
          style={{
            background:
              scene.data?.tone === 'dark'
                ? 'linear-gradient(180deg, rgba(6,6,8,0.62) 0%, rgba(6,6,8,0.08) 34%, rgba(6,6,8,0.12) 52%, rgba(6,6,8,0.78) 100%)'
                : 'linear-gradient(180deg, rgba(243,240,234,0.88) 0%, rgba(243,240,234,0.15) 32%, rgba(243,240,234,0.1) 52%, rgba(243,240,234,0.9) 100%)',
          }}
        />
      ) : photoGraphic ? (
        <AbsoluteFill
          style={{
            background:
              ['list', 'compare', 'chart', 'timeline', 'progress', 'highlight', 'badge'].includes(scene.type ?? '')
                ? 'linear-gradient(180deg, rgba(6,6,8,0.7) 0%, rgba(6,6,8,0.8) 55%, rgba(6,6,8,0.88) 100%)'
                : 'linear-gradient(180deg, rgba(6,6,8,0.5) 0%, rgba(6,6,8,0.62) 55%, rgba(6,6,8,0.74) 100%)',
          }}
        />
      ) : null}
      {content ? <ContentScene scene={scene} vertical={vertical} look={graphicLook} /> : null}
      {scene.audioSrc && !tail ? <Audio src={mediaSrc(scene.audioSrc)} /> : null}
      {look.sceneTitles && scene.onScreenTitle && !tail && !content ? (
        <div
          style={{
            position: 'absolute',
            top: look.letterbox ? layout.sceneTitle.topLetterbox : layout.sceneTitle.top,
            left: layout.sceneTitle.side,
            right: layout.sceneTitle.side,
            ...sceneTitleMotion,
            fontFamily:
              look.surface.display && look.surface.display !== 'sans'
                ? fontStack(look.surface.display)
                : look.titleStyle === 'headline'
                  ? 'ui-sans-serif, system-ui, sans-serif'
                  : 'system-ui, sans-serif',
            fontSize: look.titleStyle === 'headline' ? layout.sceneTitle.fontSizeHeadline : layout.sceneTitle.fontSize,
            letterSpacing: look.titleStyle === 'whisper' ? '0.28em' : '0.16em',
            textTransform: 'uppercase',
            fontWeight: look.titleStyle === 'headline' ? 700 : 550,
            color: look.titleStyle === 'headline' ? look.accent : 'rgba(255,255,255,0.78)',
          }}
        >
          {scene.onScreenTitle}
        </div>
      ) : null}
      {showCaptions && active ? (
        <CaptionCueView
          text={active.text}
          words={active.words}
          sceneFrame={frame}
          accent={look.accent}
          lookDisplay={look.surface.display}
          localFrame={frame - active.startFrame}
          vertical={vertical}
          look={captionLook}
          liftForContact={look.contactStrip}
          letterbox={look.letterbox}
          ink={lightBackdrop ? look.surface.ink : lightMap ? '#1b1d21' : undefined}
        />
      ) : null}
    </AbsoluteFill>
  )
}
