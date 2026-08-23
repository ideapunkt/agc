import React from 'react'
import { AbsoluteFill, Img, staticFile } from 'remotion'
import { loadFont as loadFraunces } from '@remotion/google-fonts/Fraunces'
import { loadFont as loadPlex } from '@remotion/google-fonts/IBMPlexSans'

const display = loadFraunces('normal', {
  weights: ['500', '700'],
  subsets: ['latin', 'latin-ext'],
})
const sans = loadPlex('normal', {
  weights: ['400', '600', '700'],
  subsets: ['latin', 'latin-ext'],
})

function mediaSrc(src: string) {
  if (!src) return src
  if (/^https?:\/\//.test(src) || src.startsWith('/')) return src
  return staticFile(src)
}

export type PostCardLayout = 'bleed' | 'split' | 'editorial' | 'quote' | 'frame' | 'panel'
export type PostCardPalette = 'ink' | 'paper' | 'rust' | 'night'

export type PostCardProps = {
  headline: string
  body?: string
  brandName?: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  imageSrc?: string
  kicker?: string
  width: number
  height: number
  layout?: PostCardLayout
  palette?: PostCardPalette
}

type Colors = { bg: string; ink: string; muted: string; accent: string }

function colors(palette: PostCardPalette): Colors {
  if (palette === 'paper') {
    return { bg: '#f2f0ea', ink: '#14120f', muted: 'rgba(20,18,15,0.58)', accent: 'oklch(0.52 0.16 35.8)' }
  }
  if (palette === 'rust') {
    return { bg: 'oklch(0.38 0.12 35.8)', ink: '#f6efe8', muted: 'rgba(246,239,232,0.7)', accent: '#f6efe8' }
  }
  if (palette === 'ink') {
    return { bg: '#12110f', ink: '#f4f0e8', muted: 'rgba(244,240,232,0.62)', accent: 'oklch(0.62 0.17 35.8)' }
  }
  return { bg: '#0c0c0c', ink: '#f7f4ee', muted: 'rgba(247,244,238,0.68)', accent: 'oklch(0.62 0.17 35.8)' }
}

export const PostCard: React.FC<PostCardProps> = (props) => {
  const layout = props.layout || (props.imageSrc ? 'bleed' : 'editorial')
  const palette = props.palette || (layout === 'bleed' && props.imageSrc ? 'night' : 'ink')
  const tone = colors(palette)
  const short = Math.min(props.width, props.height)
  const tall = props.height / props.width > 1.15

  return (
    <AbsoluteFill
      style={{
        backgroundColor: tone.bg,
        fontFamily: sans.fontFamily,
        color: tone.ink,
      }}
    >
      {layout === 'bleed' ? <Bleed {...props} tone={tone} short={short} tall={tall} /> : null}
      {layout === 'split' ? <Split {...props} tone={tone} short={short} tall={tall} /> : null}
      {layout === 'editorial' ? <Editorial {...props} tone={tone} short={short} /> : null}
      {layout === 'quote' ? <Quote {...props} tone={tone} short={short} /> : null}
      {layout === 'frame' ? <Frame {...props} tone={tone} short={short} /> : null}
      {layout === 'panel' ? <Panel {...props} tone={tone} short={short} /> : null}
    </AbsoluteFill>
  )
}

function Bleed({
  imageSrc,
  headline,
  body,
  kicker,
  short,
  tall,
  tone,
  ...brand
}: PostCardProps & { tone: Colors; short: number; tall: boolean }) {
  const pad = Math.round(short * 0.075)
  return (
    <AbsoluteFill>
      {imageSrc ? (
        <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <AbsoluteFill style={{ background: tone.bg }} />
      )}
      <AbsoluteFill
        style={{
          background: imageSrc
            ? 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 48%, rgba(0,0,0,0.2) 100%)'
            : undefined,
        }}
      />
      <Chrome {...brand} tone={tone} short={short} pad={pad} onPhoto />
      <TypeBlock
        headline={headline}
        body={body}
        kicker={kicker}
        tone={{ ...tone, ink: '#f7f4ee', muted: 'rgba(247,244,238,0.72)' }}
        short={short}
        pad={pad}
        align={tall ? 'end' : 'center'}
        displaySize={Math.round(short * (headline.length > 70 ? 0.062 : 0.09))}
      />
    </AbsoluteFill>
  )
}

function Split({
  imageSrc,
  headline,
  body,
  kicker,
  short,
  tall,
  tone,
  ...brand
}: PostCardProps & { tone: Colors; short: number; tall: boolean }) {
  const pad = Math.round(short * 0.07)
  const photo = (
    <div style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden', background: '#1a1a1a' }}>
      {imageSrc ? (
        <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
    </div>
  )
  const type = (
    <div
      style={{
        flex: tall ? 0.9 : 1,
        background: tone.bg,
        padding: pad,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        position: 'relative',
      }}
    >
      <Chrome {...brand} tone={tone} short={short} pad={0} compact />
      <TypeBlock
        headline={headline}
        body={body}
        kicker={kicker}
        tone={tone}
        short={short}
        pad={0}
        align="end"
        displaySize={Math.round(short * 0.072)}
        relative
      />
    </div>
  )
  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        flexDirection: tall ? 'column' : 'row',
      }}
    >
      {photo}
      {type}
    </AbsoluteFill>
  )
}

