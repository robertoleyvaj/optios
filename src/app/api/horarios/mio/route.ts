import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, TODOS } from '@/lib/auth-api'
import { diaSemana, sumarDias, jornadaMax, CONFIG_BASE } from '@/lib/horarios/reglas'

export const dynamic = 'force-dynamic'

// "Mi horario": la catorcena de una persona.
// - Administrador: puede ver la de cualquiera (vista previa), aunque esté en borrador.
// - Los demás: solo la suya y solo si la catorcena ya está PUBLICADA (por ahora ninguna lo está).
const fechaOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export async function GET(req: NextRequest) {
  const g = await requireRol(TODOS); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const esAdmin = g.usuario.rol === 'administrador'
    const sp = req.nextUrl.searchParams
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })

    const { data: personal, error } = await sb.from('hor_personal').select('id, usuario_id, nombre, iniciales, puesto, cuenta_jornada, orden').eq('activo', true).order('orden')
    if (error) return NextResponse.json({ ok: false, error: 'Horarios todavía no está listo' })
    const yo = esAdmin
      ? (personal ?? []).find(p => p.id === sp.get('personal_id')) ?? (personal ?? [])[0]
      : (personal ?? []).find(p => p.usuario_id === g.usuario.id)
    if (!yo) return NextResponse.json({ ok: true, sinHorario: true, personal: esAdmin ? personal : [] })

    // Catorcena: la pedida, o la que contiene hoy, o la siguiente, o la última
    let q = sb.from('hor_periodos').select('id, inicio, fin, estado')
    if (!esAdmin) q = q.eq('estado', 'publicado')
    const { data: periodos } = await q.order('inicio')
    const lista = periodos ?? []
    const pedida = sp.get('inicio')
    const per = fechaOk(pedida) && diaSemana(pedida) === 1
      ? lista.find(p => p.inicio === pedida)
      : lista.find(p => p.inicio <= hoy && p.fin >= hoy) ?? lista.find(p => p.inicio > hoy) ?? lista[lista.length - 1]
    if (!per) return NextResponse.json({ ok: true, sinHorario: true, yo, personal: esAdmin ? personal : [], inicio: pedida ?? null })

    const { data: bl } = await sb.from('hor_bloques').select('personal_id, fecha, tipo, sucursal, inicio, fin, motivo').eq('periodo_id', per.id).order('inicio')
    const todos = bl ?? []
    const { data: jc } = await sb.from('hor_config').select('valor').eq('clave', 'jornada_semanal').maybeSingle()
    const jornada = jornadaMax({ ...CONFIG_BASE, jornada: (jc?.valor as Record<string, number>) ?? CONFIG_BASE.jornada }, per.inicio)
    const nombres = new Map((personal ?? []).map(p => [p.id, { nombre: p.nombre, iniciales: p.iniciales }]))
    return NextResponse.json({
      ok: true, hoy, yo, jornada, esAdmin, personal: esAdmin ? personal : [],
      periodo: per, anterior: lista.filter(p => p.inicio < per.inicio).pop()?.inicio ?? null, siguiente: lista.find(p => p.inicio > per.inicio)?.inicio ?? null,
      mios: todos.filter(b => b.personal_id === yo.id),
      // De los demás solo los turnos (para "hoy coincides con…"), sin comidas ni ausencias
      otros: todos.filter(b => b.personal_id !== yo.id && b.tipo === 'turno').map(b => ({ ...nombres.get(b.personal_id), fecha: b.fecha, sucursal: b.sucursal, inicio: b.inicio, fin: b.fin })),
      dias: Array.from({ length: 14 }, (_, i) => sumarDias(per.inicio, i)),
    })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
