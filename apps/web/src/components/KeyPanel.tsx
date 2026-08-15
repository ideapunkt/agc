'use client'

import { useState } from 'react'

export function KeyPanel({ prefix, flashKey }: { prefix: string; flashKey: string | null }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    if (!flashKey) return
    await navigator.clipboard.writeText(flashKey)
    setCopied(true)
  }

  return (
    <section className="mt-10 border border-line bg-surface p-6">
      <p className="font-mono text-xs text-muted">API key activa</p>
      <p className="mt-2 font-mono text-lg">{prefix}…</p>
      {flashKey ? (
        <div className="mt-4 border border-primary/50 bg-bg p-4">
          <p className="text-sm">Copiá la clave ahora. No la volvemos a mostrar.</p>
          <code className="mt-2 block break-all font-mono text-sm text-accent">{flashKey}</code>
          <button type="button" onClick={copy} className="mt-3 bg-primary px-3 py-1.5 text-sm text-white">
            {copied ? 'Copiada' : 'Copiar clave'}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">El valor completo solo aparece al crear o rotar la clave.</p>
      )}
      <form action="/api/keys/rotate" method="post" className="mt-5">
        <button type="submit" className="border border-line px-4 py-2 text-sm hover:border-muted">
          Rotar API key
        </button>
      </form>
    </section>
  )
}
