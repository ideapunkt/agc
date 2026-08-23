'use client'

import { useRef, useState } from 'react'
import {
  SOCIAL_LAYOUT_CATALOG,
  SOCIAL_PALETTE_CATALOG,
  type SocialDraft,
  type SocialLayoutKey,
  type SocialPaletteKey,
} from '@agc/shared/client'

export type SocialUploadThumb = { id: string; label: string }

type SlideState = {
  key: string
  headline: string
  body: string
  imagePrompt: string
  uploadId: string
  layout: SocialLayoutKey
  palette: SocialPaletteKey
}

function toSlides(draft: SocialDraft): SlideState[] {
  return draft.slides.map((slide, index) => ({
    key: `init-${index}`,
    headline: slide.headline,
    body: slide.body || '',
    imagePrompt: slide.imagePrompt || '',
    uploadId: slide.uploadId || '',
    layout: (slide.layout || 'bleed') as SocialLayoutKey,
    palette: (slide.palette || 'night') as SocialPaletteKey,
  }))
}

function thumbSrc(uploadId: string) {
  return `/api/uploads/${uploadId}/file?thumb=400x400`
}

export function SocialLayoutForm({
  videoId,
  draft,
  sizeLabel,
  uploads,
}: {
  videoId: string
  draft: SocialDraft
  sizeLabel?: string
  uploads: SocialUploadThumb[]
}) {
  const [slides, setSlides] = useState(() => toSlides(draft))
  const [pool, setPool] = useState(() => {
    const seen = new Set(uploads.map((row) => row.id))
    const extra = draft.slides
      .map((slide) => slide.uploadId)
      .filter((id): id is string => Boolean(id))
      .filter((id) => !seen.has(id))
      .map((id) => ({ id, label: '' }))
    return [...uploads, ...extra]
  })
  const [picking, setPicking] = useState<number | null>(null)
  const [uploading, setUploading] = useState<number | null>(null)
  const [uploadError, setUploadError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const uploadTarget = useRef<number | null>(null)

  const used = new Map<string, number[]>()
  slides.forEach((slide, index) => {
    if (!slide.uploadId) return
    const list = used.get(slide.uploadId) || []
    list.push(index)
    used.set(slide.uploadId, list)
  })
  const unused = pool.filter((row) => !used.has(row.id))

  function patch(index: number, partial: Partial<SlideState>) {
    setSlides((prev) => prev.map((slide, i) => (i === index ? { ...slide, ...partial } : slide)))
  }

  function move(index: number, dir: -1 | 1) {
    const next = index + dir
    if (next < 0 || next >= slides.length) return
    setPicking(null)
    setSlides((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(next, 0, item!)
      return copy
    })
  }

  function assign(index: number, uploadId: string) {
    patch(index, { uploadId })
    setPicking(null)
  }

  function requestUpload(index: number) {
    uploadTarget.current = index
    setUploadError('')
    fileRef.current?.click()
  }

  async function onFile(list: FileList | null) {
    const file = list?.[0]
    const index = uploadTarget.current
    uploadTarget.current = null
    if (fileRef.current) fileRef.current.value = ''
    if (!file || index === null) return
    if (!file.type.startsWith('image/')) {
      setUploadError('Subí un JPEG, PNG o WebP.')
      return
    }
    setUploading(index)
    setUploadError('')
    try {
      const body = new FormData()
      body.append('files', file)
      body.append('video', videoId)
      const res = await fetch('/api/uploads', { method: 'POST', body })
      const data = (await res.json()) as {
        error?: string
        items?: { id: string; name: string }[]
      }
      if (!res.ok || !data.items?.[0]) {
        throw new Error(data.error || 'No se pudo subir la foto')
      }
      const item = data.items[0]
      setPool((prev) => (prev.some((row) => row.id === item.id) ? prev : [...prev, { id: item.id, label: item.name }]))
      patch(index, { uploadId: item.id })
      setPicking(null)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No se pudo subir la foto')
    } finally {
      setUploading(null)
    }
  }

  return (
    <form action={`/api/videos/${videoId}/draft`} method="post" className="space-y-8">
      <input type="hidden" name="gate" value="layout" />
      <input type="hidden" name="slide_count" value={slides.length} />
      <input type="hidden" name="format" value={draft.format} />
      <input type="hidden" name="postType" value={draft.postType} />
      <input type="hidden" name="carouselKind" value={draft.carouselKind || ''} />
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => void onFile(event.target.files)}
      />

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
          2 · Placas ({slides.length})
        </p>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Los textos ya están. Ahora calzá cada foto: reasigná, subí otra, o generá el fondo con
          IA. Reordená las placas antes de renderizar.
        </p>

        {unused.length ? (
          <div className="mt-5 border border-line bg-bg p-3">
            <p className="font-mono text-xs text-muted">Fotos sin asignar ({unused.length})</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {unused.map((row) => (
                <li key={row.id} className="w-20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumbSrc(row.id)}
                    alt={row.label || 'Foto sin asignar'}
                    className="aspect-square w-full border border-line object-cover"
                  />
                  <label className="mt-1 block">
                    <span className="sr-only">Asignar {row.label || 'foto'}</span>
                    <select
                      className="w-full border border-line bg-surface px-1 py-1 font-mono text-[10px]"
                      defaultValue=""
                      onChange={(event) => {
                        const value = event.target.value
                        event.target.value = ''
                        if (value === '') return
                        assign(Number(value), row.id)
                      }}
                    >
                      <option value="">Asignar…</option>
                      {slides.map((slide, index) => (
                        <option key={slide.key} value={index}>
                          Placa {index + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {slides.length > 1 ? (
          <ol className="mt-5 flex gap-2 overflow-x-auto pb-1">
            {slides.map((slide, index) => (
              <li key={slide.key} className="shrink-0">
                <a
                  href={`#placa-${index + 1}`}
                  className="block w-16 border border-line bg-bg hover:border-muted"
                >
                  {slide.uploadId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbSrc(slide.uploadId)}
                      alt=""
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square items-center justify-center font-mono text-[10px] text-muted">
                      IA
                    </div>
                  )}
                  <p className="px-1 py-0.5 text-center font-mono text-[10px] text-muted">{index + 1}</p>
                </a>
              </li>
            ))}
          </ol>
        ) : null}

        {uploadError ? (
          <p className="mt-4 border border-primary/40 bg-bg px-3 py-2 text-sm text-primary">{uploadError}</p>
        ) : null}

        <div className="mt-6 space-y-6">
          {slides.map((slide, index) => {
            const usedOn = slide.uploadId ? used.get(slide.uploadId) || [] : []
            const reused = usedOn.length > 1
            return (
              <div
                key={slide.key}
                id={`placa-${index + 1}`}
                className="border border-line bg-bg p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs text-accent">Placa {index + 1}</p>
                  {slides.length > 1 ? (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                        className="border border-line px-2 py-1 font-mono text-[11px] hover:border-muted disabled:opacity-40"
                      >
                        Subir
                      </button>
                      <button
                        type="button"
                        disabled={index === slides.length - 1}
                        onClick={() => move(index, 1)}
                        className="border border-line px-2 py-1 font-mono text-[11px] hover:border-muted disabled:opacity-40"
                      >
                        Bajar
                      </button>
                    </div>
                  ) : null}
                </div>

                <input type="hidden" name={`slide_${index}_uploadId`} value={slide.uploadId} />
                <input type="hidden" name={`slide_${index}_imagePath`} value="" />

                <div className="mt-4 grid gap-4 sm:grid-cols-[140px_1fr]">
                  <div>
                    {slide.uploadId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc(slide.uploadId)}
                        alt={`Foto de la placa ${index + 1}`}
                        className="aspect-square w-full border border-line object-cover"
                      />
                    ) : (
                      <div className="flex aspect-square items-center justify-center border border-dashed border-line font-mono text-[11px] text-muted">
                        Se genera con IA
                      </div>
                    )}
                    {reused ? (
                      <p className="mt-1 font-mono text-[10px] text-primary">
                        Misma foto en {usedOn.map((i) => i + 1).join(', ')}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => setPicking(picking === index ? null : index)}
                        className="border border-line px-2 py-1.5 font-mono text-[11px] hover:border-muted"
                      >
                        {pool.length ? 'Elegir foto' : 'Sin fotos del proyecto'}
                      </button>
                      <button
                        type="button"
                        disabled={uploading === index}
                        onClick={() => requestUpload(index)}
                        className="border border-line px-2 py-1.5 font-mono text-[11px] hover:border-muted disabled:opacity-50"
                      >
                        {uploading === index ? 'Subiendo…' : 'Subir otra'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          patch(index, { uploadId: '' })
                          setPicking(null)
                        }}
                        className="border border-line px-2 py-1.5 font-mono text-[11px] hover:border-muted"
                      >
                        Generar con IA
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block">
                      <span className="font-mono text-xs text-muted">Headline</span>
                      <input
                        name={`slide_${index}_headline`}
                        required
                        value={slide.headline}
                        onChange={(event) => patch(index, { headline: event.target.value })}
                        className="mt-2 w-full border border-line bg-surface px-3 py-2 text-lg font-semibold"
                      />
                    </label>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="font-mono text-xs text-muted">Layout</span>
                        <select
                          name={`slide_${index}_layout`}
                          value={slide.layout}
                          onChange={(event) =>
                            patch(index, { layout: event.target.value as SocialLayoutKey })
                          }
                          className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                        >
                          {SOCIAL_LAYOUT_CATALOG.map((row) => (
                            <option key={row.key} value={row.key}>
                              {row.label} · {row.note}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs text-muted">Paleta</span>
                        <select
                          name={`slide_${index}_palette`}
                          value={slide.palette}
                          onChange={(event) =>
                            patch(index, { palette: event.target.value as SocialPaletteKey })
                          }
                          className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                        >
                          {SOCIAL_PALETTE_CATALOG.map((row) => (
                            <option key={row.key} value={row.key}>
                              {row.label} · {row.note}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="mt-3 block">
                      <span className="font-mono text-xs text-muted">Cuerpo</span>
                      <textarea
                        name={`slide_${index}_body`}
                        rows={2}
                        value={slide.body}
                        onChange={(event) => patch(index, { body: event.target.value })}
                        className="mt-2 w-full border border-line bg-surface px-3 py-2"
                      />
                    </label>
                    <label className="mt-3 block">
                      <span className="font-mono text-xs text-muted">
                        imagePrompt {slide.uploadId ? '(backup si soltás la foto)' : '(fondo IA, EN)'}
                      </span>
                      <textarea
                        name={`slide_${index}_imagePrompt`}
                        rows={2}
                        value={slide.imagePrompt}
                        onChange={(event) => patch(index, { imagePrompt: event.target.value })}
                        className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono text-sm"
                      />
                    </label>
                  </div>
                </div>

                {picking === index && pool.length ? (
                  <div className="mt-4 border border-line bg-surface p-3">
                    <p className="font-mono text-xs text-muted">Elegí una foto del proyecto</p>
                    <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {pool.map((row) => {
                        const assigned = used.get(row.id) || []
                        const current = row.id === slide.uploadId
                        return (
                          <li key={row.id}>
                            <button
                              type="button"
                              onClick={() => assign(index, row.id)}
                              className={`block w-full border ${
                                current ? 'border-accent' : 'border-line hover:border-muted'
                              }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={thumbSrc(row.id)}
                                alt={row.label || 'Foto del proyecto'}
                                className="aspect-square w-full object-cover"
                              />
                              <p className="truncate px-1 py-0.5 font-mono text-[10px] text-muted">
                                {current
                                  ? 'Esta'
                                  : assigned.length
                                    ? `Placa ${assigned.map((i) => i + 1).join(',')}`
                                    : 'Libre'}
                              </p>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
            )
          })}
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
          Aprobar y generar placas
        </button>
      </div>
    </form>
  )
}
