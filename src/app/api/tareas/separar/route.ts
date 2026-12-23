import { NextRequest, NextResponse } from 'next/server'
import { createEcommClient } from '@/lib/supabase/ecomm'
import { requireRol, TIENDA } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Tareas "Separe de exhibición": armazones vendidos en línea (Verly / GON) que la
// sucursal donde estaba la pieza debe quitar de exhibición.
//   GET  ?sucursal=Plaza Laureles → pendientes de esa sucursal
//        (admin y gerente sin sucursal: todas, incluida bodega)
//   POST { id }                   → la marca como hecha (quién y cuándo)
// A la vendedora solo se le manda el armazón (marca, modelo, color, SKU, medidas),
// nunca el pedido, la tienda ni el precio.
// ─────────────────────────────────────────────────────────────

const UBIC: Record<string, string> = { 'Baja Visión': 'baja', '5 de Mayo': 'mayo', 'Plaza Laureles': 'plaza' }

export async function GET(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  const u = g.usuario
  const suc = req.nextUrl.searchParams.get('sucursal') ?? ''
  const gestion = u.rol === 'administrador' || u.rol === 'gerente'
  const ubic = UBIC[suc] ?? (u.rol === 'vendedor' ? UBIC[u.sucursal] : undefined)
  if (!ubic && !gestion) return NextResponse.json({ ok: true, tareas: [] })
  try {
    const sb = createEcommClient()
    let q = sb.from('separar_armazon')
      .select('id, created_at, sku, marca, modelo, nombre, color, medidas, ubicacion')
      .is('hecho_at', null).order('created_at', { ascending: true }).limit(50)
    if (ubic) q = q.eq('ubicacion', ubic)
    const { data, error } = await q
    if (error) return NextResponse.json({ ok: true, tareas: [], sinTabla: true })
    return NextResponse.json({ ok: true, tareas: data ?? [] })
  } catch {
    return NextResponse.json({ ok: true, tareas: [] })
  }
}

export async function POST(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  const b = await req.json().catch(() => ({})) as { id?: number }
  const id = Number(b.id)
  if (!id) return NextResponse.json({ ok: false, error: 'Tarea no válida' }, { status: 400 })
  try {
    const sb = createEcommClient()
    const { error } = await sb.from('separar_armazon')
      .update({ hecho_at: new Date().toISOString(), hecho_por: g.usuario.nombre })
      .eq('id', id).is('hecho_at', null)
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
