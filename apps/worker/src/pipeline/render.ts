import { availableParallelism, tmpdir } from 'node:os'
import { rm, symlink } from 'node:fs/promises'
import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const VIDEO_FPS = 24
const BUNDLE_DIR = join(tmpdir(), 'agc-remotion-webpack')
const STABLE_PUBLIC = join(tmpdir(), 'agc-remotion-public')

export type RenderScene = {
  videoSrc?: string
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

export async function renderAgcVideo(opts: {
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
    stitchStage: 'bundling',
  })
  const serveUrl = await bundleRemotion(opts.publicDir)
  const compositionId = opts.props.orientation === 'vertical' ? 'AgcVertical' : 'AgcHorizontal'
  const composition = await selectComposition({
    serveUrl,
    id: compositionId,
    inputProps: opts.props,
  })
  const cores = typeof availableParallelism === 'function' ? availableParallelism() : 2
  let lastEmit = 0
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: opts.outputPath,
    inputProps: opts.props,
    timeoutInMilliseconds: Math.max(
      12 * 60 * 1000,
      Math.round((composition.durationInFrames / VIDEO_FPS) * 8000) + 8 * 60 * 1000,
    ),
    concurrency: Math.max(1, Math.min(2, cores - 1)),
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
    ...(process.env.REMOTION_CHROME_EXECUTABLE
      ? { browserExecutable: process.env.REMOTION_CHROME_EXECUTABLE }
      : {}),
  })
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
