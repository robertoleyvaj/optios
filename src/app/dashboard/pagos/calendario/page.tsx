'use client'
// Pagos · Calendario: el mes en cuadrícula. Cada día dice lo que falta; ✓ cuando se liquida.
import { useMemo, useState } from 'react'
import { Plus, ChevronLeft, ChevronRight, ChevronDown, Loader2 } from 'lucide-react'
import { pendiente, restante, type Item } from '@/lib/calendario/motor'
import {
  usePagos, movimientos, sumar, hoyTJ, finMes, MESES, $, type Tab,
  DetallePago, NuevoPago, NuevaDeuda, Deudas, FilaPago, card, CalMes, DiaDetalle,
} from '@/components/pagos/comun'

export default function PagosCalendario() {
  const hoy = hoyTJ()
  const [dia, setDia] = useState(hoy)
  const mes = dia.slice(0, 7)
  const [tab, setTab] = useState<Tab>('general')
  const { d, error, cargando, recargar } = usePagos(mes)
  const [sel, setSel] = useState<Item | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [nuevaDeuda, setNuevaDeuda] = useState(false)
  const [verPend, setVerPend] = useState(false)

  const moverMes = (k: number) => {
    const [y, m] = mes.split('-').map(Number)
    const t = new Date(Date.UTC(y, m - 1 + k, 1))
    const n = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
    setDia(n === hoy.slice(0, 7) ? hoy : `${n}-01`)
  }

  const c = useMemo(() => {
    if (!d) return null
    const ini = `${mes}-01`, fin = finMes(mes)
    const items = d.items.filter(i => tab === 'general' || i.ambito === tab)
    const pagables = items.filter(i => !i.presupuesto && i.estado !== 'omitido' && i.estado !== 'cancelado')
    const mov = movimientos(d, ini, fin)
    const pagado = (tab !== 'personal' ? sumar(mov, 'negocio') : 0) + (tab !== 'optica' ? sumar(mov, 'personal') : 0)
    const faltan = pagables.filter(i => i.fecha >= ini && i.fecha <= fin && i.fecha >= hoy && pendiente(i))
    const pend = pagables.filter(i => pendiente(i) && i.fecha < hoy)
    return { items, pagado, falta: faltan.reduce((s, i) => s + restante(i), 0), pend, totPend: pend.reduce((s, i) => s + restante(i), 0) }
  }, [d, tab, mes, hoy])

  const [y, m] = mes.split('-').map(Number)
  const pct = c ? Math.round((c.pagado / Math.max(1, c.pagado + c.falta)) * 100) : 0

  return (
    <div className="space-y-3 pb-2 lg:max-w-4xl lg:mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight leading-tight capitalize flex items-baseline gap-2">{MESES[m - 1]}<span className="text-[15px] font-normal text-zinc-400">{y}</span></h1>
        <div className="flex items-center">
          <button onClick={() => moverMes(-1)} className="p-2 text-zinc-500 active:scale-90 transition-transform" aria-label="Mes anterior"><ChevronLeft className="w-5 h-5" /></button>
          <button onClick={() => moverMes(1)} className="p-2 text-zinc-500 active:scale-90 transition-transform" aria-label="Mes siguiente"><ChevronRight className="w-5 h-5" /></button>
        </div>
      </div>

      <div className="grid grid-cols-3 bg-zinc-200/70 rounded-xl p-[3px] text-[13px] lg:max-w-sm">
        {([['general', 'Todo'], ['optica', 'Negocio'], ['personal', 'Personal']] as [Tab, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} className={`py-1.5 rounded-[9px] transition-colors ${tab === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-600'}`}>{t}</button>
        ))}
      </div>

      {error && <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>}
      {cargando && !d && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>}

      {d && c && (
        <div className="lg:grid lg:grid-cols-[1.4fr_1fr] lg:gap-4 lg:items-start space-y-3 lg:space-y-0">
          <div className="space-y-3">
            <section className={card}>
              <div className="flex justify-between items-end">
                <div><p className="text-[11.5px] text-zinc-500">Ya pagaste</p><p className="text-[24px] font-bold tracking-tight tabular-nums text-[#0D9488] leading-tight">{$(c.pagado)}</p></div>
                <div className="text-right"><p className="text-[11.5px] text-zinc-500">Te faltan</p><p className="text-[24px] font-bold tracking-tight tabular-nums text-zinc-300 leading-tight">{$(c.falta)}</p></div>
              </div>
              <div className="h-2.5 rounded-full bg-zinc-100 mt-3 overflow-hidden"><i className="block h-full rounded-full bg-gradient-to-r from-teal-400 to-[#0D9488] transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
              <p className="text-[12px] text-[#0D9488] font-semibold mt-1.5">{pct}%</p>
            </section>

            {c.pend.length > 0 && (
              <section className="bg-amber-50 rounded-[20px] overflow-hidden">
                <button onClick={() => setVerPend(!verPend)} className="w-full flex justify-between items-center px-4 py-3 text-[13.5px]">
                  <span>Pendientes · {c.pend.length}</span>
                  <span className="flex items-center gap-1 font-semibold text-amber-800 tabular-nums">{$(c.totPend)}<ChevronDown className={`w-4 h-4 transition-transform ${verPend ? 'rotate-180' : ''}`} /></span>
                </button>
                {verPend && <div className="px-4 pb-2 divide-y divide-amber-100">{c.pend.map(i => <FilaPago key={i.key} i={i} onSel={setSel} />)}</div>}
              </section>
            )}

            <section className={card}><CalMes items={c.items} mes={mes} hoy={hoy} sel={dia} onSel={setDia} /></section>
          </div>

          <div className="space-y-3">
            <DiaDetalle items={c.items} f={dia} hoy={hoy} onSel={setSel} />
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setNuevo(true)} className="py-3 rounded-2xl bg-white border border-zinc-200 text-[13.5px] font-medium flex items-center justify-center gap-1.5 active:scale-[.98] transition-transform"><Plus className="w-4 h-4" />Nuevo pago</button>
              <button onClick={() => setNuevaDeuda(true)} className="py-3 rounded-2xl bg-white border border-zinc-200 text-[13.5px] font-medium flex items-center justify-center gap-1.5 active:scale-[.98] transition-transform"><Plus className="w-4 h-4" />Nueva deuda</button>
            </div>
            <Deudas deudas={d.deudas.filter(x => tab === 'general' || x.ambito === tab)} onCambio={recargar} />
          </div>
        </div>
      )}

      {sel && d && <DetallePago i={sel} tc={d.tc} empleados={d.empleados} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
      {nuevo && <NuevoPago ambito={tab === 'personal' ? 'personal' : 'optica'} onCerrar={() => setNuevo(false)} onCambio={() => { setNuevo(false); recargar() }} />}
      {nuevaDeuda && <NuevaDeuda ambito={tab === 'personal' ? 'personal' : 'optica'} onCerrar={() => setNuevaDeuda(false)} onCambio={() => { setNuevaDeuda(false); recargar() }} />}
    </div>
  )
}
