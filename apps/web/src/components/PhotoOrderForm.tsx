'use client'

import { useMemo, useState } from 'react'
import {
  formatDurationLabel,
  includedTourPhotos,
  REAL_ESTATE_MAX_TOUR_PHOTOS,
  realEstateTourDurationSec,
  type RealEstateDraft,
} from '@agc/shared/client'

type PhotoRow = RealEstateDraft['photos'][number]

export function PhotoOrderForm({
  videoId,
  draft,
  bumper,
}: {
  videoId: string
  draft: RealEstateDraft
  bumper?: string
}) {
  const [photos, setPhotos] = useState<PhotoRow[]>(() =>
    [...draft.photos].sort((a, b) => a.order - b.order),
  )
  const described = photos.some((photo) => photo.included !== false && photo.visionNotes.trim())
  const included = useMemo(() => includedTourPhotos(photos), [photos])
  const durationSec = realEstateTourDurationSec(included.length, bumper)
  const overMax = included.length > REAL_ESTATE_MAX_TOUR_PHOTOS

  function move(index: number, delta: number) {
    const next = index + delta
    if (next < 0 || next >= photos.length) return
    setPhotos((current) => {
      const copy = [...current]
      const [row] = copy.splice(index, 1)
      copy.splice(next, 0, row!)
      return copy.map((photo, order) => ({ ...photo, order }))
    })
  }

  function patch(index: number, partial: Partial<PhotoRow>) {
    setPhotos((current) => current.map((photo, i) => (i === index ? { ...photo, ...partial } : photo)))
  }

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-6">
      <input type="hidden" name="gate" value="photo_order" />
      <input type="hidden" name="photo_count" value={photos.length} />

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          1 · {described ? 'Descripción' : 'Elenco'}
        </p>
        <h2 className="mt-3 text-lg font-semibold text-balance">
          {described ? 'Foto y lo que se ve' : 'Curá el recorrido'}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {described
            ? 'Corregí la descripción si la IA se equivocó. Reordená o sacá fotos. Recámaras y baños no tienen que entrar todos: con una de cada tipo basta.'
            : 'El orden de carga es el de partida. Subí y bajá, sacá las que no aporten. La IA describe después, sobre este elenco.'}
        </p>
        <p className={`mt-3 font-mono text-xs ${overMax ? 'text-primary' : 'text-muted'}`}>
          {included.length} en el recorrido
          {included.length ? ` · ${formatDurationLabel(durationSec)}` : ''}
          {overMax ? ` · máximo ${REAL_ESTATE_MAX_TOUR_PHOTOS}` : ''}
          {' · '}
          {photos.length - included.length} fuera
        </p>

        <ol className="mt-6 divide-y divide-line border border-line">
          {photos.map((photo, index) => {
            const inTour = photo.included !== false
            return (
              <li
                key={photo.uploadId}
                className={`grid gap-4 p-4 sm:grid-cols-[140px_1fr] ${inTour ? 'bg-bg' : 'bg-surface opacity-60'}`}
              >
                <input type="hidden" name={`photo_${index}_uploadId`} value={photo.uploadId} />
                <input type="hidden" name={`photo_${index}_order`} value={index} />
                <input type="hidden" name={`photo_${index}_included`} value={inTour ? '1' : '0'} />
                <figure className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/uploads/${photo.uploadId}/file?thumb=400x400`}
                    alt={photo.label || `Foto ${index + 1}`}
                    className="aspect-square w-full border border-line object-cover"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      className="flex-1 border border-line px-2 py-1 font-mono text-[10px] hover:border-muted disabled:opacity-30"
                    >
                      Subir
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === photos.length - 1}
                      className="flex-1 border border-line px-2 py-1 font-mono text-[10px] hover:border-muted disabled:opacity-30"
                    >
                      Bajar
                    </button>
                  </div>
                </figure>
                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-xs text-accent">{index + 1}</p>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={inTour}
                        onChange={(event) => patch(index, { included: event.target.checked })}
                      />
                      En el recorrido
                    </label>
                  </div>
                  <label className="block">
                    <span className="font-mono text-[10px] text-muted">Espacio</span>
                    <input
                      name={`photo_${index}_label`}
                      value={photo.label}
                      onChange={(event) => patch(index, { label: event.target.value })}
                      maxLength={60}
                      placeholder="Cocina, fachada, recámara…"
                      className="mt-1 w-full border border-line bg-surface px-2 py-1.5 text-sm"
                    />
                  </label>
                  {described ? (
                    <label className="block">
                      <span className="font-mono text-[10px] text-muted">Qué se ve</span>
                      <textarea
                        name={`photo_${index}_visionNotes`}
                        value={photo.visionNotes}
                        onChange={(event) => patch(index, { visionNotes: event.target.value })}
                        rows={3}
                        maxLength={280}
                        className="mt-1 w-full border border-line bg-surface px-2 py-1.5 text-sm leading-relaxed"
                      />
                    </label>
                  ) : (
                    <input type="hidden" name={`photo_${index}_visionNotes`} value={photo.visionNotes} />
                  )}
                  {photo.redundant && inTour ? (
                    <p className="font-mono text-[11px] text-muted">
                      Parece el mismo espacio que otra foto. Podés sacarla del recorrido.
                    </p>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="border border-line px-5 py-3 text-sm hover:border-muted">
          Guardar elenco
        </button>
        <button
          type="submit"
          formAction={`/api/videos/${videoId}/approve?gate=photo_order`}
          disabled={overMax || !included.length}
          className="bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
        >
          {described ? 'Aprobar fotos y escribir guión' : 'Aprobar elenco y describir fotos'}
        </button>
      </div>
    </form>
  )
}
