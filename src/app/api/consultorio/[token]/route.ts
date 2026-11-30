import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { aplicarCambios, type Cambio } from '@/lib/examen/cambios'
import type { PruebasEstado } from '@/lib/examen/tipos'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Captura desde el celular con el pase del QR (sin usuario ni contraseña).
//   GET              → datos mínimos de ESA consulta (paciente, motivo, pruebas)
//   POST { cambios, terminar? } → guarda las pruebas; terminar = la manda al mostrador
// El pase vale 1 h 30. Después solo se aceptan, por 15 min, cambios capturados
// ANTES de que venciera (lo que se quedó sin internet), para que nada se pierda.
// ─────────────────────────────────────────────────────────────

const GRACIA_MS = 15 * 60_000

async function buscar(token: string) {
  if (!token || token.length < 20) return null
  const { data } = await createAdminClient().from('consultas')
    .select('id, paciente_id, atendido_por, sucursal, anamnesis, pruebas, token_expira, etapa')
    .eq('token_consultorio', token).maybeSingle()
  return data as null | {
    id: string; paciente_id: string; atendido_por: string | null; sucursal: string | null
    anamnesis: { motivos?: string[]; sintomas?: string[]; antPersonales?: string[]; antFamiliares?: string[] } | null
    pruebas: PruebasEstado | null; token_expira: string | null; etapa: string | null
  }
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  const c = await buscar(token)
  if (!c) return NextResponse.json({ ok: false, error: 'Este código ya no es válido' }, { status: 404 })
  const vencido = !c.token_expira || new Date(c.token_expira).getTime() < Date.now()
  const { data: pac } = await createAdminClient().from('pacientes')
    .select('nombre, apellido, fecha_nacimiento').eq('id', c.paciente_id).maybeSingle()
  return NextResponse.json({
    ok: true, vencido, terminada: c.etapa === 'resumen' || c.etapa === 'terminada',
    expira: c.token_expira,
    paciente: pac ? { nombre: `${pac.nombre ?? ''} ${pac.apellido ?? ''}`.trim(), fecha_nacimiento: pac.fecha_nacimiento } : null,
    optometrista: c.atendido_por, sucursal: c.sucursal,
    motivos: c.anamnesis?.motivos ?? [], sintomas: c.anamnesis?.sintomas ?? [],
    antecedentes: [...(c.anamnesis?.antPersonales ?? []), ...(c.anamnesis?.antFamiliares ?? [])],
    pruebas: c.pruebas,
  })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  try {
    const c = await buscar(token)
    if (!c) return NextResponse.json({ ok: false, error: 'Este código ya no es válido' }, { status: 404 })
    const exp = c.token_expira ? new Date(c.token_expira).getTime() : 0
    const ahora = Date.now()
    if (ahora > exp + GRACIA_MS) return NextResponse.json({ ok: false, error: 'El código venció', vencido: true }, { status: 410 })

    const body = await req.json() as { cambios?: Cambio[]; terminar?: boolean }
    let cambios = Array.isArray(body.cambios) ? body.cambios.slice(0, 200) : []
    // Pasado el tiempo, solo lo que se capturó antes de vencer
    if (ahora > exp) cambios = cambios.filter(x => x.at && new Date(x.at).getTime() <= exp)

    const pruebas = aplicarCambios(c.pruebas, cambios)
    const upd: Record<string, unknown> = { pruebas, actualizado_at: new Date().toISOString() }
    if (body.terminar) { upd.etapa = 'resumen'; upd.token_expira = new Date().toISOString() }

    const { data, error } = await createAdminClient().from('consultas').update(upd).eq('id', c.id).select('id')
    if (error) throw error
    if (!data?.length) throw new Error('No se guardó')
    return NextResponse.json({ ok: true, guardados: cambios.length, pruebas })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
