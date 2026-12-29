// Abono a una venta desde fuera de Ventas (p. ej. al entregar en Laboratorio).
// Replica exactamente lo que hace Ventas → Registrar abono, para que Caja, Finanzas
// y Reportes lean lo mismo:
//   1. ventas.saldo = saldo − monto en pesos
//   2. pagos_venta  (monto en pesos; en dólares guarda moneda USD, monto_origen y tipo_cambio)
//   3. comisión de terminal en gastos si fue débito o crédito
import { createClient } from '@/lib/supabase/client'
import { registrarComisionTerminal } from '@/lib/comisiones'

export type FormaPagoAbono = 'efectivo' | 'usd' | 'debito' | 'credito' | 'transferencia'

export const FORMAS_PAGO_ABONO: { key: FormaPagoAbono; label: string }[] = [
  { key: 'efectivo',      label: 'Efectivo (pesos)' },
  { key: 'usd',           label: 'Efectivo (dólares)' },
  { key: 'debito',        label: 'Tarjeta de débito' },
  { key: 'credito',       label: 'Tarjeta de crédito' },
  { key: 'transferencia', label: 'Transferencia' },
]

export type VentaParaAbono = { id: string; folio: string; cliente: string; sucursal: string; saldo: number }

/** Lee la venta con su saldo actual (fuente de verdad: ventas.saldo). */
export async function leerVentaParaAbono(ventaId: string | null, folio: string | null): Promise<VentaParaAbono | null> {
  const sb = createClient()
  const sel = 'id, folio, paciente_nombre, sucursal, saldo'
  const r = ventaId
    ? await sb.from('ventas').select(sel).eq('id', ventaId).maybeSingle()
    : folio ? await sb.from('ventas').select(sel).eq('folio', folio).maybeSingle() : { data: null }
  const v = r.data as { id: string; folio: string; paciente_nombre: string | null; sucursal: string | null; saldo: number | null } | null
  if (!v) return null
  return { id: v.id, folio: v.folio, cliente: v.paciente_nombre ?? '', sucursal: v.sucursal ?? '', saldo: Number(v.saldo ?? 0) }
}

/** Monto en pesos que se aplicará al saldo. En dólares: USD × tipo de cambio, redondeado;
 *  si cae dentro de la tolerancia del saldo (arriba o abajo) se liquida exacto. */
export function montoEnPesos(entrada: number, forma: FormaPagoAbono, tc: number | null, saldo: number): number {
  const esUSD = forma === 'usd'
  let monto = esUSD ? Math.round(entrada * (tc ?? 0)) : entrada
  const tolerancia = esUSD ? Math.max(tc ?? 0, 20) : 1
  if (Math.abs(monto - saldo) <= tolerancia) monto = saldo
  return monto
}

export async function registrarAbonoVenta(p: {
  venta: VentaParaAbono
  entrada: number              // lo que se capturó (pesos, o dólares si forma = 'usd')
  forma: FormaPagoAbono
  tc: number | null            // tipo de cambio (obligatorio en dólares)
  sucursalPago: string         // donde está trabajando hoy el usuario
  usuarioNombre: string
  usuarioId: string | null
  recibidoUsd?: number         // dólares que entregó el paciente (si dio de más y se le regresa cambio en pesos)
}): Promise<{ ok: true; nuevoSaldo: number; monto: number } | { ok: false; error: string }> {
  const { venta, entrada, forma, tc } = p
  if (!(entrada > 0)) return { ok: false, error: 'Capture un monto válido.' }
  const esUSD = forma === 'usd'
  if (esUSD && !(tc && tc > 0)) return { ok: false, error: 'No hay tipo de cambio configurado (Ajustes → Pagos).' }

  // Saldo fresco para no cobrar de más si alguien abonó en otra pantalla
  const fresca = await leerVentaParaAbono(venta.id, venta.folio)
  if (!fresca) return { ok: false, error: 'No se encontró la venta.' }
  const saldoActual = fresca.saldo
  const monto = montoEnPesos(entrada, forma, tc, saldoActual)
  if (monto > saldoActual) return { ok: false, error: `El monto ($${monto.toLocaleString('es-MX')}) supera el saldo pendiente ($${saldoActual.toLocaleString('es-MX')}).` }

  const nuevoSaldo = Math.round((saldoActual - monto) * 100) / 100
  const metodo = esUSD ? 'efectivo' : forma
  const sb = createClient()

  const { error: errVenta } = await sb.from('ventas').update({ saldo: nuevoSaldo }).eq('id', fresca.id)
  if (errVenta) return { ok: false, error: `Error al actualizar la venta: ${errVenta.message}` }

  const { error: errPago } = await sb.from('pagos_venta').insert({
    venta_id:       fresca.id,
    folio_venta:    fresca.folio,
    paciente:       fresca.cliente,
    monto,
    metodo_pago:    metodo,
    tipo:           nuevoSaldo === 0 ? 'liquidacion' : 'abono',
    sucursal:       p.sucursalPago,
    registrado_por: p.usuarioNombre,
    usuario_id:     p.usuarioId,
    moneda:         esUSD ? 'USD' : 'MXN',
    monto_origen:   esUSD ? (p.recibidoUsd && p.recibidoUsd > entrada ? p.recibidoUsd : entrada) : null,
    tipo_cambio:    esUSD ? tc : null,
  })
  if (errPago) {
    // Regresar el saldo para no dejar la venta descuadrada
    await sb.from('ventas').update({ saldo: saldoActual }).eq('id', fresca.id)
    return { ok: false, error: `Error al registrar el pago: ${errPago.message}` }
  }

  await registrarComisionTerminal({ metodoPago: metodo, monto, folio: fresca.folio, sucursal: fresca.sucursal })
  return { ok: true, nuevoSaldo, monto }
}
