import { redirect } from 'next/navigation'
import { getSessionUser } from '@/server/pb'

function safeNext(raw?: string) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/app'
  return raw
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>
}) {
  const params = await searchParams
  const next = safeNext(params.next)
  if (await getSessionUser()) redirect(next)
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-3xl font-semibold">Entrar</h1>
      <p className="mt-2 text-muted">Tu API key vive en el panel, no en este formulario.</p>
      {params.error ? (
        <p className="mt-4 border border-primary/40 bg-surface px-3 py-2 text-sm">{params.error}</p>
      ) : null}
      <form action="/api/auth/login" method="post" className="mt-8 grid gap-4">
        <input type="hidden" name="next" value={next} />
        <label className="grid gap-1 text-sm">
          Email
          <input
            name="email"
            type="email"
            required
            className="border border-line bg-bg px-3 py-2 text-ink"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Contraseña
          <input
            name="password"
            type="password"
            required
            className="border border-line bg-bg px-3 py-2 text-ink"
          />
        </label>
        <button type="submit" className="bg-primary py-2.5 font-semibold text-white">
          Entrar al panel
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        ¿No tenés cuenta?{' '}
        <a href={`/register?next=${encodeURIComponent(next)}`}>Crear cuenta</a>
      </p>
    </main>
  )
}
