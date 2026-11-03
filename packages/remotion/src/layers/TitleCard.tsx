import React from 'react'
import { useCurrentFrame } from 'remotion'
import { layoutFor } from '../layout'
import { outProgress, revealStyle } from '../motion'
import type { VideoLookProps } from '../types'

/** Fotogramas entre palabras: el título entero termina de entrar en unos 16 fotogramas. */
export const titleStagger = (words: number) => Math.max(1, Math.min(4, Math.floor(16 / Math.max(1, words))))

/** Título que entra palabra por palabra (resorte con retardo escalonado, hasta ~16 fotogramas en total). */
export const KineticTitle: React.FC<{
  text: string
  frame: number
  delay: number
  kind: 'snappy' | 'editorial' | 'bouncy'
  dx?: number
  dy?: number
  scale?: number
}> = ({ text, frame, delay, kind, dx = 0, dy = 0, scale = 1 }) => {
  const words = text.split(/\s+/).filter(Boolean)
  const stagger = titleStagger(words.length)
  return (
    <>
      {words.map((word, i) => (
        <span
          key={i}
          style={{
            display: 'inline-block',
            whiteSpace: 'pre',
            ...revealStyle(frame, { delay: delay + i * stagger, kind, dx, dy, scale }),
          }}
        >
          {word}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  )
}

export const TitleCard: React.FC<{
  title: string
  sourceDomain: string
  vertical: boolean
  brandName: string
  accent: string
  style: VideoLookProps['titleStyle']
  /** Tinta oscura cuando todo el video son escenas gráficas sobre fondo claro. */
  ink?: string
  /** Tipografía del look (pila CSS); sin ella se usa la del sistema. */
  font?: string
}> = ({ title, sourceDomain, vertical, brandName, accent, style, ink, font }) => {
  const frame = useCurrentFrame()
  const layout = layoutFor(vertical)
  if (!title || style === 'none') return null

  if (style === 'headline') {
    const exit = outProgress(frame, 56, 74)
    return (
      <div
        style={{
          position: 'absolute',
          left: layout.headline.side,
          right: layout.headline.side,
          top: layout.headline.top,
          opacity: 1 - exit,
          transform: `translateY(${(-14 * exit).toFixed(2)}px)`,
          color: ink || '#fff',
          fontFamily: font || 'ui-sans-serif, system-ui, sans-serif',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            background: accent,
            color: ink ? '#fff' : '#111',
            fontSize: 12,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            padding: '5px 10px',
            fontWeight: 800,
            marginBottom: 14,
            ...revealStyle(frame, { delay: 4, kind: 'snappy', dx: -18 }),
          }}
        >
          {brandName}
        </div>
        <div
          style={{
            fontSize: layout.headline.fontSize,
            fontWeight: 800,
            lineHeight: 1.05,
            textWrap: 'balance',
          }}
        >
          <KineticTitle text={title} frame={frame} delay={8} kind="bouncy" dy={34} scale={0.9} />
        </div>
      </div>
    )
  }

  if (style === 'whisper') {
    const exit = outProgress(frame, 90, 118)
    return (
      <div
        style={{
          position: 'absolute',
          left: layout.whisper.side,
          right: layout.whisper.side,
          bottom: layout.whisper.bottom,
          opacity: 1 - exit,
          color: ink || 'rgba(255,255,255,0.88)',
          fontFamily: font || 'ui-serif, Georgia, serif',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 11,
            letterSpacing: '0.32em',
            textTransform: 'uppercase',
            marginBottom: 12,
            ...revealStyle(frame, { delay: 10, kind: 'editorial', dy: 8, maxOpacity: 0.7 }),
          }}
        >
          {brandName}
        </div>
        <div
          style={{
            fontSize: layout.whisper.fontSize,
            fontWeight: 500,
            lineHeight: 1.2,
          }}
        >
          <KineticTitle text={title} frame={frame} delay={16} kind="editorial" dy={14} />
        </div>
      </div>
    )
  }

  const exit = outProgress(frame, 78, 96)
  return (
    <div
      style={{
        position: 'absolute',
        left: layout.lowerThird.left,
        right: layout.lowerThird.right,
        top: layout.lowerThird.top,
        opacity: 1 - exit,
        transform: `translateX(${(-28 * exit).toFixed(2)}px)`,
        color: ink || '#fff',
        fontFamily: font || 'system-ui, sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <div
          style={{
            display: 'inline-block',
            background: accent,
            color: ink || '#fff',
            fontSize: 12,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            padding: '5px 8px',
            fontWeight: 700,
            ...revealStyle(frame, { delay: 0, kind: 'snappy', dx: -40 }),
          }}
        >
          {brandName}
        </div>
      </div>
      <div
        style={{
          fontSize: layout.lowerThird.fontSize,
          fontWeight: 700,
          lineHeight: 1.1,
          maxWidth: '18ch',
        }}
      >
        <KineticTitle text={title} frame={frame} delay={4} kind="editorial" dx={-40} />
      </div>
      {sourceDomain ? (
        <div
          style={{
            marginTop: 8,
            fontSize: 13,
            ...revealStyle(frame, { delay: 10, kind: 'editorial', dx: -24, maxOpacity: 0.75 }),
          }}
        >
          Fuente: {sourceDomain}
        </div>
      ) : null}
    </div>
  )
}
