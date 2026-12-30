import { salarioMinimo, SALARIO_MINIMO_ZLFN } from '@/lib/asistencia/reglas'
// Calendario de pagos — motor de vencimientos (funciones puras, sin base de datos).
// Regla clave: la fecha programada de un pago NUNCA cambia por la fecha real en que se pagó.
// Fechas siempre como 'YYYY-MM-DD' y aritmética en UTC para no brincar días por la zona horaria.

export type Ambito = 'optica' | 'personal'
export type Frecuencia = 'semanal' | 'mensual' | 'bimestral' | 'anual' | 'unica' | 'cada_n_dias'
export type Linea = { concepto: string; monto: number }

export type Pago = {
  id: string
  ambito: Ambito
  nombre: string
  categoria: string | null
  sucursal: string | null
  tipo_monto: 'fijo' | 'variable' | 'estimado' | 'calculado'
  monto: number
  moneda: 'MXN' | 'USD'
  frecuencia: Frecuencia
  cada_n: number
  dia_mes: number | null
  dia_semana: number | null
  mes: number | null
  dia_meta: number | null
  fecha_inicio: string
  fecha_fin: string | null
  obligatorio: boolean
  prioridad: number
  activo: boolean
  auto_origen: string | null
  historial_monto: { desde: string; monto: number }[]
  desglose: Linea[]
  notas: string | null
  origen?: 'pago' | 'nomina' | 'deuda'     // los de nómina y deuda los arma el servidor
}

export type Ocurrencia = {
  pago_key: string
  fecha_vencimiento: string
  estado: 'pagado' | 'parcial' | 'omitido' | 'cancelado' | null
  monto: number | null
  monto_pagado: number | null
  fecha_pago: string | null
  fecha_programada?: string | null   // "lo pago otro día": mueve SOLO este vencimiento
  gasto_id?: string | null           // egreso de Finanzas ligado (para no contar doble)
  metodo_pago?: string | null
  desglose: Linea[] | null
  notas: string | null
}

export type Deuda = {
  id: string
  ambito: Ambito
  nombre: string
  sucursal: string | null
  saldo_inicial: number
  fecha_inicio: string
  abono: number
  dia_abono: number
  meta: string | null
  activa: boolean
  notas: string | null
}

export type EstadoItem = 'pagado' | 'parcial' | 'omitido' | 'cancelado' | 'vencido' | 'hoy' | 'programado'

export type Item = {
  key: string                 // pago_key|fecha
  pagoKey: string
  origen: 'pago' | 'nomina' | 'deuda'
  ambito: Ambito
  nombre: string
  categoria: string | null
  sucursal: string | null
  fecha: string               // fecha en que toca (la reprogramada si se movió)
  fechaOriginal: string        // vencimiento original (llave; nunca cambia)
  movido: boolean
  frecuencia: Frecuencia
  fechaMeta: string | null    // "me gusta pagarlo antes de…"
  moneda: 'MXN' | 'USD'
  montoOriginal: number       // en su moneda
  monto: number               // en pesos (USD × tipo de cambio)
  estimado: boolean
  obligatorio: boolean
  prioridad: number
  estado: EstadoItem
  montoPagado: number | null
  fechaPago: string | null
  desglose: Linea[]
  notas: string | null
  presupuesto: boolean        // gasto del día a día (no lleva check)
  gastoId: string | null      // egreso de Finanzas ligado
  metodo: string | null
  cambiado: boolean           // este mes tiene un monto distinto
}

// ── Fechas ────────────────────────────────────────────────────────
const D = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const S = (t: number) => new Date(t).toISOString().slice(0, 10)
export const sumarDias = (s: string, n: number) => S(D(s) + n * 86_400_000)
export const diaSemana = (s: string) => new Date(D(s)).getUTCDay()
const ultimoDia = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()   // m 0-11
const fechaMes = (y: number, m: number, dia: number) => {
  const d = Math.min(Math.max(1, dia), ultimoDia(y, m))                 // 29/30/31 en febrero → último día
  return S(Date.UTC(y, m, d))
}
export function hoyTijuana(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
}
export function inicioSemana(s: string): string {   // semana de lunes a domingo
  const w = diaSemana(s)
  return sumarDias(s, w === 0 ? -6 : 1 - w)
}
export const DIAS_NOMBRE = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']

