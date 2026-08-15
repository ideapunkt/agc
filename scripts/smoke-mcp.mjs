import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const key = process.env.AGC_API_KEY
const mcpUrl = process.env.MCP_URL || 'http://127.0.0.1:3333/mcp'
const prompt =
  process.env.AGC_PROMPT ||
  'Video vertical de 45 segundos sobre cómo preparar un espresso en casa, tono claro y práctico.'
const orientation = process.env.AGC_ORIENTATION || 'vertical'

if (!key) {
  console.error('Exportá AGC_API_KEY y volvé a correr: node --import tsx scripts/smoke-mcp.mjs')
  process.exit(1)
}

const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
  requestInit: { headers: { Authorization: `Bearer ${key}` } },
})
const client = new Client({ name: 'agc-smoke', version: '0.1.0' })
await client.connect(transport)

const created = await client.callTool({
  name: 'create_stock_video',
  arguments: { prompt, orientation, language: 'es', mode: 'auto' },
})
const text = created.content?.map((c) => (c.type === 'text' ? c.text : '')).join('\n') || ''
console.log('create:', text)
const parsed = JSON.parse(text)
if (parsed.error) process.exit(2)

const jobId = parsed.job_id
for (let i = 0; i < 90; i++) {
  await new Promise((r) => setTimeout(r, 5000))
  const status = await client.callTool({
    name: 'get_job',
    arguments: { job_id: jobId },
  })
  const body = status.content?.map((c) => (c.type === 'text' ? c.text : '')).join('\n') || ''
  console.log(`poll ${i + 1}:`, body)
  const row = JSON.parse(body)
  if (row.status === 'done' || row.video_status === 'ready' || row.watch_url) process.exit(0)
  if (row.status === 'failed' || row.video_status === 'failed') process.exit(3)
}
process.exit(4)
