import { fileURLToPath } from 'node:url'
import { renderMedia, selectComposition } from '@remotion/renderer'
import { runIsolated } from './isolated.js'
import { bundleRemotion, chromeExecutable, compositorLimits, isolatedLimits, withRenderSlot } from './render.js'

const VIDEO_FPS = 24

export type OverlayRenderProps = {
  orientation: 'horizontal' | 'vertical'
  videoSrc: string
  durationInFrames: number
  overlays: unknown[]
  segments?: unknown[]
  videoLook?: unknown
  captions?: unknown[]
  captionLook?: unknown
}

type Progress = {
  percent: number
  etaSec: number | null
  renderedFrames: number
  encodedFrames: number
  stitchStage: string
}

export type OverlayRenderOptions = {
  props: OverlayRenderProps
  outputPath: string
  publicDir: string
  onProgress?: (info: Progress) => void | Promise<void>
}

/** Renderiza el video base con sus gráficos y subtítulos (`AgcOverlays*`); el audio es el de la grabación. */
export async function renderOverlayVideoNow(opts: OverlayRenderOptions) {
  void opts.onProgress?.({ percent: 1, etaSec: 60, renderedFrames: 0, encodedFrames: 0, stitchStage: 'bundling' })
  const serveUrl = await bundleRemotion(opts.publicDir)
  const composition = await selectComposition({
    serveUrl,
    id: opts.props.orientation === 'vertical' ? 'AgcOverlaysVertical' : 'AgcOverlaysHorizontal',
    inputProps: opts.props,
    timeoutInMilliseconds: 3 * 60 * 1000,
    ...compositorLimits,
    ...chromeExecutable(),
  })
  let lastEmit = 0
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: opts.outputPath,
    inputProps: opts.props,
    timeoutInMilliseconds: Math.max(12 * 60 * 1000, Math.round((composition.durationInFrames / VIDEO_FPS) * 8000) + 8 * 60 * 1000),
    concurrency: 1,
    disallowParallelEncoding: true,
    ...compositorLimits,
    x264Preset: 'ultrafast',
    crf: 26,
    jpegQuality: 55,
    audioBitrate: '128k',
    onProgress: (p) => {
      const now = Date.now()
      if (now - lastEmit < 2500 && p.progress < 0.99) return
      lastEmit = now
      const etaMs = Number(p.renderEstimatedTime)
      void opts.onProgress?.({
        percent: Math.round(Math.min(99, Math.max(2, p.progress * 100))),
        etaSec: Number.isFinite(etaMs) ? Math.max(0, Math.round(etaMs / 1000)) : null,
        renderedFrames: p.renderedFrames,
        encodedFrames: p.encodedFrames,
        stitchStage: p.stitchStage,
      })
    },
    ...chromeExecutable(),
  })
}

/** Igual que `renderAgcVideo`: un render a la vez y, salvo `RENDER_ISOLATED=0`, en un proceso hijo. */
export function renderOverlayVideo(opts: OverlayRenderOptions) {
  const onWait = () =>
    opts.onProgress?.({ percent: 1, etaSec: null, renderedFrames: 0, encodedFrames: 0, stitchStage: 'queued' })
  if (process.env.RENDER_ISOLATED === '0') return withRenderSlot(() => renderOverlayVideoNow(opts), onWait)
  return withRenderSlot(
    () =>
      runIsolated({
        script: fileURLToPath(new URL('./render-child.ts', import.meta.url)),
        payload: { kind: 'overlay', props: opts.props, outputPath: opts.outputPath, publicDir: opts.publicDir },
        onProgress: opts.onProgress,
        ...isolatedLimits(opts.props.durationInFrames + 600),
      }),
    onWait,
  )
}
