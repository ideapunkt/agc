import { NextResponse } from 'next/server'
import type PocketBase from 'pocketbase'
import {
  AccountError,
  QuotaError,
  assertAccountCanProduce,
  bumperLookFromFields,
  captionLookFromFields,
  createUpload,
  parseBumperLook,
  parseCaptionLook,
  parseVideoLookKey,
  parseVisualMode,
  type AccountContext,
  type BumperLook,
  type CaptionLook,
  type VideoLookKey,
  type VisualMode,
} from '@agc/shared'
import { redirect303 } from './http'

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

export type CreateBody = {
  isJson: boolean
  body: Record<string, unknown>
  /** Fotos que llegaron en el mismo multipart del formulario. */
  files: File[]
  /** Los mismos archivos agrupados por el nombre de su campo. */
  fileFields: Record<string, File[]>
}

/** El panel postea multipart (con archivos); MCP y fetch postean JSON. */
export async function readCreateBody(req: Request): Promise<CreateBody> {
  const contentType = req.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    const body = (await req.json()) as Record<string, unknown>
    return { isJson: true, body, files: [], fileFields: {} }
  }
  const form = await req.formData()
  const body: Record<string, unknown> = {}
  const files: File[] = []
  const fileFields: Record<string, File[]> = {}
  for (const [key, value] of form.entries()) {
    if (value instanceof File) {
      if (value.size > 0) {
        files.push(value)
        ;(fileFields[key] ||= []).push(value)
      }
      continue
    }
    if (key.endsWith('[]')) {
      const name = key.slice(0, -2)
      const list = (body[name] as string[]) || []
      list.push(value)
      body[name] = list
    } else if (Object.prototype.hasOwnProperty.call(body, key)) {
      const previous = body[key]
      body[key] = Array.isArray(previous) ? [...previous, value] : [previous, value]
    } else {
      body[key] = value
    }
  }
  return { isJson: false, body, files, fileFields }
}

export function str(body: Record<string, unknown>, key: string, fallback = '') {
  const value = body[key]
  if (Array.isArray(value)) return String(value[0] ?? fallback).trim()
  if (value === undefined || value === null) return fallback
  return String(value).trim()
}

export function list(body: Record<string, unknown>, key: string): string[] {
  const value = body[key]
  if (Array.isArray(value)) return value.map((row) => String(row)).filter(Boolean)
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((row) => row.trim())
      .filter(Boolean)
  }
  return []
}

export function captionLookFromBody(body: Record<string, unknown>): CaptionLook {
  if (body.captionLook && typeof body.captionLook === 'object') {
    return parseCaptionLook(body.captionLook)
  }
  return captionLookFromFields({
    font: str(body, 'caption_font'),
    sizePct: str(body, 'caption_size_pct'),
    placement: str(body, 'caption_placement'),
  })
}

export function bumperLookFromBody(body: Record<string, unknown>): BumperLook | undefined {
  if (body.bumperLook && typeof body.bumperLook === 'object') {
    return parseBumperLook(body.bumperLook)
  }
  const bgColor = str(body, 'bumper_bg')
  const logoSizePct = str(body, 'bumper_logo_pct')
  const contactSizePct = str(body, 'bumper_contact_pct')
  if (!bgColor && !logoSizePct && !contactSizePct) return undefined
  return bumperLookFromFields({ bgColor, logoSizePct, contactSizePct })
}

export function visualModeFromBody(body: Record<string, unknown>): VisualMode | undefined {
  return parseVisualMode(typeof body.visualMode === 'string' ? body.visualMode : str(body, 'visual_mode'))
}

export function videoLookFromBody(body: Record<string, unknown>): VideoLookKey {
  if (typeof body.videoLook === 'string') return parseVideoLookKey(body.videoLook)
  return parseVideoLookKey(str(body, 'video_look'))
}

/** Crea uploads a partir de los archivos del formulario y devuelve sus ids. */
export async function uploadsFromFiles(
  pb: PocketBase,
  opts: { userId: string; accountId: string },
  files: File[],
) {
  const ids: string[] = []
  for (let i = 0; i < files.length; i++) {
    const file = files[i]!
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error(`"${file.name}" pesa más de 20 MB.`)
    }
    const upload = await createUpload(pb, {
      userId: opts.userId,
      accountId: opts.accountId,
      file,
      sortOrder: i,
    })
    ids.push(upload.id)
  }
  return ids
}

export function guardAccount(req: Request, account: AccountContext) {
  try {
    assertAccountCanProduce(account)
    return null
  } catch (err) {
    const message = err instanceof AccountError ? err.message : 'Sin acceso'
    return redirect303(req, `/app/nuevo?error=${encodeURIComponent(message)}`)
  }
}

export function createdResponse(
  req: Request,
  isJson: boolean,
  created: { video_id: string; job_id: string; slug: string; mode: string },
) {
  if (isJson) {
    return NextResponse.json({
      ...created,
      review_url: `/app/videos/${created.video_id}`,
    })
  }
  if (created.mode === 'guided') return redirect303(req, `/app/videos/${created.video_id}`)
  return redirect303(req, '/app?created=1')
}

export function createErrorResponse(req: Request, isJson: boolean, err: unknown) {
  const message =
    err instanceof QuotaError || err instanceof AccountError
      ? err.message
      : err instanceof Error
        ? err.message
        : 'No se pudo crear el proyecto'
  if (isJson) return NextResponse.json({ error: message }, { status: 400 })
  return redirect303(req, `/app/nuevo?error=${encodeURIComponent(message)}`)
}
