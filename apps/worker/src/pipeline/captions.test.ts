import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scaleSpan } from './assemble.js'
import { groupCaptions } from './tts.js'

const words = Array.from({ length: 10 }, (_, i) => ({ text: `w${i}`, startMs: i * 300, endMs: i * 300 + 250 }))

test('groupCaptions agrupa de 8 en 8 y conserva el tiempo de cada palabra', () => {
  const cues = groupCaptions(words)
  assert.equal(cues.length, 2)
  assert.equal(cues[0]!.words!.length, 8)
  assert.equal(cues[0]!.text, 'w0 w1 w2 w3 w4 w5 w6 w7')
  assert.equal(cues[0]!.startMs, 0)
  assert.equal(cues[0]!.endMs, 7 * 300 + 250)
  assert.deepEqual(cues[1]!.words!.map((w) => w.text), ['w8', 'w9'])
})

test('groupCaptions sin palabras no devuelve cues', () => {
  assert.deepEqual(groupCaptions([]), [])
})

test('scaleSpan reescala, respeta el máximo y deja al menos 40 ms', () => {
  assert.deepEqual(scaleSpan({ startMs: 1000, endMs: 2000 }, 0.5, 10_000), { startMs: 500, endMs: 1000 })
  assert.deepEqual(scaleSpan({ startMs: 9000, endMs: 9500 }, 1, 9200), { startMs: 9000, endMs: 9200 })
  const tiny = scaleSpan({ startMs: 1000, endMs: 1010 }, 0.5, 10_000)
  assert.equal(tiny.endMs - tiny.startMs, 40)
})
