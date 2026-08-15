import type { RealEstateDraft } from '@agc/shared'

export function CopyVariantsForm({
  videoId,
  draft,
}: {
  videoId: string
  draft: RealEstateDraft
}) {
  const selected = draft.selectedCopyKey || draft.copyVariants[0]?.key || ''
  const current = draft.copyVariants.find((row) => row.key === selected) || draft.copyVariants[0]

  return (
    <div className="space-y-8">
      <section className="border border-line bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">2 · Copy</p>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Cada variante usa la misma ficha con otra voz. Elegí una para locutar; la que envíes con
          “Guardar” queda seleccionada y podés editar título, descripción y narración.
        </p>

        <div className="mt-6 space-y-4">
          {draft.copyVariants.map((variant) => (
            <form
              key={variant.key}
              action={`/api/videos/${videoId}/draft`}
              method="post"
              className={`border p-4 ${
                variant.key === selected ? 'border-accent bg-bg' : 'border-line bg-bg'
              }`}
            >
              <input type="hidden" name="gate" value="copy" />
              <input type="hidden" name="copy_key" value={variant.key} />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-xs text-accent">
                  {variant.label}
                  {variant.key === selected ? ' · elegida' : ''}
                </p>
                <button type="submit" className="font-mono text-xs text-accent hover:underline">
                  {variant.key === selected ? 'Guardar edición' : 'Elegir esta voz'}
                </button>
              </div>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Titular</span>
                <input
                  name="copy_title"
                  defaultValue={variant.title}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2 font-semibold"
                />
              </label>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Descripción del post</span>
                <textarea
                  name="copy_summary"
                  rows={3}
                  defaultValue={variant.summary}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2 leading-relaxed"
                />
              </label>
              <label className="mt-3 block">
                <span className="font-mono text-xs text-muted">Narración completa</span>
                <textarea
                  name="copy_narration"
                  rows={4}
                  defaultValue={variant.narration}
                  className="mt-2 w-full border border-line bg-surface px-3 py-2 leading-relaxed"
                />
              </label>
              {variant.scenes?.length ? (
                <ol className="mt-3 space-y-1 border-t border-line pt-3">
                  {variant.scenes.map((scene, index) => (
                    <li key={index} className="font-mono text-[11px] text-muted">
                      {index + 1}. {scene.onScreenTitle || 'escena'} — {scene.narration.slice(0, 90)}
                    </li>
                  ))}
                </ol>
              ) : null}
            </form>
          ))}
        </div>
      </section>

      <form action={`/api/videos/${videoId}/approve?gate=copy`} method="post">
        <input type="hidden" name="gate" value="copy" />
        <p className="text-sm text-muted">
          Se locuta <span className="text-ink">{current?.label || 'la primera variante'}</span> sobre
          el recorrido de fotos aprobado.
        </p>
        <button type="submit" className="mt-3 bg-primary px-5 py-3 text-sm font-semibold text-white">
          Aprobar copy y renderizar
        </button>
      </form>
    </div>
  )
}
