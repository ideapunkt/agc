import { NextResponse } from 'next/server'
import { authService } from '@/server/pb'

export async function GET() {
  return NextResponse.json({ ok: true, service: 'web' })
}

export async function HEAD() {
  await authService().catch(() => undefined)
  return new NextResponse(null, { status: 200 })
}
