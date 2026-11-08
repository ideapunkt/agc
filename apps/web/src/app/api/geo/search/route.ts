import { NextResponse } from 'next/server'
import { requireAccount } from '@/server/auth'
import { env } from '@/server/env'

/** Autocompletar de direcciones (Mapbox Geocoding v6). El token no sale del servidor. */
export async function GET(req: Request) {
  await requireAccount()
  const q = new URL(req.url).searchParams.get('q')?.trim() || ''
  const token = env('MAPBOX_API_KEY')
  if (!token) return NextResponse.json({ error: 'Falta MAPBOX_API_KEY' }, { status: 503 })
  if (q.length < 3) return NextResponse.json({ results: [] })
  const url = new URL('https://api.mapbox.com/search/geocode/v6/forward')
  url.searchParams.set('q', q.slice(0, 200))
  url.searchParams.set('autocomplete', 'true')
  url.searchParams.set('limit', '5')
  url.searchParams.set('language', 'es')
  url.searchParams.set('access_token', token)
  const res = await fetch(url)
  if (!res.ok) return NextResponse.json({ error: 'Mapbox no respondió' }, { status: 502 })
  const data = (await res.json()) as {
    features?: { properties?: { full_address?: string; name?: string }; geometry?: { coordinates?: [number, number] } }[]
  }
  const results = (data.features || [])
    .map((f) => ({
      label: f.properties?.full_address || f.properties?.name || '',
      lng: f.geometry?.coordinates?.[0],
      lat: f.geometry?.coordinates?.[1],
    }))
    .filter((row) => row.label && typeof row.lat === 'number' && typeof row.lng === 'number')
  return NextResponse.json({ results })
}
