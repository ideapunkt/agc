'use client'

import { useMemo, useState } from 'react'
import {
  CAPTION_FONTS,
  CAPTION_PLACEMENTS,
  DEFAULT_CAPTION_LOOK,
  captionFontPx,
  canvasSize,
  findCaptionFont,
  parseCaptionLook,
  type CaptionLook,
} from '@agc/shared/client'

const fieldClass = 'mt-2 w-full border border-line bg-bg px-3 py-2'
const labelClass = 'font-mono text-xs text-muted'

export function CaptionLookEditor({
  orientation,
  defaultLook,
  sampleText = 'Así se leen los subtítulos en el video.',
  posterUrl,
  showSubmit,
  submitLabel = 'Guardar estilo',
  action,
}: {
  orientation: 'horizontal' | 'vertical'
  defaultLook?: CaptionLook | null
  sampleText?: string
  posterUrl?: string
  showSubmit?: boolean
  submitLabel?: string
  action?: string
}) {
  const initial = parseCaptionLook(defaultLook)
  const [font, setFont] = useState(initial.font)
  const [sizePct, setSizePct] = useState(initial.sizePct)
  const [placement, setPlacement] = useState(initial.placement)
  const [highlight, setHighlight] = useState(initial.highlight)

  const look: CaptionLook = useMemo(
    () => parseCaptionLook({ font, sizePct, placement, highlight }),
    [font, sizePct, placement, highlight],
  )
  const canvas = canvasSize(orientation)
  const fontPx = captionFontPx(look, orientation)
  const typeface = findCaptionFont(look.font)
  const vertical = orientation === 'vertical'
  const cue = sampleText.trim().slice(0, 90) || 'Así se leen los subtítulos en el video.'

  const body = (
    <section className="border border-line bg-surface p-6">
      <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">Subtítulos</p>
      <h2 className="mt-2 text-xl font-semibold">Fuente y tamaño</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        El tamaño es un porcentaje del lado corto del cuadro, así se ve igual en vertical y
        horizontal. El preview es el recuadro; no rehacés voz ni clips.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div
          className={`relative overflow-hidden border border-line bg-black ${
            vertical ? 'mx-auto aspect-[9/16] w-full max-w-[260px]' : 'aspect-video w-full'
          }`}
          style={{ containerType: 'size' }}
        >
          {posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={posterUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.2) 45%, rgba(12,12,12,0.55) 100%)',
              }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.08) 42%, rgba(0,0,0,0.28) 100%)',
            }}
          />
          <p
            className="pointer-events-none absolute left-[8%] right-[8%] m-0 text-center font-semibold text-white"
            style={{
              fontFamily: typeface.css,
              fontSize: `calc(${look.sizePct} * 1cqmin)`,
              lineHeight: 1.25,
              textShadow: '0 1px 8px rgba(0,0,0,0.85)',
              bottom: look.placement === 'bottom' ? '8%' : undefined,
              top: look.placement === 'top' ? '8%' : look.placement === 'center' ? '50%' : undefined,
              transform: look.placement === 'center' ? 'translateY(-50%)' : undefined,
            }}
          >
            <span
              className="inline-block px-[0.35em] py-[0.12em]"
              style={{ background: 'rgba(0,0,0,0.5)' }}
            >
              {cue}
            </span>
          </p>
        </div>

        <div className="space-y-5">
          <fieldset>
            <legend className={labelClass}>Fuente</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CAPTION_FONTS.map((item) => {
                const active = look.font === item.key
                return (
                  <label
                    key={item.key}
                    className={`cursor-pointer border px-3 py-2 text-center text-sm transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.97] ${
                      active ? 'border-primary bg-primary/10 text-primary' : 'border-line text-muted hover:border-muted'
                    }`}
                  >
                    <input
                      type="radio"
                      name="caption_font"
                      value={item.key}
                      checked={look.font === item.key}
                      onChange={() => setFont(item.key)}
                      className="sr-only"
                    />
                    <span style={{ fontFamily: item.css }}>{item.label}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <label className="block">
            <span className={labelClass}>
              Tamaño {look.sizePct.toFixed(1)}% · {fontPx} px en {canvas.w}×{canvas.h}
            </span>
            <input
              type="range"
              name="caption_size_pct"
              min={2.5}
              max={8}
              step={0.5}
              value={look.sizePct}
              onChange={(event) => setSizePct(Number(event.target.value))}
              className="mt-3 w-full accent-[var(--color-primary)]"
            />
            <span className="mt-1 block text-xs text-muted">
              3.5–4.5% suele leerse bien en el teléfono. 6% o más tapa la imagen.
            </span>
          </label>

          <fieldset>
            <legend className={labelClass}>Posición</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {CAPTION_PLACEMENTS.map((item) => {
                const active = look.placement === item.key
                return (
                  <label
                    key={item.key}
                    className={`cursor-pointer border px-3 py-2 text-center text-sm transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.97] ${
                      active ? 'border-primary bg-primary/10 text-primary' : 'border-line text-muted hover:border-muted'
                    }`}
                  >
                    <input
                      type="radio"
                      name="caption_placement"
                      value={item.key}
                      checked={look.placement === item.key}
                      onChange={() => setPlacement(item.key)}
                      className="sr-only"
                    />
                    {item.label}
                  </label>
                )
              })}
            </div>
            {look.font === 'look' ? (
              <p className="mt-2 text-xs text-muted">
                Usa la tipografía del look del video (en el preview se ve en sans). El requemado con ffmpeg no puede
                y usa sans.
              </p>
            ) : null}
          </fieldset>

          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="hidden" name="caption_highlight" value={highlight ? '1' : '0'} />
            <input
              type="checkbox"
              checked={highlight}
              onChange={(event) => setHighlight(event.target.checked)}
              className="mt-1"
            />
            <span>
              Resaltar la palabra que se dice
              <span className="mt-0.5 block text-xs text-muted">
                Solo en videos con voz generada después de este cambio; los anteriores muestran la frase entera.
              </span>
            </span>
          </label>

          {showSubmit ? (
            <button
              type="submit"
              className="bg-primary px-5 py-3 text-sm font-semibold text-white transition-transform duration-150 ease-out active:scale-[0.97]"
            >
              {submitLabel}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )

  if (action) {
    return (
      <form action={action} method="post">
        {body}
      </form>
    )
  }
  return body
}

export function defaultCaptionLook(): CaptionLook {
  return { ...DEFAULT_CAPTION_LOOK }
}
