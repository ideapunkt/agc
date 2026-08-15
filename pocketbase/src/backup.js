export function backupName(prefix = 'agc') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19)
  return `${prefix}_${stamp}.zip`.toLowerCase().replace(/[^a-z0-9_.-]/g, '-')
}

export async function listBackups(client) {
  const res = await client.get('/api/backups')
  return Array.isArray(res) ? res : (res?.items ?? [])
}

export async function createBackup(client, { prefix = 'agc', log = () => {} } = {}) {
  const name = backupName(prefix)
  log(`Creando respaldo ${name} …`)
  await client.post('/api/backups', { name })

  for (let attempt = 0; attempt < 10; attempt++) {
    const backups = await listBackups(client)
    const found = backups.find((b) => b.key === name)
    if (found) {
      log(`Respaldo listo: ${name}`)
      return found
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`El respaldo "${name}" no apareció en /api/backups.`)
}
