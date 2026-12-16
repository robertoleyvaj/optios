import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, GESTION } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// Avisos de "lentes listos" por WhatsApp (administrador y gerente).
// GET  ?ids=<orden_id,orden_id,…>  → saldo de cada venta y los avisos ya mandados
// POST { orden_id, etapa, sucursal } → anota que se mandó el aviso
export async function GET(req: NextRequest) {
  const g = await requireRol(GESTION); if (!g.ok) return g.res
  const ids = (req.nextUrl.searchParams.get('ids') ?? '').split(',').filter(x => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200)
  if (!ids.length) return NextResponse.json({ ok: true, ordenes: {} })
  const sb = createAdminClient()
  const { data: os } = await sb.from('ordenes_lab').select('id, venta_id').in('id', ids)
  const ventaIds = [...new Set((os ?? []).map(o => o.venta_id).filter(Boolean))]
  const [vR, cR] = await Promise.all([
    ventaIds.length ? sb.from('ventas').select('id, saldo, paciente_id').in('id', ventaIds) : Promise.resolve({ data: [] as { id: string; saldo: number; paciente_id: string | null }[] }),
    sb.from('seg_contactos').select('clave, nota, created_at').in('clave', ids.map(i => `lab:${i}`)).order('created_at'),
  ])
  const ventas = new Map((vR.data ?? []).map(v => [v.id, v]))
  const ordenes: Record<string, { saldo: number; paciente_id: string | null; avisos: { etapa: string; fecha: string }[] }> = {}
  for (const o of os ?? []) {
    const v = o.venta_id ? ventas.get(o.venta_id) : undefined
    ordenes[o.id] = { saldo: Number(v?.saldo ?? 0), paciente_id: v?.paciente_id ?? null,
      avisos: (cR.data ?? []).filter(c => c.clave === `lab:${o.id}`).map(c => ({ etapa: c.nota ?? '', fecha: c.created_at })) }
  }
  return NextResponse.json({ ok: true, ordenes })
}

export async function POST(req: NextRequest) {
  const g = await requireRol(GESTION); if (!g.ok) return g.res
  const b = await req.json() as Record<string, unknown>
  const id = String(b.orden_id ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false, error: 'Orden no válida' }, { status: 400 })
  const sb = createAdminClient()
  const { error } = await sb.from('seg_contactos').insert({
    clave: `lab:${id}`, tipo: 'lab', canal: 'whatsapp', resultado: 'wa', nota: String(b.etapa ?? '').slice(0, 30),
    paciente_id: b.paciente_id ? String(b.paciente_id) : null, usuario_id: g.usuario.id, usuario_nombre: g.usuario.nombre, sucursal: b.sucursal ? String(b.sucursal) : null,
  })
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
