'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import {
  applyFieldText,
  COMPOSITION_MODES,
  fieldText,
  OVERLAY_ANCHORS,
  OVERLAY_TYPES,
  SCENE_FIELDS,
  SCENE_TYPE_CATALOG,
  type RecordingDraft,
  type SceneField,
  type SceneType,
  type SegmentSpec,
} from '@agc/shared/client'

// Remotion solo se carga al abrir la vista previa.
const RecordingPreview = dynamic(() => import('./RecordingPreview'), { ssr: false })

type Overlay = RecordingDraft['overlays'][number]

const box = 'mt-1 w-full border border-line bg-bg px-2 py-1.5 text-sm'
const MODE_LABEL: Record<string, string> = { full: 'Pantalla completa', window: 'Ventana', graphic: 'Solo gráfico' }
const MODE_COLOR: Record<string, string> = { full: 'bg-line', window: 'bg-primary/50', graphic: 'bg-accent/60' }

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`
const num = (value: string, fallback: number) => (Number.isFinite(Number(value)) && value !== '' ? Number(value) : fallback)

/**
 * Revisión de una grabación: línea de tiempo con los gráficos propuestos (arriba) y los tramos de modo
 * (abajo), y edición de cada uno. Se manda entero como JSON; el servidor lo limpia al largo real del video.
 */
export function RecordingReviewForm({
  videoId,
  draft,
  look,
  vertical = true,
}: {
  videoId: string
  draft: RecordingDraft
  look?: string
  vertical?: boolean
}) {
  const [preview, setPreview] = useState(false)
  const [overlays, setOverlays] = useState<Overlay[]>(draft.overlays)
  const [segments, setSegments] = useState<SegmentSpec[]>(draft.segments)
  const [title, setTitle] = useState(draft.title)
  const total = draft.durationSec
  const payload = useMemo(
    () => JSON.stringify({ ...draft, title, overlays, segments }),
    [draft, title, overlays, segments],
  )
  const pct = (sec: number) => `${Math.min(100, Math.max(0, (sec / total) * 100))}%`
  const patchOverlay = (i: number, patch: Partial<Overlay>) =>
    setOverlays((rows) => rows.map((row, n) => (n === i ? { ...row, ...patch } : row)))
  const patchSegment = (i: number, patch: Partial<SegmentSpec>) =>
    setSegments((rows) => rows.map((row, n) => (n === i ? { ...row, ...patch } : row)))

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-8">
      <input type="hidden" name="gate" value="overlays" />
      <input type="hidden" name="recording_draft" value={payload} />

      <section className="border border-line bg-surface p-6">
        <label className="block">
          <span className="font-mono text-xs text-muted">Título</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} className={`${box} text-lg font-semibold`} />
        </label>
        <p className="mt-3 text-xs text-muted">
          Duración {fmt(total)} · {draft.words.length} palabras transcritas · los subtítulos salen de la transcripción
          y cambian de lugar según el modo del tramo.
        </p>

        {draft.uploadId ? (
          <div className="mt-5 flex flex-wrap items-start gap-4">
            <button type="button" onClick={() => setPreview((v) => !v)} className="border border-line px-3 py-1.5 font-mono text-xs">
              {preview ? 'Ocultar vista previa' : 'Ver vista previa'}
            </button>
            {preview ? (
              <RecordingPreview draft={{ ...draft, title, overlays, segments } as RecordingDraft} look={look} vertical={vertical} />
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 space-y-1" aria-label="Línea de tiempo">
          <div className="relative h-9 border border-line bg-bg">
            {overlays.map((o, i) => (
              <div
                key={i}
                title={`${o.type} · ${fmt(o.startSec)}–${fmt(o.endSec)}`}
                className="absolute top-1 h-7 overflow-hidden bg-primary/70 px-1 font-mono text-[10px] leading-7 text-white"
                style={{ left: pct(o.startSec), width: `calc(${pct(o.endSec)} - ${pct(o.startSec)})` }}
              >
                {o.type}
              </div>
            ))}
          </div>
          <div className="relative h-5 border border-line bg-bg">
            {segments.map((s, i) => (
              <div
                key={i}
                title={`${MODE_LABEL[s.mode]} · ${fmt(s.startSec)}–${fmt(s.endSec)}`}
                className={`absolute top-0 h-full ${MODE_COLOR[s.mode]}`}
                style={{ left: pct(s.startSec), width: `calc(${pct(s.endSec)} - ${pct(s.startSec)})` }}
              />
            ))}
          </div>
          <div className="flex justify-between font-mono text-[10px] text-muted">
            <span>0:00</span>
            <span>Gráficos (arriba) · modos (abajo; lo que no tiene tramo va a pantalla completa)</span>
            <span>{fmt(total)}</span>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Gráficos sobre el video</h3>
        {overlays.length === 0 ? <p className="text-sm text-muted">Sin gráficos. Puedes añadir uno.</p> : null}
        {overlays.map((overlay, i) => {
          const fields = SCENE_FIELDS[overlay.type as SceneType]
          return (
            <div key={i} className="border border-line bg-surface p-4">
              <div className="grid gap-3 sm:grid-cols-5">
                <label className="block">
                  <span className="font-mono text-xs text-muted">Desde (s)</span>
                  <input value={overlay.startSec} inputMode="decimal" onChange={(e) => patchOverlay(i, { startSec: num(e.target.value, overlay.startSec) })} className={box} />
                </label>
                <label className="block">
                  <span className="font-mono text-xs text-muted">Hasta (s)</span>
                  <input value={overlay.endSec} inputMode="decimal" onChange={(e) => patchOverlay(i, { endSec: num(e.target.value, overlay.endSec) })} className={box} />
                </label>
                <label className="block">
                  <span className="font-mono text-xs text-muted">Zona</span>
                  <select value={overlay.anchor} onChange={(e) => patchOverlay(i, { anchor: e.target.value as Overlay['anchor'] })} className={box}>
                    {OVERLAY_ANCHORS.map((a) => (
                      <option key={a} value={a}>
                        {a === 'top' ? 'Arriba' : a === 'middle' ? 'Centro' : 'Abajo'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-mono text-xs text-muted">Tipo</span>
                  <select value={overlay.type} onChange={(e) => patchOverlay(i, { type: e.target.value as Overlay['type'], data: {} })} className={box}>
                    {OVERLAY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {SCENE_TYPE_CATALOG.find((row) => row.key === t)?.label || t}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {fields ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {fields.map((field: SceneField) => (
                    <label key={field.path} className={`block ${field.kind === 'text' || field.kind === 'number' || field.kind === 'select' ? '' : 'sm:col-span-2'}`}>
                      <span className="font-mono text-xs text-muted">
                        {field.label}
                        {field.hint ? ` · ${field.hint}` : ''}
                      </span>
                      {field.kind === 'select' ? (
                        <select value={fieldText(field, overlay.data)} onChange={(e) => patchOverlay(i, { data: applyFieldText(field, overlay.data, e.target.value) })} className={box}>
                          <option value="">—</option>
                          {field.options!.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      ) : field.kind === 'text' || field.kind === 'number' ? (
                        <input value={fieldText(field, overlay.data)} onChange={(e) => patchOverlay(i, { data: applyFieldText(field, overlay.data, e.target.value) })} className={box} />
                      ) : (
                        <textarea value={fieldText(field, overlay.data)} rows={field.kind === 'longtext' ? 3 : 4} onChange={(e) => patchOverlay(i, { data: applyFieldText(field, overlay.data, e.target.value) })} className={box} />
                      )}
                    </label>
                  ))}
                </div>
              ) : null}
              <button type="button" onClick={() => setOverlays((rows) => rows.filter((_, n) => n !== i))} className="mt-3 font-mono text-xs text-muted hover:text-primary">
                Quitar gráfico
              </button>
            </div>
          )
        })}
        <button
          type="button"
          onClick={() => {
            const last = overlays[overlays.length - 1]
            const startSec = Math.min(Math.max(0, total - 3), last ? last.endSec + 1 : 1)
            setOverlays((rows) => [...rows, { startSec, endSec: Math.min(total, startSec + 3), type: 'title', anchor: 'middle', data: { title: 'Nuevo gráfico' } }])
          }}
          className="border border-line px-3 py-2 font-mono text-xs hover:border-muted"
        >
          Añadir gráfico
        </button>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Modos de composición</h3>
        <p className="text-sm text-muted">
          Pantalla completa, ventana con fondo de color (la persona abajo) o solo gráfico (se oye la voz, no se ve la
          persona). Los tramos no pueden solaparse.
        </p>
        {segments.map((seg, i) => (
          <div key={i} className="grid gap-3 border border-line bg-surface p-4 sm:grid-cols-5">
            <label className="block">
              <span className="font-mono text-xs text-muted">Desde (s)</span>
              <input value={seg.startSec} inputMode="decimal" onChange={(e) => patchSegment(i, { startSec: num(e.target.value, seg.startSec) })} className={box} />
            </label>
            <label className="block">
              <span className="font-mono text-xs text-muted">Hasta (s)</span>
              <input value={seg.endSec} inputMode="decimal" onChange={(e) => patchSegment(i, { endSec: num(e.target.value, seg.endSec) })} className={box} />
            </label>
            <label className="block">
              <span className="font-mono text-xs text-muted">Modo</span>
              <select value={seg.mode} onChange={(e) => patchSegment(i, { mode: e.target.value as SegmentSpec['mode'] })} className={box}>
                {COMPOSITION_MODES.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-mono text-xs text-muted">Fondo</span>
              <select value={seg.background} onChange={(e) => patchSegment(i, { background: e.target.value as SegmentSpec['background'] })} className={box}>
                <option value="light">Claro</option>
                <option value="dark">Oscuro</option>
              </select>
            </label>
            <button type="button" onClick={() => setSegments((rows) => rows.filter((_, n) => n !== i))} className="self-end pb-2 text-left font-mono text-xs text-muted hover:text-primary">
              Quitar tramo
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            const last = segments[segments.length - 1]
            const startSec = Math.min(Math.max(0, total - 3), last ? last.endSec : 0)
            setSegments((rows) => [...rows, { startSec, endSec: Math.min(total, startSec + 5), mode: 'window', background: 'light' }])
          }}
          className="border border-line px-3 py-2 font-mono text-xs hover:border-muted"
        >
          Añadir tramo
        </button>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="border border-line px-5 py-3 text-sm hover:border-muted">
          Guardar cambios
        </button>
        <button type="submit" formAction={`/api/videos/${videoId}/approve?gate=overlays`} className="bg-primary px-5 py-3 text-sm font-semibold text-white">
          Aprobar y renderizar
        </button>
      </div>
    </form>
  )
}
