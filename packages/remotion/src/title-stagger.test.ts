import assert from 'node:assert/strict'
import { test } from 'node:test'
import { titleStagger } from './layers/TitleCard'

test('el escalonado de palabras acota el tiempo total de entrada del título', () => {
  assert.equal(titleStagger(1), 4)
  assert.equal(titleStagger(4), 4)
  assert.equal(titleStagger(8), 2)
  assert.equal(titleStagger(40), 1)
  assert.equal(titleStagger(0), 4)
  for (const n of [2, 5, 8, 12]) assert.ok(titleStagger(n) * (n - 1) <= 16, String(n))
})
