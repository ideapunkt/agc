export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <p className="font-mono text-xs text-accent">404</p>
      <h1 className="mt-2 text-3xl font-semibold">No está.</h1>
      <p className="mt-3 text-muted">Ese video no existe, todavía no terminó de renderizar, o la URL está mal.</p>
      <a href="/" className="mt-6 inline-block text-accent">
        Volver al inicio
      </a>
    </main>
  )
}
