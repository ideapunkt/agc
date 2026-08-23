'use client'

import { useEffect, useRef, useState } from 'react'
import { MAX_SOCIAL_SLIDES } from '@agc/shared/client'

type Item = { id: string; file: File; url: string }

export function SocialImagePicker() {
  const [items, setItems] = useState<Item[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const payload = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      items.forEach((item) => URL.revokeObjectURL(item.url))
    }
    // revoke only on unmount; per-item revoke happens on remove
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function syncPayload(next: Item[]) {
    const input = payload.current
    if (!input || typeof DataTransfer === 'undefined') return
    const transfer = new DataTransfer()
    next.forEach((item) => transfer.items.add(item.file))
    input.files = transfer.files
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return
    const incoming = Array.from(list).filter((file) => file.type.startsWith('image/'))
    setItems((prev) => {
      const next = [
        ...prev,
        ...incoming.map((file) => ({
          id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          url: URL.createObjectURL(file),
        })),
      ]
      syncPayload(next)
      return next
    })
    if (picker.current) picker.current.value = ''
  }

  function remove(id: string) {
    setItems((prev) => {
      const found = prev.find((item) => item.id === id)
      if (found) URL.revokeObjectURL(found.url)
      const next = prev.filter((item) => item.id !== id)
      syncPayload(next)
      return next
    })
  }

  const extra = Math.max(0, items.length - MAX_SOCIAL_SLIDES)
  const over = extra > 0

  return (
    <div>
      <span className="font-mono text-xs text-muted">Imágenes propias (opcional)</span>
      <input
        ref={picker}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => addFiles(event.target.files)}
        className="mt-2 w-full border border-line bg-bg px-3 py-2 font-mono text-xs"
      />
      <input ref={payload} type="file" name="files" multiple hidden />
      <p className={`mt-1 text-xs ${over ? 'text-primary' : 'text-muted'}`}>
        {over
          ? `Máximo ${MAX_SOCIAL_SLIDES} imágenes. Tenés ${items.length}: quitá ${extra} para continuar.`
          : `Una por placa, en orden. Máximo ${MAX_SOCIAL_SLIDES}. Sin imágenes, el fondo se genera con IA o stock.`}
      </p>

      {items.length ? (
        <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
          {items.map((item, index) => {
            const overflow = index >= MAX_SOCIAL_SLIDES
            return (
              <li
                key={item.id}
                className={`relative overflow-hidden border ${
                  overflow ? 'border-primary' : 'border-line'
                } bg-bg`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={item.file.name} className="aspect-square w-full object-cover" />
                <p className="truncate px-1.5 py-1 font-mono text-[10px] text-muted">
                  {index + 1}. {item.file.name}
                </p>
                <button
                  type="button"
                  onClick={() => remove(item.id)}
                  className="absolute right-1 top-1 border border-line bg-bg/90 px-1.5 py-0.5 font-mono text-[10px] hover:border-muted"
                >
                  Quitar
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}

      {over ? <input type="hidden" name="images_over_limit" value="1" /> : null}
    </div>
  )
}
