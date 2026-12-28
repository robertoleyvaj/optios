'use client'
// Sección Pagos (solo administrador). En celular la navegación es la barra de abajo de la sección;
// en computadora, estas pestañas.
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS: [string, string][] = [
  ['/dashboard/pagos', 'Inicio'], ['/dashboard/pagos/calendario', 'Calendario'], ['/dashboard/pagos/registrar', 'Registrar'],
  ['/dashboard/pagos/movimientos', 'Movimientos'], ['/dashboard/pagos/resumen', 'Resumen'], ['/dashboard/pagos/mas', 'Más'],
]

export default function PagosLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <div className="max-w-6xl mx-auto">
      <nav className="hidden lg:flex gap-1 mb-5 bg-zinc-100 rounded-xl p-1 w-fit text-[13px]">
        {TABS.map(([href, t]) => (
          <Link key={href} href={href} className={`px-4 py-1.5 rounded-lg transition ${pathname === href ? 'bg-white shadow-sm font-semibold text-zinc-900' : 'text-zinc-500 hover:text-zinc-800'}`}>{t}</Link>
        ))}
      </nav>
      {children}
    </div>
  )
}
