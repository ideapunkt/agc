import type { RealEstateDraft } from './schemas'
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
