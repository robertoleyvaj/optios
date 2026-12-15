import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, ADMIN } from '@/lib/auth-api'
import { calcularSemana, lunesDe, sumarDias } from '@/lib/asistencia/semana'

export const dynamic = 'force-dynamic'

// Pre-nómina (solo administrador). La semana va de lunes a domingo; el corte es el domingo.
// GET  ?lunes=YYYY-MM-DD  (por defecto, la semana que acaba de terminar)
// POST { lunes, usuario_id, incluir_extra?, ajustes?: [{concepto, monto}] }  → guarda los ajustes de esa semana
const fechaOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export async function GET(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
    const q = req.nextUrl.searchParams.get('lunes')
    const lunes = fechaOk(q) ? lunesDe(q) : sumarDias(lunesDe(hoy), -7)
    const sem = await calcularSemana(sb, lunes)
    const { data: aj, error } = await sb.from('nomina_semanas').select('usuario_id, incluir_extra, ajustes, estado').eq('lunes', lunes)
    return NextResponse.json({ ok: true, ...sem, enCurso: sumarDias(lunes, 6) >= hoy, ajustes: error ? [] : aj ?? [], sinTabla: !!error })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const b = await req.json() as Record<string, unknown>
    if (!fechaOk(b.lunes) || !b.usuario_id) return NextResponse.json({ ok: false, error: 'Datos incompletos' }, { status: 400 })
    const ajustes = Array.isArray(b.ajustes) ? (b.ajustes as { concepto?: unknown; monto?: unknown }[])
      .map(a => ({ concepto: String(a.concepto ?? '').slice(0, 60), monto: Math.round(Number(a.monto) * 100) / 100 }))
      .filter(a => Number.isFinite(a.monto) && a.monto !== 0).slice(0, 20) : undefined
    const sb = createAdminClient()
    const fila: Record<string, unknown> = { lunes: lunesDe(b.lunes), usuario_id: String(b.usuario_id), updated_at: new Date().toISOString() }
    if (typeof b.incluir_extra === 'boolean') fila.incluir_extra = b.incluir_extra
    if (ajustes) fila.ajustes = ajustes
    const { error } = await sb.from('nomina_semanas').upsert(fila, { onConflict: 'lunes,usuario_id' })
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
