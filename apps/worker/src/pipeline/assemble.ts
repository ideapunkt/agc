import { access, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { INTRO_SEC, OUTRO_SEC, VIDEO_FPS } from '@agc/shared'

const exec = promisify(execFile)

/** La locución termina 1.5 s antes que el video de la escena. */
export const SCENE_AUDIO_TAIL_SEC = 1.5

export type CaptionLook = {
  fontSize: number
  /** ASS alignment: 2 abajo, 5 centro, 8 arriba. */
  alignment: 2 | 5 | 8
  marginV: number
}

export type AssembleScene = {
  videoPath?: string
  imagePath?: string
  audioPath: string
  audioSec: number
}

export type AssembleOpts = {
  workDir: string
  orientation: 'horizontal' | 'vertical'
  bumper?: string
  logoPath?: string
  musicPath?: string
  musicVolume?: number
  outputPath: string
  srtPath: string
  scenes: AssembleScene[]
  captionLook?: CaptionLook
  onProgress?: (message: string, line: string, percent: number) => void | Promise<void>
}

function canvas(orientation: 'horizontal' | 'vertical') {
  return orientation === 'vertical' ? { w: 720, h: 1280 } : { w: 1280, h: 720 }
}

function fitVf(w: number, h: number) {
  return `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${VIDEO_FPS},format=yuv420p,setsar=1`
}

async function exists(path?: string) {
  if (!path) return false
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function ffmpeg(args: string[], opts?: { cwd?: string; timeout?: number }) {
  const bin = process.env.FFMPEG_PATH || 'ffmpeg'
  const timeout = opts?.timeout ?? 180_000
  const argv = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args]
  await new Promise<void>((resolve, reject) => {
    const child = spawn(bin, argv, { cwd: opts?.cwd, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk)
      if (stderr.length > 8000) stderr = stderr.slice(-4000)
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`ffmpeg timeout ${Math.round(timeout / 1000)}s: ${stderr.slice(-400)}`))
    }, timeout)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (code === 0) {
        resolve()
        return
      }
      reject(
        new Error(
          `ffmpeg: ${(stderr || signal || `exit ${code}`).replace(/\s+/g, ' ').slice(-900)}`,
        ),
      )
    })
  })
}

export async function probeDuration(path: string) {
  const ffprobe = process.env.FFPROBE_PATH || 'ffprobe'
  try {
    const { stdout } = await exec(ffprobe, [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      path,
    ])
    const n = Number(stdout.trim())
    return Number.isFinite(n) && n > 0.05 ? n : 0
  } catch {
    return 0
  }
}

function h264Args(w: number, h: number) {
  return [
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(VIDEO_FPS),
    '-s',
    `${w}x${h}`,
    '-movflags',
    '+faststart',
  ]
}

async function encodePictureFromVideo(opts: {
  input: string
  output: string
  durationSec: number
  w: number
  h: number
}) {
  const inputDur = await probeDuration(opts.input)
  const padSec = Math.max(0, opts.durationSec - inputDur + 0.05)
  const vf =
    padSec > 0.05
      ? `${fitVf(opts.w, opts.h)},tpad=stop_mode=clone:stop_duration=${padSec.toFixed(3)}`
      : fitVf(opts.w, opts.h)
  const args = [
    '-i',
    opts.input,
    '-an',
    '-vf',
    vf,
    '-t',
    opts.durationSec.toFixed(3),
    ...h264Args(opts.w, opts.h),
    opts.output,
  ]
  try {
    await ffmpeg(args)
  } catch {
    await ffmpeg([
      '-stream_loop',
      '-1',
      '-i',
      opts.input,
      '-an',
      '-vf',
      fitVf(opts.w, opts.h),
      '-t',
      opts.durationSec.toFixed(3),
      ...h264Args(opts.w, opts.h),
      opts.output,
    ])
  }
}

