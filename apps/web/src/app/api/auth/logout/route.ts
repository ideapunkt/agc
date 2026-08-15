import { NextRequest } from 'next/server'
import { COOKIE_NAME } from '@agc/shared'
import { redirect303 } from '@/server/http'

export async function POST(req: NextRequest) {
  const res = redirect303(req, '/')
  res.cookies.set(COOKIE_NAME, '', { httpOnly: true, path: '/', maxAge: 0 })
  return res
}
