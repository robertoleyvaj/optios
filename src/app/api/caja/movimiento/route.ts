import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, ADMIN } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// Corregir o borrar un ingreso/egreso manual de la caja — SOLO administrador.
// Solo toca movimientos de caja (es_caja = true); nunca los de Finanzas.
// POST { accion: 'editar' | 'borrar', tabla: 'gastos' | 'ingresos_caja', id, monto?, metodo_pago?, categoria?, notas? }
const METODOS = new Set(['efectivo', 'efectivo_usd', 'debito', 'credito', 'transferencia'])
const CATS: Record<string, Set<string>> = {
  gastos: new Set(['bono_diario', 'adelanto', 'retiro_admin', 'compras', 'otros']),
  ingresos_caja: new Set(['ajuste', 'fondo', 'entrada_pago', 'cambio', 'pago_previo', 'otros']),
}
const ETIQUETA: Record<string, string> = {
  bono_diario: 'Bono diario', adelanto: 'Adelanto sueldo', retiro_admin: 'Retiro admin', compras: 'Compras', otros: 'Otro',
  ajuste: 'Ajuste de caja', fondo: 'Fondo / entrada de efectivo', entrada_pago: 'Entrada para pago (renta…)', cambio: 'Cambio / feria', pago_previo: 'Pago de paciente (venta previa)',
}

export async function POST(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const b = await req.json() as Record<string, unknown>
    const tabla = String(b.tabla)
    if (tabla !== 'gastos' && tabla !== 'ingresos_caja') return NextResponse.json({ ok: false, error: 'Tabla no válida' }, { status: 400 })
    const id = String(b.id ?? '')
    const sb = createAdminClient()
    if (b.accion === 'borrar') {
      const { data, error } = await sb.from(tabla).delete().eq('id', id).eq('es_caja', true).select('id')
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
      if (!data?.length) return NextResponse.json({ ok: false, error: 'No se encontró el movimiento' }, { status: 404 })
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'editar') {
      const monto = Number(b.monto)
      if (!(monto > 0)) return NextResponse.json({ ok: false, error: 'Monto no válido' }, { status: 400 })
      const metodo = String(b.metodo_pago), cat = String(b.categoria)
      if (!METODOS.has(metodo)) return NextResponse.json({ ok: false, error: 'Método no válido' }, { status: 400 })
      if (!CATS[tabla].has(cat)) return NextResponse.json({ ok: false, error: 'Categoría no válida' }, { status: 400 })
      const up: Record<string, unknown> = { monto, metodo_pago: metodo, categoria: cat, concepto: ETIQUETA[cat] ?? cat, notas: b.notas ? String(b.notas).slice(0, 200) : null }
      if (tabla === 'ingresos_caja') up.cuenta_finanzas = cat === 'pago_previo'   // igual que al crearlo
      const { data, error } = await sb.from(tabla).update(up).eq('id', id).eq('es_caja', true).select('id')
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
      if (!data?.length) return NextResponse.json({ ok: false, error: 'No se encontró el movimiento' }, { status: 404 })
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json({ ok: false, error: 'Acción no válida' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
