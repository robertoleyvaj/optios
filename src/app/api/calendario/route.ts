import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, ADMIN } from '@/lib/auth-api'
import {
  generar, pagoNomina, saldoDeuda, comisionVendedor, comisionGerente, hoyTijuana, sumarDias,
  type Pago, type Ocurrencia, type Deuda, type Empleado,
} from '@/lib/calendario/motor'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Calendario de pagos — SOLO el administrador.
// Tablas propias (cal_*). No escribe en Finanzas, Caja ni Ventas: solo las LEE para comparar.
//   GET  ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
//   POST { accion, ... }   (ver abajo)
// ─────────────────────────────────────────────────────────────

const INICIO_CALENDARIO = '2026-11-30'   // la nómina automática cuenta desde aquí (no genera atrasados viejos)
const fechaOk = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

// ── Dinero por cuenta ─────────────────────────────────────────────
// Tres cuentas: efectivo (pesos, incluye lo que está en las cajas), tarjeta (banco/tarjeta, pesos) y usd (dólares).
type Cuenta = 'efectivo' | 'tarjeta' | 'usd'
const CUENTAS: Cuenta[] = ['efectivo', 'tarjeta', 'usd']
// Con qué se movió el dinero → a qué cuenta le toca. Sin método = efectivo.
function cuentaDe(metodo: unknown): Cuenta {
  const m = String(metodo ?? '')
  if (m === 'efectivo_usd' || m === 'dolares') return 'usd'
  if (!m || m === 'efectivo') return 'efectivo'
  return 'tarjeta'   // tarjeta, débito, crédito, transferencia, en línea
}
type Inicio = { fecha: string; efectivo: number; tarjeta: number; usd: number }
function leerInicio(v: unknown): Inicio {
  const o = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>
  const conCuentas = 'efectivo' in o || 'tarjeta' in o || 'usd' in o
  return {
    fecha: fechaOk(o.fecha) ? String(o.fecha) : INICIO_CALENDARIO,
    efectivo: conCuentas ? num(o.efectivo) : num(o.saldo),   // formato viejo: un solo saldo → efectivo
    tarjeta: num(o.tarjeta), usd: num(o.usd),
  }
}

