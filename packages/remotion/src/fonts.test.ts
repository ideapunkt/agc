import assert from 'node:assert/strict'
import { test } from 'node:test'
import { captionTypography, fontStack, isUppercaseFont, SANS } from './fonts'

test('sans y los valores desconocidos usan la fuente del sistema', () => {
  assert.equal(fontStack('sans'), SANS)
  assert.equal(fontStack(undefined), SANS)
  assert.equal(fontStack('inventada'), SANS)
})

test('cada tipografía de look incluye su familia en la pila (aunque falle la descarga)', () => {
  const expected: Record<string, string> = {
    condensed: 'Bebas Neue',
    serif: 'Playfair Display',
    geometric: 'Poppins',
    elegant: 'Cormorant Garamond',
    mono: 'Space Mono',
    grotesk: 'Space Grotesk',
  }
  for (const [display, family] of Object.entries(expected)) {
    assert.ok(fontStack(display).includes(family), `${display} → ${fontStack(display)}`)
  }
})

test('solo condensed y elegant llevan los titulares en mayúsculas', () => {
  const upper = ['condensed', 'elegant', 'serif', 'geometric', 'mono', 'grotesk', 'sans'].filter((display) =>
    isUppercaseFont(fontStack(display)),
  )
  assert.deepEqual(upper, ['condensed', 'elegant'])
})

test('subtítulos «como el look»: mayúsculas, peso y escala según la familia', () => {
  const condensed = captionTypography('condensed')
  assert.equal(condensed.upper, true)
  assert.equal(condensed.weight, 400)
  assert.ok(condensed.scale > 1)
  const mono = captionTypography('mono')
  assert.equal(mono.upper, false)
  assert.ok(mono.scale < 1)
  const plain = captionTypography(undefined)
  assert.deepEqual({ upper: plain.upper, scale: plain.scale, weight: plain.weight, family: plain.family }, { upper: false, scale: 1, weight: 650, family: SANS })
})
