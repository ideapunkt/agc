import {
  countWords,
  findVideoLook,
  findVisualStyle,
  formatDurationLabel,
  IMAGE_MODEL_CATALOG,
  narrationBudget,
  SCENE_TYPE_CATALOG,
  type VideoDraft,
} from '@agc/shared'

export function ScriptReviewForm({
  videoId,
  draft,
  kind = 'stock_video',
  gate = 'script',
  videoModel,
  bumper,
  orientation = 'vertical',
}: {
  videoId: string
  draft: VideoDraft
  kind?: string
  gate?: 'script' | 'scene_images' | 'clips'
  videoModel?: string
  bumper?: string
  orientation?: 'horizontal' | 'vertical'
}) {
  const isAi = kind === 'ai_video'
  const reviewingImages = gate === 'scene_images'
  const reviewingNarration = gate === 'clips'
  const planningShots = isAi && gate === 'script'
  const presenter = draft.motionIntent === 'presenter'
  const style = isAi ? findVisualStyle(draft.visualStyle) : null
  const spokenWords = countWords(draft.scenes.map((scene) => scene.narration).join(' '))
  const editorial = !isAi ? findVideoLook(draft.videoLook) : null
  const budget = draft.targetDurationSec
    ? narrationBudget(draft.targetDurationSec, videoModel, bumper, editorial?.clipSec)
    : null

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-8">
      <input type="hidden" name="gate" value={gate} />
      <input type="hidden" name="scene_count" value={draft.scenes.length} />
      <input type="hidden" name="language" value={draft.language || 'es'} />
      <input type="hidden" name="musicId" value={draft.musicId || ''} />
      <input type="hidden" name="sourceTitle" value={draft.sourceTitle || ''} />
      <input type="hidden" name="sourceExcerpt" value={draft.sourceExcerpt || ''} />
      <input type="hidden" name="visualStyle" value={draft.visualStyle || style?.key || ''} />
      <input type="hidden" name="styleLabel" value={draft.styleLabel || style?.label || ''} />
      <input type="hidden" name="motionIntent" value={draft.motionIntent || ''} />
      <input type="hidden" name="targetDurationSec" value={draft.targetDurationSec || ''} />
      <input type="hidden" name="videoLook" value={draft.videoLook || editorial?.key || ''} />
      <input type="hidden" name="cast_json" value={JSON.stringify(draft.cast || [])} />
      {/* Enter en un campo usa el primer botón del formulario: que sea "Guardar", no "Regenerar escena 1". */}
      {draft.scenes.some((scene) => scene.type) ? (
        <button type="submit" tabIndex={-1} aria-hidden className="sr-only">
          Guardar cambios
        </button>
      ) : null}

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">1 · Pedido</p>
        <label className="mt-4 block">
          <span className="font-mono text-xs text-muted">Prompt original</span>
          <textarea
            name="prompt"
            rows={3}
            defaultValue={draft.prompt || ''}
            className="mt-2 w-full border border-line bg-bg px-3 py-2 font-mono text-sm leading-relaxed"
          />
          <span className="mt-1 block text-xs text-muted">
            {isAi
              ? reviewingNarration
                ? 'Se guarda como referencia. Abajo está la locución escrita a la medida de cada toma.'
                : 'Se guarda como referencia. Abajo está el plan de tomas; la locución se escribe después de los clips.'
              : 'Se guarda como referencia; el guión de abajo es lo que se locuta.'}
          </span>
        </label>
      </section>

      {presenter && draft.presenter ? (
        <section className="border border-line bg-surface p-6">
          <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">Presentador</p>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Editá quién es y el escenario, elegí una cara o pedí otra. En cada escena marcá si habla
            el presentador o entra stock, y corregí el prompt de esa imagen.
          </p>
          <label className="mt-4 block">
            <span className="font-mono text-xs text-muted">Personaje (prompt de la cara)</span>
            <textarea
              name="presenter_person"
              rows={3}
              defaultValue={draft.presenter.person}
              className="mt-2 w-full border border-line bg-bg px-3 py-2 text-sm leading-relaxed"
            />
          </label>
          <label className="mt-4 block">
            <span className="font-mono text-xs text-muted">Escenario de partida</span>
            <textarea
              name="presenter_scenario"
              rows={2}
              defaultValue={draft.presenter.scenario}
              className="mt-2 w-full border border-line bg-bg px-3 py-2 text-sm leading-relaxed"
            />
          </label>
          {(planningShots || reviewingImages) &&
          (draft.presenter.portraitOptions?.length || draft.presenter.portraitUrl) ? (
            <div className="mt-4 flex flex-wrap gap-3">
              {(draft.presenter.portraitOptions?.length
                ? draft.presenter.portraitOptions
                : [
                    {
                      uploadId: draft.presenter.portraitUploadId || 'current',
                      url: draft.presenter.portraitUrl || '',
                      model: '',
                    },
                  ]
              ).map((option) => (
                <label key={option.uploadId} className="block w-36 cursor-pointer">
                  <input
                    type="radio"
                    name="portrait_upload_id"
                    value={option.uploadId}
                    defaultChecked={option.uploadId === draft.presenter?.portraitUploadId}
                  />
                  {option.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={option.url}
                      alt="Variante del presentador"
                      className="aspect-[9/16] w-36 border border-line object-cover"
                    />
                  ) : null}
                  <span className="mt-1 block font-mono text-[10px] text-muted">
                    {option.model || 'cara actual'}
                  </span>
                </label>
              ))}
            </div>
          ) : draft.presenter.portraitUrl ? (
            <div className="mt-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={draft.presenter.portraitUrl}
                alt="Retrato del presentador"
                className="aspect-[9/16] w-36 border border-line object-cover"
              />
            </div>
          ) : null}
          {planningShots || reviewingImages ? (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="font-mono text-xs text-muted">Otra cara con otro modelo</span>
                <select name="portrait_model" defaultValue="black-forest-labs/flux.2-pro" className="mt-2 border border-line bg-bg px-3 py-2 text-sm">
                  {IMAGE_MODEL_CATALOG.map((model) => (
                    <option key={model.key} value={model.key}>
                      {model.label}
                      {model.note ? ` · ${model.note}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                formAction={`/api/videos/${videoId}/portrait`}
                className="border border-line px-3 py-2 font-mono text-xs hover:border-muted"
              >
                Generar otra cara
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {style ? (
        <section className="border border-line bg-surface p-6">
          <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
            Estilo · {style.label}
          </p>
          <p className="mt-2 max-w-2xl text-sm text-muted">{style.note}</p>
          {draft.cast?.length ? (
            <ul className="mt-4 space-y-1 font-mono text-xs text-ink">
              {draft.cast.map((member) => (
                <li key={member.name}>
                  <span className="text-accent">{member.name}</span>
                  {' — '}
                  {member.look}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted">
              Sin elenco recurrente: cada escena se genera con el mismo candado de look.
            </p>
          )}
        </section>
      ) : null}

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          2 · Titular y resumen
        </p>
        <label className="mt-4 block">
          <span className="font-mono text-xs text-muted">Titular en video</span>
          <input
            name="title"
            required
            defaultValue={draft.title}
            className="mt-2 w-full border border-line bg-bg px-3 py-2 text-lg font-semibold"
          />
          {editorial ? (
            <span className="mt-1 block text-xs text-muted">
              Look {editorial.label}: este titular y los rótulos de escena se ven en el video.
            </span>
          ) : null}
        </label>
        <label className="mt-4 block">
          <span className="font-mono text-xs text-muted">Resumen</span>
          <textarea
            name="summary"
            required
            rows={5}
            defaultValue={draft.summary}
            className="mt-2 w-full border border-line bg-bg px-3 py-2 leading-relaxed"
          />
        </label>
      </section>

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          3 · {reviewingNarration ? 'Locución' : isAi ? 'Plan de tomas' : 'Guión y búsqueda visual'}
        </p>
        <p className="mt-2 text-sm text-muted">
          {reviewingImages
            ? 'Firmá las stills. Regenerá escena por escena si no calzan el estilo. Después vas a definir el movimiento de cada toma.'
            : reviewingNarration
              ? 'La locución ya está medida al clip de cada escena. Editá si hace falta; después se sintetiza la voz.'
              : planningShots
                ? 'Cada escena es una toma: título en pantalla y prompt de imagen. La locución se escribe cuando los clips existan.'
                : isAi
                  ? 'Cada escena tiene locución y un prompt de contenido. El estilo de arriba se inyecta al generar.'
                  : 'Cada escena tiene locución, título en pantalla y query de stock en inglés.'}
          {budget && !planningShots
            ? ` ${budget.sceneCount} tomas de ${budget.clipSec}s · locución ~${budget.speechSec}s (${budget.wordsPerScene} palabras por escena). Objetivo ${formatDurationLabel(budget.durationSec)} · ${spokenWords} palabras escritas (tope ${budget.maxWords}). El clip manda: si la voz es más larga, se acelera.`
            : budget && planningShots
              ? ` ${budget.sceneCount} tomas de ${budget.clipSec}s. Objetivo ${formatDurationLabel(budget.durationSec)}.`
              : draft.targetDurationSec
                ? ` Objetivo: ${formatDurationLabel(draft.targetDurationSec)} (${spokenWords} palabras de locución).`
                : ''}
        </p>
        <div className="mt-6 space-y-6">
          {draft.scenes.map((scene, index) => (
            <div key={index} className="border border-line bg-bg p-4">
              <p className="font-mono text-xs text-accent">Escena {index + 1}</p>
              {presenter ? (
                <label className="mt-3 block max-w-xs">
                  <span className="font-mono text-xs text-muted">Esta toma</span>
                  <select
                    name={`scene_${index}_visualSource`}
                    defaultValue={scene.visualSource === 'stock' ? 'stock' : 'avatar'}
                    className="mt-2 w-full border border-line bg-surface px-3 py-2 text-sm"
                  >
                    <option value="avatar">Presentador (IA)</option>
                    <option value="stock">Stock</option>
                  </select>
                </label>
              ) : (
                <input type="hidden" name={`scene_${index}_visualSource`} value={scene.visualSource || ''} />
              )}
              <input
                type="hidden"
                name={`scene_${index}_imagePath`}
                value={scene.imagePath || ''}
              />
              <input
                type="hidden"
                name={`scene_${index}_imageUploadId`}
                value={scene.imageUploadId || ''}
              />
              <input
                type="hidden"
                name={`scene_${index}_imageUrl`}
                value={scene.imageUrl || ''}
              />
              <input
                type="hidden"
                name={`scene_${index}_motionPrompt`}
                value={scene.motionPrompt || ''}
              />
              <input
                type="hidden"
                name={`scene_${index}_motionMode`}
                value={scene.motionMode || ''}
              />
              <input type="hidden" name={`scene_${index}_clipPath`} value={scene.clipPath || ''} />
              <input type="hidden" name={`scene_${index}_clipUrl`} value={scene.clipUrl || ''} />
              <input
                type="hidden"
                name={`scene_${index}_clipUploadId`}
                value={scene.clipUploadId || ''}
              />
              {scene.imageUrl ? (
                <div className="mt-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={scene.imageUrl}
                    alt={`Still de la escena ${index + 1}`}
                    className={`border border-line object-cover ${
                      orientation === 'vertical' ? 'aspect-[9/16] w-40' : 'aspect-video w-full max-w-sm'
                    }`}
                  />
                  {reviewingImages ? (
                    <button
                      type="submit"
                      formAction={`/api/videos/${videoId}/image`}
                      name="scene"
                      value={String(index)}
                      className="mt-2 border border-line px-3 py-1.5 font-mono text-xs hover:border-muted"
                    >
                      Regenerar still
                    </button>
                  ) : null}
                </div>
              ) : reviewingImages ? (
                <p className="mt-3 font-mono text-xs text-muted">Sin still — se genera al continuar.</p>
              ) : null}
              {reviewingNarration || (!isAi && !reviewingImages) ? (
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Locución</span>
                <textarea
                  name={`scene_${index}_narration`}
                  required={reviewingNarration || !isAi}
                  rows={3}
                  defaultValue={scene.narration}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2"
                />
              </label>
              ) : (
                <input type="hidden" name={`scene_${index}_narration`} value={scene.narration || ''} />
              )}
              {scene.type ? (
                <>
                  <input type="hidden" name={`scene_${index}_onScreenTitle`} value={scene.onScreenTitle || ''} />
                  <input type="hidden" name={`scene_${index}_visualQuery`} value={scene.visualQuery} />
                  <div className="mt-3 grid gap-3 sm:grid-cols-[12rem_1fr]">
                    <label className="block">
                      <span className="font-mono text-xs text-muted">Tipo de escena</span>
                      <select
                        name={`scene_${index}_type`}
                        defaultValue={scene.type}
                        className="mt-2 w-full border border-line bg-surface px-3 py-2"
                      >
                        {SCENE_TYPE_CATALOG.filter((row) => row.implemented && row.media !== 'required').map((row) => (
                          <option key={row.key} value={row.key}>
                            {row.label}
                          </option>
                        ))}
                        {['split', 'gallery'].includes(scene.type) ? (
                          <option value={scene.type}>{SCENE_TYPE_CATALOG.find((row) => row.key === scene.type)?.label}</option>
                        ) : null}
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-mono text-xs text-muted">Rótulo</span>
                      <input
                        name={`scene_${index}_label`}
                        defaultValue={scene.label || ''}
                        maxLength={40}
                        className="mt-2 w-full border border-line bg-surface px-3 py-2"
                      />
                    </label>
                  </div>
                  <label className="mt-3 block">
                    <span className="font-mono text-xs text-muted">
                      Datos de la escena (JSON; si cambias el tipo, escribe los datos de ese tipo)
                    </span>
                    <textarea
                      name={`scene_${index}_data`}
                      rows={5}
                      defaultValue={JSON.stringify(scene.data || {}, null, 2)}
                      className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-xs"
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <label className="block min-w-60 flex-1">
                      <span className="font-mono text-xs text-muted">Indicación para reescribirla (opcional)</span>
                      <input
                        name={`scene_${index}_hint`}
                        maxLength={300}
                        placeholder="Ej. hazla una lista de tres pasos"
                        className="mt-2 w-full border border-line bg-surface px-3 py-2 text-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      name="scene"
                      value={index}
                      formAction={`/api/videos/${videoId}/scene`}
                      className="border border-line px-4 py-2 text-sm transition-transform duration-150 ease-out hover:border-muted active:scale-[0.97]"
                    >
                      Regenerar esta escena
                    </button>
                  </div>
                </>
              ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="font-mono text-xs text-muted">Título en pantalla</span>
                  <input
                    name={`scene_${index}_onScreenTitle`}
                    defaultValue={scene.onScreenTitle || ''}
                    className="mt-2 w-full border border-line bg-surface px-3 py-2"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-xs text-muted">visualQuery (stock EN)</span>
                  <input
                    name={`scene_${index}_visualQuery`}
                    required
                    defaultValue={scene.visualQuery}
                    className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                  />
                </label>
              </div>
              )}
              {presenter ? (
                <>
                  <label className="mt-3 block">
                    <span className="font-mono text-xs text-muted">Lugar, ropa y fondo (si es presentador)</span>
                    <textarea
                      name={`scene_${index}_setting`}
                      rows={2}
                      defaultValue={scene.setting || ''}
                      className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                    />
                  </label>
                  <label className="mt-3 block">
                    <span className="font-mono text-xs text-muted">Acción de la escena (si es presentador)</span>
                    <textarea
                      name={`scene_${index}_action`}
                      rows={2}
                      defaultValue={scene.action || ''}
                      placeholder="Camina hacia la cámara con una caja en las manos."
                      className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                    />
                  </label>
                </>
              ) : (
                <input type="hidden" name={`scene_${index}_setting`} value={scene.setting || ''} />
              )}
              {isAi && scene.visualSource !== 'avatar' ? (
                <label className="mt-3 block">
                  <span className="font-mono text-xs text-muted">imagePrompt (imagen IA, EN)</span>
                  <textarea
                    name={`scene_${index}_imagePrompt`}
                    rows={2}
                    defaultValue={scene.imagePrompt || ''}
                    className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                  />
                </label>
              ) : presenter && scene.visualSource !== 'stock' ? (
                <label className="mt-3 block">
                  <span className="font-mono text-xs text-muted">
                    Prompt extra de esta imagen (EN). Se suma a lugar, ropa y acción. Después, Regenerar still.
                  </span>
                  <textarea
                    name={`scene_${index}_imagePrompt`}
                    rows={3}
                    defaultValue={scene.imagePrompt || ''}
                    className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                  />
                </label>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="border border-line px-5 py-3 text-sm hover:border-muted">
          Guardar cambios
        </button>
        <button
          type="submit"
          formAction={`/api/videos/${videoId}/approve?gate=${gate}`}
          className="bg-primary px-5 py-3 text-sm font-semibold text-white"
        >
          {presenter && reviewingImages
            ? 'Aprobar y generar voz'
            : reviewingImages
            ? 'Aprobar stills y definir movimiento'
            : reviewingNarration
              ? 'Aprobar locución y sintetizar voz'
              : presenter && planningShots
                ? 'Aprobar plan y vestir al presentador'
              : planningShots
                ? 'Aprobar plan y generar stills'
                : isAi
                  ? 'Aprobar guión y generar stills'
                  : 'Aprobar guión y buscar clips'}
        </button>
      </div>
    </form>
  )
}
