'use client'
// Boceto 8 · Resumen y diagnóstico + guía para el paciente + Hacer venta
import { useState } from 'react'
import { PRUEBA } from '@/lib/examen/catalogo'
import type { PruebasEstado, Ojo } from '@/lib/examen/tipos'
import { avTexto, num, fmtD, type RxFinal, type Resultado, type UnidadAV } from '@/lib/examen/calculos'
import { TablaRx } from './CapturaPrueba'
import { CampoGrad } from './CampoGrad'
import { Glasses, Stethoscope, Bell, MessageSquare, ListChecks, ShoppingBag, Pencil, X, Plus, CircleCheck, AlertCircle, AlertTriangle } from 'lucide-react'

export type CierreResumen = {
  diagnosticos: string[]
  tipoReceta: 'Lejos' | 'Cerca' | 'Progresivo' | 'Bifocal'
  revisionMeses: number
  seguimientos: number[]          // citas de seguimiento en meses (1, 3, 6, 12)
  observaciones: string
}

const delta = (a: string, b: string | undefined) => {
  const x = num(a), y = num(b)
  if (x === null || y === null) return null
  const d = Math.round((x - y) * 100) / 100
  return Math.abs(d) < 0.01 ? null : fmtD(d)
}

export function ResumenExamen({ rx, setRx, res, cierre, setCierre, anterior, pruebas, unidadAV, cilPos, externa, guardando, onGuardar, onVenta, onAtras }: {
  rx: RxFinal; setRx: (r: RxFinal) => void; res: Resultado
  cierre: CierreResumen; setCierre: (c: CierreResumen) => void
  anterior: { fecha: string; od: Ojo; oi: Ojo; add: string } | null
  pruebas: PruebasEstado | null; unidadAV: UnidadAV; cilPos: boolean; externa?: boolean
  guardando: boolean; onGuardar: () => void; onVenta: () => void; onAtras?: () => void
}) {
  const [editando, setEditando] = useState(false)
  const [nuevoDx, setNuevoDx] = useState('')
  const card = 'bg-white border border-zinc-200 rounded-2xl p-4'
  const h = 'flex items-center gap-2 text-[14px] font-semibold text-zinc-900 mb-3'

  const celda = (lado: 'od' | 'oi', k: keyof Ojo) => {
    const v = rx[lado][k]
    const d = k !== 'eje' && anterior ? delta(v, anterior[lado][k]) : null
    return <td className="py-2 text-center tabular-nums">{k === 'eje' ? (v ? `${v}°` : '—') : (v ? v.replace('-', '−') : '—')}
      {d && <span className="ml-1 text-[10.5px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">{d.replace('-', '−')}</span>}</td>
  }

  return (
    <div className="space-y-3">
      <section className={card}>
        <div className="flex items-center justify-between mb-2">
          <h3 className={h + ' mb-0'}><Glasses className="w-[18px] h-[18px] text-[#0D9488]" />Graduación final {externa && <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 font-medium">Externa</span>}</h3>
          <div className="flex items-center gap-3">
            {anterior && <span className="text-[12px] text-zinc-500">vs. receta anterior ({anterior.fecha})</span>}
            <button onClick={() => setEditando(!editando)} className="flex items-center gap-1 text-[13px] text-[#0D9488]"><Pencil className="w-3.5 h-3.5" />{editando ? 'Listo' : 'Editar'}</button>
          </div>
        </div>
        {editando ? (
          <div className="space-y-3">
            <TablaRx d={{ od: rx.od, oi: rx.oi }} onChange={d => setRx({ ...rx, od: d.od as Ojo, oi: d.oi as Ojo })} modo="teclado" cilPos={cilPos} />
            <div className="grid grid-cols-3 gap-2 max-w-md">
              <label className="text-[11.5px] text-zinc-500">ADD<CampoGrad modo="teclado" tipo="add" valor={rx.add} onChange={v => setRx({ ...rx, add: v })} titulo="ADD" /></label>
              {rx.dp_od || rx.dp_oi ? <>
                <label className="text-[11.5px] text-zinc-500">DP OD<CampoGrad modo="teclado" tipo="dpojo" valor={rx.dp_od} onChange={v => setRx({ ...rx, dp_od: v })} titulo="DP OD" /></label>
                <label className="text-[11.5px] text-zinc-500">DP OI<CampoGrad modo="teclado" tipo="dpojo" valor={rx.dp_oi} onChange={v => setRx({ ...rx, dp_oi: v })} titulo="DP OI" /></label>
              </> : <label className="text-[11.5px] text-zinc-500">DP total<CampoGrad modo="teclado" tipo="dp" valor={rx.dp_total} onChange={v => setRx({ ...rx, dp_total: v })} titulo="DP total" /></label>}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] min-w-[460px]">
              <thead><tr className="text-[11.5px] text-zinc-500"><th className="text-left font-normal py-1"></th><th className="font-normal">Esfera</th><th className="font-normal">Cilindro</th><th className="font-normal">Eje</th><th className="font-normal">ADD</th><th className="font-normal">AV</th><th className="font-normal">DP</th></tr></thead>
              <tbody>
                {(['od', 'oi'] as const).map(l => (
                  <tr key={l} className="border-t border-zinc-100">
                    <td className="py-2 font-semibold">{l.toUpperCase()}</td>
                    {celda(l, 'esfera')}{celda(l, 'cilindro')}{celda(l, 'eje')}
                    <td className="text-center tabular-nums">{rx.add || '—'}</td>
                    <td className="text-center">{avTexto(l === 'od' ? rx.av_od : rx.av_oi, unidadAV)}</td>
                    <td className="text-center tabular-nums">{rx.dp_od || rx.dp_oi ? ((l === 'od' ? rx.dp_od : rx.dp_oi) || '—') : (l === 'od' ? (rx.dp_total ? `${rx.dp_total} total` : '—') : '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="text-[12px] text-zinc-500">Tipo de receta</span>
          {(['Lejos', 'Cerca', 'Progresivo', 'Bifocal'] as const).map(t => (
            <button key={t} onClick={() => setCierre({ ...cierre, tipoReceta: t })}
              className={`px-3 py-1 rounded-full text-[12.5px] border ${cierre.tipoReceta === t ? 'bg-[#0B0E14] text-white border-[#0B0E14]' : 'border-zinc-300 text-zinc-600'}`}>{t}</button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-3">
        <section className={card}>
          <h3 className={h}><Stethoscope className="w-[18px] h-[18px] text-[#0D9488]" />Diagnóstico</h3>
          {res.od && <p className="flex justify-between py-2 text-[13.5px]"><span><b>OD</b> · {res.od.nombre}</span>{res.od.grado && <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-teal-50 text-[#0D9488]">{res.od.grado}</span>}</p>}
          {res.oi && <p className="flex justify-between py-2 border-t border-zinc-100 text-[13.5px]"><span><b>OI</b> · {res.oi.nombre}</span>{res.oi.grado && <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-teal-50 text-[#0D9488]">{res.oi.grado}</span>}</p>}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {cierre.diagnosticos.map(d => (
              <span key={d} className="flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full bg-zinc-100 text-[12.5px]">{d}
                <button onClick={() => setCierre({ ...cierre, diagnosticos: cierre.diagnosticos.filter(x => x !== d) })} aria-label="Quitar" className="text-zinc-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button></span>
            ))}
            <form onSubmit={e => { e.preventDefault(); const t = nuevoDx.trim(); if (t && !cierre.diagnosticos.includes(t)) setCierre({ ...cierre, diagnosticos: [...cierre.diagnosticos, t] }); setNuevoDx('') }} className="flex items-center gap-1">
              <input value={nuevoDx} onChange={e => setNuevoDx(e.target.value)} placeholder="Agregar diagnóstico" className="px-3 py-1 rounded-full border border-zinc-300 text-[12.5px] w-40 focus:outline-none" />
              <button aria-label="Agregar" className="text-[#0D9488]"><Plus className="w-4 h-4" /></button>
            </form>
          </div>
          <p className="text-[11.5px] text-zinc-400 mt-2">Sugerido por el sistema · la optometrista puede editarlo</p>
        </section>

        <section className={card}>
          <h3 className={h}><Bell className="w-[18px] h-[18px] text-[#0D9488]" />Alertas</h3>
          <div className="space-y-2 text-[13px]">
            {res.alertas.filter(a => a.nivel !== 'nota').length === 0 && <p className="flex gap-2 text-zinc-700"><CircleCheck className="w-4 h-4 text-green-600 flex-none mt-0.5" />Sin alertas</p>}
            {res.alertas.filter(a => a.nivel !== 'nota').map(a => (
              <p key={a.texto} className={`flex gap-2 ${a.nivel === 'roja' ? 'text-red-700' : 'text-zinc-700'}`}>
                {a.nivel === 'roja' ? <AlertTriangle className="w-4 h-4 flex-none mt-0.5" /> : <AlertCircle className="w-4 h-4 text-amber-600 flex-none mt-0.5" />}{a.texto}</p>
            ))}
            {res.alertas.filter(a => a.nivel === 'nota').map(a => <p key={a.texto} className="text-[12px] text-zinc-400 pl-6">{a.texto}</p>)}
          </div>
          <div className="border-t border-zinc-100 mt-3 pt-3">
            <p className="text-[13px] mb-2">Seguimiento</p>
            <div className="flex flex-wrap gap-1.5">
              {[1, 3, 6, 12].map(m => {
                const on = cierre.seguimientos.includes(m)
                return <button key={m} onClick={() => setCierre({ ...cierre, seguimientos: on ? cierre.seguimientos.filter(x => x !== m) : [...cierre.seguimientos, m].sort((a, b) => a - b) })}
                  className={`px-3 py-1 rounded-full text-[12.5px] border ${on ? 'bg-teal-50 border-teal-300 text-[#0D9488] font-semibold' : 'border-zinc-300 text-zinc-500'}`}>{m === 1 ? '1 mes' : `${m} meses`}</button>
              })}
            </div>
          </div>
        </section>
      </div>

      <section className={card + ' border-teal-200'}>
        <h3 className={h}><MessageSquare className="w-[18px] h-[18px] text-[#0D9488]" />Cómo explicárselo al paciente</h3>
        <ul className="space-y-2">
          {res.guia.map(g => <li key={g} className="flex gap-2.5 text-[14px] leading-relaxed text-zinc-800"><span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] mt-2.5 flex-none" />“{g}”</li>)}
        </ul>
      </section>

      {pruebas && pruebas.orden.length > 0 && (
        <section className={card}>
          <h3 className={h}><ListChecks className="w-[18px] h-[18px] text-[#0D9488]" />Pruebas</h3>
          <div className="flex flex-wrap gap-1.5">
            {pruebas.orden.map(id => {
              const e = pruebas.estado[id]
              return <span key={id} className={`text-[12px] px-2.5 py-1 rounded-full border ${e === 'realizada' ? 'border-zinc-200 text-zinc-800' : 'border-zinc-200 text-zinc-400'}`}>
                {e === 'realizada' ? '✓ ' : '— '}{PRUEBA[id]?.nombre}{e !== 'realizada' ? ' (omitida)' : ''}</span>
            })}
          </div>
        </section>
      )}

      <section className={card}>
        <h3 className={h}>Observaciones de la receta</h3>
        <textarea value={cierre.observaciones} onChange={e => setCierre({ ...cierre, observaciones: e.target.value })} rows={2}
          className="w-full px-3 py-2 text-[14px] border border-zinc-300 rounded-xl focus:outline-none focus:border-[#0D9488] resize-none" />
      </section>

      <div className="flex flex-wrap gap-2 pt-1">
        {onAtras && <button onClick={onAtras} className="px-4 py-3 rounded-xl border border-zinc-300 text-[14px] text-zinc-700">← Pruebas</button>}
        <button disabled={guardando} onClick={onGuardar} className="px-4 py-3 rounded-xl border border-zinc-300 text-[14px] text-zinc-700 disabled:opacity-40">Guardar y cerrar</button>
        <button disabled={guardando} onClick={onVenta} className="flex-1 min-w-[200px] py-3 rounded-xl bg-[#0B0E14] text-white text-[15px] font-semibold flex items-center justify-center gap-2 disabled:opacity-40">
          <ShoppingBag className="w-4 h-4" />{guardando ? 'Guardando…' : 'Hacer venta →'}</button>
      </div>
    </div>
  )
}