// Todo lo que entró y salió desde `ini` (incluido), separado por cuenta.
// Entra: cobros de ventas, pagos previos (caja → Finanzas), ingresos personales.
// Sale: egresos de Finanzas y de caja (sin retiros admin: es el mismo dinero cambiando de lugar),
//       laboratorio pagado (efectivo), gastos personales, pagos fijos personales y abonos a deudas del balance.
// Traspasos: mueven entre cuentas, el total no cambia.
async function movCuentas(
  sb: ReturnType<typeof createAdminClient>, ini: string, tc: number,
  pagos: Pago[], deudas: Deuda[], ocurrencias: Ocurrencia[], hoy: string,
) {
  const ts = `${ini}T00:00:00-08:00`
  const [pv, ic, ga, lb, cp, tr] = await Promise.all([
    sb.from('pagos_venta').select('monto, metodo_pago, moneda, monto_origen, created_at').gte('created_at', ts).limit(20000),
    sb.from('ingresos_caja').select('monto, metodo_pago, fecha').eq('cuenta_finanzas', true).gte('fecha', ini).limit(5000),
    sb.from('gastos').select('monto, fecha, categoria, metodo_pago').gte('fecha', ini).or('categoria.is.null,categoria.neq.retiro_admin').limit(20000),
    sb.from('ordenes_lab').select('costo_lab, fecha_pago_lab').eq('pagado_lab', true).gt('costo_lab', 0).gte('fecha_pago_lab', ini).limit(20000),
    sb.from('cal_personal').select('monto, moneda, tipo, fecha, metodo_pago').gte('fecha', ini).limit(20000),
    sb.from('cal_traspasos').select('fecha, de, a, monto_de, monto_a').gte('fecha', ini).limit(5000),
  ])
  for (const r of [pv, ic, ga, lb, cp]) if (r.error) throw new Error(r.error.message)
  const fTJ = (t: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
  const c = { efectivo: 0, tarjeta: 0, usd: 0 }
  let entraHoy = 0, saleHoy = 0
  // v en pesos; si la cuenta es usd y no se da `enUsd`, se convierte con el tipo de cambio
  const mov = (cta: Cuenta, pesos: number, f: string, signo: 1 | -1, enUsd?: number) => {
    if (cta === 'usd') c.usd += signo * (enUsd ?? pesos / tc); else c[cta] += signo * pesos
    if (f === hoy) { if (signo > 0) entraHoy += pesos; else saleHoy += pesos }
  }
  for (const r of pv.data ?? []) {
    const usd = r.metodo_pago === 'efectivo' && r.moneda === 'USD'
    mov(usd ? 'usd' : cuentaDe(r.metodo_pago), num(r.monto), fTJ(r.created_at), 1, usd ? num(r.monto_origen) || undefined : undefined)
  }
  for (const r of ic.data ?? []) {
    const usd = r.metodo_pago === 'efectivo_usd'   // en caja, efectivo_usd guarda el monto en dólares
    mov(cuentaDe(r.metodo_pago), usd ? num(r.monto) * tc : num(r.monto), String(r.fecha), 1, usd ? num(r.monto) : undefined)
  }
  for (const r of ga.data ?? []) {
    const usd = r.metodo_pago === 'efectivo_usd'
    mov(cuentaDe(r.metodo_pago), usd ? num(r.monto) * tc : num(r.monto), String(r.fecha), -1, usd ? num(r.monto) : undefined)
  }
  for (const r of lb.data ?? []) mov('efectivo', num(r.costo_lab), String(r.fecha_pago_lab).slice(0, 10), -1)
  for (const r of cp.data ?? []) {
    const signo = r.tipo === 'ingreso' ? 1 : -1
    if (r.moneda === 'USD') {
      const cta: Cuenta = !r.metodo_pago || r.metodo_pago === 'dolares' ? 'usd' : cuentaDe(r.metodo_pago)
      mov(cta, num(r.monto) * tc, String(r.fecha), signo, cta === 'usd' ? num(r.monto) : undefined)
    } else mov(cuentaDe(r.metodo_pago), num(r.monto), String(r.fecha), signo)
  }
  // Pagos fijos personales y abonos a deudas del balance (no pasan por Finanzas)
  const personalIds = new Set(pagos.filter(p => p.ambito === 'personal' && p.categoria !== 'presupuesto').map(p => p.id))
  const keysBal = new Set(deudas.filter(x => (x as Deuda & { en_balance?: boolean }).en_balance).map(x => `deuda:${x.id}`))
  for (const o of ocurrencias) if ((personalIds.has(o.pago_key) || keysBal.has(o.pago_key)) && !o.gasto_id
    && (o.estado === 'pagado' || o.estado === 'parcial') && o.fecha_pago && o.fecha_pago >= ini)
    mov(cuentaDe((o as Ocurrencia & { metodo_pago?: string }).metodo_pago), num(o.monto_pagado ?? o.monto), o.fecha_pago, -1)
  // Traspasos entre cuentas (si la tabla aún no existe, no pasa nada)
  for (const t of tr.error ? [] : tr.data ?? []) {
    const de = t.de as Cuenta, a = t.a as Cuenta
    if (!CUENTAS.includes(de) || !CUENTAS.includes(a)) continue
    c[de] -= num(t.monto_de); c[a] += num(t.monto_a)
  }
  return { ...c, entraHoy, saleHoy }
}

export async function GET(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const hoy = hoyTijuana()
    const sp = req.nextUrl.searchParams
    const desde = fechaOk(sp.get('desde')) ? sp.get('desde')! : hoy.slice(0, 8) + '01'
    const hasta = fechaOk(sp.get('hasta')) ? sp.get('hasta')! : sumarDias(desde, 45)

    const [pagosR, deudasR, occR, cfgR, usrR, persR] = await Promise.all([
      sb.from('cal_pagos').select('*').eq('activo', true),
      sb.from('cal_deudas').select('*').eq('activa', true),
      sb.from('cal_ocurrencias').select('*').gte('fecha_vencimiento', sumarDias(desde, -120)),
      sb.from('cal_config').select('*'),
      sb.from('usuarios').select('*').limit(500),   // sueldo, descanso, día de pago y adicional (solo se usan aquí en el servidor)
      sb.from('cal_personal').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: false }).order('created_at', { ascending: false }),
    ])
    if (pagosR.error) return NextResponse.json({ ok: false, sinTablas: true, error: pagosR.error.message })

    const cfg = Object.fromEntries((cfgR.data ?? []).map(r => [r.clave, r.valor]))
    const tc = Number(cfg.tipo_cambio) || 18
    const discretos: string[] = Array.isArray(cfg.discretos) ? cfg.discretos : []

    const nomina = (usrR.data ?? []).map(u => pagoNomina(u as Empleado, INICIO_CALENDARIO)).filter(Boolean) as Pago[]
    const pagos = [...((pagosR.data ?? []) as Pago[]).map(p => ({ ...p, monto: num(p.monto), origen: 'pago' as const })), ...nomina]
    const ocurrencias = (occR.data ?? []) as Ocurrencia[]
    const deudas = (deudasR.data ?? []) as Deuda[]

    // Comisiones calculadas con las ventas del mes anterior al vencimiento
    const meses = new Set<string>()
    for (const p of pagos) if (p.auto_origen) {
      for (let f = desde.slice(0, 7); f <= hasta.slice(0, 7);) {
        const [y, m] = f.split('-').map(Number)
        const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
        meses.add(prev)
        f = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
      }
    }
    const comisiones: Record<string, { vendedoras: number; gerente: number }> = {}
    const vendedores = (usrR.data ?? []).filter(u => u.rol === 'vendedor' && u.activo !== false).map(u => u.nombre as string)
    for (const mes of meses) {
      if (mes > hoy.slice(0, 7)) continue
      const [y, m] = mes.split('-').map(Number)
      const ini = `${mes}-01T00:00:00-08:00`
      const fin = m === 12 ? `${y + 1}-01-01T00:00:00-08:00` : `${y}-${String(m + 1).padStart(2, '0')}-01T00:00:00-08:00`
      const { data: ventas } = await sb.from('ventas').select('total, atendido_por')
        .eq('es_cotizacion', false).neq('estado', 'cancelada').gte('created_at', ini).lt('created_at', fin)
      const lista = ventas ?? []
      const global = lista.reduce((s, v) => s + num(v.total), 0)
      const porVend = vendedores.map(n => lista.filter(v => v.atendido_por === n).reduce((s, v) => s + num(v.total), 0))
      comisiones[mes] = {
        vendedoras: Math.round(porVend.reduce((s, v) => s + comisionVendedor(v), 0) * 100) / 100,
        gerente: Math.round(comisionGerente(global) * 100) / 100,
      }
    }
    const montoAuto = (p: Pago, fecha: string) => {
      const [y, m] = fecha.split('-').map(Number)
      const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
      const c = comisiones[prev]
      if (!c) return null
      const v = p.auto_origen === 'comisiones_gerente' ? c.gerente : p.auto_origen === 'comisiones_vendedoras' ? c.vendedoras : null
      return v && v > 0 ? v : null
    }

    const items = generar({ pagos, deudas, ocurrencias, tc, hoy, desde, hasta, montoAuto })

    // ── Balance acumulado (lo que "debería haber" en banco + efectivo) ─────────────
    // Desde la fecha de inicio (empieza de cero o con un saldo inicial). Mismas reglas que Finanzas:
    // entra = cobros de ventas + pagos previos; sale = egresos de Finanzas (sin caja ni retiros) + laboratorio pagado.
    // Más lo personal: ingresos extra, gastos registrados y pagos fijos personales marcados.
    const bIni = leerInicio(cfg.balance_inicio)
    const iniB = bIni.fecha
    const [mv, lpR, lpendR] = await Promise.all([
      movCuentas(sb, iniB, tc, pagos, deudas, ocurrencias, hoy),
      // laboratorio de los últimos 60 días (para estimar lo que falta pagar)
      sb.from('ordenes_lab').select('costo_lab').eq('pagado_lab', true).gt('costo_lab', 0).gte('fecha_pago_lab', sumarDias(hoy, -60)).limit(5000),
      sb.from('ordenes_lab').select('costo_lab, estado, archivado').eq('pagado_lab', false).limit(5000),
    ])
    const deudasBal = deudas.filter(x => (x as Deuda & { en_balance?: boolean }).en_balance)
    const r2 = (n: number) => Math.round(n * 100) / 100
    const cuentas = { efectivo: r2(bIni.efectivo + mv.efectivo), tarjeta: r2(bIni.tarjeta + mv.tarjeta), usd: r2(bIni.usd + mv.usd) }
    const { entraHoy, saleHoy } = mv
    // Comprometido que no está en el calendario: laboratorio por pagar y gastos sueltos de la semana
    const promLab = (() => { const l = lpR.data ?? []; return l.length ? l.reduce((s, x) => s + num(x.costo_lab), 0) / l.length : 0 })()
    const pendLab = (lpendR.data ?? []).filter(o => !o.archivado && o.estado !== 'entregado')
    const labPorPagar = Math.round(pendLab.reduce((s, o) => s + (num(o.costo_lab) || promLab), 0))
    const SUELTOS = new Set(['proveedores', 'estuches', 'limpieza', 'armazones', 'material', 'lente_extra', 'sprays', 'papeleria', 'mantenimiento'])
    const { data: g28 } = await sb.from('gastos').select('monto, categoria').gte('fecha', sumarDias(hoy, -28)).lte('fecha', hoy)
      .or('es_caja.is.null,es_caja.eq.false')
    const sueltosSemana = Math.round((g28 ?? []).filter(g => SUELTOS.has(String(g.categoria))).reduce((s, g) => s + num(g.monto), 0) / 4)
    const dinero = r2(cuentas.efectivo + cuentas.tarjeta + cuentas.usd * tc)
    const debe = Math.round(deudasBal.reduce((t, x) => t + saldoDeuda(x, ocurrencias).saldo, 0))
    const saldo = r2(dinero - debe)   // balance real = lo que hay − lo que se debe a corto plazo
    const balance = {
      desde: iniB, saldo, dinero, debe, cuentas, entraHoy: Math.round(entraHoy), saleHoy: Math.round(saleHoy),
      labPorPagar, nLab: pendLab.length, sueltosSemana,
      libre: Math.round(saldo - labPorPagar - sueltosSemana),
    }

    // Lo realmente registrado en Finanzas en el periodo (solo lectura, para comparar)
    const fdesde = fechaOk(sp.get('fdesde')) ? sp.get('fdesde')! : desde
    const fhasta = fechaOk(sp.get('fhasta')) ? sp.get('fhasta')! : hasta
    const { data: fin } = await sb.from('gastos').select('id, fecha, concepto, monto, sucursal, categoria, metodo_pago, empleado_id')
      .gte('fecha', fdesde).lte('fecha', fhasta)
      .or('es_caja.is.null,es_caja.eq.false').neq('categoria', 'retiro_admin')
      .order('fecha', { ascending: false }).limit(3000)
    // Pagos al laboratorio: viven en las órdenes (no en gastos). Finanzas los cuenta aparte como
    // "Costo laboratorio"; aquí se leen igual (pagados, por fecha de pago) para que el resumen los incluya.
    const { data: labs } = await sb.from('ordenes_lab').select('id, folio, laboratorio, costo_lab, fecha_pago_lab, sucursal, es_garantia')
      .eq('pagado_lab', true).gt('costo_lab', 0).gte('fecha_pago_lab', fdesde).lte('fecha_pago_lab', fhasta).limit(3000)
    const labRows = (labs ?? []).map(l => ({
      id: 'lab-' + l.id, fecha: String(l.fecha_pago_lab).slice(0, 10), concepto: `${l.laboratorio || 'Laboratorio'} · ${l.folio ?? ''}`.trim(),
      monto: num(l.costo_lab), sucursal: l.sucursal, categoria: l.es_garantia ? 'garantias' : 'laboratorio', metodo_pago: null, empleado_id: null,
    }))
    const finanzas = { total: 0, porSucursal: {} as Record<string, number> }
    for (const r of fin ?? []) {
      const v = num(r.monto) * (r.metodo_pago === 'efectivo_usd' ? tc : 1)
      finanzas.total += v
      const s = r.sucursal || 'General'
      finanzas.porSucursal[s] = (finanzas.porSucursal[s] ?? 0) + v
    }

    // Conceptos personales más usados (para los botones del registro rápido), últimos 120 días
    const { data: conc } = await sb.from('cal_personal').select('concepto, tipo').gte('fecha', sumarDias(hoy, -120)).limit(2000)
    const cuenta = new Map<string, number>()
    for (const r of conc ?? []) { const k = `${r.tipo}|${r.concepto}`; cuenta.set(k, (cuenta.get(k) ?? 0) + 1) }
    const frecuentes = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, n]) => ({ tipo: k.split('|')[0], concepto: k.split('|')[1], veces: n }))

    return NextResponse.json({
      ok: true, hoy, desde, hasta, tc, discretos, items, balance,
      pagos: (pagosR.data ?? []), nomina,
      deudas: deudas.map(d => ({ ...d, ...saldoDeuda(d, ocurrencias) })),
      personal: persR.data ?? [], frecuentes, finanzas,
      // Egresos de Finanzas del periodo (solo lectura): para "lo gastado" del negocio. Pesos.
      finanzasRows: [...(fin ?? []).map(r => ({ ...r, monto: num(r.monto) * (r.metodo_pago === 'efectivo_usd' ? tc : 1) })), ...labRows],
      empleados: (usrR.data ?? []).filter(u => u.activo !== false && ['vendedor', 'gerente', 'repartidor'].includes(u.rol))
        .map(u => ({ id: u.id, nombre: (u.apodo || '').trim() || String(u.nombre || '').split(' ')[0], completo: u.nombre, sucursal: u.sucursal })),
    })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}

