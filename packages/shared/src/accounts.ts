import { createHash, randomBytes } from 'node:crypto'
import type PocketBase from 'pocketbase'

export type AccountRole = 'owner' | 'member'
export type MemberStatus = 'active' | 'paused' | 'removed'

export type AccountContext = {
  accountId: string
  accountName: string
  membershipId: string
  userId: string
  role: AccountRole
  status: MemberStatus
  label: string
  quotaOverride: number
}

export class AccountError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AccountError'
  }
}

export function assertAccountCanProduce(ctx: AccountContext) {
  if (ctx.status === 'paused') {
    throw new AccountError('Tu acceso a esta cuenta está pausado. Pedile al dueño que te reactive.')
  }
  if (ctx.status === 'removed') {
    throw new AccountError('Ya no sos miembro de esta cuenta.')
  }
  if (ctx.status !== 'active') {
    throw new AccountError('No tenés acceso activo a esta cuenta.')
  }
}

export function assertAccountOwner(ctx: AccountContext) {
  if (ctx.role !== 'owner' || ctx.status !== 'active') {
    throw new AccountError('Solo el dueño de la cuenta puede hacer eso.')
  }
}

export async function ensurePersonalAccount(pb: PocketBase, userId: string): Promise<AccountContext> {
  try {
    return await getActiveAccountContext(pb, userId)
  } catch {
    /* create below */
  }

  const user = await pb.collection('users').getOne(userId)
  const name =
    String(user.brand_name || '').trim() ||
    String(user.name || '').trim() ||
    String(user.email || 'Cuenta').split('@')[0] ||
    'Cuenta'

  const account = await pb.collection('accounts').create({
    name: name.slice(0, 120),
    owner: userId,
    quota_override: Number(user.quota_override) || 0,
  })
  await pb.collection('account_members').create({
    account: account.id,
    user: userId,
    role: 'owner',
    status: 'active',
    label: String(user.name || '').trim().slice(0, 80),
  })
  return getActiveAccountContext(pb, userId)
}

/** Preferencia: membership active (no owner pausado), priorizando la más reciente. */
export async function getActiveAccountContext(pb: PocketBase, userId: string): Promise<AccountContext> {
  const page = await pb.collection('account_members').getList(1, 20, {
    filter: `user = "${userId}" && status != "removed"`,
    sort: '-updated',
  })
  if (!page.items.length) {
    throw new AccountError('No tenés una cuenta activa. Cerrá sesión y volvé a entrar.')
  }
  const preferred =
    page.items.find((m) => m.status === 'active' && m.role === 'member') ||
    page.items.find((m) => m.role === 'owner' && m.status === 'active') ||
    page.items.find((m) => m.status === 'active') ||
    page.items[0]!

  const account = await pb.collection('accounts').getOne(String(preferred.account))
  return {
    accountId: account.id,
    accountName: String(account.name || ''),
    membershipId: preferred.id,
    userId,
    role: preferred.role as AccountRole,
    status: preferred.status as MemberStatus,
    label: String(preferred.label || ''),
    quotaOverride: Number(account.quota_override) || 0,
  }
}

export type AccountMemberRow = {
  id: string
  userId: string
  email: string
  name: string
  role: AccountRole
  status: MemberStatus
  label: string
  created: string
}

export async function listAccountMembers(pb: PocketBase, accountId: string): Promise<AccountMemberRow[]> {
  const page = await pb.collection('account_members').getList(1, 100, {
    filter: `account = "${accountId}" && status != "removed"`,
    sort: 'created',
  })
  const rows: AccountMemberRow[] = []
  for (const m of page.items) {
    let email = ''
    let name = ''
    try {
      const user = await pb.collection('users').getOne(String(m.user))
      email = String(user.email || '')
      name = String(user.name || '')
    } catch {
      email = String(m.user)
    }
    rows.push({
      id: m.id,
      userId: String(m.user),
      email,
      name,
      role: m.role as AccountRole,
      status: m.status as MemberStatus,
      label: String(m.label || ''),
      created: String(m.created || ''),
    })
  }
  return rows
}

export type AccountInviteRow = {
  id: string
  email: string
  role: string
  expiresAt: string
  created: string
  token?: string
}

export async function listPendingInvites(pb: PocketBase, accountId: string): Promise<AccountInviteRow[]> {
  const now = new Date().toISOString().replace('T', ' ')
  const page = await pb.collection('account_invites').getList(1, 50, {
    filter: `account = "${accountId}" && accepted_at = null && revoked_at = null && expires_at > "${now}"`,
    sort: '-created',
  })
  return page.items.map((row) => ({
    id: row.id,
    email: String(row.email || ''),
    role: String(row.role || 'member'),
    expiresAt: String(row.expires_at || ''),
    created: String(row.created || ''),
  }))
}

function hashInviteToken(raw: string) {
  return createHash('sha256').update(raw).digest('hex')
}

export function generateInviteToken() {
  const raw = randomBytes(24).toString('hex')
  return { raw, hash: hashInviteToken(raw) }
}