async function encodePictureFromImage(opts: {
  input: string
  output: string
  durationSec: number
  w: number
  h: number
}) {
  await ffmpeg([
    '-loop',
    '1',
    '-i',
    opts.input,
    '-an',
    '-vf',
    fitVf(opts.w, opts.h),
    '-t',
    opts.durationSec.toFixed(3),
    ...h264Args(opts.w, opts.h),
    opts.output,
  ])
}

async function encodeColorCard(opts: {
  output: string
  durationSec: number
  w: number
  h: number
  logoPath?: string
}) {
  const color = `color=c=0x0c0c0c:s=${opts.w}x${opts.h}:d=${opts.durationSec.toFixed(3)}:r=${VIDEO_FPS}`
  if (opts.logoPath && (await exists(opts.logoPath))) {
    await ffmpeg([
      '-f',
      'lavfi',
      '-i',
      color,
      '-i',
      opts.logoPath,
      '-filter_complex',
      `[1:v]scale=w='min(iw,${Math.round(opts.w * 0.42)})':h=-1[logo];[0:v][logo]overlay=(W-w)/2:(H-h)/2`,
      '-t',
      opts.durationSec.toFixed(3),
      '-an',
      ...h264Args(opts.w, opts.h),
      opts.output,
    ])
    return
  }
  await ffmpeg([
    '-f',
    'lavfi',
    '-i',
    color,
    '-t',
    opts.durationSec.toFixed(3),
    '-an',
    ...h264Args(opts.w, opts.h),
    opts.output,
  ])
}

async function addSilentAudio(opts: { input: string; output: string; durationSec: number; w: number; h: number }) {
  await ffmpeg([
    '-i',
    opts.input,
    '-f',
    'lavfi',
    '-i',
    `anullsrc=r=44100:cl=stereo:d=${opts.durationSec.toFixed(3)}`,
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ac',
    '2',
    '-ar',
    '44100',
    '-t',
    opts.durationSec.toFixed(3),
    '-shortest',
    opts.output,
  ])
}

async function muxScene(opts: {
  picture: string
  audio: string
  output: string
  durationSec: number
}) {
  await ffmpeg([
    '-i',
    opts.picture,
    '-i',
    opts.audio,
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ac',
    '2',
    '-ar',
    '44100',
    '-t',
    opts.durationSec.toFixed(3),
    opts.output,
  ])
}

async function concatMp4s(opts: { files: string[]; output: string; cwd: string; w: number; h: number }) {
  const listPath = join(opts.cwd, 'concat.txt')
  const body = opts.files.map((file) => `file '${file.replace(/'/g, "'\\''")}'`).join('\n')
  await writeFile(listPath, body, 'utf8')
  try {
    await ffmpeg(
      ['-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', opts.output],
      { cwd: opts.cwd, timeout: 240_000 },
    )
  } catch {
    await ffmpeg(
      [
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        listPath,
        ...h264Args(opts.w, opts.h),
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        opts.output,
      ],
      { cwd: opts.cwd, timeout: 300_000 },
    )
  }
}

async function mixMusic(opts: {
  input: string
  music: string
  volume: number
  durationSec: number
  output: string
}) {
  const dur = opts.durationSec.toFixed(3)
  await ffmpeg(
    [
      '-i',
      opts.input,
      '-t',
      dur,
      '-i',
      opts.music,
      '-filter_complex',
      `[1:a]volume=${opts.volume}[bg];[0:a][bg]amix=inputs=2:duration=shortest:dropout_transition=0[a]`,
      '-map',
      '0:v',
      '-map',
      '[a]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-shortest',
      '-t',
      dur,
      opts.output,
    ],
    { timeout: 25_000 },
  )
}

async function overlayLogo(opts: { input: string; logo: string; output: string; w: number }) {
  const maxW = Math.round(opts.w * 0.22)
  await ffmpeg(
    [
      '-i',
      opts.input,
      '-i',
      opts.logo,
      '-filter_complex',
      `[1:v]scale=w='min(iw,${maxW})':h=-1[logo];[0:v][logo]overlay=W-w-24:24[v]`,
      '-map',
      '[v]',
      '-map',
      '0:a',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'copy',
      opts.output,
    ],
    { timeout: 90_000 },
  )
}

