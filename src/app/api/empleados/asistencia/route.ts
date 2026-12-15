import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, esGestor, TODOS } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

const TZ = 'America/Tijuana'
const hoyTJ = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })

// Listar asistencias.
//  - Estado de hoy:  ?usuario_id=...&fecha=YYYY-MM-DD
//  - Rango (admin):  ?usuario_id=...&desde=YYYY-MM-DD&hasta=YYYY-MM-DD
export async function GET(req: NextRequest) {
  const g = await requireRol(TODOS); if (!g.ok) return g.res
  try {
    const p = req.nextUrl.searchParams
    const usuarioId = p.get('usuario_id')
    if (!usuarioId) return NextResponse.json({ ok: false, error: 'Falta usuario_id' }, { status: 400 })
    if (usuarioId !== g.usuario.id && !esGestor(g.usuario)) return NextResponse.json({ ok: false, error: 'Sin permiso' }, { status: 403 })

    const sb = createAdminClient()
    let q = sb.from('asistencias').select('*').eq('usuario_id', usuarioId)
    const fecha = p.get('fecha')
    const desde = p.get('desde')
    const hasta = p.get('hasta')
    if (fecha) q = q.eq('fecha', fecha)
    if (desde) q = q.gte('fecha', desde)
    if (hasta) q = q.lte('fecha', hasta)
    q = q.order('fecha', { ascending: false })

    const { data, error } = await q
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, asistencias: data ?? [] })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}

// Marcar. Body: { usuario_id, usuario_nombre, sucursal, tipo: 'entrada'|'comida_salida'|'comida_regreso'|'salida' }
// La hora SIEMPRE la pone el servidor (registro electrónico de jornada, LFT art. 132 fr. XXXIV).
// Cada marca se escribe una sola vez; si ya existe no se sobrescribe. Solo el administrador corrige (/api/asistencia).
const ORDEN = ['entrada', 'comida_salida', 'comida_regreso', 'salida'] as const
type Tipo = typeof ORDEN[number]
export async function POST(req: NextRequest) {
  const g = await requireRol(TODOS); if (!g.ok) return g.res
  try {
    // Candado: el registro de asistencia solo se permite desde computadora, no desde teléfono.
    const ua = req.headers.get('user-agent') || ''
    if (/Mobi|Android|iPhone|iPad|iPod|Windows Phone|BlackBerry/i.test(ua)) {
      return NextResponse.json({ ok: false, error: 'El registro de asistencia solo se permite desde la computadora de la óptica.' }, { status: 403 })
    }
    const { usuario_id, usuario_nombre, sucursal, tipo } =
      await req.json() as { usuario_id?: string; usuario_nombre?: string; sucursal?: string; tipo?: string }
    if (usuario_id && usuario_id !== g.usuario.id) {
      return NextResponse.json({ ok: false, error: 'Solo puedes registrar tu propia asistencia' }, { status: 403 })
    }
    if (!usuario_id || !ORDEN.includes(tipo as Tipo)) {
      return NextResponse.json({ ok: false, error: 'Faltan datos (usuario_id, tipo)' }, { status: 400 })
    }
    const t = tipo as Tipo
    const sb = createAdminClient()
    const fecha = hoyTJ()
    const ahora = new Date().toISOString()
    const { data: ex } = await sb.from('asistencias').select('*').eq('usuario_id', usuario_id).eq('fecha', fecha).maybeSingle()

    if (ex?.[t]) return NextResponse.json({ ok: true, asistencia: ex, yaRegistrado: true })
    // Orden lógico de las marcas
    if (t !== 'entrada' && !ex?.entrada) return NextResponse.json({ ok: false, error: 'Primero registra tu entrada' }, { status: 400 })
    if (ex?.salida) return NextResponse.json({ ok: false, error: 'Tu salida de hoy ya está registrada' }, { status: 400 })
    if (t === 'comida_regreso' && !ex?.comida_salida) return NextResponse.json({ ok: false, error: 'Primero registra tu salida a comer' }, { status: 400 })
    if (t === 'comida_salida' && ex?.comida_regreso) return NextResponse.json({ ok: false, error: 'Tu comida de hoy ya está registrada' }, { status: 400 })
    if (t === 'salida' && ex?.comida_salida && !ex?.comida_regreso) return NextResponse.json({ ok: false, error: 'Primero registra tu regreso de comer' }, { status: 400 })

    if (ex) {
      const { data, error } = await sb.from('asistencias').update({ [t]: ahora, ...(t === 'entrada' && sucursal ? { sucursal } : {}) }).eq('id', ex.id).select().single()
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
      return NextResponse.json({ ok: true, asistencia: data })
    }
    const { data, error } = await sb.from('asistencias').insert({ usuario_id, usuario_nombre, sucursal, fecha, entrada: ahora }).select().single()
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, asistencia: data })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
