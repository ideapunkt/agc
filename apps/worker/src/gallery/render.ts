/**
 * Renderiza la galería de vistas previas: un still de cada tipo de escena en cada look.
 * Se corre a mano cuando cambian los looks o las escenas y deja las imágenes en la web.
 *
 *   npm run gallery:render -w @agc/worker
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { renderStill, selectComposition } from '@remotion/renderer'
import { remotionLookProps, VIDEO_LOOK_CATALOG } from '@agc/shared'
import { bundleRemotion, chromeExecutable, compositorLimits, type RenderProps } from '../pipeline/render.js'

const outFlag = process.argv.indexOf('--out')
const OUT_DIR = resolve((outFlag >= 0 && process.argv[outFlag + 1]) || '../web/public/gallery')
/** Solo la imagen final en vertical: lo que compara `gallery:check` contra la galería guardada. */
const FINAL_ONLY = process.argv.includes('--final')
const SCENE_FRAMES = 96
/** Frame dentro de la escena donde ya terminó de entrar. */
const SHOT_FRAME = 72
/** Fotogramas intermedios (`<tipo>-1.jpg`…) que la galería recorre al pasar el ratón; el último es `<tipo>.jpg`. */
const PREVIEW_FRAMES = [8, 20, 34, 52]

type Sample = { type: string; label?: string; data: Record<string, unknown> }

export const GALLERY_SAMPLES: Sample[] = [
  { type: 'title', label: 'Mercado 2026', data: { title: 'Comprar en la costa nunca fue tan accesible', subtitle: 'Tres claves para decidir bien' } },
  { type: 'stat', data: { value: 18400, suffix: ' €/m²', caption: 'Subida anual en zonas premium' } },
  { type: 'list', data: { heading: 'Antes de comprar', items: ['Revisa la zona', 'Compara precios', 'Pide asesoría', 'Negocia con datos'] } },
  { type: 'quote', data: { text: 'Cerramos en dos semanas y sin sorpresas', author: 'María, compradora' } },
  { type: 'compare', data: { heading: 'Comprar o alquilar', left: { title: 'Comprar', points: ['Patrimonio propio', 'Cuota fija'] }, right: { title: 'Alquilar', points: ['Flexibilidad', 'Sin entrada'] } } },
  { type: 'chart', data: { heading: 'Subida por zona', unit: '%', items: [{ label: 'Centro', value: 8 }, { label: 'Costa', value: 12 }, { label: 'Norte', value: 5 }, { label: 'Sur', value: 9 }] } },
  { type: 'timeline', data: { heading: 'Cómo se compra', steps: [{ label: 'Visita' }, { label: 'Oferta' }, { label: 'Arras' }, { label: 'Escritura' }] } },
  { type: 'kinetic', data: { text: 'Decide con datos, no con prisa', emphasis: ['datos'] } },
  { type: 'terminal', data: { title: 'terminal', lines: ['$ npm run build', 'compilando…', '✓ listo en 2.4 s'] } },
  { type: 'badge', data: { kicker: 'Capítulo 1', title: 'Primeros pasos', icon: 'star' } },
  { type: 'progress', data: { value: 72, style: 'ring', heading: 'Objetivo anual', caption: 'Vamos por buen camino' } },
  { type: 'highlight', data: { text: 'Lo que importa es decidir con información y con tiempo.', marks: ['información', 'tiempo'], source: 'Guía del comprador' } },
  { type: 'cta', data: { title: 'Hablemos de tu próxima casa', button: 'Agenda hoy' } },
]

async function main() {
  const publicDir = await mkdtemp(join(tmpdir(), 'agc-gallery-public-'))
  try {
    const serveUrl = await bundleRemotion(publicDir)
    let count = 0
    for (const look of VIDEO_LOOK_CATALOG) {
     for (const orientation of FINAL_ONLY ? (['vertical'] as const) : (['vertical', 'horizontal'] as const)) {
      const horizontal = orientation === 'horizontal'
      const props: RenderProps = {
        title: 'Galería',
        sourceDomain: '',
        orientation,
        bumper: 'none',
        brandName: 'agc',
        contactUrl: 'agc.example.com',
        contactPhone: '+34 600 000 000',
        showCaptions: false,
        videoLook: remotionLookProps(look),
        scenes: GALLERY_SAMPLES.map((sample) => ({
          audioSrc: '',
          durationInFrames: SCENE_FRAMES,
          onScreenTitle: '',
          captions: [],
          type: sample.type,
          label: sample.label || '',
          data: sample.data,
        })),
      } as unknown as RenderProps
      const composition = await selectComposition({
        serveUrl,
        id: horizontal ? 'AgcHorizontal' : 'AgcVertical',
        inputProps: props,
        ...compositorLimits,
        ...chromeExecutable(),
      })
      const dir = join(OUT_DIR, look.key, ...(horizontal ? ['h'] : []))
      await mkdir(dir, { recursive: true })
      for (const [index, sample] of GALLERY_SAMPLES.entries()) {
        // La vista horizontal solo guarda la imagen final.
        const shots = horizontal || FINAL_ONLY ? [SHOT_FRAME] : [...PREVIEW_FRAMES, SHOT_FRAME]
        for (const [n, shot] of shots.entries()) {
          await renderStill({
            composition,
            serveUrl,
            inputProps: props,
            frame: index * SCENE_FRAMES + shot,
            output: join(dir, n === shots.length - 1 ? `${sample.type}.jpg` : `${sample.type}-${n + 1}.jpg`),
            imageFormat: 'jpeg',
            jpegQuality: 68,
            scale: 0.5,
            ...compositorLimits,
            ...chromeExecutable(),
          })
          count += 1
        }
      }
      console.log(`✓ ${look.key} · ${orientation} · ${GALLERY_SAMPLES.length} escenas`)
     }
    }
    await writeFile(
      join(OUT_DIR, 'manifest.json'),
      JSON.stringify({ generatedAt: new Date().toISOString(), looks: VIDEO_LOOK_CATALOG.map((l) => l.key), types: GALLERY_SAMPLES.map((s) => s.type), previewFrames: PREVIEW_FRAMES.length, horizontal: true }, null, 1),
    )
    console.log(`\n${count} imágenes en ${OUT_DIR}`)
  } finally {
    await rm(publicDir, { recursive: true, force: true })
  }
  process.exit(0)
}

void main()
