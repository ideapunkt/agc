#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '../packages/remotion/public/music')
mkdirSync(dir, { recursive: true })

const beds = {
  upbeat: [
    "aevalsrc=exprs='0.38*sin(2*PI*110*t)*(0.55+0.45*sin(2*PI*2*t))':d=45:s=44100",
    "aevalsrc=exprs='0.16*sin(2*PI*220*t)+0.12*sin(2*PI*277.2*t)':d=45:s=44100",
    'anoisesrc=d=45:c=pink:r=44100:a=0.04',
    '[0][1][2]amix=inputs=3:duration=longest:normalize=0,highpass=f=60,lowpass=f=4200,alimiter=limit=0.65,aformat=channel_layouts=stereo',
  ],
  calm: [
    "aevalsrc=exprs='0.22*sin(2*PI*174.6*t)+0.16*sin(2*PI*220*t)+0.1*sin(2*PI*261.6*t)':d=45:s=44100",
    '[0]aecho=0.8:0.88:60:0.3,tremolo=f=0.25:d=0.25,lowpass=f=2400,alimiter=limit=0.55,aformat=channel_layouts=stereo',
  ],
  cinematic: [
    "aevalsrc=exprs='0.28*sin(2*PI*55*t)+0.18*sin(2*PI*82.4*t)+0.1*sin(2*PI*110*t)*(0.6+0.4*sin(2*PI*0.15*t))':d=45:s=44100",
    '[0]aecho=0.7:0.8:120:0.25,lowpass=f=1800,alimiter=limit=0.6,aformat=channel_layouts=stereo',
  ],
  real_estate: [
    "aevalsrc=exprs='0.24*sin(2*PI*130.8*t)*(0.7+0.3*sin(2*PI*1*t))+0.14*sin(2*PI*164.8*t)+0.1*sin(2*PI*196*t)':d=45:s=44100",
    '[0]aecho=0.75:0.85:50:0.25,lowpass=f=2800,alimiter=limit=0.58,aformat=channel_layouts=stereo',
  ],
}

function generate(key) {
  const dest = join(dir, `${key}.mp3`)
  if (existsSync(dest)) return dest
  const spec = beds[key]
  if (!spec) return ''
  const inputs = spec.slice(0, -1).flatMap((expr) => ['-f', 'lavfi', '-i', expr])
  const result = spawnSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', spec.at(-1), '-b:a', '160k', dest],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) throw new Error(`ffmpeg falló generando ${key}`)
  return dest
}

for (const key of Object.keys(beds)) generate(key)
console.log(`música lista en ${dir}`)
