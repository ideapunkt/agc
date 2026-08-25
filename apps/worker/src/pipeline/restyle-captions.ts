import { access, copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import type PocketBase from 'pocketbase'
import { appendProgress, parseCaptionLook, type CaptionLook } from '@agc/shared'
import { burnCaptionsOnMaster } from './assemble.js'
import {
  downloadProtectedFile,
  prepareWorkDir,
  uploadRenderOutputs,
  withRetry,
  type Logger,
} from './common.js'

type VideoRow = {
  id: string
  slug?: unknown
  srt?: unknown
  mp4_clean?: unknown
  orientation?: unknown
  draft?: unknown
  manifest?: unknown
  collectionId?: string
  [key: string]: any
}

async function exists(path: string) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

export function resolveCaptionLook(
  video: { draft?: unknown; manifest?: unknown; [key: string]: any },
  payload: { captionLook?: unknown },
): CaptionLook {
  const draft =
    video.draft && typeof video.draft === 'object' ? (video.draft as { captionLook?: unknown }) : {}
  const manifest =
    video.manifest && typeof video.manifest === 'object'
      ? (video.manifest as { captionLook?: unknown })
      : {}
  return parseCaptionLook(payload.captionLook || draft.captionLook || manifest.captionLook)
}

export async function restyleCaptionsIfRequested(opts: {
  pb: PocketBase
  logger: Logger
  videoId: string
  video: VideoRow
  payload: { resume_from?: string; captionLook?: unknown }
}): Promise<boolean> {
  if (opts.payload.resume_from !== 'captions') return false

  const { log } = opts.logger
  const slug = String(opts.video.slug || opts.videoId)
  const orientation =
    opts.video.orientation === 'horizontal' ? 'horizontal' : 'vertical'
  const look = resolveCaptionLook(opts.video, opts.payload)
  const { workDir } = await prepareWorkDir(opts.videoId)

  await log({
    status: 'render',
    phase: 'render',
    percent: 80,
    etaSec: 40,
    message: 'Requemando subtítulos',
    line: `captions restyle · ${look.font} · ${look.sizePct}% · ${look.placement}`,
  })

  const srtName = String(opts.video.srt || '')
  if (!srtName) throw new Error('No hay SRT para reajustar subtítulos.')
  await downloadProtectedFile(opts.pb, opts.video, srtName, workDir, 'captions')

  const localCandidates = ['clean.mp4', 'with-logo.mp4', 'with-music.mp4', 'concat.mp4']
  let cleanPath = ''
  for (const name of localCandidates) {
    const path = join(workDir, name)
    if (await exists(path)) {
      cleanPath = path
      break
    }
  }
  const storedClean = String(opts.video.mp4_clean || '')
  if (!cleanPath && storedClean) {
    await downloadProtectedFile(opts.pb, opts.video, storedClean, workDir, 'clean')
    cleanPath = join(workDir, 'clean.mp4')
  }
  if (!cleanPath || !(await exists(cleanPath))) {
    throw new Error(
      'Este video no tiene master sin subtítulos. Rehacé voz y render una vez; a partir de ahí se puede reajustar solo el texto.',
    )
  }

  const keptClean = join(workDir, 'clean-keep.mp4')
  await copyFile(cleanPath, keptClean)
  const outputPath = join(workDir, 'final.mp4')
  await burnCaptionsOnMaster({
    input: keptClean,
    srtPath: join(workDir, 'captions.srt'),
    output: outputPath,
    cwd: workDir,
    orientation,
    look,
  })

  await log({
    phase: 'render',
    percent: 96,
    message: 'Subiendo MP4',
    line: 'upload mp4 restyle',
  })
  const megabytes = await uploadRenderOutputs(
    opts.pb,
    opts.videoId,
    slug,
    outputPath,
    join(workDir, 'captions.srt'),
    keptClean,
  )

  const draft =
    opts.video.draft && typeof opts.video.draft === 'object'
      ? { ...(opts.video.draft as object), captionLook: look }
      : { captionLook: look }
  const manifest =
    opts.video.manifest && typeof opts.video.manifest === 'object'
      ? { ...(opts.video.manifest as object), captionLook: look }
      : { captionLook: look }

  await withRetry(() =>
    opts.pb.collection('videos').update(opts.videoId, {
      status: 'ready',
      stage: 'ready',
      review_gate: '',
      error: '',
      draft,
      manifest,
      progress: appendProgress(opts.logger.snapshot(), {
        phase: 'ready',
        percent: 100,
        etaSec: 0,
        message: 'Subtítulos actualizados',
        line: `ready ${slug}.mp4 · restyle · ${megabytes} MB`,
      }),
    }),
  )

  return true
}
