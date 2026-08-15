import { getInviteByToken } from '@agc/shared'
import { authService, getSessionUser } from '@/server/pb'

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { token } = await params
  const { error } = await searchParams
  const user = await getSessionUser()
  const pb = await authService()
  const invite = await getInviteByToken(pb, token)

  let accountName = ''
  let inviteEmail = ''
  let invalid = !invite
  let statusMsg = ''

  if (invite) {
    inviteEmail = String(invite.email || '')
    if (invite.revoked_at) {
      invalid = true
      statusMsg = 'Esta invitación fue revocada.'
    } else if (invite.accepted_at) {
      invalid = true
      statusMsg = 'Esta invitación ya fue usada.'
    } else {
      const expires = new Date(String(invite.expires_at))
      if (Number.isNaN(expires.getTime()) || expires.getTime() < Date.now()) {
        invalid = true
        statusMsg = 'Esta invitación expiró.'
      }
    }
    try {
      const account = await pb.collection('accounts').getOne(String(invite.account))
      accountName = String(account.name || 'cuenta')
    } catch {
      accountName = 'cuenta'
    }
  } else {
    statusMsg = 'Invitación inválida o inexistente.'
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Invitación</p>
      <h1 className="mt-2 text-3xl font-semibold">Unirte al equipo</h1>

      {invalid ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          {statusMsg}
        </p>
      ) : (
        <>
          <p className="mt-4 text-muted">
            Te invitaron a <span className="text-ink">{accountName}</span>
            {inviteEmail ? (
              <>
                {' '}
                como <span className="text-ink">{inviteEmail}</span>
              </>
            ) : null}
            .
          </p>

          {error ? (
            <p className="mt-4 border border-primary/40 bg-surface px-3 py-2 text-sm text-primary">{error}</p>
          ) : null}

          {user ? (
            <form action="/api/invite/accept" method="post" className="mt-8">
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="w-full bg-primary py-2.5 font-semibold text-white">
                Aceptar invitación
              </button>
            </form>
          ) : (
            <div className="mt-8 space-y-3 text-sm">
              <p className="text-muted">Entrá o registrate con el email de la invitación.</p>
              <a
                href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                className="block bg-primary py-2.5 text-center font-semibold text-white"
              >
                Entrar
              </a>
              <a
                href={`/register?next=${encodeURIComponent(`/invite/${token}`)}&email=${encodeURIComponent(inviteEmail)}`}
                className="block border border-line py-2.5 text-center hover:border-muted"
              >
                Crear cuenta
              </a>
            </div>
          )}
        </>
      )}
    </main>
  )
}
