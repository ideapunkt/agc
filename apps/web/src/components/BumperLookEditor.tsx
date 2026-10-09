'use client'

import { useMemo, useState } from 'react'
import {
  BUMPER_COLOR_PRESETS,
  bumperInkColor,
  bumperLogoPx,
  bumperContactPx,
  canvasSize,
  parseBumperLook,
  type BumperLook,
} from '@agc/shared/client'

const labelClass = 'font-mono text-xs text-muted'

export function BumperLookEditor({
  orientation,
  defaultLook,
  logoUrl,
  logos,
  logoKey = '',
  brandName = 'agc',
  contactUrl,
  contactPhone,
  previewKind,
  showSubmit,
  submitLabel = 'Guardar cortinilla',
  action,
  embedded,
}: {
  orientation: 'horizontal' | 'vertical'
  defaultLook?: BumperLook | null
  logoUrl?: string
  logos?: { id: string; key: string; label: string }[]
  logoKey?: string
  brandName?: string
  contactUrl?: string
  contactPhone?: string
  previewKind?: 'in' | 'out'
  showSubmit?: boolean
  submitLabel?: string
  action?: string
  /** Sin marco ni título: va dentro de Marca. */
  embedded?: boolean
}) {
  const initial = parseBumperLook(defaultLook)
  const [bgColor, setBgColor] = useState(initial.bgColor)
  const [logoSizePct, setLogoSizePct] = useState(initial.logoSizePct)
  const [contactSizePct, setContactSizePct] = useState(initial.contactSizePct)
  const [kind, setKind] = useState<'in' | 'out'>(
    contactUrl || contactPhone ? 'out' : previewKind || 'out',
  )
  const [selectedLogo, setSelectedLogo] = useState(logoKey)
  const picked = logos?.find((logo) => logo.id === selectedLogo || logo.key === selectedLogo)
  const previewLogo = picked ? `/api/branding/logos/${picked.id}/file` : logoUrl

  const look: BumperLook = useMemo(
    () => parseBumperLook({ bgColor, logoSizePct, contactSizePct }),
    [bgColor, logoSizePct, contactSizePct],
  )
  const canvas = canvasSize(orientation)
  const logoPx = bumperLogoPx(look, orientation)
  const contactPx = bumperContactPx(look, orientation)
  const vertical = orientation === 'vertical'
  const ink = bumperInkColor(look.bgColor)
  const contact = [displayUrl(contactUrl), contactPhone].filter(Boolean).join('  ·  ')

  const controls = (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div>
          <div
            className={`relative overflow-hidden border border-line ${
              vertical ? 'mx-auto aspect-[9/16] w-full max-w-[260px]' : 'aspect-video w-full'
            }`}
            style={{ containerType: 'size', background: look.bgColor }}
          >
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-[3cqmin] px-[8%] text-center">
              {previewLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewLogo}
                  alt=""
                  className="max-w-full object-contain"
                  style={{
                    width: `calc(${look.logoSizePct} * 1cqmin)`,
                    height: 'auto',
                    maxHeight: `calc(${look.logoSizePct} * 1cqmin)`,
                  }}
                />
              ) : (
                <span
                  className="font-semibold tracking-[0.16em] uppercase"
                  style={{
                    color: ink,
                    fontSize: 'calc(5.2 * 1cqmin)',
                    letterSpacing: '0.14em',
                  }}
                >
                  {brandName}
                </span>
              )}
              {kind === 'out' && contact ? (
                <p
                  className="m-0 max-w-[92%] leading-snug font-semibold"
                  style={{
                    color: ink,
                    opacity: 0.9,
                    fontSize: `calc(${look.contactSizePct} * 1cqmin)`,
                  }}
                >
                  {contact}
                </p>
              ) : null}
            </div>
          </div>
          <fieldset className="mt-3 flex gap-2">
            <legend className="sr-only">Vista previa</legend>
            {(['in', 'out'] as const).map((item) => {
              const active = kind === item
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setKind(item)}
                  className={`border px-3 py-1.5 font-mono text-xs transition-[border-color,background-color] duration-150 ${
                    active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-line text-muted hover:border-muted'
                  }`}
                >
                  {item === 'in' ? 'Entrada' : 'Salida'}
                </button>
              )
            })}
          </fieldset>
        </div>

        <div className="space-y-5">
          {logos && logos.length > 0 ? (
            <fieldset>
              <legend className={labelClass}>Logo</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label
                  className={`flex cursor-pointer items-center justify-center border px-2 py-3 text-center text-xs ${
                    selectedLogo === '' ? 'border-primary text-primary' : 'border-line text-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="logo"
                    value=""
                    checked={selectedLogo === ''}
                    onChange={() => setSelectedLogo('')}
                    className="sr-only"
                  />
                  Sin logo
                </label>
                {logos.map((logo) => {
                  const active = selectedLogo === logo.id || selectedLogo === logo.key
                  return (
                    <label
                      key={logo.id}
                      className={`cursor-pointer border p-2 ${active ? 'border-primary' : 'border-line'}`}
                    >
                      <input
                        type="radio"
                        name="logo"
                        value={logo.id}
                        checked={active}
                        onChange={() => setSelectedLogo(logo.id)}
                        className="sr-only"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/branding/logos/${logo.id}/file`}
                        alt=""
                        className="mx-auto h-12 w-full object-contain"
                      />
                      <span className="mt-1 block truncate text-center font-mono text-[10px] text-muted">
                        {logo.label || logo.key}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          ) : null}

          <fieldset>
            <legend className={labelClass}>Color de fondo</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {BUMPER_COLOR_PRESETS.map((preset) => {
                const active = look.bgColor === preset.hex
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setBgColor(preset.hex)}
                    aria-pressed={active}
                    className={`flex items-center gap-2 border px-3 py-2 text-sm transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.97] ${
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-line text-muted hover:border-muted'
                    }`}
                  >
                    <span
                      className="inline-block size-4 shrink-0 border border-line"
                      style={{ background: preset.hex }}
                    />
                    {preset.label}
                  </button>
                )
              })}
            </div>
            <label className="mt-3 flex items-center gap-3">
              <span className={labelClass}>Personalizado</span>
              <input
                type="color"
                name="bumper_bg"
                value={look.bgColor}
                onChange={(event) => setBgColor(event.target.value)}
                className="h-9 w-14 cursor-pointer border border-line bg-bg p-1"
              />
              <span className="font-mono text-xs text-muted">{look.bgColor}</span>
            </label>
          </fieldset>

          <label className="block">
            <span className={labelClass}>
              Logo {look.logoSizePct.toFixed(0)}% · {logoPx} px en {canvas.w}×{canvas.h}
            </span>
            <input
              type="range"
              name="bumper_logo_pct"
              min={16}
              max={72}
              step={1}
              value={look.logoSizePct}
              onChange={(event) => setLogoSizePct(Number(event.target.value))}
              className="mt-3 w-full accent-[var(--color-primary)]"
            />
            <span className="mt-1 block text-xs text-muted">
              28–40% suele leerse bien como pack shot. Más de 55% tapa el cuadro.
            </span>
          </label>

          <label className="block">
            <span className={labelClass}>
              Contacto {look.contactSizePct.toFixed(0)}% · {contactPx} px en {canvas.w}×{canvas.h}
            </span>
            <input
              type="range"
              name="bumper_contact_pct"
              min={3}
              max={12}
              step={0.5}
              value={look.contactSizePct}
              onChange={(event) => setContactSizePct(Number(event.target.value))}
              className="mt-3 w-full accent-[var(--color-primary)]"
            />
            <span className="mt-1 block text-xs text-muted">
              URL y teléfono en la cortinilla de salida. 6–8% se lee bien a un metro.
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
  )

  const body = embedded ? (
    controls
  ) : (
    <section className="border border-line bg-surface p-6">
      <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">Cortinillas</p>
      <h2 className="mt-2 text-xl font-semibold">Fondo y logo</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        El preview es el recuadro: color plano y logo centrado, como sale en el montaje. El
        tamaño es un porcentaje del lado corto, igual en vertical y horizontal.
      </p>
      <div className="mt-6">{controls}</div>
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

function displayUrl(url?: string) {
  return (url || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}
