import React from 'react'
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion'

function mediaSrc(src: string) {
  if (!src) return src
  if (/^https?:\/\//.test(src) || src.startsWith('/')) return src
  return staticFile(src)
}

export type CaptionCue = { text: string; startFrame: number; endFrame: number }

export type SceneProps = {
  /** Clip de stock o clip IA. Si falta, se usa imageSrc con Ken Burns. */
  videoSrc?: string
  /** Foto o imagen generada. Se anima con Ken Burns. */
  imageSrc?: string
  audioSrc: string
  durationInFrames: number
  onScreenTitle?: string
  captions: CaptionCue[]
}

export type NewsVideoProps = {
  title: string
  sourceDomain: string
  orientation: 'horizontal' | 'vertical'
  brandName?: string
  logoSrc?: string
  musicSrc?: string
  musicVolume?: number
  scenes: SceneProps[]
}

export const NewsVideo: React.FC<NewsVideoProps> = ({
  title,
  sourceDomain,
  orientation,
  brandName,
  logoSrc,
  musicSrc,
  musicVolume,
  scenes,
}) => {
  const vertical = orientation === 'vertical'
  let cursor = 0

  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0c0c' }}>
      {scenes.map((scene, index) => {
        const from = cursor
        cursor += scene.durationInFrames
        return (
          <Sequence key={index} from={from} durationInFrames={scene.durationInFrames}>
            <SceneLayer scene={scene} vertical={vertical} index={index} />
          </Sequence>
        )
      })}
      {musicSrc ? (
        <Audio src={mediaSrc(musicSrc)} volume={musicVolume ?? 0.1} loop />
      ) : null}
      <LowerThird
        title={title}
        sourceDomain={sourceDomain}
        vertical={vertical}
        brandName={brandName || 'agc'}
      />
      {logoSrc ? <CornerLogo logoSrc={logoSrc} vertical={vertical} /> : null}
    </AbsoluteFill>
  )
}

const SceneLayer: React.FC<{ scene: SceneProps; vertical: boolean; index: number }> = ({
  scene,
  vertical,
  index,
}) => {
  const frame = useCurrentFrame()
  const active = scene.captions.find((c) => frame >= c.startFrame && frame < c.endFrame)

  return (
    <AbsoluteFill>
      {scene.videoSrc ? (
        <OffthreadVideo
          src={mediaSrc(scene.videoSrc)}
          muted
          acceptableTimeShiftInSeconds={0.8}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      ) : scene.imageSrc ? (
        <KenBurns
          src={scene.imageSrc}
          frame={frame}
          durationInFrames={scene.durationInFrames}
          zoomIn={index % 2 === 0}
        />
      ) : (
        <AbsoluteFill style={{ backgroundColor: '#161616' }} />
      )}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.12) 42%, rgba(0,0,0,0.35) 100%)',
        }}
      />
      {scene.audioSrc ? <Audio src={mediaSrc(scene.audioSrc)} /> : null}
      {scene.onScreenTitle ? (
        <div
          style={{
            position: 'absolute',
            top: vertical ? 56 : 48,
            left: vertical ? 32 : 48,
            right: vertical ? 32 : 48,
            fontFamily: 'system-ui, sans-serif',
            fontSize: 20,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.72)',
          }}
        >
          {scene.onScreenTitle}
        </div>
      ) : null}
      {active ? (
        <div
          style={{
            position: 'absolute',
            left: vertical ? 32 : 56,
            right: vertical ? 32 : 56,
            bottom: vertical ? 280 : 160,
            textAlign: 'center',
            fontFamily: 'system-ui, sans-serif',
            fontSize: vertical ? 28 : 30,
            lineHeight: 1.25,
            fontWeight: 650,
            color: '#fff',
            textShadow: '0 2px 12px rgba(0,0,0,0.85)',
          }}
        >
          {active.text}
        </div>
      ) : null}
    </AbsoluteFill>
  )
}

/** Zoom + paneo lento sobre una imagen fija. */
const KenBurns: React.FC<{
  src: string
  frame: number
  durationInFrames: number
  zoomIn: boolean
}> = ({ src, frame, durationInFrames, zoomIn }) => {
  const span = Math.max(1, durationInFrames)
  const scale = interpolate(frame, [0, span], zoomIn ? [1.04, 1.16] : [1.16, 1.04], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const shift = interpolate(frame, [0, span], zoomIn ? [-1.2, 1.2] : [1.2, -1.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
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

const CornerLogo: React.FC<{ logoSrc: string; vertical: boolean }> = ({ logoSrc, vertical }) => {
  return (
    <div
      style={{
        position: 'absolute',
        right: vertical ? 28 : 40,
        top: vertical ? 32 : 28,
      }}
    >
      <Img
        src={mediaSrc(logoSrc)}
        style={{
          display: 'block',
          background: 'none',
          width: vertical ? 200 : 240,
          height: 'auto',
          maxHeight: vertical ? 140 : 160,
          objectFit: 'contain',
        }}
      />
    </div>
  )
}

const LowerThird: React.FC<{
  title: string
  sourceDomain: string
  vertical: boolean
  brandName: string
}> = ({ title, sourceDomain, vertical, brandName }) => {
  const frame = useCurrentFrame()
  const opacity = interpolate(frame, [0, 12, 72, 88], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <div
      style={{
        position: 'absolute',
        left: vertical ? 28 : 48,
        right: vertical ? 220 : 300,
        top: vertical ? 64 : 48,
        opacity,
        color: '#fff',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <div
          style={{
            display: 'inline-block',
            background: 'oklch(0.59 0.188 35.8)',
            color: '#fff',
            fontSize: 12,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            padding: '5px 8px',
            fontWeight: 700,
          }}
        >
          {brandName}
        </div>
      </div>
      <div style={{ fontSize: vertical ? 30 : 36, fontWeight: 700, lineHeight: 1.1, maxWidth: '18ch' }}>
        {title}
      </div>
      {sourceDomain ? (
        <div style={{ marginTop: 8, fontSize: 13, opacity: 0.75 }}>Fuente: {sourceDomain}</div>
      ) : null}
    </div>
  )
}
