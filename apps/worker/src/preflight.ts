import { execFile } from 'node:child_process'
import { access, constants, statfs } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'

const exec = promisify(execFile)

const MIN_FREE_MB = 512
const WARN_FREE_MB = 2048

export type PreflightResult = { errors: string[]; warnings: string[] }

/**
 * Comprueba al arrancar lo que más rato tarda en fallar durante un job: ffmpeg, el Chrome
 * fijado por variable de entorno y el espacio libre del disco temporal.
 */
export async function preflight(): Promise<PreflightResult> {
  const errors: string[] = []
  const warnings: string[] = []

  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  try {
    await exec(ffmpeg, ['-version'], { timeout: 10_000 })
  } catch {
    errors.push(`No se encontró ffmpeg ("${ffmpeg}"). Instálalo o define FFMPEG_PATH.`)
  }

  const chrome = process.env.REMOTION_CHROME_EXECUTABLE
  if (chrome) {
    try {
      await access(chrome, constants.X_OK)
    } catch {
      errors.push(`REMOTION_CHROME_EXECUTABLE apunta a "${chrome}" y no es ejecutable.`)
    }
  } else {
    warnings.push('REMOTION_CHROME_EXECUTABLE sin definir: Remotion usará (o descargará en el primer render) su propio Chrome.')
  }

  try {
    const stats = await statfs(tmpdir())
    const freeMb = Math.round((stats.bavail * stats.bsize) / 1048576)
    if (freeMb < MIN_FREE_MB) errors.push(`Quedan ${freeMb} MB libres en ${tmpdir()}; se necesitan al menos ${MIN_FREE_MB} MB.`)
    else if (freeMb < WARN_FREE_MB) warnings.push(`Quedan solo ${freeMb} MB libres en ${tmpdir()}.`)
  } catch {
    warnings.push(`No se pudo leer el espacio libre de ${tmpdir()}.`)
  }

  return { errors, warnings }
}
