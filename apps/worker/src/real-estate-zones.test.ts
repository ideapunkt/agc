import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sortPhotosByZone, tourZoneOutline } from '@agc/shared'

const photo = (id: string, zone: string, order: number) => ({ id, zone, order })

test('el recorrido se ordena por zona narrativa y conserva el orden dentro de cada zona', () => {
  const sorted = sortPhotosByZone([
    photo('recamara', 'upper', 0),
    photo('sala', 'ground', 1),
    photo('fachada', 'exterior', 2),
    photo('cocina', 'ground', 3),
    photo('sinzona', 'other', 4),
    photo('alberca', 'amenities', 5),
  ])
  assert.deepEqual(
    sorted.map((row) => row.id),
    ['fachada', 'sala', 'cocina', 'recamara', 'alberca', 'sinzona'],
  )
  assert.deepEqual(
    sorted.map((row) => row.order),
    [0, 1, 2, 3, 4, 5],
  )
})

test('el esquema del recorrido resume rangos por zona y omite las fotos sin zona', () => {
  assert.equal(
    tourZoneOutline([
      { zone: 'exterior' },
      { zone: 'ground' },
      { zone: 'ground' },
      { zone: 'upper' },
      { zone: 'other' },
    ]),
    'Exterior y fachada: 1 · Planta baja: 2–3 · Planta alta: 4',
  )
  assert.equal(tourZoneOutline([{ zone: 'other' }]), '')
})

import { fitZoom, offsetPx, areaMapHalfExtent } from '@agc/shared'

test('el zoom del mapa deja todos los puntos dentro del área visible de cada orientación', () => {
  const center = { lat: 19.423, lng: -99.207 }
  const far = { lat: 19.428, lng: -99.2 }
  for (const orientation of ['vertical', 'horizontal'] as const) {
    const half = areaMapHalfExtent(orientation)
    const zoom = fitZoom(center, [far], half)
    const { dx, dy } = offsetPx(center, far, zoom)
    assert.ok(Math.abs(dx) <= half.x && Math.abs(dy) <= half.y)
    // Un zoom más cerca ya no cabría (salvo que estemos en el tope).
    if (zoom < 17) {
      const next = offsetPx(center, far, zoom + 1)
      assert.ok(Math.abs(next.dx) > half.x || Math.abs(next.dy) > half.y)
    }
  }
})

test('un punto idéntico al centro no desplaza el marcador', () => {
  const c = { lat: 19.4, lng: -99.1 }
  const { dx, dy } = offsetPx(c, c, 14)
  assert.equal(dx, 0)
  assert.equal(dy, 0)
})
