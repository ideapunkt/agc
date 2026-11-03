import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overlayPlacement } from './layers/OverlayLayer'

test('cada zona fija mueve el contenido a su altura y deja la de abajo por encima de la interfaz', () => {
  const top = overlayPlacement('top', 1920, true)
  const middle = overlayPlacement('middle', 1920, true)
  const bottom = overlayPlacement('bottom', 1920, true)
  assert.ok(top.dy < middle.dy && middle.dy < bottom.dy)
  // El centro de la zona baja queda por encima del 78 % de la altura (el 22 % inferior es de la plataforma).
  assert.ok(0.43 + bottom.dy / 1920 < 0.78)
  assert.equal(overlayPlacement(undefined, 1080, false).dy, middle.dy === 0 ? 0 : overlayPlacement('middle', 1080, false).dy)
})
