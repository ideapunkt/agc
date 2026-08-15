import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

function parseEnvFile(file: string) {
  if (!existsSync(file)) return false
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = value
  }
  return true
}

let loaded = false

export function ensureEnv() {
  if (loaded) return
  const cwd = process.cwd()
  const loadedRoot = parseEnvFile(path.resolve(cwd, '../../.env.local'))
  const loadedLocal = parseEnvFile(path.resolve(cwd, '.env.local'))
  parseEnvFile(path.resolve(cwd, '../../.env'))
  loaded = loadedRoot || loadedLocal
  if (!process.env.POCKETBASE_URL) {
    parseEnvFile(path.resolve(cwd, '../../../.env.local'))
  }
}

export function env(name: string, fallback = '') {
  ensureEnv()
  const value = process.env[name]
  return value && value.length > 0 ? value : fallback
}
