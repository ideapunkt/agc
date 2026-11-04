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

test('bg: title, cta, kinetic, quote y stat pueden llevar foto de fondo por número', () => {
  const files = ['casa.jpg', 'patio.jpg']
  const title = norm({ narration: 'a', type: 'title', data: { title: 'Hola', bg: 2 } }, files)
  assert.equal(title.data.bg, 'patio.jpg')
  const cta = norm({ narration: 'a', type: 'cta', data: { title: 'Hablemos', bg: '1' } }, files)
  assert.equal(cta.data.bg, 'casa.jpg')
})

test('bg: sin imágenes, número inválido o tipo que no admite fondo se ignora', () => {
  assert.equal(norm({ narration: 'a', type: 'title', data: { title: 'Hola', bg: 1 } }).data.bg, undefined)
  assert.equal(norm({ narration: 'a', type: 'title', data: { title: 'Hola', bg: 7 } }, ['a.jpg']).data.bg, undefined)
  const term = norm({ narration: 'a', type: 'terminal', data: { lines: ['$ ls'], bg: 1 } }, ['a.jpg'])
  assert.equal(term.type, 'terminal')
  assert.equal(term.data.bg, undefined)
})

test('bg: las escenas de datos (lista, gráfica, comparativa…) también aceptan foto', () => {
  const list = norm({ narration: 'a', type: 'list', data: { items: ['uno', 'dos'], bg: 1 } }, ['a.jpg'])
  assert.equal(list.data.bg, 'a.jpg')
  const chart = norm({ narration: 'a', type: 'chart', data: { bars: [{ label: 'A', value: 1 }], bg: 1 } }, ['a.jpg'])
  assert.equal(chart.data.bg, 'a.jpg')
})

test('bg: al volver a normalizar tras la revisión, el nombre de archivo se conserva', () => {
  const files = ['casa.jpg', 'patio.jpg']
  const first = norm({ narration: 'a', type: 'title', data: { title: 'Hola', bg: 1 } }, files)
  const again = norm({ narration: 'a', type: first.type, data: first.data }, files)
  assert.equal(again.data.bg, 'casa.jpg')
})

test('bg: una escena que cae a title por datos incompletos conserva su fondo', () => {
  const scene = norm({ narration: 'Una cifra', type: 'stat', data: { bg: 1 } }, ['casa.jpg'])
  assert.equal(scene.type, 'title')
  assert.equal(scene.data.bg, 'casa.jpg')
})

test('blend: solo se conserva con foto de fondo y con un modo válido', () => {
  const files = ['casa.jpg']
  const ok = normalizeMotionScene({ narration: 'a', type: 'title', data: { title: 'Hola', bg: 1, blend: 'multiply' } }, 'T', files)
  assert.equal(ok.data.blend, 'multiply')
  const bad = normalizeMotionScene({ narration: 'a', type: 'title', data: { title: 'Hola', bg: 1, blend: 'explode' } }, 'T', files)
  assert.equal(bad.data.blend, undefined)
  const noBg = normalizeMotionScene({ narration: 'a', type: 'title', data: { title: 'Hola', blend: 'screen' } }, 'T', files)
  assert.equal(noBg.data.blend, undefined)
})

test('frame y dialog: se saneán y caen a title si faltan datos', () => {
  const frame = normalizeMotionScene({ narration: 'a', type: 'frame', data: { text: 'Una idea con marco' } }, 'T')
  assert.equal(frame.type, 'frame')
  assert.equal(normalizeMotionScene({ narration: 'a', type: 'frame', data: {} }, 'T').type, 'title')
  const dialog = normalizeMotionScene(
    { narration: 'a', type: 'dialog', data: { question: '¿Cuál?', options: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'], choice: 9 } },
    'T',
  )
  assert.equal(dialog.type, 'dialog')
  assert.deepEqual(dialog.data.options, ['Uno', 'Dos', 'Tres', 'Cuatro'])
  assert.equal(dialog.data.choice, 4)
  assert.equal(normalizeMotionScene({ narration: 'a', type: 'dialog', data: { question: '¿?', options: ['Solo una'] } }, 'T').type, 'title')
})
