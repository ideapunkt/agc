import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { ExpectedError } from './errors.js'
import { createSchemaApi } from './helpers.js'
import { ensureLedger, listApplied, recordApplied, removeApplied } from './ledger.js'

export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

export async function discover(dir = MIGRATIONS_DIR) {
  let entries
  try {
    entries = await readdir(dir)
  } catch (err) {
    if (err.code === 'ENOENT') return []
    throw err
  }

  const files = entries.filter((f) => f.endsWith('.js') && !f.startsWith('.')).sort()
  return Promise.all(
    files.map(async (fileName) => {
      const path = join(dir, fileName)
      const source = await readFile(path, 'utf8')
      return {
        name: fileName.replace(/\.js$/, ''),
        path,
        checksum: createHash('sha256').update(source).digest('hex'),
      }
    }),
  )
}

async function load(migration) {
  const mod = await import(pathToFileURL(migration.path).href)
  if (typeof mod.up !== 'function') {
    throw new ExpectedError(`La migración "${migration.name}" no exporta up().`)
  }
  if (typeof mod.down !== 'function') {
    throw new ExpectedError(`La migración "${migration.name}" no exporta down().`)
  }
  return mod
}

export async function plan(client, dir = MIGRATIONS_DIR) {
  await ensureLedger(client)
  const files = await discover(dir)
  const applied = await listApplied(client)
  const byName = new Map(applied.map((r) => [r.name, r]))

  const drift = []
  const rows = files.map((f) => {
    const record = byName.get(f.name)
    if (record && record.checksum !== f.checksum) {
      drift.push({
        name: f.name,
        reason: 'checksum',
        expected: record.checksum,
        actual: f.checksum,
      })
    }
    return { ...f, applied: Boolean(record), record }
  })

  const fileNames = new Set(files.map((f) => f.name))
  for (const record of applied) {
    if (!fileNames.has(record.name)) {
      drift.push({ name: record.name, reason: 'huerfana' })
    }
  }

  return {
    all: rows,
    applied: rows.filter((r) => r.applied),
    pending: rows.filter((r) => !r.applied),
    orphans: applied.filter((r) => !fileNames.has(r.name)),
    drift,
  }
}

export function assertNoChecksumDrift(drift) {
  const changed = drift.filter((d) => d.reason === 'checksum')
  if (!changed.length) return
  const list = changed.map((d) => `  · ${d.name}`).join('\n')
  throw new ExpectedError(
    `Migraciones ya aplicadas cuyo contenido cambió:\n${list}\n\n` +
      'Una migración aplicada no se edita. Crea una migración nueva.',
  )
}

export async function migrate(client, { dir = MIGRATIONS_DIR, log = () => {}, beforeApply } = {}) {
  const state = await plan(client, dir)
  assertNoChecksumDrift(state.drift)

  if (!state.pending.length) {
    log('Sin migraciones pendientes.')
    return []
  }
  for (const migration of state.pending) await load(migration)
  await beforeApply?.(state.pending)

  const ctx = createSchemaApi(client)
  const done = []
  for (const migration of state.pending) {
    const mod = await load(migration)
    log(`→ aplicando ${migration.name}`)
    const started = Date.now()
    await mod.up(ctx)
    const durationMs = Date.now() - started
    await recordApplied(client, {
      name: migration.name,
      checksum: migration.checksum,
      durationMs,
    })
    log(`  ✓ ${migration.name} (${durationMs} ms)`)
    done.push({ ...migration, durationMs })
  }
  return done
}

export async function rollback(
  client,
  { to, dir = MIGRATIONS_DIR, force = false, log = () => {}, beforeApply },
) {
  if (!to) throw new ExpectedError('Falta --to <nombre>.')
  const state = await plan(client, dir)

  if (!state.all.some((m) => m.name === to)) {
    throw new ExpectedError(`No existe la migración "${to}" en ${dir}.`)
  }
  const targets = state.applied.filter((m) => m.name >= to).reverse()
  if (!targets.length) {
    log(`Nada que revertir: "${to}" y posteriores no están aplicadas.`)
    return []
  }

  const affected = new Set(targets.map((m) => m.name))
  const relevantDrift = state.drift.filter((d) => affected.has(d.name))
  if (relevantDrift.length && !force) {
    assertNoChecksumDrift(relevantDrift)
  }

  for (const migration of targets) await load(migration)
  await beforeApply?.(targets)

  const ctx = createSchemaApi(client)
  const undone = []
  for (const migration of targets) {
    const mod = await load(migration)
    log(`← revirtiendo ${migration.name}`)
    const started = Date.now()
    await mod.down(ctx)
    await removeApplied(client, migration.name)
    log(`  ✓ revertida ${migration.name} (${Date.now() - started} ms)`)
    undone.push(migration)
  }
  return undone
}
