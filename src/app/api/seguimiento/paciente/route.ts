import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, TIENDA } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// Historial de seguimiento de un paciente (llamadas, WhatsApp y mini tests) y guardar el mini test.
// GET  ?id=<paciente_id>
// POST { paciente_id, cita_id, seguimiento, av_od, av_oi, av_cerca, respuestas, resultado, sucursal }
//      → guarda el mini test y deja la cita como "atendida"
const RES = new Set(['bien', 'examen', 'garantia'])
const AV = new Set(['20/20', '20/25', '20/30', '20/40', '20/50+', 'J1', 'J2', 'J3', 'J4+', ''])

export async function GET(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ ok: false, error: 'Falta paciente' }, { status: 400 })
  const sb = createAdminClient()
  const [c, r] = await Promise.all([
    sb.from('seg_contactos').select('canal, resultado, volver_el, usuario_nombre, created_at').eq('paciente_id', id).order('created_at', { ascending: false }).limit(30),
    sb.from('seg_revisiones').select('seguimiento, av_od, av_oi, av_cerca, respuestas, resultado, usuario_nombre, created_at').eq('paciente_id', id).order('created_at', { ascending: false }).limit(20),
  ])
  return NextResponse.json({ ok: true, contactos: c.data ?? [], revisiones: r.data ?? [] })
}

export async function POST(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  try {
    const b = await req.json() as Record<string, unknown>
    const resultado = String(b.resultado ?? '')
    if (!RES.has(resultado)) return NextResponse.json({ ok: false, error: 'Resultado no válido' }, { status: 400 })
    const av = (k: string) => { const v = String(b[k] ?? ''); return AV.has(v) ? v || null : null }
    const resp = (typeof b.respuestas === 'object' && b.respuestas) ? Object.fromEntries(Object.entries(b.respuestas as Record<string, unknown>)
      .filter(([k, v]) => ['bien', 'dolor', 'borroso', 'armazon'].includes(k) && (v === 'si' || v === 'no'))) : {}
    const sb = createAdminClient()
    const citaId = b.cita_id ? String(b.cita_id) : null
    const { error } = await sb.from('seg_revisiones').insert({
      paciente_id: b.paciente_id ? String(b.paciente_id) : null, cita_id: citaId, seguimiento: Number(b.seguimiento) || null,
      av_od: av('av_od'), av_oi: av('av_oi'), av_cerca: av('av_cerca'), respuestas: resp, resultado,
      usuario_id: g.usuario.id, usuario_nombre: g.usuario.nombre, sucursal: b.sucursal ? String(b.sucursal) : null,
    })
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    if (citaId) await sb.from('citas').update({ estado: 'atendida' }).eq('id', citaId)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
