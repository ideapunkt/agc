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
