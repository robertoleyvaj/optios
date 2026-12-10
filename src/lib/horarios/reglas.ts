// Horarios — reglas compartidas (pantalla y servidor). Todo en minutos desde medianoche.
// Una catorcena empieza en lunes; la semana 1 son sus primeros 7 días y la semana 2 los otros 7.

export type Tipo = 'turno' | 'comida' | 'descanso' | 'ausencia'
export type Bloque = {
  id: string; personal_id: string; fecha: string; tipo: Tipo; sucursal: string | null
  inicio: number; fin: number; motivo?: string | null
  extra?: boolean; extra_estado?: 'pendiente' | 'autorizada' | 'rechazada' | null
}
export type Personal = { id: string; usuario_id: string | null; nombre: string; iniciales: string; puesto: 'vendedora' | 'gerente' | 'apoyo'; cuenta_jornada: boolean; orden: number }
export type Especial = { fecha: string; nombre: string; cerrado: boolean }
export type Config = {
  jornada: Record<string, number>      // por año
  maxDia: number                       // horas
  traslado: number                     // minutos
  horario: Record<string, Record<string, [number, number]>>   // sucursal → día (1 lunes … 7 domingo) → [abre, cierra]
  especiales: Especial[]
}
export type Ausencia = { personal_id: string; inicio: string; fin: string; tipo: string }