function captionStyle(orientation: 'horizontal' | 'vertical', look?: CaptionLook) {
  const alignment = look?.alignment ?? 2
  const fontSize = look?.fontSize ?? (orientation === 'vertical' ? 30 : 28)
  const marginV = look?.marginV ?? (orientation === 'vertical' ? 96 : 64)
  return [
    'FontName=Liberation Sans',
    `FontSize=${fontSize}`,
    'PrimaryColour=&H00FFFFFF',
    'OutlineColour=&H80000000',
    'BackColour=&H80000000',
    'BorderStyle=3',
    'Outline=2',
    'Shadow=0',
    `Alignment=${alignment}`,
    `MarginV=${marginV}`,
    'MarginL=48',
    'MarginR=48',
  ].join(',')
}

async function burnSubtitles(opts: {
  input: string
  srtName: string
  output: string
  cwd: string
  orientation: 'horizontal' | 'vertical'
  look?: CaptionLook
}) {
  const style = captionStyle(opts.orientation, opts.look)
  await ffmpeg(
    [
      '-i',
      opts.input,
      '-vf',
      `subtitles=${opts.srtName}:charenc=UTF-8:force_style='${style}'`,
      '-c:a',
      'copy',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      opts.output,
    ],
    { cwd: opts.cwd, timeout: 90_000 },
  )
}

/**
 * Montaje clásico: video de cada escena (1.5 s más largo que la voz),
 * mux por toma, concat, música, logo y subtítulos. Sin Chrome.
 */
