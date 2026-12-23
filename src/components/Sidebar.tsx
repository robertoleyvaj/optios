'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useTareasSeparar } from '@/hooks/useTareasSeparar'
import { APP_VERSION_FULL, APP_BUILD_TITLE } from '@/lib/version'
import { createClient } from '@/lib/supabase/client'
import { PhoneCall, CalendarClock,
  LayoutDashboard, ShoppingCart, Users, Package, FlaskConical,
  CalendarDays, FolderOpen, Settings,
  LogOut, Glasses, ChevronDown, Plus, Clock, Wallet, TrendingUp, Star, X, BarChart3, DollarSign, Briefcase, Palmtree, Store, Ticket, Globe, CalendarCheck,
} from 'lucide-react'

// ─────────────────────────────────────────
// Roles y permisos
// ─────────────────────────────────────────
type Rol = 'administrador' | 'gerente' | 'vendedor' | 'repartidor' | 'web'

const ROL_LABEL: Record<Rol, string> = {
  administrador: 'Administrador',
  gerente:       'Gerente',
  vendedor:      'Vendedor',
  repartidor:    'Repartidor',
  web:           'Web',
}

// Módulos core: todos los roles de tienda los ven
const CORE = ['dashboard','ventas','pedidos-linea','agenda','expedientes','laboratorio','caja','inbox','mi-desempeno','checador','vacaciones']

// Módulos de gestión: solo gerente y admin
const GESTION_GERENTE = ['inventario','reportes']
const GESTION_ADMIN   = [...GESTION_GERENTE, 'analitica','finanzas','calendario','tienda','empleados','usuarios','ajustes','horarios','asistencia','nomina']

// El admin (dueño) no checa asistencia ni pide vacaciones: no es empleado operativo.
const CORE_ADMIN = CORE.filter(k => !['mi-desempeno', 'checador', 'vacaciones'].includes(k))

const PERMISOS: Record<Rol, string[]> = {
  administrador: [...CORE_ADMIN, ...GESTION_ADMIN],
  gerente:       [...CORE, ...GESTION_GERENTE],
  vendedor:      [...CORE],
  repartidor:    ['laboratorio', 'ruta'],
  web:           ['inventario'],
}

// ─────────────────────────────────────────
// Definición del menú completo
// ─────────────────────────────────────────
type SubItem = { href: string; label: string; icon: React.ElementType; key?: string }
type MenuItem =
  | { type?: 'item'; href: string; label: string; icon: React.ElementType; key: string; pronto?: boolean; subItems?: SubItem[] }
  | { type: 'sep'; label: string; key: string }

// Módulos core — todos los roles de tienda
const MENU_CORE: MenuItem[] = [
  { href: '/dashboard',             label: 'Inicio',      icon: LayoutDashboard, key: 'dashboard' },
  {
    href: '/dashboard/ventas',      label: 'Ventas',      icon: ShoppingCart,    key: 'ventas',
    subItems: [
      { href: '/dashboard/ventas/nueva', label: 'Nueva venta', icon: Plus },
      { href: '/dashboard/ventas',       label: 'Historial',   icon: Clock },
    ],
  },
  { href: '/dashboard/agenda',      label: 'Agenda',      icon: CalendarDays,    key: 'agenda' },
  {
    href: '/dashboard/expedientes', label: 'Expedientes', icon: FolderOpen,      key: 'expedientes',
    subItems: [
      { href: '/dashboard/expedientes', label: 'Pacientes',           icon: FolderOpen },
      { href: '/dashboard/consulta',    label: 'Consultas en curso',  icon: Clock },
      { href: '/dashboard/seguimiento', label: 'Seguimiento',         icon: PhoneCall },
    ],
  },
  { href: '/dashboard/laboratorio', label: 'Laboratorio', icon: FlaskConical,    key: 'laboratorio' },
  { href: '/dashboard/caja',          label: 'Caja',          icon: Wallet,          key: 'caja' },
  { href: '/dashboard/pedidos-linea', label: 'Pedidos en línea', icon: Globe,      key: 'pedidos-linea' },
  // Inbox oculto (no se usaba); la página sigue existiendo en /dashboard/inbox
  { type: 'sep', label: 'Mi espacio', key: '_sep_mi' },
  { href: '/dashboard/mi-desempeno',  label: 'Mi desempeño',  icon: Star,            key: 'mi-desempeno' },
  { href: '/dashboard/checador',      label: 'Checador',      icon: Clock,           key: 'checador' },
  { href: '/dashboard/vacaciones',    label: 'Vacaciones',    icon: Palmtree,        key: 'vacaciones' },
]

