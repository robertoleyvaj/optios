import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, ADMIN } from '@/lib/auth-api'
import { tjAISO } from '@/lib/asistencia/reglas'
import { calcularSemana } from '@/lib/asistencia/semana'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Asistencia de la semana (solo administrador) y corrección de marcas con bitácora.
// GET  ?lunes=YYYY-MM-DD
// POST { usuario_id, fecha, campo, hora: 'HH:MM' | '', motivo }   campo: entrada|comida_salida|comida_regreso|salida|incidencia
// ─────────────────────────────────────────────────────────────
const fechaOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const CAMPOS = ['entrada', 'comida_salida', 'comida_regreso', 'salida', 'incidencia']

export async function GET(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const r = await calcularSemana(sb, req.nextUrl.searchParams.get('lunes'))
    return NextResponse.json({ ok: true, ...r })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const b = await req.json() as Record<string, unknown>
    const usuario_id = String(b.usuario_id ?? ''), fecha = b.fecha, campo = String(b.campo ?? ''), motivo = String(b.motivo ?? '').trim()
    if (!usuario_id || !fechaOk(fecha) || !CAMPOS.includes(campo)) return NextResponse.json({ ok: false, error: 'Datos incompletos' }, { status: 400 })
    if (motivo.length < 3) return NextResponse.json({ ok: false, error: 'Escribe el motivo de la corrección' }, { status: 400 })
    const sb = createAdminClient()
    let nuevo: string | null
    if (campo === 'incidencia') nuevo = String(b.hora ?? '').trim().slice(0, 60) || null
    else {
      const h = String(b.hora ?? '')
      if (h && !/^\d{2}:\d{2}$/.test(h)) return NextResponse.json({ ok: false, error: 'Hora no válida' }, { status: 400 })
      nuevo = h ? tjAISO(fecha, h) : null
    }
    const { data: u } = await sb.from('usuarios').select('nombre, sucursal').eq('id', usuario_id).single()
    const { data: ex } = await sb.from('asistencias').select('*').eq('usuario_id', usuario_id).eq('fecha', fecha).maybeSingle()
    const anterior = ex ? (ex as Record<string, unknown>)[campo] as string | null : null
    let asistenciaId = ex?.id as string | undefined
    if (ex) {
      const { error } = await sb.from('asistencias').update({ [campo]: nuevo }).eq('id', ex.id)
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    } else {
      const { data, error } = await sb.from('asistencias').insert({ usuario_id, usuario_nombre: u?.nombre ?? null, sucursal: u?.sucursal ?? null, fecha, [campo]: nuevo }).select('id').single()
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
      asistenciaId = data.id
    }
    const { error: e2 } = await sb.from('asistencia_correcciones').insert({
      asistencia_id: asistenciaId ?? null, usuario_id, fecha, campo, valor_anterior: anterior, valor_nuevo: nuevo, motivo: motivo.slice(0, 300),
      corregido_por: g.usuario.id, corregido_por_nombre: g.usuario.nombre,
    })
    if (e2) return NextResponse.json({ ok: false, error: e2.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
