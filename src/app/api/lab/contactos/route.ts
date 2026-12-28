import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, TIENDA, GESTION } from '@/lib/auth-api'
import { hoyLocal } from '@/lib/fecha'
import type { EventoLab, InfoOrdenLab } from '@/lib/lab-contactos'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Laboratorio · contacto con el paciente (tienda: admin, gerente, vendedor)
//   GET  ?ids=<uuid,…>  → por orden: saldo de la venta, visita programada y eventos
//                          (historial de la orden + avisos de WhatsApp de Seguimiento)
//   POST { orden_id, tipo: 'contacto' | 'nota' | 'whatsapp', resultado?, fecha_visita?, notas?, etapa? }
//        contacto: resultado = visita | avisado | sin_respuesta | tel_incorrecto
//        whatsapp: solo administrador y gerente
// La vendedora solo puede ver y registrar órdenes de su sucursal.
// ─────────────────────────────────────────────────────────────

const UUID = /^[0-9a-f-]{36}$/i
const RESULTADOS = new Set(['visita', 'avisado', 'sin_respuesta', 'tel_incorrecto'])

export async function GET(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  const u = g.usuario
  const ids = (req.nextUrl.searchParams.get('ids') ?? '').split(',').filter(x => UUID.test(x)).slice(0, 300)
  if (!ids.length) return NextResponse.json({ ok: true, ordenes: {} })
  const sb = createAdminClient()

  let qo = sb.from('ordenes_lab').select('id, venta_id, folio_venta, sucursal, visita_programada').in('id', ids)
  if (u.rol === 'vendedor' && u.sucursal) qo = qo.eq('sucursal', u.sucursal)
  const r1 = await qo
  let os = r1.data
  if (r1.error) {   // sin la columna visita_programada (SQL pendiente): seguir sin ella
    let q2 = sb.from('ordenes_lab').select('id, venta_id, folio_venta, sucursal').in('id', ids)
    if (u.rol === 'vendedor' && u.sucursal) q2 = q2.eq('sucursal', u.sucursal)
    const r2 = await q2
    os = (r2.data ?? []).map(o => ({ ...o, visita_programada: null }))
  }
  const lista = os ?? []
  const permitidos = lista.map(o => o.id as string)
  if (!permitidos.length) return NextResponse.json({ ok: true, ordenes: {} })

  const ventaIds = [...new Set(lista.map(o => o.venta_id).filter(Boolean))] as string[]
  const folios = [...new Set(lista.filter(o => !o.venta_id && o.folio_venta).map(o => o.folio_venta))] as string[]
  const [vId, vFolio, hR, sR] = await Promise.all([
    ventaIds.length ? sb.from('ventas').select('id, folio, saldo').in('id', ventaIds) : Promise.resolve({ data: [] as { id: string; folio: string; saldo: number }[] }),
    folios.length ? sb.from('ventas').select('id, folio, saldo').in('folio', folios) : Promise.resolve({ data: [] as { id: string; folio: string; saldo: number }[] }),
    sb.from('ordenes_lab_historial').select('orden_id, created_at, evento, canal, resultado, notas, registrado_por, estado_antes, estado_despues')
      .in('orden_id', permitidos).order('created_at'),
    sb.from('seg_contactos').select('clave, nota, created_at, usuario_nombre').in('clave', permitidos.map(i => `lab:${i}`)).order('created_at'),
  ])
  const porId = new Map((vId.data ?? []).map(v => [v.id, v]))
  const porFolio = new Map((vFolio.data ?? []).map(v => [v.folio, v]))

  const ordenes: Record<string, InfoOrdenLab> = {}
  for (const o of lista) {
    const v = (o.venta_id && porId.get(o.venta_id)) || (o.folio_venta && porFolio.get(o.folio_venta)) || null
    const eventos: EventoLab[] = []
    for (const h of hR.data ?? []) {
      if (h.orden_id !== o.id) continue
      // Cambios de laboratorio (nombre del lab): confidenciales, solo el administrador
      if (h.evento === 'laboratorio' && u.rol !== 'administrador') continue
      eventos.push({
        fecha: h.created_at, tipo: (h.evento as EventoLab['tipo']) ?? 'nota', canal: h.canal, resultado: h.resultado,
        notas: h.notas, quien: h.registrado_por, estadoAntes: h.estado_antes, estadoDespues: h.estado_despues,
      })
    }
    for (const s of sR.data ?? []) {
      if (s.clave !== `lab:${o.id}`) continue
      // Avisos de WhatsApp anteriores (se guardaban solo en Seguimiento). Evita duplicar los
      // que ya quedaron también en el historial de la orden.
      const dup = eventos.some(e => e.canal === 'whatsapp' && Math.abs(new Date(e.fecha).getTime() - new Date(s.created_at).getTime()) < 120000)
      if (!dup) eventos.push({ fecha: s.created_at, tipo: 'whatsapp', canal: 'whatsapp', resultado: 'avisado', notas: null, quien: s.usuario_nombre })
    }
    eventos.sort((a, b) => a.fecha.localeCompare(b.fecha))
    ordenes[o.id] = {
      saldo: Number(v?.saldo ?? 0), ventaId: v?.id ?? (o.venta_id as string | null) ?? null,
      folioVenta: v?.folio ?? (o.folio_venta as string | null) ?? null,
      visita: (o.visita_programada as string | null) ?? null, eventos,
    }
  }
  return NextResponse.json({ ok: true, ordenes })
}

