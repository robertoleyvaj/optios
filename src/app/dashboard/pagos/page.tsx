'use client'
// Pagos · Hoy: cuánto llevas gastado hoy, qué te falta, qué viene mañana y cómo va el mes.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, ChevronRight } from 'lucide-react'
import { sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import { usePagos, movimientos, sumar, hoyTJ, fechaLarga, $, DetallePago, Renglon } from '@/components/pagos/comun'

export default function PagosHoy() {
  const hoy = hoyTJ()
  const mes = hoy.slice(0, 7)
  const { d, error, cargando, recargar } = usePagos(mes)
  const [sel, setSel] = useState<Item | null>(null)

  const c = useMemo(() => {
    if (!d) return null
    const manana = sumarDias(hoy, 1)
    const pagables = d.items.filter(i => !i.presupuesto)
    const deHoy = pagables.filter(i => i.fecha === hoy && i.estado !== 'omitido' && i.estado !== 'cancelado')
    const faltaHoy = deHoy.filter(pendiente)
    const movHoy0 = movimientos(d, hoy, hoy)
    // Las comisiones del banco (una por cada venta con tarjeta) se juntan en un solo renglón
    const banco = movHoy0.filter(m => m.detalle.startsWith('Comisión bancaria'))
    const movHoy = [...movHoy0.filter(m => !m.detalle.startsWith('Comisión bancaria')),
      ...(banco.length ? [{ ...banco[0], key: 'banco', concepto: `Comisiones bancarias (${banco.length})`, monto: banco.reduce((s, m) => s + m.monto, 0), detalle: 'Terminal' }] : [])]
    const movMes = movimientos(d, `${mes}-01`, `${mes}-31`)
    const fijosFaltan = pagables.filter(i => i.fecha.startsWith(mes) && pendiente(i))
    const atrasados = pagables.filter(i => pendiente(i) && i.fecha < hoy)
    return {
      deHoy, faltaHoy, totFalta: faltaHoy.reduce((s, i) => s + restante(i), 0),
      manana: pagables.filter(i => i.fecha === manana && pendiente(i)),
      negHoy: sumar(movHoy, 'negocio'), perHoy: sumar(movHoy, 'personal'), movHoy,
      negMes: sumar(movMes, 'negocio'), perMes: sumar(movMes, 'personal'),
      faltanMes: fijosFaltan.reduce((s, i) => s + restante(i), 0), nFaltan: fijosFaltan.length,
      atrasados, totAtrasados: atrasados.reduce((s, i) => s + restante(i), 0),
    }
  }, [d, hoy, mes])

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>
  if (cargando && !d) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d || !c) return null
  const totManana = c.manana.reduce((s, i) => s + restante(i), 0)
  const listos = c.deHoy.length - c.faltaHoy.length

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h1 className="text-[22px] font-semibold tracking-tight">Hoy</h1>
        <span className="text-[13px] text-zinc-500 capitalize">{fechaLarga(hoy)}</span>
      </div>

      <section className="rounded-2xl p-4 bg-[#0B0E14] text-white">
        <p className="text-[12.5px] text-white/55">Llevas gastado hoy</p>
        <p className="text-[32px] font-semibold tracking-tight tabular-nums">{$(c.negHoy + c.perHoy)}</p>
        <p className="text-[12.5px] text-white/75 flex gap-4"><span><i className="inline-block w-2 h-2 rounded-full bg-teal-400 mr-1.5" />Negocio {$(c.negHoy)}</span><span><i className="inline-block w-2 h-2 rounded-full bg-violet-400 mr-1.5" />Personal {$(c.perHoy)}</span></p>
      </section>

      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="flex justify-between items-baseline px-4 pt-3">
          <h2 className="text-[14.5px] font-semibold">{c.faltaHoy.length ? 'Te falta hoy' : 'Hoy'}</h2>
          <span className="text-[12px] text-zinc-500">{c.deHoy.length ? `${listos} de ${c.deHoy.length} listos` : ''}{c.faltaHoy.length ? ` · ${$(c.totFalta)}` : ''}</span>
        </div>
        {c.faltaHoy.length === 0 ? <p className="px-4 pb-3 pt-1 text-[13.5px] text-zinc-500">{c.deHoy.length ? 'Ya quedó todo lo de hoy.' : 'Nada que pagar hoy. Tranquilo.'}</p>
          : <div className="pt-1">{c.faltaHoy.map(i => <Renglon key={i.key} i={i} onSel={setSel} onCheck={setSel} />)}</div>}
      </section>

      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="flex justify-between items-baseline px-4 pt-3">
          <h2 className="text-[14.5px] font-semibold">Mañana</h2>
          <span className="text-[12px] text-zinc-500">{c.manana.length ? $(totManana) : ''}</span>
        </div>
        {c.manana.length === 0 ? <p className="px-4 pb-3 pt-1 text-[13.5px] text-zinc-500">Nada para mañana.</p>
          : <div className="pt-1">{c.manana.map(i => <Renglon key={i.key} i={i} onSel={setSel} onCheck={setSel} />)}</div>}
      </section>

      {c.atrasados.length > 0 && (
        <Link href="/dashboard/pagos/calendario" className="flex items-center justify-between bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-3 text-[13.5px]">
          <span>Pendiente de días pasados · {c.atrasados.length}</span>
          <span className="flex items-center gap-1 font-semibold text-amber-800 tabular-nums">{$(c.totAtrasados)}<ChevronRight className="w-4 h-4" /></span>
        </Link>
      )}

      <Link href="/dashboard/pagos/calendario" className="block bg-white border border-zinc-200 rounded-2xl p-4">
        <div className="flex justify-between text-[13.5px]"><span className="text-zinc-500 capitalize">{fechaLarga(hoy).split(' de ')[1]} · llevas pagado</span><b className="tabular-nums">{$(c.negMes + c.perMes)}</b></div>
        <div className="h-1.5 rounded-full bg-zinc-100 my-2 overflow-hidden"><i className="block h-full bg-[#0D9488]" style={{ width: `${Math.min(100, ((c.negMes + c.perMes) / Math.max(1, c.negMes + c.perMes + c.faltanMes)) * 100)}%` }} /></div>
        <div className="flex justify-between text-[13.5px]"><span className="text-zinc-500">Te faltan fijos ({c.nFaltan})</span><b className="tabular-nums">{$(c.faltanMes)}</b></div>
      </Link>

      {c.movHoy.length > 0 && (
        <section className="bg-white border border-zinc-200 rounded-2xl p-4">
          <h2 className="text-[14.5px] font-semibold mb-1">Lo de hoy</h2>
          {c.movHoy.filter(m => m.tipo !== 'ingreso').map(m => (
            <div key={m.key} className="flex items-center justify-between py-2 border-t border-zinc-100 first:border-0 text-[13.5px]">
              <span className="min-w-0"><span className="block truncate">{m.discreto ? 'Otro' : m.concepto}</span>
                <span className="block text-[11.5px] text-zinc-400">{m.tipo === 'negocio' ? 'Negocio · Finanzas' : 'Personal'}{m.detalle ? ` · ${m.detalle}` : ''}</span></span>
              <span className="tabular-nums flex-none">{$(m.monto)}</span>
            </div>
          ))}
        </section>
      )}

      {sel && <DetallePago i={sel} tc={d.tc} empleados={d.empleados} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
    </div>
  )
}
