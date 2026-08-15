import type { RealEstateDraft } from '@agc/shared'

export function PhotoOrderForm({
  videoId,
  draft,
}: {
  videoId: string
  draft: RealEstateDraft
}) {
  const photos = [...draft.photos].sort((a, b) => a.order - b.order)

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-6">
      <input type="hidden" name="gate" value="photo_order" />
      <input type="hidden" name="photo_count" value={photos.length} />

      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">1 · Recorrido</p>
        <h2 className="mt-3 text-lg font-semibold">{draft.title || 'Fotos de la propiedad'}</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          La visión del modelo etiquetó cada foto y propuso el recorrido: exterior, sociales,
          privados y cierre. Cambiá el número de orden y la etiqueta si hace falta; el orden más
          bajo va primero.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, index) => (
            <div key={photo.uploadId} className="border border-line bg-bg p-3">
              <input type="hidden" name={`photo_${index}_uploadId`} value={photo.uploadId} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/uploads/${photo.uploadId}/file?thumb=400x400`}
                alt={photo.label || `Foto ${index + 1}`}
                className="aspect-square w-full border border-line object-cover"
              />
              <div className="mt-3 grid grid-cols-[64px_1fr] gap-2">
                <label className="block">
                  <span className="font-mono text-[10px] text-muted">Orden</span>
                  <input
                    name={`photo_${index}_order`}
                    type="number"
                    min={0}
                    max={photos.length - 1}
                    defaultValue={photo.order}
                    className="mt-1 w-full border border-line bg-surface px-2 py-1 font-mono text-sm"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[10px] text-muted">Etiqueta</span>
                  <input
                    name={`photo_${index}_label`}
                    defaultValue={photo.label}
                    maxLength={60}
                    className="mt-1 w-full border border-line bg-surface px-2 py-1 text-sm"
                  />
                </label>
              </div>
              {photo.visionNotes ? (
                <p className="mt-2 text-xs leading-relaxed text-muted">{photo.visionNotes}</p>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="border border-line px-5 py-3 text-sm hover:border-muted">
          Guardar orden
        </button>
        <button
          type="submit"
          formAction={`/api/videos/${videoId}/approve?gate=photo_order`}
          className="bg-primary px-5 py-3 text-sm font-semibold text-white"
        >
          Aprobar recorrido y escribir copy
        </button>
      </div>
    </form>
  )
}