export async function createAccountInvite(
  pb: PocketBase,
  opts: { accountId: string; email: string; invitedBy: string; days?: number },
) {
  const email = opts.email.trim().toLowerCase()
  if (!email || !email.includes('@')) throw new AccountError('Email inválido.')

  const existingMember = await pb.collection('account_members').getList(1, 200, {
    filter: `account = "${opts.accountId}" && status != "removed"`,
  })
  for (const m of existingMember.items) {
    try {
      const user = await pb.collection('users').getOne(String(m.user))
      if (String(user.email || '').toLowerCase() === email) {
        throw new AccountError('Esa persona ya es miembro de la cuenta.')
      }
    } catch (err) {
      if (err instanceof AccountError) throw err
    }
  }

  const pending = await pb.collection('account_invites').getList(1, 20, {
    filter: `account = "${opts.accountId}" && email = "${email}" && accepted_at = null && revoked_at = null`,
  })
  for (const row of pending.items) {
    await pb.collection('account_invites').update(row.id, {
      revoked_at: new Date().toISOString(),
    })
  }

  const token = generateInviteToken()
  const days = opts.days ?? 14
  const expires = new Date(Date.now() + days * 86400000).toISOString()
  const invite = await pb.collection('account_invites').create({
    account: opts.accountId,
    email,
    role: 'member',
    token_hash: token.hash,
    expires_at: expires,
    invited_by: opts.invitedBy,
  })
  return {
    id: invite.id as string,
    email,
    token: token.raw,
    expiresAt: expires,
  }
}

export async function revokeAccountInvite(pb: PocketBase, accountId: string, inviteId: string) {
  const invite = await pb.collection('account_invites').getOne(inviteId)
  if (String(invite.account) !== accountId) throw new AccountError('Invitación no encontrada.')
  await pb.collection('account_invites').update(inviteId, {
    revoked_at: new Date().toISOString(),
  })
}

export async function getInviteByToken(pb: PocketBase, rawToken: string) {
  const hash = hashInviteToken(rawToken.trim())
  try {
    const invite = await pb.collection('account_invites').getFirstListItem(`token_hash = "${hash}"`)
    return invite
  } catch {
    return null
  }
}

export async function acceptAccountInvite(pb: PocketBase, rawToken: string, userId: string) {
  const invite = await getInviteByToken(pb, rawToken)
  if (!invite) throw new AccountError('Invitación inválida o inexistente.')
  if (invite.revoked_at) throw new AccountError('Esta invitación fue revocada.')
  if (invite.accepted_at) throw new AccountError('Esta invitación ya fue usada.')
  const expires = new Date(String(invite.expires_at))
  if (Number.isNaN(expires.getTime()) || expires.getTime() < Date.now()) {
    throw new AccountError('Esta invitación expiró.')
  }

  const user = await pb.collection('users').getOne(userId)
  const inviteEmail = String(invite.email || '').toLowerCase()
  if (String(user.email || '').toLowerCase() !== inviteEmail) {
    throw new AccountError(`Esta invitación es para ${invite.email}. Entrá con ese email.`)
  }

  const accountId = String(invite.account)
  const existing = await pb.collection('account_members').getList(1, 1, {
    filter: `account = "${accountId}" && user = "${userId}"`,
  })
  if (existing.items[0]) {
    await pb.collection('account_members').update(existing.items[0].id, {
      status: 'active',
      role: 'member',
    })
  } else {
    await pb.collection('account_members').create({
      account: accountId,
      user: userId,
      role: 'member',
      status: 'active',
      label: String(user.name || '').trim().slice(0, 80),
    })
  }

  // v1: una cuenta activa — pausar otras memberships y apuntar API keys a esta cuenta
  const others = await pb.collection('account_members').getList(1, 50, {
    filter: `user = "${userId}" && account != "${accountId}" && status = "active"`,
  })
  for (const m of others.items) {
    await pb.collection('account_members').update(m.id, { status: 'paused' })
  }
  const keys = await pb.collection('api_keys').getList(1, 20, {
    filter: `user = "${userId}" && revoked_at = null`,
  })
  for (const key of keys.items) {
    await pb.collection('api_keys').update(key.id, { account: accountId })
  }

  await pb.collection('account_invites').update(invite.id, {
    accepted_at: new Date().toISOString(),
  })
  return getActiveAccountContext(pb, userId)
}

export async function setMemberStatus(
  pb: PocketBase,
  opts: { accountId: string; memberId: string; status: MemberStatus; actorUserId: string },
) {
  const member = await pb.collection('account_members').getOne(opts.memberId)
  if (String(member.account) !== opts.accountId) throw new AccountError('Miembro no encontrado.')
  if (member.role === 'owner') throw new AccountError('No podés pausar ni sacar al dueño.')
  if (String(member.user) === opts.actorUserId) {
    throw new AccountError('No podés cambiar tu propio acceso así.')
  }
  await pb.collection('account_members').update(opts.memberId, { status: opts.status })
}

export async function updateMemberLabel(
  pb: PocketBase,
  opts: { accountId: string; memberId: string; label: string },
) {
  const member = await pb.collection('account_members').getOne(opts.memberId)
  if (String(member.account) !== opts.accountId) throw new AccountError('Miembro no encontrado.')
  await pb.collection('account_members').update(opts.memberId, {
    label: opts.label.trim().slice(0, 80),
  })
}
