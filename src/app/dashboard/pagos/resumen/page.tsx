'use client'
// Pagos · Resumen: dona de en qué se fue, comparación con el mes pasado y lo personal con íconos.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import { inicioSemana, sumarDias } from '@/lib/calendario/motor'
import { usePagos, movimientos, sumar, hoyTJ, finMes, MESES, $, CAT_LABEL, ICONO_CAT, Dona, card } from '@/components/pagos/comun'

type Periodo = 'hoy' | 'semana' | 'mes'
const COLORES = ['#0D9488', '#14B8A6', '#5EEAD4', '#0F766E', '#99F6E4']
const MORADO = '#8B5CF6'

export default function PagosResumen() {
  const hoy = hoyTJ()
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [y, m] = mes.split('-').map(Number)
  const prevMes = (() => { const t = new Date(Date.UTC(y, m - 2, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}` })()
  const { d, error, cargando } = usePagos(mes)
  const { d: dPrev } = usePagos(periodo === 'mes' ? prevMes : '')
  const [verDisc, setVerDisc] = useState(false)

  const [r0, r1] = periodo === 'hoy' ? [hoy, hoy] : periodo === 'semana' ? [inicioSemana(hoy), sumarDias(inicioSemana(hoy), 6)] : [`${mes}-01`, finMes(mes)]
  const r = useMemo(() => {
    if (!d) return null
    const mov = movimientos(d, r0, r1)
    const per = mov.filter(x => x.tipo === 'personal'), ing = mov.filter(x => x.tipo === 'ingreso')
    const porCat = new Map<string, number>()
    for (const f of d.finanzasRows) if (f.fecha >= r0 && f.fecha <= r1) porCat.set(f.categoria, (porCat.get(f.categoria) ?? 0) + Number(f.monto))
    const cats = [...porCat.entries()].sort((a, b) => b[1] - a[1])
    const porConc = new Map<string, { v: number; n: number }>()
    let disc = 0, discIng = 0
    for (const x of per) { if (x.discreto) { disc += x.monto; continue } const k = x.concepto.toUpperCase(); const a = porConc.get(k) ?? { v: 0, n: 0 }; a.v += x.monto; a.n++; porConc.set(k, a) }
    for (const x of ing) if (x.discreto) discIng += x.monto
    const neg = sumar(mov, 'negocio'), pers = sumar(mov, 'personal')
    // Dona: 4 categorías más grandes del negocio + "Otros" + Personal
    const top = cats.slice(0, 4), resto = cats.slice(4).reduce((s, c) => s + c[1], 0)
    const partes: [string, number, string][] = [
      ...top.map(([k, v], i) => [CAT_LABEL[k] ?? k, v, COLORES[i]] as [string, number, string]),
      ...(resto > 0 ? [['Otros', resto, '#D4D4D8'] as [string, number, string]] : []),
      ...(pers > 0 ? [['Personal', pers, MORADO] as [string, number, string]] : []),
    ]
    return {
      neg, per: pers, total: neg + pers, cats, partes, disc, discIng,
      porConc: [...porConc.entries()].sort((a, b) => b[1].v - a[1].v),
      ingresos: ing.filter(x => !x.discreto), totIng: ing.filter(x => !x.discreto).reduce((s, x) => s + x.monto, 0),
    }
  }, [d, r0, r1])

  const prev = useMemo(() => {
    if (!dPrev || periodo !== 'mes') return null
    const mov = movimientos(dPrev, `${prevMes}-01`, finMes(prevMes))
    return { neg: sumar(mov, 'negocio'), per: sumar(mov, 'personal') }
  }, [dPrev, periodo, prevMes])
  const dif = (a: number, b?: number) => b && b > 0 ? Math.round(((a - b) / b) * 100) : null
  const mover = (k: number) => { const t = new Date(Date.UTC(y, m - 1 + k, 1)); setMes(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`) }
  const corto = (n: number) => n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : $(n)

  const Comparar = ({ t, v, p }: { t: string; v: number; p?: number }) => {
    const x = dif(v, p)
    return (
      <div className="flex justify-between items-center py-2.5 text-[14px]">
        <span>{t}</span>
        <span className="tabular-nums font-semibold">{$(v)}{x != null && <span className={`ml-2 text-[11.5px] font-semibold px-1.5 py-0.5 rounded-full ${x > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{x > 0 ? '+' : ''}{x}%</span>}</span>
      </div>
    )
  }

  return (
    <div className="space-y-3 pb-2">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight leading-tight">Resumen</h1>
        {periodo === 'mes' && (
          <span className="flex items-center text-[14px] text-zinc-500">
            <button onClick={() => mover(-1)} className="p-1.5 active:scale-90 transition-transform" aria-label="Mes anterior"><ChevronLeft className="w-4 h-4" /></button>
            <span className="capitalize min-w-[84px] text-center">{MESES[m - 1]}</span>
            <button onClick={() => mover(1)} className="p-1.5 active:scale-90 transition-transform" aria-label="Mes siguiente"><ChevronRight className="w-4 h-4" /></button>
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 bg-zinc-200/70 rounded-xl p-[3px] text-[13px]">
        {([['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes']] as [Periodo, string][]).map(([k, t]) => (
          <button key={k} onClick={() => { setPeriodo(k); if (k !== 'mes') setMes(hoy.slice(0, 7)) }} className={`py-1.5 rounded-[9px] transition-colors ${periodo === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-600'}`}>{t}</button>
        ))}
      </div>

      {error && <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>}
      {cargando && !d && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>}

      {r && (
        <>
          <section className={`${card} flex items-center gap-4`}>
            <Dona size={120} grosor={7} partes={r.partes.map(p => [p[1], p[2]] as [number, string])}>
              <span className="text-[17px] font-bold tracking-tight tabular-nums leading-none">{corto(r.total)}</span>
              <span className="text-[10.5px] text-zinc-400 mt-0.5">gastado</span>
            </Dona>
            <div className="flex-1 min-w-0 text-[12.5px] space-y-1">
              {r.partes.length === 0 && <p className="text-zinc-400">Sin gastos en este periodo.</p>}
              {r.partes.map(([t, v, col]) => (
                <div key={t} className="flex justify-between gap-2">
                  <span className="flex items-center gap-1.5 min-w-0"><i className="w-2 h-2 rounded-full flex-none" style={{ background: col }} /><span className="truncate">{t}</span></span>
                  <b className="tabular-nums">{Math.round((v / Math.max(1, r.total)) * 100)}%</b>
                </div>
              ))}
            </div>
          </section>

          <section className={`${card} divide-y divide-zinc-100`}>
            {periodo === 'mes' && <p className="text-[15px] font-semibold pb-1">vs {MESES[(m + 10) % 12]}</p>}
            <Comparar t="Negocio" v={r.neg} p={prev?.neg} />
            <Comparar t="Personal" v={r.per} p={prev?.per} />
          </section>

          {r.cats.length > 0 && (
            <section className={card}>
              <h2 className="text-[15px] font-semibold mb-1">Negocio</h2>
              <div className="divide-y divide-zinc-100">
                {r.cats.map(([k, v]) => (
                  <div key={k} className="flex items-center gap-3 py-2.5 text-[14px]">
                    <span className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-[16px] flex-none">{ICONO_CAT[k] ?? '•'}</span>
                    <span className="flex-1">{CAT_LABEL[k] ?? k}</span>
                    <span className="tabular-nums font-semibold">{$(v)}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-zinc-400 mt-1">De Finanzas, sin caja ni retiros.</p>
            </section>
          )}

          <section className={card}>
            <h2 className="text-[15px] font-semibold mb-1">Personal · lo que más se va</h2>
            {r.porConc.length === 0 && <p className="text-[13.5px] text-zinc-400 py-1">Sin gastos personales en este periodo.</p>}
            <div className="divide-y divide-zinc-100">
              {r.porConc.slice(0, 10).map(([k, x]) => (
                <div key={k} className="flex items-center gap-3 py-2.5 text-[14px]">
                  <span className="w-9 h-9 rounded-xl bg-violet-50 flex items-center justify-center text-[13px] font-semibold text-violet-700 flex-none">{x.n}×</span>
                  <span className="flex-1 min-w-0 truncate capitalize">{k.toLowerCase()}{x.n >= 5 && x.v / x.n <= 250 && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 normal-case">hormiga</span>}</span>
                  <span className="tabular-nums font-semibold">{$(x.v)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={card}>
            <div className="flex justify-between items-baseline"><h2 className="text-[15px] font-semibold">Ingresos extra</h2><span className="text-[13px] font-semibold text-emerald-700 tabular-nums">+{$(r.totIng)}</span></div>
            {r.ingresos.map(x => <p key={x.key} className="flex justify-between py-1.5 text-[13.5px]"><span className="capitalize">{x.concepto.toLowerCase()}</span><span className="tabular-nums">+{$(x.monto)}</span></p>)}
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
