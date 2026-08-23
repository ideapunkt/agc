import React from 'react'
import { AbsoluteFill, Img, staticFile } from 'remotion'

function mediaSrc(src: string) {
  if (!src) return src
  if (/^https?:\/\//.test(src) || src.startsWith('/')) return src
  return staticFile(src)
}

export type PostCardProps = {
  headline: string
  body?: string
  brandName?: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  imageSrc?: string
  /** Etiqueta chica arriba: formato, tema o "1/5". */
  kicker?: string
  width: number
  height: number
}

export const PostCard: React.FC<PostCardProps> = ({
  headline,
  body,
  brandName,
  logoSrc,
  contactUrl,
  contactPhone,
  imageSrc,
  kicker,
  width,
  height,
}) => {
  const short = Math.min(width, height)
  const pad = Math.round(short * 0.075)
  const headlineSize = Math.round(short * (headline.length > 90 ? 0.058 : 0.085))
  const bodySize = Math.round(short * 0.036)
  const tall = height / width > 1.2

  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0c0c', fontFamily: 'system-ui, sans-serif' }}>
      {imageSrc ? (
        <Img
          src={mediaSrc(imageSrc)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        <AbsoluteFill
          style={{
            background:
              'radial-gradient(120% 90% at 18% 8%, oklch(0.42 0.13 35.8) 0%, #14100e 55%, #0b0b0b 100%)',
          }}
        />
      )}
      <AbsoluteFill
        style={{
          background: imageSrc
            ? 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.45) 45%, rgba(0,0,0,0.25) 100%)'
            : 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 60%)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          padding: pad,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: tall ? 'flex-end' : 'center',
          gap: Math.round(short * 0.03),
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'absolute',
            top: pad,
            left: pad,
            right: pad,
          }}
        >
          <span
            style={{
              background: 'oklch(0.59 0.188 35.8)',
              color: '#fff',
              fontSize: Math.round(short * 0.024),
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              padding: `${Math.round(short * 0.012)}px ${Math.round(short * 0.018)}px`,
              fontWeight: 700,
            }}
          >
            {brandName || 'agc'}
          </span>
          {logoSrc ? (
            <Img
              src={mediaSrc(logoSrc)}
              style={{
                width: Math.round(short * 0.2),
                maxHeight: Math.round(short * 0.11),
                objectFit: 'contain',
              }}
            />
          ) : null}
        </div>

        {kicker ? (
          <p
            style={{
              margin: 0,
              color: 'rgba(255,255,255,0.66)',
              fontSize: Math.round(short * 0.026),
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
            }}
          >
            {kicker}
          </p>
        ) : null}

        <h1
          style={{
            margin: 0,
            color: '#fff',
            fontSize: headlineSize,
            lineHeight: 1.06,
            fontWeight: 750,
            letterSpacing: '-0.02em',
            textWrap: 'balance',
            maxWidth: '22ch',
          }}
        >
          {headline}
        </h1>

        {body ? (
          <p
            style={{
              margin: 0,
              color: 'rgba(255,255,255,0.86)',
              fontSize: bodySize,
              lineHeight: 1.4,
              maxWidth: '38ch',
            }}
          >
            {body}
          </p>
        ) : null}

        {contactUrl || contactPhone ? (
          <p
            style={{
              margin: 0,
              color: 'rgba(255,255,255,0.72)',
              fontSize: Math.round(short * 0.026),
              letterSpacing: '0.04em',
            }}
          >
            {[contactUrl?.replace(/^https?:\/\//i, '').replace(/\/+$/, ''), contactPhone]
              .filter(Boolean)
              .join('  ·  ')}
          </p>
        ) : null}
      </div>
    </AbsoluteFill>
  )
}