type Body = Record<string, unknown> & { accion?: string }

// Con qué se pagó. 'dolares' = se pagó con dólares pero el monto va en pesos (no se vuelve a convertir).
const METODOS = new Set(['efectivo', 'transferencia', 'tarjeta', 'dolares'])
const CATS_FINANZAS = new Set(['renta', 'nomina', 'bonos_comisiones', 'proveedores', 'servicios', 'mantenimiento', 'marketing', 'papeleria', 'limpieza', 'otros', 'material', 'lente_extra', 'armazones', 'estuches', 'sprays'])

// Egreso con el mismo formato que el formulario de Finanzas (es_caja = false: nunca toca el corte de caja)
function egresoFinanzas(f: Record<string, unknown>, monto: number, fecha: string, metodo: string | null) {
  const cat = CATS_FINANZAS.has(String(f.categoria)) ? String(f.categoria) : 'otros'
  return {
    fecha, monto,
    concepto: String(f.concepto ?? '').trim().toUpperCase().slice(0, 120) || 'PAGO',
    categoria: cat,
    sucursal: ['Baja Visión', '5 de Mayo', 'Plaza Laureles', 'General'].includes(String(f.sucursal)) ? String(f.sucursal) : 'General',
    notas: f.notas ? String(f.notas).slice(0, 300) : 'Registrado desde Pagos',
    empleado_id: f.empleado_id ? String(f.empleado_id) : null,
    es_caja: false,
    ...(metodo ? { metodo_pago: metodo } : {}),
  }
}

