'use client'
// Pagos · Resumen: hoy, semana o mes. Negocio (Finanzas) y personal, en qué se va y comparación con el mes pasado.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import { inicioSemana, sumarDias } from '@/lib/calendario/motor'
import { usePagos, movimientos, sumar, hoyTJ, finMes, MESES, $, CAT_LABEL, type Mvto } from '@/components/pagos/comun'

type Periodo = 'hoy' | 'semana' | 'mes'

function Barra({ t, v, max, color, extra }: { t: string; v: number; max: number; color: string; extra?: React.ReactNode }) {
  return (
    <div className="mb-2.5 text-[13px]">
      <div className="flex justify-between gap-2"><span className="truncate">{t}{extra}</span><span className="tabular-nums flex-none">{$(v)}</span></div>
      <div className="h-1.5 rounded-full bg-zinc-100 mt-1 overflow-hidden"><i className="block h-full" style={{ width: `${(v / Math.max(1, max)) * 100}%`, background: color }} /></div>
    </div>
  )
}

export default function PagosResumen() {
  const hoy = hoyTJ()
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [y, m] = mes.split('-').map(Number)
  const prevMes = (() => { const t = new Date(Date.UTC(y, m - 2, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}` })()
  const { d, error, cargando } = usePagos(mes)
  const { d: dPrev } = usePagos(periodo === 'mes' ? prevMes : '')
  const [verDisc, setVerDisc] = useState(false)

  const rango = periodo === 'hoy' ? [hoy, hoy] : periodo === 'semana' ? [inicioSemana(hoy), sumarDias(inicioSemana(hoy), 6)] : [`${mes}-01`, finMes(mes)]
  const r = useMemo(() => {
    if (!d) return null
    const mov = movimientos(d, rango[0], rango[1])
    const neg = mov.filter(x => x.tipo === 'negocio'), per = mov.filter(x => x.tipo === 'personal'), ing = mov.filter(x => x.tipo === 'ingreso')
    // Negocio por categoría (de Finanzas)
    const porCat = new Map<string, number>()
    for (const f of d.finanzasRows) if (f.fecha >= rango[0] && f.fecha <= rango[1]) porCat.set(f.categoria, (porCat.get(f.categoria) ?? 0) + Number(f.monto))
    // Personal por concepto (los discretos van a "Otros")
    const porConc = new Map<string, { v: number; n: number }>()
    let disc = 0, discIng = 0
    for (const x of per) { if (x.discreto) { disc += x.monto; continue } const k = x.concepto.toUpperCase(); const a = porConc.get(k) ?? { v: 0, n: 0 }; a.v += x.monto; a.n++; porConc.set(k, a) }
    for (const x of ing) if (x.discreto) discIng += x.monto
    return {
      neg: sumar(mov, 'negocio'), per: sumar(mov, 'personal'), ing: sumar(mov, 'ingreso'),
      porCat: [...porCat.entries()].sort((a, b) => b[1] - a[1]),
      porConc: [...porConc.entries()].sort((a, b) => b[1].v - a[1].v),
      disc, discIng, nNeg: neg.length, nPer: per.length,
      ingresos: ing.filter(x => !x.discreto) as Mvto[],
    }
  }, [d, rango[0], rango[1]])  // eslint-disable-line react-hooks/exhaustive-deps

  const prev = useMemo(() => {
    if (!dPrev || periodo !== 'mes') return null
    const mov = movimientos(dPrev, `${prevMes}-01`, finMes(prevMes))
    return { neg: sumar(mov, 'negocio'), per: sumar(mov, 'personal') }
  }, [dPrev, periodo, prevMes])
  const dif = (a: number, b: number) => b > 0 ? Math.round(((a - b) / b) * 100) : null

  const mover = (k: number) => { const t = new Date(Date.UTC(y, m - 1 + k, 1)); setMes(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`) }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold tracking-tight">Resumen</h1>
        {periodo === 'mes' && (
          <span className="flex items-center text-[14px] text-zinc-500">
            <button onClick={() => mover(-1)} className="p-1" aria-label="Mes anterior"><ChevronLeft className="w-4 h-4" /></button>
            <span className="capitalize min-w-[84px] text-center">{MESES[m - 1]}</span>
            <button onClick={() => mover(1)} className="p-1" aria-label="Mes siguiente"><ChevronRight className="w-4 h-4" /></button>
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 bg-zinc-100 rounded-xl p-1 text-[13px]">
        {([['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes']] as [Periodo, string][]).map(([k, t]) => (
          <button key={k} onClick={() => { setPeriodo(k); if (k !== 'mes') setMes(hoy.slice(0, 7)) }} className={`py-1.5 rounded-lg ${periodo === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t}</button>
        ))}
      </div>

      {error && <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>}
      {cargando && !d && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>}

      {r && (
        <>
          <section className="bg-white border border-zinc-200 rounded-2xl p-4">
            <p className="text-[12.5px] text-zinc-500">Gastado {periodo === 'hoy' ? 'hoy' : periodo === 'semana' ? 'esta semana' : `en ${MESES[m - 1]}`}</p>
            <p className="text-[30px] font-semibold tracking-tight tabular-nums">{$(r.neg + r.per)}</p>
            <div className="flex justify-between text-[13.5px] mt-1"><span><i className="inline-block w-2 h-2 rounded-full bg-[#0D9488] mr-1.5" />Negocio · {r.nNeg}</span><span className="tabular-nums">{$(r.neg)}{prev && dif(r.neg, prev.neg) != null ? <span className="text-[11.5px] text-zinc-400 ml-1.5">{dif(r.neg, prev.neg)! > 0 ? '+' : ''}{dif(r.neg, prev.neg)}% vs {MESES[(m + 10) % 12].slice(0, 3)}</span> : null}</span></div>
            <div className="flex justify-between text-[13.5px] mt-1"><span><i className="inline-block w-2 h-2 rounded-full bg-violet-500 mr-1.5" />Personal · {r.nPer}</span><span className="tabular-nums">{$(r.per)}{prev && dif(r.per, prev.per) != null ? <span className="text-[11.5px] text-zinc-400 ml-1.5">{dif(r.per, prev.per)! > 0 ? '+' : ''}{dif(r.per, prev.per)}% vs {MESES[(m + 10) % 12].slice(0, 3)}</span> : null}</span></div>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-4">
            <h2 className="text-[14px] font-semibold mb-2.5">Negocio · en qué se va</h2>
            {r.porCat.length ? r.porCat.map(([k, v]) => <Barra key={k} t={CAT_LABEL[k] ?? k} v={v} max={r.porCat[0][1]} color="#0D9488" />)
              : <p className="text-[13px] text-zinc-400">Sin egresos en Finanzas en este periodo.</p>}
            <p className="text-[11px] text-zinc-400 mt-1">Sale de Finanzas (sin caja ni retiros).</p>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-4">
            <h2 className="text-[14px] font-semibold mb-2.5">Personal · en qué se va</h2>
            {r.porConc.length ? r.porConc.slice(0, 12).map(([k, x]) => (
              <Barra key={k} t={`${k} · ${x.n}`} v={x.v} max={r.porConc[0][1].v} color="#8B5CF6"
                extra={x.n >= 5 && x.v / x.n <= 250 ? <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">hormiga</span> : null} />
            )) : <p className="text-[13px] text-zinc-400">Sin gastos personales en este periodo.</p>}
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-4 text-[13.5px]">
            <h2 className="text-[14px] font-semibold mb-1.5">Ingresos extra</h2>
            {r.ingresos.length ? r.ingresos.map(x => <p key={x.key} className="flex justify-between py-1"><span>{x.concepto}</span><span className="tabular-nums text-green-700">+{$(x.monto)}</span></p>)
              : <p className="text-zinc-400">Ninguno.</p>}
            {(r.disc > 0 || r.discIng > 0) && (
              <button onClick={() => setVerDisc(!verDisc)} className="w-full flex justify-between items-center text-[12px] text-zinc-400 mt-2 pt-2 border-t border-zinc-100">
                <span className="flex items-center gap-1">{verDisc ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}Otros (discretos)</span>
                <span className="tabular-nums">{verDisc ? `−${$(r.disc)} · +${$(r.discIng)} · neto ${$(r.discIng - r.disc)}` : 'Toca para ver'}</span>
              </button>
            )}
          </section>
        </>
      )}
    </div>
  )
}
