import { readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const WORK_ROOT = join(tmpdir(), 'agc-work')
/** Un video tarda minutos; si una carpeta lleva horas sin tocarse, es de un job que murió. */
const MAX_AGE_MS = Number(process.env.WORK_DIR_MAX_AGE_HOURS || 6) * 3_600_000

/** Borra carpetas de trabajo viejas de /tmp/agc-work. Devuelve cuántas quitó. */
export async function cleanOldWorkDirs(now = Date.now()): Promise<number> {
  let names: string[]
  try {
    names = await readdir(WORK_ROOT)
  } catch {
    return 0
  }
  let removed = 0
  for (const name of names) {
    const dir = join(WORK_ROOT, name)
    try {
      const info = await stat(dir)
      if (now - info.mtimeMs < MAX_AGE_MS) continue
      await rm(dir, { recursive: true, force: true })
      removed += 1
    } catch {
      // otra limpieza o el propio job la tocó; se reintenta en la siguiente vuelta
    }
  }
  return removed
}

export function startWorkDirCleanup() {
  const run = () =>
    cleanOldWorkDirs()
      .then((n) => n && console.log(`[cleanup] ${n} carpeta(s) de trabajo vieja(s) borrada(s)`))
      .catch(() => undefined)
  void run()
  setInterval(run, 3_600_000).unref()
}
