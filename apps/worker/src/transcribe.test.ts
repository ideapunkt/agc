import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseScribeWords } from './pipeline/transcribe.js'

test('Scribe: se quedan las palabras con tiempo y se ignoran espacios y eventos', () => {
  const out = parseScribeWords({
    language_code: 'es',
    text: 'Hola mundo',
    words: [
      { text: 'Hola', start: 0.1, end: 0.5, type: 'word' },
      { text: ' ', start: 0.5, end: 0.6, type: 'spacing' },
      { text: '(risas)', start: 0.6, end: 1, type: 'audio_event' },
      { text: 'mundo', start: 1.1, end: 1.0, type: 'word' },
      { text: 'sin tiempo', type: 'word' },
      { text: '', start: 2, end: 3, type: 'word' },
    ],
  })
  assert.equal(out.language, 'es')
  assert.deepEqual(out.words, [
    { text: 'Hola', startSec: 0.1, endSec: 0.5 },
    { text: 'mundo', startSec: 1.1, endSec: 1.1 },
  ])
})

test('Scribe: una respuesta rara da lista vacía en vez de romper', () => {
  assert.deepEqual(parseScribeWords(null).words, [])
  assert.deepEqual(parseScribeWords({ words: 'no' }).words, [])
})
