'use client'
// Equipo → Nómina (solo administrador): la pre-nómina de la semana que acaba de terminar,
// calculada desde el checador, con tus ajustes (+ bono, − adelanto). Corte: domingo.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Loader2, ChevronDown, Plus, X, AlertTriangle } from 'lucide-react'
import RequireRol from '@/components/RequireRol'
import { calcularNomina, type FilaAsis, type Ajuste } from '@/lib/nomina/calculo'

type Datos = { ok: boolean; error?: string; hoy: string; lunes: string; dias: string[]; enCurso: boolean; sinTabla: boolean; minimo: number
  filas: (FilaAsis & { rol: string; bajoMinimo: boolean; dia_pago: string | null })[]; ajustes: { usuario_id: string; incluir_extra: boolean; ajustes: Ajuste[]; estado: string }[] }

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const sumar = (f: string, n: number) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const $ = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fCorta = (f: string) => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1]}`

export default function NominaPage() {
  return <RequireRol roles={['administrador']}><Nomina /></RequireRol>
}

function Nomina() {
  const [lunes, setLunes] = useState<string | null>(null)
  const [d, setD] = useState<Datos | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const cargar = useCallback(async () => {
    const j = await fetch(`/api/nomina${lunes ? `?lunes=${lunes}` : ''}`).then(r => r.json()).catch(() => ({ ok: false, error: 'Sin conexión' }))
    setD(j); if (j.ok && !lunes) setLunes(j.lunes)
  }, [lunes])
  useEffect(() => { cargar() }, [cargar])

  const guardar = async (usuario_id: string, cambio: { incluir_extra?: boolean; ajustes?: Ajuste[] }) => {
    if (!d) return
    // Al momento en pantalla, luego se guarda
    setD({ ...d, ajustes: [...d.ajustes.filter(a => a.usuario_id !== usuario_id), { usuario_id, incluir_extra: cambio.incluir_extra ?? d.ajustes.find(a => a.usuario_id === usuario_id)?.incluir_extra ?? false, ajustes: cambio.ajustes ?? d.ajustes.find(a => a.usuario_id === usuario_id)?.ajustes ?? [], estado: 'borrador' }] })
    await fetch('/api/nomina', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lunes: d.lunes, usuario_id, ...cambio }) })
  }

  if (!d) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d.ok) return <p className="m-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{d.error}</p>

  const filas = d.filas.map(f => {
    const aj = d.ajustes.find(a => a.usuario_id === f.id)
    return { f, aj, c: calcularNomina(f, { incluirExtra: aj?.incluir_extra ?? false, ajustes: aj?.ajustes ?? [] }) }
  })
  const total = filas.reduce((t, x) => t + x.c.total, 0)

  return (
    <div className="max-w-4xl mx-auto pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight leading-tight">Pre-nómina</h1>
          <div className="flex items-center gap-1 text-[14px] text-zinc-500 mt-0.5">
            <button onClick={() => setLunes(sumar(d.lunes, -7))} aria-label="Semana anterior" className="w-7 h-7 rounded-lg hover:bg-zinc-200/60 flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button>
            <span>Semana {fCorta(d.dias[0])} – {fCorta(d.dias[6])} {d.enCurso ? '· en curso (estimado)' : '· corte domingo'}</span>
            <button onClick={() => setLunes(sumar(d.lunes, 7))} aria-label="Semana siguiente" className="w-7 h-7 rounded-lg hover:bg-zinc-200/60 flex items-center justify-center"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[12.5px] text-zinc-500">Total a pagar</p>
          <p className="text-[28px] font-bold tracking-tight tabular-nums">{$(total)}</p>
        </div>
      </div>

      {d.sinTabla && <p className="mt-4 px-4 py-3 rounded-xl bg-amber-50 text-[13px] text-amber-800">Para guardar ajustes falta correr nomina_1_prenomina.sql en Supabase. El cálculo sí se ve.</p>}
      <p className="mt-4 px-4 py-3 rounded-2xl bg-zinc-100 text-[13px] text-zinc-600">Vista previa: el pago todavía se registra en Pagos como hasta ahora. Calculado desde el checador; revísalo en <Link href="/dashboard/asistencia" className="underline">Asistencia</Link> si algo no cuadra.</p>

      <div className="mt-4 bg-white rounded-[22px] border border-[#EDEDEA] divide-y divide-[#F3F3F1]">
        {filas.map(({ f, aj, c }) => {
          const on = abierto === f.id
          return (
            <div key={f.id}>
              <button onClick={() => setAbierto(on ? null : f.id)} className="w-full flex items-center gap-3 px-5 py-4 text-left">
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold">{f.apodo || f.nombre.split(' ')[0]}</span>
                  <span className="block text-[12px] text-zinc-400">{f.dias.filter(x => x.estado === 'trabajado').length} días trabajados · ${f.sueldo_diario.toFixed(2)} diario{f.dia_pago ? ` · paga el ${f.dia_pago}` : ''}</span>
                  {c.avisos.length > 0 && <span className="block text-[12px] text-amber-700 truncate">{c.avisos[0]}{c.avisos.length > 1 ? ` +${c.avisos.length - 1}` : ''}</span>}
                </span>
                <span className="text-[18px] font-bold tabular-nums">{$(c.total)}</span>
                <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform ${on ? 'rotate-180' : ''}`} />
              </button>
              {on && <Detalle f={f} c={c} aj={aj?.ajustes ?? []} incluirExtra={aj?.incluir_extra ?? false} bajoMinimo={f.bajoMinimo} minimo={d.minimo} guardar={x => guardar(f.id, x)} />}
            </div>
          )
        })}
      </div>
      <p className="text-[12px] text-zinc-400 mt-3">Reglas de la Ley Federal del Trabajo: séptimo proporcional (art. 72), prima dominical 25% (art. 71), descanso o festivo trabajado al doble (arts. 73 y 75), horas extra solo si las incluyes (doble hasta el tope semanal, triple después). Valídalas con tu contador.</p>
    </div>
  )
}

