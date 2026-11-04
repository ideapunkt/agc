import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { loadHubCatalog } from '@/server/hub-catalog'
import { CreateProjectHub } from '@/components/CreateProjectHub'

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { user, account } = await requireAccount()
  const { error } = await searchParams

  if (account.status !== 'active') {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <p className="border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          Tu acceso está pausado. No puedes crear videos hasta que el dueño te reactive.
        </p>
      </main>
    )
  }

  const pb = await authService()
  const profile = await pb.collection('users').getOne(user.id)
  const catalog = await loadHubCatalog(pb, account.accountId, profile)

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Nuevo</p>
      <h1 className="mt-2 text-3xl font-semibold">Crear un proyecto</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Elige el tipo de proyecto y sigue los pasos. La marca y los looks se rellenan con lo que guardaste en{' '}
        <a href="/app/marca" className="text-accent">
          Marca
        </a>
        .
      </p>
      {error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">{error}</p>
      ) : null}
      <CreateProjectHub catalog={catalog} />
    </main>
  )
}