function Editorial({
  imageSrc,
  headline,
  body,
  kicker,
  short,
  tone,
  ...brand
}: PostCardProps & { tone: Colors; short: number }) {
  const pad = Math.round(short * 0.08)
  return (
    <AbsoluteFill style={{ padding: pad, display: 'flex', flexDirection: 'column', gap: Math.round(short * 0.04) }}>
      <Chrome {...brand} tone={tone} short={short} pad={0} compact />
      {imageSrc ? (
        <div style={{ height: Math.round(short * 0.28), overflow: 'hidden' }}>
          <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      ) : (
        <div style={{ height: 3, background: tone.accent, width: Math.round(short * 0.16) }} />
      )}
      {kicker ? (
        <p
          style={{
            margin: 0,
            fontFamily: sans.fontFamily,
            fontSize: Math.round(short * 0.024),
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: tone.muted,
          }}
        >
          {kicker}
        </p>
      ) : null}
      <h1
        style={{
          margin: 0,
          fontFamily: display.fontFamily,
          fontSize: Math.round(short * (headline.length > 60 ? 0.078 : 0.11)),
          lineHeight: 0.96,
          fontWeight: 500,
          letterSpacing: '-0.03em',
          textWrap: 'balance',
        }}
      >
        {headline}
      </h1>
      {body ? (
        <p
          style={{
            margin: 0,
            fontSize: Math.round(short * 0.034),
            lineHeight: 1.35,
            maxWidth: '28ch',
            color: tone.muted,
          }}
        >
          {body}
        </p>
      ) : null}
      <Contact {...brand} tone={tone} short={short} />
    </AbsoluteFill>
  )
}

function Quote({
  imageSrc,
  headline,
  body,
  kicker,
  short,
  tone,
  ...brand
}: PostCardProps & { tone: Colors; short: number }) {
  const pad = Math.round(short * 0.1)
  return (
    <AbsoluteFill
      style={{
        padding: pad,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
        gap: Math.round(short * 0.04),
      }}
    >
      <Chrome {...brand} tone={tone} short={short} pad={0} compact />
      <p
        style={{
          margin: 0,
          fontFamily: display.fontFamily,
          fontSize: Math.round(short * 0.16),
          lineHeight: 0.7,
          color: tone.accent,
          fontWeight: 500,
        }}
      >
        “
      </p>
      <h1
        style={{
          margin: 0,
          fontFamily: display.fontFamily,
          fontSize: Math.round(short * (headline.length > 80 ? 0.058 : 0.078)),
          lineHeight: 1.08,
          fontWeight: 500,
          letterSpacing: '-0.025em',
          textWrap: 'balance',
          maxWidth: '16ch',
        }}
      >
        {headline}
      </h1>
      {body ? (
        <p style={{ margin: 0, fontSize: Math.round(short * 0.03), color: tone.muted, maxWidth: '32ch' }}>{body}</p>
      ) : null}
      {kicker ? (
        <p
          style={{
            margin: 0,
            fontSize: Math.round(short * 0.022),
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: tone.muted,
          }}
        >
          {kicker}
        </p>
      ) : null}
      {imageSrc ? (
        <div style={{ width: Math.round(short * 0.22), height: Math.round(short * 0.22), overflow: 'hidden' }}>
          <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      ) : null}
      <Contact {...brand} tone={tone} short={short} />
    </AbsoluteFill>
  )
}

function Frame({
  imageSrc,
  headline,
  body,
  kicker,
  short,
  tone,
  ...brand
}: PostCardProps & { tone: Colors; short: number }) {
  const pad = Math.round(short * 0.07)
  return (
    <AbsoluteFill style={{ padding: pad, display: 'flex', flexDirection: 'column', gap: Math.round(short * 0.035) }}>
      <Chrome {...brand} tone={tone} short={short} pad={0} compact />
      <div
        style={{
          flex: 1,
          minHeight: Math.round(short * 0.42),
          overflow: 'hidden',
          outline: `2px solid ${tone.ink}`,
          outlineOffset: -2,
        }}
      >
        {imageSrc ? (
          <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', background: tone.accent, opacity: 0.35 }} />
        )}
      </div>
      {kicker ? (
        <p
          style={{
            margin: 0,
            fontSize: Math.round(short * 0.022),
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: tone.muted,
          }}
        >
          {kicker}
        </p>
      ) : null}
      <h1
        style={{
          margin: 0,
          fontFamily: display.fontFamily,
          fontSize: Math.round(short * 0.062),
          lineHeight: 1.05,
          fontWeight: 500,
          letterSpacing: '-0.02em',
          textWrap: 'balance',
        }}
      >
        {headline}
      </h1>
      {body ? (
        <p style={{ margin: 0, fontSize: Math.round(short * 0.03), color: tone.muted, maxWidth: '36ch' }}>{body}</p>
      ) : null}
      <Contact {...brand} tone={tone} short={short} />
    </AbsoluteFill>
  )
}

