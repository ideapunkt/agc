import assert from 'node:assert/strict'
import { test } from 'node:test'
import { diffRgb, isRegression } from './compare.js'

const solid = (n: number, v: number) => Buffer.alloc(n * 3, v)

test('imágenes iguales no tienen diferencia', () => {
  const diff = diffRgb(solid(100, 40), solid(100, 40))
  assert.deepEqual(diff, { mean: 0, changed: 0 })
  assert.equal(isRegression(diff), false)
})

test('el ruido pequeño de compresión no cuenta como regresión', () => {
  const a = solid(1000, 100)
  const b = Buffer.from(a)
  for (let i = 0; i < b.length; i += 200) b[i] = 101
  assert.equal(isRegression(diffRgb(a, b)), false)
})

test('un bloque de píxeles que cambia de color sí es regresión', () => {
  const a = solid(1000, 20)
  const b = Buffer.from(a)
  for (let i = 0; i < 30 * 3; i++) b[i] = 220
  const diff = diffRgb(a, b)
  assert.ok(diff.changed > 0.02)
  assert.equal(isRegression(diff), true)
})

test('tamaños distintos fallan con un error claro', () => {
  assert.throws(() => diffRgb(solid(10, 0), solid(11, 0)), /mismo tamaño/)
})
