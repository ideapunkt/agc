import React from 'react'
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion'
import type { ResolvedLook } from '../look'
import { layoutFor } from '../layout'
import { revealStyle } from '../motion'
import { displayUrl, mediaSrc } from '../util'

export const GradeLayer: React.FC<{ look: ResolvedLook }> = ({ look }) => {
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

export const ScrimLayer: React.FC<{ look: ResolvedLook }> = ({ look }) => {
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

export const CornerLogo: React.FC<{ logoSrc: string; vertical: boolean; opacity: number }> = ({
  logoSrc,
  vertical,
  opacity,
}) => {
  const frame = useCurrentFrame()
  const { logo } = layoutFor(vertical)
  const motion = revealStyle(frame, { delay: 8, kind: 'bouncy', scale: 0.8, dy: -6 })
  return (
    <div
      style={{
        position: 'absolute',
        right: logo.right,
        top: logo.top,
        opacity: opacity * Number(motion.opacity),
        transform: motion.transform,
        transformOrigin: 'top right',
      }}
    >
      <Img
        src={mediaSrc(logoSrc)}
        style={{
          display: 'block',
          background: 'none',
          width: logo.width,
          height: 'auto',
          maxHeight: logo.maxHeight,
          objectFit: 'contain',
        }}
      />
    </div>
  )
}

export const ContactStrip: React.FC<{ url?: string; phone?: string; vertical: boolean }> = ({
  url,
  phone,
  vertical,
}) => {
  const line = [displayUrl(url), phone].filter(Boolean).join('  ·  ')
  if (!line) return null
  const { contact } = layoutFor(vertical)
  return (
    <div
      style={{
        position: 'absolute',
        left: contact.side,
        right: contact.side,
        bottom: contact.bottom,
        textAlign: 'center',
        color: 'rgba(255,255,255,0.78)',
        fontFamily: 'system-ui, sans-serif',
        fontSize: contact.fontSize,
        letterSpacing: '0.04em',
      }}
    >
      {line}
    </div>
  )
}
