'use client'

import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useRef, useState } from 'react'
import type { Map as MapboxMap, Marker } from 'mapbox-gl'

type Suggestion = { label: string; lat: number; lng: number }
type Point = { lat: number; lng: number }

/**
 * Ubicación de la propiedad: autocompletar de dirección + pin que se puede mover.
 * Envía `location` (texto), `lat` y `lng` con el formulario.
 */
export function LocationPicker({
  inputClass,
  labelClass,
}: {
  inputClass: string
  labelClass: string
}) {
  const [text, setText] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [point, setPoint] = useState<Point | null>(null)
  const [token, setToken] = useState('')
  const [picked, setPicked] = useState(false)
  const mapEl = useRef<HTMLDivElement>(null)
  const map = useRef<MapboxMap | null>(null)
  const marker = useRef<Marker | null>(null)

  useEffect(() => {
    fetch('/api/geo/config')
      .then((res) => (res.ok ? res.json() : { token: '' }))
      .then((data: { token?: string }) => setToken(data.token || ''))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (picked || text.trim().length < 3) {
      setSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      fetch(`/api/geo/search?q=${encodeURIComponent(text)}`)
        .then((res) => (res.ok ? res.json() : { results: [] }))
        .then((data: { results?: Suggestion[] }) => setSuggestions(data.results || []))
        .catch(() => setSuggestions([]))
    }, 300)
    return () => clearTimeout(timer)
  }, [text, picked])

  useEffect(() => {
    if (!token || !point || !mapEl.current) return
    let cancelled = false
    void import('mapbox-gl').then((mod) => {
      if (cancelled || !mapEl.current) return
      const mapbox = mod.default
      mapbox.accessToken = token
      if (!map.current) {
        map.current = new mapbox.Map({
          container: mapEl.current,
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [point.lng, point.lat],
          zoom: 16,
        })
        marker.current = new mapbox.Marker({ draggable: true, color: '#c45c26' })
          .setLngLat([point.lng, point.lat])
          .addTo(map.current)
        marker.current.on('dragend', () => {
          const at = marker.current!.getLngLat()
          setPoint({ lat: at.lat, lng: at.lng })
        })
        map.current.on('click', (event) => {
          marker.current!.setLngLat(event.lngLat)
          setPoint({ lat: event.lngLat.lat, lng: event.lngLat.lng })
        })
      } else {
        marker.current?.setLngLat([point.lng, point.lat])
        map.current.easeTo({ center: [point.lng, point.lat] })
      }
    })
    return () => {
      cancelled = true
    }
  }, [token, point])

  useEffect(
    () => () => {
      map.current?.remove()
      map.current = null
    },
    [],
  )

  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className={labelClass}>Ubicación</span>
        <input
          name="location"
          required
          maxLength={200}
          value={text}
          autoComplete="off"
          placeholder="Calle, colonia y ciudad"
          onChange={(event) => {
            setText(event.target.value)
            setPicked(false)
          }}
          className={inputClass}
        />
        {suggestions.length ? (
          <ul className="absolute z-20 mt-1 w-full border border-line bg-bg shadow-lg">
            {suggestions.map((row) => (
              <li key={`${row.lat},${row.lng},${row.label}`}>
                <button
                  type="button"
                  onClick={() => {
                    setText(row.label)
                    setPoint({ lat: row.lat, lng: row.lng })
                    setPicked(true)
                    setSuggestions([])
                  }}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-surface"
                >
                  {row.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </label>
      <input type="hidden" name="lat" value={point ? point.lat.toFixed(6) : ''} />
      <input type="hidden" name="lng" value={point ? point.lng.toFixed(6) : ''} />
      {point ? (
        <div>
          {token ? (
            <div ref={mapEl} className="h-64 w-full border border-line" />
          ) : (
            <p className="text-xs text-muted">Mapa no disponible: falta un token público (pk.) de Mapbox.</p>
          )}
          <p className="mt-1 text-xs text-muted">
            Arrastrá el pin o tocá el mapa para ajustar la ubicación exacta. De ahí sale el análisis de la zona.
          </p>
        </div>
      ) : (
        <p className="text-xs text-muted">
          Elegí una sugerencia para fijar el pin; sin pin el video no incluye análisis de la zona.
        </p>
      )}
    </div>
  )
}
