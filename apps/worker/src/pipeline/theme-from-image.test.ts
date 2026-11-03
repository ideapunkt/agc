import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sanitizeTheme } from './theme-from-image.js'

test('sin fondo válido no hay tema', () => {
  assert.equal(sanitizeTheme(undefined), null)
  assert.equal(sanitizeTheme({ bg: 'rojo' }), null)
})

test('acepta hex corto y detecta tema oscuro o claro', () => {
  assert.equal(sanitizeTheme({ bg: '#000' })!.surface.tone, 'dark')
  assert.equal(sanitizeTheme({ bg: '#f5ead8' })!.surface.tone, 'light')
})

test('una tinta ilegible sobre el fondo se sustituye', () => {
  const theme = sanitizeTheme({ bg: '#ffffff', ink: '#fafafa' })!
  assert.equal(theme.surface.ink, '#1a1a1a')
})

test('un acento casi igual al fondo pasa a la tinta, pero uno moderado se conserva (sand + peach)', () => {
  assert.equal(sanitizeTheme({ bg: '#f0e6d2', ink: '#222222', accent: '#f1e7d4' })!.accent, '#222222')
  assert.equal(sanitizeTheme({ bg: '#e9dcc3', ink: '#222222', accent: '#e07a5f' })!.accent, '#e07a5f')
})

test('valores de catálogo inválidos usan los de respaldo y el radio se acota', () => {
  const surface = sanitizeTheme({ bg: '#102030', style: 'neon', display: 'comic', card: 'x', motif: 'y', radius: 5000 })!.surface
  assert.equal(surface.style, 'flat')
  assert.equal(surface.display, 'sans')
  assert.equal(surface.card, 'tint')
  assert.equal(surface.motif, 'none')
  assert.equal(surface.radius, 999)
  assert.equal(sanitizeTheme({ bg: '#102030', radius: 'x' })!.surface.radius, 18)
})

test('accent2 poco contrastado se descarta', () => {
  assert.equal(sanitizeTheme({ bg: '#102030', accent2: '#102031' })!.surface.accent2, undefined)
  assert.equal(sanitizeTheme({ bg: '#102030', accent2: '#ffcc00' })!.surface.accent2, '#ffcc00')
})

test('acepta las tipografías nuevas y descarta las desconocidas', () => {
  for (const display of ['serif', 'geometric', 'elegant', 'mono', 'grotesk', 'condensed']) {
    assert.equal(sanitizeTheme({ bg: '#102030', display })!.surface.display, display)
  }
  assert.equal(sanitizeTheme({ bg: '#102030', display: 'comic' })!.surface.display, 'sans')
})
