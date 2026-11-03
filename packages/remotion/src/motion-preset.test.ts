import assert from 'node:assert/strict'
import { test } from 'node:test'
import { motionTiming, setMotionPreset } from './motion'

test('cada preset cambia el carácter del resorte y el estándar queda como estaba', () => {
  const std = motionTiming('editorial', 'standard')
  assert.deepEqual(std, { config: { damping: 22, stiffness: 120, mass: 0.9 }, durationInFrames: 22 })
  assert.ok(motionTiming('editorial', 'crisp').durationInFrames < std.durationInFrames)
  assert.ok(motionTiming('editorial', 'smooth').durationInFrames > std.durationInFrames)
  assert.ok(motionTiming('bouncy', 'lively').config.damping < motionTiming('bouncy', 'smooth').config.damping)
})

test('setMotionPreset ignora valores desconocidos y vuelve al estándar', () => {
  setMotionPreset('lively')
  assert.equal(motionTiming('snappy').config.damping, 13)
  setMotionPreset('nope' as never)
  assert.equal(motionTiming('snappy').config.damping, 20)
  setMotionPreset(undefined)
})
