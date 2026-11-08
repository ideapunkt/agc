import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  AREA_MAP_SIZE,
  areaMapHalfExtent,
  distanceM,
  fitZoom,
  type AreaDraft,
  type PropertyInput,
} from '@agc/shared'
import { chatJson } from './openrouter.js'

const MAX_RADIUS_M = 3000
const MAX_POIS = 6

/** Categorías de Mapbox Search Box que le importan a quien compra una casa. */
const CATEGORIES: { id: string; label: string }[] = [
  { id: 'school', label: 'Colegio' },
  { id: 'university', label: 'Universidad' },
  { id: 'hospital', label: 'Hospital' },
  { id: 'park', label: 'Parque' },
  { id: 'supermarket', label: 'Supermercado' },
  { id: 'shopping_mall', label: 'Centro comercial' },
  { id: 'train_station', label: 'Transporte' },
  { id: 'bus_station', label: 'Transporte' },
  { id: 'restaurant', label: 'Restaurante' },
  { id: 'gym', label: 'Gimnasio' },
]

type Candidate = { name: string; category: string; lat: number; lng: number; distanceM: number }
type Point = { lat: number; lng: number }

export function propertyPoint(property: PropertyInput): Point | null {
  const lat = Number(property.lat)
  const lng = Number(property.lng)
  if (!property.lat || !property.lng) return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  }
}

