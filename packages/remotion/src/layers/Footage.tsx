import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo, interpolate } from 'remotion'
import type { ResolvedLook } from '../look'
import { EASE_SLOW } from '../motion'
import type { SceneProps } from '../types'
import { mediaSrc } from '../util'

export const Footage: React.FC<{
  scene: SceneProps
  frame: number
  look: ResolvedLook
  index: number
  /** Frames de la escena que ya transcurrieron antes de montar esta capa (cola de transición). */
  frameOffset?: number
}> = ({ scene, frame: layerFrame, look, index, frameOffset = 0 }) => {
  const frame = layerFrame + frameOffset
  const cutAt = scene.videoSrcB
    ? Math.max(12, Math.round(scene.durationInFrames * 0.46))
    : scene.durationInFrames
  const useB = Boolean(scene.videoSrcB) && frame >= cutAt
  const src = useB ? scene.videoSrcB : scene.videoSrc
  const span = useB ? scene.durationInFrames - cutAt : cutAt
  const local = useB ? frame - cutAt : frame
  const trimBefore = frameOffset > 0 ? Math.max(0, frameOffset - (useB ? cutAt : 0)) : undefined

  if (src) {
    return (
      <MotionFill
        frame={local}
        durationInFrames={span}
        zoomIn={(index + (useB ? 1 : 0)) % 2 === 0}
        kenBurns={look.kenBurns}
      >
        <OffthreadVideo
          key={src}
          src={mediaSrc(src)}
          trimBefore={trimBefore}
          muted
          acceptableTimeShiftInSeconds={1.2}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </MotionFill>
    )
  }
  if (scene.imageSrc) {
    return (
      <KenBurns
        src={scene.imageSrc}
        frame={frame}
        durationInFrames={scene.durationInFrames}
        zoomIn={index % 2 === 0}
      />
    )
  }
  return <AbsoluteFill style={{ backgroundColor: '#161616' }} />
}

export const MotionFill: React.FC<{
  frame: number
  durationInFrames: number
  zoomIn: boolean
  kenBurns: 'off' | 'subtle' | 'medium'
  children: React.ReactNode
}> = ({ frame, durationInFrames, zoomIn, kenBurns, children }) => {
  const amount = kenBurns === 'medium' ? 0.1 : kenBurns === 'subtle' ? 0.05 : 0
  const span = Math.max(1, durationInFrames)
  const scale =
    amount === 0
      ? 1
      : interpolate(frame, [0, span], zoomIn ? [1, 1 + amount] : [1 + amount, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: EASE_SLOW,
        })
  const shift =
    amount === 0
      ? 0
      : interpolate(frame, [0, span], zoomIn ? [-0.8, 0.8] : [0.8, -0.8], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: EASE_SLOW,
        })

  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#0c0c0c' }}>
      <AbsoluteFill
        style={{
          transform: `scale(${scale}) translate(${shift}%, ${shift * 0.35}%)`,
          transformOrigin: 'center center',
        }}
      >
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

export const KenBurns: React.FC<{
  src: string
  frame: number
  durationInFrames: number
  zoomIn: boolean
}> = ({ src, frame, durationInFrames, zoomIn }) => {
  const span = Math.max(1, durationInFrames)
  const scale = interpolate(frame, [0, span], zoomIn ? [1.04, 1.16] : [1.16, 1.04], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SLOW,
  })
  const shift = interpolate(frame, [0, span], zoomIn ? [-1.2, 1.2] : [1.2, -1.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SLOW,
  })

  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#0c0c0c' }}>
      <Img
        src={mediaSrc(src)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${scale}) translate(${shift}%, ${shift * 0.4}%)`,
          transformOrigin: 'center center',
        }}
      />
    </AbsoluteFill>
  )
}
