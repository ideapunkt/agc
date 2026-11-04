import { listCustomLooks } from '@agc/shared'
import { requireAccount } from '@/server/auth'
import { authService } from '@/server/pb'

export const dynamic = 'force-dynamic'

const fieldClass = 'border border-line bg-surface px-3 py-2 text-sm'

export default async function LooksPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>
}) {
  const { account } = await requireAccount()
  const params = await searchParams
  const pb = await authService()
  let looks: Awaited<ReturnType<typeof listCustomLooks>> = []
  try {
    looks = await listCustomLooks(pb, account.accountId)
  } catch {
    // La colección no existe hasta que corra la migración 017.
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <a href="/app" className="font-mono text-xs text-accent">
        ← Proyectos
      </a>
      <p className="mt-6 font-mono text-xs tracking-[0.18em] text-accent uppercase">Estilos guardados</p>
      <h1 className="mt-2 text-3xl font-semibold">Mis looks</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Para ver cómo se ven los looks integrados, mira la{' '}
        <a href="/app/galeria" className="text-accent">
          galería
        </a>
        . Los tuyos se crean al subir una imagen de referencia en un video 100 % Remotion y ponerle nombre. Aquí los
        renombras o los borras; los videos ya generados no cambian.
      </p>

      {params.saved ? <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">Nombre actualizado.</p> : null}
      {params.deleted ? <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">Look borrado.</p> : null}
      {params.error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">{params.error}</p>
      ) : null}

      {looks.length === 0 ? (
        <p className="mt-8 border border-line bg-surface px-4 py-6 text-sm text-muted">
          Todavía no tienes looks guardados.
        </p>
      ) : (
        <ul className="mt-8 space-y-4">
          {looks.map((look) => {
            const { surface, accent } = look.theme
            const swatches = [surface.bg, surface.ink, accent, surface.accent2].filter(Boolean) as string[]
            return (
              <li key={look.id} className="border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex">
                    {swatches.map((color, i) => (
                      <span
                        key={`${color}-${i}`}
                        title={color}
                        className="-ml-2 h-8 w-8 rounded-full border border-line first:ml-0"
                        style={{ background: color }}
                      />
                    ))}
                  </div>
                  <p className="font-mono text-xs text-muted">
                    {surface.tone === 'dark' ? 'oscuro' : 'claro'} · fondo {surface.style} · tarjetas {surface.card}
                    {surface.motif !== 'none' ? ` · ${surface.motif}` : ''} · letra{' '}
                    {surface.display === 'condensed' ? 'condensada' : 'normal'}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <form action={`/api/looks/${look.id}/rename`} method="post" className="flex items-end gap-2">
                    <label className="block">
                      <span className="font-mono text-xs text-muted">Nombre</span>
                      <input
                        name="name"
                        defaultValue={look.name}
                        required
                        maxLength={60}
                        className={`mt-1 block w-64 ${fieldClass}`}
                      />
                    </label>
                    <button type="submit" className="border border-line px-4 py-2 text-sm hover:border-muted">
                      Guardar
                    </button>
                  </form>
                  <details className="text-sm">
                    <summary className="cursor-pointer px-2 py-2 text-muted hover:text-primary">Borrar</summary>
                    <form action={`/api/looks/${look.id}/delete`} method="post" className="mt-2">
                      <button type="submit" className="bg-primary px-4 py-2 text-sm font-semibold text-white">
                        Sí, borrar “{look.name}”
                      </button>
                    </form>
                  </details>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