function Detalle({ f, c, aj, incluirExtra, bajoMinimo, minimo, guardar }: {
  f: FilaAsis; c: ReturnType<typeof calcularNomina>; aj: Ajuste[]; incluirExtra: boolean; bajoMinimo: boolean; minimo: number
  guardar: (x: { incluir_extra?: boolean; ajustes?: Ajuste[] }) => void
}) {
  const [concepto, setConcepto] = useState(''), [monto, setMonto] = useState(''), [signo, setSigno] = useState<1 | -1>(1)
  const agregar = () => { const m = Number(monto); if (!m) return; guardar({ ajustes: [...aj, { concepto: concepto.trim() || (signo > 0 ? 'Bono' : 'Adelanto'), monto: signo * Math.abs(m) }] }); setConcepto(''); setMonto('') }
  return (
    <div className="px-5 pb-5">
      {bajoMinimo && <p className="mb-3 flex gap-2 text-[12.5px] text-red-700 bg-red-50 rounded-xl px-3 py-2"><AlertTriangle className="w-4 h-4 flex-none" />Su sueldo diario está abajo del mínimo de la zona fronteriza (${minimo.toFixed(2)}).</p>}
      <div className="rounded-2xl bg-[#FAFAF9] px-4 py-2">
        {c.lineas.map((l, i) => (
          <div key={i} className="flex items-center justify-between gap-3 py-2 border-t border-[#F0F0EE] first:border-0 text-[13.5px]">
            <span><span className="font-medium">{l.concepto}</span> <span className="text-zinc-400">· {l.detalle}</span></span>
            <span className="flex items-center gap-2 tabular-nums">{$(l.monto)}
              {l.detalle === 'ajuste' && <button onClick={() => guardar({ ajustes: aj.filter(a => !(a.concepto === l.concepto && a.monto === l.monto)) })} aria-label="Quitar ajuste" className="text-zinc-300 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>}</span>
          </div>
        ))}
        <div className="flex justify-between py-2.5 border-t border-zinc-200 text-[15px] font-bold"><span>Total</span><span className="tabular-nums">{$(c.total)}</span></div>
      </div>
      {c.avisos.length > 0 && <div className="mt-2 text-[12.5px] text-amber-700 space-y-0.5">{c.avisos.map(a => <p key={a}>{a}</p>)}</div>}
      {c.extraHoras > 0 && <label className="mt-3 flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={incluirExtra} onChange={e => guardar({ incluir_extra: e.target.checked })} />Pagar las {c.extraHoras} h de más como horas extra</label>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex bg-zinc-100 rounded-lg p-0.5 text-[12.5px]">
          <button onClick={() => setSigno(1)} className={`px-2.5 py-1 rounded-md ${signo > 0 ? 'bg-white font-semibold shadow-sm' : 'text-zinc-500'}`}>+ Suma</button>
          <button onClick={() => setSigno(-1)} className={`px-2.5 py-1 rounded-md ${signo < 0 ? 'bg-white font-semibold shadow-sm' : 'text-zinc-500'}`}>− Resta</button>
        </div>
        <input value={concepto} onChange={e => setConcepto(e.target.value)} placeholder={signo > 0 ? 'Bono, comisión…' : 'Adelanto, préstamo…'} className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border border-zinc-200 text-[13.5px]" />
        <input value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="$0" className="w-24 px-3 py-2 rounded-xl border border-zinc-200 text-[13.5px]" />
        <button onClick={agregar} disabled={!Number(monto)} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-zinc-900 text-white text-[13px] font-semibold disabled:opacity-30"><Plus className="w-3.5 h-3.5" />Agregar</button>
      </div>
      <p className="text-[11.5px] text-zinc-400 mt-2">Días: {f.dias.map(x => x.estado === 'trabajado' ? 'T' : x.estado === 'descanso' ? 'D' : x.estado === 'falta' ? 'F' : x.estado === 'festivo' ? 'Fe' : x.estado === 'vacaciones' ? 'V' : '·').join(' ')} (lun → dom)</p>
    </div>
  )
}