async function fetchCandidates(origin: Point, token: string): Promise<Candidate[]> {
  const rows = await Promise.all(
    CATEGORIES.map(async (category) => {
      const url =
        `https://api.mapbox.com/search/searchbox/v1/category/${category.id}` +
        `?proximity=${origin.lng},${origin.lat}&limit=6&language=es&access_token=${token}`
      const data = await fetchJson<{
        features?: {
          properties?: { name?: string }
          geometry?: { coordinates?: [number, number] }
        }[]
      }>(url)
      return (data?.features || []).flatMap((feature): Candidate[] => {
        const coords = feature.geometry?.coordinates
        const name = feature.properties?.name?.trim()
        if (!coords || !name) return []
        const point = { lat: coords[1], lng: coords[0] }
        const meters = distanceM(origin, point)
        return meters <= MAX_RADIUS_M ? [{ name, category: category.label, ...point, distanceM: meters }] : []
      })
    }),
  )
  // Una misma parada o lugar puede salir en dos categorías.
  const seen = new Set<string>()
  return rows.flat().filter((row) => {
    const key = `${row.name.toLowerCase()}|${row.lat.toFixed(4)}|${row.lng.toFixed(4)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** La IA descarta ruido (estacionamientos, cajeros, tiendas sueltas) y deja lo que vende la zona. */
async function pickRelevant(candidates: Candidate[], property: PropertyInput): Promise<Candidate[]> {
  if (candidates.length <= 3) return candidates
  const list = candidates
    .map((row, i) => `${i}. ${row.name} · ${row.category} · ${Math.round(row.distanceM)} m`)
    .join('\n')
  const parsed = await chatJson<{ picks?: number[] }>({
    temperature: 0.2,
    prompt: `Eres asesor inmobiliario. Propiedad en ${property.location}.
Estos son lugares cercanos (nombre · categoría · distancia). Elige hasta ${MAX_POIS} que más le importen a alguien que compra o renta casa aquí.

Reglas:
- Descarta ruido: estacionamientos, cajeros, bancos sueltos, puestos, tiendas pequeñas, negocios sin nombre reconocible, paradas sin nombre claro, lugares cuya categoría no cuadre con su nombre.
- Varía las categorías: educación, salud, áreas verdes, compras, transporte, ocio. No repitas el mismo tipo salvo que sea muy relevante.
- Prefiere lugares conocidos y cercanos.

Lugares:
${list}

Responde SOLO JSON: { "picks": [índices de la lista] }`,
  }).catch(() => ({ picks: [] as number[] }))
  const picked = (parsed.picks || [])
    .map((index) => candidates[Number(index)])
    .filter((row): row is Candidate => Boolean(row))
  const unique = [...new Set(picked)].slice(0, MAX_POIS)
  return unique.length ? unique : candidates.sort((a, b) => a.distanceM - b.distanceM).slice(0, MAX_POIS)
}

/** Minutos reales con la Matrix API; si falla, estimación por distancia. */
async function travelMinutes(
  origin: Point,
  places: Candidate[],
  token: string,
  profile: 'walking' | 'driving',
): Promise<number[]> {
  const coords = [origin, ...places].map((p) => `${p.lng},${p.lat}`).join(';')
  const data = await fetchJson<{ durations?: (number | null)[][] }>(
    `https://api.mapbox.com/directions-matrix/v1/mapbox/${profile}/${coords}?sources=0&annotations=duration&access_token=${token}`,
  )
  const row = data?.durations?.[0]
  const speedMs = profile === 'walking' ? 1.3 : 7
  return places.map((place, i) => {
    const sec = row?.[i + 1]
    return Math.max(1, Math.round((typeof sec === 'number' ? sec : (place.distanceM * 1.3) / speedMs) / 60))
  })
}

async function writeNarration(pois: AreaDraft['pois'], property: PropertyInput, language: string) {
  const lines = pois
    .map((poi) => `- ${poi.name} (${poi.category}): ${poi.minutes} min ${poi.mode === 'walk' ? 'a pie' : 'en auto'}`)
    .join('\n')
  const parsed = await chatJson<{ narration?: string }>({
    temperature: 0.5,
    prompt: `Eres copywriter inmobiliario. Escribe la locución de la escena "la zona" de un video de la propiedad en ${property.location}, en ${language}.

Lugares cercanos reales (usa SOLO estos y estos tiempos; no inventes nada):
${lines}

Reglas:
- 28 a 40 palabras, 2 o 3 frases, tono cálido y concreto.
- Menciona 3 o 4 lugares con su tiempo, agrupados con naturalidad (por ejemplo educación y áreas verdes juntas). No enumeres todos.
- Sin precios ni superficies. No digas "a X metros"; usa minutos.

Responde SOLO JSON: { "narration": string }`,
  }).catch(() => ({ narration: '' }))
  return String(parsed.narration || '').trim()
}

/** Puntos de interés cercanos a la propiedad con tiempos de traslado y locución. null si no hay datos. */
export async function analyzeArea(
  property: PropertyInput,
  language: string,
): Promise<AreaDraft | null> {
  const origin = propertyPoint(property)
  const token = process.env.MAPBOX_API_KEY || ''
  if (!origin || !token) return null
  const candidates = await fetchCandidates(origin, token)
  if (candidates.length < 2) return null
  const chosen = await pickRelevant(candidates, property)
  const [walking, driving] = await Promise.all([
    travelMinutes(origin, chosen, token, 'walking'),
    travelMinutes(origin, chosen, token, 'driving'),
  ])
  const pois: AreaDraft['pois'] = chosen
    .map((place, i) => {
      const walk = walking[i]!
      const mode: 'walk' | 'drive' = walk <= 12 ? 'walk' : 'drive'
      return {
        name: place.name.slice(0, 60),
        category: place.category,
        lat: place.lat,
        lng: place.lng,
        distanceM: Math.round(place.distanceM),
        minutes: mode === 'walk' ? walk : driving[i]!,
        mode,
      }
    })
    .sort((a, b) => a.distanceM - b.distanceM)
  const narration = await writeNarration(pois, property, language)
  return { lat: origin.lat, lng: origin.lng, pois, narration }
}

export const AREA_MAP_FILE = 'area-map.jpg'

/** Zoom que deja ver la propiedad y todos los puntos en esa orientación. */
export function areaMapZoom(area: AreaDraft, orientation: 'horizontal' | 'vertical') {
  return fitZoom({ lat: area.lat, lng: area.lng }, area.pois, areaMapHalfExtent(orientation), { min: 11, max: 16 })
}

/** Descarga el mapa estático (claro por defecto) centrado en la propiedad. */
export async function downloadAreaMap(opts: {
  area: AreaDraft
  zoom: number
  publicDir: string
  tone?: 'light' | 'dark'
}): Promise<string> {
  const token = process.env.MAPBOX_API_KEY || ''
  const center = { lat: opts.area.lat, lng: opts.area.lng }
  const zoom = opts.zoom
  const url =
    `https://api.mapbox.com/styles/v1/mapbox/${opts.tone === 'dark' ? 'dark-v11' : 'light-v11'}/static/${center.lng},${center.lat},${zoom}` +
    `/${AREA_MAP_SIZE}x${AREA_MAP_SIZE}@2x?logo=false&attribution=false&access_token=${token}`
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`Mapbox Static Images respondió ${res.status}`)
  await writeFile(join(opts.publicDir, AREA_MAP_FILE), Buffer.from(await res.arrayBuffer()))
  return AREA_MAP_FILE
}
