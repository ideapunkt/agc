import assert from 'node:assert/strict'
import { test } from 'node:test'
import { captionLookFromFields, DEFAULT_CAPTION_LOOK, findCaptionFont, parseCaptionLook } from '@agc/shared'

test('por defecto los subtítulos usan la tipografía del look', () => {
  assert.equal(DEFAULT_CAPTION_LOOK.font, 'look')
  assert.equal(parseCaptionLook(undefined).font, 'look')
  assert.equal(parseCaptionLook({ sizePct: 4 }).font, 'look')
  assert.equal(captionLookFromFields({}).font, 'look')
})

test('los videos guardados con una fuente concreta la conservan', () => {
  for (const font of ['sans', 'serif', 'mono', 'look'] as const) {
    assert.equal(parseCaptionLook({ font, sizePct: 4, placement: 'bottom' }).font, font)
  }
  assert.equal(parseCaptionLook({ font: 'comic' }).font, 'look')
})

test('el requemado con ffmpeg trata «como el look» como sans', () => {
  assert.equal(findCaptionFont('look').assName, 'sans-serif')
})
