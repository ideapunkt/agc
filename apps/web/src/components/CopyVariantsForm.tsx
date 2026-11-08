import {
  formatDurationLabel,
  includedTourPhotos,
  realEstateTourDurationSec,
  type RealEstateDraft,
} from '@agc/shared'

export function CopyVariantsForm({
  videoId,
  draft,
  bumper,
}: {
  videoId: string
  draft: RealEstateDraft
  bumper?: string
}) {
  const selected = draft.selectedCopyKey || draft.copyVariants[0]?.key || ''
  const photos = includedTourPhotos(draft.photos)
  const photosById = new Map(photos.map((photo) => [photo.uploadId, photo]))
  const durationSec = realEstateTourDurationSec(photos.length, bumper)

  return (
    <div className="space-y-8">
      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">2 · Guión</p>
        <h2 className="mt-3 text-lg font-semibold">Foto y texto, en el orden del recorrido</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          La locución cuenta la casa, no cada cuarto. Un baño en pantalla puede decir “tres baños”.
          Elegí la voz y corregí el texto al lado de cada foto.
        </p>
        <p className="mt-3 font-mono text-xs text-muted">
          {photos.length} fotos · {formatDurationLabel(durationSec)}
        </p>
      </section>

      <div className="space-y-4">
        {draft.copyVariants.map((variant) => {
          const active = variant.key === selected
          const rows = timelineRows(variant, photos, photosById)
          return (
            <form
              key={variant.key}
              action={`/api/videos/${videoId}/draft`}
              method="post"
              className={`border p-4 sm:p-6 ${active ? 'border-accent bg-surface' : 'border-line bg-bg'}`}
            >
              <input type="hidden" name="gate" value="copy" />
              <input type="hidden" name="copy_key" value={variant.key} />
              <input type="hidden" name="scene_count" value={rows.length} />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-xs text-accent">
                  {variant.label}
                  {active ? ' · elegida' : ''}
                </p>
                {active ? null : (
                  <button type="submit" className="font-mono text-xs text-accent hover:underline">
                    Elegir esta voz
                  </button>
                )}
              </div>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Titular</span>
                <input
                  name="copy_title"
                  defaultValue={variant.title}
                  className="mt-2 w-full border border-line bg-bg px-3 py-2 font-semibold"
                />
              </label>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Descripción del post</span>
                <textarea
                  name="copy_summary"
                  rows={3}
                  defaultValue={variant.summary}
                  className="mt-2 w-full border border-line bg-bg px-3 py-2 leading-relaxed"
                />
              </label>
              {active ? (
                <>
                  <ol className="mt-6 divide-y divide-line border border-line">
                    {rows.map((row, index) => (
                      <li
                        key={`${variant.key}-${row.photoUploadId || index}`}
                        className="grid gap-4 bg-bg p-4 sm:grid-cols-[120px_1fr]"
                      >
                        <input
                          type="hidden"
                          name={`scene_${index}_photoUploadId`}
                          value={row.photoUploadId}
                        />
                        <input
                          type="hidden"
                          name={`scene_${index}_onScreenTitle`}
                          value={row.onScreenTitle}
                        />
                        <figure>
                          {row.photoUploadId ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/uploads/${row.photoUploadId}/file?thumb=400x400`}
                              alt={row.onScreenTitle || `Foto ${index + 1}`}
                              className="aspect-square w-full border border-line object-cover"
                            />
                          ) : (
                            <div className="flex aspect-square items-center justify-center border border-line font-mono text-[10px] text-muted">
                              sin foto
                            </div>
                          )}
                          <figcaption className="mt-2 font-mono text-[11px] text-muted">
                            {index + 1}. {row.onScreenTitle || row.photo?.label || 'espacio'}
                          </figcaption>
                        </figure>
                        <label className="block min-w-0">
                          <span className="font-mono text-[10px] text-muted">Locución en esta toma</span>
                          <textarea
                            name={`scene_${index}_narration`}
                            rows={4}
                            defaultValue={row.narration}
                            className="mt-1 w-full border border-line bg-surface px-3 py-2 text-sm leading-relaxed"
                          />
                        </label>
                      </li>
                    ))}
                  </ol>
                  {draft.area ? (
                    <div className="mt-6 border border-line bg-bg p-4">
                      <p className="font-mono text-xs text-accent uppercase">Escena de la zona</p>
                      <p className="mt-2 text-xs text-muted">
                        Mapa con {draft.area.pois.length} lugares cercanos:{' '}
                        {draft.area.pois.map((poi) => poi.name).join(' · ')}. Va al final del recorrido. Deja la
                        locución vacía para omitirla.
                      </p>
                      <textarea
                        name="area_narration"
                        rows={3}
                        defaultValue={draft.area.narration}
                        className="mt-3 w-full border border-line bg-surface px-3 py-2 text-sm leading-relaxed"
                      />
                    </div>
                  ) : null}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="submit"
                      className="border border-line px-5 py-3 text-sm hover:border-muted"
                    >
                      Guardar edición
                    </button>
                    <button
                      type="submit"
                      formAction={`/api/videos/${videoId}/approve?gate=copy`}
                      className="bg-primary px-5 py-3 text-sm font-semibold text-white"
                    >
                      Aprobar guión y renderizar
                    </button>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  {(variant.narration || '').slice(0, 180)}
                  {(variant.narration || '').length > 180 ? '…' : ''}
                </p>
              )}
            </form>
          )
        })}
      </div>
    </div>
  )
}

function timelineRows(
  variant: RealEstateDraft['copyVariants'][number],
  photos: RealEstateDraft['photos'],
  photosById: Map<string, RealEstateDraft['photos'][number]>,
) {
  if (photos.length) {
    return photos.map((photo, i) => {
      const scene =
        variant.scenes?.find((row) => row.photoUploadId === photo.uploadId) || variant.scenes?.[i]
      return {
        photo,
        photoUploadId: photo.uploadId,
        onScreenTitle: scene?.onScreenTitle || photo.label,
        narration: scene?.narration || '',
      }
    })
  }
  return (variant.scenes || []).map((scene) => ({
    photo: scene.photoUploadId ? photosById.get(scene.photoUploadId) : undefined,
    photoUploadId: scene.photoUploadId || '',
    onScreenTitle: scene.onScreenTitle,
    narration: scene.narration,
  }))
}
