import type { Metadata } from 'next'
import { Schibsted_Grotesk, Martian_Mono } from 'next/font/google'
import { getSessionUser } from '@/server/pb'
import './globals.css'

const grotesk = Schibsted_Grotesk({
  subsets: ['latin'],
  variable: '--font-grotesk',
  display: 'swap',
})

const mono = Martian_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'agc',
  description: 'Una URL de noticia se convierte en un video de 40–50 segundos, vía MCP.',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  return (
    <html lang="es" className={`${grotesk.variable} ${mono.variable}`}>
      <body className="min-h-dvh font-sans antialiased">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
            <a href="/" className="flex items-baseline gap-3 no-underline">
              <span className="bg-primary px-2 py-0.5 font-mono text-[11px] font-bold tracking-[0.18em] text-white uppercase">
                ON AIR
              </span>
              <span className="text-lg font-semibold tracking-tight">agc</span>
            </a>
            <nav className="flex items-center gap-5 font-mono text-sm text-muted">
              {user ? (
                <>
                  <a href="/app" className="hover:text-ink">
                    Panel
                  </a>
                  {user.is_admin ? (
                    <a href="/admin" className="hover:text-ink">
                      Admin
                    </a>
                  ) : null}
                  <form action="/api/auth/logout" method="post">
                    <button type="submit" className="hover:text-ink">
                      Salir
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <a href="/login" className="hover:text-ink">
                    Entrar
                  </a>
                  <a
                    href="/register"
                    className="bg-primary px-3 py-1.5 font-sans text-sm font-semibold text-white hover:brightness-110"
                  >
                    Crear cuenta
                  </a>
                </>
              )}
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  )
}
