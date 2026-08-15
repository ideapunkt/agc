import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const key = process.env.AGC_API_KEY
const mcpUrl = process.env.MCP_URL || 'http://127.0.0.1:3333/mcp'
const prompt =
  process.env.AGC_PROMPT ||
  'Video vertical de 45s sobre tips para staging de un departamento en renta.'
const autoApprove = process.env.AGC_AUTO_APPROVE === '1'

if (!key) {
  console.error('Exportá AGC_API_KEY')
  process.exit(1)
}

const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
  requestInit: { headers: { Authorization: `Bearer ${key}` } },
})
const client = new Client({ name: 'agc-guided-smoke', version: '0.1.0' })
await client.connect(transport)

const created = await client.callTool({
  name: 'create_stock_video',
  arguments: { prompt, orientation: 'vertical', language: 'es', mode: 'guided' },
})
const text = created.content?.map((c) => (c.type === 'text' ? c.text : '')).join('\n') || ''
console.log('create:', text)
const parsed = JSON.parse(text)
if (parsed.error) process.exit(2)

const jobId = parsed.job_id
const videoId = parsed.video_id
let approvedScript = false
let approvedAssets = false

for (let i = 0; i < 90; i++) {
  await new Promise((r) => setTimeout(r, 4000))
  const status = await client.callTool({ name: 'get_job', arguments: { job_id: jobId } })
  const body = status.content?.map((c) => (c.type === 'text' ? c.text : '')).join('\n') || ''
  const row = JSON.parse(body)
  console.log(
    `poll ${i + 1}: job=${row.status} video=${row.video_status} gate=${row.review_gate || '-'}`,
  )

  if (row.video_status === 'awaiting_review' && row.review_gate === 'script' && !approvedScript) {
    console.log('script draft:', row.draft?.title, 'scenes', row.draft?.scenes?.length)
    if (autoApprove) {
      await client.callTool({ name: 'approve_stage', arguments: { video_id: videoId, gate: 'script' } })
      approvedScript = true
    } else process.exit(0)
  }

  if (row.video_status === 'awaiting_review' && row.review_gate === 'assets' && !approvedAssets) {
    console.log('assets scenes:', row.draft?.scenes?.length)
    if (autoApprove) {
      await client.callTool({ name: 'approve_stage', arguments: { video_id: videoId, gate: 'assets' } })
      approvedAssets = true
    } else process.exit(0)
  }

  if (row.status === 'done' || row.video_status === 'ready' || row.watch_url) process.exit(0)
  if (row.status === 'failed' || row.video_status === 'failed') process.exit(3)
}
process.exit(4)
