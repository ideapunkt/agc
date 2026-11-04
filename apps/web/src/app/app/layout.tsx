import { requireAccount } from '@/server/auth'
import { AppNav, type AppNavItem } from '@/components/AppNav'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { account } = await requireAccount()
  const isOwner = account.role === 'owner' && account.status === 'active'
  const canProduce = account.status === 'active'
  const items: AppNavItem[] = [
    { href: '/app', label: 'Proyectos' },
    ...(canProduce ? [{ href: '/app/nuevo', label: 'Nuevo video', primary: true }] : []),
    ...(canProduce ? [{ href: '/app/marca', label: 'Marca' }] : []),
    ...(isOwner ? [{ href: '/app/equipo', label: 'Equipo' }] : []),
    { href: '/app/looks', label: 'Mis looks' },
    { href: '/app/galeria', label: 'Galería' },
    { href: '/app/conexion', label: 'Conexión' },
  ]
  return (
    <>
      <AppNav items={items} />
      {children}
    </>
  )
}
