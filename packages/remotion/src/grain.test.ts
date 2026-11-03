import assert from 'node:assert/strict'
import { test } from 'node:test'
import { grainShift, vignetteAmount } from './layers/Grain'

test('el grano cambia de posición cada 2 fotogramas y repite en bucle', () => {
  assert.deepEqual(grainShift(0), grainShift(1))
  assert.notDeepEqual(grainShift(1), grainShift(2))
  assert.deepEqual(grainShift(0), grainShift(12))
  assert.deepEqual(grainShift(-5), grainShift(0))
})

test('la viñeta fija no se mueve y la que respira oscila ±20 % en torno a la base', () => {
  assert.equal(vignetteAmount(0.4, 37), 0.4)
  assert.equal(vignetteAmount(0, 10, true), 0)
  const values = Array.from({ length: 121 }, (_, f) => vignetteAmount(0.4, f, true))
  assert.ok(Math.max(...values) <= 0.4 * 1.2 + 1e-9 && Math.max(...values) > 0.4 * 1.19)
  assert.ok(Math.min(...values) >= 0.4 * 0.8 - 1e-9 && Math.min(...values) < 0.4 * 0.81)
  assert.ok(Math.abs(vignetteAmount(0.4, 0, true) - 0.4) < 1e-9)
})
