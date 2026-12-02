'use client'
// Pagos · Hoy: gastado hoy (anillo negocio/personal), lo que falta, la semana en barras y cómo va el mes.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, ChevronRight } from 'lucide-react'
import { sumarDias, inicioSemana, pendiente, restante, type Item } from '@/lib/calendario/motor'
import { usePagos, movimientos, sumar, hoyTJ, fechaLarga, $, DetallePago, Dona, FilaPago, card } from '@/components/pagos/comun'

const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export default function PagosHoy() {
  const hoy = hoyTJ()
  const mes = hoy.slice(0, 7)
  const { d, error, cargando, recargar } = usePagos(mes)
  const [sel, setSel] = useState<Item | null>(null)

  const c = useMemo(() => {
    if (!d) return null
    const pagables = d.items.filter(i => !i.presupuesto)
    const deHoy = pagables.filter(i => i.fecha === hoy && i.estado !== 'omitido' && i.estado !== 'cancelado')
    const faltaHoy = deHoy.filter(pendiente)
    const movHoy0 = movimientos(d, hoy, hoy)
    // Las comisiones del banco (una por venta con tarjeta) se juntan en un renglón
    const banco = movHoy0.filter(m => m.detalle.startsWith('Comisión bancaria'))
    const esLab = (m: { detalle: string }) => m.detalle.startsWith('Laboratorio') || m.detalle.startsWith('Garantías')
    const lab = movHoy0.filter(esLab)
    const movHoy = [...movHoy0.filter(m => !m.detalle.startsWith('Comisión bancaria') && !esLab(m)),
      ...(lab.length ? [{ ...lab[0], key: 'lab', concepto: `Laboratorio (${lab.length} ${lab.length === 1 ? 'trabajo' : 'trabajos'})`, monto: lab.reduce((s, m) => s + m.monto, 0), detalle: 'Pagos al laboratorio' }] : []),
      ...(banco.length ? [{ ...banco[0], key: 'banco', concepto: `Comisiones bancarias (${banco.length})`, monto: banco.reduce((s, m) => s + m.monto, 0), detalle: 'Terminal' }] : [])]
    const movMes = movimientos(d, `${mes}-01`, `${mes}-31`)
    const fijosFaltan = pagables.filter(i => i.fecha.startsWith(mes) && pendiente(i))
    const atrasados = pagables.filter(i => pendiente(i) && i.fecha < hoy)
    // Semana: lo gastado (días pasados y hoy) y lo que viene (días por venir)
    const lunes = inicioSemana(hoy)
    const semana = LETRAS.map((l, k) => {
      const f = sumarDias(lunes, k)
      const gastado = f <= hoy ? movimientos(d, f, f).filter(m => m.tipo !== 'ingreso').reduce((s, m) => s + m.monto, 0) : 0
      const viene = f >= hoy ? pagables.filter(i => i.fecha === f && pendiente(i)).reduce((s, i) => s + restante(i), 0) : 0
      return { l, f, gastado, viene }
    })
    return {
      deHoy, faltaHoy, totFalta: faltaHoy.reduce((s, i) => s + restante(i), 0),
      manana: pagables.filter(i => i.fecha === sumarDias(hoy, 1) && pendiente(i)),
      negHoy: sumar(movHoy, 'negocio'), perHoy: sumar(movHoy, 'personal'), movHoy,
      pagadoMes: sumar(movMes, 'negocio') + sumar(movMes, 'personal'),
      faltanMes: fijosFaltan.reduce((s, i) => s + restante(i), 0), nFaltan: fijosFaltan.length,
      atrasados, totAtrasados: atrasados.reduce((s, i) => s + restante(i), 0),
      semana, totSemana: semana.reduce((s, x) => s + x.gastado + x.viene, 0),
    }
  }, [d, hoy, mes])

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>
  if (cargando && !d) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d || !c) return null
  const listos = c.deHoy.length - c.faltaHoy.length
  const maxSem = Math.max(1, ...c.semana.map(x => x.gastado + x.viene))
  const totHoy = c.negHoy + c.perHoy

  return (
    <div className="space-y-3 pb-2">
      <div>
        <p className="text-[13px] text-zinc-500 capitalize">{fechaLarga(hoy)}</p>
        <h1 className="text-[28px] font-bold tracking-tight leading-tight">Hoy</h1>
      </div>

      <section className="rounded-[22px] p-4 bg-[#0B0E14] text-white flex items-center gap-4">
        <Dona size={88} grosor={5} fondo="rgba(255,255,255,0.12)" partes={totHoy ? [[c.negHoy, '#2DD4BF'], [c.perHoy, '#A78BFA']] : []} />
        <div className="min-w-0">
          <p className="text-[12px] text-white/55">Gastado hoy</p>
          <p className="text-[30px] font-bold tracking-tight tabular-nums leading-tight">{$(totHoy)}</p>
          <p className="text-[12px] text-white/75 leading-relaxed"><span className="text-teal-300">●</span> Negocio {$(c.negHoy)}<br /><span className="text-violet-300">●</span> Personal {$(c.perHoy)}</p>
        </div>
      </section>

      <section className={card}>
        <div className="flex justify-between items-baseline">
          <h2 className="text-[15px] font-semibold">{c.faltaHoy.length ? 'Te falta hoy' : 'Hoy'}</h2>
          <span className="text-[12px] text-zinc-500">{c.deHoy.length ? `${listos} de ${c.deHoy.length} listos` : ''}{c.faltaHoy.length ? ` · ${$(c.totFalta)}` : ''}</span>
        </div>
        {c.deHoy.length > 0 && <div className="h-1.5 rounded-full bg-zinc-100 mt-2.5 overflow-hidden"><i className="block h-full bg-[#0D9488] rounded-full transition-[width] duration-300" style={{ width: `${(listos / c.deHoy.length) * 100}%` }} /></div>}
        {c.faltaHoy.length === 0 ? <p className="pt-2 text-[13.5px] text-zinc-500">{c.deHoy.length ? 'Ya quedó todo lo de hoy.' : 'Nada que pagar hoy. Tranquilo.'}</p>
          : <div className="mt-1 divide-y divide-zinc-100">{c.faltaHoy.map(i => <FilaPago key={i.key} i={i} onSel={setSel} />)}</div>}
      </section>

      {c.manana.length > 0 && (
        <section className={card}>
          <div className="flex justify-between items-baseline"><h2 className="text-[15px] font-semibold">Mañana</h2><span className="text-[12px] text-zinc-500">{$(c.manana.reduce((s, i) => s + restante(i), 0))}</span></div>
          <div className="mt-1 divide-y divide-zinc-100">{c.manana.map(i => <FilaPago key={i.key} i={i} onSel={setSel} />)}</div>
        </section>
      )}

      <section className={card}>
        <div className="flex justify-between items-baseline mb-3"><h2 className="text-[15px] font-semibold">Esta semana</h2><span className="text-[12px] text-zinc-500">{$(c.totSemana)}</span></div>
        <div className="grid grid-cols-7 gap-2 items-end h-24">
          {c.semana.map(x => {
            const h = ((x.gastado + x.viene) / maxSem) * 100
            const esHoy = x.f === hoy
            return (
              <div key={x.f} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="w-full rounded-lg overflow-hidden flex flex-col justify-end" style={{ height: `${Math.max(h, 4)}%` }}>
                  {x.viene > 0 && <i className="block bg-zinc-200" style={{ height: `${(x.viene / (x.gastado + x.viene || 1)) * 100}%` }} />}
                  {x.gastado > 0 && <i className={`block ${esHoy ? 'bg-[#0B0E14]' : 'bg-[#0D9488]'}`} style={{ height: `${(x.gastado / (x.gastado + x.viene || 1)) * 100}%` }} />}
                  {!x.viene && !x.gastado && <i className="block h-full bg-zinc-100" />}
                </div>
                <span className={`text-[11px] ${esHoy ? 'font-bold text-zinc-900' : 'text-zinc-400'}`}>{x.l}</span>
              </div>
            )
          })}
        </div>
        <p className="text-[11px] text-zinc-400 mt-2">Color = gastado · gris = lo que viene</p>
      </section>

      {c.atrasados.length > 0 && (
        <Link href="/dashboard/pagos/calendario" className="flex items-center justify-between bg-amber-50 rounded-[20px] px-4 py-3 text-[13.5px] active:scale-[.99] transition-transform">
          <span>Pendiente de días pasados · {c.atrasados.length}</span>
          <span className="flex items-center gap-1 font-semibold text-amber-800 tabular-nums">{$(c.totAtrasados)}<ChevronRight className="w-4 h-4" /></span>
        </Link>
      )}

      <Link href="/dashboard/pagos/calendario" className={`${card} block active:scale-[.99] transition-transform`}>
        <div className="flex justify-between text-[12px] text-zinc-500"><span>Pagado en el mes</span><span>Faltan fijos ({c.nFaltan})</span></div>
        <div className="flex justify-between text-[19px] font-bold tracking-tight tabular-nums"><span>{$(c.pagadoMes)}</span><span className="text-zinc-400">{$(c.faltanMes)}</span></div>
        <div className="h-2 rounded-full bg-zinc-100 mt-2 overflow-hidden"><i className="block h-full bg-[#0D9488] rounded-full" style={{ width: `${Math.min(100, (c.pagadoMes / Math.max(1, c.pagadoMes + c.faltanMes)) * 100)}%` }} /></div>
      </Link>

      {c.movHoy.filter(m => m.tipo !== 'ingreso').length > 0 && (
        <section className={card}>
          <h2 className="text-[15px] font-semibold mb-1">Lo de hoy</h2>
          <div className="divide-y divide-zinc-100">
            {c.movHoy.filter(m => m.tipo !== 'ingreso').map(m => (
              <div key={m.key} className="flex items-center gap-3 py-2.5 text-[14px]">
                <span className={`w-2 h-2 rounded-full flex-none ${m.tipo === 'negocio' ? 'bg-[#0D9488]' : 'bg-violet-500'}`} />
                <span className="flex-1 min-w-0"><span className="block truncate">{m.discreto ? 'Otro' : m.concepto}</span>
                  <span className="block text-[11.5px] text-zinc-400 truncate">{m.tipo === 'negocio' ? 'Negocio' : 'Personal'}{m.detalle ? ` · ${m.detalle}` : ''}</span></span>
                <span className="tabular-nums font-semibold">{$(m.monto)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {sel && <DetallePago i={sel} tc={d.tc} empleados={d.empleados} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
    </div>
  )
}
