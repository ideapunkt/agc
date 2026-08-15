import type { AssetsDraft } from '@agc/shared'

export function AssetsReviewForm({ videoId, draft }: { videoId: string; draft: AssetsDraft }) {
  return (
    <div className="space-y-8">
      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">4 · Clips de stock</p>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Hay 4 opciones por escena. Elegí el thumbnail que mejor calce (lugar, gente, contexto). El
          clip marcado se puede reproducir. “Más opciones” cambia los otros tres y deja el que ya
          elegiste.
        </p>

        <div className="mt-6 space-y-10">
          {draft.scenes.map((scene, index) => {
            const options = scene.stockOptions?.length
              ? scene.stockOptions
              : scene.stock
                ? [scene.stock]
                : []
            const selectedId = scene.stock?.id
            const previewSrc = scene.stock?.previewVideoUrl || scene.stock?.downloadUrl || ''
            return (
              <div key={index} className="border border-line bg-bg p-4">
                <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
                  <div>
                    {previewSrc ? (
                      <video
                        key={selectedId}
                        src={previewSrc}
                        poster={scene.stock?.previewUrl}
                        muted
                        loop
                        playsInline
                        controls
                        className="aspect-video w-full border border-line bg-black object-cover"
                      />
                    ) : scene.stock?.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={scene.stock.previewUrl}
                        alt={`Preview escena ${index + 1}`}
                        className="aspect-video w-full border border-line object-cover"
                      />
                    ) : (
                      <div className="flex aspect-video items-center justify-center border border-line bg-surface font-mono text-xs text-muted">
                        sin preview
                      </div>
                    )}
                    {scene.stock ? (
                      <p className="mt-2 font-mono text-[10px] text-muted">
                        {scene.stock.provider} · {scene.stock.author}
                        {scene.stock.url ? (
                          <>
                            {' '}
                            ·{' '}
                            <a href={scene.stock.url} target="_blank" rel="noreferrer" className="text-accent">
                              ver fuente
                            </a>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-3">
                    <p className="font-mono text-xs text-accent">Escena {index + 1}</p>
                    <p className="text-sm leading-relaxed text-muted">{scene.narration}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2">
                  {options.map((option) => {
                    const selected = option.id === selectedId
                    return (
                      <form key={option.id} action={`/api/videos/${videoId}/stock`} method="post">
                        <input type="hidden" name="action" value="pick" />
                        <input type="hidden" name="scene" value={index} />
                        <input type="hidden" name="stock_id" value={option.id} />
                        <button
                          type="submit"
                          className={`block w-full overflow-hidden border ${
                            selected ? 'border-accent' : 'border-line hover:border-muted'
                          }`}
                        >
                          {option.previewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={option.previewUrl}
                              alt={option.author}
                              className="aspect-video w-full object-cover"
                            />
                          ) : (
                            <span className="flex aspect-video items-center justify-center font-mono text-[10px] text-muted">
                              {option.provider}
                            </span>
                          )}
                          <span className="block truncate px-1 py-1 text-left font-mono text-[10px] text-muted">
                            {selected ? 'elegido · ' : ''}
                            {option.author}
                          </span>
                        </button>
                      </form>
                    )
                  })}
                </div>

                <form action={`/api/videos/${videoId}/stock`} method="post" className="mt-3">
                  <input type="hidden" name="action" value="more" />
                  <input type="hidden" name="scene" value={index} />
                  <button type="submit" className="font-mono text-xs text-accent hover:underline">
                    Más opciones
                  </button>
                </form>
              </div>
            )
          })}
        </div>
      </section>

      <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-5">
        <input type="hidden" name="gate" value="assets" />
        <input type="hidden" name="scene_count" value={draft.scenes.length} />
        <input type="hidden" name="language" value={draft.language || 'es'} />
        <input type="hidden" name="prompt" value={draft.prompt || ''} />
        <input type="hidden" name="musicId" value={draft.musicId || ''} />
        <input type="hidden" name="sourceUrl" value={draft.sourceUrl || ''} />
        <input type="hidden" name="title" value={draft.title} />
        <input type="hidden" name="summary" value={draft.summary} />
        <input type="hidden" name="sourceTitle" value={draft.sourceTitle || ''} />
        <input type="hidden" name="sourceExcerpt" value={draft.sourceExcerpt || ''} />
        {draft.scenes.map((scene, index) => (
          <div key={index}>
            <input type="hidden" name={`scene_${index}_narration`} value={scene.narration} />
            <input type="hidden" name={`scene_${index}_onScreenTitle`} value={scene.onScreenTitle || ''} />
            <label className="block">
              <span className="font-mono text-xs text-muted">
                Escena {index + 1} · visualQuery (stock EN)
              </span>
              <input
                name={`scene_${index}_visualQuery`}
                required
                defaultValue={scene.visualQuery}
                className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
              />
            </label>
          </div>
        ))}

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="border border-line px-5 py-3 text-sm hover:border-muted">
            Guardar query y rebuscar
          </button>
          <button
            type="submit"
            formAction={`/api/videos/${videoId}/approve?gate=assets`}
            className="bg-primary px-5 py-3 text-sm font-semibold text-white"
          >
            Aprobar clips y continuar a voz + render
          </button>
        </div>
      </form>
    </div>
  )
}
