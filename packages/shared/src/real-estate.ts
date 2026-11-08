import { REAL_ESTATE_ZONE_KEYS, type RealEstateDraft } from './schemas'
import { REAL_ESTATE_MAX_TOUR_PHOTOS } from './duration'

export function includedTourPhotos(photos: RealEstateDraft['photos']) {
  return [...photos]
    .filter((photo) => photo.included !== false)
    .sort((a, b) => a.order - b.order)
}

export function tourNeedsVision(photos: RealEstateDraft['photos']) {
  return includedTourPhotos(photos).some((photo) => !photo.visionNotes.trim())
}

export function assertTourCast(photos: RealEstateDraft['photos']) {
  const included = includedTourPhotos(photos)
  if (!included.length) {
    throw new Error('Dejá al menos una foto en el recorrido.')
  }
  if (included.length > REAL_ESTATE_MAX_TOUR_PHOTOS) {
    throw new Error(
      `El recorrido admite ${REAL_ESTATE_MAX_TOUR_PHOTOS} fotos. Sacá las que no aporten.`,
    )
  }
  return included
}

export type RealEstateZone = (typeof REAL_ESTATE_ZONE_KEYS)[number]

/** Orden narrativo del recorrido: afuera → planta baja → arriba → azotea → amenidades. */
export const REAL_ESTATE_ZONES: { key: RealEstateZone; label: string; narrative: string }[] = [
  { key: 'exterior', label: 'Exterior y fachada', narrative: 'fachada y exteriores' },
  { key: 'ground', label: 'Planta baja', narrative: 'planta baja' },
  { key: 'upper', label: 'Planta alta', narrative: 'planta alta' },
  { key: 'roof', label: 'Azotea / terraza', narrative: 'azotea o terraza' },
  { key: 'amenities', label: 'Amenidades', narrative: 'amenidades' },
  { key: 'other', label: 'Sin zona', narrative: 'otros espacios' },
]

export function zoneLabel(zone?: string) {
  return REAL_ESTATE_ZONES.find((row) => row.key === zone)?.label ?? 'Sin zona'
}

/** Posición narrativa de una zona (para ordenar). Desconocida → al final. */
export function zoneRank(zone?: string) {
  const index = REAL_ESTATE_ZONES.findIndex((row) => row.key === zone)
  return index < 0 ? REAL_ESTATE_ZONES.length : index
}

/** Reordena por zona narrativa conservando el orden relativo dentro de cada zona. */
export function sortPhotosByZone<T extends { zone?: string; order: number }>(photos: T[]): T[] {
  return [...photos]
    .sort((a, b) => zoneRank(a.zone) - zoneRank(b.zone) || a.order - b.order)
    .map((photo, order) => ({ ...photo, order }))
}

/**
 * Estructura del recorrido para el guion: "Exterior y fachada: 1–2 · Planta baja: 3–6".
 * Las fotos 'other' no forman zona.
 */
export function tourZoneOutline(photos: { zone?: string }[]) {
  const runs: { zone: string; from: number; to: number }[] = []
  photos.forEach((photo, i) => {
    const zone = photo.zone || 'other'
    const last = runs[runs.length - 1]
    if (last && last.zone === zone) last.to = i + 1
    else runs.push({ zone, from: i + 1, to: i + 1 })
  })
  return runs
    .filter((run) => run.zone !== 'other')
    .map((run) => `${zoneLabel(run.zone)}: ${run.from === run.to ? run.from : `${run.from}–${run.to}`}`)
    .join(' · ')
}
