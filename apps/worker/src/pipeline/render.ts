import { tmpdir } from 'node:os'
import { rm, symlink } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { bundle } from '@remotion/bundler'
import { makeCancelSignal, renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { fileURLToPath } from 'node:url'
import { runIsolated } from './isolated.js'
import { basename, dirname, extname, join } from 'node:path'

const exec = promisify(execFile)

const VIDEO_FPS = 24
const BUNDLE_DIR = join(tmpdir(), 'agc-remotion-webpack')
const STABLE_PUBLIC = join(tmpdir(), 'agc-remotion-public')
const OFFTHREAD_CACHE_BYTES = 128 * 1024 * 1024

let renderTail: Promise<void> = Promise.resolve()

/**
 * Un solo render de Remotion a la vez por worker. `bundleRemotion` reemplaza una carpeta compartida
 * y cada render lanza Chrome: dos a la vez se pisarían y agotarían la memoria aunque haya varios jobs.
 * `onWait` avisa cada 15 s mientras espera turno para que el job no parezca colgado.
 */
export async function withRenderSlot<T>(fn: () => Promise<T>, onWait?: () => void | Promise<void>): Promise<T> {
  const previous = renderTail
  let release!: () => void
  renderTail = new Promise<void>((resolve) => {
    release = resolve
  })
  const ticker = onWait ? setInterval(() => void onWait(), 15_000) : undefined
  try {
    await previous
  } finally {
    if (ticker) clearInterval(ticker)
  }
  try {
    return await fn()
  } finally {
    release()
  }
}

export function chromeExecutable() {
  return process.env.REMOTION_CHROME_EXECUTABLE
    ? { browserExecutable: process.env.REMOTION_CHROME_EXECUTABLE }
    : {}
}

export const compositorLimits = {
  offthreadVideoThreads: 1,
  offthreadVideoCacheSizeInBytes: OFFTHREAD_CACHE_BYTES,
  chromiumOptions: {
    enableMultiProcessOnLinux: false,
  },
} as const

export type RenderScene = {
  type?: string
  label?: string
  data?: Record<string, unknown>
  videoSrc?: string
  videoSrcB?: string
  videoSrcExtra?: string[]
  imageSrc?: string
  audioSrc: string
  durationInFrames: number
  onScreenTitle?: string
  captions: { text: string; startFrame: number; endFrame: number }[]
}

export type RenderProps = {
  title: string
  sourceDomain: string
  orientation: 'horizontal' | 'vertical'
  brandName?: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  bumper?: string
  bumperLook?: { bgColor?: string; logoSizePct?: number; contactSizePct?: number }
  videoLook?: Record<string, unknown>
  showCaptions?: boolean
  captionLook?: { font?: string; sizePct?: number; placement?: string }
  musicSrc?: string
  musicVolume?: number
  musicCredit?: string
  musicLicense?: string
  scenes: RenderScene[]
}

export type PostCardProps = {
  headline: string
  body?: string
  brandName?: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  imageSrc?: string
  kicker?: string
  width: number
  height: number
  layout?: 'bleed' | 'split' | 'editorial' | 'quote' | 'frame' | 'panel'
  palette?: 'ink' | 'paper' | 'rust' | 'night'
}

function entryPoint() {
  return join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../packages/remotion/src/index.ts',
  )
}

/**
 * Bundle de Remotion con publicDir estable (mantiene el cache de webpack).
 * Se reutiliza para el video y para los stills de posts.
 */
export async function bundleRemotion(publicDir: string) {
  // Dropear los dos links evita EEXIST cuando Remotion recrea outDir/public.
  await rm(STABLE_PUBLIC, { recursive: true, force: true })
  await rm(join(BUNDLE_DIR, 'public'), { recursive: true, force: true })
  await symlink(publicDir, STABLE_PUBLIC)
  return bundle({
    entryPoint: entryPoint(),
    enableCaching: true,
    outDir: BUNDLE_DIR,
    publicDir: STABLE_PUBLIC,
    symlinkPublicDir: true,
  })
}

