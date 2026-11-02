import React from 'react'
import { AbsoluteFill, Img, interpolate, useCurrentFrame } from 'remotion'
import { layoutFor } from '../layout'
import { INTRO_FRAMES, OUTRO_FRAMES } from '../look'
import { revealStyle } from '../motion'
import { displayUrl, mediaSrc } from '../util'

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

export const BumperCard: React.FC<{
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
  const contact = [displayUrl(contactUrl), contactPhone].filter(Boolean).join('  ·  ')
  const look = bumperCardLook(vertical, bumperLook)
  const layout = layoutFor(vertical).bumper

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
          gap: layout.gap,
          padding: layout.padding,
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
              ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.82 }),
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
              ...revealStyle(frame, { delay: 2, kind: 'bouncy', scale: 0.82 }),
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
              maxWidth: layout.contactMaxWidth,
              letterSpacing: '0.01em',
              ...revealStyle(frame, { delay: 10, kind: 'editorial', dy: 16, maxOpacity: 0.92 }),
            }}
          >
            {contact}
          </div>
        ) : null}
        {kind === 'out' && musicCredit ? (
          <div
            style={{
              marginTop: layout.creditMarginTop,
              maxWidth: layout.creditMaxWidth,
              fontSize: layout.creditFontSize,
              lineHeight: 1.35,
              letterSpacing: '0.02em',
              ...revealStyle(frame, { delay: 18, kind: 'editorial', dy: 10, maxOpacity: 0.72 }),
            }}
          >
            <div>Música: {musicCredit}</div>
            {musicLicense ? <div style={{ marginTop: 4, fontSize: layout.licenseFontSize }}>{musicLicense}</div> : null}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  )
}