export async function assembleTimeline(opts: AssembleOpts) {
  const { w, h } = canvas(opts.orientation)
  const bumper = opts.bumper === 'in_out' || opts.bumper === 'out' ? opts.bumper : 'none'
  const hasIntro = bumper === 'in_out'
  const hasOutro = bumper === 'in_out' || bumper === 'out'
  const notify = opts.onProgress || (async () => undefined)

  const muxed: string[] = []
  const offsets: number[] = []
  let cursor = hasIntro ? INTRO_SEC : 0

  if (hasIntro) {
    const introPic = join(opts.workDir, 'bumper-in-pic.mp4')
    const intro = join(opts.workDir, 'bumper-in.mp4')
    await notify('Cortinilla de entrada', 'ffmpeg bumper in', 58)
    await encodeColorCard({
      output: introPic,
      durationSec: INTRO_SEC,
      w,
      h,
      logoPath: opts.logoPath,
    })
    await addSilentAudio({ input: introPic, output: intro, durationSec: INTRO_SEC, w, h })
    muxed.push(intro)
  }

  for (let i = 0; i < opts.scenes.length; i++) {
    const scene = opts.scenes[i]!
    const pictureDur = Math.max(scene.audioSec + SCENE_AUDIO_TAIL_SEC, scene.audioSec + 0.8)
    const pic = join(opts.workDir, `scene-${i}-pic.mp4`)
    const mux = join(opts.workDir, `scene-${i}.mp4`)
    offsets.push(cursor)
    await notify(
      `Montando escena ${i + 1}/${opts.scenes.length}`,
      `ffmpeg escena ${i + 1} · video ${pictureDur.toFixed(1)}s · audio ${scene.audioSec.toFixed(1)}s`,
      58 + Math.round(((i + 0.4) / Math.max(1, opts.scenes.length)) * 22),
    )

    const hasVideo = await exists(scene.videoPath)
    const hasImage = await exists(scene.imagePath)
    if (hasVideo) {
      await encodePictureFromVideo({
        input: scene.videoPath!,
        output: pic,
        durationSec: pictureDur,
        w,
        h,
      })
    } else if (hasImage) {
      await encodePictureFromImage({
        input: scene.imagePath!,
        output: pic,
        durationSec: pictureDur,
        w,
        h,
      })
    } else {
      await encodeColorCard({ output: pic, durationSec: pictureDur, w, h, logoPath: opts.logoPath })
    }
    await muxScene({ picture: pic, audio: scene.audioPath, output: mux, durationSec: pictureDur })
    muxed.push(mux)
    cursor += pictureDur
    await notify(
      `Escena ${i + 1} lista`,
      `ffmpeg escena ${i + 1} OK`,
      58 + Math.round(((i + 1) / Math.max(1, opts.scenes.length)) * 22),
    )
  }

  if (hasOutro) {
    const outroPic = join(opts.workDir, 'bumper-out-pic.mp4')
    const outro = join(opts.workDir, 'bumper-out.mp4')
    await notify('Cortinilla de salida', 'ffmpeg bumper out', 82)
    await encodeColorCard({
      output: outroPic,
      durationSec: OUTRO_SEC,
      w,
      h,
      logoPath: opts.logoPath,
    })
    await addSilentAudio({ input: outroPic, output: outro, durationSec: OUTRO_SEC, w, h })
    muxed.push(outro)
    cursor += OUTRO_SEC
  }

  const body = join(opts.workDir, 'concat.mp4')
  await notify('Uniendo escenas', `ffmpeg concat START · ${muxed.length} tomas · ${cursor.toFixed(0)}s`, 84)
  const concatAt = Date.now()
  await concatMp4s({ files: muxed, output: body, cwd: opts.workDir, w, h })
  await notify('Escenas unidas', `ffmpeg concat OK ${Date.now() - concatAt}ms`, 85)

  let current = body
  if (opts.musicPath && (await exists(opts.musicPath))) {
    const withMusic = join(opts.workDir, 'with-music.mp4')
    await notify('Mezclando música', 'ffmpeg mix-music START', 86)
    const mixAt = Date.now()
    try {
      await mixMusic({
        input: current,
        music: opts.musicPath,
        volume: opts.musicVolume ?? 0.16,
        durationSec: cursor,
        output: withMusic,
      })
      current = withMusic
      await notify('Música lista', `ffmpeg mix-music OK ${Date.now() - mixAt}ms`, 88)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.warn('música omitida:', msg)
      await notify('Música omitida', `ffmpeg mix-music SKIP · ${msg.slice(0, 140)}`, 88)
    }
  } else {
    await notify('Sin cama musical', 'ffmpeg mix-music SKIP · no hay pista', 88)
  }

  if (opts.logoPath && (await exists(opts.logoPath))) {
    const withLogo = join(opts.workDir, 'with-logo.mp4')
    await notify('Superponiendo logo', `ffmpeg overlay START ${basename(opts.logoPath)}`, 90)
    const logoAt = Date.now()
    try {
      await overlayLogo({ input: current, logo: opts.logoPath, output: withLogo, w })
      current = withLogo
      await notify('Logo listo', `ffmpeg overlay OK ${Date.now() - logoAt}ms`, 92)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.warn('logo omitido:', msg)
      await notify('Logo omitido', `ffmpeg overlay SKIP · ${msg.slice(0, 140)}`, 92)
    }
  }

  const srtName = basename(opts.srtPath)
  await notify('Quemando subtítulos', `ffmpeg subtitles START ${srtName}`, 94)
  const subAt = Date.now()
  try {
    await burnSubtitles({
      input: current,
      srtName,
      output: opts.outputPath,
      cwd: opts.workDir,
      orientation: opts.orientation,
      look: opts.captionLook,
    })
    await notify('Subtítulos listos', `ffmpeg subtitles OK ${Date.now() - subAt}ms`, 97)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn('subtítulos omitidos:', msg)
    await notify('Subtítulos omitidos', `ffmpeg subtitles SKIP · ${msg.slice(0, 140)}`, 96)
    await ffmpeg(['-i', current, '-c', 'copy', opts.outputPath], { cwd: opts.workDir, timeout: 30_000 })
  }

  if (!(await exists(opts.outputPath))) {
    await ffmpeg(['-i', current, '-c', 'copy', opts.outputPath], { cwd: opts.workDir, timeout: 30_000 })
  }

  return { durationSec: cursor, offsets }
}
