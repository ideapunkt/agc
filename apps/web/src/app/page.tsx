import { McpSetup } from '@/components/McpSetup'
import { env } from '@/server/env'

const STEPS = [
  'Contás qué querés: un prompt, las fotos de una propiedad o el brief del post.',
  'Se escribe un guión a la duración que pediste (hasta 4 min), partido en escenas con audio y subtítulos.',
  'Los visuales salen de stock real, de imágenes generadas o de tus propias fotos.',
  'ElevenLabs pone la voz y se suma una cama musical con licencia.',
  'Remotion ensambla el video o exporta las placas al tamaño de cada red.',
  'Recibís una página para ver el resultado y un botón para descargarlo.',
]

export default function LandingPage() {
  const mcpUrl = env('MCP_URL', 'http://localhost:3333')

  return (
    <main>
      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
        <div>
          <p className="font-mono text-xs tracking-[0.22em] text-accent uppercase">MCP remoto · multi-tenant</p>
          <h1 className="mt-4 max-w-[16ch] text-5xl font-semibold tracking-tight text-balance sm:text-6xl">
            Prompt in. Video y post out.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            Videos con stock real o imágenes generadas, recorridos de propiedades a partir de tus
            fotos y placas para cada red. Desde el panel o desde Claude, Gemini, Hermes u OpenClaw
            con la misma API key.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="/register" className="bg-primary px-5 py-3 font-semibold text-white hover:brightness-110">
              Crear API key
            </a>
            <a href="#setup" className="border border-line px-5 py-3 text-ink hover:border-muted">
              Ver configuración
            </a>
          </div>
        </div>
        <ol className="border border-line bg-surface p-6 font-mono text-sm">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-4 border-b border-line py-3 last:border-0">
              <span className="text-primary">{String(i + 1).padStart(2, '0')}</span>
              <span className="text-ink">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <McpSetup mcpUrl={mcpUrl} />

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-2xl font-semibold">Cómo trabaja el agente</h2>
          <div className="mt-6 grid gap-8 md:grid-cols-3">
            <article>
              <p className="font-mono text-xs text-accent">
                create_stock_video / create_ai_video / create_real_estate / create_social_post
              </p>
              <p className="mt-2 text-muted">
                prompt (o ficha + fotos) y formato. Reserva cuota, crea el job y responde al
                instante con job_id.
              </p>
            </article>
            <article>
              <p className="font-mono text-xs text-accent">get_job / approve_stage</p>
              <p className="mt-2 text-muted">
                Poll hasta status=done. En modo guiado el job se detiene en cada etapa y sigue
                cuando aprobás. Ahí llegan watch_url y download_url.
              </p>
            </article>
            <article>
              <p className="font-mono text-xs text-accent">list_videos / get_video</p>
              <p className="mt-2 text-muted">
                Historial de la cuenta. Video horizontal 16:9 o vertical 9:16; los posts salen al
                tamaño de cada red.
              </p>
            </article>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-10 text-sm text-muted">
          Vos ponés el pedido y las fotos; nosotros el guión, la voz y el armado. Pexels y Pixabay
          (video, foto y música) se usan bajo su licencia y la atribución queda en el manifiesto de
          cada proyecto.
        </div>
      </footer>
    </main>
  )
}