export async function renderAgcVideoNow(opts: {
  props: RenderProps
  outputPath: string
  publicDir: string
  onProgress?: (info: {
    percent: number
    etaSec: number | null
    renderedFrames: number
    encodedFrames: number
    stitchStage: string
  }) => void | Promise<void>
}) {
  opts.onProgress?.({
    percent: 1,
    etaSec: 60,
    renderedFrames: 0,
    encodedFrames: 0,
    stitchStage: 'preparing',
  })
  const props = {
    ...opts.props,
    scenes: await Promise.all(
      opts.props.scenes.map(async (scene) => ({
        ...scene,
        videoSrc: await chromeSafeMp4(opts.publicDir, scene.videoSrc),
        videoSrcB: await chromeSafeMp4(opts.publicDir, scene.videoSrcB),
        ...(scene.videoSrcExtra?.length
          ? { videoSrcExtra: (await Promise.all(scene.videoSrcExtra.map((src) => chromeSafeMp4(opts.publicDir, src)))).filter((src): src is string => Boolean(src)) }
          : {}),
      })),
    ),
  }
  opts.onProgress?.({
    percent: 1,
    etaSec: 60,
    renderedFrames: 0,
    encodedFrames: 0,
    stitchStage: 'bundling',
  })
  const serveUrl = await bundleRemotion(opts.publicDir)
  const compositionId = props.orientation === 'vertical' ? 'AgcVertical' : 'AgcHorizontal'
  const composition = await selectComposition({
    serveUrl,
    id: compositionId,
    inputProps: props,
    timeoutInMilliseconds: 3 * 60 * 1000,
    ...compositorLimits,
    ...chromeExecutable(),
  })
  let lastEmit = 0
  let lastProgressAt = Date.now()
  let lastFrameMark = ''
  const { cancel, cancelSignal } = makeCancelSignal()
  let cancelledByWatchdog = false
  const watchdog = setInterval(() => {
    if (Date.now() - lastProgressAt < 90_000) return
    if (cancelledByWatchdog) return
    console.error('render sin frames nuevos · abort 90s')
    cancelledByWatchdog = true
    cancel()
    setTimeout(() => {
      console.error('render no soltó el proceso · el worker sale')
      process.exit(1)
    }, 12_000).unref()
  }, 10_000)
  try {
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: opts.outputPath,
      inputProps: props,
      timeoutInMilliseconds: Math.max(
        12 * 60 * 1000,
        Math.round((composition.durationInFrames / VIDEO_FPS) * 8000) + 8 * 60 * 1000,
      ),
      concurrency: 1,
      disallowParallelEncoding: true,
      ...compositorLimits,
      x264Preset: 'ultrafast',
      crf: 26,
      jpegQuality: 55,
      audioBitrate: '128k',
      cancelSignal,
      onProgress: (p) => {
        const mark = `${p.renderedFrames}:${p.encodedFrames}:${p.stitchStage}`
        if (mark !== lastFrameMark) {
          lastFrameMark = mark
          lastProgressAt = Date.now()
        }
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
      ...(process.env.REMOTION_CHROME_EXECUTABLE
        ? { browserExecutable: process.env.REMOTION_CHROME_EXECUTABLE }
        : {}),
    })
  } catch (err) {
    if (cancelledByWatchdog) {
      throw new Error('El render no avanzó en 90 segundos y se cortó.')
    }
    throw err
  } finally {
    clearInterval(watchdog)
  }
}

/** Límites del render aislado; `RENDER_ISOLATED=0` vuelve a renderizar dentro del propio worker. */
export function isolatedLimits(totalFrames: number) {
  const seconds = totalFrames / VIDEO_FPS
  return {
    // Mismo cálculo que el tiempo máximo de `renderMedia`, más margen para el bundle y la codificación.
    timeoutMs: Math.max(12 * 60 * 1000, Math.round(seconds * 8000) + 8 * 60 * 1000) + 3 * 60 * 1000,
    maxRssMb: Number(process.env.RENDER_MAX_RSS_MB || 0),
    maxHeapMb: Number(process.env.RENDER_MAX_HEAP_MB || 3072),
  }
}

export function renderAgcVideo(opts: Parameters<typeof renderAgcVideoNow>[0]) {
  const onWait = () =>
    opts.onProgress?.({
      percent: 1,
      etaSec: null,
      renderedFrames: 0,
      encodedFrames: 0,
      stitchStage: 'queued',
    })
  if (process.env.RENDER_ISOLATED === '0') return withRenderSlot(() => renderAgcVideoNow(opts), onWait)
  const totalFrames = opts.props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0) + 600
  return withRenderSlot(
    () =>
      runIsolated({
        script: fileURLToPath(new URL('./render-child.ts', import.meta.url)),
        payload: { props: opts.props, outputPath: opts.outputPath, publicDir: opts.publicDir },
        onProgress: opts.onProgress,
        ...isolatedLimits(totalFrames),
      }),
    onWait,
  )
}

/** @deprecated usar renderAgcVideo */
export const renderNewsVideo = renderAgcVideo

/**
 * PNG de un post. Pasá serveUrl para no re-bundlear en cada slide de un
 * carrusel; si falta, se bundlea con publicDir.
 */
export async function renderSocialStill(opts: {
  props: PostCardProps
  outputPath: string
  publicDir: string
  serveUrl?: string
}) {
  const serveUrl = opts.serveUrl || (await bundleRemotion(opts.publicDir))
  const composition = await selectComposition({
    serveUrl,
    id: 'AgcPost',
    inputProps: opts.props,
  })
  await renderStill({
    composition,
    serveUrl,
    output: opts.outputPath,
    inputProps: opts.props,
    imageFormat: 'png',
    timeoutInMilliseconds: 3 * 60 * 1000,
    ...(process.env.REMOTION_CHROME_EXECUTABLE
      ? { browserExecutable: process.env.REMOTION_CHROME_EXECUTABLE }
      : {}),
  })
  return opts.outputPath
}

export function secondsToFrames(sec: number) {
  return Math.max(1, Math.round(sec * VIDEO_FPS))
}

export function msToFrames(ms: number) {
  return Math.max(0, Math.round((ms / 1000) * VIDEO_FPS))
}

/**
 * Seedance a veces entrega HEVC / yuv444. Chromium de Remotion se queda en un
 * fotograma y el log deja de avanzar. H.264 yuv420p lo evita.
 */
async function chromeSafeMp4(publicDir: string, file?: string) {
  if (!file || extname(file).toLowerCase() !== '.mp4') return file
  const input = join(publicDir, file)
  const destName = `${basename(file, '.mp4')}-h264.mp4`
  const dest = join(publicDir, destName)
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  try {
    await exec(
      ffmpeg,
      [
        '-y',
        '-i',
        input,
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'ultrafast',
        '-crf',
        '23',
        '-movflags',
        '+faststart',
        dest,
      ],
      { timeout: 120_000 },
    )
    return destName
  } catch (err) {
    console.warn('h264 clip omitido:', err instanceof Error ? err.message : err)
    return file
  }
}
