#!/usr/bin/env node
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '../packages/remotion/public/music')
mkdirSync(dir, { recursive: true })

const BASE = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'
/** Pistas CC BY 4.0 de Kevin MacLeod. Mínimo 1.2 MB para no quedarnos con las camas sintéticas viejas. */
const TRACKS = [
  { key: 'upbeat', remote: 'Carefree.mp3' },
  { key: 'calm', remote: 'Dreamy Flashback.mp3' },
  { key: 'cinematic', remote: 'Impact Moderato.mp3' },
  { key: 'real_estate', remote: 'Somewhere Sunny.mp3' },
  { key: 'corporate', remote: 'Local Forecast.mp3' },
  { key: 'playful', remote: 'Fluffing a Duck.mp3' },
  { key: 'hopeful', remote: 'Bright Wish.mp3' },
  { key: 'acoustic', remote: 'Easy Lemon.mp3' },
  { key: 'march', remote: 'Bumbly March.mp3' },
  { key: 'mystery', remote: 'Hidden Agenda.mp3' },
]

function isGood(dest) {
  try {
    return existsSync(dest) && statSync(dest).size > 1_200_000
  } catch {
    return false
  }
}

async function download(track) {
  const dest = join(dir, `${track.key}.mp3`)
  if (isGood(dest)) return dest
  const url = BASE + encodeURIComponent(track.remote)
  const part = `${dest}.part`
  console.log(`descargando ${track.key} ← ${track.remote}`)
  const res = await fetch(url)
  if (!res.ok || !res.body) {
    throw new Error(`no se pudo bajar ${track.key}: HTTP ${res.status}`)
  }
  try {
    await pipeline(Readable.fromWeb(res.body), createWriteStream(part))
  } catch (err) {
    try {
      unlinkSync(part)
    } catch {
      /* ignore */
    }
    throw err
  }
  renameSync(part, dest)
  if (!isGood(dest)) throw new Error(`${track.key} quedó demasiado chico`)
  return dest
}

for (const track of TRACKS) await download(track)
console.log(`música lista en ${dir}`)
