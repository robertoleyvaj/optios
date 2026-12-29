/**
 * session.ts — Fuente de verdad única para datos del usuario en sesión
 *
 * REGLA: la sucursal de trabajo es SIEMPRE la del check-in del día
 * (localStorage.optios_demo_user.sucursal), nunca el valor de Supabase Auth
 * que puede ser 'Todas' para admin/gerente.
 */

const STORAGE_KEY = 'optios_demo_user'

type DemoUser = {
  nombre?: string
  apodo?: string
  iniciales?: string
  rol?: string
  sucursal?: string
  id?: string
  checkInDate?: string
}

function leerStorage(): DemoUser {
  if (typeof window === 'undefined') return {}  // SSR guard
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

// Corrige variantes mal escritas de sucursal (ej. sesiones viejas con 'Bajavision')
// para que siempre coincida con el nombre canónico que usa el resto del sistema.
const SUCURSAL_CANONICA: Record<string, string> = {
  'bajavision': 'Baja Visión',
  'baja vision': 'Baja Visión',
  'baja visión': 'Baja Visión',
  'rosarito': 'Baja Visión',
  'óptica rosarito': 'Baja Visión',
  'optica rosarito': 'Baja Visión',
  'optilux': 'Baja Visión',
  '5demayo': '5 de Mayo',
  '5 de mayo': '5 de Mayo',
  'laureles': 'Plaza Laureles',
  'plaza laureles': 'Plaza Laureles',
}
export function normalizarSucursal(s: string | undefined): string | undefined {
  if (!s) return s
  const key = s.trim().toLowerCase()
  return SUCURSAL_CANONICA[key] ?? s
}

/**
 * Devuelve la sucursal real donde está trabajando el usuario hoy.
 * Prioridad: localStorage (check-in) → fallback 'Baja Visión'
 * NUNCA devuelve 'Todas'.
 */
export function getSucursalActual(): string {
  const u = leerStorage()
  // Vendedoras y gerente: manda la sucursal de ESTE equipo (no viaja con la cuenta a otros equipos)
  if (u.rol !== 'administrador') {
    const eq = getSucursalEquipo()
    if (eq) return eq
  }
  if (u.sucursal && u.sucursal !== 'Todas') return normalizarSucursal(u.sucursal) as string
  return 'Baja Visión'
}

// ── Sucursal del equipo ──────────────────────────────────────────────
// Cada computadora / teléfono recuerda en su navegador en qué sucursal trabaja. No depende de la
// cuenta: si la misma persona abre OptiOS en otro equipo, cada uno conserva la suya.
const EQUIPO_KEY = 'optios_equipo_sucursal'
const SUCS_VALIDAS = ['Baja Visión', '5 de Mayo', 'Plaza Laureles']
const hoyTJ = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })

export function getSucursalEquipo(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const s = normalizarSucursal(localStorage.getItem(EQUIPO_KEY) ?? undefined)
    return s && SUCS_VALIDAS.includes(s) ? s : null
  } catch { return null }
}
export function setSucursalEquipo(s: string) {
  try { localStorage.setItem(EQUIPO_KEY, s) } catch { /* noop */ }
}

/** Escribe la sucursal en la sesión local (la que se ve y filtra). Para el admin dura solo el día. */
export function setSucursalSesion(s: string) {
  try {
    const u = leerStorage()
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...u, sucursal: s, checkInDate: hoyTJ() }))
  } catch { /* noop */ }
}

/** Admin: la sucursal que eligió HOY para vender (null si no ha elegido o es de otro día). */
export function sucursalElegidaHoy(): string | null {
  const u = leerStorage()
  if (u.sucursal && u.sucursal !== 'Todas' && u.checkInDate === hoyTJ()) return normalizarSucursal(u.sucursal) ?? null
  return null
}

/** Al abrir el sistema: el admin regresa a "Todas" si lo que eligió fue otro día. */
export function reiniciarSucursalAdmin(): boolean {
  const u = leerStorage()
  if (u.rol === 'administrador' && u.sucursal && u.sucursal !== 'Todas' && u.checkInDate !== hoyTJ()) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...u, sucursal: 'Todas' })) } catch { /* noop */ }
    return true
  }
  return false
}

/**
 * ¿Dónde se registra un cobro o una venta?
 *  · Vendedora (o gerente en un equipo de sucursal): la del equipo, sin preguntar.
 *  · Admin, o gerente en su propio teléfono: se pregunta; si ya eligió hoy, se propone esa.
 */
export function sucursalParaCobrar(): { sucursal: string | null; preguntar: boolean } {
  const u = leerStorage()
  if (u.rol === 'administrador') return { sucursal: sucursalElegidaHoy(), preguntar: true }
  const eq = getSucursalEquipo()
  if (eq) return { sucursal: eq, preguntar: false }
  if (u.rol === 'gerente') return { sucursal: sucursalElegidaHoy(), preguntar: true }
  return { sucursal: getSucursalActual(), preguntar: false }
}

/**
 * Devuelve la sucursal para filtros de vista (puede ser 'Todas' para admin/gerente).
 * Usar solo en listados donde mostrar todas las sucursales tiene sentido.
 */
export function getSucursalFiltro(): string {
  const u = leerStorage()
  return normalizarSucursal(u.sucursal) || 'Todas'
}

/**
 * Datos básicos del usuario en sesión desde localStorage.
 */
export function getUsuarioLocal(): DemoUser {
  return leerStorage()
}
