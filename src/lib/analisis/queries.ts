// ─────────────────────────────────────────────────────────────────────────────
// Paquete de análisis mensual · Lectura de datos (SOLO servidor)
// Lee todas las fuentes del mes con el service client. Nunca importar en cliente.
// ─────────────────────────────────────────────────────────────────────────────
import { createAdminClient } from '@/lib/supabase/admin'
import { createEcommClient } from '@/lib/supabase/ecomm'
import { rangoDiaLocal } from '@/lib/fecha'

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>

export const SUCS = ['Baja Visión', '5 de Mayo', 'Plaza Laureles'] as const

export type MesData = {
  anio: number
  mes0: number
  mesLabel: string                          // "Diciembre 2026", "1 dic 2026 – 21 dic 2026" o "Histórico completo"
  esMes: boolean                            // true = un mes calendario completo (aplica cierre mensual)
  slug: string                              // para nombres de archivo: 2026-12 · 2026-12-01_a_2026-12-21 · historico
  rango: { start: string; end: string }   // timestamptz (created_at)
  fechaIni: string                          // YYYY-MM-DD (columnas date)
  fechaFin: string
  ventas: Row[]
  ventasItems: Row[]
  pagos: Row[]
  ingresosCaja: Row[]
  gastos: Row[]
  cortes: Row[]
  ordenes: Row[]
  consultas: Row[]
  consultasTel: Record<string, string>     // paciente_id → telefono normalizado
  citas: Row[]
  usuarios: Row[]
  asistencias: Row[]
  metas: Row[]
  productos: Row[]
  armazones: Row[]
  config: Row[]
  cierre: Row | null                        // cierre manual del mes (cierres_mensuales)
  errores: string[]                         // fuentes que fallaron (no rompen el paquete)
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Normaliza un teléfono a solo dígitos (para cruzar citas/consultas con ventas). */
export const normTel = (t: any): string => String(t ?? '').replace(/\D/g, '').slice(-10)

/** Lee TODAS las filas (Supabase entrega máximo 1000 por consulta). */
async function paginar(build: (desde: number, hasta: number) => PromiseLike<{ data: any[] | null; error: any }>): Promise<Row[]> {
  const out: Row[] = []
  for (let i = 0; i < 500000; i += 1000) {
    const { data, error } = await build(i, i + 999)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return out
}

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaCorta = (f: string) => { const [y, m, d] = f.split('-').map(Number); return `${d} ${MES_CORTO[m - 1]} ${y}` }

/** Un mes calendario (con su cierre mensual). */
export async function fetchMes(anio: number, mes0: number): Promise<MesData> {
  const mm = String(mes0 + 1).padStart(2, '0')
  const diasEnMes = new Date(anio, mes0 + 1, 0).getDate()
  return fetchRango(`${anio}-${mm}-01`, `${anio}-${mm}-${String(diasEnMes).padStart(2, '0')}`,
    { esMes: true, mesLabel: `${MESES[mes0]} ${anio}`, slug: `${anio}-${mm}` })
}

/** Cualquier rango de fechas (YYYY-MM-DD, inclusivo, hora Tijuana). */
export async function fetchPeriodo(fechaIni: string, fechaFin: string, historico = false): Promise<MesData> {
  return fetchRango(fechaIni, fechaFin, {
    esMes: false,
    mesLabel: historico ? `Histórico completo (${fechaCorta(fechaIni)} – ${fechaCorta(fechaFin)})` : `${fechaCorta(fechaIni)} – ${fechaCorta(fechaFin)}`,
    slug: historico ? `historico_al_${fechaFin}` : `${fechaIni}_a_${fechaFin}`,
  })
}

/** Primera fecha con movimientos (ventas o gastos), para descargar todo de un jalón. */
export async function primeraFecha(): Promise<string> {
  const sb = createAdminClient()
  const [v, g] = await Promise.all([
    sb.from('ventas').select('created_at').order('created_at', { ascending: true }).limit(1),
    sb.from('gastos').select('fecha').order('fecha', { ascending: true }).limit(1),
  ])
  const fv = v.data?.[0]?.created_at ? new Date(v.data[0].created_at).toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' }) : null
  const fg = g.data?.[0]?.fecha ? String(g.data[0].fecha).slice(0, 10) : null
  return [fv, fg].filter(Boolean).sort()[0] ?? '2025-01-01'
}

/** Divide un arreglo en trozos (para .in() con muchos ids). */
function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
  return out
}

async function fetchRango(fechaIni: string, fechaFin: string, info: { esMes: boolean; mesLabel: string; slug: string }): Promise<MesData> {
  const sb = createAdminClient()
  const start = rangoDiaLocal(fechaIni).start
  const end = rangoDiaLocal(fechaFin).end
  const anio = Number(fechaIni.slice(0, 4)), mes0 = Number(fechaIni.slice(5, 7)) - 1
  const errores: string[] = []

  const safe = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try { return await fn() } catch (e: any) { errores.push(`${label}: ${e?.message ?? e}`); return fallback }
  }

  // ── Ventas del mes (todas: activas, canceladas y cotizaciones; se clasifican en código) ──
  const ventas = await safe('ventas', async () => {
    return paginar((a, b) => sb.from('ventas')
      .select('id, folio, total, anticipo, saldo, metodo_pago, estado, es_cotizacion, paciente_nombre, paciente_telefono, atendido_por, sucursal, created_at, fecha_entrega, motivo_cancelacion')
      .gte('created_at', start).lte('created_at', end)
      .order('created_at', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  const ventaIds = ventas.map(v => v.id).filter(Boolean)

  // ── Líneas de venta (por venta_id, en trozos) ──
  const ventasItems = await safe('ventas_items', async () => {
    const out: Row[] = []
    for (const c of chunk(ventaIds, 200)) {
      const { data, error } = await sb.from('ventas_items')
        .select('venta_id, nombre, sku, precio_unitario, cantidad, descuento, subtotal, par')
        .in('venta_id', c)
      if (error) throw error
      out.push(...(data ?? []))
    }
    return out
  }, [] as Row[])

  // ── Pagos recibidos en el mes (por created_at) ──
  const pagos = await safe('pagos_venta', async () => {
    return paginar((a, b) => sb.from('pagos_venta')
      .select('venta_id, folio_venta, paciente, monto, metodo_pago, tipo, moneda, monto_origen, tipo_cambio, sucursal, registrado_por, created_at')
      .gte('created_at', start).lte('created_at', end)
      .order('created_at', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  // ── Ingresos de caja del mes (por fecha) ──
  const ingresosCaja = await safe('ingresos_caja', async () => {
    return paginar((a, b) => sb.from('ingresos_caja')
      .select('monto, metodo_pago, categoria, concepto, cuenta_finanzas, sucursal, fecha')
      .gte('fecha', fechaIni).lte('fecha', fechaFin)
      .order('fecha', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  // ── Gastos del mes (por fecha) ──
  const gastos = await safe('gastos', async () => {
    return paginar((a, b) => sb.from('gastos')
      .select('id, fecha, concepto, categoria, monto, metodo_pago, sucursal, empleado_id, es_caja')
      .gte('fecha', fechaIni).lte('fecha', fechaFin)
      .order('fecha', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  // ── Cortes de caja del mes ──
  const cortes = await safe('cortes_caja', async () => {
    return paginar((a, b) => sb.from('cortes_caja')
      .select('fecha, sucursal, usuario, total_ventas, efectivo_sistema, efectivo_contado, diferencia, fondo, entrega, fondo_usd, entrega_usd, cerrado_at')
      .gte('fecha', fechaIni).lte('fecha', fechaFin)
      .order('fecha', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  // ── Órdenes de laboratorio: ingresadas, pagadas o entregadas en el mes ──
  const ordenes = await safe('ordenes_lab', async () => {
    const cols = 'id, folio, folio_venta, venta_id, paciente, sucursal, laboratorio, tipo_mica, tratamiento, color_tratamiento, precio_cliente, costo_lab, pagado_lab, fecha_pago_lab, fecha_ingreso, fecha_promesa, fecha_entrega, estado, urgente, es_garantia, motivo_problema, folio_origen, creado_por'
    const byId: Record<string, Row> = {}
    for (const campo of ['fecha_ingreso', 'fecha_pago_lab', 'fecha_entrega']) {
      const data = await paginar((a, b) => sb.from('ordenes_lab')
        .select(cols).gte(campo, fechaIni).lte(campo, fechaFin).order('id').range(a, b))
      for (const r of data) byId[r.folio ?? Math.random()] = r
    }
    return Object.values(byId)
  }, [] as Row[])

  // ── Consultas (exámenes) del mes ──
  const consultas = await safe('consultas', async () => {
    return paginar((a, b) => sb.from('consultas')
      .select('id, paciente_id, motivo, sucursal, atendido_por, created_at')
      .gte('created_at', start).lte('created_at', end)
      .order('created_at', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  // Teléfonos de los pacientes de esas consultas (para conversión aprox. por teléfono)
  const consultasTel: Record<string, string> = {}
  await safe('pacientes(consultas)', async () => {
    const pids = [...new Set(consultas.map(c => c.paciente_id).filter(Boolean))]
    for (const c of chunk(pids, 200)) {
      const { data } = await sb.from('pacientes').select('id, telefono').in('id', c)
      for (const p of data ?? []) consultasTel[p.id] = normTel(p.telefono)
    }
    return null
  }, null)

  // ── Citas del mes ──
  const citas = await safe('citas', async () => {
    return paginar((a, b) => sb.from('citas')
      .select('id, paciente_id, paciente_nombre, paciente_telefono, tipo, fecha, hora, sucursal, estado, seguimiento')
      .gte('fecha', fechaIni).lte('fecha', fechaFin)
      .order('fecha', { ascending: true }).order('id').range(a, b))
  }, [] as Row[])

  // ── Catálogos (chicos) ──
  const usuarios = await safe('usuarios', async () => {
    const { data } = await sb.from('usuarios').select('id, nombre, apodo, rol, sucursal, activo')
    return data ?? []
  }, [] as Row[])

  const asistencias = await safe('asistencias', async () => {
    return paginar((a, b) => sb.from('asistencias')
      .select('usuario_id, usuario_nombre, sucursal, fecha, entrada, salida')
      .gte('fecha', fechaIni).lte('fecha', fechaFin)
      .order('fecha', { ascending: true }).order('usuario_id').range(a, b))
  }, [] as Row[])

  const metas = await safe('metas', async () => {
    const { data } = await sb.from('metas').select('*')
    return data ?? []
  }, [] as Row[])

  const productos = await safe('productos', async () => {
    const { data } = await sb.from('productos').select('*')
    return data ?? []
  }, [] as Row[])

  const config = await safe('configuracion', async () => {
    const { data } = await sb.from('configuracion').select('clave, valor')
    return data ?? []
  }, [] as Row[])

  const cierre = !info.esMes ? null : await safe('cierres_mensuales', async () => {
    const { data } = await sb.from('cierres_mensuales').select('*').eq('anio', anio).eq('mes', mes0 + 1).maybeSingle()
    return data ?? null
  }, null as Row | null)

  // ── Armazones (BD e-commerce, catálogo compartido) ──
  const armazones = await safe('armazones(ecomm)', async () => {
    const ec = createEcommClient()
    const { data } = await ec.from('armazones').select('*')
    return data ?? []
  }, [] as Row[])

  return {
    anio, mes0, mesLabel: info.mesLabel, esMes: info.esMes, slug: info.slug,
    rango: { start, end }, fechaIni, fechaFin,
    ventas, ventasItems, pagos, ingresosCaja, gastos, cortes, ordenes,
    consultas, consultasTel, citas, usuarios, asistencias, metas, productos, armazones, config, cierre,
    errores,
  }
}
