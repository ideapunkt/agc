import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo, interpolate } from 'remotion'
import type { ResolvedLook } from '../look'
import { cameraMove, cameraPose, EASE_SLOW, type CameraMove } from '../motion'
import type { SceneProps } from '../types'
import { mediaSrc } from '../util'
import { pickCutFrame } from '../cut'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

export const Footage: React.FC<{
  scene: SceneProps
  frame: number
  look: ResolvedLook
  index: number
  /** Frames de la escena que ya transcurrieron antes de montar esta capa (cola de transición). */
  frameOffset?: number
}> = ({ scene, frame: layerFrame, look, index, frameOffset = 0 }) => {
  const frame = layerFrame + frameOffset
  const cutAt = scene.videoSrcB ? pickCutFrame(scene.captions, scene.durationInFrames, scene.beatFrames) : scene.durationInFrames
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
        move={cameraMove(index, useB ? 1 : 0)}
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
        move={cameraMove(index)}
      />
    )
  }
  return <AbsoluteFill style={{ backgroundColor: '#161616' }} />
}

export const MotionFill: React.FC<{
  frame: number
  durationInFrames: number
  move: CameraMove
  kenBurns: 'off' | 'subtle' | 'medium'
  children: React.ReactNode
}> = ({ frame, durationInFrames, move, kenBurns, children }) => {
  const amount = kenBurns === 'medium' ? 0.1 : kenBurns === 'subtle' ? 0.05 : 0
  const p = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { ...CLAMP, easing: EASE_SLOW })
  const pose = amount === 0 ? { scale: 1, x: 0, y: 0 } : cameraPose(move, p, amount)

  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#0c0c0c' }}>
      <AbsoluteFill
        style={{
          transform: `scale(${pose.scale}) translate(${pose.x}%, ${pose.y}%)`,
          transformOrigin: `${move.originX}% ${move.originY}%`,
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
  move: CameraMove
}> = ({ src, frame, durationInFrames, move }) => {
  const p = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { ...CLAMP, easing: EASE_SLOW })
  // Las fotos arrancan ya ampliadas (1,04) y llegan más lejos que el video.
  const pose = cameraPose(move, p, 0.12, 1.04)

  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#0c0c0c' }}>
      <Img
        src={mediaSrc(src)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${pose.scale}) translate(${pose.x}%, ${pose.y}%)`,
          transformOrigin: `${move.originX}% ${move.originY}%`,
        }}
      />
    </AbsoluteFill>
  )
}