export async function POST(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const b = await req.json() as Body
    const ok = (x: { error: { message: string } | null; data?: unknown[] | null }) => {
      if (x.error) throw new Error(x.error.message)
      return NextResponse.json({ ok: true, data: x.data ?? null })
    }
    const pagoKey = String(b.pago_key ?? '')
    const venc = String(b.fecha_vencimiento ?? '')

    switch (b.accion) {
      // Marcar pagado (o parcial) · el monto pagado se guarda en pesos
      case 'pagar': {
        if (!pagoKey || !fechaOk(venc)) throw new Error('Falta el pago')
        const fechaPago = fechaOk(b.fecha_pago) ? String(b.fecha_pago) : hoyTijuana()
        const metodo = METODOS.has(String(b.metodo_pago)) ? String(b.metodo_pago) : null
        // ¿Ya tenía un egreso ligado? (re-pagar no debe crear otro)
        const { data: prev } = await sb.from('cal_ocurrencias').select('gasto_id').eq('pago_key', pagoKey).eq('fecha_vencimiento', venc).maybeSingle()
        let gastoId: string | null = prev?.gasto_id ?? null
        const f = b.finanzas as Record<string, unknown> | undefined
        if (f && !gastoId) {
          const { data: g, error } = await sb.from('gastos').insert(egresoFinanzas(f, num(b.monto_pagado), fechaPago, metodo)).select('id').single()
          if (error || !g) throw new Error('No se pudo registrar en Finanzas: ' + (error?.message ?? ''))
          gastoId = g.id
        } else if (f && gastoId) {
          // ya estaba ligado: se actualiza el mismo egreso (monto, fecha, método)
          await sb.from('gastos').update({ monto: num(b.monto_pagado), fecha: fechaPago, ...(metodo ? { metodo_pago: metodo } : {}) }).eq('id', gastoId).eq('es_caja', false)
        }
        return ok(await sb.from('cal_ocurrencias').upsert({
          pago_key: pagoKey, fecha_vencimiento: venc,
          estado: b.parcial ? 'parcial' : 'pagado',
          monto_pagado: num(b.monto_pagado), fecha_pago: fechaPago, metodo_pago: metodo, gasto_id: gastoId,
          notas: b.notas ? String(b.notas).slice(0, 500) : null,
          ...(b.desglose ? { desglose: b.desglose } : {}),
        }, { onConflict: 'pago_key,fecha_vencimiento' }).select('id'))
      }
      // Egreso del negocio registrado desde "Registrar" (va a Finanzas). Si es el pago de algo del
      // calendario, se liga a ese vencimiento y queda palomeado (no se cuenta doble).
      case 'egreso_negocio': {
        const f = (b.finanzas ?? {}) as Record<string, unknown>
        const monto = num(b.monto)
        if (!monto || !f.concepto) throw new Error('Falta monto o concepto')
        const fecha = fechaOk(b.fecha) ? String(b.fecha) : hoyTijuana()
        const metodo = METODOS.has(String(b.metodo_pago)) ? String(b.metodo_pago) : null
        const { data: g, error } = await sb.from('gastos').insert(egresoFinanzas(f, monto, fecha, metodo)).select('id').single()
        if (error || !g) throw new Error('No se pudo registrar en Finanzas: ' + (error?.message ?? ''))
        if (pagoKey && fechaOk(venc)) {
          await sb.from('cal_ocurrencias').upsert({
            pago_key: pagoKey, fecha_vencimiento: venc, estado: 'pagado', monto_pagado: monto, fecha_pago: fecha, metodo_pago: metodo, gasto_id: g.id,
          }, { onConflict: 'pago_key,fecha_vencimiento' })
        }
        return NextResponse.json({ ok: true, data: g })
      }
      // Quitar la palomita (vuelve a pendiente, conserva un monto distinto si lo había)
      case 'desmarcar': {
        const { data: o } = await sb.from('cal_ocurrencias').select('gasto_id').eq('pago_key', pagoKey).eq('fecha_vencimiento', venc).maybeSingle()
        if (o?.gasto_id && b.borrar_finanzas) {
          const d = await sb.from('gastos').delete().eq('id', o.gasto_id).eq('es_caja', false).select('id')
          if (d.error) throw new Error('No se pudo borrar el egreso de Finanzas: ' + d.error.message)
        }
        return ok(await sb.from('cal_ocurrencias').update({
          estado: null, monto_pagado: null, fecha_pago: null, metodo_pago: null,
          ...(b.borrar_finanzas ? { gasto_id: null } : {}),
        }).eq('pago_key', pagoKey).eq('fecha_vencimiento', venc).select('id'))
      }
      case 'omitir': {
        return ok(await sb.from('cal_ocurrencias').upsert({ pago_key: pagoKey, fecha_vencimiento: venc, estado: 'omitido', notas: b.notas ? String(b.notas) : null },
          { onConflict: 'pago_key,fecha_vencimiento' }).select('id'))
      }
      // Cambiar el monto: solo este vencimiento, o de aquí en adelante (historial del pago)
      case 'monto': {
        const monto = num(b.monto)
        if (b.adelante) {
          if (pagoKey.includes(':')) throw new Error('Este monto sale solo (nómina o deuda): cámbialo en su origen')
          const { data: p } = await sb.from('cal_pagos').select('historial_monto').eq('id', pagoKey).single()
          const h = ((p?.historial_monto ?? []) as { desde: string; monto: number }[]).filter(x => x.desde !== venc)
          h.push({ desde: venc, monto })
          const r = await sb.from('cal_pagos').update({ historial_monto: h }).eq('id', pagoKey).select('id')
          // si ese mismo mes tenía un monto distinto, se quita para que use el nuevo
          await sb.from('cal_ocurrencias').update({ monto: null }).eq('pago_key', pagoKey).eq('fecha_vencimiento', venc)
          return ok(r)
        }
        return ok(await sb.from('cal_ocurrencias').upsert({ pago_key: pagoKey, fecha_vencimiento: venc, monto, desglose: b.desglose ?? null },
          { onConflict: 'pago_key,fecha_vencimiento' }).select('id'))
      }
      // Mover la fecha de SOLO este vencimiento ("lo pago el martes"). El siguiente sigue en su día normal.
      case 'reprogramar': {
        if (!pagoKey || !fechaOk(venc)) throw new Error('Falta el pago')
        const nueva = fechaOk(b.fecha) && b.fecha !== venc ? b.fecha : null
        return ok(await sb.from('cal_ocurrencias').upsert({ pago_key: pagoKey, fecha_vencimiento: venc, fecha_programada: nueva },
          { onConflict: 'pago_key,fecha_vencimiento' }).select('id'))
      }
      // Cambiar el día de pago de aquí en adelante. Para no mover lo ya pagado, el pago viejo
      // termina el día anterior y se crea uno igual que empieza en la nueva fecha.
      case 'cambiar_dia': {
        const id = String(b.id ?? '')
        const desde = String(b.fecha ?? '')
        if (!id || id.includes(':') || !fechaOk(desde)) throw new Error('Este día sale solo (nómina o deuda): cámbialo en su origen')
        const { data: p, error } = await sb.from('cal_pagos').select('*').eq('id', id).single()
        if (error || !p) throw new Error('No se encontró el pago')
        const d = new Date(desde + 'T12:00:00Z')
        const { id: _i, created_at: _c, ...resto } = p as Record<string, unknown>; void _i; void _c
        const montoHoy = ((p.historial_monto ?? []) as { desde: string; monto: number }[])
          .filter(x => x.desde <= desde).sort((x, y) => x.desde.localeCompare(y.desde)).pop()?.monto ?? p.monto
        const nuevo = {
          ...resto, fecha_inicio: desde, monto: montoHoy, historial_monto: [],
          dia_mes: ['mensual', 'bimestral', 'anual'].includes(p.frecuencia) ? d.getUTCDate() : p.dia_mes,
          dia_semana: p.frecuencia === 'semanal' ? d.getUTCDay() : p.dia_semana,
          mes: p.frecuencia === 'anual' ? d.getUTCMonth() + 1 : p.mes,
        }
        // el pago viejo termina antes del vencimiento que se está moviendo (así no queda duplicado ni "vencido")
        const corte = fechaOk(venc) && venc < desde ? venc : desde
        const r1 = await sb.from('cal_pagos').update({ fecha_fin: sumarDias(corte, -1) }).eq('id', id).select('id')
        if (r1.error) throw new Error(r1.error.message)
        return ok(await sb.from('cal_pagos').insert(nuevo).select('id'))
      }
      case 'nuevo_pago':
      case 'editar_pago': {
        const campos = ['ambito', 'nombre', 'categoria', 'sucursal', 'tipo_monto', 'monto', 'moneda', 'frecuencia', 'cada_n', 'dia_mes', 'dia_semana', 'mes', 'dia_meta', 'fecha_inicio', 'fecha_fin', 'obligatorio', 'prioridad', 'desglose', 'notas']
        const row: Record<string, unknown> = {}
        for (const k of campos) if (k in b) row[k] = b[k] === '' ? null : b[k]
        if (b.accion === 'nuevo_pago') {
          if (!row.nombre) throw new Error('Falta el nombre')
          return ok(await sb.from('cal_pagos').insert(row).select('id'))
        }
        return ok(await sb.from('cal_pagos').update(row).eq('id', String(b.id)).select('id'))
      }
      case 'desactivar_pago':
        return ok(await sb.from('cal_pagos').update({ activo: false }).eq('id', String(b.id)).select('id'))

      case 'nueva_deuda':
        if (!b.nombre || !num(b.saldo_inicial) || !num(b.abono)) throw new Error('Faltan datos de la deuda')
        return ok(await sb.from('cal_deudas').insert({
          ambito: b.ambito === 'personal' ? 'personal' : 'optica', nombre: String(b.nombre), sucursal: b.sucursal ? String(b.sucursal) : null,
          saldo_inicial: num(b.saldo_inicial), abono: num(b.abono), dia_abono: Math.min(31, Math.max(1, num(b.dia_abono) || 21)),
          fecha_inicio: fechaOk(b.fecha_inicio) ? b.fecha_inicio : hoyTijuana(), meta: b.meta ? String(b.meta) : null,
        }).select('id'))
      case 'abono_extra': {
        // Abono fuera de lo programado: se registra como un vencimiento de hoy ya pagado
        const id = String(b.id)
        return ok(await sb.from('cal_ocurrencias').upsert({
          pago_key: `deuda:${id}`, fecha_vencimiento: fechaOk(b.fecha) ? b.fecha : hoyTijuana(), estado: 'pagado',
          monto_pagado: num(b.monto), fecha_pago: fechaOk(b.fecha) ? b.fecha : hoyTijuana(), notas: 'Abono extra',
        }, { onConflict: 'pago_key,fecha_vencimiento' }).select('id'))
      }
      case 'cerrar_deuda':
        return ok(await sb.from('cal_deudas').update({ activa: false }).eq('id', String(b.id)).select('id'))

      // Movimientos personales (gasto / ingreso extra)
      case 'personal': {
        const monto = num(b.monto)
        const concepto = String(b.concepto ?? '').trim().toUpperCase()
        if (!monto || !concepto) throw new Error('Falta monto o concepto')
        return ok(await sb.from('cal_personal').insert({
          tipo: b.tipo === 'ingreso' ? 'ingreso' : 'gasto', concepto: concepto.slice(0, 80), monto,
          moneda: b.moneda === 'USD' ? 'USD' : 'MXN', fecha: fechaOk(b.fecha) ? b.fecha : hoyTijuana(),
          notas: b.notas ? String(b.notas).slice(0, 300) : null,
          metodo_pago: METODOS.has(String(b.metodo_pago)) ? String(b.metodo_pago) : null,
        }).select('id'))
      }
      case 'borrar_personal':
        return ok(await sb.from('cal_personal').delete().eq('id', String(b.id)).select('id'))
      // Corregir un movimiento personal (gasto o ingreso extra)
      case 'editar_personal': {
        const row: Record<string, unknown> = {}
        if (b.concepto !== undefined) { const c = String(b.concepto).trim().toUpperCase().slice(0, 80); if (!c) throw new Error('Falta el concepto'); row.concepto = c }
        if (b.monto !== undefined) { const m = num(b.monto); if (!(m > 0)) throw new Error('El monto debe ser mayor a 0'); row.monto = m }
        if (b.fecha !== undefined) { if (!fechaOk(b.fecha)) throw new Error('Fecha no válida'); row.fecha = b.fecha }
        if (b.tipo !== undefined) row.tipo = b.tipo === 'ingreso' ? 'ingreso' : 'gasto'
        if (b.moneda !== undefined) row.moneda = b.moneda === 'USD' ? 'USD' : 'MXN'
        if (b.metodo_pago !== undefined) row.metodo_pago = METODOS.has(String(b.metodo_pago)) ? String(b.metodo_pago) : null
        if (b.notas !== undefined) row.notas = b.notas ? String(b.notas).slice(0, 300) : null
        return ok(await sb.from('cal_personal').update(row).eq('id', String(b.id)).select('id'))
      }
      // Corregir un egreso del negocio registrado en Finanzas / Pagos (nunca los de caja)
      case 'editar_gasto': {
        const row: Record<string, unknown> = {}
        if (b.concepto !== undefined) { const c = String(b.concepto).trim().toUpperCase().slice(0, 120); if (!c) throw new Error('Falta el concepto'); row.concepto = c }
        if (b.monto !== undefined) { const m = num(b.monto); if (!(m > 0)) throw new Error('El monto debe ser mayor a 0'); row.monto = m }
        if (b.fecha !== undefined) { if (!fechaOk(b.fecha)) throw new Error('Fecha no válida'); row.fecha = b.fecha }
        if (b.categoria !== undefined) row.categoria = CATS_FINANZAS.has(String(b.categoria)) ? String(b.categoria) : 'otros'
        if (b.sucursal !== undefined) row.sucursal = ['Baja Visión', '5 de Mayo', 'Plaza Laureles', 'General'].includes(String(b.sucursal)) ? String(b.sucursal) : 'General'
        if (b.metodo_pago !== undefined && METODOS.has(String(b.metodo_pago))) row.metodo_pago = String(b.metodo_pago)
        const r = await sb.from('gastos').update(row).eq('id', String(b.id)).eq('es_caja', false).select('id')
        // si viene de un pago del calendario, el monto y la fecha pagados se quedan iguales
        if (!r.error && (row.monto !== undefined || row.fecha !== undefined)) {
          await sb.from('cal_ocurrencias').update({
            ...(row.monto !== undefined ? { monto_pagado: row.monto } : {}), ...(row.fecha !== undefined ? { fecha_pago: row.fecha } : {}),
          }).eq('gasto_id', String(b.id))
        }
        return ok(r)
      }
      // Borrar un egreso del negocio; si era el pago de algo del calendario, ese vencimiento vuelve a pendiente
      case 'borrar_gasto': {
        await sb.from('cal_ocurrencias').update({ estado: null, monto_pagado: null, fecha_pago: null, metodo_pago: null, gasto_id: null })
          .eq('gasto_id', String(b.id))
        return ok(await sb.from('gastos').delete().eq('id', String(b.id)).eq('es_caja', false).select('id'))
      }

      case 'discretos': {
        const lista = Array.isArray(b.lista) ? (b.lista as unknown[]).map(x => String(x).toUpperCase()).slice(0, 50) : []
        return ok(await sb.from('cal_config').upsert({ clave: 'discretos', valor: lista }).select('clave'))
      }
      // Empezar el balance desde una fecha (de cero o con lo que hay hoy en banco + efectivo)
      // Lo que cuentas en la mano AHORA (efectivo, tarjeta, dólares). Se guarda el punto de partida de hoy
      // restando lo que ya se registró hoy, para que el balance diga exactamente lo contado en este momento.
      case 'balance_inicio': {
        const hoy = hoyTijuana()
        const [pR, dR, oR, cR] = await Promise.all([
          sb.from('cal_pagos').select('*').eq('activo', true),
          sb.from('cal_deudas').select('*').eq('activa', true),
          sb.from('cal_ocurrencias').select('*').gte('fecha_pago', hoy),
          sb.from('cal_config').select('*').eq('clave', 'tipo_cambio'),
        ])
        const tc = Number(cR.data?.[0]?.valor) || 18
        const mv = await movCuentas(sb, hoy, tc, (pR.data ?? []) as Pago[], (dR.data ?? []) as Deuda[], (oR.data ?? []) as Ocurrencia[], hoy)
        const r2 = (n: number) => Math.round(n * 100) / 100
        const valor = { fecha: hoy, efectivo: r2(num(b.efectivo) - mv.efectivo), tarjeta: r2(num(b.tarjeta) - mv.tarjeta), usd: r2(num(b.usd) - mv.usd) }
        return ok(await sb.from('cal_config').upsert({ clave: 'balance_inicio', valor }).select('clave'))
      }
      // Pasar dinero entre cuentas (depositar, retirar, cambiar dólares). El balance no cambia.
      case 'traspaso': {
        const de = String(b.de) as Cuenta, a = String(b.a) as Cuenta
        if (!CUENTAS.includes(de) || !CUENTAS.includes(a) || de === a) throw new Error('Elige dos cuentas distintas')
        const md = num(b.monto_de), ma = num(b.monto_a) || md
        if (md <= 0 || ma <= 0) throw new Error('Escribe un monto')
        return ok(await sb.from('cal_traspasos').insert({ fecha: fechaOk(b.fecha) ? b.fecha : hoyTijuana(), de, a, monto_de: md, monto_a: ma }).select('id'))
      }
      case 'tipo_cambio':
        return ok(await sb.from('cal_config').upsert({ clave: 'tipo_cambio', valor: num(b.valor) || 18 }).select('clave'))
    }
    return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
