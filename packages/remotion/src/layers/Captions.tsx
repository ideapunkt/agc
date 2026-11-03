import React from 'react'
import { layoutFor } from '../layout'
import { captionTypography } from '../fonts'
import { revealStyle } from '../motion'
import type { CaptionWord, NewsVideoProps } from '../types'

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
  /** Frame dentro de la escena y tiempos por palabra: con ambos se resalta la palabra activa. */
  sceneFrame?: number
  words?: CaptionWord[]
  accent?: string
  /** `surface.display` del look: la tipografía cuando los subtítulos van «como el look». */
  lookDisplay?: string
}> = ({ text, localFrame, vertical, look, liftForContact, letterbox, ink, sceneFrame, words, accent, lookDisplay }) => {
  const short = 720
  const sizePct = Math.min(10, Math.max(2, Number(look?.sizePct) || 4))
  const useLookFont = (look?.font ?? 'look') === 'look'
  const typo = useLookFont ? captionTypography(lookDisplay) : null
  const fontSize = Math.max(16, Math.round(short * (sizePct / 100) * (typo?.scale ?? 1)))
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
        fontFamily: typo ? typo.family : CAPTION_FONTS[look?.font || 'sans'] || CAPTION_FONTS.sans,
        textTransform: typo?.upper ? 'uppercase' : undefined,
        fontSize,
        lineHeight: 1.25,
        fontWeight: typo ? typo.weight : 650,
        color: ink || '#fff',
        textShadow: ink ? 'none' : '0 2px 14px rgba(0,0,0,0.88)',
        ...box,
      }}
    >
      <div style={revealStyle(localFrame, { kind: 'snappy', dy: 10, scale: 0.97 })}>
        {look?.highlight !== false && words?.length && sceneFrame !== undefined ? (
          <ActiveWords words={words} frame={sceneFrame} accent={accent || '#ffd84d'} ink={ink} />
        ) : (
          text
        )}
      </div>
    </div>
  )
}

/** Palabras ya dichas en blanco pleno, la activa con el acento y un salto breve, las que faltan atenuadas. */
const ActiveWords: React.FC<{ words: CaptionWord[]; frame: number; accent: string; ink?: string }> = ({
  words,
  frame,
  accent,
  ink,
}) => {
  // La activa es la última que ya empezó: se mantiene en los silencios entre palabras.
  let active = -1
  for (let i = 0; i < words.length; i++) if (frame >= words[i]!.startFrame) active = i
  return (
    <>
      {words.map((word, i) => {
        const isActive = i === active
        const since = frame - word.startFrame
        const pop = isActive ? 1 + 0.08 * Math.max(0, 1 - since / 5) : 1
        return (
          <React.Fragment key={i}>
            {i > 0 ? ' ' : null}
            <span
              style={{
                display: 'inline-block',
                color: isActive ? accent : undefined,
                opacity: i > active ? 0.62 : 1,
                transform: `scale(${pop.toFixed(3)})`,
                textShadow: ink ? 'none' : undefined,
              }}
            >
              {word.text}
            </span>
          </React.Fragment>
        )
      })}
    </>
  )
}
