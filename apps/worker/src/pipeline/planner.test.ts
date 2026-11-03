import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { narrationBudget } from '@agc/shared'
import { minAcceptableScenes, shapeMotionScenes, writeMotionScript } from './script-motion.js'

process.env.OPENROUTER_API_KEY = 'test'
const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const words = (n: number) => Array.from({ length: n }, (_, i) => `palabra${i}`).join(' ')
const stat = (i: number) => ({ narration: `${words(10)} ${i}`, type: 'stat', data: { value: 10 + i, caption: `dato ${i}` } })
const list = () => ({ narration: words(10), type: 'list', data: { heading: 'Pasos', items: ['uno', 'dos', 'tres'] } })
const title = () => ({ narration: words(10), type: 'title', data: { title: 'Gancho' } })
const cta = () => ({ narration: words(10), type: 'cta', data: { title: 'Hablemos', button: 'Ya' } })

const shape = (rows: unknown[], max = 12) => shapeMotionScenes(rows, { title: 'Video', max })

function noRuns(types: string[]) {
  return types.every((type, i) => i < 2 || !(types[i - 1] === type && types[i - 2] === type))
}

test('la primera escena es title y la última cta aunque el modelo las pida de otro tipo', () => {
  const scenes = shape([stat(1), list(), stat(2), list()])
  assert.equal(scenes[0]!.type, 'title')
  assert.equal(scenes.at(-1)!.type, 'cta')
  assert.ok(String(scenes[0]!.data.title).length > 0)
})

test('nunca quedan tres escenas del mismo tipo seguidas', () => {
  const scenes = shape([title(), stat(1), stat(2), stat(3), stat(4), stat(5), stat(6), cta()])
  assert.equal(scenes.length, 8)
  assert.ok(noRuns(scenes.map((s) => s.type)), scenes.map((s) => s.type).join(','))
})

test('las escenas que sustituyen una racha conservan la narración', () => {
  const rows = [title(), stat(1), stat(2), stat(3), cta()]
  const scenes = shape(rows)
  const swapped = scenes[3]!
  assert.notEqual(swapped.type, 'stat')
  assert.equal(swapped.narration, (rows[3] as { narration: string }).narration)
})

test('dos del mismo tipo seguidas se respetan', () => {
  const scenes = shape([title(), list(), list(), stat(1), cta()])
  assert.deepEqual(scenes.map((s) => s.type), ['title', 'list', 'list', 'stat', 'cta'])
})

test('se recorta al máximo y se descartan las escenas sin narración', () => {
  const rows = [title(), { ...stat(1), narration: '' }, list(), list(), stat(2), cta()]
  assert.equal(shape(rows, 3).length, 2)
  assert.equal(shape(rows, 12).length, 5)
})

test('una sola escena se deja como title sin forzar cta', () => {
  assert.deepEqual(shape([title()]).map((s) => s.type), ['title'])
})

test('una entrada que no es lista da cero escenas', () => {
  assert.deepEqual(shape([]), [])
  assert.deepEqual(shapeMotionScenes('x', { title: 't', max: 5 }), [])
})

test('minAcceptableScenes pide al menos el 70 % y nunca más que el objetivo', () => {
  assert.equal(minAcceptableScenes(10), 7)
  assert.equal(minAcceptableScenes(4), 3)
  assert.equal(minAcceptableScenes(1), 1)
})

function modelReplies(replies: unknown[]) {
  const prompts: string[] = []
  let call = 0
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    prompts.push(JSON.parse(init?.body || '{}').messages?.[1]?.content || '')
    const reply = replies[Math.min(call++, replies.length - 1)]
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }))
  }) as typeof fetch
  return prompts
}

const input = { prompt: 'Comprar una casa en la costa', language: 'es', durationSec: 45 }
const target = narrationBudget(45, null, undefined, undefined).sceneCount

function fullScript(count: number) {
  const scenes = [title(), ...Array.from({ length: Math.max(0, count - 2) }, (_, i) => (i % 2 ? list() : stat(i))), cta()]
  return { title: 'Casa en la costa', summary: 'Resumen.', scenes: scenes.slice(0, count) }
}

test('writeMotionScript: respuesta completa, una sola llamada', async () => {
  const prompts = modelReplies([fullScript(target)])
  const result = await writeMotionScript(input)
  assert.equal(result.fallback, undefined)
  assert.equal(result.scenes.length, target)
  assert.equal(prompts.length, 1)
})

test('writeMotionScript: si el modelo se queda corto reintenta diciéndole cuántas escenas faltan', async () => {
  const prompts = modelReplies([fullScript(2), fullScript(target)])
  const result = await writeMotionScript(input)
  assert.equal(prompts.length, 2)
  assert.match(prompts[1]!, new RegExp(`EXACTAMENTE ${target}`))
  assert.equal(result.scenes.length, target)
  assert.equal(result.fallback, undefined)
})

test('writeMotionScript: si el reintento tampoco mejora se queda con lo mejor que hubo', async () => {
  const prompts = modelReplies([fullScript(3), fullScript(2)])
  const result = await writeMotionScript(input)
  assert.equal(prompts.length, 2)
  assert.equal(result.scenes.length, 3)
})

test('writeMotionScript: sin escenas utilizables cae al guion local', async () => {
  modelReplies([{ title: 'x', summary: 'y', scenes: [] }])
  const result = await writeMotionScript(input)
  assert.equal(result.fallback, true)
  assert.ok(result.scenes.length >= 1)
})
