import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { processTree, runIsolated } from './pipeline/isolated.js'

async function childScript(body: string) {
  const dir = await mkdtemp(join(tmpdir(), 'agc-isolated-test-'))
  const file = join(dir, 'child.mjs')
  await writeFile(file, `process.once('message', async (msg) => {\n${body}\n})\n`)
  return file
}

test('el hijo reporta progreso y termina bien', async () => {
  const script = await childScript(`
    process.send({ type: 'progress', value: { n: msg.payload.n } })
    process.send({ type: 'progress', value: { n: msg.payload.n + 1 } })
    process.send({ type: 'done' }, () => process.exit(0))`)
  const seen: number[] = []
  await runIsolated<{ n: number }, { n: number }>({ script, payload: { n: 1 }, timeoutMs: 20_000, onProgress: (v) => seen.push(v.n) })
  assert.deepEqual(seen, [1, 2])
})

test('un error del hijo llega con su mensaje', async () => {
  const script = await childScript(`process.send({ type: 'error', error: 'Chrome no abrió' }, () => process.exit(1))`)
  await assert.rejects(runIsolated({ script, payload: {}, timeoutMs: 20_000 }), /Chrome no abrió/)
})

test('un hijo que se cuelga se corta al pasar el tiempo y el proceso padre sigue vivo', async () => {
  const script = await childScript(`setInterval(() => {}, 1000)`)
  const started = Date.now()
  await assert.rejects(runIsolated({ script, payload: {}, timeoutMs: 1500 }), /superó el límite/)
  assert.ok(Date.now() - started < 15_000)
})

test('un hijo que muere sin avisar da un error claro', async () => {
  const script = await childScript(`process.exit(3)`)
  await assert.rejects(runIsolated({ script, payload: {}, timeoutMs: 20_000 }), /sin resultado \(código 3\)/)
})

test('un hijo que pasa el tope de memoria se corta', async () => {
  const script = await childScript(`globalThis.hog = Buffer.alloc(120 * 1024 * 1024, 1); setInterval(() => {}, 1000)`)
  await assert.rejects(
    runIsolated({ script, payload: {}, timeoutMs: 30_000, maxRssMb: 60, pollMs: 200 }),
    /límite 60 MB/,
  )
})

test('processTree sigue el árbol por padre/hijo y suma su memoria', () => {
  // pid ppid rss: 10 → 11 → 12 (Chrome en otro grupo, pero hijo suyo); 20 es ajeno.
  const ps = '  10  1  1000\n  11  10  2000\n  12  11  4000\n  20  1  9999\n  garbage\n'
  const tree = processTree(ps, 10)
  assert.deepEqual(tree.pids.sort(), [10, 11, 12])
  assert.equal(tree.rssKb, 7000)
  assert.deepEqual(processTree(ps, 99).pids, [99])
})

test('al cortar, también cae un nieto que corre en su propio grupo de procesos', async () => {
  const script = await childScript(`
    const { spawn } = await import('node:child_process')
    const grand = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' })
    process.send({ type: 'progress', value: grand.pid })`)
  let grandPid = 0
  await assert.rejects(
    runIsolated<number, object>({ script, payload: {}, timeoutMs: 1500, onProgress: (pid) => (grandPid = pid) }),
    /superó el límite/,
  )
  await new Promise((r) => setTimeout(r, 300))
  assert.ok(grandPid > 0)
  assert.throws(() => process.kill(grandPid, 0), /ESRCH/)
})
