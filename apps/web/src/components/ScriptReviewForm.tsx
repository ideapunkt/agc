import type { VideoDraft } from '@agc/shared'

export function ScriptReviewForm({
  videoId,
  draft,
  kind = 'stock_video',
  gate = 'script',
}: {
  videoId: string
  draft: VideoDraft
  kind?: string
  gate?: 'script' | 'scene_images'
}) {
  const isAi = kind === 'ai_video'
  const reviewingImages = gate === 'scene_images'

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-8">
      <input type="hidden" name="gate" value={gate} />
      <input type="hidden" name="scene_count" value={draft.scenes.length} />
      <input type="hidden" name="language" value={draft.language || 'es'} />
      <input type="hidden" name="musicId" value={draft.musicId || ''} />
      <input type="hidden" name="sourceTitle" value={draft.sourceTitle || ''} />
      <input type="hidden" name="sourceExcerpt" value={draft.sourceExcerpt || ''} />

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
            Se guarda como referencia; el guión de abajo es lo que se locuta.
          </span>
        </label>
      </section>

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
          3 · Guión {isAi ? 'y prompts de imagen' : 'y búsqueda visual'}
        </p>
        <p className="mt-2 text-sm text-muted">
          {reviewingImages
            ? 'Estas son las imágenes generadas. Si cambiás un imagePrompt, esa escena se vuelve a generar al aprobar.'
            : isAi
              ? 'Cada escena tiene locución, título en pantalla y el prompt con el que se genera la imagen.'
              : 'Cada escena tiene locución, título en pantalla y query de stock en inglés.'}
        </p>
        <div className="mt-6 space-y-6">
          {draft.scenes.map((scene, index) => (
            <div key={index} className="border border-line bg-bg p-4">
              <p className="font-mono text-xs text-accent">Escena {index + 1}</p>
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
              {scene.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={scene.imageUrl}
                  alt={`Imagen de la escena ${index + 1}`}
                  className="mt-3 aspect-video w-full max-w-sm border border-line object-cover"
                />
              ) : null}
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Locución</span>
                <textarea
                  name={`scene_${index}_narration`}
                  required
                  rows={3}
                  defaultValue={scene.narration}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2"
                />
              </label>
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
              {isAi ? (
                <label className="mt-3 block">
                  <span className="font-mono text-xs text-muted">imagePrompt (imagen IA, EN)</span>
                  <textarea
                    name={`scene_${index}_imagePrompt`}
                    rows={2}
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
          {reviewingImages
            ? 'Aprobar imágenes y continuar a voz + render'
            : isAi
              ? 'Aprobar guión y generar imágenes'
              : 'Aprobar guión y buscar clips'}
        </button>
      </div>
    </form>
  )
}
