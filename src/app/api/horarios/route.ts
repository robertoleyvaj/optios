import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, ADMIN } from '@/lib/auth-api'
import {
  CONFIG_BASE, SUCURSALES, validar, exceso, sumarDias, diaSemana,
  type Bloque, type Config, type Personal, type Ausencia,
} from '@/lib/horarios/reglas'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Horarios (Fase 1). Por ahora SOLO el administrador arma y ve.
// Cuando Monse lo empiece a usar: ARMAN = GESTION (administrador + gerente).
// Las horas extra solo las autoriza el administrador.
// ─────────────────────────────────────────────────────────────
const ARMAN = ADMIN
const fechaOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const minOk = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 1440

async function cargarConfig(sb: ReturnType<typeof createAdminClient>): Promise<Config> {
  const { data } = await sb.from('hor_config').select('clave, valor')
  const c = Object.fromEntries((data ?? []).map(r => [r.clave, r.valor]))
  return {
    jornada: c.jornada_semanal ?? CONFIG_BASE.jornada,
    maxDia: Number(c.max_dia) || CONFIG_BASE.maxDia,
    traslado: Number(c.traslado_min) || CONFIG_BASE.traslado,
    horario: c.horario_sucursales ?? CONFIG_BASE.horario,
    especiales: Array.isArray(c.dias_especiales) ? c.dias_especiales : [],
  }
}

// Vacaciones y permisos ya aprobados en OptiOS, pasados al personal del horario
async function cargarAusencias(sb: ReturnType<typeof createAdminClient>, personal: Personal[], ini: string, fin: string): Promise<Ausencia[]> {
  const porUsuario = new Map(personal.filter(p => p.usuario_id).map(p => [p.usuario_id!, p.id]))
  if (!porUsuario.size) return []
  const { data } = await sb.from('solicitudes_vacaciones').select('usuario_id, tipo, fecha_inicio, fecha_fin')
    .eq('estado', 'aprobada').lte('fecha_inicio', fin).gte('fecha_fin', ini).in('usuario_id', [...porUsuario.keys()])
  return (data ?? []).map(s => ({ personal_id: porUsuario.get(s.usuario_id)!, inicio: s.fecha_inicio, fin: s.fecha_fin, tipo: s.tipo || 'vacaciones' }))
}