// Fechas programadas de un pago dentro de [desde, hasta]
export function fechasEntre(p: Pago, desde: string, hasta: string): string[] {
  const ini = p.fecha_inicio
  const fin = p.fecha_fin && p.fecha_fin < hasta ? p.fecha_fin : hasta
  const a = desde > ini ? desde : ini
  if (a > fin) return []
  const out: string[] = []
  const n = Math.max(1, p.cada_n || 1)

  if (p.frecuencia === 'unica') return ini >= a && ini <= fin ? [ini] : []

  if (p.frecuencia === 'semanal') {
    const ds = p.dia_semana ?? diaSemana(ini)
    // primera fecha con ese día de la semana a partir del inicio
    let f = sumarDias(ini, (ds - diaSemana(ini) + 7) % 7)
    const paso = 7 * n
    if (f < a) f = sumarDias(f, Math.ceil((D(a) - D(f)) / 86_400_000 / paso) * paso)
    for (; f <= fin; f = sumarDias(f, paso)) out.push(f)
    return out
  }

  if (p.frecuencia === 'cada_n_dias') {
    let f = ini
    if (f < a) f = sumarDias(f, Math.ceil((D(a) - D(f)) / 86_400_000 / n) * n)
    for (; f <= fin; f = sumarDias(f, n)) out.push(f)
    return out
  }

  // mensual / bimestral / anual: alineado con el mes de inicio
  const salto = p.frecuencia === 'anual' ? 12 : p.frecuencia === 'bimestral' ? 2 * n : n
  const [y0, m0] = ini.split('-').map(Number)
  const dia = p.dia_mes ?? Number(ini.slice(8, 10))
  const mesBase = p.frecuencia === 'anual' && p.mes ? p.mes - 1 : m0 - 1
  let y = y0, m = mesBase
  if (fechaMes(y, m, dia) < ini) { m += salto; while (m > 11) { m -= 12; y++ } }
  for (let guard = 0; guard < 400; guard++) {
    const f = fechaMes(y, m, dia)
    if (f > fin) break
    if (f >= a) out.push(f)
    m += salto; while (m > 11) { m -= 12; y++ }
  }
  return out
}

export function montoEn(p: Pago, fecha: string): number {
  const h = [...(p.historial_monto || [])].filter(x => x.desde <= fecha).sort((x, y) => x.desde.localeCompare(y.desde))
  return h.length ? Number(h[h.length - 1].monto) : Number(p.monto)
}

// ── Generar la lista ─────────────────────────────────────────────
export type Entrada = {
  pagos: Pago[]                 // incluye los virtuales de nómina
  deudas: Deuda[]
  ocurrencias: Ocurrencia[]
  tc: number                    // tipo de cambio de presupuesto
  hoy: string
  desde: string
  hasta: string
  diasVencidos?: number         // hasta cuántos días atrás se buscan vencidos (90)
  montoAuto?: (p: Pago, fecha: string) => number | null   // comisiones calculadas
}

