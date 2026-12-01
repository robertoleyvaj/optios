'use client'
// Pagos · Calendario: el mes completo. Lo pagado, los fijos que faltan y la lista por día.
import { useMemo, useState } from 'react'
import { Plus, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { inicioSemana, sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import {
  usePagos, movimientos, sumar, hoyTJ, finMes, MESES, $, type Tab,
  Grupo, PorDia, DetallePago, NuevoPago, NuevaDeuda, Deudas,
} from '@/components/pagos/comun'

export default function PagosCalendario() {
  const hoy = hoyTJ()
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [tab, setTab] = useState<Tab>('general')
  const { d, error, cargando, recargar } = usePagos(mes)
  const [sel, setSel] = useState<Item | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [nuevaDeuda, setNuevaDeuda] = useState(false)

  const mover = (k: number) => {
    const [y, m] = mes.split('-').map(Number)
    const t = new Date(Date.UTC(y, m - 1 + k, 1))
    setMes(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`)
  }

  const c = useMemo(() => {
    if (!d) return null
    const ini = `${mes}-01`, fin = finMes(mes)
    const deTab = (i: Item) => tab === 'general' || i.ambito === tab
    const todos = d.items.filter(deTab)
    const pagables = todos.filter(i => !i.presupuesto)
    const sem = inicioSemana(hoy), semFin = sumarDias(sem, 6), prox = sumarDias(sem, 7), proxFin = sumarDias(sem, 13)
    const esteMes = (i: Item) => i.fecha >= ini && i.fecha <= fin
    const pend = pagables.filter(pendiente)
    const vencidos = pend.filter(i => i.fecha < hoy)
    const faltan = pend.filter(i => esteMes(i) && i.fecha >= hoy)
    const mov = movimientos(d, ini, fin)
    const pagado = (tab !== 'personal' ? sumar(mov, 'negocio') : 0) + (tab !== 'optica' ? sumar(mov, 'personal') : 0)
    const pres = tab === 'optica' ? 0 : todos.filter(i => i.presupuesto && esteMes(i)).reduce((s, i) => s + i.monto, 0)
    const enMesActual = mes === hoy.slice(0, 7)
    return {
      vencidos, pagado, pres,
      faltanTot: faltan.reduce((s, i) => s + restante(i), 0), nFaltan: faltan.length,
      semana: enMesActual || (hoy <= fin && semFin >= ini) ? pend.filter(i => i.fecha >= hoy && i.fecha <= semFin) : [],
      proxima: pend.filter(i => i.fecha >= prox && i.fecha <= proxFin),
      resto: pend.filter(i => esteMes(i) && i.fecha > proxFin),
      pagados: pagables.filter(i => esteMes(i) && (i.estado === 'pagado' || i.estado === 'parcial')),
      futuroMes: !enMesActual && ini > hoy ? pend.filter(esteMes) : null,
    }
  }, [d, tab, mes, hoy])

  const [y, m] = mes.split('-').map(Number)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold tracking-tight flex items-center gap-1">
          <button onClick={() => mover(-1)} className="p-1 text-zinc-400" aria-label="Mes anterior"><ChevronLeft className="w-5 h-5" /></button>
          <span className="capitalize">{MESES[m - 1]}</span><span className="text-zinc-400 font-normal text-[16px]">{y}</span>
          <button onClick={() => mover(1)} className="p-1 text-zinc-400" aria-label="Mes siguiente"><ChevronRight className="w-5 h-5" /></button>
        </h1>
      </div>
      <div className="grid grid-cols-3 bg-zinc-100 rounded-xl p-1 text-[13px]">
        {([['general', 'General'], ['optica', 'Negocio'], ['personal', 'Personal']] as [Tab, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} className={`py-1.5 rounded-lg ${tab === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t}</button>
        ))}
      </div>

      {error && <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>}
      {cargando && !d && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>}

      {d && c && (
        <>
          <section className="bg-white border border-zinc-200 rounded-2xl p-4">
            <div className="flex justify-between text-[14px]"><span className="text-zinc-500">Llevas pagado</span><b className="tabular-nums">{$(c.pagado)}</b></div>
            <div className="h-1.5 rounded-full bg-zinc-100 my-2 overflow-hidden"><i className="block h-full bg-[#0D9488]" style={{ width: `${Math.min(100, (c.pagado / Math.max(1, c.pagado + c.faltanTot)) * 100)}%` }} /></div>
            <div className="flex justify-between text-[14px]"><span className="text-zinc-500">Te faltan fijos ({c.nFaltan})</span><b className="tabular-nums">{$(c.faltanTot)}</b></div>
            {c.pres > 0 && <p className="text-[12px] text-zinc-400 mt-1">+ {$(c.pres)} de presupuesto del día a día (personal)</p>}
            {c.vencidos.length > 0 && <p className="text-[12px] text-amber-700 mt-1">+ {$(c.vencidos.reduce((s, i) => s + restante(i), 0))} pendiente de días pasados</p>}
          </section>

          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <Grupo titulo="De días pasados" rojo items={c.vencidos} onSel={setSel} onCheck={setSel} conFecha />
            {c.futuroMes ? <Grupo titulo="Por pagar" items={c.futuroMes} onSel={setSel} onCheck={setSel} conFecha /> : <>
              <PorDia titulo="Esta semana" items={c.semana} onSel={setSel} onCheck={setSel} />
              <PorDia titulo="Próxima semana" items={c.proxima} onSel={setSel} onCheck={setSel} />
              <Grupo titulo={`Resto de ${MESES[m - 1]}`} items={c.resto} onSel={setSel} onCheck={setSel} conFecha />
            </>}
            <Grupo titulo="Ya pagados" items={c.pagados} onSel={setSel} onCheck={setSel} conFecha />
            {!c.vencidos.length && !c.semana.length && !c.proxima.length && !c.resto.length && !c.pagados.length && !c.futuroMes?.length &&
              <p className="px-4 py-6 text-center text-[13.5px] text-zinc-400">Nada en este mes.</p>}
            <div className="flex gap-2 p-3 border-t border-zinc-100">
              <button onClick={() => setNuevo(true)} className="flex-1 py-2.5 rounded-xl border border-dashed border-zinc-300 text-[13px] text-zinc-700 flex items-center justify-center gap-1"><Plus className="w-4 h-4" />Nuevo pago</button>
              <button onClick={() => setNuevaDeuda(true)} className="flex-1 py-2.5 rounded-xl border border-dashed border-zinc-300 text-[13px] text-zinc-700 flex items-center justify-center gap-1"><Plus className="w-4 h-4" />Nueva deuda</button>
            </div>
          </div>

          <Deudas deudas={d.deudas.filter(x => tab === 'general' || x.ambito === tab)} onCambio={recargar} />
        </>
      )}

      {sel && d && <DetallePago i={sel} tc={d.tc} empleados={d.empleados} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
      {nuevo && <NuevoPago ambito={tab === 'personal' ? 'personal' : 'optica'} onCerrar={() => setNuevo(false)} onCambio={() => { setNuevo(false); recargar() }} />}
      {nuevaDeuda && <NuevaDeuda ambito={tab === 'personal' ? 'personal' : 'optica'} onCerrar={() => setNuevaDeuda(false)} onCambio={() => { setNuevaDeuda(false); recargar() }} />}
    </div>
  )
}
