import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxOverlays, sanitizePlannedOverlays, transcriptLines } from './pipeline/plan-overlays.js'

const w = (text: string, startSec: number, endSec: number) => ({ text, startSec, endSec })

test('la transcripción se corta en pausas y finales de frase, con tiempos', () => {
  const lines = transcriptLines([
    w('Hola', 0, 0.4),
    w('a', 0.4, 0.6),
    w('todos.', 0.6, 1.1),
    w('Hoy', 1.2, 1.5),
    w('hablamos', 1.5, 2),
    w('de', 3, 3.1),
    w('costos', 3.1, 3.6),
  ])
  assert.deepEqual(lines, ['[0:00.0–0:01.1] Hola a todos.', '[0:01.2–0:02.0] Hoy hablamos', '[0:03.0–0:03.6] de costos'])
  assert.deepEqual(transcriptLines([]), [])
})

test('los overlays planificados pasan por el saneado de cada tipo', () => {
  const out = sanitizePlannedOverlays(
    [
      { startSec: 2, endSec: 5, type: 'stat', label: 'Costo', anchor: 'top', data: { value: 3.3, prefix: '$', caption: 'Costo por mes' } },
      { startSec: 6, endSec: 9, type: 'list', anchor: 'raro', data: { heading: 'Pasos', items: ['Uno', 'Dos', 'Tres'] } },
    ],
    20,
  )
  assert.equal(out.length, 2)
  assert.equal(out[0]!.anchor, 'top')
  assert.equal(out[1]!.anchor, 'middle')
  assert.equal(out[0]!.data.value, 3.3)
})

test('un tipo sin datos suficientes se descarta en vez de volverse un título', () => {
  const out = sanitizePlannedOverlays(
    [
      { startSec: 1, endSec: 4, type: 'stat', data: {} },
      { startSec: 5, endSec: 8, type: 'split', data: {} },
      { startSec: 9, endSec: 12, type: 'nada', data: {} },
      'basura',
    ],
    20,
  )
  assert.deepEqual(out, [])
  assert.deepEqual(sanitizePlannedOverlays('no es lista', 20), [])
})

test('el tope de gráficos es uno cada cuatro segundos', () => {
  assert.equal(maxOverlays(36), 9)
  assert.equal(maxOverlays(2), 1)
})
