/**
 * Prueba visual de regresión: renderiza otra vez la imagen final de cada escena y look y la compara
 * con la galería guardada en la web (que hace de línea base). Si el cambio es intencionado, regenera
 * la galería con `npm run gallery:render -w @agc/worker` y súbela con el cambio.
 *
 *   npm run gallery:check -w @agc/worker
 */
import { execFile } from 'node:child_process'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { diffRgb, isRegression, MAX_CHANGED, MAX_MEAN } from './compare.js'

const run = promisify(execFile)
const BASE_DIR = resolve('../web/public/gallery')

async function decode(file: string) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  })
  return stdout as unknown as Buffer
}

async function main() {
  const tmp = await mkdtemp(join(tmpdir(), 'agc-gallery-check-'))
  try {
    console.log('Renderizando las imágenes finales…')
    await run('node', ['--import', 'tsx', 'src/gallery/render.ts', '--out', tmp, '--final'], { maxBuffer: 16 * 1024 * 1024 })
    const looks = (await readdir(tmp, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name)
    const failures: string[] = []
    let checked = 0
    let worst = 0
    for (const look of looks) {
      for (const file of (await readdir(join(tmp, look))).filter((f) => f.endsWith('.jpg'))) {
        let base: Buffer
        try {
          base = await decode(join(BASE_DIR, look, file))
        } catch {
          failures.push(`${look}/${file}: sin línea base (regenera la galería)`)
          continue
        }
        const diff = diffRgb(base, await decode(join(tmp, look, file)))
        checked++
        worst = Math.max(worst, diff.changed)
        if (isRegression(diff)) {
          failures.push(`${look}/${file}: ${(diff.changed * 100).toFixed(2)} % de píxeles distintos, diferencia media ${(diff.mean * 100).toFixed(2)} %`)
        }
      }
    }
    console.log(`Mayor ruido entre renders iguales: ${(worst * 100).toFixed(3)} % de píxeles.`)
    console.log(`${checked} imágenes comparadas (umbral: ${(MAX_CHANGED * 100).toFixed(1)} % de píxeles, ${(MAX_MEAN * 100).toFixed(1)} % de media).`)
    if (failures.length) {
      console.error(`\n${failures.length} con cambios:\n${failures.map((f) => `  - ${f}`).join('\n')}`)
      process.exitCode = 1
    } else console.log('Sin cambios visuales.')
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

void main()
