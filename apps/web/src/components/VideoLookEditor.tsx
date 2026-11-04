'use client'

import { useMemo, useState } from 'react'
import {
  VIDEO_LOOK_CATALOG,
  DEFAULT_VIDEO_LOOK_KEY,
  findVideoLook,
  parseVideoLookKey,
  type VideoLookKey,
} from '@agc/shared/client'

const transitionLabel: Record<string, string> = {
  cut: 'corte seco',
  dissolve: 'disolvencia',
  dip: 'dip a negro',
  slide: 'empuje',
  wipe: 'barrido',
  zoom: 'zoom',
  flip: 'giro',
  clock: 'reloj',
  iris: 'iris',
  blinds: 'persianas',
  halftone: 'puntos',
}

export function VideoLookEditor({
  orientation,
  defaultLook,
  showSubmit,
  submitLabel = 'Guardar look',
  action,
  name = 'video_look',
  onChange,
}: {
  orientation: 'horizontal' | 'vertical'
  defaultLook?: string | null
  showSubmit?: boolean
  submitLabel?: string
  action?: string
  name?: string
  onChange?: (key: VideoLookKey) => void
}) {
  const initial = parseVideoLookKey(defaultLook || DEFAULT_VIDEO_LOOK_KEY)
  const [key, setKey] = useState<VideoLookKey>(initial)
  const look = useMemo(() => findVideoLook(key), [key])
  const vertical = orientation === 'vertical'

  const body = (
    <section className="border border-line bg-surface p-6">
      <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">Look editorial</p>
      <h2 className="mt-2 text-xl font-semibold">Diseño del video</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        Un pack fija transiciones, overlays, títulos en pantalla y el ritmo de las tomas. El
        footage sigue siendo stock; cambia el programa visual.
      </p>

      <input type="hidden" name={name} value={key} />

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {VIDEO_LOOK_CATALOG.map((item) => {
          const active = item.key === key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setKey(item.key)
                onChange?.(item.key)
              }}
              className={`border p-3 text-left transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.98] ${
                active ? 'border-primary bg-primary/10' : 'border-line hover:border-muted'
              }`}
            >
              <LookThumb lookKey={item.key} accent={item.accent} vertical={vertical} active={active} />
              <p className="mt-3 font-mono text-xs uppercase tracking-[0.12em] text-accent">{item.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{item.note}</p>
            </button>
          )
        })}
      </div>

      <p className="mt-4 font-mono text-xs text-muted">
        {look.clipSec}s por toma
        {' · '}
        {look.transitionPool?.length
          ? `transiciones: ${[...new Set(look.transitionPool)].map((kind) => transitionLabel[kind] || kind).join(' / ')}`
          : transitionLabel[look.transition] || look.transition}
        {look.broll ? ' · B-roll' : ''}
        {look.kenBurns !== 'off' ? ` · zoom ${look.kenBurns}` : ''}
        {look.letterbox ? ' · letterbox' : ''}
        {look.sceneTitles ? ' · títulos de escena' : ''}
        {look.contactStrip ? ' · contacto en cuadro' : ''}
      </p>

      {showSubmit ? (
        <button
          type="submit"
          className="mt-6 bg-primary px-5 py-3 text-sm font-semibold text-white transition-transform duration-150 ease-out active:scale-[0.97]"
        >
          {submitLabel}
        </button>
      ) : null}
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

function LookThumb({
  lookKey,
  accent,
  vertical,
  active,
}: {
  lookKey: VideoLookKey
  accent: string
  vertical: boolean
  active: boolean
}) {
  const cinematic = lookKey === 'cinematic'
  const social = lookKey === 'social'
  const corporate = lookKey === 'corporate'
  const news = lookKey === 'news'
  const grade =
    lookKey === 'cinematic'
      ? 'rgba(40, 70, 130, 0.28)'
      : lookKey === 'social'
        ? 'rgba(255, 180, 60, 0.18)'
        : lookKey === 'corporate'
          ? 'rgba(20, 40, 70, 0.2)'
          : 'rgba(0,0,0,0.12)'

  return (
    <div
      className={`relative overflow-hidden border ${active ? 'border-primary' : 'border-line'} ${
        vertical ? 'aspect-[9/16]' : 'aspect-video'
      }`}
      style={{
        background:
          'linear-gradient(135deg, #2a2a2a 0%, #141414 42%, #1c2420 100%)',
      }}
    >
      <div className="absolute inset-0" style={{ background: grade }} />
      <div
        className="absolute inset-0"
        style={{
          background:
            lookKey === 'minimal'
              ? 'linear-gradient(to top, rgba(0,0,0,0.45), transparent 50%)'
              : 'linear-gradient(to top, rgba(0,0,0,0.72), rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.3))',
        }}
      />
      {cinematic ? (
        <>
          <div className="absolute inset-x-0 top-0 h-[10%] bg-black" />
          <div className="absolute inset-x-0 bottom-0 h-[10%] bg-black" />
        </>
      ) : null}
      {news || corporate ? (
        <div className="absolute left-2 top-3 max-w-[70%]">
          <div className="inline-block px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest text-white" style={{ background: accent }}>
            marca
          </div>
          <div className="mt-1 text-[10px] font-semibold leading-tight text-white">Titular en cuadro</div>
        </div>
      ) : null}
      {social ? (
        <div className="absolute inset-x-2 top-[22%] text-center">
          <div className="inline-block px-1.5 py-0.5 font-mono text-[8px] font-extrabold uppercase tracking-widest text-black" style={{ background: accent }}>
            marca
          </div>
          <div className="mt-1 text-[11px] font-extrabold leading-tight text-white">Gancho corto</div>
        </div>
      ) : null}
      {cinematic ? (
        <div className="absolute inset-x-2 bottom-[22%] text-center font-serif text-[10px] text-white/80">
          Título atmosférico
        </div>
      ) : null}
      <div className="absolute bottom-2 right-2 h-3 w-6 rounded-[1px] bg-white/70" />
    </div>
  )
}
