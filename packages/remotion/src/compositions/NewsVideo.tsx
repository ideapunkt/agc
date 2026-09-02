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
const INTRO_FRAMES = 48
const OUTRO_FRAMES = 96

function bumperExtra(mode?: string) {
  if (mode === 'in_out') return INTRO_FRAMES + OUTRO_FRAMES
  if (mode === 'out') return OUTRO_FRAMES
  return 0
}

function displayUrl(url?: string) {
  return (url || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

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
  contactUrl?: string
  contactPhone?: string
  bumper?: 'none' | 'in_out' | 'out' | string
  bumperLook?: { bgColor?: string; logoSizePct?: number }
  musicSrc?: string
  musicVolume?: number
  musicCredit?: string
  musicLicense?: string
  scenes: SceneProps[]
}

export function videoDurationFrames(props: Pick<NewsVideoProps, 'scenes' | 'bumper'>) {
  const scenes = props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)
  return Math.max(1, scenes + bumperExtra(props.bumper))
}

export const NewsVideo: React.FC<NewsVideoProps> = ({
  title,
  sourceDomain,
  orientation,
  brandName,
  logoSrc,
  contactUrl,
  contactPhone,
  bumper: bumperRaw,
  bumperLook,
  musicSrc,
  musicVolume,
  musicCredit,
  musicLicense,
  scenes,
}) => {
  const vertical = orientation === 'vertical'
  const bumper = bumperRaw === 'in_out' || bumperRaw === 'out' ? bumperRaw : 'none'
  const hasIntro = bumper === 'in_out'
  const hasOutro = bumper === 'in_out' || bumper === 'out'
  let cursor = hasIntro ? INTRO_FRAMES : 0
  const contentStart = cursor
  const contentFrames = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)

  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0c0c' }}>
      {hasIntro ? (
        <Sequence from={0} durationInFrames={INTRO_FRAMES}>
          <BumperCard
            kind="in"
            vertical={vertical}
            brandName={brandName || 'agc'}
            logoSrc={logoSrc}
            contactUrl={contactUrl}
            contactPhone={contactPhone}
            bumperLook={bumperLook}
          />
        </Sequence>
      ) : null}
      {scenes.map((scene, index) => {
        const from = cursor
        cursor += scene.durationInFrames
        return (
          <Sequence key={index} from={from} durationInFrames={scene.durationInFrames}>
            <SceneLayer scene={scene} vertical={vertical} index={index} />
          </Sequence>
        )
      })}
      {hasOutro ? (
        <Sequence from={cursor} durationInFrames={OUTRO_FRAMES}>
          <BumperCard
            kind="out"
            vertical={vertical}
            brandName={brandName || 'agc'}
            logoSrc={logoSrc}
            contactUrl={contactUrl}
            contactPhone={contactPhone}
            musicCredit={musicCredit}
            musicLicense={musicLicense}
            bumperLook={bumperLook}
          />
        </Sequence>
      ) : null}
      {musicSrc ? (
        <Audio
          src={mediaSrc(musicSrc)}
          loop
          volume={(frame) => {
            const base = musicVolume ?? 0.16
            const outroFrom = contentStart + contentFrames
            if (!hasOutro || frame < outroFrom) return base
            const lift = interpolate(frame, [outroFrom, outroFrom + 10], [base, Math.min(0.28, base * 1.4)], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
            const fade = interpolate(
              frame,
              [outroFrom + OUTRO_FRAMES - 18, outroFrom + OUTRO_FRAMES],
              [1, 0],
              { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
            )
            return lift * fade
          }}
        />
      ) : null}
      <Sequence from={contentStart} durationInFrames={Math.max(1, contentFrames)}>
        <LowerThird
          title={title}
          sourceDomain={sourceDomain}
          vertical={vertical}
          brandName={brandName || 'agc'}
        />
        {logoSrc ? <CornerLogo logoSrc={logoSrc} vertical={vertical} /> : null}
        {contactUrl || contactPhone ? (
          <ContactStrip url={contactUrl} phone={contactPhone} vertical={vertical} />
        ) : null}
      </Sequence>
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
          acceptableTimeShiftInSeconds={1.2}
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

const ContactStrip: React.FC<{ url?: string; phone?: string; vertical: boolean }> = ({
  url,
  phone,
  vertical,
}) => {
  const line = [displayUrl(url), phone].filter(Boolean).join('  ·  ')
  if (!line) return null
  return (
    <div
      style={{
        position: 'absolute',
        left: vertical ? 28 : 48,
        right: vertical ? 28 : 48,
        bottom: vertical ? 36 : 28,
        textAlign: 'center',
        color: 'rgba(255,255,255,0.78)',
        fontFamily: 'system-ui, sans-serif',
        fontSize: vertical ? 16 : 15,
        letterSpacing: '0.04em',
      }}
    >
      {line}
    </div>
  )
}

function bumperCardLook(
  vertical: boolean,
  look?: { bgColor?: string; logoSizePct?: number },
) {
  const bg = /^#[0-9A-Fa-f]{6}$/.test(look?.bgColor || '') ? look!.bgColor!.toLowerCase() : '#0c0c0c'
  const pct = Math.min(80, Math.max(12, Number(look?.logoSizePct) || 32))
  const short = vertical ? 720 : 720
  const n = Number.parseInt(bg.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return {
    bg,
    logoPx: Math.max(48, Math.round(short * (pct / 100))),
    ink: luminance > 0.58 ? '#1a1814' : '#f4f0e8',
  }
}

const BumperCard: React.FC<{
  kind: 'in' | 'out'
  vertical: boolean
  brandName: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  musicCredit?: string
  musicLicense?: string
  bumperLook?: { bgColor?: string; logoSizePct?: number }
}> = ({
  kind,
  vertical,
  brandName,
  logoSrc,
  contactUrl,
  contactPhone,
  musicCredit,
  musicLicense,
  bumperLook,
}) => {
  const frame = useCurrentFrame()
  const span = kind === 'in' ? INTRO_FRAMES : OUTRO_FRAMES
  const opacity = interpolate(frame, [0, 10, span - 10, span], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const contact = [displayUrl(contactUrl), contactPhone].filter(Boolean).join('  ·  ')
  const look = bumperCardLook(vertical, bumperLook)

  return (
    <AbsoluteFill
      style={{
        background: look.bg,
        opacity,
        color: look.ink,
        fontFamily: 'system-ui, sans-serif',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: vertical ? 22 : 18,
          padding: vertical ? 48 : 40,
          textAlign: 'center',
        }}
      >
        {logoSrc ? (
          <Img
            src={mediaSrc(logoSrc)}
            style={{
              width: look.logoPx,
              maxHeight: look.logoPx,
              objectFit: 'contain',
            }}
          />
        ) : (
          <div
            style={{
              background: 'oklch(0.59 0.188 35.8)',
              color: '#fff',
              fontSize: 12,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              padding: '6px 10px',
              fontWeight: 700,
            }}
          >
            {brandName}
          </div>
        )}
        {kind === 'out' && contact ? (
          <div
            style={{
              fontSize: vertical ? 22 : 20,
              opacity: 0.88,
              letterSpacing: '0.02em',
            }}
          >
            {contact}
          </div>
        ) : null}
        {kind === 'out' && musicCredit ? (
          <div
            style={{
              marginTop: vertical ? 8 : 6,
              maxWidth: vertical ? '22ch' : '36ch',
              fontSize: vertical ? 15 : 14,
              lineHeight: 1.35,
              opacity: 0.72,
              letterSpacing: '0.02em',
            }}
          >
            <div>Música: {musicCredit}</div>
            {musicLicense ? <div style={{ marginTop: 4, fontSize: vertical ? 13 : 12 }}>{musicLicense}</div> : null}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  )
}
