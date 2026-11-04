import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo, useCurrentFrame, useVideoConfig } from 'remotion'
import { OverlayLayer } from '../layers/OverlayLayer'
import { resolveLook } from '../look'
import { EASE_OUT, setMotionPreset } from '../motion'
import type { OverlayVideoProps } from '../types'
import { mediaSrc } from '../util'
import { backgroundAt, normalizeSegments, rectAt } from './modes'

const BACKGROUNDS = {
  light: 'linear-gradient(180deg, #f6f3ec 0%, #e9e4d8 100%)',
  dark: 'linear-gradient(180deg, #16161a 0%, #08080a 100%)',
} as const

export const OverlayVideo: React.FC<OverlayVideoProps> = ({ orientation, videoSrc, imageSrc, overlays, segments, videoLook, durationInFrames }) => {
  const look = resolveLook(videoLook)
  setMotionPreset(look.motion)
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const vertical = orientation === 'vertical'
  const timeline = normalizeSegments(segments, durationInFrames)
  const rect = rectAt(timeline, frame, vertical, EASE_OUT)
  const full = rect.height >= 0.999
  const base = videoSrc ? (
    <OffthreadVideo src={mediaSrc(videoSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 30%' }} />
  ) : imageSrc ? (
    <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 30%' }} />
  ) : null
  return (
    <AbsoluteFill style={{ background: full ? '#0c0c0c' : BACKGROUNDS[backgroundAt(timeline, frame)] }}>
      {/* La ventana se anima entre modos; el video queda siempre montado para no cortar el audio. */}
      <div
        style={{
          position: 'absolute',
          left: rect.side * width,
          right: rect.side * width,
          top: rect.top * height,
          height: rect.height * height,
          overflow: 'hidden',
          borderRadius: `${rect.radius * width}px ${rect.radius * width}px 0 0`,
          opacity: rect.height < 0.01 ? 0 : 1,
        }}
      >
        {base}
      </div>
      <OverlayLayer overlays={overlays} vertical={vertical} look={look} />
    </AbsoluteFill>
  )
}
