'use client'

import { useMemo, useState } from 'react'
import {
  formatDurationLabel,
  includedTourPhotos,
  REAL_ESTATE_MAX_TOUR_PHOTOS,
  REAL_ESTATE_ZONES,
  realEstateTourDurationSec,
  type RealEstateDraft,
} from '@agc/shared/client'

type PhotoRow = RealEstateDraft['photos'][number]

const KNOWN_ZONES = new Set<string>(REAL_ESTATE_ZONES.map((zone) => zone.key))
const zoneOf = (photo: PhotoRow) => (KNOWN_ZONES.has(photo.zone) ? photo.zone : 'other')

export function PhotoOrderForm({
  videoId,
  draft,
  bumper,
  levels,
}: {
  videoId: string
  draft: RealEstateDraft
  bumper?: string
  /** Niveles de la ficha: con "1" no se ofrece planta alta. */
  levels?: string
}) {
  const [photos, setPhotos] = useState<PhotoRow[]>(() =>
    [...draft.photos].sort((a, b) => a.order - b.order),
  )
  const [dragId, setDragId] = useState<string | null>(null)
  const [overKey, setOverKey] = useState<string | null>(null)
  const zones = useMemo(
    () => REAL_ESTATE_ZONES.filter((zone) => !(levels?.trim() === '1' && zone.key === 'upper')),
    [levels],
  )
  const grouped = useMemo(
    () =>
      REAL_ESTATE_ZONES.map((zone) => ({
        ...zone,
        photos: photos.filter((photo) => zoneOf(photo) === zone.key),
      })),
    [photos],
  )
  // Orden real del recorrido: zona narrativa y, dentro de ella, el orden de la lista.
  const ordered = useMemo(() => grouped.flatMap((zone) => zone.photos), [grouped])
  const described = photos.some((photo) => photo.included !== false && photo.visionNotes.trim())
  const included = useMemo(() => includedTourPhotos(ordered.map((p, order) => ({ ...p, order }))), [ordered])
  const durationSec = realEstateTourDurationSec(included.length, bumper)
  const overMax = included.length > REAL_ESTATE_MAX_TOUR_PHOTOS
  const indexById = new Map(ordered.map((photo, i) => [photo.uploadId, i]))

  function placeBefore(id: string, targetId: string | null, zone: string) {
    setPhotos((current) => {
      const moving = current.find((photo) => photo.uploadId === id)
      if (!moving || id === targetId) return current
      const rest = current.filter((photo) => photo.uploadId !== id)
      const moved = { ...moving, zone: zone as PhotoRow['zone'] }
      const at = targetId ? rest.findIndex((photo) => photo.uploadId === targetId) : -1
      if (at < 0) return [...rest, moved]
      rest.splice(at, 0, moved)
      return rest
    })
  }

  function move(id: string, delta: number) {
    const photo = ordered.find((row) => row.uploadId === id)
    if (!photo) return
    const siblings = grouped.find((zone) => zone.key === zoneOf(photo))!.photos
    const at = siblings.findIndex((row) => row.uploadId === id)
    const neighbor = siblings[at + delta]
    if (!neighbor) return
    if (delta < 0) placeBefore(id, neighbor.uploadId, zoneOf(photo))
    else {
      const after = siblings[at + delta + 1]
      placeBefore(id, after ? after.uploadId : null, zoneOf(photo))
    }
  }

  function patch(id: string, partial: Partial<PhotoRow>) {
    setPhotos((current) => current.map((photo) => (photo.uploadId === id ? { ...photo, ...partial } : photo)))
  }

  function endDrag() {
    setDragId(null)
    setOverKey(null)
  }

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-6">
      <input type="hidden" name="gate" value="photo_order" />
      <input type="hidden" name="photo_count" value={ordered.length} />

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          1 · {described ? 'Descripción' : 'Elenco'}
        </p>
        <h2 className="mt-3 text-lg font-semibold text-balance">
          {described ? 'Foto y lo que se ve' : 'Curá el recorrido'}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Arrastrá cada foto a su zona de la casa (fachada, planta baja, planta alta…). El recorrido
          sigue ese orden y el guion cuenta la casa en esa secuencia. Dentro de cada zona, el orden
          es el de la lista.{' '}
          {described
            ? 'Corregí la descripción si la IA se equivocó. Con una foto de cada tipo de recámara y baño basta.'
            : 'La IA describe después, sobre este elenco.'}
        </p>
        <p className={`mt-3 font-mono text-xs ${overMax ? 'text-primary' : 'text-muted'}`}>
          {included.length} en el recorrido
          {included.length ? ` · ${formatDurationLabel(durationSec)}` : ''}
          {overMax ? ` · máximo ${REAL_ESTATE_MAX_TOUR_PHOTOS}` : ''}
          {' · '}
          {photos.length - included.length} fuera
        </p>

        <div className="mt-6 space-y-4">
          {grouped.map((zone) => {
            const hidden = !zones.some((row) => row.key === zone.key)
            if (hidden && !zone.photos.length) return null
            const over = overKey === `zone:${zone.key}`
            return (
              <div
                key={zone.key}
                onDragOver={(event) => {
                  if (!dragId) return
                  event.preventDefault()
                  setOverKey(`zone:${zone.key}`)
                }}
                onDrop={(event) => {
                  if (!dragId) return
                  event.preventDefault()
                  placeBefore(dragId, null, zone.key)
                  endDrag()
                }}
                className={`border ${over ? 'border-accent' : 'border-line'}`}
              >
                <p className="flex items-baseline justify-between border-b border-line bg-surface px-4 py-2 font-mono text-xs">
                  <span className="text-accent uppercase">{zone.label}</span>
                  <span className="text-muted">{zone.photos.length}</span>
                </p>
                {zone.photos.length ? (
                  <ol className="divide-y divide-line">
                    {zone.photos.map((photo, n) => {
                      const index = indexById.get(photo.uploadId)!
                      const inTour = photo.included !== false
                      const target = overKey === `card:${photo.uploadId}`
                      return (
                        <li
                          key={photo.uploadId}
                          draggable
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move'
                            setDragId(photo.uploadId)
                          }}
                          onDragEnd={endDrag}
                          onDragOver={(event) => {
                            if (!dragId) return
                            event.preventDefault()
                            event.stopPropagation()
                            setOverKey(`card:${photo.uploadId}`)
                          }}
                          onDrop={(event) => {
                            if (!dragId) return
                            event.preventDefault()
                            event.stopPropagation()
                            placeBefore(dragId, photo.uploadId, zone.key)
                            endDrag()
                          }}
                          className={`grid cursor-grab gap-4 p-4 sm:grid-cols-[140px_1fr] ${inTour ? 'bg-bg' : 'bg-surface opacity-60'} ${dragId === photo.uploadId ? 'opacity-40' : ''} ${target ? 'border-t-2 border-t-accent' : ''}`}
                        >
                          <input type="hidden" name={`photo_${index}_uploadId`} value={photo.uploadId} />
                          <input type="hidden" name={`photo_${index}_order`} value={index} />
                          <input type="hidden" name={`photo_${index}_included`} value={inTour ? '1' : '0'} />
                          <input type="hidden" name={`photo_${index}_zone`} value={zoneOf(photo)} />
                          <figure className="space-y-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/uploads/${photo.uploadId}/file?thumb=400x400`}
                              alt={photo.label || `Foto ${index + 1}`}
                              draggable={false}
                              className="aspect-square w-full border border-line object-cover"
                            />
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => move(photo.uploadId, -1)}
                                disabled={n === 0}
                                className="flex-1 border border-line px-2 py-1 font-mono text-[10px] hover:border-muted disabled:opacity-30"
                              >
                                Subir
                              </button>
                              <button
                                type="button"
                                onClick={() => move(photo.uploadId, 1)}
                                disabled={n === zone.photos.length - 1}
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
                                  onChange={(event) => patch(photo.uploadId, { included: event.target.checked })}
                                />
                                En el recorrido
                              </label>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <label className="block">
                                <span className="font-mono text-[10px] text-muted">Espacio</span>
                                <input
                                  name={`photo_${index}_label`}
                                  value={photo.label}
                                  onChange={(event) => patch(photo.uploadId, { label: event.target.value })}
                                  maxLength={60}
                                  placeholder="Cocina, fachada, recámara…"
                                  className="mt-1 w-full border border-line bg-surface px-2 py-1.5 text-sm"
                                />
                              </label>
                              <label className="block">
                                <span className="font-mono text-[10px] text-muted">Zona</span>
                                <select
                                  value={zoneOf(photo)}
                                  onChange={(event) =>
                                    placeBefore(photo.uploadId, null, event.target.value)
                                  }
                                  className="mt-1 w-full border border-line bg-surface px-2 py-1.5 text-sm"
                                >
                                  {REAL_ESTATE_ZONES.map((row) => (
                                    <option key={row.key} value={row.key}>
                                      {row.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            {described ? (
                              <label className="block">
                                <span className="font-mono text-[10px] text-muted">Qué se ve</span>
                                <textarea
                                  name={`photo_${index}_visionNotes`}
                                  value={photo.visionNotes}
                                  onChange={(event) => patch(photo.uploadId, { visionNotes: event.target.value })}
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
                ) : (
                  <p className="px-4 py-5 text-center text-xs text-muted">Soltá fotos acá</p>
                )}
              </div>
            )
          })}
        </div>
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
