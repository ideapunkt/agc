import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo, interpolate } from 'remotion'
import type { ResolvedLook } from '../look'
import { cameraMove, cameraPose, EASE_SLOW, type CameraMove } from '../motion'
import type { SceneProps } from '../types'
import { mediaSrc } from '../util'
import { pickCutFrames } from '../cut'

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
  const clips = [scene.videoSrc, scene.videoSrcB, ...(scene.videoSrcExtra || [])].filter((c): c is string => Boolean(c))
  const cuts = clips.length > 1 ? pickCutFrames(scene.captions, scene.durationInFrames, clips.length, scene.beatFrames) : []
  const segment = cuts.filter((cut) => frame >= cut).length
  const segStart = segment === 0 ? 0 : cuts[segment - 1]!
  const segEnd = cuts[segment] ?? scene.durationInFrames
  const src = clips.length > 1 ? clips[Math.min(segment, clips.length - 1)] : scene.videoSrc
  const span = segEnd - segStart
  const local = frame - segStart
  const trimBefore = frameOffset > 0 ? Math.max(0, frameOffset - segStart) : undefined

  if (src) {
    return (
      <MotionFill
        frame={local}
        durationInFrames={span}
        move={cameraMove(index, segment)}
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
