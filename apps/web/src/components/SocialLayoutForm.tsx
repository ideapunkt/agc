import type { SocialDraft } from '@agc/shared'

export function SocialLayoutForm({
  videoId,
  draft,
  sizeLabel,
}: {
  videoId: string
  draft: SocialDraft
  sizeLabel?: string
}) {
  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-8">
      <input type="hidden" name="gate" value="layout" />
      <input type="hidden" name="slide_count" value={draft.slides.length} />
      <input type="hidden" name="format" value={draft.format} />
      <input type="hidden" name="postType" value={draft.postType} />
      <input type="hidden" name="carouselKind" value={draft.carouselKind || ''} />

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          1 · Post {sizeLabel ? `· ${sizeLabel}` : ''}
        </p>
        <label className="mt-4 block">
          <span className="font-mono text-xs text-muted">Título interno</span>
          <input
            name="title"
            required
            defaultValue={draft.title}
            className="mt-2 w-full border border-line bg-bg px-3 py-2 font-semibold"
          />
        </label>
        <label className="mt-4 block">
          <span className="font-mono text-xs text-muted">Caption (con hashtags)</span>
          <textarea
            name="caption"
            rows={5}
            defaultValue={draft.caption}
            className="mt-2 w-full border border-line bg-bg px-3 py-2 leading-relaxed"
          />
        </label>
      </section>

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
          2 · Placas ({draft.slides.length})
        </p>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          El headline es el texto grande. El imagePrompt genera el fondo; si la placa tiene foto
          propia, el prompt se ignora.
        </p>
        <div className="mt-6 space-y-6">
          {draft.slides.map((slide, index) => (
            <div key={index} className="border border-line bg-bg p-4">
              <p className="font-mono text-xs text-accent">Placa {index + 1}</p>
              <input type="hidden" name={`slide_${index}_uploadId`} value={slide.uploadId || ''} />
              <input type="hidden" name={`slide_${index}_imagePath`} value={slide.imagePath || ''} />
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Headline</span>
                <input
                  name={`slide_${index}_headline`}
                  required
                  defaultValue={slide.headline}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2 text-lg font-semibold"
                />
              </label>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Cuerpo</span>
                <textarea
                  name={`slide_${index}_body`}
                  rows={2}
                  defaultValue={slide.body || ''}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2"
                />
              </label>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">imagePrompt (fondo, EN)</span>
                <textarea
                  name={`slide_${index}_imagePrompt`}
                  rows={2}
                  defaultValue={slide.imagePrompt || ''}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                />
              </label>
              {slide.uploadId ? (
                <div className="mt-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/uploads/${slide.uploadId}/file?thumb=400x400`}
                    alt={`Foto de la placa ${index + 1}`}
                    className="h-20 w-20 border border-line object-cover"
                  />
                  <span className="font-mono text-xs text-muted">Usa tu foto</span>
                </div>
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
          formAction={`/api/videos/${videoId}/approve?gate=layout`}
          className="bg-primary px-5 py-3 text-sm font-semibold text-white"
        >
          Aprobar y renderizar placas
        </button>
      </div>
    </form>
  )
}
