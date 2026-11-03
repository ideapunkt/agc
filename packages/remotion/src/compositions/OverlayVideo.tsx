import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo } from 'remotion'
import { OverlayLayer } from '../layers/OverlayLayer'
import { resolveLook } from '../look'
import { setMotionPreset } from '../motion'
import type { OverlayVideoProps } from '../types'
import { mediaSrc } from '../util'

export const OverlayVideo: React.FC<OverlayVideoProps> = ({ orientation, videoSrc, imageSrc, overlays, videoLook }) => {
  const look = resolveLook(videoLook)
  setMotionPreset(look.motion)
  const vertical = orientation === 'vertical'
  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0c0c' }}>
      {videoSrc ? (
        <OffthreadVideo src={mediaSrc(videoSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : imageSrc ? (
        <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
      <OverlayLayer overlays={overlays} vertical={vertical} look={look} />
    </AbsoluteFill>
  )
}
