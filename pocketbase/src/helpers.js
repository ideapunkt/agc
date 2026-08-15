import { ExpectedError } from './errors.js'

export const DENY_ALL = {
  listRule: null,
  viewRule: null,
  createRule: null,
  updateRule: null,
  deleteRule: null,
}

export function text(name, opts = {}) {
  return {
    name,
    type: 'text',
    required: opts.required ?? false,
    presentable: opts.presentable ?? false,
    min: opts.min ?? 0,
    max: opts.max ?? 0,
    pattern: opts.pattern ?? '',
  }
}

export function number(name, opts = {}) {
  return {
    name,
    type: 'number',
    required: opts.required ?? false,
    min: opts.min ?? null,
    max: opts.max ?? null,
    onlyInt: opts.onlyInt ?? false,
  }
}

export function bool(name, opts = {}) {
  return { name, type: 'bool', required: opts.required ?? false }
}

export function date(name, opts = {}) {
  return { name, type: 'date', required: opts.required ?? false }
}

export function json(name, opts = {}) {
  return { name, type: 'json', required: opts.required ?? false, maxSize: opts.maxSize ?? 2000000 }
}

export function select(name, values, opts = {}) {
  return {
    name,
    type: 'select',
    required: opts.required ?? false,
    maxSelect: opts.maxSelect ?? 1,
    values,
  }
}

export function file(name, opts = {}) {
  return {
    name,
    type: 'file',
    required: opts.required ?? false,
    maxSelect: opts.maxSelect ?? 1,
    maxSize: opts.maxSize ?? 5242880,
    mimeTypes: opts.mimeTypes ?? [],
    thumbs: opts.thumbs ?? [],
    protected: opts.protected ?? true,
  }
}

export function url(name, opts = {}) {
  return { name, type: 'url', required: opts.required ?? false }
}

export function relation(name, collection, opts = {}) {
  return {
    name,
    type: 'relation',
    required: opts.required ?? false,
    __collectionName: collection,
    collectionId: '',
    cascadeDelete: opts.cascadeDelete ?? false,
    minSelect: opts.minSelect ?? 0,
    maxSelect: opts.maxSelect ?? 1,
  }
}

export function createSchemaApi(client) {
  let cache = null

  async function loadCollections(force = false) {
    if (!cache || force) {
      const res = await client.get('/api/collections', { perPage: 200 })
      cache = new Map(res.items.map((c) => [c.name, c]))
    }
    return cache
  }

  async function getCollection(name, { required = true } = {}) {
    let all = await loadCollections()
    if (!all.has(name)) all = await loadCollections(true)
    const found = all.get(name)
    if (!found && required) throw new ExpectedError(`No existe la colección "${name}" en PocketBase.`)
    return found ?? null
  }

  async function collectionId(name) {
    return (await getCollection(name)).id
  }

  async function resolveFields(fields) {
    const out = []
    for (const raw of fields) {
      const f = { ...raw }
      if (f.type === 'relation') {
        const target = f.__collectionName
        delete f.__collectionName
        if (target) f.collectionId = await collectionId(target)
        if (!f.collectionId) {
          throw new ExpectedError(`El campo relación "${f.name}" no tiene colección destino.`)
        }
      }
      out.push(f)
    }
    return out
  }

  async function createCollection(def) {
    const existing = await getCollection(def.name, { required: false })
    if (existing) {
      console.warn(`colección "${def.name}" ya existe; se omite create`)
      return existing
    }
    const fields = await resolveFields(def.fields ?? [])
    const names = new Set(fields.map((f) => f.name))
    if (!names.has('created')) {
      fields.push({ name: 'created', type: 'autodate', onCreate: true, onUpdate: false })
    }
    if (!names.has('updated')) {
      fields.push({ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true })
    }
    const payload = {
      type: 'base',
      ...DENY_ALL,
      ...def,
      fields,
      indexes: def.indexes ?? [],
    }
    delete payload.schema
    const created = await client.post('/api/collections', payload)
    cache?.set(created.name, created)
    return created
  }

  async function updateCollection(name, patch = {}) {
    const current = await getCollection(name)
    const payload = {}

    if (patch.fields || patch.removeFields) {
      const byName = new Map((current.fields ?? []).map((f) => [f.name, f]))
      for (const f of await resolveFields(patch.fields ?? [])) {
        const existing = byName.get(f.name)
        byName.set(f.name, existing ? { ...f, id: existing.id, system: existing.system } : f)
      }
      for (const fieldName of patch.removeFields ?? []) byName.delete(fieldName)
      payload.fields = [...byName.values()]
    }
    if (patch.indexes) payload.indexes = patch.indexes
    Object.assign(payload, patch.rules ?? {})

    const updated = await client.patch(`/api/collections/${current.id}`, payload)
    cache?.set(updated.name, updated)
    return updated
  }

  async function deleteCollection(name, { ifExists = true } = {}) {
    const found = await getCollection(name, { required: !ifExists })
    if (!found) return false
    await client.delete(`/api/collections/${found.id}`)
    cache?.delete(name)
    return true
  }

  return {
    client,
    getCollection,
    collectionId,
    createCollection,
    updateCollection,
    deleteCollection,
    refresh: () => loadCollections(true),
  }
}