export const SUCURSALES = ['Baja Visión', '5 de Mayo', 'Plaza Laureles']
export const CORTO: Record<string, string> = { 'Baja Visión': 'BV', '5 de Mayo': '5M', 'Plaza Laureles': 'PL' }
export const COLOR: Record<string, string> = { 'Baja Visión': '#1D9E75', '5 de Mayo': '#7F77DD', 'Plaza Laureles': '#D85A30' }
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const sumarDias = (f: string, n: number) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const diaSemana = (f: string) => { const d = new Date(f + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d }   // 1 lunes … 7 domingo
export const lunesDe = (f: string) => sumarDias(f, 1 - diaSemana(f))
export const horasTxt = (min: number) => { const h = Math.round(min / 60 * 100) / 100; return `${h} h` }

export const CONFIG_BASE: Config = {
  jornada: { '2027': 46, '2028': 44, '2029': 42, '2030': 40 },
  maxDia: 8, traslado: 15,
  horario: {
    'Baja Visión': { 1: [540, 1140], 2: [540, 1140], 3: [540, 1140], 4: [540, 1140], 5: [540, 1140], 6: [540, 1140], 7: [600, 1080] },
    '5 de Mayo': { 1: [600, 1080], 2: [600, 1080], 3: [600, 1080], 4: [600, 1080], 5: [600, 1080], 6: [600, 1080], 7: [600, 1080] },
    'Plaza Laureles': { 1: [660, 1200], 2: [660, 1200], 3: [660, 1200], 4: [660, 1200], 5: [660, 1200], 6: [660, 1200], 7: [600, 1080] },
  } as unknown as Config['horario'],
  especiales: [],
}

// Jornada semanal que aplica en esa fecha (el último año configurado que ya empezó)
export function jornadaMax(cfg: Config, fecha: string): number {
  const y = Number(fecha.slice(0, 4))
  const todos = Object.keys(cfg.jornada).map(Number).sort((a, b) => a - b)
  if (!todos.length) return 48
  const anios = todos.filter(a => a <= y)
  // Antes del primer año configurado (ej. diciembre 2026) se usa ya la jornada del primero: 46 h
  return cfg.jornada[String(anios.length ? anios[anios.length - 1] : todos[0])]
}

// ── Festivos de ley (LFT art. 74) y cierres ───────────────────────
function nLunes(y: number, mes0: number, n: number) {
  const d = new Date(Date.UTC(y, mes0, 1, 12)); let c = 0
  while (d.getUTCMonth() === mes0) { if (d.getUTCDay() === 1 && ++c === n) return d.getUTCDate(); d.setUTCDate(d.getUTCDate() + 1) }
  return -1
}
export function festivo(fecha: string, cfg?: Config): { nombre: string; ley: boolean; cerrado: boolean } | null {
  const esp = cfg?.especiales.find(e => e.fecha === fecha)
  if (esp) return { nombre: esp.nombre, ley: false, cerrado: esp.cerrado }
  const [y, m, d] = fecha.split('-').map(Number)
  const ley = (nombre: string) => ({ nombre, ley: true, cerrado: false })
  if (m === 1 && d === 1) return ley('Año nuevo')
  if (m === 2 && d === nLunes(y, 1, 1)) return ley('Día de la Constitución')
  if (m === 3 && d === nLunes(y, 2, 3)) return ley('Natalicio de Benito Juárez')
  if (m === 5 && d === 1) return ley('Día del Trabajo')
  if (m === 9 && d === 16) return ley('Día de la Independencia')
  if (m === 10 && d === 1 && (y - 2024) % 6 === 0) return ley('Transmisión del Poder Ejecutivo')
  if (m === 11 && d === nLunes(y, 10, 3)) return ley('Día de la Revolución')
  if (m === 12 && d === 25) return ley('Navidad')
  if (m === 12 && d === 24) return { nombre: 'Nochebuena · cierra la óptica', ley: false, cerrado: true }
  if (m === 12 && d === 31) return { nombre: 'Fin de año · cierra la óptica', ley: false, cerrado: true }
  return null
}

// Horario de la sucursal ese día, o null si está cerrada
export function abre(cfg: Config, sucursal: string, fecha: string): [number, number] | null {
  if (festivo(fecha, cfg)?.cerrado) return null
  const h = cfg.horario[sucursal]?.[String(diaSemana(fecha))]
  return h && h[1] > h[0] ? h : null
}

// ── Horas ──────────────────────────────────────────────────────────
// Minutos trabajados en un día: turnos + traslados entre sucursales − comida
export function minutosDia(bs: Bloque[]): number {
  const t = bs.filter(b => b.tipo === 'turno').sort((a, b) => a.inicio - b.inicio)
  let s = 0
  t.forEach((b, i) => {
    s += b.fin - b.inicio
    if (i && b.sucursal !== t[i - 1].sucursal && b.inicio - t[i - 1].fin > 0 && b.inicio - t[i - 1].fin <= 30) s += b.inicio - t[i - 1].fin
  })
  for (const c of bs.filter(b => b.tipo === 'comida')) s -= c.fin - c.inicio
  return Math.max(0, s)
}
export function minutosSemana(bs: Bloque[], personalId: string, lunes: string): number {
  let s = 0
  for (let i = 0; i < 7; i++) { const f = sumarDias(lunes, i); s += minutosDia(bs.filter(b => b.personal_id === personalId && b.fecha === f)) }
  return s
}

// ── Validación de un bloque nuevo ──────────────────────────────────
// Devuelve el motivo por el que NO se puede (empalme, traslado, descanso, ausencia), o null.
export function validar(n: Omit<Bloque, 'id'>, todos: Bloque[], cfg: Config, nombre: string, ausencias: Ausencia[] = []): string | null {
  if (n.fin <= n.inicio) return 'La salida tiene que ser después de la entrada'
  const mios = todos.filter(b => b.personal_id === n.personal_id && b.fecha === n.fecha)
  const aus = ausencias.find(a => a.personal_id === n.personal_id && a.inicio <= n.fecha && a.fin >= n.fecha)
  if (n.tipo === 'descanso' || n.tipo === 'ausencia') return mios.some(b => b.tipo === 'turno' || b.tipo === 'comida') ? `${nombre} ya tiene turno ese día` : mios.length ? `${nombre} ya tiene ese día marcado` : null
  if (aus) return `${nombre} tiene ${aus.tipo === 'vacaciones' ? 'vacaciones' : 'permiso'} ese día`
  const libre = mios.find(b => b.tipo === 'descanso' || b.tipo === 'ausencia')
  if (libre) return libre.tipo === 'descanso' ? `${nombre} descansa ese día` : `${nombre} no está ese día (${libre.motivo || 'ausencia'})`
  if (n.tipo === 'comida') {
    if (!mios.some(b => b.tipo === 'turno' && b.inicio <= n.inicio && b.fin >= n.fin)) return 'La comida tiene que caer dentro de su turno'
    if (mios.some(b => b.tipo === 'comida' && b.inicio < n.fin && b.fin > n.inicio)) return 'Ya tiene comida a esa hora'
    return null
  }
  const h = n.sucursal ? abre(cfg, n.sucursal, n.fecha) : null
  if (!h) return `${n.sucursal} está cerrada ese día`
  if (n.inicio < h[0] - 60 || n.fin > h[1] + 60) return `${n.sucursal} abre de ${hhmm(h[0])} a ${hhmm(h[1])}`
  for (const b of mios.filter(b => b.tipo === 'turno')) {
    if (b.inicio < n.fin && b.fin > n.inicio) return `${nombre} ya está en ${b.sucursal} de ${hhmm(b.inicio)} a ${hhmm(b.fin)}`
    if (b.sucursal !== n.sucursal) {
      const antes = n.inicio >= b.fin, gap = antes ? n.inicio - b.fin : b.inicio - n.fin
      if (gap < cfg.traslado) {
        const [de, a, sale, entra] = antes ? [b.sucursal, n.sucursal, b.fin, n.inicio] : [n.sucursal, b.sucursal, n.fin, b.inicio]
        return `No alcanza a llegar: sale de ${de} a las ${hhmm(sale)} y entra a ${a} a las ${hhmm(entra)}. El traslado es de ${cfg.traslado} min.`
      }
    }
  }
  return null
}

// Si con este turno se pasa de las horas del día o de la semana → cuánto (minutos). 0 = no se pasa.
export function exceso(n: Omit<Bloque, 'id'>, todos: Bloque[], cfg: Config, cuentaJornada: boolean): { dia: number; semana: number } {
  if (n.tipo !== 'turno' || !cuentaJornada) return { dia: 0, semana: 0 }
  const con = [...todos, { ...n, id: '_nuevo' }]
  const dia = minutosDia(con.filter(b => b.personal_id === n.personal_id && b.fecha === n.fecha)) - cfg.maxDia * 60
  const sem = minutosSemana(con, n.personal_id, lunesDe(n.fecha)) - jornadaMax(cfg, n.fecha) * 60
  return { dia: Math.max(0, dia), semana: Math.max(0, sem) }
}

// ── Cobertura ──────────────────────────────────────────────────────
export function presente(bs: Bloque[], personalId: string, sucursal: string, q: number) {
  return bs.some(b => b.personal_id === personalId && b.tipo === 'turno' && b.sucursal === sucursal && b.inicio <= q && b.fin > q)
    && !bs.some(b => b.personal_id === personalId && b.tipo === 'comida' && b.inicio <= q && b.fin > q)
}
// Tramos sin nadie dentro del horario de la sucursal (bloques del día)
export function huecos(cfg: Config, sucursal: string, fecha: string, delDia: Bloque[], personal: Personal[]): [number, number][] {
  const h = abre(cfg, sucursal, fecha); if (!h) return []
  const r: [number, number][] = []; let ini: number | null = null
  for (let q = h[0]; q < h[1]; q += 15) {
    const ok = personal.some(p => presente(delDia, p.id, sucursal, q))
    if (!ok && ini === null) ini = q
    if (ok && ini !== null) { r.push([ini, q]); ini = null }
  }
  if (ini !== null) r.push([ini, h[1]])
  return r
}
// Quién está libre en un tramo (sin turno cercano, sin descanso ni ausencia)
export function libres(delDia: Bloque[], personal: Personal[], a: number, b: number, traslado: number, ausencias: Ausencia[], fecha: string): Personal[] {
  return personal.filter(p => !delDia.some(x => x.personal_id === p.id && (x.tipo === 'descanso' || x.tipo === 'ausencia'))
    && !ausencias.some(x => x.personal_id === p.id && x.inicio <= fecha && x.fin >= fecha)
    && !delDia.some(x => x.personal_id === p.id && x.tipo === 'turno' && x.inicio < b + traslado && x.fin > a - traslado))
}
