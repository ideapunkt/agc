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
const VIDEO_FPS = 24

export type CaptionCue = { text: string; startFrame: number; endFrame: number }

export type VideoLookProps = {
  key?: string
  transition?: 'cut' | 'dissolve' | 'dip'
  transitionSec?: number
  kenBurns?: 'off' | 'subtle' | 'medium'
  ducking?: number
  letterbox?: boolean
  vignette?: number
  scrim?: 'none' | 'soft' | 'heavy'
  grade?: { contrast?: number; saturate?: number; brightness?: number; temperature?: number }
  titleStyle?: 'lower-third' | 'headline' | 'whisper' | 'none'
  sceneTitles?: boolean
  contactStrip?: boolean
  musicCredit?: boolean
  logoOpacity?: number
  accent?: string
}

export type SceneProps = {
  videoSrc?: string
  videoSrcB?: string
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
  bumperLook?: { bgColor?: string; logoSizePct?: number; contactSizePct?: number }
  videoLook?: VideoLookProps
  showCaptions?: boolean
  captionLook?: { font?: 'sans' | 'serif' | 'mono'; sizePct?: number; placement?: 'bottom' | 'center' | 'top' }
  musicSrc?: string
  musicVolume?: number
  musicCredit?: string
  musicLicense?: string
  scenes: SceneProps[]
}

const DEFAULT_LOOK: Required<
  Pick<
    VideoLookProps,
    | 'transition'
    | 'transitionSec'
    | 'kenBurns'
    | 'ducking'
    | 'letterbox'
    | 'vignette'
    | 'scrim'
    | 'titleStyle'
    | 'sceneTitles'
    | 'contactStrip'
    | 'musicCredit'
    | 'logoOpacity'
    | 'accent'
  >
> & { grade: { contrast: number; saturate: number; brightness: number; temperature: number } } = {
  transition: 'cut',
  transitionSec: 0,
  kenBurns: 'subtle',
  ducking: 0.4,
  letterbox: false,
  vignette: 0.28,
  scrim: 'soft',
  grade: { contrast: 1.06, saturate: 0.94, brightness: 0.98, temperature: 0 },
  titleStyle: 'lower-third',
  sceneTitles: true,
  contactStrip: false,
  musicCredit: true,
  logoOpacity: 0.9,
  accent: '#c45c26',
}

function resolveLook(raw?: VideoLookProps) {
  return {
    ...DEFAULT_LOOK,
    ...raw,
    grade: { ...DEFAULT_LOOK.grade, ...raw?.grade },
  }
}

function bumperExtra(mode?: string) {
  if (mode === 'in_out') return INTRO_FRAMES + OUTRO_FRAMES
  if (mode === 'out') return OUTRO_FRAMES
  return 0
}

export function transitionOverlapFrames(look?: VideoLookProps) {
  const resolved = resolveLook(look)
  if (resolved.transition === 'cut') return 0
  return Math.max(0, Math.round((resolved.transitionSec || 0) * VIDEO_FPS))
}

export function videoDurationFrames(props: Pick<NewsVideoProps, 'scenes' | 'bumper' | 'videoLook'>) {
  const scenes = props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)
  return Math.max(1, scenes + bumperExtra(props.bumper))
}

