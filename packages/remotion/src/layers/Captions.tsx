import React from 'react'
import { layoutFor } from '../layout'
import { revealStyle } from '../motion'
import type { NewsVideoProps } from '../types'

const CAPTION_FONTS: Record<string, string> = {
  sans: 'ui-sans-serif, system-ui, sans-serif',
  serif: 'ui-serif, Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "Liberation Mono", monospace',
}

export const CaptionCueView: React.FC<{
  text: string
  localFrame: number
  vertical: boolean
  look?: NewsVideoProps['captionLook']
  liftForContact: boolean
  letterbox: boolean
  /** Subtítulo en tinta oscura sobre fondos claros sin metraje. */
  ink?: string
}> = ({ text, localFrame, vertical, look, liftForContact, letterbox, ink }) => {
  const short = 720
  const sizePct = Math.min(10, Math.max(2, Number(look?.sizePct) || 4))
  const fontSize = Math.max(16, Math.round(short * (sizePct / 100)))
  const placement = look?.placement === 'top' || look?.placement === 'center' ? look.placement : 'bottom'
  const { caption } = layoutFor(vertical)
  const side = caption.side
  const edge = letterbox ? caption.edgeLetterbox : caption.edge
  const bottom = edge + (liftForContact ? caption.contactLift : 0)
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
        color: ink || '#fff',
        textShadow: ink ? 'none' : '0 2px 14px rgba(0,0,0,0.88)',
        ...box,
      }}
    >
      <div style={revealStyle(localFrame, { kind: 'snappy', dy: 10, scale: 0.97 })}>{text}</div>
    </div>
  )
}
