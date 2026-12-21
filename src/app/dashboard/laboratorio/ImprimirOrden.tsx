'use client'
// Hoja de orden de laboratorio (impresión) y lectura de filas de ordenes_lab.
// Se usa en Laboratorio y en Ventas (reimprimir la hoja desde la venta).
import React from 'react'
import { Printer, X } from 'lucide-react'
import { SUCURSAL_CONFIG } from '@/lib/sucursales'
import { createClient } from '@/lib/supabase/client'
import type { EstadoOrden, OrdenLab } from './tipos'

// ── Helper: mapea fila de Supabase → OrdenLab ────────────────
// Columnas de ordenes_lab SIN datos confidenciales (laboratorio y costos).
// Es lo que se pide a la base para cualquier usuario que no sea administrador ni repartidor.
export const COLUMNAS_ORDEN_PUBLICAS =
  'id, folio, folio_venta, venta_id, paciente_id, paciente, telefono, sucursal, tipo_mica, armazon, descripcion_armazon, ' +
  'od, oi, add_graduacion, dp, altura, tratamiento, color_tratamiento, urgente, fecha_ingreso, fecha_promesa, fecha_entrega, ' +
  'fecha_envio_lab, fecha_recogida_lab, estado, precio_cliente, anticipo, notas, creado_por, verificado, verificado_por, ' +
  'fecha_verificacion, notas_verificacion, motivo_retraso, folio_origen, es_garantia, motivo_problema, archivado, recogido_at'

export function esUrgente(o: { urgente: boolean; estado: string; fechaPromesa: string }) {
  if (o.estado === 'listo' || o.estado === 'entregado') return false
  if (o.urgente) return true
  if (!o.fechaPromesa) return false
  const manana = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
  return o.fechaPromesa <= manana   // YYYY-MM-DD: hoy, mañana o vencido
}

export function rowToOrden(r: Record<string, unknown>, idx: number): OrdenLab {
  return {
    id: idx + 1,
    supabaseId: r.id as string,
    folio: r.folio as string,
    folioVenta: (r.folio_venta as string) ?? '',
    ventaId: (r.venta_id as string) ?? '',
    pacienteId: (r.paciente_id as string) ?? '',
    paciente: r.paciente as string,
    telefono: (r.telefono as string) ?? '',
    sucursal: r.sucursal as string,
    laboratorio: (r.laboratorio as string) ?? '',
    tipoMica: (r.tipo_mica as string) ?? '',
    armazon: (r.armazon as 'propio' | 'comprado') ?? 'comprado',
    descripcionArmazon: (r.descripcion_armazon as string) ?? '',
    od: (r.od as string) ?? '',
    oi: (r.oi as string) ?? '',
    add: (r.add_graduacion as string) ?? '',
    dp: (r.dp as string) ?? '',
    altura: (r.altura as string) ?? '',
    tratamiento: (r.tratamiento as string) ?? '',
    colorTratamiento: (r.color_tratamiento as string) ?? '',
    urgente: (r.urgente as boolean) ?? false,
    fechaIngreso: (r.fecha_ingreso as string) ?? '',
    fechaPromesa: (r.fecha_promesa as string) ?? '',
    fechaEntrega: (r.fecha_entrega as string) ?? '',
    fechaEnvioLab: (r.fecha_envio_lab as string) ?? '',
    fechaRecogidaLab: (r.fecha_recogida_lab as string) ?? '',
    pagadoLab: (r.pagado_lab as boolean) ?? false,
    fechaPagoLab: (r.fecha_pago_lab as string) ?? '',
    metodoPagoLab: (r.metodo_pago_lab as 'transferencia' | 'efectivo' | '') ?? '',
    estado: (r.estado as EstadoOrden) ?? 'recibido',
    costoLab: Number(r.costo_lab) ?? 0,
    precioCliente: Number(r.precio_cliente) ?? 0,
    anticipo: Number(r.anticipo) ?? 0,
    notas: (r.notas as string) ?? '',
    creadoPor: (r.creado_por as string) ?? '',
    verificado: (r.verificado as boolean) ?? false,
    verificadoPor: (r.verificado_por as string) ?? '',
    fechaVerificacion: (r.fecha_verificacion as string) ?? '',
    notasVerificacion: (r.notas_verificacion as string) ?? '',
    motivoRetraso: (r.motivo_retraso as string) ?? '',
    folioOrigen:    (r.folio_origen as string) ?? '',
    esGarantia:     (r.es_garantia as boolean) ?? false,
    motivoProblema: (r.motivo_problema as string) ?? '',
    archivado:      (r.archivado as boolean) ?? false,
    recogidoAt:     (r.recogido_at as string) ?? '',
    visitaProgramada: (r.visita_programada as string) ?? '',
  }
}