// Módulos de gestión — gerente y admin
const MENU_GESTION: MenuItem[] = [
  { type: 'sep', label: 'Gestión', key: '_sep_gestion' },
  {
    href: '/dashboard/reportes', label: 'Finanzas y reportes', icon: BarChart3, key: 'finrep',
    subItems: [
      { href: '/dashboard/reportes', label: 'Reportes', icon: BarChart3,  key: 'reportes' },
      { href: '/dashboard/finanzas', label: 'Finanzas', icon: DollarSign, key: 'finanzas' },
      { href: '/dashboard/pagos', label: 'Pagos', icon: CalendarCheck, key: 'calendario' },
    ],
  },
  { href: '/dashboard/inventario-nuevo',  label: 'Inventario',       icon: Package,    key: 'inventario' },
  {
    href: '/dashboard/tienda',      label: 'Tienda en línea',  icon: Store,      key: 'tienda',
    subItems: [
      { href: '/dashboard/tienda',          label: 'Resumen',  icon: Store },
      { href: '/dashboard/tienda/cupones',  label: 'Cupones',  icon: Ticket },
    ],
  },
  {
    href: '/dashboard/empleados', label: 'Equipo', icon: Users, key: 'equipo',
    subItems: [
      { href: '/dashboard/empleados', label: 'Empleados', icon: Briefcase, key: 'empleados' },
      { href: '/dashboard/usuarios',  label: 'Usuarios',  icon: Users,     key: 'usuarios' },
      { href: '/dashboard/horarios',  label: 'Horarios',  icon: CalendarClock, key: 'horarios' },
      { href: '/dashboard/asistencia', label: 'Asistencia', icon: Clock, key: 'asistencia' },
      { href: '/dashboard/nomina',     label: 'Nómina',     icon: DollarSign, key: 'nomina' },
    ],
  },
  { href: '/dashboard/ajustes',     label: 'Ajustes',          icon: Settings,   key: 'ajustes' },
]

const MENU_REPARTIDOR: MenuItem[] = [
  { href: '/dashboard/ruta',             label: 'Inicio',          icon: LayoutDashboard, key: 'ruta' },
  { href: '/dashboard/laboratorio',      label: 'Trabajos',        icon: FlaskConical,    key: 'laboratorio' },
  { href: '/dashboard/ruta/encargos',    label: 'Encargos',        icon: Ticket,          key: 'ruta' },
  { href: '/dashboard/ruta/registrar',   label: 'Registrar gasto', icon: Plus,            key: 'ruta' },
  { href: '/dashboard/checador',    label: 'Checador',    icon: Clock,        key: 'checador' },
  { href: '/dashboard/vacaciones',  label: 'Vacaciones',  icon: Palmtree,     key: 'vacaciones' },
]

// Encargado de mercancía y páginas: solo inventario
const MENU_WEB: MenuItem[] = [
  { href: '/dashboard/inventario-nuevo', label: 'Inventario', icon: Package, key: 'inventario' },
]

const USUARIO_DEFAULT = { nombre: 'Usuario', apodo: 'Usuario', iniciales: 'U', rol: 'vendedor' as Rol, sucursal: '' }