function displayUrl(url?: string) {
  return (url || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

function mediaSrc(src: string) {
  if (!src) return src
  if (/^https?:\/\//.test(src) || src.startsWith('/')) return src
  return staticFile(src)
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
  videoLook,
  showCaptions = true,
  captionLook,
  musicSrc,
  musicVolume,
  musicCredit,
  musicLicense,
  scenes,
}) => {
  const look = resolveLook(videoLook)
  const vertical = orientation === 'vertical'
  const bumper = bumperRaw === 'in_out' || bumperRaw === 'out' ? bumperRaw : 'none'
  const hasIntro = bumper === 'in_out'
  const hasOutro = bumper === 'in_out' || bumper === 'out'
  const fadeFrames = transitionOverlapFrames(look)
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
            accent={look.accent}
          />
        </Sequence>
      ) : null}
      {scenes.map((scene, index) => {
        const from = cursor
        cursor += scene.durationInFrames
        return (
          <Sequence key={index} from={from} durationInFrames={scene.durationInFrames}>
            <SceneLayer
              scene={scene}
              vertical={vertical}
              index={index}
              look={look}
              fadeFrames={fadeFrames}
              showCaptions={showCaptions}
              captionLook={captionLook}
            />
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
            musicCredit={look.musicCredit ? musicCredit : undefined}
            musicLicense={look.musicCredit ? musicLicense : undefined}
            bumperLook={bumperLook}
            accent={look.accent}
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
            const ducked = frame >= contentStart && frame < outroFrom ? base * look.ducking : base
            if (!hasOutro || frame < outroFrom) return ducked
            const lift = interpolate(frame, [outroFrom, outroFrom + 10], [ducked, Math.min(0.28, base * 1.4)], {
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
        <TitleCard
          title={title}
          sourceDomain={sourceDomain}
          vertical={vertical}
          brandName={brandName || 'agc'}
          accent={look.accent}
          style={look.titleStyle}
        />
        {logoSrc ? <CornerLogo logoSrc={logoSrc} vertical={vertical} opacity={look.logoOpacity} /> : null}
        {look.contactStrip && (contactUrl || contactPhone) ? (
          <ContactStrip url={contactUrl} phone={contactPhone} vertical={vertical} />
        ) : null}
      </Sequence>
    </AbsoluteFill>
  )
}

const SceneLayer: React.FC<{
  scene: SceneProps
  vertical: boolean
  index: number
  look: ReturnType<typeof resolveLook>
  fadeFrames: number
  showCaptions: boolean
  captionLook?: NewsVideoProps['captionLook']
}> = ({ scene, vertical, index, look, fadeFrames, showCaptions, captionLook }) => {
  const frame = useCurrentFrame()
  const duration = scene.durationInFrames
  const active = scene.captions.find((c) => frame >= c.startFrame && frame < c.endFrame)
  const edge = look.transition === 'dip' ? Math.max(1, Math.round(fadeFrames * 0.7)) : fadeFrames
  let opacity = 1
  if (look.transition !== 'cut' && edge > 0) {
    const fadeIn = interpolate(frame, [0, edge], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    const fadeOut = interpolate(frame, [duration - edge, duration], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
    opacity = fadeIn * fadeOut
  }

  const titleIn = interpolate(frame, [6, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const titleOut = interpolate(frame, [Math.max(24, duration - 18), duration - 6], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill style={{ opacity }}>
      <AbsoluteFill
        style={{
          filter: `contrast(${look.grade.contrast}) saturate(${look.grade.saturate}) brightness(${look.grade.brightness})`,
        }}
      >
        <Footage scene={scene} frame={frame} look={look} index={index} />
      </AbsoluteFill>
      <GradeLayer look={look} />
      <ScrimLayer look={look} />
      {look.vignette > 0 ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at center, transparent ${Math.round((1 - look.vignette) * 55)}%, rgba(0,0,0,${look.vignette}) 100%)`,
          }}
        />
      ) : null}
      {look.letterbox ? (
        <>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: vertical ? '7%' : '10%',
              background: '#050505',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: vertical ? '7%' : '10%',
              background: '#050505',
            }}
          />
        </>
      ) : null}
      {scene.audioSrc ? <Audio src={mediaSrc(scene.audioSrc)} /> : null}
      {look.sceneTitles && scene.onScreenTitle ? (
        <div
          style={{
            position: 'absolute',
            top: vertical ? (look.letterbox ? 88 : 56) : look.letterbox ? 72 : 48,
            left: vertical ? 32 : 48,
            right: vertical ? 32 : 48,
            opacity: titleIn * titleOut,
            fontFamily: look.titleStyle === 'headline' ? 'ui-sans-serif, system-ui, sans-serif' : 'system-ui, sans-serif',
            fontSize: look.titleStyle === 'headline' ? (vertical ? 22 : 20) : 18,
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
          vertical={vertical}
          look={captionLook}
          liftForContact={look.contactStrip}
          letterbox={look.letterbox}
        />
      ) : null}
    </AbsoluteFill>
  )
}

const CAPTION_FONTS: Record<string, string> = {
  sans: 'ui-sans-serif, system-ui, sans-serif',
  serif: 'ui-serif, Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "Liberation Mono", monospace',
}

const CaptionCueView: React.FC<{
  text: string
  vertical: boolean
  look?: NewsVideoProps['captionLook']
  liftForContact: boolean
  letterbox: boolean
}> = ({ text, vertical, look, liftForContact, letterbox }) => {
  const short = 720
  const sizePct = Math.min(10, Math.max(2, Number(look?.sizePct) || 4))
  const fontSize = Math.max(16, Math.round(short * (sizePct / 100)))
  const placement = look?.placement === 'top' || look?.placement === 'center' ? look.placement : 'bottom'
  const side = vertical ? 32 : 56
  const edge = letterbox ? (vertical ? 110 : 96) : vertical ? 72 : 56
  const bottom = edge + (liftForContact ? 36 : 0)
  const box: React.CSSProperties =
    placement === 'top'
      ? { top: edge, bottom: 'auto' }
      : placement === 'center'
        ? { top: '50%', transform: 'translateY(-50%)' }
        : { bottom }

  return (
    <div
      style={{
        position: 'absolute',
        left: side,
        right: side,
        textAlign: 'center',
        fontFamily: CAPTION_FONTS[look?.font || 'sans'] || CAPTION_FONTS.sans,
        fontSize,
        lineHeight: 1.25,
        fontWeight: 650,
        color: '#fff',
        textShadow: '0 2px 14px rgba(0,0,0,0.88)',
        ...box,
      }}
    >
      {text}
    </div>
  )
}

const Footage: React.FC<{
  scene: SceneProps
  frame: number
  look: ReturnType<typeof resolveLook>
  index: number
}> = ({ scene, frame, look, index }) => {
  const cutAt = scene.videoSrcB
    ? Math.max(12, Math.round(scene.durationInFrames * 0.46))
    : scene.durationInFrames
  const useB = Boolean(scene.videoSrcB) && frame >= cutAt
  const src = useB ? scene.videoSrcB : scene.videoSrc
  const span = useB ? scene.durationInFrames - cutAt : cutAt
  const local = useB ? frame - cutAt : frame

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

const MotionFill: React.FC<{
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
        })
  const shift =
    amount === 0
      ? 0
      : interpolate(frame, [0, span], zoomIn ? [-0.8, 0.8] : [0.8, -0.8], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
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

const GradeLayer: React.FC<{ look: ReturnType<typeof resolveLook> }> = ({ look }) => {
  const warm = Math.max(0, look.grade.temperature)
  const cool = Math.max(0, -look.grade.temperature)
  return (
    <>
      {warm > 0.01 ? (
        <AbsoluteFill style={{ background: `rgba(255, 168, 72, ${warm * 0.16})`, mixBlendMode: 'soft-light' }} />
      ) : null}
      {cool > 0.01 ? (
        <AbsoluteFill style={{ background: `rgba(48, 88, 168, ${cool * 0.18})`, mixBlendMode: 'soft-light' }} />
      ) : null}
    </>
  )
}

const ScrimLayer: React.FC<{ look: ReturnType<typeof resolveLook> }> = ({ look }) => {
  if (look.scrim === 'none') return null
  const heavy = look.scrim === 'heavy'
  return (
    <AbsoluteFill
      style={{
        background: heavy
          ? 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.22) 40%, rgba(0,0,0,0.4) 100%)'
          : 'linear-gradient(to top, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.1) 42%, rgba(0,0,0,0.28) 100%)',
      }}
    />
  )
}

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

const CornerLogo: React.FC<{ logoSrc: string; vertical: boolean; opacity: number }> = ({
  logoSrc,
  vertical,
  opacity,
}) => {
  return (
    <div
      style={{
        position: 'absolute',
        right: vertical ? 28 : 40,
        top: vertical ? 32 : 28,
        opacity,
      }}
    >
      <Img
        src={mediaSrc(logoSrc)}
        style={{
          display: 'block',
          background: 'none',
          width: vertical ? 168 : 200,
          height: 'auto',
          maxHeight: vertical ? 112 : 128,
          objectFit: 'contain',
        }}
      />
    </div>
  )
}

const TitleCard: React.FC<{
  title: string
  sourceDomain: string
  vertical: boolean
  brandName: string
  accent: string
  style: VideoLookProps['titleStyle']
}> = ({ title, sourceDomain, vertical, brandName, accent, style }) => {
  const frame = useCurrentFrame()
  if (!title || style === 'none') return null

  if (style === 'headline') {
    const opacity = interpolate(frame, [4, 14, 56, 74], [0, 1, 1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
    return (
      <div
        style={{
          position: 'absolute',
          left: vertical ? 28 : 48,
          right: vertical ? 28 : 48,
          top: vertical ? '18%' : '22%',
          opacity,
          color: '#fff',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            background: accent,
            color: '#111',
            fontSize: 12,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            padding: '5px 10px',
            fontWeight: 800,
            marginBottom: 14,
          }}
        >
          {brandName}
        </div>
        <div style={{ fontSize: vertical ? 40 : 44, fontWeight: 800, lineHeight: 1.05, textWrap: 'balance' }}>
          {title}
        </div>
      </div>
    )
  }

  if (style === 'whisper') {
    const opacity = interpolate(frame, [10, 28, 90, 118], [0, 1, 1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
    return (
      <div
        style={{
          position: 'absolute',
          left: vertical ? 36 : 64,
          right: vertical ? 36 : 64,
          bottom: vertical ? '18%' : '16%',
          opacity,
          color: 'rgba(255,255,255,0.88)',
          fontFamily: 'ui-serif, Georgia, serif',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 11,
            letterSpacing: '0.32em',
            textTransform: 'uppercase',
            marginBottom: 12,
            opacity: 0.7,
          }}
        >
          {brandName}
        </div>
        <div style={{ fontSize: vertical ? 28 : 32, fontWeight: 500, lineHeight: 1.2 }}>{title}</div>
      </div>
    )
  }

  const opacity = interpolate(frame, [0, 12, 78, 96], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  return (
    <div
      style={{
        position: 'absolute',
        left: vertical ? 28 : 48,
        right: vertical ? 200 : 280,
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
            background: accent,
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
      <div style={{ fontSize: vertical ? 30 : 36, fontWeight: 700, lineHeight: 1.1, maxWidth: '18ch' }}>{title}</div>
      {sourceDomain ? <div style={{ marginTop: 8, fontSize: 13, opacity: 0.75 }}>Fuente: {sourceDomain}</div> : null}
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
  look?: { bgColor?: string; logoSizePct?: number; contactSizePct?: number },
) {
  const bg = /^#[0-9A-Fa-f]{6}$/.test(look?.bgColor || '') ? look!.bgColor!.toLowerCase() : '#0c0c0c'
  const pct = Math.min(80, Math.max(12, Number(look?.logoSizePct) || 32))
  const contactPct = Math.min(12, Math.max(3, Number(look?.contactSizePct) || 6))
  const short = 720
  const n = Number.parseInt(bg.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return {
    bg,
    logoPx: Math.max(48, Math.round(short * (pct / 100))),
    contactPx: Math.max(18, Math.round(short * (contactPct / 100))),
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
  bumperLook?: { bgColor?: string; logoSizePct?: number; contactSizePct?: number }
  accent: string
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
  accent,
}) => {
  const frame = useCurrentFrame()
  const span = kind === 'in' ? INTRO_FRAMES : OUTRO_FRAMES
  const opacity = interpolate(frame, [0, 10, span - 10, span], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const scale = interpolate(frame, [0, 16], [1.08, 1], {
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
          transform: `scale(${scale})`,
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
              background: accent,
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
              fontSize: look.contactPx,
              fontWeight: 650,
              lineHeight: 1.2,
              maxWidth: vertical ? '16ch' : '28ch',
              opacity: 0.92,
              letterSpacing: '0.01em',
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
