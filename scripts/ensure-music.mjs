#!/usr/bin/env node
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '../packages/remotion/public/music')
mkdirSync(dir, { recursive: true })

const INCOMPETECH = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'

/** Pistas locales: Kevin MacLeod (CC BY 4.0) + camas Pixabay Content License. */
const TRACKS = [
  { key: 'upbeat', url: INCOMPETECH + encodeURIComponent('Carefree.mp3') },
  { key: 'calm', url: INCOMPETECH + encodeURIComponent('Dreamy Flashback.mp3') },
  { key: 'cinematic', url: INCOMPETECH + encodeURIComponent('Impact Moderato.mp3') },
  { key: 'real_estate', url: INCOMPETECH + encodeURIComponent('Somewhere Sunny.mp3') },
  { key: 'corporate', url: INCOMPETECH + encodeURIComponent('Local Forecast.mp3') },
  { key: 'playful', url: INCOMPETECH + encodeURIComponent('Fluffing a Duck.mp3') },
  { key: 'hopeful', url: INCOMPETECH + encodeURIComponent('Bright Wish.mp3') },
  { key: 'acoustic', url: INCOMPETECH + encodeURIComponent('Easy Lemon.mp3') },
  { key: 'march', url: INCOMPETECH + encodeURIComponent('Bumbly March.mp3') },
  { key: 'mystery', url: INCOMPETECH + encodeURIComponent('Hidden Agenda.mp3') },

  { key: 'px_lofi', url: 'https://cdn.pixabay.com/audio/2023/07/30/audio_e0908e8569.mp3' },
  { key: 'px_lofi_book', url: 'https://cdn.pixabay.com/audio/2024/01/15/audio_9914e58808.mp3' },
  { key: 'px_slow', url: 'https://cdn.pixabay.com/audio/2024/06/25/audio_7bfb8d2ab0.mp3' },
  { key: 'px_dreams', url: 'https://cdn.pixabay.com/audio/2024/11/29/audio_45bbd49c34.mp3' },
  { key: 'px_night', url: 'https://cdn.pixabay.com/audio/2023/01/01/audio_816821e627.mp3' },
  { key: 'px_forest', url: 'https://cdn.pixabay.com/audio/2024/01/05/audio_df760de79f.mp3' },
  { key: 'px_eona', url: 'https://cdn.pixabay.com/audio/2025/05/29/audio_b92a610839.mp3' },
  { key: 'px_gardens', url: 'https://cdn.pixabay.com/audio/2025/02/19/audio_3b45f7d855.mp3' },
  { key: 'px_piano', url: 'https://cdn.pixabay.com/audio/2024/10/28/audio_6438122991.mp3' },
  { key: 'px_ethereal', url: 'https://cdn.pixabay.com/audio/2024/03/08/audio_6dff602fae.mp3' },

  { key: 'px_corp_soft', url: 'https://cdn.pixabay.com/audio/2025/09/23/audio_ec4233c461.mp3' },
  { key: 'px_corporate', url: 'https://cdn.pixabay.com/audio/2025/12/12/audio_6b1fec2dff.mp3' },
  { key: 'px_corp_up', url: 'https://cdn.pixabay.com/audio/2025/09/07/audio_1dcbce3454.mp3' },
  { key: 'px_corp_nc', url: 'https://cdn.pixabay.com/audio/2025/12/10/audio_737472d9be.mp3' },
  { key: 'px_doc', url: 'https://cdn.pixabay.com/audio/2023/10/03/audio_ff0e1ce26c.mp3' },
  { key: 'px_tech', url: 'https://cdn.pixabay.com/audio/2024/09/16/audio_a10608d6cd.mp3' },
  { key: 'px_eco', url: 'https://cdn.pixabay.com/audio/2023/04/08/audio_5fd3e66ac3.mp3' },
  { key: 'px_design', url: 'https://cdn.pixabay.com/audio/2025/05/20/audio_ec1f11ca43.mp3' },

  { key: 'px_better', url: 'https://cdn.pixabay.com/audio/2024/01/16/audio_e2b992254f.mp3' },
  { key: 'px_upbeat_px', url: 'https://cdn.pixabay.com/audio/2025/11/08/audio_6dfb853ab5.mp3' },
  { key: 'px_energy', url: 'https://cdn.pixabay.com/audio/2025/07/20/audio_d39b1267f3.mp3' },
  { key: 'px_miracle', url: 'https://cdn.pixabay.com/audio/2023/01/06/audio_d74b2d0ff4.mp3' },
  { key: 'px_powerful', url: 'https://cdn.pixabay.com/audio/2022/10/05/audio_686ddcce85.mp3' },
  { key: 'px_drop', url: 'https://cdn.pixabay.com/audio/2022/10/25/audio_3ea72d75c6.mp3' },
  { key: 'px_afro', url: 'https://cdn.pixabay.com/audio/2022/04/27/audio_67bcf729cf.mp3' },
  { key: 'px_amapiano', url: 'https://cdn.pixabay.com/audio/2023/05/07/audio_a614cb257b.mp3' },

  { key: 'px_vlog', url: 'https://cdn.pixabay.com/audio/2023/02/27/audio_5d7788ef2d.mp3' },
  { key: 'px_vlog_beat', url: 'https://cdn.pixabay.com/audio/2025/06/04/audio_cdce856ddb.mp3' },
  { key: 'px_vlog_ad', url: 'https://cdn.pixabay.com/audio/2024/12/09/audio_5c5be993bd.mp3' },
  { key: 'px_lifestyle', url: 'https://cdn.pixabay.com/audio/2023/02/03/audio_534a89f910.mp3' },
  { key: 'px_travel', url: 'https://cdn.pixabay.com/audio/2024/04/14/audio_5d6668b1f0.mp3' },
  { key: 'px_weeknds', url: 'https://cdn.pixabay.com/audio/2022/10/12/audio_061cead49a.mp3' },
  { key: 'px_flow', url: 'https://cdn.pixabay.com/audio/2024/05/24/audio_46382ae035.mp3' },

  { key: 'px_epic', url: 'https://cdn.pixabay.com/audio/2025/12/10/audio_cdd263b180.mp3' },
  { key: 'px_cinema_px', url: 'https://cdn.pixabay.com/audio/2025/11/10/audio_2b5b4b8f9c.mp3' },
  { key: 'px_trailer', url: 'https://cdn.pixabay.com/audio/2021/10/15/audio_2320f2b0bc.mp3' },
  { key: 'px_drama', url: 'https://cdn.pixabay.com/audio/2023/01/27/audio_e649bbdf58.mp3' },
  { key: 'px_mystery_px', url: 'https://cdn.pixabay.com/audio/2022/12/29/audio_265ab80d58.mp3' },
  { key: 'px_risk', url: 'https://cdn.pixabay.com/audio/2023/01/27/audio_3d61eda8c6.mp3' },
  { key: 'px_longway', url: 'https://cdn.pixabay.com/audio/2023/09/13/audio_ee2221f74c.mp3' },

  { key: 'px_cyber', url: 'https://cdn.pixabay.com/audio/2025/04/21/audio_ed6f0ed574.mp3' },
  { key: 'px_future', url: 'https://cdn.pixabay.com/audio/2023/04/17/audio_ae4d57086a.mp3' },
  { key: 'px_infinity', url: 'https://cdn.pixabay.com/audio/2022/10/18/audio_31c2730e64.mp3' },
  { key: 'px_bass', url: 'https://cdn.pixabay.com/audio/2024/07/30/audio_09a1a55404.mp3' },
  { key: 'px_garage', url: 'https://cdn.pixabay.com/audio/2023/08/21/audio_802aa722fc.mp3' },
  { key: 'px_jungle', url: 'https://cdn.pixabay.com/audio/2025/05/21/audio_fa20813ea6.mp3' },
  { key: 'px_break', url: 'https://cdn.pixabay.com/audio/2023/10/24/audio_9408f7326a.mp3' },

  { key: 'px_summer', url: 'https://cdn.pixabay.com/audio/2023/06/06/audio_cbcfcb18e6.mp3' },
  { key: 'px_nature', url: 'https://cdn.pixabay.com/audio/2022/10/14/audio_9939f792cb.mp3' },
  { key: 'px_soul', url: 'https://cdn.pixabay.com/audio/2023/05/09/audio_3dc71287de.mp3' },

  { key: 'px_funk', url: 'https://cdn.pixabay.com/audio/2024/04/12/audio_3118cb3f2a.mp3' },
  { key: 'px_fashion', url: 'https://cdn.pixabay.com/audio/2022/12/27/audio_d6b5851a2b.mp3' },
  { key: 'px_fresh', url: 'https://cdn.pixabay.com/audio/2025/03/18/audio_5834a77ab9.mp3' },
  { key: 'px_playful_px', url: 'https://cdn.pixabay.com/audio/2025/09/30/audio_43a4d0966c.mp3' },
  { key: 'px_kids', url: 'https://cdn.pixabay.com/audio/2025/09/08/audio_7e9f339833.mp3' },

  { key: 'px_news', url: 'https://cdn.pixabay.com/audio/2025/10/14/audio_7a423da5ba.mp3' },
]

const MIN_BYTES = 40_000

function isGood(dest) {
  try {
    return existsSync(dest) && statSync(dest).size > MIN_BYTES
  } catch {
    return false
  }
}

async function download(track) {
  const dest = join(dir, `${track.key}.mp3`)
  if (isGood(dest)) return { key: track.key, dest, skipped: true }
  const part = `${dest}.part`
  console.log(`descargando ${track.key}`)
  const res = await fetch(track.url, {
    headers: {
      'User-Agent': 'AGC-music-catalog/1.0',
      Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
    },
  })
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status}`)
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
  if (!isGood(dest)) throw new Error('quedó demasiado chico')
  return { key: track.key, dest, skipped: false }
}

const failed = []
let downloaded = 0
let kept = 0
for (const track of TRACKS) {
  try {
    const result = await download(track)
    if (result.skipped) kept += 1
    else downloaded += 1
  } catch (err) {
    failed.push(`${track.key}: ${err.message}`)
    console.warn(`omitida ${track.key}: ${err.message}`)
  }
}

console.log(`música lista en ${dir} · ${downloaded} nuevas · ${kept} ya estaban · ${failed.length} fallidas`)
if (failed.length && downloaded + kept === 0) {
  process.exit(1)
}
