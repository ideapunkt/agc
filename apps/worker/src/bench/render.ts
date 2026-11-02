/**
 * Mide el render de Remotion sin depender de jobs reales: renderiza un props JSON N veces y
 * guarda tiempo, éxito y memoria del proceso en un archivo, para comparar antes y después de un cambio.
 *
 *   npm run bench:render -w @agc/worker -- --props bench/motion-vertical.json --runs 3
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { renderAgcVideo, type RenderProps } from '../pipeline/render.js'

function arg(name: string, fallback: string) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback
}

type Run = { run: number; ok: boolean; seconds: number; frames: number; fps: number; peakRssMb: number; error?: string }

async function main() {
  const propsPath = resolve(arg('props', 'bench/motion-vertical.json'))
  const runs = Math.max(1, Number(arg('runs', '3')) || 3)
  const outFile = resolve(arg('out', 'bench/results.json'))
  const props = JSON.parse(await readFile(propsPath, 'utf8')) as RenderProps
  const frames = props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)
  const publicDir = await mkdtemp(join(tmpdir(), 'agc-bench-public-'))
  const outDir = await mkdtemp(join(tmpdir(), 'agc-bench-out-'))
  const results: Run[] = []
  try {
    for (let run = 1; run <= runs; run++) {
      let peak = process.memoryUsage().rss
      const sampler = setInterval(() => {
        peak = Math.max(peak, process.memoryUsage().rss)
      }, 500)
      const started = Date.now()
      try {
        await renderAgcVideo({ props, outputPath: join(outDir, `bench-${run}.mp4`), publicDir })
        const seconds = (Date.now() - started) / 1000
        results.push({ run, ok: true, seconds: Math.round(seconds * 10) / 10, frames, fps: Math.round((frames / seconds) * 10) / 10, peakRssMb: Math.round(peak / 1048576) })
      } catch (err) {
        results.push({ run, ok: false, seconds: Math.round((Date.now() - started) / 100) / 10, frames, fps: 0, peakRssMb: Math.round(peak / 1048576), error: err instanceof Error ? err.message.slice(0, 200) : String(err) })
      } finally {
        clearInterval(sampler)
      }
      const last = results[results.length - 1]!
      console.log(`run ${run}/${runs} · ${last.ok ? 'ok' : 'FALLÓ'} · ${last.seconds}s · ${last.fps} fps · rss ${last.peakRssMb} MB${last.error ? ` · ${last.error}` : ''}`)
    }
  } finally {
    await rm(publicDir, { recursive: true, force: true })
    await rm(outDir, { recursive: true, force: true })
  }
  const okRuns = results.filter((r) => r.ok)
  const summary = {
    when: new Date().toISOString(),
    props: propsPath,
    orientation: props.orientation,
    runs: results.length,
    failures: results.length - okRuns.length,
    avgSeconds: okRuns.length ? Math.round((okRuns.reduce((s, r) => s + r.seconds, 0) / okRuns.length) * 10) / 10 : null,
    maxRssMb: Math.max(0, ...results.map((r) => r.peakRssMb)),
    results,
  }
  await mkdir(resolve(outFile, '..'), { recursive: true })
  let history: unknown[] = []
  try {
    history = JSON.parse(await readFile(outFile, 'utf8')) as unknown[]
  } catch {
    history = []
  }
  await writeFile(outFile, JSON.stringify([...history, summary], null, 1))
  console.log(`\n${summary.failures} fallos de ${summary.runs} · media ${summary.avgSeconds ?? '–'} s · pico de memoria ${summary.maxRssMb} MB · guardado en ${outFile}`)
  process.exit(summary.failures ? 1 : 0)
}

void main()
