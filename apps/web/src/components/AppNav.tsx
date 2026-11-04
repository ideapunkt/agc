'use client'

import { usePathname } from 'next/navigation'

export type AppNavItem = { href: string; label: string; primary?: boolean }

/** Subnavegación del área de cuenta: marca en qué sección estás. */
export function AppNav({ items }: { items: AppNavItem[] }) {
  const pathname = usePathname() || ''
  return (
    <div className="border-b border-line">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 font-mono text-sm">
        {items.map((item) => {
          const active =
            item.href === '/app'
              ? pathname === '/app' || pathname.startsWith('/app/videos')
              : pathname === item.href || pathname.startsWith(`${item.href}/`)
          if (item.primary) {
            return (
              <a
                key={item.href}
                href={item.href}
                className="bg-primary px-3 py-1.5 font-sans text-sm font-semibold text-white hover:brightness-110"
              >
                {item.label}
              </a>
            )
          }
          return (
            <a
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={active ? 'text-ink underline decoration-primary decoration-2 underline-offset-8' : 'text-muted hover:text-ink'}
            >
              {item.label}
            </a>
          )
        })}
      </nav>
    </div>
  )
}