function Panel({
  imageSrc,
  headline,
  body,
  kicker,
  short,
  tone,
  ...brand
}: PostCardProps & { tone: Colors; short: number }) {
  const pad = Math.round(short * 0.07)
  const number = (kicker || '01').split('/')[0]?.trim() || '01'
  return (
    <AbsoluteFill style={{ display: 'flex', flexDirection: 'row' }}>
      <div
        style={{
          flex: 1.15,
          padding: pad,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <Chrome {...brand} tone={tone} short={short} pad={0} compact />
        <div>
          <p
            style={{
              margin: 0,
              fontFamily: display.fontFamily,
              fontSize: Math.round(short * 0.14),
              lineHeight: 0.85,
              fontWeight: 500,
              color: tone.accent,
            }}
          >
            {number.padStart(2, '0')}
          </p>
          <h1
            style={{
              margin: `${Math.round(short * 0.03)}px 0 0`,
              fontFamily: display.fontFamily,
              fontSize: Math.round(short * 0.058),
              lineHeight: 1.05,
              fontWeight: 500,
              letterSpacing: '-0.02em',
              textWrap: 'balance',
            }}
          >
            {headline}
          </h1>
          {body ? (
            <p style={{ margin: `${Math.round(short * 0.02)}px 0 0`, fontSize: Math.round(short * 0.03), color: tone.muted }}>
              {body}
            </p>
          ) : null}
        </div>
        <Contact {...brand} tone={tone} short={short} />
      </div>
      <div style={{ width: '34%', minWidth: Math.round(short * 0.28), overflow: 'hidden', background: '#1a1a1a' }}>
        {imageSrc ? (
          <Img src={mediaSrc(imageSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : null}
      </div>
    </AbsoluteFill>
  )
}

function Chrome({
  brandName,
  logoSrc,
  tone,
  short,
  pad,
  onPhoto,
  compact,
}: {
  brandName?: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  tone: Colors
  short: number
  pad: number
  onPhoto?: boolean
  compact?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: compact ? 'relative' : 'absolute',
        top: compact ? undefined : pad,
        left: compact ? undefined : pad,
        right: compact ? undefined : pad,
        marginBottom: compact ? Math.round(short * 0.03) : 0,
      }}
    >
      <span
        style={{
          background: onPhoto ? 'oklch(0.59 0.188 35.8)' : tone.accent,
          color: onPhoto || tone.bg === '#f2f0ea' ? '#fff' : tone.bg === '#12110f' ? '#12110f' : '#14120f',
          fontSize: Math.round(short * 0.022),
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          padding: `${Math.round(short * 0.01)}px ${Math.round(short * 0.016)}px`,
          fontWeight: 700,
          fontFamily: sans.fontFamily,
        }}
      >
        {brandName || 'agc'}
      </span>
      {logoSrc ? (
        <Img
          src={mediaSrc(logoSrc)}
          style={{
            width: Math.round(short * 0.16),
            maxHeight: Math.round(short * 0.08),
            objectFit: 'contain',
          }}
        />
      ) : null}
    </div>
  )
}

function TypeBlock({
  headline,
  body,
  kicker,
  tone,
  short,
  pad,
  align,
  displaySize,
  relative,
}: {
  headline: string
  body?: string
  kicker?: string
  tone: Colors
  short: number
  pad: number
  align: 'end' | 'center'
  displaySize: number
  relative?: boolean
}) {
  return (
    <div
      style={{
        position: relative ? 'relative' : 'absolute',
        inset: relative ? undefined : 0,
        padding: relative ? 0 : pad,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: align === 'end' ? 'flex-end' : 'center',
        gap: Math.round(short * 0.024),
      }}
    >
      {kicker ? (
        <p
          style={{
            margin: 0,
            color: tone.muted,
            fontSize: Math.round(short * 0.024),
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
          }}
        >
          {kicker}
        </p>
      ) : null}
      <h1
        style={{
          margin: 0,
          color: tone.ink,
          fontFamily: display.fontFamily,
          fontSize: displaySize,
          lineHeight: 1.04,
          fontWeight: 500,
          letterSpacing: '-0.03em',
          textWrap: 'balance',
          maxWidth: '16ch',
        }}
      >
        {headline}
      </h1>
      {body ? (
        <p
          style={{
            margin: 0,
            color: tone.muted,
            fontSize: Math.round(short * 0.032),
            lineHeight: 1.35,
            maxWidth: '34ch',
          }}
        >
          {body}
        </p>
      ) : null}
    </div>
  )
}

function Contact({
  contactUrl,
  contactPhone,
  tone,
  short,
}: {
  contactUrl?: string
  contactPhone?: string
  brandName?: string
  logoSrc?: string
  tone: Colors
  short: number
}) {
  if (!contactUrl && !contactPhone) return null
  return (
    <p
      style={{
        margin: 0,
        color: tone.muted,
        fontSize: Math.round(short * 0.022),
        letterSpacing: '0.04em',
      }}
    >
      {[contactUrl?.replace(/^https?:\/\//i, '').replace(/\/+$/, ''), contactPhone].filter(Boolean).join('  ·  ')}
    </p>
  )
}
