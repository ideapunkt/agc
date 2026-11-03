import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cameraMove, cameraPose } from './motion'

test('cada escena consecutiva mira a un punto distinto y alterna entrar/salir', () => {
  const moves = [0, 1, 2, 3, 4, 5].map((i) => cameraMove(i))
  assert.equal(new Set(moves.map((m) => `${m.originX},${m.originY}`)).size, 6)
  assert.deepEqual(moves.map((m) => m.zoomIn), [true, false, true, false, true, false])
  assert.deepEqual(cameraMove(3), cameraMove(3))
})

test('el punto focal queda lejos de los bordes y la velocidad varía', () => {
  const moves = Array.from({ length: 40 }, (_, i) => cameraMove(i))
  for (const m of moves) {
    assert.ok(m.originX >= 35 && m.originX <= 65 && m.originY >= 35 && m.originY <= 65)
  }
  assert.ok(new Set(moves.map((m) => m.speed)).size >= 4)
})

test('la pose nunca baja de escala 1 y el desplazamiento nace del zoom', () => {
  for (let i = 0; i < 12; i++) {
    const move = cameraMove(i)
    for (const p of [0, 0.5, 1]) {
      const pose = cameraPose(move, p, 0.1)
      assert.ok(pose.scale >= 1)
      assert.ok(Math.abs(pose.x) <= 2 && Math.abs(pose.y) <= 2)
    }
  }
  const still = cameraPose({ ...cameraMove(0), zoomIn: true }, 0, 0.1)
  assert.equal(still.scale, 1)
  assert.equal(still.x, 0)
})