export function generar(e: Entrada): Item[] {
  const occ = new Map(e.ocurrencias.map(o => [`${o.pago_key}|${o.fecha_vencimiento}`, o]))
  const atras = sumarDias(e.desde < e.hoy ? e.desde : e.hoy, -(e.diasVencidos ?? 90))
  const items: Item[] = []

  const estadoDe = (o: Ocurrencia | undefined, fecha: string): EstadoItem => {
    if (o?.estado) return o.estado
    if (fecha < e.hoy) return 'vencido'
    if (fecha === e.hoy) return 'hoy'
    return 'programado'
  }

  for (const p of e.pagos) {
    if (!p.activo) continue
    const presupuesto = p.categoria === 'presupuesto'
    for (const f0 of fechasEntre(p, presupuesto ? e.desde : atras, e.hasta)) {
      const key = `${p.id}|${f0}`
      const o = occ.get(key)
      const f = o?.fecha_programada || f0          // si se movió, cuenta en su nueva fecha
      const estado = estadoDe(o, f)
      // Fuera del rango solo interesan los vencidos sin pagar (no los presupuestos)
      if (f < e.desde && (presupuesto || estado !== 'vencido')) continue
      if (f > e.hasta) continue
      const auto = p.auto_origen && e.montoAuto ? e.montoAuto(p, f) : null
      const base = o?.monto ?? auto ?? montoEn(p, f)
      const y = Number(f.slice(0, 4)), m = Number(f.slice(5, 7)) - 1
      items.push({
        key, pagoKey: p.id, origen: p.origen ?? 'pago', ambito: p.ambito, nombre: p.nombre, categoria: p.categoria, sucursal: p.sucursal,
        fecha: f, fechaOriginal: f0, movido: f !== f0, frecuencia: p.frecuencia, fechaMeta: p.dia_meta ? fechaMes(y, m, p.dia_meta) : null,
        moneda: p.moneda, montoOriginal: base, monto: p.moneda === 'USD' ? base * e.tc : base,
        estimado: (p.tipo_monto === 'estimado' || p.tipo_monto === 'variable') && o?.monto == null && !(o?.estado === 'pagado'),
        obligatorio: p.obligatorio, prioridad: p.prioridad, estado,
        montoPagado: o?.monto_pagado ?? null, fechaPago: o?.fecha_pago ?? null,
        desglose: o?.desglose ?? p.desglose ?? [], notas: o?.notas ?? p.notas, presupuesto,
        gastoId: o?.gasto_id ?? null, metodo: o?.metodo_pago ?? null,
        cambiado: o?.monto != null,
      })
    }
  }

  // Deudas: un abono por mes hasta que el saldo llegue a cero
  for (const d of e.deudas) {
    if (!d.activa) continue
    const key0 = `deuda:${d.id}`
    const propias = e.ocurrencias.filter(o => o.pago_key === key0)
    let saldo = Number(d.saldo_inicial) - propias.reduce((s, o) => s + (o.estado === 'pagado' || o.estado === 'parcial' ? Number(o.monto_pagado ?? o.monto ?? 0) : 0), 0)
    const virt: Pago = {
      id: key0, ambito: d.ambito, nombre: `Abono · ${d.nombre}`, categoria: 'deuda', sucursal: d.sucursal, tipo_monto: 'fijo',
      monto: d.abono, moneda: 'MXN', frecuencia: 'mensual', cada_n: 1, dia_mes: d.dia_abono, dia_semana: null, mes: null, dia_meta: null,
      fecha_inicio: d.fecha_inicio, fecha_fin: null, obligatorio: true, prioridad: 1, activo: true, auto_origen: null,
      historial_monto: [], desglose: [], notas: d.meta, origen: 'deuda',
    }
    const fechas = fechasEntre(virt, d.fecha_inicio, e.hasta)
    for (const f0 of fechas) {
      const o = occ.get(`${key0}|${f0}`)
      const f = o?.fecha_programada || f0
      const estado = estadoDe(o, f)
      let monto: number
      if (o?.estado === 'pagado' || o?.estado === 'parcial') monto = Number(o.monto_pagado ?? o.monto ?? d.abono)
      else if (o?.estado === 'omitido' || o?.estado === 'cancelado') monto = 0
      else {
        if (saldo <= 0.01) break
        monto = Math.min(Number(o?.monto ?? d.abono), saldo)
        saldo -= monto
      }
      if (f < atras) continue
      if (f < e.desde && estado !== 'vencido') continue
      items.push({
        key: `${key0}|${f0}`, pagoKey: key0, origen: 'deuda', ambito: d.ambito, nombre: virt.nombre, categoria: 'deuda', sucursal: d.sucursal,
        fecha: f, fechaOriginal: f0, movido: f !== f0, frecuencia: 'mensual', fechaMeta: null, moneda: 'MXN', montoOriginal: monto, monto, estimado: false, obligatorio: true, prioridad: 1, estado,
        montoPagado: o?.monto_pagado ?? null, fechaPago: o?.fecha_pago ?? null, desglose: [], notas: d.meta, presupuesto: false,
        gastoId: o?.gasto_id ?? null, metodo: o?.metodo_pago ?? null,
        cambiado: o?.monto != null,
      })
    }
  }

  return items.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.prioridad - b.prioridad || b.monto - a.monto)
}

// Saldo de una deuda con lo ya abonado
export function saldoDeuda(d: Deuda, ocurrencias: Ocurrencia[]): { saldo: number; abonado: number } {
  const abonado = ocurrencias.filter(o => o.pago_key === `deuda:${d.id}` && (o.estado === 'pagado' || o.estado === 'parcial'))
    .reduce((s, o) => s + Number(o.monto_pagado ?? o.monto ?? 0), 0)
  return { saldo: Math.max(0, Number(d.saldo_inicial) - abonado), abonado }
}

// ── Nómina desde el perfil ───────────────────────────────────────
export type Empleado = {
  id: string; nombre: string; apodo?: string | null; sucursal: string | null; sueldo_diario: number | null; dias_semana: number | null
  dia_descanso: string | null; dia_pago: string | null; adicional_semanal: number | null; adicional_concepto: string | null; activo?: boolean | null
}

