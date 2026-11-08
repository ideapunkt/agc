import { NextResponse } from 'next/server'
import { requireAccount } from '@/server/auth'
import { env } from '@/server/env'

/**
 * Token público de Mapbox para dibujar el mapa del pin en el navegador.
 * Solo se entrega a cuentas con sesión; debe ser un token público (pk.…), nunca uno secreto.
 */
export async function GET() {
  await requireAccount()
  const token = env('MAPBOX_API_KEY')
  return NextResponse.json({ token: token.startsWith('pk.') ? token : '' })
}
