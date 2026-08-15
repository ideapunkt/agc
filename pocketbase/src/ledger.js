import { DENY_ALL, text, date, number } from './helpers.js'

export const LEDGER = 'agc_migrations'

export function pbDate(d = new Date()) {
  return d.toISOString().replace('T', ' ')
}

export async function ensureLedger(client) {
  const res = await client.get('/api/collections', { perPage: 200 })
  const existing = res.items.find((c) => c.name === LEDGER)
  if (existing) return existing

  return client.post('/api/collections', {
    name: LEDGER,
    type: 'base',
    ...DENY_ALL,
    fields: [
      text('name', { required: true, presentable: true }),
      date('applied_at', { required: true }),
      text('checksum', { required: true }),
      number('duration_ms', { min: 0, onlyInt: true }),
    ],
    indexes: [`CREATE UNIQUE INDEX \`idx_${LEDGER}_name\` ON \`${LEDGER}\` (\`name\`)`],
  })
}

export async function listApplied(client) {
  const res = await client.get(`/api/collections/${LEDGER}/records`, {
    perPage: 500,
    sort: 'name',
  })
  return res.items
}

export async function recordApplied(client, { name, checksum, durationMs }) {
  return client.post(`/api/collections/${LEDGER}/records`, {
    name,
    checksum,
    applied_at: pbDate(),
    duration_ms: durationMs,
  })
}

export async function removeApplied(client, name) {
  const res = await client.get(`/api/collections/${LEDGER}/records`, {
    perPage: 1,
    filter: `name = "${name}"`,
  })
  const record = res.items[0]
  if (!record) return false
  await client.delete(`/api/collections/${LEDGER}/records/${record.id}`)
  return true
}
