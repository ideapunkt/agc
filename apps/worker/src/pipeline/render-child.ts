/** Proceso hijo del render aislado: recibe las opciones por IPC, renderiza y avisa del resultado. */
import { renderAgcVideoNow, type RenderProps } from './render.js'
import { renderOverlayVideoNow, type OverlayRenderProps } from './render-overlay.js'

type Payload =
  | { kind?: undefined; props: RenderProps; outputPath: string; publicDir: string }
  | { kind: 'overlay'; props: OverlayRenderProps; outputPath: string; publicDir: string }

process.once('message', async (msg: { type: string; payload: Payload }) => {
  if (msg?.type !== 'start') return
  try {
    const onProgress = (value: unknown) => {
      process.send?.({ type: 'progress', value })
    }
    if (msg.payload.kind === 'overlay') {
      const { kind: _kind, ...rest } = msg.payload
      await renderOverlayVideoNow({ ...rest, onProgress })
    } else {
      await renderAgcVideoNow({ ...msg.payload, onProgress })
    }
    process.send?.({ type: 'done' }, () => process.exit(0))
  } catch (err) {
    process.send?.({ type: 'error', error: err instanceof Error ? err.message : String(err) }, () => process.exit(1))
  }
})
