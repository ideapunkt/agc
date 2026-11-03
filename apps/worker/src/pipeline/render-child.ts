/** Proceso hijo del render aislado: recibe las opciones por IPC, renderiza y avisa del resultado. */
import { renderAgcVideoNow, type RenderProps } from './render.js'

type Payload = { props: RenderProps; outputPath: string; publicDir: string }

process.once('message', async (msg: { type: string; payload: Payload }) => {
  if (msg?.type !== 'start') return
  try {
    await renderAgcVideoNow({
      ...msg.payload,
      onProgress: (value) => {
        process.send?.({ type: 'progress', value })
      },
    })
    process.send?.({ type: 'done' }, () => process.exit(0))
  } catch (err) {
    process.send?.({ type: 'error', error: err instanceof Error ? err.message : String(err) }, () => process.exit(1))
  }
})
