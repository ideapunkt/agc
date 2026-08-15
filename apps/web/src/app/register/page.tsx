import { redirect } from 'next/navigation'
import { getSessionUser } from '@/server/pb'

function safeNext(raw?: string) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/app'
  return raw
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; email?: string }>
}) {
  const params = await searchParams
  const next = safeNext(params.next)
  if (await getSessionUser()) redirect(next)
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-3xl font-semibold">Crear cuenta</h1>
      <p className="mt-2 text-muted">
        Al registrarte se genera una API key. Copiala: solo se muestra una vez.
      </p>
      {params.error ? (
        <p className="mt-4 border border-primary/40 bg-surface px-3 py-2 text-sm">{params.error}</p>
      ) : null}
      <form action="/api/auth/register" method="post" className="mt-8 grid gap-4">
        <input type="hidden" name="next" value={next} />
        <label className="grid gap-1 text-sm">
          Nombre
          <input name="name" required minLength={2} className="border border-line bg-bg px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">
          Email
          <input
            name="email"
            type="email"
            required
            defaultValue={params.email || ''}
            className="border border-line bg-bg px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Contraseña
          <input
            name="password"
            type="password"
            required
            minLength={8}
            className="border border-line bg-bg px-3 py-2"
          />
        </label>
        <button type="submit" className="bg-primary py-2.5 font-semibold text-white">
          Crear cuenta y API key
        </button>
      </form>
    </main>
  )
}
