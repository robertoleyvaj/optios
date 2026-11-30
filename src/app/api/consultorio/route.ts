import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, TIENDA } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Pase al consultorio (desde la computadora del mostrador)
//   POST { accion: 'qr', consultaId }       → crea el pase de un solo uso (vence en 1 h 30)
//   POST { accion: 'cancelar', consultaId } → lo invalida al momento
// El pase solo abre ESA consulta para capturar pruebas. No da acceso a nada más.
// ─────────────────────────────────────────────────────────────

const DURACION_PASE_MIN = 90

export async function POST(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  try {
    const { accion, consultaId } = await req.json() as { accion?: string; consultaId?: string }
    if (!consultaId) return NextResponse.json({ ok: false, error: 'Falta la consulta' }, { status: 400 })
    const sb = createAdminClient()

    if (accion === 'qr') {
      const token = randomBytes(24).toString('base64url')
      const expira = new Date(Date.now() + DURACION_PASE_MIN * 60_000).toISOString()
      const { data, error } = await sb.from('consultas')
        .update({ token_consultorio: token, token_expira: expira, captura: 'celular', etapa: 'consultorio', actualizado_at: new Date().toISOString() })
        .eq('id', consultaId).select('id')
      if (error) throw error
      if (!data?.length) return NextResponse.json({ ok: false, error: 'No se encontró la consulta' }, { status: 404 })
      return NextResponse.json({ ok: true, token, expira })
    }

    if (accion === 'cancelar') {
      const { error } = await sb.from('consultas')
        .update({ token_consultorio: null, token_expira: null, captura: 'compu' }).eq('id', consultaId)
      if (error) throw error
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
