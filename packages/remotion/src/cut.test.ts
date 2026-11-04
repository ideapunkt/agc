import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickCutFrame } from './cut'

const cue = (text: string, startFrame: number, endFrame: number) => ({ text, startFrame, endFrame })

test('sin subtítulos o en escenas cortas queda el 46 % de siempre', () => {
  assert.equal(pickCutFrame(undefined, 200), 92)
  assert.equal(pickCutFrame([], 200), 92)
  assert.equal(pickCutFrame([cue('Hola.', 0, 40), cue('Adiós.', 44, 60)], 60), 28)
})

test('corta en la frontera de frase más cercana al centro', () => {
  const cues = [
    cue('Comprar es una decisión grande,', 0, 60),
    cue('y conviene hacerla con calma.', 62, 118),
    cue('Primero revisa la zona.', 124, 170),
    cue('Después compara precios.', 176, 220),
  ]
  // 46 % de 220 = 101: tras «calma.» (frame ~121) pesa más que tras la coma (~61).
  assert.equal(pickCutFrame(cues, 220), 121)
})

test('con tiempos de palabra puede cortar dentro de una cuña tras un punto', () => {
  const words = [
    { text: 'Uno', startFrame: 0, endFrame: 20 },
    { text: 'dos.', startFrame: 20, endFrame: 44 },
    { text: 'Tres', startFrame: 48, endFrame: 70 },
    { text: 'cuatro', startFrame: 70, endFrame: 100 },
  ]
  const cues = [{ text: 'Uno dos. Tres cuatro', startFrame: 0, endFrame: 100, words }]
  assert.equal(pickCutFrame(cues, 100), 44)
})

test('si no hay frontera razonable cerca del centro, vuelve al corte fijo', () => {
  const cues = [cue('Una sola frase muy larga sin pausas hasta el final de la escena', 0, 118)]
  assert.equal(pickCutFrame(cues, 120), 55)
})

test('el corte respeta un margen mínimo de 24 fotogramas por lado', () => {
  const cues = [cue('Muy corta.', 0, 20), cue('Y sigue hablando mucho rato más.', 24, 190)]
  const cut = pickCutFrame(cues, 200)
  assert.ok(cut >= 24 && cut <= 176, String(cut))
})

test('el corte se pega al pulso cercano y respeta el rango', async () => {
  const { pickCutFrame, snapToBeat } = await import('./cut')
  assert.equal(snapToBeat(50, [30, 54, 80], 24, 200), 54)
  assert.equal(snapToBeat(50, [30, 80], 24, 200), 50)
  assert.equal(snapToBeat(50, [52], 60, 200), 50)
  assert.equal(pickCutFrame(undefined, 100, [44, 60]), 44)
})
