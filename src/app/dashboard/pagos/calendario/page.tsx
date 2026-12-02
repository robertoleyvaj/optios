'use client'
// Pagos · Calendario: tira de días (toca un día y ves lo de ese día) o la vista del mes completo.
import { useMemo, useState } from 'react'
import { Plus, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { inicioSemana, sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import {
  usePagos, movimientos, sumar, hoyTJ, finMes, MESES, $, fechaLarga, type Tab,
  DetallePago, NuevoPago, NuevaDeuda, Deudas, FilaPago, card,
} from '@/components/pagos/comun'

const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export default function PagosCalendario() {
  const hoy = hoyTJ()
  const [dia, setDia] = useState(hoy)
  const mes = dia.slice(0, 7)
  const [tab, setTab] = useState<Tab>('general')
  const [vista, setVista] = useState<'dia' | 'mes'>('dia')
  const { d, error, cargando, recargar } = usePagos(mes)
  const [sel, setSel] = useState<Item | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [nuevaDeuda, setNuevaDeuda] = useState(false)

  const lunes = inicioSemana(dia)
  const semana = LETRAS.map((l, k) => ({ l, f: sumarDias(lunes, k) }))
  const moverMes = (k: number) => {
    const [y, m] = mes.split('-').map(Number)
    const t = new Date(Date.UTC(y, m - 1 + k, 1))
    const n = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
    setDia(n === hoy.slice(0, 7) ? hoy : `${n}-01`)
  }

  const c = useMemo(() => {
    if (!d) return null
    const ini = `${mes}-01`, fin = finMes(mes)
    const deTab = (i: Item) => tab === 'general' || i.ambito === tab
    const pagables = d.items.filter(i => deTab(i) && !i.presupuesto && i.estado !== 'omitido' && i.estado !== 'cancelado')
    const pend = pagables.filter(pendiente)
    const mov = movimientos(d, ini, fin)
    const pagado = (tab !== 'personal' ? sumar(mov, 'negocio') : 0) + (tab !== 'optica' ? sumar(mov, 'personal') : 0)
    const faltan = pend.filter(i => i.fecha >= ini && i.fecha <= fin && i.fecha >= hoy)
    const porDia = (f: string) => pagables.filter(i => i.fecha === f)
    return {
      pagado, faltanTot: faltan.reduce((s, i) => s + restante(i), 0), nFaltan: faltan.length,
      vencidos: pend.filter(i => i.fecha < hoy), porDia,
      delMes: pagables.filter(i => i.fecha >= ini && i.fecha <= fin).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    }
  }, [d, tab, mes, hoy])

  const [y, m] = mes.split('-').map(Number)
  const delDia = c ? c.porDia(dia) : []
  const diasMes = c ? [...new Set(c.delMes.map(i => i.fecha))] : []

  return (
    <div className="space-y-3 pb-2">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight leading-tight capitalize flex items-baseline gap-2">{MESES[m - 1]}<span className="text-[15px] font-normal text-zinc-400">{y}</span></h1>
        <div className="flex items-center">
          <button onClick={() => moverMes(-1)} className="p-2 text-zinc-500 active:scale-90 transition-transform" aria-label="Mes anterior"><ChevronLeft className="w-5 h-5" /></button>
          <button onClick={() => moverMes(1)} className="p-2 text-zinc-500 active:scale-90 transition-transform" aria-label="Mes siguiente"><ChevronRight className="w-5 h-5" /></button>
        </div>
      </div>

      <div className="grid grid-cols-3 bg-zinc-200/70 rounded-xl p-[3px] text-[13px]">
        {([['general', 'Todo'], ['optica', 'Negocio'], ['personal', 'Personal']] as [Tab, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} className={`py-1.5 rounded-[9px] transition-colors ${tab === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-600'}`}>{t}</button>
        ))}
      </div>

      {error && <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>}
      {cargando && !d && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>}

      {d && c && (
        <>
          <section className={card}>
            <div className="flex justify-between text-[12px] text-zinc-500"><span>Pagado</span><span>Faltan fijos ({c.nFaltan})</span></div>
            <div className="flex justify-between text-[20px] font-bold tracking-tight tabular-nums"><span>{$(c.pagado)}</span><span className="text-zinc-400">{$(c.faltanTot)}</span></div>
            <div className="h-2 rounded-full bg-zinc-100 mt-2 overflow-hidden"><i className="block h-full bg-[#0D9488] rounded-full" style={{ width: `${Math.min(100, (c.pagado / Math.max(1, c.pagado + c.faltanTot)) * 100)}%` }} /></div>
          </section>

          {c.vencidos.length > 0 && (
            <section className="bg-amber-50 rounded-[20px] px-4 py-2">
              <p className="text-[12px] text-amber-800 pt-1.5">Pendiente de días pasados · {$(c.vencidos.reduce((s, i) => s + restante(i), 0))}</p>
              <div className="divide-y divide-amber-100">{c.vencidos.map(i => <FilaPago key={i.key} i={i} onSel={setSel} />)}</div>
            </section>
          )}

          <div className="flex items-center justify-between">
            <div className="inline-flex bg-zinc-200/70 rounded-xl p-[3px] text-[12.5px]">
              {(['dia', 'mes'] as const).map(v => <button key={v} onClick={() => setVista(v)} className={`px-3.5 py-1 rounded-[9px] ${vista === v ? 'bg-white shadow-sm font-semibold' : 'text-zinc-600'}`}>{v === 'dia' ? 'Por día' : 'Todo el mes'}</button>)}
            </div>
            {vista === 'dia' && <button onClick={() => setDia(hoy)} className="text-[13px] text-[#0D9488] font-medium">Hoy</button>}
          </div>

          {vista === 'dia' ? (
            <>
              <div className="flex items-center gap-1">
                <button onClick={() => setDia(sumarDias(dia, -7))} className="p-1 text-zinc-400" aria-label="Semana anterior"><ChevronLeft className="w-4 h-4" /></button>
                <div className="flex-1 grid grid-cols-7 gap-1">
                  {semana.map(({ l, f }) => {
                    const items = c.porDia(f)
                    const pend = items.some(pendiente), todo = items.length > 0 && !items.some(pendiente)
                    const on = f === dia, esHoy = f === hoy
                    return (
                      <button key={f} onClick={() => setDia(f)}
                        className={`flex flex-col items-center gap-1 py-2 rounded-2xl transition-colors active:scale-95 ${on ? 'bg-[#0B0E14] text-white' : 'bg-white'}`}>
                        <span className={`text-[10.5px] ${on ? 'text-white/60' : 'text-zinc-400'}`}>{l}</span>
                        <span className={`text-[16px] font-semibold tabular-nums ${!on && esHoy ? 'text-[#0D9488]' : ''}`}>{Number(f.slice(8))}</span>
                        <span className={`w-1.5 h-1.5 rounded-full ${pend ? (on ? 'bg-teal-300' : 'bg-[#0D9488]') : todo ? (on ? 'bg-white/40' : 'bg-zinc-300') : 'bg-transparent'}`} />
                      </button>
                    )
                  })}
                </div>
                <button onClick={() => setDia(sumarDias(dia, 7))} className="p-1 text-zinc-400" aria-label="Semana siguiente"><ChevronRight className="w-4 h-4" /></button>
              </div>

              <section className={card}>
                <div className="flex justify-between items-baseline">
                  <h2 className="text-[15px] font-semibold capitalize">{dia === hoy ? 'Hoy' : fechaLarga(dia)}</h2>
                  {delDia.length > 0 && <span className="text-[12px] text-zinc-500">{$(delDia.filter(pendiente).reduce((s, i) => s + restante(i), 0))} por pagar</span>}
                </div>
                {delDia.length ? <div className="mt-1 divide-y divide-zinc-100">{[...delDia].sort((a, b) => Number(!pendiente(a)) - Number(!pendiente(b))).map(i => <FilaPago key={i.key} i={i} onSel={setSel} />)}</div>
                  : <p className="pt-2 text-[13.5px] text-zinc-400">Nada este día.</p>}
              </section>
            </>
          ) : (
            <section className={card}>
              {diasMes.length === 0 && <p className="text-[13.5px] text-zinc-400">Nada en este mes.</p>}
              {diasMes.map(f => (
                <div key={f}>
                  <p className={`text-[11.5px] uppercase tracking-wider pt-3 first:pt-0 ${f === hoy ? 'text-[#0D9488] font-semibold' : 'text-zinc-400'}`}>{f === hoy ? 'Hoy' : fechaLarga(f)}</p>
                  <div className="divide-y divide-zinc-100">{c.delMes.filter(i => i.fecha === f).map(i => <FilaPago key={i.key} i={i} onSel={setSel} />)}</div>
                </div>
              ))}
            </section>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setNuevo(true)} className="py-3 rounded-2xl bg-white border border-zinc-200 text-[13.5px] font-medium flex items-center justify-center gap-1.5 active:scale-[.98] transition-transform"><Plus className="w-4 h-4" />Nuevo pago</button>
            <button onClick={() => setNuevaDeuda(true)} className="py-3 rounded-2xl bg-white border border-zinc-200 text-[13.5px] font-medium flex items-center justify-center gap-1.5 active:scale-[.98] transition-transform"><Plus className="w-4 h-4" />Nueva deuda</button>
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
