'use client'

import { VIDEO_MODEL_CATALOG, type ReopenTarget } from '@agc/shared/client'

type Step = {
  target: ReopenTarget
  label: string
  keep: string
  confirm: string
}

const STEPS_BY_KIND: Record<string, Step[]> = {
  ai_video: [
    {
      target: 'script',
      label: 'Guión',
      keep: 'Conserva stills y clips hasta que cambies un prompt.',
      confirm:
        '¿Volver al guión?\n\nLas stills se conservan si no cambiás los prompts de imagen. El MP4 actual queda hasta el próximo render.',
    },
    {
      target: 'scene_images',
      label: 'Imágenes',
      keep: 'Mismo guión. Regenerá stills una a una si hace falta.',
      confirm:
        '¿Volver a las stills?\n\nEl guión no se reescribe. Podés firmar o regenerar imágenes y después el movimiento.',
    },
    {
      target: 'motion',
      label: 'Movimiento',
      keep: 'Mismo guión e imágenes. Editá qué se anima y pedí clips de nuevo.',
      confirm:
        '¿Volver al movimiento?\n\nGuión e imágenes quedan. Vas a editar (o regenerar) las órdenes de animación y el modelo de video que elijas vuelve a correr.',
    },
    {
      target: 'ai_clips',
      label: 'Animar stills',
      keep: 'Solo se piden de nuevo las tomas sin clip. Las que ya salieron bien se conservan.',
      confirm:
        '¿Animar las stills que faltan?\n\nGuión e imágenes quedan. Las tomas que ya tienen clip no se vuelven a gastar, salvo que marques regenerar todas.',
    },
    {
      target: 'tts',
      label: 'Voz y render',
      keep: 'Conserva los clips ya guardados. Nueva locución y montaje.',
      confirm:
        '¿Rehacer voz y render?\n\nLos clips IA que ya están guardados se reutilizan. Solo se sintetiza voz y se monta el MP4.',
    },
  ],
  stock_video: [
    {
      target: 'script',
      label: 'Guión',
      keep: 'Volvés a editar locución y búsquedas de stock.',
      confirm: '¿Volver al guión? El MP4 actual queda hasta el próximo render.',
    },
    {
      target: 'assets',
      label: 'Clips stock',
      keep: 'Mismo guión. Elegí otros clips.',
      confirm: '¿Volver a los clips de stock? El guión se conserva.',
    },
    {
      target: 'tts',
      label: 'Voz y render',
      keep: 'Mismos clips. Nueva voz y montaje.',
      confirm: '¿Rehacer voz y render con los clips actuales?',
    },
  ],
  real_estate: [
    {
      target: 'photo_order',
      label: 'Fotos',
      keep: 'Reordená el elenco, corregí descripciones o sacá fotos.',
      confirm: '¿Volver al elenco de fotos?',
    },
    {
      target: 'copy',
      label: 'Guión',
      keep: 'Mismas fotos. Editá el texto al lado de cada toma.',
      confirm: '¿Volver al guión del recorrido?',
    },
    {
      target: 'tts',
      label: 'Voz y render',
      keep: 'Mismo recorrido. Nueva voz y montaje.',
      confirm: '¿Rehacer voz y render?',
    },
  ],
  social_post: [
    {
      target: 'layout',
      label: 'Placas',
      keep: 'Editá textos y diseño.',
      confirm: '¿Volver a las placas?',
    },
    {
      target: 'render',
      label: 'Render',
      keep: 'Mismo contenido. Vuelve a componer.',
      confirm: '¿Volver a renderizar las placas?',
    },
  ],
}

const liveModels = VIDEO_MODEL_CATALOG.filter((model) => model.key !== 'ken_burns')

export function ReopenProduction({
  videoId,
  kind,
  videoModel,
  currentGate,
  presenter = false,
}: {
  videoId: string
  kind: string
  videoModel?: string
  currentGate?: string
  presenter?: boolean
}) {
  const steps = (STEPS_BY_KIND[kind] || STEPS_BY_KIND.stock_video!).filter(
    (step) => !presenter || (step.target !== 'motion' && step.target !== 'ai_clips'),
  )
  const showModel = kind === 'ai_video' && !presenter

  return (
    <section className="mt-8 border border-line bg-surface p-6">
      <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
        Reabrir producción
      </p>
      <h2 className="mt-2 text-xl font-semibold text-balance">Volver a una etapa</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        El MP4 actual se conserva hasta el próximo render. Lo que no edites (guión, stills,
        movimiento) se reutiliza. Si el proyecto está renderizando, esto corta el job trabado
        y vuelve a la etapa que elijas.
      </p>

      <ol className="mt-6 divide-y divide-line border border-line">
        {steps.map((step, i) => {
          const active = currentGate === step.target
          return (
            <li key={step.target} className="px-4 py-4">
              <form
                action={`/api/videos/${videoId}/reopen`}
                method="post"
                className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"
                onSubmit={(event) => {
                  if (!window.confirm(step.confirm)) event.preventDefault()
                }}
              >
                <input type="hidden" name="target" value={step.target} />
                <div className="min-w-0">
                  <p className="font-mono text-xs text-accent">
                    {i + 1}. {step.label}
                    {active ? ' · etapa actual' : ''}
                  </p>
                  <p className="mt-1 text-sm text-muted">{step.keep}</p>
                  {showModel && (step.target === 'motion' || step.target === 'ai_clips') ? (
                    <div className="mt-3 space-y-2">
                      <label className="block max-w-md">
                        <span className="font-mono text-xs text-muted">Modelo de video</span>
                        <select
                          name="video_model"
                          defaultValue={
                            liveModels.some((model) => model.key === videoModel)
                              ? videoModel
                              : liveModels[0]?.key
                          }
                          className="mt-1 w-full border border-line bg-bg px-3 py-2 text-sm"
                        >
                          {liveModels.map((model) => (
                            <option key={model.key} value={model.key}>
                              {model.label}
                              {model.note ? ` · ${model.note}` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      {step.target === 'motion' ? (
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" name="refresh_motion" value="1" className="mt-1" />
                          <span>
                            Pedir a la IA sugerencias nuevas de movimiento (si no, editás las
                            actuales).
                          </span>
                        </label>
                      ) : null}
                      {step.target === 'ai_clips' ? (
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" name="rerun_all_clips" value="1" className="mt-1" />
                          <span>
                            Regenerar también las tomas que ya salieron bien (por defecto solo
                            faltan las que fallaron).
                          </span>
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <button
                  type="submit"
                  className="shrink-0 border border-line px-4 py-2 text-sm hover:border-muted"
                >
                  {active ? 'Seguir acá' : 'Ir a esta etapa'}
                </button>
              </form>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
