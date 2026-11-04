import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { findSceneType, VIDEO_LOOK_CATALOG } from '@agc/shared'
import { requireAccount } from '@/server/auth'
import { GalleryPreview } from '@/components/GalleryPreview'

export const dynamic = 'force-dynamic'

/** Variantes de la galería que no son un tipo de escena (foto fundida con el look). */
const EXTRA_TYPES: Record<string, { label: string; note: string }> = {
  blend: { label: 'Foto fundida', note: 'Foto de fondo mezclada con el color del look (multiply en looks claros, screen en oscuros).' },
}
const sceneInfo = (type: string) => EXTRA_TYPES[type] || findSceneType(type)

type Manifest = { generatedAt: string; looks: string[]; types: string[]; previewFrames?: number; horizontal?: boolean }

/** Lo que `npm run gallery:render -w @agc/worker` dejó en public/gallery. */
async function loadManifest(): Promise<Manifest | null> {
  try {
    return JSON.parse(await readFile(join(process.cwd(), 'public', 'gallery', 'manifest.json'), 'utf8')) as Manifest
  } catch {
    return null
  }
}

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ formato?: string }> }) {
  await requireAccount()
  const { formato } = await searchParams
  const manifest = await loadManifest()
  const horizontal = formato === 'horizontal'
  const looks = VIDEO_LOOK_CATALOG.filter((look) => manifest?.looks.includes(look.key))
  const pending = VIDEO_LOOK_CATALOG.length - looks.length

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <a href="/app" className="font-mono text-xs text-accent">
        ← Proyectos
      </a>
      <p className="mt-6 font-mono text-xs tracking-[0.18em] text-accent uppercase">Catálogo</p>
      <h1 className="mt-2 text-3xl font-semibold">Galería de looks y escenas</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Así se ve cada tipo de escena en cada look del modo 100 % Remotion (texto de ejemplo; elige formato vertical u horizontal).
        Elige el look al crear el video; el planificador decide qué escenas usar según tu guión.
      </p>

      {manifest?.horizontal ? (
        <nav className="mt-6 flex gap-2 font-mono text-xs">
          {[
            ['Vertical 9:16', false],
            ['Horizontal 16:9', true],
          ].map(([label, h]) => (
            <a
              key={String(label)}
              href={h ? '?formato=horizontal' : '?formato=vertical'}
              className={`border px-3 py-1 ${h === horizontal ? 'border-accent text-accent' : 'border-line text-muted'}`}
            >
              {String(label)}
            </a>
          ))}
        </nav>
      ) : null}

      {!manifest ? (
        <p className="mt-8 border border-line bg-surface px-4 py-6 text-sm text-muted">
          Las vistas previas todavía no se han generado. Corre <code>npm run gallery:render -w @agc/worker</code>.
        </p>
      ) : null}
      {manifest && pending > 0 ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm text-muted">
          {pending} look(s) nuevo(s) aún sin vista previa; regenera la galería para verlos.
        </p>
      ) : null}

      <div className="mt-10 space-y-12">
        {looks.map((look) => (
          <section key={look.key}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="text-xl font-semibold">{look.label}</h2>
              <code className="font-mono text-xs text-muted">{look.key}</code>
            </div>
            <p className="mt-1 max-w-3xl text-sm text-muted">{look.note}</p>
            <ul className="mt-4 flex gap-4 overflow-x-auto pb-3">
              {manifest!.types.map((type) => (
                <li key={type} className={`${horizontal ? 'w-72' : 'w-40'} shrink-0`}>
                  <GalleryPreview
                    base={`/gallery/${look.key}${horizontal ? '/h' : ''}/${type}`}
                    frames={horizontal ? 0 : (manifest!.previewFrames ?? 0)}
                    horizontal={horizontal}
                    alt={`${look.label}: ${sceneInfo(type).label}`}
                  />
                  <p className="mt-2 text-xs font-semibold">{sceneInfo(type).label}</p>
                  <p className="text-xs text-muted">{sceneInfo(type).note}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  )
}
