/** Geometría de mapa (Web Mercator) compartida entre el worker (zoom) y Remotion (posición de marcadores). */

/** Lado lógico de la imagen de Mapbox Static Images que pedimos (se descarga @2x). */
export const AREA_MAP_SIZE = 1280

export type LatLng = { lat: number; lng: number }

/** Píxeles lógicos desde el origen del mundo a ese zoom (teselas de 512 px, como Mapbox GL). */
export function mercatorPx(point: LatLng, zoom: number) {
  const world = 512 * 2 ** zoom
  const sin = Math.sin((point.lat * Math.PI) / 180)
  const clamped = Math.min(0.9999, Math.max(-0.9999, sin))
  return {
    x: ((point.lng + 180) / 360) * world,
    y: (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * world,
  }
}

/** Desplazamiento en px lógicos de `point` respecto a `center`. */
export function offsetPx(center: LatLng, point: LatLng, zoom: number) {
  const a = mercatorPx(center, zoom)
  const b = mercatorPx(point, zoom)
  return { dx: b.x - a.x, dy: b.y - a.y }
}

/**
 * Mayor zoom (entero, entre `min` y `max`) con el que todos los puntos caen dentro de
 * ±halfX / ±halfY píxeles lógicos del centro. Si ni el mínimo alcanza, devuelve el mínimo.
 */
export function fitZoom(
  center: LatLng,
  points: LatLng[],
  half: { x: number; y: number },
  range: { min?: number; max?: number } = {},
) {
  const min = range.min ?? 11
  const max = range.max ?? 17
  for (let zoom = max; zoom >= min; zoom--) {
    const fits = points.every((point) => {
      const { dx, dy } = offsetPx(center, point, zoom)
      return Math.abs(dx) <= half.x && Math.abs(dy) <= half.y
    })
    if (fits) return zoom
  }
  return min
}

/** Distancia en metros (haversine). */
export function distanceM(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

/**
 * Zoom del mapa de zona para cada orientación: píxeles lógicos disponibles a cada lado del pin,
 * con el pin en (50 %, 36 %) en vertical y (31 %, 50 %) en horizontal, y un margen del 15 %.
 */
export function areaMapHalfExtent(orientation: 'horizontal' | 'vertical') {
  // El mapa se muestra escalado a max(ancho, alto) / AREA_MAP_SIZE = 1,5.
  const scale = 1.5
  return orientation === 'vertical'
    ? { x: (1080 * 0.5 * 0.85) / scale, y: (1920 * 0.32 * 0.85) / scale }
    : { x: (1920 * 0.31 * 0.85) / scale, y: (1080 * 0.5 * 0.85) / scale }
}
