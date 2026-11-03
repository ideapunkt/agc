import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { rewriteMotionScene, type MotionScene } from './script-motion.js'

process.env.OPENROUTER_API_KEY = 'test'
const realFetch = globalThis.fetch
let lastPrompt = ''

function mockModel(reply: unknown, ok = true) {
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    lastPrompt = JSON.parse(init?.body || '{}').messages?.[1]?.content || ''
    return new Response(JSON.stringify({ choices: [{ message: { content: typeof reply === 'string' ? reply : JSON.stringify(reply) } }] }), { status: ok ? 200 : 500 })
  }) as typeof fetch
}
afterEach(() => {
  globalThis.fetch = realFetch
})

const scenes: MotionScene[] = [
  { narration: 'Compra en la costa sin sustos', type: 'title', label: '', data: { title: 'Costa' } },
  { narration: 'Primero revisa la zona y compara precios con calma', type: 'title', label: '', data: { title: 'Zona' } },
  { narration: 'Hablemos de tu casa', type: 'cta', label: '', data: { title: 'Hablemos' } },
]
const base = { prompt: 'Comprar casa en la costa', language: 'es', title: 'Costa', scenes }

test('devuelve la escena reescrita y normalizada', async () => {
  mockModel({ narration: 'Revisa la zona, compara precios y negocia con datos', type: 'list', label: 'Pasos', data: { heading: 'Antes de comprar', items: ['Revisa la zona', 'Compara precios', 'Negocia'] } })
  const result = await rewriteMotionScene({ ...base, index: 1, hint: 'hazla una lista' })
  assert.equal(result?.type, 'list')
  assert.equal((result!.data.items as string[]).length, 3)
  assert.match(lastPrompt, /hazla una lista/)
  assert.match(lastPrompt, /Elige un tipo distinto de "title"/)
})

test('la primera escena debe ser title y la última cta según el prompt', async () => {
  mockModel({ narration: 'x y z', type: 'title', data: { title: 'Hola' } })
  await rewriteMotionScene({ ...base, index: 0 })
  assert.match(lastPrompt, /primera escena: tiene que ser "title"/)
  await rewriteMotionScene({ ...base, index: 2 })
  assert.match(lastPrompt, /última escena: tiene que ser "cta"/)
})

test('si pide un tipo pero los datos no sirven (cae a title) se descarta', async () => {
  mockModel({ narration: 'Una cifra', type: 'stat', data: {} })
  assert.equal(await rewriteMotionScene({ ...base, index: 1 }), null)
})

test('sin respuesta válida o con error del modelo devuelve null', async () => {
  mockModel('esto no es json')
  assert.equal(await rewriteMotionScene({ ...base, index: 1 }), null)
  mockModel({}, false)
  assert.equal(await rewriteMotionScene({ ...base, index: 1 }), null)
})

test('un índice fuera de rango devuelve null', async () => {
  assert.equal(await rewriteMotionScene({ ...base, index: 9 }), null)
})