export async function GET(req: NextRequest) {
  const g = await requireRol(ARMAN); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const inicio = req.nextUrl.searchParams.get('inicio')
    if (!fechaOk(inicio) || diaSemana(inicio) !== 1) return NextResponse.json({ ok: false, error: 'La catorcena empieza en lunes' }, { status: 400 })
    const fin = sumarDias(inicio, 13)
    const [cfg, perR, perioR, listR] = await Promise.all([
      cargarConfig(sb),
      sb.from('hor_personal').select('id, usuario_id, nombre, iniciales, puesto, cuenta_jornada, orden').eq('activo', true).order('orden'),
      sb.from('hor_periodos').select('*').eq('inicio', inicio).maybeSingle(),
      sb.from('hor_periodos').select('inicio, estado').order('inicio', { ascending: false }).limit(30),
    ])
    if (perR.error) return NextResponse.json({ ok: false, sinTablas: true, error: perR.error.message })
    const personal = (perR.data ?? []) as Personal[]
    const periodo = perioR.data
    let bloques: Bloque[] = []
    if (periodo) {
      const { data } = await sb.from('hor_bloques').select('*').eq('periodo_id', periodo.id).order('inicio')
      bloques = (data ?? []) as Bloque[]
    }
    const ausencias = await cargarAusencias(sb, personal, inicio, fin)
    return NextResponse.json({ ok: true, inicio, fin, config: cfg, personal, periodo, bloques, ausencias, periodos: listR.data ?? [], esAdmin: g.usuario.rol === 'administrador' })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const g = await requireRol(ARMAN); if (!g.ok) return g.res
  const esAdmin = g.usuario.rol === 'administrador'
  try {
    const sb = createAdminClient()
    const b = await req.json() as Record<string, unknown>
    const ok = (data: unknown = null) => NextResponse.json({ ok: true, data })
    const no = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

    switch (b.accion) {
      case 'crear_periodo': {
        if (!fechaOk(b.inicio) || diaSemana(b.inicio) !== 1) return no('La catorcena empieza en lunes')
        const { data, error } = await sb.from('hor_periodos').insert({ inicio: b.inicio, fin: sumarDias(b.inicio, 13), creado_por: g.usuario.id }).select('id').single()
        if (error) return no(error.message, 500)
        return ok(data)
      }

      case 'agregar': {
        const { data: per } = await sb.from('hor_periodos').select('id, inicio, fin').eq('id', String(b.periodo_id)).single()
        if (!per) return no('No existe la catorcena')
        if (!fechaOk(b.fecha) || b.fecha < per.inicio || b.fecha > per.fin) return no('La fecha no es de esta catorcena')
        const tipo = String(b.tipo)
        if (!['turno', 'comida', 'descanso', 'ausencia'].includes(tipo)) return no('Tipo no válido')
        const completo = tipo === 'descanso' || tipo === 'ausencia'
        const inicio = completo ? 0 : Number(b.inicio), fin = completo ? 1440 : Number(b.fin)
        if (!minOk(inicio) || !minOk(fin)) return no('Hora no válida')
        const [cfg, perR, blR] = await Promise.all([
          cargarConfig(sb),
          sb.from('hor_personal').select('id, usuario_id, nombre, iniciales, puesto, cuenta_jornada, orden').eq('id', String(b.personal_id)).single(),
          sb.from('hor_bloques').select('*').eq('periodo_id', per.id),
        ])
        const p = perR.data as Personal | null
        if (!p) return no('No existe esa persona')
        const todos = (blR.data ?? []) as Bloque[]
        let sucursal = tipo === 'turno' ? String(b.sucursal) : null
        if (tipo === 'turno' && !SUCURSALES.includes(sucursal!)) return no('Sucursal no válida')
        if (tipo === 'comida') sucursal = todos.find(x => x.personal_id === p.id && x.fecha === b.fecha && x.tipo === 'turno' && x.inicio <= inicio && x.fin >= fin)?.sucursal ?? null
        const nuevo = { personal_id: p.id, fecha: b.fecha, tipo: tipo as Bloque['tipo'], sucursal, inicio, fin, motivo: tipo === 'ausencia' ? String(b.motivo || 'Permiso').slice(0, 40) : null }
        const aus = await cargarAusencias(sb, [p], b.fecha, b.fecha)
        const err = validar(nuevo, todos, cfg, p.nombre, aus)
        if (err) return no(err)
        // Turno con su comida en un solo paso
        const com = tipo === 'turno' && Array.isArray(b.comida) ? b.comida.map(Number) : null
        const comida = com && minOk(com[0]) && minOk(com[1]) ? { ...nuevo, tipo: 'comida' as const, inicio: com[0], fin: com[1] } : null
        if (comida) {
          const ec = validar(comida, [...todos, { ...nuevo, id: '_t' }], cfg, p.nombre, aus)
          if (ec) return no(ec)
        }
        const ex = exceso(nuevo, comida ? [...todos, { ...comida, id: '_c' }] : todos, cfg, p.cuenta_jornada)
        const extra = ex.dia > 0 || ex.semana > 0
        const { data, error } = await sb.from('hor_bloques').insert({
          ...nuevo, periodo_id: per.id, creado_por: g.usuario.id,
          extra, extra_estado: extra ? (esAdmin ? 'autorizada' : 'pendiente') : null,
          extra_por: extra && esAdmin ? g.usuario.id : null, extra_at: extra && esAdmin ? new Date().toISOString() : null,
        }).select('*').single()
        if (error) return no(error.message, 500)
        if (comida) {
          const { error: e2 } = await sb.from('hor_bloques').insert({ ...comida, periodo_id: per.id, creado_por: g.usuario.id })
          if (e2) { await sb.from('hor_bloques').delete().eq('id', data.id); return no(e2.message, 500) }
        }
        await sb.from('hor_periodos').update({ updated_at: new Date().toISOString() }).eq('id', per.id)
        return ok(data)
      }

      // Cambiar la hora de un turno o de una comida
      case 'editar': {
        const { data: x } = await sb.from('hor_bloques').select('*').eq('id', String(b.id)).single()
        if (!x) return no('Ya no existe')
        if (x.tipo !== 'turno' && x.tipo !== 'comida') return no('Ese bloque no tiene horario')
        const inicio = Number(b.inicio), fin = Number(b.fin)
        if (!minOk(inicio) || !minOk(fin)) return no('Hora no válida')
        const [cfg, perR, blR] = await Promise.all([
          cargarConfig(sb),
          sb.from('hor_personal').select('id, usuario_id, nombre, iniciales, puesto, cuenta_jornada, orden').eq('id', x.personal_id).single(),
          sb.from('hor_bloques').select('*').eq('periodo_id', x.periodo_id),
        ])
        const p = perR.data as Personal
        const todos = ((blR.data ?? []) as Bloque[]).filter(y => y.id !== x.id)
        const n = { ...x, inicio, fin } as Bloque
        const comidas = todos.filter(y => y.personal_id === x.personal_id && y.fecha === x.fecha && y.tipo === 'comida' && y.inicio < x.fin && y.fin > x.inicio)
        const sinComidas = x.tipo === 'turno' ? todos.filter(y => !comidas.includes(y)) : todos
        const err = validar(n, sinComidas, cfg, p.nombre)
        if (err) return no(err)
        if (x.tipo === 'turno' && comidas.some(c => c.inicio < inicio || c.fin > fin)) return no('La comida quedaría fuera del turno. Mueve primero la comida.')
        const ex = exceso(n, todos, cfg, p.cuenta_jornada)
        const extra = ex.dia > 0 || ex.semana > 0
        const { error } = await sb.from('hor_bloques').update({
          inicio, fin, extra, extra_estado: extra ? (x.extra_estado === 'autorizada' || esAdmin ? 'autorizada' : 'pendiente') : null,
          ...(extra && esAdmin ? { extra_por: g.usuario.id, extra_at: new Date().toISOString() } : {}),
        }).eq('id', x.id)
        if (error) return no(error.message, 500)
        return ok()
      }

      // Quitar un bloque (si es turno, se lleva también la comida que cae dentro)
      case 'quitar': {
        const { data: x } = await sb.from('hor_bloques').select('*').eq('id', String(b.id)).single()
        if (!x) return no('Ya no existe')
        if (x.tipo === 'turno') await sb.from('hor_bloques').delete().eq('periodo_id', x.periodo_id).eq('personal_id', x.personal_id)
          .eq('fecha', x.fecha).eq('tipo', 'comida').gte('inicio', x.inicio).lte('fin', x.fin)
        const { error } = await sb.from('hor_bloques').delete().eq('id', x.id)
        if (error) return no(error.message, 500)
        return ok()
      }

      // Copiar un día completo a otro de la misma catorcena (reemplaza lo que había)
      case 'copiar_dia': {
        const { data: per } = await sb.from('hor_periodos').select('id, inicio, fin').eq('id', String(b.periodo_id)).single()
        if (!per || !fechaOk(b.de) || !fechaOk(b.a) || b.a < per.inicio || b.a > per.fin) return no('Fecha no válida')
        const { data: orig } = await sb.from('hor_bloques').select('*').eq('periodo_id', per.id).eq('fecha', b.de)
        await sb.from('hor_bloques').delete().eq('periodo_id', per.id).eq('fecha', b.a)
        const filas = (orig ?? []).map(x => ({
          periodo_id: per.id, personal_id: x.personal_id, fecha: b.a, tipo: x.tipo, sucursal: x.sucursal, inicio: x.inicio, fin: x.fin, motivo: x.motivo,
          extra: x.extra, extra_estado: x.extra ? (esAdmin ? 'autorizada' : 'pendiente') : null, creado_por: g.usuario.id,
        }))
        if (filas.length) { const { error } = await sb.from('hor_bloques').insert(filas); if (error) return no(error.message, 500) }
        return ok()
      }

      // Hora extra: solo la administración la autoriza o la rechaza
      case 'extra': {
        if (!esAdmin) return no('Solo la administración autoriza horas extra', 403)
        const { error } = await sb.from('hor_bloques').update({ extra_estado: b.ok ? 'autorizada' : 'rechazada', extra_por: g.usuario.id, extra_at: new Date().toISOString() }).eq('id', String(b.id))
        if (error) return no(error.message, 500)
        return ok()
      }

      // Ajustes (solo administrador)
      case 'config': {
        if (!esAdmin) return no('Solo la administración', 403)
        const permitidas = ['jornada_semanal', 'max_dia', 'traslado_min', 'horario_sucursales', 'dias_especiales']
        if (!permitidas.includes(String(b.clave))) return no('Ajuste no válido')
        const { error } = await sb.from('hor_config').upsert({ clave: b.clave, valor: b.valor, updated_at: new Date().toISOString() })
        if (error) return no(error.message, 500)
        return ok()
      }
      case 'personal': {
        if (!esAdmin) return no('Solo la administración', 403)
        const nombre = String(b.nombre ?? '').trim().slice(0, 40), iniciales = String(b.iniciales ?? '').trim().slice(0, 3).toUpperCase()
        if (!nombre || !iniciales) return no('Falta nombre o iniciales')
        const { error } = await sb.from('hor_personal').update({ nombre, iniciales }).eq('id', String(b.id))
        if (error) return no(error.message, 500)
        return ok()
      }
    }
    return no('Acción no válida')
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
