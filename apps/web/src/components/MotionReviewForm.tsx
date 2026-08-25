import { findVisualStyle, VIDEO_MODEL_CATALOG, type VideoDraft } from '@agc/shared'

export function MotionReviewForm({
  videoId,
  draft,
  videoModel,
}: {
  videoId: string
  draft: VideoDraft
  videoModel?: string
}) {
  const style = findVisualStyle(draft.visualStyle)
  const liveModels = VIDEO_MODEL_CATALOG.filter((model) => model.key !== 'ken_burns')
  const selected =
    liveModels.some((model) => model.key === videoModel) ? videoModel : liveModels[0]?.key

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-8">
      <input type="hidden" name="gate" value="motion" />
      <input type="hidden" name="scene_count" value={draft.scenes.length} />
      <input type="hidden" name="language" value={draft.language || 'es'} />
      <input type="hidden" name="musicId" value={draft.musicId || ''} />
      <input type="hidden" name="sourceTitle" value={draft.sourceTitle || ''} />
      <input type="hidden" name="sourceExcerpt" value={draft.sourceExcerpt || ''} />
      <input type="hidden" name="prompt" value={draft.prompt || ''} />
      <input type="hidden" name="title" value={draft.title} />
      <input type="hidden" name="summary" value={draft.summary} />
      <input type="hidden" name="visualStyle" value={draft.visualStyle || style.key} />
      <input type="hidden" name="styleLabel" value={draft.styleLabel || style.label} />
      <input type="hidden" name="motionIntent" value={draft.motionIntent || 'animate'} />
      <input type="hidden" name="targetDurationSec" value={draft.targetDurationSec || ''} />
      <input type="hidden" name="cast_json" value={JSON.stringify(draft.cast || [])} />

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          Movimiento de escena
        </p>
        <h2 className="mt-2 text-xl font-semibold text-balance">
          Qué se mueve en cada still
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          La IA ya propuso el movimiento de personajes, objetos y entorno. Editá el texto como
          hoy: es la orden que recibe el modelo de video. “Solo paneo” salta el clip IA en esa
          toma. Evitá dejar una escena con zoom de cámara y nada más.
        </p>
        <label className="mt-4 block max-w-md">
          <span className="font-mono text-xs text-muted">Modelo para animar</span>
          <select
            name="video_model"
            defaultValue={selected}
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
        ) : null}
      </section>

      <div className="space-y-6">
        {draft.scenes.map((scene, index) => (
          <section key={index} className="border border-line bg-surface p-4 sm:p-6">
            <p className="font-mono text-xs text-accent">Escena {index + 1}</p>
            <input type="hidden" name={`scene_${index}_narration`} value={scene.narration} />
            <input
              type="hidden"
              name={`scene_${index}_visualQuery`}
              value={scene.visualQuery}
            />
            <input
              type="hidden"
              name={`scene_${index}_onScreenTitle`}
              value={scene.onScreenTitle || ''}
            />
            <input
              type="hidden"
              name={`scene_${index}_imagePrompt`}
              value={scene.imagePrompt || ''}
            />
            <input type="hidden" name={`scene_${index}_imagePath`} value={scene.imagePath || ''} />
            <input
              type="hidden"
              name={`scene_${index}_imageUploadId`}
              value={scene.imageUploadId || ''}
            />
            <input type="hidden" name={`scene_${index}_imageUrl`} value={scene.imageUrl || ''} />
            <input type="hidden" name={`scene_${index}_clipPath`} value={scene.clipPath || ''} />
            <input type="hidden" name={`scene_${index}_clipUrl`} value={scene.clipUrl || ''} />
            <input
              type="hidden"
              name={`scene_${index}_clipUploadId`}
              value={scene.clipUploadId || ''}
            />

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
              <div>
                {scene.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={scene.imageUrl}
                    alt={scene.onScreenTitle || `Still de la escena ${index + 1}`}
                    className="aspect-video w-full border border-line object-cover"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center border border-line bg-bg font-mono text-xs text-muted">
                    sin still
                  </div>
                )}
                {scene.onScreenTitle ? (
                  <p className="mt-2 font-mono text-xs text-muted">{scene.onScreenTitle}</p>
                ) : null}
              </div>

              <div className="space-y-3">
                <div>
                  <p className="font-mono text-xs text-muted">Locución (queda igual)</p>
                  <p className="mt-2 text-sm leading-relaxed">{scene.narration}</p>
                </div>
                <fieldset>
                  <legend className="font-mono text-xs text-muted">Esta toma</legend>
                  <div className="mt-2 flex flex-wrap gap-4 text-sm">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="radio"
                        name={`scene_${index}_motionMode`}
                        value="animate"
                        defaultChecked={(scene.motionMode || 'animate') !== 'ken_burns'}
                      />
                      Animar con IA
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="radio"
                        name={`scene_${index}_motionMode`}
                        value="ken_burns"
                        defaultChecked={scene.motionMode === 'ken_burns'}
                      />
                      Solo paneo
                    </label>
                  </div>
                </fieldset>
                <label className="block">
                  <span className="font-mono text-xs text-muted">
                    Movimiento · personajes, objetos y entorno
                  </span>
                  <textarea
                    name={`scene_${index}_motionPrompt`}
                    rows={5}
                    defaultValue={scene.motionPrompt || ''}
                    placeholder="Quién camina y hacia dónde, qué objeto se usa, qué se mueve de fondo (tela, vapor, tráfico, luz)…"
                    className="mt-2 w-full border border-line bg-bg px-3 py-2 text-sm leading-relaxed"
                  />
                </label>
              </div>
            </div>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="border border-line px-5 py-3 text-sm hover:border-muted">
          Guardar cambios
        </button>
        <button
          type="submit"
          formAction={`/api/videos/${videoId}/approve?gate=motion`}
          className="bg-primary px-5 py-3 text-sm font-semibold text-white"
        >
          Aprobar movimiento y generar clips
        </button>
      </div>
    </form>
  )
}
