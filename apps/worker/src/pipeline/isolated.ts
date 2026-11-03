import { execFile, fork } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

export type IsolatedOptions<M, P> = {
  /** Script del hijo (se lanza con `node --import tsx`). Recibe `{ type: 'start', payload }` por IPC. */
  script: string
  payload: P
  /** Corte duro: pasado este tiempo se mata el árbol de procesos (hijo y su Chrome). */
  timeoutMs: number
  /** Tope de memoria residente del árbol de procesos (hijo + Chrome), en MB. 0 = sin tope. */
  maxRssMb?: number
  /** Tope del heap de JavaScript del hijo, en MB. */
  maxHeapMb?: number
  /** Cada `{ type: 'progress', value }` que manda el hijo. */
  onProgress?: (value: M) => void
  /** Cada cuánto se mide la memoria (ms). */
  pollMs?: number
}

/**
 * Procesos descendientes de `root` (incluido) y su RSS total en KB, a partir de `ps -A -o pid=,ppid=,rss=`.
 * Se sigue el árbol por padre/hijo y no por grupo: Chrome se lanza en su propio grupo de procesos.
 */
export function processTree(psOutput: string, root: number): { pids: number[]; rssKb: number } {
  const rows = psOutput
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
    .filter((cols) => cols.length >= 3 && cols.every(Number.isFinite))
  const children = new Map<number, number[]>()
  const rss = new Map<number, number>()
  for (const [pid, ppid, kb] of rows) {
    rss.set(pid!, kb!)
    children.set(ppid!, [...(children.get(ppid!) || []), pid!])
  }
  const pids: number[] = []
  const queue = [root]
  while (queue.length) {
    const pid = queue.shift()!
    if (pids.includes(pid)) continue
    pids.push(pid)
    queue.push(...(children.get(pid) || []))
  }
  return { pids, rssKb: pids.reduce((sum, pid) => sum + (rss.get(pid) || 0), 0) }
}

async function snapshot(root: number) {
  try {
    const { stdout } = await run('ps', ['-A', '-o', 'pid=,ppid=,rss='])
    return processTree(stdout, root)
  } catch {
    return { pids: [root], rssKb: 0 }
  }
}

/** Mata el proceso y todos sus descendientes (el árbol se mide antes, porque al morir el padre se pierde). */
async function killTree(root: number | undefined) {
  if (!root) return
  const { pids } = await snapshot(root)
  for (const pid of pids.reverse()) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      /* ya terminó */
    }
  }
}

/**
 * Ejecuta un trabajo pesado en un proceso aparte con límites. Si se pasa de tiempo o de memoria,
 * o se cuelga, se mata solo ese grupo de procesos y la promesa falla; el worker sigue vivo.
 */
export function runIsolated<M, P>(opts: IsolatedOptions<M, P>): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = fork(opts.script, [], {
      execArgv: ['--import', 'tsx', `--max-old-space-size=${opts.maxHeapMb ?? 3072}`],
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    })
    let settled = false
    // Si el worker se apaga, no deja render ni Chrome huérfanos.
    const onExit = () => {
      try {
        if (child.pid) process.kill(child.pid, 'SIGKILL')
      } catch {
        /* ya terminó */
      }
    }
    process.once('exit', onExit)
    let reason = ''
    const finish = (err?: Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      clearInterval(poll)
      process.off('exit', onExit)
      // Sobras de Chrome tras un fin normal o un error: se limpia el árbol igualmente.
      void killTree(child.pid).finally(() => (err ? reject(err) : resolve()))
    }
    const timer = setTimeout(() => {
      reason = `El render superó el límite de ${Math.round(opts.timeoutMs / 60_000)} min y se cortó.`
      void killTree(child.pid)
    }, opts.timeoutMs)
    const poll = setInterval(async () => {
      if (!opts.maxRssMb || !child.pid || settled) return
      const mb = (await snapshot(child.pid)).rssKb / 1024
      if (mb > opts.maxRssMb && !reason) {
        reason = `El render usó ${Math.round(mb)} MB (límite ${opts.maxRssMb} MB) y se cortó.`
        await killTree(child.pid)
      }
    }, opts.pollMs ?? 3000)
    poll.unref?.()

    let childError = ''
    child.on('message', (msg: { type: string; value?: M; error?: string }) => {
      if (msg.type === 'progress') opts.onProgress?.(msg.value as M)
      else if (msg.type === 'error') childError = msg.error || 'Error en el render'
      else if (msg.type === 'done') finish()
    })
    child.on('error', (err) => finish(err))
    child.on('exit', (code, signal) => {
      if (settled) return
      if (reason) return finish(new Error(reason))
      if (childError) return finish(new Error(childError))
      finish(new Error(`El proceso de render terminó sin resultado (${signal || `código ${code}`}).`))
    })
    child.send({ type: 'start', payload: opts.payload })
  })
}
