// Cambio al cobrar en efectivo.
//  · En pesos: solo se calcula para la vendedora; a la venta y a caja entra lo cobrado (no lo recibido).
//  · En dólares con cambio en pesos: el pago guarda los dólares que entraron (caja de dólares) y aquí
//    se anota la salida del cambio en pesos del cajón (es_caja = true: nunca toca Finanzas).
import { createClient } from '@/lib/supabase/client'
import { hoyLocal } from '@/lib/fecha'

/** Cambio en pesos. aCobrar en pesos; recibido en la moneda indicada. Negativo = falta dinero. */
export function cambioEnPesos(aCobrarPesos: number, recibido: number, moneda: 'MXN' | 'USD', tc: number | null): number {
  if (!(recibido > 0)) return 0
  const recibidoPesos = moneda === 'USD' ? recibido * (tc ?? 0) : recibido
  return Math.round((recibidoPesos - aCobrarPesos) * 100) / 100
}

/** Botones rápidos de "Recibido" según lo que se cobra. */
export function sugerenciasRecibido(aCobrar: number, moneda: 'MXN' | 'USD'): number[] {
  if (!(aCobrar > 0)) return []
  const billetes = moneda === 'USD' ? [20, 50, 100] : [100, 200, 500, 1000]
  const out = new Set<number>()
  for (const b of billetes) { const v = Math.ceil(aCobrar / b) * b; if (v > aCobrar) out.add(v) }
  return [...out].sort((a, b) => a - b).slice(0, 3)
}

/** Anota en caja la salida del cambio en pesos de un pago en dólares. */
export async function registrarCambioEnCaja(p: { monto: number; sucursal: string; folio: string }): Promise<string | null> {
  if (!(p.monto > 0)) return null
  const sb = createClient()
  const base = {
    fecha: hoyLocal(), concepto: 'CAMBIO DADO', monto: Math.round(p.monto * 100) / 100, metodo_pago: 'efectivo',
    sucursal: p.sucursal, es_caja: true, notas: `Cambio en pesos de un pago en dólares · ${p.folio}`,
  }
  let { error } = await sb.from('gastos').insert({ ...base, categoria: 'cambio' })
  if (error) ({ error } = await sb.from('gastos').insert({ ...base, categoria: 'otros' }))
  return error ? error.message : null
}
