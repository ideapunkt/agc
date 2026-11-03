import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeOverlays, overlaysToFrames } from '@agc/shared'

const stat = (startSec: number, endSec: number, extra: object = {}) => ({
  startSec,
  endSec,
  type: 'stat',
  data: { value: 5 },
  ...extra,
})

test('descarta lo inválido y los tipos que no admiten overlay', () => {
  const out = normalizeOverlays(
    [stat(1, 3), { startSec: 'x' }, stat(4, 6, { type: 'split' }), stat(4, 6, { type: 'cta' }), null, stat(7, 9, { type: 'nada' })],
    30,
  )
  assert.equal(out.length, 1)
  assert.equal(out[0]!.anchor, 'middle')
})

test('recorta al largo del video y exige una duración mínima', () => {
  const out = normalizeOverlays([stat(8, 20), stat(9.5, 10), stat(40, 50)], 10)
  assert.deepEqual(out.map((o) => [o.startSec, o.endSec]), [[8, 10]])
})

test('dos overlays en la misma zona no se pisan; en zonas distintas sí pueden coincidir', () => {
  const out = normalizeOverlays(
    [stat(2, 6), stat(4, 9), stat(3, 5, { anchor: 'top' })],
    20,
  )
  const middle = out.filter((o) => o.anchor === 'middle')
  assert.deepEqual(middle.map((o) => [o.startSec, o.endSec]), [[2, 6], [6, 9]])
  assert.equal(out.filter((o) => o.anchor === 'top').length, 1)
})

test('sin lista o con duración nula devuelve vacío y convierte a fotogramas', () => {
  assert.deepEqual(normalizeOverlays('hola', 10), [])
  assert.deepEqual(normalizeOverlays([stat(0, 2)], 0), [])
  const frames = overlaysToFrames(normalizeOverlays([stat(1, 2.5)], 10), 24)
  assert.deepEqual([frames[0]!.startFrame, frames[0]!.endFrame], [24, 60])
})
