import type PocketBase from 'pocketbase'

export class QuotaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QuotaError'
  }
}

function pbDate(d: Date) {
  return d.toISOString().replace('T', ' ')
}

export type InstanceSettings = {
  id: string
  max_videos_per_user: number
  max_videos_instance: number
  quota_window_days: number
}

export type AccountQuotaSnapshot = {
  accountId: string
  used: number
  limit: number
  override: number
  defaultLimit: number
  windowDays: number
}

/** @deprecated use AccountQuotaSnapshot */
export type UserQuotaSnapshot = AccountQuotaSnapshot & { userId?: string }

export async function getInstanceSettings(pb: PocketBase) {
  const list = await pb.collection('instance_settings').getList(1, 1)
  const row = list.items[0]
  if (!row) throw new Error('Falta instance_settings. Corre npm run db:migrate.')
  return {
    id: row.id as string,
    max_videos_per_user: Number(row.max_videos_per_user) || 0,
    max_videos_instance: Number(row.max_videos_instance) || 0,
    quota_window_days: Number(row.quota_window_days) || 30,
  } satisfies InstanceSettings
}

export function effectiveAccountLimit(
  settings: InstanceSettings,
  quotaOverride: number | null | undefined,
) {
  const override = Number(quotaOverride) || 0
  return override > 0 ? override : settings.max_videos_per_user
}

/** @deprecated alias */
export const effectiveUserLimit = effectiveAccountLimit

export function quotaWindowSince(windowDays: number) {
  return pbDate(new Date(Date.now() - windowDays * 86400000))
}

/** Cuenta videos en la ventana de cuota, agrupados por account id. */
export async function countVideosInWindowByAccount(pb: PocketBase, windowDays: number) {
  const since = quotaWindowSince(windowDays)
  const counts = new Map<string, number>()
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const batch = await pb.collection('videos').getList(page, 200, {
      filter: `created >= "${since}"`,
      fields: 'id,account,user',
    })
    totalPages = batch.totalPages
    for (const row of batch.items) {
      const aid = String(row.account || row.user || '')
      if (!aid) continue
      counts.set(aid, (counts.get(aid) || 0) + 1)
    }
    page += 1
  }
  let instanceUsed = 0
  for (const n of counts.values()) instanceUsed += n
  return { since, counts, instanceUsed }
}

/** @deprecated use countVideosInWindowByAccount */
export const countVideosInWindowByUser = countVideosInWindowByAccount

export async function getAccountQuotaSnapshot(
  pb: PocketBase,
  accountId: string,
  opts?: { settings?: InstanceSettings; used?: number; quotaOverride?: number },
): Promise<AccountQuotaSnapshot> {
  const settings = opts?.settings ?? (await getInstanceSettings(pb))
  let override = opts?.quotaOverride
  if (override === undefined) {
    const account = await pb.collection('accounts').getOne(accountId)
    override = Number(account.quota_override) || 0
  }
  const limit = effectiveAccountLimit(settings, override)
  let used = opts?.used
  if (used === undefined) {
    const since = quotaWindowSince(settings.quota_window_days)
    const count = await pb.collection('videos').getList(1, 1, {
      filter: `account = "${accountId}" && created >= "${since}"`,
    })
    used = count.totalItems
  }
  return {
    accountId,
    used,
    limit,
    override: Number(override) || 0,
    defaultLimit: settings.max_videos_per_user,
    windowDays: settings.quota_window_days,
  }
}

/** @deprecated prefer getAccountQuotaSnapshot */
export async function getUserQuotaSnapshot(
  pb: PocketBase,
  userId: string,
  opts?: { settings?: InstanceSettings; used?: number },
): Promise<UserQuotaSnapshot> {
  const settings = opts?.settings ?? (await getInstanceSettings(pb))
  // Resolve personal/owner account for legacy admin views keyed by user
  let accountId = userId
  let override = 0
  try {
    const accounts = await pb.collection('accounts').getList(1, 1, {
      filter: `owner = "${userId}"`,
    })
    if (accounts.items[0]) {
      accountId = accounts.items[0].id
      override = Number(accounts.items[0].quota_override) || 0
    }
  } catch {
    /* fall through */
  }
  const snap = await getAccountQuotaSnapshot(pb, accountId, {
    settings,
    used: opts?.used,
    quotaOverride: override,
  })
  return { ...snap, userId }
}

export async function assertQuota(pb: PocketBase, accountId: string) {
  const settings = await getInstanceSettings(pb)
  const snap = await getAccountQuotaSnapshot(pb, accountId, { settings })
  if (snap.used >= snap.limit) {
    throw new QuotaError(
      `Cuota de la cuenta agotada (${snap.used}/${snap.limit} en ${snap.windowDays} días).`,
    )
  }

  const since = quotaWindowSince(settings.quota_window_days)
  const instanceCount = await pb.collection('videos').getList(1, 1, {
    filter: `created >= "${since}"`,
  })
  if (instanceCount.totalItems >= settings.max_videos_instance) {
    throw new QuotaError(
      `Cuota de la instancia agotada (${instanceCount.totalItems}/${settings.max_videos_instance} en ${settings.quota_window_days} días).`,
    )
  }

  return { settings, used: snap.used, limit: snap.limit }
}
