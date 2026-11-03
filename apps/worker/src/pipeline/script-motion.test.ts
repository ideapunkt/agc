import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fallbackMotionScript, normalizeMotionScene } from './script-motion.js'

const norm = (raw: Parameters<typeof normalizeMotionScene>[0], images: string[] = []) =>
  normalizeMotionScene(raw, 'Fallback', images)

test('stat: convierte el valor numérico en texto y conserva sufijo', () => {
  const scene = norm({ narration: 'a', type: 'stat', data: { value: '42', suffix: ' %' } })
  assert.equal(scene.type, 'stat')
  assert.equal(scene.data.value, 42)
  assert.equal(scene.data.suffix, ' %')
})

test('stat sin valor cae a title', () => {
  assert.equal(norm({ narration: 'a', type: 'stat', data: { caption: 'x' } }).type, 'title')
})

test('list con un solo ítem cae a title y con muchos se recorta a 5', () => {
  assert.equal(norm({ narration: 'a', type: 'list', data: { items: ['uno'] } }).type, 'title')
  const items = Array.from({ length: 9 }, (_, i) => `ítem ${i}`)
  const scene = norm({ narration: 'a', type: 'list', data: { items } })
  assert.equal((scene.data.items as string[]).length, 5)
})

test('tipo desconocido o ausente cae a title con el título del dato', () => {
  const scene = norm({ narration: 'hola mundo', type: 'nope' as never, data: { title: 'Mi título' } })
  assert.equal(scene.type, 'title')
  assert.equal(scene.data.title, 'Mi título')
  assert.equal(norm(undefined).type, 'title')
})

test('chart descarta filas inválidas y exige al menos dos', () => {
  const bad = norm({ narration: 'a', type: 'chart', data: { items: [{ label: 'a', value: 1 }, { label: 'b', value: -3 }] } })
  assert.equal(bad.type, 'title')
  const ok = norm({ narration: 'a', type: 'chart', data: { items: [{ label: 'a', value: 1 }, { label: 'b', value: '5' }] } })
  assert.equal(ok.type, 'chart')
})

test('progress valida el rango 0-100', () => {
  assert.equal(norm({ narration: 'a', type: 'progress', data: { value: 140 } }).type, 'title')
  const scene = norm({ narration: 'a', type: 'progress', data: { value: 72, style: 'bar' } })
  assert.equal(scene.type, 'progress')
  assert.equal(scene.data.style, 'bar')
})

test('badge con icono desconocido usa star', () => {
  const scene = norm({ narration: 'a', type: 'badge', data: { title: 'Hola', icon: 'inventado' } })
  assert.equal(scene.data.icon, 'star')
})

test('split y gallery solo existen con imágenes propias y resuelven el número a archivo', () => {
  assert.equal(norm({ narration: 'a', type: 'split', data: { image: 1, title: 'T' } }).type, 'title')
  const split = norm({ narration: 'a', type: 'split', data: { image: 2, title: 'T' } }, ['a.png', 'b.png'])
  assert.equal(split.type, 'split')
  assert.equal(split.data.image, 'b.png')
  const one = norm({ narration: 'a', type: 'gallery', data: { images: [1, 1] } }, ['a.png', 'b.png'])
  assert.equal(one.type, 'title')
  const gal = norm({ narration: 'a', type: 'gallery', data: { images: [1, 2, 9] } }, ['a.png', 'b.png'])
  assert.deepEqual(gal.data.images, ['a.png', 'b.png'])
})

test('la narración y el rótulo se recortan', () => {
  const scene = norm({ narration: 'x'.repeat(900), label: 'y'.repeat(100), type: 'title', data: { title: 't' } })
  assert.equal(scene.narration.length, 600)
  assert.equal(scene.label.length, 40)
})

test('fallbackMotionScript trocea el pedido en escenas title', () => {
  const result = fallbackMotionScript('uno dos tres cuatro cinco seis siete ocho', 4, 2)
  assert.equal(result.fallback, true)
  assert.equal(result.scenes.length, 4)
  assert.ok(result.scenes.every((scene) => scene.type === 'title'))
  assert.equal(result.scenes[0]!.narration, 'uno dos')
})

test('fallbackMotionScript con pedido corto devuelve al menos una escena', () => {
  const result = fallbackMotionScript('Hola', 5, 10)
  assert.equal(result.scenes.length, 1)
})
