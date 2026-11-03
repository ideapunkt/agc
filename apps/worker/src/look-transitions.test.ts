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
