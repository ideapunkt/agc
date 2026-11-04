import React from 'react'
import { AbsoluteFill, Img, OffthreadVideo, useCurrentFrame, useVideoConfig } from 'remotion'
import { OverlayLayer } from '../layers/OverlayLayer'
import { resolveLook } from '../look'
import { EASE_OUT, setMotionPreset } from '../motion'
import type { OverlayVideoProps } from '../types'
import { mediaSrc } from '../util'
import { CaptionCueView } from '../layers/Captions'
import { backgroundAt, captionStyleFor, modeAt, normalizeSegments, rectAt } from './modes'

const BACKGROUNDS = {
  light: 'linear-gradient(180deg, #f6f3ec 0%, #e9e4d8 100%)',
  dark: 'linear-gradient(180deg, #16161a 0%, #08080a 100%)',
} as const

export const OverlayVideo: React.FC<OverlayVideoProps> = ({ orientation, videoSrc, imageSrc, overlays, segments, videoLook, durationInFrames, captions, captionLook }) => {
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
  const cue = (captions || []).find((c) => frame >= c.startFrame && frame < c.endFrame)
  const style = captionStyleFor(modeAt(timeline, frame).current.mode, backgroundAt(timeline, frame))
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
      {cue ? (
        <CaptionCueView
          text={cue.text}
          localFrame={frame - cue.startFrame}
          vertical={vertical}
          look={{ ...captionLook, placement: style.placement, sizePct: (Number(captionLook?.sizePct) || 4) * style.sizeScale }}
          liftForContact={false}
          letterbox={false}
          ink={style.ink}
          sceneFrame={frame}
          words={cue.words}
          accent={look.accent}
          lookDisplay={look.surface.display}
        />
      ) : null}
    </AbsoluteFill>
  )
}
