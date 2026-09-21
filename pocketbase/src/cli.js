#!/usr/bin/env node
import { clientFromEnv, pocketBaseUrlFromEnv } from './client.js'
import { ExpectedError } from './errors.js'
import { createBackup } from './backup.js'
import { migrate, plan, rollback, MIGRATIONS_DIR } from './runner.js'

const log = (msg = '') => console.log(msg)

function parseArgs(argv) {
  const [command, ...rest] = argv
  const flags = {}
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (!arg.startsWith('--')) continue
    const key = arg.slice(2)
    const next = rest[i + 1]
    if (next && !next.startsWith('--')) {
      flags[key] = next
      i++
    } else {
      flags[key] = true
    }
  }
  return { command, flags }
}

const USAGE = `
Uso: npm run <comando> -w @agc/pocketbase

  migrate  [--no-backup]     Aplica las migraciones pendientes.
  status                     Muestra aplicadas y pendientes.
  backup                     Crea un respaldo por la API.
  rollback --to <nombre>     Revierte <nombre> y posteriores.

Requiere POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL y POCKETBASE_ADMIN_PASSWORD
(se cargan desde ../../.env.local con --env-file).
`

async function cmdStatus(client) {
  const state = await plan(client)
  log(`Instancia: ${client.baseUrl}`)
  log(`Migraciones: ${MIGRATIONS_DIR}\n`)
  if (!state.all.length) {
    log('No hay archivos de migración.')
    return
  }
  for (const m of state.all) {
    log(`${m.applied ? 'aplicada ' : 'pendiente'}  ${m.name}`)
  }
  log(`\n${state.applied.length} aplicadas · ${state.pending.length} pendientes`)
}

function backupStep(client, { skip }) {
  return async (items) => {
    log(`Migraciones a procesar: ${items.map((m) => m.name).join(', ')}`)
    if (skip) {
      log('⚠  --no-backup')
      return
    }
    await createBackup(client, { prefix: 'pre_migrate', log })
  }
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2))
  if (!command || flags.help) {
    log(USAGE.trim())
    return
  }

  const url = pocketBaseUrlFromEnv()
  const email = process.env.POCKETBASE_ADMIN_EMAIL || ''
  log(`PocketBase ${url || '(sin URL)'} · ${email || '(sin email)'}`)
  const client = clientFromEnv()
  switch (command) {
    case 'migrate':
      await migrate(client, {
        log,
        beforeApply: backupStep(client, { skip: flags['no-backup'] }),
      })
      break
    case 'status':
      await cmdStatus(client)
      break
    case 'backup':
      await createBackup(client, { log })
      break
    case 'rollback': {
      const to = typeof flags.to === 'string' ? flags.to : null
      if (!to) throw new ExpectedError('rollback requiere --to <nombre>')
      await rollback(client, {
        to,
        force: Boolean(flags.force),
        log,
        beforeApply: backupStep(client, { skip: flags['no-backup'] }),
      })
      break
    }
    default:
      log(`Comando desconocido: ${command}\n`)
      log(USAGE.trim())
      process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(`\n✗ ${err.expected ? err.message : (err.stack ?? err.message)}`)
  process.exitCode = 1
})
