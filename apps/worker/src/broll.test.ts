import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BROLL_MIN_WORDS, wantsBroll } from './pipeline/broll.js'

const words = (n: number) => Array.from({ length: n }, (_, i) => `palabra${i}`).join(' ')

test('solo las narraciones largas llevan segundo clip', () => {
  assert.equal(wantsBroll(words(BROLL_MIN_WORDS), true), true)
  assert.equal(wantsBroll(words(BROLL_MIN_WORDS - 1), true), false)
  assert.equal(wantsBroll('', true), false)
})

test('un look sin b-roll nunca lo lleva, por larga que sea la narración', () => {
  assert.equal(wantsBroll(words(60), false), false)
  assert.equal(wantsBroll(words(60), undefined), false)
})

test('las narraciones largas llevan hasta 4 planos', async () => {
  const { brollClipCount } = await import('./pipeline/broll.js')
  assert.equal(brollClipCount(words(BROLL_MIN_WORDS - 1), true), 1)
  assert.equal(brollClipCount(words(BROLL_MIN_WORDS), true), 2)
  assert.equal(brollClipCount(words(BROLL_MIN_WORDS * 2), true), 3)
  assert.equal(brollClipCount(words(BROLL_MIN_WORDS * 9), true), 4)
  assert.equal(brollClipCount(words(60), false), 1)
})
