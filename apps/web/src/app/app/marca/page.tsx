import { listBrandLogos, parseBumperLook } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { BrandingPanel } from '@/components/BrandingPanel'

export default async function BrandPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user, account } = await requireAccount()
  const { error } = await searchParams
  const pb = await authService()
  const profile = await pb.collection('users').getOne(user.id)
  let logos: Awaited<ReturnType<typeof listBrandLogos>> = []
  try {
    logos = await listBrandLogos(pb, account.accountId)
  } catch {
    logos = []
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Cuenta</p>
      <h1 className="mt-2 text-3xl font-semibold">Marca</h1>
      {error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">{error}</p>
      ) : null}
      {account.status !== 'active' ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          Tu acceso está pausado: no puedes editar la marca.
        </p>
      ) : (
        <BrandingPanel
          brandName={String(profile.brand_name || '')}
          contactUrl={String(profile.contact_url || '')}
          contactPhone={String(profile.contact_phone || '')}
          logos={logos}
          bumperLook={parseBumperLook(profile.bumper_look)}
        />
      )}
    </main>
  )
}
