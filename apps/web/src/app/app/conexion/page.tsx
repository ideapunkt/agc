import { authService } from '@/server/pb'
import { consumeFlashKey, requireAccount } from '@/server/auth'
import { KeyPanel } from '@/components/KeyPanel'

export default async function ConnectionPage() {
  const { user } = await requireAccount()
  const pb = await authService()
  const flashKey = await consumeFlashKey()
  const keys = await pb.collection('api_keys').getList(1, 5, {
    filter: `user = "${user.id}" && revoked_at = null`,
    sort: '-id',
  })
  const active = keys.items[0]

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Cuenta</p>
      <h1 className="mt-2 text-3xl font-semibold">Conexión con el agente</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Usa esta API key para pedirle videos al agente (MCP) con la misma cuenta y marca.
      </p>
      <KeyPanel prefix={active?.prefix ?? '—'} flashKey={flashKey} />
    </main>
  )
}
