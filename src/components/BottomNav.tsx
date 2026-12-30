'use client'
// Barra inferior tipo app (solo pantallas chicas, < lg).
// "Más" abre el menú lateral completo. Respeta los permisos del rol igual que el Sidebar.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTareasSeparar } from '@/hooks/useTareasSeparar'
import { useEscribiendo } from '@/hooks/useEscribiendo'
import { LayoutDashboard, FolderOpen, Plus, FlaskConical, Menu, Package, Home, ClipboardList, ListChecks, Wallet, CalendarDays, PieChart, MoreHorizontal, List } from 'lucide-react'

type Rol = 'administrador' | 'gerente' | 'vendedor' | 'repartidor' | 'web'
type Item = { href: string; label: string; icon: React.ElementType; principal?: boolean; exacto?: boolean; match?: string }

const ITEMS: Record<Rol, Item[]> = {
  administrador: [
    { href: '/dashboard',             label: 'Inicio',      icon: LayoutDashboard, exacto: true },
    { href: '/dashboard/expedientes', label: 'Expedientes', icon: FolderOpen },
    { href: '/dashboard/ventas/nueva', label: 'Venta',      icon: Plus, principal: true },
    { href: '/dashboard/laboratorio', label: 'Laboratorio', icon: FlaskConical },
  ],
  gerente: [],
  vendedor: [],
  // Sergio: Inicio es el botón principal (centro); Registrar casi no se usa
  repartidor: [
    { href: '/dashboard/ruta/registrar', label: 'Registrar', icon: Plus },
    { href: '/dashboard/laboratorio',    label: 'Trabajos',  icon: ListChecks },
    { href: '/dashboard/ruta',           label: 'Inicio',    icon: Home, principal: true, exacto: true },
    { href: '/dashboard/ruta/encargos',  label: 'Encargos',  icon: ClipboardList },
  ],
  web: [
    { href: '/dashboard/inventario-nuevo', label: 'Inventario', icon: Package },
  ],
}
ITEMS.gerente = ITEMS.administrador
ITEMS.vendedor = ITEMS.administrador
// Rob (administrador) casi no vende desde el celular: el botón del centro es "Gasto"
// (registro rápido de gasto personal en el Calendario de pagos). Venta sigue en el menú.
ITEMS.administrador = ITEMS.administrador.map(it => it.principal
  ? { href: '/dashboard/pagos/registrar', label: 'Gasto', icon: Wallet, principal: true, match: '/dashboard/pagos/registrar' }
  : it)

// Dentro de la sección Pagos (solo admin) la barra es de la sección
const PAGOS: Item[] = [
  { href: '/dashboard/pagos',            label: 'Inicio',        icon: Home, exacto: true },
  { href: '/dashboard/pagos/calendario', label: 'Calendario', icon: CalendarDays },
  { href: '/dashboard/pagos/registrar',  label: 'Registrar',  icon: Plus, principal: true },
  { href: '/dashboard/pagos/movimientos', label: 'Movimientos', icon: List },
  { href: '/dashboard/pagos/resumen',    label: 'Resumen',    icon: PieChart },
]

export default function BottomNav({ onMas, menuAbierto }: { onMas: () => void; menuAbierto: boolean }) {
  const pathname = usePathname()
  const escribiendo = useEscribiendo()   // con el teclado abierto la barra se esconde para no tapar el campo
  const [rol, setRol] = useState<Rol>('vendedor')
  const { tareas: tareasSeparar } = useTareasSeparar()
  useEffect(() => {
    try { const u = JSON.parse(localStorage.getItem('optios_demo_user') || '{}'); if (u.rol) setRol(u.rol) } catch { /* noop */ }
  }, [])

  const enPagos = rol === 'administrador' && pathname.startsWith('/dashboard/pagos')
  const items = enPagos ? PAGOS : (ITEMS[rol] ?? ITEMS.vendedor)
  const activo = (it: Item) => { const h = it.match ?? it.href; return it.exacto ? pathname === h : (pathname === h || pathname.startsWith(h + '/')) }

  return (
    <nav
      className={`lg:hidden print:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200 transition-transform duration-200 ${escribiendo ? 'translate-y-full' : ''}`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Navegación principal"
    >
      <div className="flex items-stretch justify-around h-16 max-w-xl mx-auto">
        {items.map(it => {
          const Icon = it.icon
          const on = activo(it)
          if (it.principal) return (
            <Link key={it.href} href={it.href} className="flex-1 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform">
              <span className={`w-11 h-11 -mt-1 rounded-2xl flex items-center justify-center shadow-md ${on ? 'bg-[#0D9488]' : 'bg-[#0B0E14]'}`}>
                <Icon className="w-5 h-5 text-white" strokeWidth={2.4} />
              </span>
              <span className={`text-[10px] font-medium ${on ? 'text-[#0D9488]' : 'text-zinc-500'}`}>{it.label}</span>
            </Link>
          )
          return (
            <Link key={it.href} href={it.href} className="relative flex-1 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform">
              <Icon className={`w-[22px] h-[22px] ${on ? 'text-[#0D9488]' : 'text-zinc-400'}`} strokeWidth={on ? 2.2 : 1.8} />
              {it.href === '/dashboard' && tareasSeparar.length > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{tareasSeparar.length}</span>
              )}
              <span className={`text-[10px] ${on ? 'text-[#0D9488] font-semibold' : 'text-zinc-500 font-medium'}`}>{it.label}</span>
            </Link>
          )
        })}
        {enPagos ? (
          <Link href="/dashboard/pagos/mas" className="flex-1 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform">
            <MoreHorizontal className={`w-[22px] h-[22px] ${pathname === '/dashboard/pagos/mas' ? 'text-[#0D9488]' : 'text-zinc-400'}`} strokeWidth={1.8} />
            <span className={`text-[10px] font-medium ${pathname === '/dashboard/pagos/mas' ? 'text-[#0D9488]' : 'text-zinc-500'}`}>Más</span>
          </Link>
        ) : (
        <button onClick={onMas} className="flex-1 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform" aria-label="Más opciones">
          <Menu className={`w-[22px] h-[22px] ${menuAbierto ? 'text-[#0D9488]' : 'text-zinc-400'}`} strokeWidth={1.8} />
          <span className={`text-[10px] font-medium ${menuAbierto ? 'text-[#0D9488]' : 'text-zinc-500'}`}>Más</span>
        </button>
        )}
      </div>
    </nav>
  )
}
