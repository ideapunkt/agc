'use client'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <p className="font-mono text-xs text-primary">Error</p>
      <h1 className="mt-2 text-3xl font-semibold">Algo se rompió en esta página.</h1>
      <p className="mt-3 text-muted">{error.message || 'Reintentá o volvé al inicio.'}</p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className="bg-primary px-4 py-2 text-white">
          Reintentar
        </button>
        <a href="/" className="border border-line px-4 py-2">
          Inicio
        </a>
      </div>
    </main>
  )
}