export default function Sidebar({
  isOpen = false,
  onClose,
}: {
  isOpen?: boolean
  onClose?: () => void
}) {
  const pathname = usePathname()
  const router   = useRouter()
  const [usuario, setUsuario] = useState(USUARIO_DEFAULT)

  useEffect(() => {
    try {
      const raw = localStorage.getItem('optios_demo_user')
      if (raw) {
        const u = JSON.parse(raw)
        setUsuario({
          nombre:    u.nombre    ?? 'Usuario',
          apodo:     u.apodo     ?? u.nombre?.split(' ')[0] ?? 'Usuario',
          iniciales: u.iniciales ?? (u.nombre ? u.nombre.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() : 'U'),
          rol:       (u.rol ?? 'vendedor') as Rol,
          sucursal:  u.sucursal  ?? '',
        })
      }
    } catch { /* noop */ }
  }, [])

  // Mensajes no leídos → badge rojo en Inbox
  const [noLeidos, setNoLeidos] = useState(0)
  const { tareas: tareasSeparar } = useTareasSeparar()
  useEffect(() => {
    if (!usuario.nombre) return
    const load = async () => {
      try {
        const sb = createClient()
        const { count } = await sb.from('mensajes')
          .select('id', { count: 'exact', head: true })
          .or(`para_valor.eq.${usuario.nombre},para_valor.eq.${usuario.sucursal}`)
          .eq('leido', false)
          .neq('de', usuario.nombre)
        setNoLeidos(count ?? 0)
      } catch { /* noop */ }
    }
    load()
    const t = setInterval(load, 60_000)  // refresca cada minuto
    const onUpdate = () => load()        // refresco inmediato al leer/enviar
    window.addEventListener('inbox-updated', onUpdate)
    return () => { clearInterval(t); window.removeEventListener('inbox-updated', onUpdate) }
  }, [usuario.nombre, usuario.sucursal])

  const puedeVer = (key: string) => PERMISOS[usuario.rol]?.includes(key) ?? false

  const handleLogout = () => {
    localStorage.removeItem('optios_demo_user')
    router.push('/login')
  }

  // Subitems visibles según permiso (los sin key se muestran siempre)
  const subsVisibles = (item: MenuItem): SubItem[] =>
    item.type !== 'sep' && item.subItems ? item.subItems.filter(s => !s.key || puedeVer(s.key)) : []

  // Construir menú según rol
  const menuBase = usuario.rol === 'repartidor' ? MENU_REPARTIDOR : usuario.rol === 'web' ? MENU_WEB : MENU_CORE
  const menuExtra = usuario.rol === 'administrador' || usuario.rol === 'gerente' ? MENU_GESTION : []
  const itemsBase = [...menuBase, ...menuExtra].filter(item => {
    if (item.type === 'sep') return true
    if (item.subItems && item.subItems.length) return subsVisibles(item).length > 0
    return puedeVer(item.key)
  })
  // Quitar separadores que quedaron sin ningún item debajo
  const itemsVisibles = itemsBase.filter((item, i) => {
    if (item.type !== 'sep') return true
    const sig = itemsBase[i + 1]
    return !!sig && sig.type !== 'sep'
  })

  return (
    <aside className={`
      w-72 lg:w-64 bg-[#fafaf9] border-r border-zinc-200 flex flex-col h-[100dvh]
      fixed inset-y-0 left-0 z-50 transition-transform duration-300 ease-in-out
      lg:relative lg:flex-shrink-0 lg:translate-x-0
      ${isOpen ? 'translate-x-0' : '-translate-x-full'}
    `}>

      {/* Logo — wordmark split */}
      <div className="px-5 py-5 flex items-center justify-between">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/optios-logo.png" alt="OptiOS" className="h-6 w-auto" />
          <p className="text-[9px] font-light tracking-[0.08em] text-[#b0b0ad] mt-1.5 uppercase" title={APP_BUILD_TITLE}>Sistema de Gestión · {APP_VERSION_FULL}</p>
        </div>
        {/* Close button — mobile only */}
        <button
          onClick={onClose}
          className="lg:hidden w-7 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto">
        {itemsVisibles.map((item) => {
          // Separador de sección
          if (item.type === 'sep') {
            return (
              <div key={item.key} className="pt-4 pb-1 px-3">
                <p className="text-[9px] font-semibold text-zinc-400 uppercase tracking-[0.12em]">{item.label}</p>
              </div>
            )
          }

          const Icon = item.icon
          const subs = subsVisibles(item)
          const isParentActive =
            pathname === item.href ||
            pathname.startsWith(item.href + '/') ||
            subs.some(s => pathname === s.href || pathname.startsWith(s.href + '/'))
          const hasSubItems = subs.length > 0
          const showSub = hasSubItems && isParentActive
          const pronto = item.pronto

          return (
            <div key={item.href}>
              <Link
                href={pronto ? '#' : item.href}
                onClick={pronto ? (e) => e.preventDefault() : onClose}
                className={`flex items-center gap-2.5 px-3 py-3 lg:py-[7px] rounded-lg text-[15px] lg:text-[14px] tracking-[-0.01em] transition-colors duration-100 ${
                  pronto
                    ? 'text-zinc-300 cursor-default'
                    : isParentActive
                    ? 'text-[#111] font-semibold'
                    : 'text-zinc-500 font-light hover:text-zinc-800 hover:bg-zinc-100 transition-colors'
                }`}
              >
                <Icon className={`w-[16px] h-[16px] flex-shrink-0 ${isParentActive && !pronto ? 'text-[#0D9488]' : 'text-zinc-400'}`} />
                <span className="flex-1">{item.label}</span>
                {item.key === 'dashboard' && tareasSeparar.length > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10.5px] font-bold flex items-center justify-center">
                    {tareasSeparar.length}
                  </span>
                )}
                {item.key === 'inbox' && noLeidos > 0 && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {noLeidos}
                  </span>
                )}
                {pronto && (
                  <span className="text-[9px] font-medium text-zinc-400 uppercase tracking-wide">Pronto</span>
                )}
                {hasSubItems && !pronto && (
                  <ChevronDown className={`w-3 h-3 transition-transform text-zinc-400 ${showSub ? 'rotate-180' : ''}`} />
                )}
              </Link>

              {showSub && (
                <div className="ml-[18px] mt-0.5 pl-3.5 border-l border-zinc-200 space-y-0.5">
                  {subs.map((sub) => {
                    const SubIcon = sub.icon
                    const isSubActive = pathname === sub.href
                    return (
                      <Link key={sub.href} href={sub.href}
                        onClick={onClose}
                        className={`flex items-center gap-2 px-2.5 py-2.5 lg:py-1.5 rounded-md text-[14px] lg:text-[13px] tracking-[-0.01em] transition-colors ${
                          isSubActive ? 'text-[#0D9488] font-medium' : 'text-zinc-500 font-light hover:text-zinc-800 hover:bg-zinc-100'
                        }`}>
                        <SubIcon className={`w-3.5 h-3.5 flex-shrink-0 ${isSubActive ? 'text-[#0D9488]' : 'text-zinc-400'}`} />
                        {sub.label}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* Usuario activo */}
      <div className="px-3 py-3 border-t border-zinc-200" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg mb-0.5">
          <div className="w-7 h-7 rounded-full bg-[#e8f5f0] flex items-center justify-center flex-shrink-0">
            <span className="text-[#0D9488] text-[10px] font-semibold">{usuario.iniciales}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[#111] text-[12px] font-medium truncate leading-tight tracking-[-0.01em]">{usuario.nombre}</p>
            <p className="text-zinc-400 text-[10px] leading-tight mt-0.5">
              {ROL_LABEL[usuario.rol]}{usuario.sucursal && usuario.sucursal !== 'Todas' ? ` · ${usuario.sucursal}` : ''}
            </p>
          </div>
        </div>
        <button onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-[13px] font-light text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 transition-colors">
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  )
}
