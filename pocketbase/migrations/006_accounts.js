/**
 * 006 — Cuentas compartidas: accounts, members, invites + backfill.
 * Cada usuario existente obtiene una cuenta personal (owner) y sus records se reetiquetan.
 */
import { text, number, select, relation, date } from '../src/helpers.js'

const MEMBER_ROLES = ['owner', 'member']
const MEMBER_STATUS = ['active', 'paused', 'removed']

export async function up(ctx) {
  await ctx.createCollection({
    name: 'accounts',
    fields: [
      text('name', { required: true, max: 120, presentable: true }),
      relation('owner', 'users', { required: true, cascadeDelete: false }),
      number('quota_override', { min: 0, onlyInt: true }),
    ],
    indexes: ['CREATE INDEX `idx_accounts_owner` ON `accounts` (`owner`)'],
  })

  await ctx.createCollection({
    name: 'account_members',
    fields: [
      relation('account', 'accounts', { required: true, cascadeDelete: true }),
      relation('user', 'users', { required: true, cascadeDelete: true }),
      select('role', MEMBER_ROLES, { required: true }),
      select('status', MEMBER_STATUS, { required: true }),
      text('label', { max: 80 }),
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_account_members_account_user` ON `account_members` (`account`, `user`)',
      'CREATE INDEX `idx_account_members_user` ON `account_members` (`user`)',
      'CREATE INDEX `idx_account_members_account_status` ON `account_members` (`account`, `status`)',
    ],
  })

  await ctx.createCollection({
    name: 'account_invites',
    fields: [
      relation('account', 'accounts', { required: true, cascadeDelete: true }),
      text('email', { required: true, max: 255, presentable: true }),
      select('role', ['member'], { required: true }),
      text('token_hash', { required: true, min: 64, max: 64 }),
      date('expires_at', { required: true }),
      relation('invited_by', 'users', { required: true, cascadeDelete: false }),
      date('accepted_at'),
      date('revoked_at'),
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_account_invites_token` ON `account_invites` (`token_hash`)',
      'CREATE INDEX `idx_account_invites_account` ON `account_invites` (`account`)',
      'CREATE INDEX `idx_account_invites_email` ON `account_invites` (`email`)',
    ],
  })

  await ctx.updateCollection('videos', {
    fields: [relation('account', 'accounts', { cascadeDelete: true })],
    indexes: [
      'CREATE UNIQUE INDEX `idx_videos_slug` ON `videos` (`slug`)',
      'CREATE INDEX `idx_videos_user_created` ON `videos` (`user`, `created`)',
      'CREATE INDEX `idx_videos_account_created` ON `videos` (`account`, `created`)',
      'CREATE INDEX `idx_videos_status` ON `videos` (`status`)',
    ],
  })

  await ctx.updateCollection('jobs', {
    fields: [relation('account', 'accounts', { cascadeDelete: true })],
    indexes: [
      'CREATE INDEX `idx_jobs_status_run` ON `jobs` (`status`, `run_after`)',
      'CREATE INDEX `idx_jobs_video` ON `jobs` (`video`)',
      'CREATE INDEX `idx_jobs_account` ON `jobs` (`account`)',
    ],
  })

  await ctx.updateCollection('brand_logos', {
    fields: [relation('account', 'accounts', { cascadeDelete: true })],
    indexes: [
      'CREATE UNIQUE INDEX `idx_brand_logos_account_key` ON `brand_logos` (`account`, `key`)',
      'CREATE INDEX `idx_brand_logos_account` ON `brand_logos` (`account`)',
      'CREATE INDEX `idx_brand_logos_user` ON `brand_logos` (`user`)',
    ],
  })

  await ctx.updateCollection('api_keys', {
    fields: [relation('account', 'accounts', { cascadeDelete: true })],
    indexes: [
      'CREATE UNIQUE INDEX `idx_api_keys_hash` ON `api_keys` (`key_hash`)',
      'CREATE INDEX `idx_api_keys_user` ON `api_keys` (`user`)',
      'CREATE INDEX `idx_api_keys_account` ON `api_keys` (`account`)',
    ],
  })

  await ctx.updateCollection('usage_ledger', {
    fields: [relation('account', 'accounts', { cascadeDelete: true })],
    indexes: [
      'CREATE INDEX `idx_ledger_user_created` ON `usage_ledger` (`user`, `created`)',
      'CREATE INDEX `idx_ledger_account_created` ON `usage_ledger` (`account`, `created`)',
    ],
  })

  await backfillAccounts(ctx)
}

async function backfillAccounts(ctx) {
  const client = ctx.client
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const users = await client.get('/api/collections/users/records', {
      page,
      perPage: 100,
    })
    totalPages = users.totalPages || 1
    for (const user of users.items || []) {
      await ensureAccountForUser(client, user)
    }
    page += 1
  }
}

async function ensureAccountForUser(client, user) {
  const existing = await client.get('/api/collections/accounts/records', {
    page: 1,
    perPage: 1,
    filter: `owner = "${user.id}"`,
  })
  let accountId = existing.items?.[0]?.id
  if (!accountId) {
    const name =
      String(user.brand_name || '').trim() ||
      String(user.name || '').trim() ||
      String(user.email || 'Cuenta').split('@')[0] ||
      'Cuenta'
    const created = await client.post('/api/collections/accounts/records', {
      name: name.slice(0, 120),
      owner: user.id,
      quota_override: Number(user.quota_override) || 0,
    })
    accountId = created.id
  }

  const members = await client.get('/api/collections/account_members/records', {
    page: 1,
    perPage: 1,
    filter: `account = "${accountId}" && user = "${user.id}"`,
  })
  if (!members.items?.length) {
    await client.post('/api/collections/account_members/records', {
      account: accountId,
      user: user.id,
      role: 'owner',
      status: 'active',
      label: String(user.name || '').trim().slice(0, 80),
    })
  }

  await tagCollection(client, 'videos', user.id, accountId)
  await tagCollection(client, 'jobs', user.id, accountId)
  await tagCollection(client, 'brand_logos', user.id, accountId)
  await tagCollection(client, 'api_keys', user.id, accountId)
  await tagCollection(client, 'usage_ledger', user.id, accountId)
}

async function tagCollection(client, collection, userId, accountId) {
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const batch = await client.get(`/api/collections/${collection}/records`, {
      page,
      perPage: 100,
      filter: `user = "${userId}" && account = ""`,
    })
    totalPages = batch.totalPages || 1
    for (const row of batch.items || []) {
      await client.patch(`/api/collections/${collection}/records/${row.id}`, {
        account: accountId,
      })
    }
    // Also tag rows where account field is missing/null (PocketBase may omit empty relations)
    if (page === 1) {
      const missing = await client.get(`/api/collections/${collection}/records`, {
        page: 1,
        perPage: 100,
        filter: `user = "${userId}"`,
      })
      for (const row of missing.items || []) {
        if (!row.account) {
          await client.patch(`/api/collections/${collection}/records/${row.id}`, {
            account: accountId,
          })
        }
      }
    }
    page += 1
  }
}

export async function down(ctx) {
  for (const name of ['videos', 'jobs', 'brand_logos', 'api_keys', 'usage_ledger']) {
    await ctx.updateCollection(name, { removeFields: ['account'] })
  }
  await ctx.deleteCollection('account_invites', { ifExists: true })
  await ctx.deleteCollection('account_members', { ifExists: true })
  await ctx.deleteCollection('accounts', { ifExists: true })
}
