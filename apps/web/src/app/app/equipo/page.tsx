import { redirect } from 'next/navigation'
import { listAccountMembers, listPendingInvites } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { TeamPanel } from '@/components/TeamPanel'

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { account } = await requireAccount()
  if (!(account.role === 'owner' && account.status === 'active')) redirect('/app')
  const { error } = await searchParams
  const pb = await authService()
  let members: Awaited<ReturnType<typeof listAccountMembers>> = []
  let invites: Awaited<ReturnType<typeof listPendingInvites>> = []
  try {
    members = await listAccountMembers(pb, account.accountId)
    invites = await listPendingInvites(pb, account.accountId)
  } catch {
    members = []
    invites = []
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Cuenta</p>
      <h1 className="mt-2 text-3xl font-semibold">Equipo</h1>
      {error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">{error}</p>
      ) : null}
      <TeamPanel members={members} invites={invites} />
    </main>
  )
}