const TRATAMIENTO_LABEL: Record<string, string> = {
  ninguno:      '',
  tinte:        'Tinte',
  fotocromatico:'Fotocromático',
  polarizado:   'Polarizado',
}

function parseGrad(grad: string) {
  // Soporta "esf cil eje", "esf / cil / eje°", o "esf/cil/eje"
  const parts = grad.trim().split(/\s*\/\s*|\s+/).map(p => p.replace(/°$/, '').trim()).filter(p => p && p !== '/')
  return { esf: parts[0] || '—', cil: parts[1] || '—', eje: parts[2] || '—' }
}

export function PrintModal({ orden, onClose }: { orden: OrdenLab; onClose: () => void }) {
  const fecha = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
  // Si es un código conocido (orden manual) se traduce; si es texto libre
  // (orden generada desde una venta: nombres de filtros), se muestra tal cual.
  const tratLabel = TRATAMIENTO_LABEL[orden.tratamiento] ?? orden.tratamiento
  const tratFull  = tratLabel
    ? (orden.colorTratamiento ? `${tratLabel} ${orden.colorTratamiento}` : tratLabel)
    : ''

  const handlePrint = async () => {
    const od = parseGrad(orden.od)
    const oi = parseGrad(orden.oi)

    // ── Adición y armazón: si la orden no los guardó, se leen EN VIVO de la
    //    venta (armazón) y del expediente del paciente (adición). Así funciona
    //    igual para órdenes viejas y nuevas.
    let addLive = orden.add
    let armazonLive = orden.descripcionArmazon
    if ((!addLive || !armazonLive) && orden.ventaId) {
      const sb = createClient()
      const { data: v } = await sb.from('ventas').select('paciente_id').eq('id', orden.ventaId).maybeSingle()
      if (!addLive && v?.paciente_id) {
        const { data: r } = await sb.from('recetas').select('od_add, oi_add')
          .eq('paciente_id', v.paciente_id as string).order('fecha', { ascending: false }).limit(1).maybeSingle()
        const addRec = (r?.od_add as string) || (r?.oi_add as string) || ''
        if (addRec) addLive = addRec
      }
      if (!armazonLive) {
        const { data: items } = await sb.from('ventas_items').select('nombre, sku').eq('venta_id', orden.ventaId)
        try {
          const j = await fetch('/api/ecomm/armazones', { cache: 'no-store' }).then(x => x.json())
          const armzSkus = new Set((j.armazones ?? []).map((a: { sku: string }) => a.sku))
          const it = (items ?? []).find((i: { sku: string }) => armzSkus.has(i.sku))
          if (it) armazonLive = (it.nombre as string).replace(/\s*·\s*#.*$/, '')
        } catch { /* si falla, se queda como estaba */ }
      }
    }

    // Filas opcionales de la tabla de graduación
    const alturaRow = orden.altura ? `<tr><td class="lbl">Alt.</td><td class="val" colspan="3">${orden.altura} mm</td><td></td></tr>` : ''
    const dpRow     = `<tr><td class="lbl">D.P.</td><td class="val" colspan="3">${orden.dp} mm</td><td></td></tr>`

    const armazonStr = armazonLive
      ? `${armazonLive} · ${orden.armazon === 'propio' ? 'del cliente' : 'comprado'}`
      : (orden.armazon === 'propio' ? 'Armazón del cliente' : '—')

    const notasHtml = orden.notas
      ? `<div style="border-top:1px dashed #ccc;padding:8px 0;font-size:13px;color:#333"><b>Obs:</b> ${orden.notas}</div>`
      : ''

    const garantiaHtml = orden.esGarantia
      ? `<div style="background:#7C3AED;color:#fff;text-align:center;font-size:18px;font-weight:900;letter-spacing:3px;padding:8px 0;margin-bottom:10px;border-radius:4px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">🔄 GARANTÍA</div>`
      : ''

    const motivoHtml = orden.esGarantia && orden.motivoProblema
      ? `<div style="border-top:1px dashed #ccc;margin-top:10px;padding-top:8px;font-size:13px;color:#333">
           <b>Motivo de reposición:</b> ${orden.motivoProblema}
           ${orden.folioOrigen ? `<br/><span style="color:#888">Orden original: ${orden.folioOrigen}</span>` : ''}
         </div>`
      : ''

    const win = window.open('', '_blank', 'width=420,height=640')
    if (!win) return
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8">
<title>${orden.folio}</title>
<style>
  @page { size: 4in 6in; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { height: 100%; }
  /* Caja EXACTA de una etiqueta 4x6" (el padding hace de margen interno). */
  body { font-family: 'Arial', sans-serif; font-size: 15px; color: #000; width: 4in; height: 6in; padding: 6mm; display: flex; flex-direction: column; overflow: hidden; }
  /* Encabezado en NEGRO sobre BLANCO: los bloques negros grandes se embarran en térmica. */
  .hdr { display: flex; justify-content: space-between; align-items: flex-start; color: #000; padding: 0 0 8px; border-bottom: 3px solid #000; margin-bottom: 14px; }
  .hdr-left h1 { font-size: 22px; font-weight: 900; letter-spacing: -0.3px; color: #000; }
  .hdr-left p { font-size: 12px; color: #000; }
  .hdr-right { text-align: right; }
  .folio { font-size: 26px; font-weight: 900; font-family: monospace; color: #000; }
  .fecha { font-size: 12px; color: #000; }
  .paciente { font-size: 26px; font-weight: 900; margin-bottom: 2px; }
  .sucursal { font-size: 13px; color: #777; margin-bottom: 12px; }
  .sep { border: none; border-top: 1px dashed #999; margin: 12px 0; }
  .grad-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  .grad-table th { background: #eee; font-size: 13px; font-weight: 700; text-align: center; padding: 8px 5px; border: 1px solid #bbb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .grad-table th:first-child { text-align: left; }
  .grad-table td { border: 1px solid #bbb; padding: 8px 5px; font-family: monospace; font-size: 17px; text-align: center; }
  .lbl { font-weight: 700; font-family: sans-serif; font-size: 13px; background: #f4f4f4; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .val { text-align: center; }
  .mica-box { background: #eee; border: 1px solid #bbb; border-radius: 4px; padding: 10px 12px; margin-bottom: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .mica-tipo { font-size: 20px; font-weight: 900; }
  .mica-sub  { font-size: 13px; color: #333; margin-top: 3px; }
  .armazon   { font-size: 15px; color: #222; margin-bottom: 10px; }
  .meta { display: flex; justify-content: space-between; font-size: 14px; color: #444; margin-bottom: 8px; }
  .firma-area { border-top: 1px solid #000; margin-top: auto; padding-top: 10px; text-align: right; font-size: 14px; color: #555; }
  .folio-ref { font-size: 12px; font-family: monospace; color: #555; }
</style></head><body>
  ${garantiaHtml}
  ${esUrgente(orden) ? `<div style="border:2px solid #000;text-align:center;font-size:17px;font-weight:900;letter-spacing:4px;padding:6px 0;margin-bottom:8px;">URGENTE</div>` : ''}

  <div class="hdr">
    <div class="hdr-left">
      <h1>${SUCURSAL_CONFIG[orden.sucursal]?.nombreLinea1 ?? orden.sucursal}</h1>
      <p>${SUCURSAL_CONFIG[orden.sucursal]?.nombreLinea2 ? SUCURSAL_CONFIG[orden.sucursal].nombreLinea2 + ' · ' : ''}Orden de laboratorio</p>
    </div>
    <div class="hdr-right">
      <div class="folio">${orden.folio}</div>
      <div class="fecha">${fecha}</div>
    </div>
  </div>

  <div class="paciente">${orden.paciente}</div>
  <div class="sucursal">${orden.sucursal}</div>
  <hr class="sep">

  <table class="grad-table">
    <thead><tr>
      <th></th><th>Esfera</th><th>Cilindro</th><th>Eje</th><th>ADD</th>
    </tr></thead>
    <tbody>
      <tr><td class="lbl">OD</td><td class="val">${od.esf}</td><td class="val">${od.cil}</td><td class="val">${od.eje !== '—' ? od.eje+'°' : '—'}</td><td class="val">${addLive || '—'}</td></tr>
      <tr><td class="lbl">OI</td><td class="val">${oi.esf}</td><td class="val">${oi.cil}</td><td class="val">${oi.eje !== '—' ? oi.eje+'°' : '—'}</td><td class="val">${addLive || '—'}</td></tr>
      ${dpRow}${alturaRow}
    </tbody>
  </table>

  <hr class="sep">

  <div class="mica-box">
    <div class="mica-tipo">${orden.tipoMica}</div>
    ${tratFull ? `<div class="mica-sub">Tratamiento: <b>${tratFull}</b></div>` : ''}
  </div>

  <div class="armazon"><b>Armazón:</b> ${armazonStr}</div>

  ${notasHtml}
  ${motivoHtml}

  <div class="meta" style="margin-top:auto">
    <span>Ingreso: <b>${orden.fechaIngreso}</b></span>
    <span>Laboratorio: ______________________</span>
  </div>
</body></html>`)
    win.document.close()
    setTimeout(() => { win.print() }, 300)
  }

  const od = parseGrad(orden.od)
  const oi = parseGrad(orden.oi)

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>

        {/* Header fijo */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 flex-shrink-0">
          <div>
            <h3 className="text-sm font-bold text-zinc-700">Vista previa — {orden.folio}</h3>
            <p className="text-xs text-zinc-400 mt-0.5">{orden.paciente} · {orden.sucursal}</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handlePrint}
              className="flex items-center gap-2 px-4 py-2 bg-[#0B0E14] text-white rounded text-sm font-semibold hover:bg-[#1A1D27] transition-colors">
              <Printer className="w-4 h-4" /> Imprimir
            </button>
            <button onClick={onClose}><X className="w-5 h-5 text-zinc-400" /></button>
          </div>
        </div>

        {/* Contenido con scroll */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Vista previa de la hoja 4×6" */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Vista previa · Hoja 4×6&quot; (térmica)</p>
              <span className="text-xs text-zinc-400 bg-zinc-50 border border-zinc-200 rounded px-2 py-0.5">100 × 150 mm</span>
            </div>
            <div className="border border-zinc-200 rounded-lg overflow-hidden text-sm">
              {/* Banner urgente */}
              {esUrgente(orden) && (
                <div className="bg-red-600 text-white text-center text-sm font-bold tracking-widest py-2">
                  URGENTE
                </div>
              )}
              {/* Header */}
              <div className="bg-[#0B0E14] px-5 py-4 flex justify-between items-start">
                <div>
                  <p className="text-white font-bold text-base">{SUCURSAL_CONFIG[orden.sucursal]?.nombreLinea1 ?? orden.sucursal}</p>
                  {SUCURSAL_CONFIG[orden.sucursal]?.nombreLinea2 && (
                    <p className="text-white/70 text-xs">{SUCURSAL_CONFIG[orden.sucursal].nombreLinea2}</p>
                  )}
                  <p className="text-white/60 text-xs">Orden de laboratorio</p>
                </div>
                <div className="text-right">
                  <p className="text-[#0D9488] font-mono font-bold">{orden.folio}</p>
                  <p className="text-white/60 text-xs">{fecha}</p>
                </div>
              </div>

              <div className="p-5 grid grid-cols-2 gap-6">
                {/* Columna izquierda */}
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-zinc-400 mb-1">Paciente</p>
                    <p className="font-bold text-zinc-800">{orden.paciente}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-zinc-400 mb-1">Sucursal</p>
                    <p className="text-zinc-700">{orden.sucursal}</p>
                  </div>
                  {orden.folioVenta && (
                    <div>
                      <p className="text-xs font-semibold text-zinc-400 mb-1">Ref. venta</p>
                      <p className="font-mono text-xs text-zinc-500">{orden.folioVenta}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-semibold text-zinc-400 mb-1">Tipo de mica</p>
                    <p className="font-bold text-zinc-800">{orden.tipoMica}</p>
                    {tratFull && <p className="text-xs text-zinc-600 mt-0.5 font-semibold">{tratFull}</p>}
                  </div>
                  {orden.descripcionArmazon && (
                    <div>
                      <p className="text-xs font-semibold text-zinc-400 mb-1">Armazón</p>
                      <p className="text-zinc-700">{orden.descripcionArmazon}</p>
                      <p className="text-xs text-zinc-400">{orden.armazon === 'propio' ? 'Del cliente' : 'Comprado con nosotros'}</p>
                    </div>
                  )}
                </div>

                {/* Columna derecha: graduación */}
                <div>
                  <p className="text-xs font-semibold text-zinc-400 mb-2">Graduación</p>
                  <table className="w-full text-xs border border-zinc-200 rounded overflow-hidden">
                    <thead className="bg-zinc-50">
                      <tr>
                        <th className="text-left px-3 py-2 text-zinc-500 font-semibold"></th>
                        <th className="text-center px-2 py-2 text-zinc-500 font-semibold">Esf</th>
                        <th className="text-center px-2 py-2 text-zinc-500 font-semibold">Cil</th>
                        <th className="text-center px-2 py-2 text-zinc-500 font-semibold">Eje</th>
                        {orden.add && <th className="text-center px-2 py-2 text-zinc-500 font-semibold">ADD</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {[
                        { label: 'OD', grad: orden.od },
                        { label: 'OI', grad: orden.oi },
                      ].map(r => {
                        const g = parseGrad(r.grad)
                        return (
                          <tr key={r.label}>
                            <td className="px-3 py-2 font-bold text-zinc-600">{r.label}</td>
                            <td className="text-center px-2 py-2 font-mono text-zinc-800">{g.esf}</td>
                            <td className="text-center px-2 py-2 font-mono text-zinc-800">{g.cil}</td>
                            <td className="text-center px-2 py-2 font-mono text-zinc-800">{g.eje}°</td>
                            {orden.add && <td className="text-center px-2 py-2 font-mono text-zinc-800">{orden.add}</td>}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-zinc-600">
                    <span><span className="font-semibold">D.P.:</span> {orden.dp} mm</span>
                    {orden.altura && <span><span className="font-semibold">Altura:</span> {orden.altura} mm</span>}
                  </div>
                </div>
              </div>

              {/* Fechas */}
              <div className="border-t border-zinc-200 px-5 py-3 bg-zinc-50 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-zinc-400">Fecha de ingreso</p>
                  <p className="text-zinc-700 mt-0.5">{orden.fechaIngreso}</p>
                </div>
                <div>
                  <p className="font-semibold text-zinc-400">Fecha promesa</p>
                  <p className="text-zinc-700 mt-0.5 font-semibold">{orden.fechaPromesa}</p>
                </div>
              </div>

              {orden.notas && (
                <div className="border-t border-zinc-200 px-5 py-3 text-xs text-zinc-600">
                  <span className="font-semibold text-zinc-400">Observaciones: </span>{orden.notas}
                </div>
              )}

              {/* Footer firma */}
              <div className="border-t border-zinc-200 px-5 py-4 flex justify-end">
                <div className="text-center text-xs text-zinc-400">
                  <div className="border-t border-zinc-300 w-48 mb-1"></div>
                  Recibido por / firma
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Componente fuera del árbol para que React no lo desmonte en cada render
