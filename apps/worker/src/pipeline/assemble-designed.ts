import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CaptionLook } from '@agc/shared'
import { renderAgcVideo, type RenderProps } from './render.js'

export async function assembleDesignedTimeline(opts: {
  workDir: string
  publicDir: string
  outputPath: string
  srtPath: string
  orientation: 'horizontal' | 'vertical'
  captionLook?: CaptionLook
  props: RenderProps
  onProgress?: (message: string, line: string, percent: number) => void | Promise<void>
}): Promise<{ durationSec: number; cleanPath: string }> {
  const notify = opts.onProgress || (async () => undefined)
  const cleanPath = join(opts.workDir, 'clean.mp4')
  const frames = opts.props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)
  const bumperFrames =
    opts.props.bumper === 'in_out' ? 48 + 96 : opts.props.bumper === 'out' ? 96 : 0
  const visualFrames = frames + bumperFrames

  await notify('Montando look editorial', `remotion · ${opts.props.scenes.length} tomas · captions in-comp`, 60)
  await renderAgcVideo({
    props: {
      ...opts.props,
      showCaptions: true,
      captionLook: opts.props.captionLook || opts.captionLook,
    },
    outputPath: cleanPath,
    publicDir: opts.publicDir,
    onProgress: async (info) => {
      await notify(
        info.stitchStage === 'encoding' ? 'Codificando look' : 'Renderizando look',
        `remotion ${info.percent}% · ${info.renderedFrames}f`,
        60 + Math.round((info.percent / 100) * 32),
      )
    },
  })
  await copyFile(cleanPath, opts.outputPath)
  await notify('Subtítulos en composición', 'remotion captions OK', 97)

  return { durationSec: visualFrames / 24, cleanPath }
}
