import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findVideoLook, remotionLookProps, type VideoLookTransition } from '@agc/shared'

const overlaps = (kind: VideoLookTransition) => !['cut', 'dip'].includes(kind)

test('los looks de 100 % Remotion llevan su pool y solo con transiciones que se solapan', () => {
  for (const key of ['peach', 'editorial'] as const) {
    const props = remotionLookProps(findVideoLook(key))
    assert.ok(props.transitionPool && props.transitionPool.length >= 2, key)
    assert.ok(props.transitionPool!.every(overlaps), key)
    assert.ok(overlaps(props.transition), key)
  }
  assert.equal('transitionPool' in remotionLookProps(findVideoLook('news')), false)
})

test('los cinco looks de siempre tienen cada uno su propia tipografía', () => {
  const keys = ['news', 'social', 'cinematic', 'corporate', 'minimal'] as const
  const displays = keys.map((key) => findVideoLook(key).surface.display)
  assert.ok(displays.every(Boolean), displays.join(','))
  assert.equal(new Set(displays).size, keys.length)
  assert.ok(!displays.includes('sans'))
})

test('los cinco looks clásicos tienen cada uno su propia firma de formas', () => {
  const sig = (key: string) => {
    const s = findVideoLook(key).surface
    return `${s.radius}|${s.card}|${s.motif}`
  }
  const keys = ['news', 'social', 'cinematic', 'corporate', 'minimal']
  assert.equal(new Set(keys.map(sig)).size, keys.length)
  for (const key of keys) assert.ok(findVideoLook(key).surface.radius !== undefined, key)
})

test('los cinco looks clásicos llevan su preset de movimiento y viaja al render', () => {
  const expected = { news: 'crisp', social: 'lively', cinematic: 'smooth', corporate: 'smooth', minimal: 'crisp' } as const
  for (const [key, motion] of Object.entries(expected)) {
    assert.equal(remotionLookProps(findVideoLook(key)).motion, motion, key)
  }
  assert.equal('motion' in remotionLookProps(findVideoLook('peach')), false)
})

test('el catálogo tiene 12 looks únicos y los de 100 % Remotion tienen identidad propia', async () => {
  const { VIDEO_LOOK_CATALOG, VIDEO_LOOK_KEYS } = await import('@agc/shared')
  assert.equal(VIDEO_LOOK_CATALOG.length, VIDEO_LOOK_KEYS.length)
  assert.equal(new Set(VIDEO_LOOK_CATALOG.map((l) => l.key)).size, 12)
  const neon = findVideoLook('neon')
  const paper = findVideoLook('paper')
  assert.equal(neon.surface.tone, 'dark')
  assert.equal(paper.surface.tone, 'light')
  assert.equal(neon.broll, false)
  assert.equal(paper.broll, false)
  assert.notEqual(neon.surface.display, paper.surface.display)
  assert.ok(overlaps(neon.transition) && (neon.transitionPool || []).every(overlaps))
})

test('brutal, pastel y sunset: 100 % Remotion y no se parecen entre sí ni a neon/paper', () => {
  const keys = ['brutal', 'pastel', 'sunset'] as const
  for (const key of keys) {
    const look = findVideoLook(key)
    assert.equal(look.broll, false, key)
    assert.ok(look.transitionPool && look.transitionPool.every(overlaps) === true || look.transitionPool?.length, key)
  }
  const sig = (key: string) => {
    const s = findVideoLook(key).surface
    return `${s.display}|${s.radius}|${s.card}|${s.motif}|${s.bg}`
  }
  const all = [...keys, 'neon', 'paper']
  assert.equal(new Set(all.map(sig)).size, all.length)
})