// Sueldo diario que se paga: nunca menos que el salario mínimo de la zona fronteriza del año.
// El aumento se aplica a partir del 1 de enero de cada año (2027 en adelante); lo ya pagado no cambia.
const PRIMER_ANIO_TOPE = 2027
function sueldoConMinimo(sd: number, anio: number) {
  return anio >= PRIMER_ANIO_TOPE ? Math.max(sd, salarioMinimo(anio)) : sd
}

export function pagoNomina(u: Empleado, inicio: string): Pago | null {
  const sdPerfil = Number(u.sueldo_diario) || 0
  const ds = DIAS_NOMBRE.indexOf((u.dia_pago || '').toLowerCase())
  if (!sdPerfil || ds < 0 || u.activo === false) return null
  const dias = Number(u.dias_semana) || 6
  const diasPagados = dias + (dias >= 6 ? 1 : 0)          // séptimo día pagado, igual que en Empleados
  const desc = (u.dia_descanso || '').toLowerCase()
  const conDominical = !!desc && desc !== 'domingo' && desc !== 'variable' && DIAS_NOMBRE.includes(desc)
  const extra = Number(u.adicional_semanal) || 0
  const calcular = (sd: number) => {
    const sueldo = Math.round(sd * diasPagados * 100) / 100
    const desglose: Linea[] = [{ concepto: `Sueldo (${diasPagados} días × $${sd.toFixed(2)})`, monto: sueldo }]
    // Prima dominical (25 % del sueldo diario) solo si trabaja el domingo: su descanso es otro día fijo
    if (conDominical) desglose.push({ concepto: 'Prima dominical', monto: Math.round(sd * 0.25 * 100) / 100 })
    if (extra) desglose.push({ concepto: u.adicional_concepto || 'Adicional', monto: extra })
    return { desglose, total: Math.round(desglose.reduce((s, l) => s + l.monto, 0) * 100) / 100 }
  }
  const base = calcular(sdPerfil)
  // Cambios de monto por salario mínimo (1 de enero de cada año con tope publicado)
  const historial: { desde: string; monto: number }[] = []
  for (const anio of Object.keys(SALARIO_MINIMO_ZLFN).map(Number).sort()) {
    const sd = sueldoConMinimo(sdPerfil, anio)
    if (sd > sdPerfil) historial.push({ desde: `${anio}-01-01`, monto: calcular(sd).total })
  }
  const hoy = hoyTijuana()
  const sdHoy = sueldoConMinimo(sdPerfil, Number(hoy.slice(0, 4)))
  const vigente = sdHoy > sdPerfil ? calcular(sdHoy) : base
  const notaMin = historial.length ? ` · Ajustado al salario mínimo desde ${historial[0].desde.slice(0, 4)}` : ''
  const corto = (u.apodo || '').trim() || u.nombre.split(' ').slice(0, 1).join(' ')
  return {
    id: `nomina:${u.id}`, ambito: 'optica', nombre: `Nómina ${corto}`, categoria: 'nomina', sucursal: !u.sucursal || u.sucursal === 'Todas' ? 'General' : u.sucursal,
    tipo_monto: 'calculado', monto: base.total, moneda: 'MXN', frecuencia: 'semanal', cada_n: 1, dia_mes: null, dia_semana: ds, mes: null,
    dia_meta: null, fecha_inicio: inicio, fecha_fin: null, obligatorio: true, prioridad: 1, activo: true, auto_origen: null,
    historial_monto: historial, desglose: vigente.desglose, notas: 'Sale del perfil del empleado' + notaMin, origen: 'nomina',
  }
}

// ── Comisiones (mismas tablas que "Mi desempeño") ───────────────
export function comisionVendedor(v: number) {
  if (v <= 0) return 0
  if (v <= 100_000) return v * 0.015
  if (v <= 150_000) return 1_500 + (v - 100_000) * 0.02
  return 1_500 + 1_000 + (v - 150_000) * 0.025
}
export function comisionGerente(v: number) {
  if (v <= 0) return 0
  if (v <= 300_000) return v * 0.01
  if (v <= 350_000) return 3_000 + (v - 300_000) * 0.015
  if (v <= 400_000) return 3_000 + 750 + (v - 350_000) * 0.02
  return 3_000 + 750 + 1_000 + (v - 400_000) * 0.025
}

// ── Resúmenes ────────────────────────────────────────────────────
export const pendiente = (i: Item) => !['pagado', 'omitido', 'cancelado'].includes(i.estado)
// Lo que falta por pagar, en pesos (monto_pagado siempre se guarda en pesos: lo que realmente salió)
export const restante = (i: Item) => i.estado === 'parcial' ? Math.max(0, i.monto - Number(i.montoPagado ?? 0)) : i.monto