export async function POST(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  const u = g.usuario
  const b = await req.json().catch(() => ({})) as Record<string, unknown>
  const id = String(b.orden_id ?? '')
  if (!UUID.test(id)) return NextResponse.json({ ok: false, error: 'Orden no válida' }, { status: 400 })
  const tipo = String(b.tipo ?? '')
  const notas = String(b.notas ?? '').trim().slice(0, 500) || null

  const sb = createAdminClient()
  const { data: orden } = await sb.from('ordenes_lab').select('id, sucursal, estado, paciente_id').eq('id', id).maybeSingle()
  if (!orden) return NextResponse.json({ ok: false, error: 'No se encontró la orden' }, { status: 404 })
  if (u.rol === 'vendedor' && u.sucursal && orden.sucursal !== u.sucursal) return NextResponse.json({ ok: false, error: 'Sin permiso' }, { status: 403 })

  const base = { orden_id: id, registrado_por: u.nombre, sucursal: orden.sucursal }

  if (tipo === 'nota') {
    if (!notas) return NextResponse.json({ ok: false, error: 'Escriba la observación' }, { status: 400 })
    const { error } = await sb.from('ordenes_lab_historial').insert({ ...base, evento: 'nota', notas })
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (tipo === 'whatsapp') {
    if (!GESTION.includes(u.rol)) return NextResponse.json({ ok: false, error: 'Sin permiso' }, { status: 403 })
    const [h, s] = await Promise.all([
      sb.from('ordenes_lab_historial').insert({ ...base, evento: 'contacto', canal: 'whatsapp', resultado: 'avisado', notas }),
      sb.from('seg_contactos').insert({
        clave: `lab:${id}`, tipo: 'lab', canal: 'whatsapp', resultado: 'wa', nota: String(b.etapa ?? '').slice(0, 30),
        paciente_id: orden.paciente_id ?? null, usuario_id: u.id, usuario_nombre: u.nombre, sucursal: orden.sucursal,
      }),
    ])
    if (h.error && s.error) return NextResponse.json({ ok: false, error: h.error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (tipo === 'contacto') {
    const resultado = String(b.resultado ?? '')
    if (!RESULTADOS.has(resultado)) return NextResponse.json({ ok: false, error: 'Resultado no válido' }, { status: 400 })
    let visita: string | null = null
    if (resultado === 'visita') {
      visita = String(b.fecha_visita ?? '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(visita) || visita < hoyLocal()) return NextResponse.json({ ok: false, error: 'La fecha de visita debe ser hoy o posterior' }, { status: 400 })
    }
    const { error } = await sb.from('ordenes_lab_historial').insert({ ...base, evento: 'contacto', canal: 'llamada', resultado, notas: notas ?? (visita ? `Visita programada: ${visita}` : null) })
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    const up = await sb.from('ordenes_lab').update({ visita_programada: visita }).eq('id', id)
    if (up.error && resultado === 'visita') return NextResponse.json({ ok: false, error: 'Falta correr el SQL laboratorio_1_contactos.sql' }, { status: 500 })
    return NextResponse.json({ ok: true, visita })
  }

  return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 })
}
