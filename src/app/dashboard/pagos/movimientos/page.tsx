'use client'
// Pagos · Movimientos: historial de todo lo registrado (gastos e ingresos personales, pagos fijos
// personales marcados y egresos del negocio), con buscador por concepto, filtros y edición.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Search, X, Utensils, Building2, ArrowUpRight, CalendarCheck, FlaskConical } from 'lucide-react'
import type { Item } from '@/lib/calendario/motor'
import {
  usePagos, post, Hoja, inp, lbl, $, MESES, fechaLarga, finMes, hoyTJ, CATS_FIN, CAT_LABEL, METODOS, SUCURSALES,
  DetallePago, Chips, card, type Mov, type FilaFin,
} from '@/components/pagos/comun'

type Fila =
  | { k: string; tipo: 'personal' | 'ingreso'; fecha: string; concepto: string; monto: number; detalle: string; mov: Mov }
  | { k: string; tipo: 'negocio'; fecha: string; concepto: string; monto: number; detalle: string; fin: FilaFin; lab: boolean }
  | { k: string; tipo: 'fijo'; fecha: string; concepto: string; monto: number; detalle: string; item: Item }

type Filtro = 'todo' | 'personal' | 'negocio' | 'ingreso'

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function PagosMovimientos() {
  const hoy = hoyTJ()
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const { d, error, cargando, recargar } = usePagos(mes)
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const [vista, setVista] = useState<'lista' | 'concepto'>('lista')
  const [sel, setSel] = useState<Fila | null>(null)
  const [y, m] = mes.split('-').map(Number)
  const mover = (k: number) => { const t = new Date(Date.UTC(y, m - 1 + k, 1)); setMes(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`) }

  const filas = useMemo<Fila[]>(() => {
    if (!d) return []
    const ini = `${mes}-01`, fin = finMes(mes)
    const en = (f?: string | null) => !!f && f >= ini && f <= fin
    const out: Fila[] = []
    for (const mv of d.personal) if (en(mv.fecha)) {
      const pesos = mv.moneda === 'USD' ? Number(mv.monto) * d.tc : Number(mv.monto)
      out.push({ k: 'p' + mv.id, tipo: mv.tipo === 'ingreso' ? 'ingreso' : 'personal', fecha: mv.fecha, concepto: mv.concepto, monto: pesos, mov: mv,
        detalle: ['Personal', mv.tipo === 'ingreso' ? 'Ingreso' : null, METODOS.find(x => x[0] === mv.metodo_pago)?.[1], mv.moneda === 'USD' ? `US$${Number(mv.monto)}` : null].filter(Boolean).join(' · ') })
    }
    for (const f of d.finanzasRows ?? []) if (en(f.fecha)) {
      const lab = String(f.id).startsWith('lab-')
      out.push({ k: 'f' + f.id, tipo: 'negocio', fecha: f.fecha, concepto: f.concepto || CAT_LABEL[f.categoria] || 'Egreso', monto: Number(f.monto), fin: f, lab,
        detalle: ['Óptica', CAT_LABEL[f.categoria] ?? f.categoria, f.sucursal && f.sucursal !== 'General' ? f.sucursal : null].filter(Boolean).join(' · ') })
    }
    for (const i of d.items) if (i.ambito === 'personal' && !i.presupuesto && i.origen !== 'deuda' && (i.estado === 'pagado' || i.estado === 'parcial') && en(i.fechaPago))
      out.push({ k: 'c' + i.key, tipo: 'fijo', fecha: i.fechaPago!, concepto: i.nombre, monto: Number(i.montoPagado ?? i.monto), item: i, detalle: 'Personal · Pago fijo' })
    return out.sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [d, mes])

  const nq = norm(q.trim())
  const vis = filas.filter(f => (filtro === 'todo' || (filtro === 'personal' ? f.tipo === 'personal' || f.tipo === 'fijo' : f.tipo === filtro))
    && (!nq || norm(f.concepto).includes(nq) || norm(f.detalle).includes(nq)))
  const gastado = vis.filter(f => f.tipo !== 'ingreso').reduce((s, f) => s + f.monto, 0)
  const ingresos = vis.filter(f => f.tipo === 'ingreso').reduce((s, f) => s + f.monto, 0)
  const porDia = new Map<string, Fila[]>()
  for (const f of vis) { if (!porDia.has(f.fecha)) porDia.set(f.fecha, []); porDia.get(f.fecha)!.push(f) }
  const porConcepto = [...vis.filter(f => f.tipo !== 'ingreso').reduce((mp, f) => {
    const k = f.concepto.trim().toUpperCase(); const a = mp.get(k) ?? { v: 0, n: 0 }; a.v += f.monto; a.n++; mp.set(k, a); return mp
  }, new Map<string, { v: number; n: number }>()).entries()].sort((a, b) => b[1].v - a[1].v)
  const maxC = porConcepto[0]?.[1].v ?? 1

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>

  return (
    <div className="space-y-3 lg:max-w-3xl lg:mx-auto pb-6">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-tight">Movimientos</h1>
          <div className="flex items-center gap-1 mt-0.5 text-[13px] text-zinc-500">
            <button onClick={() => mover(-1)} aria-label="Mes anterior" className="p-1 -ml-1"><ChevronLeft className="w-4 h-4" /></button>
            <span className="capitalize">{MESES[m - 1]} {y}</span>
            <button onClick={() => mover(1)} aria-label="Mes siguiente" className="p-1"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="inline-flex bg-zinc-100 rounded-lg p-0.5 text-[12.5px]">
          {([['lista', 'Lista'], ['concepto', 'Por concepto']] as const).map(([k, t]) => (
            <button key={k} onClick={() => setVista(k)} className={`px-3 py-1 rounded-md ${vista === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t}</button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar concepto (birria, gasolina…)"
          className="w-full pl-9 pr-9 py-2.5 text-[15px] border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-[#0D9488]" />
        {q && <button onClick={() => setQ('')} aria-label="Limpiar" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"><X className="w-4 h-4" /></button>}
      </div>
      <Chips opciones={[['todo', 'Todo'], ['personal', 'Personal'], ['negocio', 'Óptica'], ['ingreso', 'Ingresos']]} valor={filtro} onChange={v => setFiltro(v as Filtro)} />

      <div className={`${card} flex items-center justify-between`}>
        <div>
          <p className="text-[12px] text-zinc-500">{q ? `“${q.trim()}” · ` : ''}{vis.length} {vis.length === 1 ? 'registro' : 'registros'}</p>
          <p className="text-[22px] font-bold tabular-nums">{$(gastado)}</p>
        </div>
        <div className="text-right text-[12px] text-zinc-500">
          {ingresos > 0 && <p className="text-emerald-700 font-semibold">+{$(ingresos)} ingresos</p>}
          {vis.length > 0 && gastado > 0 && <p>Promedio {$(gastado / Math.max(1, vis.filter(f => f.tipo !== 'ingreso').length))}</p>}
        </div>
      </div>

      {cargando && !d && <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>}
      {d && vis.length === 0 && <p className="text-center text-[13px] text-zinc-400 py-10">{q ? 'No hay movimientos con ese concepto en este mes.' : 'Sin movimientos en este mes.'}</p>}

      {vista === 'lista' ? [...porDia.entries()].map(([f, l]) => (
        <div key={f}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mt-3 mb-1.5 px-1">{fechaLarga(f)}</p>
          <div className="bg-white rounded-[18px] border border-zinc-100 overflow-hidden">
            {l.map(x => {
              const Ic = x.tipo === 'ingreso' ? ArrowUpRight : x.tipo === 'fijo' ? CalendarCheck : x.tipo === 'negocio' ? (x.lab ? FlaskConical : Building2) : Utensils
              const tono = x.tipo === 'ingreso' ? 'bg-emerald-50 text-emerald-700' : x.tipo === 'negocio' ? 'bg-teal-50 text-teal-700' : 'bg-violet-50 text-violet-700'
              return (
                <button key={x.k} onClick={() => setSel(x)} className="w-full text-left flex items-center gap-3 px-3.5 py-2.5 border-t border-zinc-100 first:border-0 active:bg-zinc-50">
                  <span className={`w-8 h-8 rounded-[10px] grid place-items-center flex-none ${tono}`}><Ic className="w-4 h-4" /></span>
                  <span className="flex-1 min-w-0"><span className="block text-[14px] font-medium truncate">{x.concepto}</span>
                    <span className="block text-[11.5px] text-zinc-500 truncate">{x.detalle}</span></span>
                  <span className={`text-[14px] font-semibold tabular-nums ${x.tipo === 'ingreso' ? 'text-emerald-700' : ''}`}>{x.tipo === 'ingreso' ? '+' : '−'}{$(x.monto)}</span>
                </button>
              )
            })}
          </div>
        </div>
      )) : (
        <div className="bg-white rounded-[18px] border border-zinc-100 overflow-hidden">
          {porConcepto.map(([c, a]) => (
            <button key={c} onClick={() => { setQ(c.toLowerCase()); setVista('lista') }} className="w-full text-left px-3.5 py-2.5 border-t border-zinc-100 first:border-0">
              <span className="flex justify-between gap-3 text-[13.5px]"><span className="truncate">{c}</span><b className="tabular-nums">{$(a.v)}</b></span>
              <span className="block h-1.5 bg-zinc-100 rounded-full overflow-hidden mt-1.5"><span className="block h-full bg-[#0D9488] rounded-full" style={{ width: `${Math.max(3, a.v / maxC * 100)}%` }} /></span>
              <span className="block text-[11px] text-zinc-500 mt-1">{a.n} {a.n === 1 ? 'vez' : 'veces'}</span>
            </button>
          ))}
        </div>
      )}

      {sel?.tipo === 'fijo' && d && <DetallePago i={sel.item} tc={d.tc} empleados={d.empleados} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
      {(sel?.tipo === 'personal' || sel?.tipo === 'ingreso') && <EditarPersonal mov={sel.mov} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
      {sel?.tipo === 'negocio' && <EditarGasto fin={sel.fin} lab={sel.lab} onCerrar={() => setSel(null)} onCambio={() => { setSel(null); recargar() }} />}
    </div>
  )
}

function Botones({ guardando, onBorrar, onGuardar, err }: { guardando: boolean; onBorrar?: () => void; onGuardar: () => void; err: string }) {
  return (
    <>
      {err && <p className="text-[13px] text-red-600 mt-3">{err}</p>}
      <div className="flex gap-2 mt-4">
        {onBorrar && <button disabled={guardando} onClick={onBorrar} className="flex-1 py-3 rounded-xl border border-red-200 text-red-600 font-semibold text-[14px]">Borrar</button>}
        <button disabled={guardando} onClick={onGuardar} className="flex-[1.4] py-3 rounded-xl bg-[#0B0E14] text-white font-semibold text-[14px] disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>
    </>
  )
}

function EditarPersonal({ mov, onCerrar, onCambio }: { mov: Mov; onCerrar: () => void; onCambio: () => void }) {
  const [concepto, setConcepto] = useState(mov.concepto)
  const [monto, setMonto] = useState(String(mov.monto))
  const [fecha, setFecha] = useState(mov.fecha)
  const [tipo, setTipo] = useState<'gasto' | 'ingreso'>(mov.tipo)
  const [moneda, setMoneda] = useState<'MXN' | 'USD'>(mov.moneda)
  const [metodo, setMetodo] = useState(mov.metodo_pago ?? '')
  const [guardando, setGuardando] = useState(false)
  const [err, setErr] = useState('')
  const run = async (b: Record<string, unknown>) => {
    setGuardando(true); setErr('')
    try { await post(b); onCambio() } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setGuardando(false) }
  }
  return (
    <Hoja titulo="Editar movimiento" onCerrar={onCerrar}>
      <label className={lbl}>Concepto</label>
      <input value={concepto} onChange={e => setConcepto(e.target.value)} className={inp} />
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div><label className={lbl}>Monto</label><input value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className={`${inp} font-semibold`} /></div>
        <div><label className={lbl}>Fecha</label><input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} /></div>
      </div>
      <label className={`${lbl} mt-3`}>Es</label>
      <Chips opciones={[['gasto', 'Gasto'], ['ingreso', 'Ingreso']]} valor={tipo} onChange={v => setTipo(v as 'gasto' | 'ingreso')} />
      <label className={`${lbl} mt-3`}>Moneda</label>
      <Chips opciones={[['MXN', 'Pesos'], ['USD', 'Dólares']]} valor={moneda} onChange={v => setMoneda(v as 'MXN' | 'USD')} />
      <label className={`${lbl} mt-3`}>Forma de pago</label>
      <Chips opciones={METODOS} valor={metodo} onChange={setMetodo} />
      <Botones guardando={guardando} err={err}
        onBorrar={() => { if (confirm('¿Borrar este movimiento? No se puede deshacer.')) run({ accion: 'borrar_personal', id: mov.id }) }}
        onGuardar={() => run({ accion: 'editar_personal', id: mov.id, concepto, monto: Number(monto), fecha, tipo, moneda, metodo_pago: metodo || null })} />
    </Hoja>
  )
}

function EditarGasto({ fin, lab, onCerrar, onCambio }: { fin: FilaFin; lab: boolean; onCerrar: () => void; onCambio: () => void }) {
  const [concepto, setConcepto] = useState(fin.concepto)
  const [monto, setMonto] = useState(String(fin.monto))
  const [fecha, setFecha] = useState(fin.fecha)
  const [cat, setCat] = useState(CATS_FIN.some(c => c[0] === fin.categoria) ? fin.categoria : 'otros')
  const [suc, setSuc] = useState(fin.sucursal && SUCURSALES.includes(fin.sucursal) ? fin.sucursal : 'General')
  const [metodo, setMetodo] = useState(fin.metodo_pago ?? '')
  const [guardando, setGuardando] = useState(false)
  const [err, setErr] = useState('')
  const run = async (b: Record<string, unknown>) => {
    setGuardando(true); setErr('')
    try { await post(b); onCambio() } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setGuardando(false) }
  }
  if (lab) return (
    <Hoja titulo="Pago al laboratorio" onCerrar={onCerrar}>
      <p className="text-[14px]">{fin.concepto}</p>
      <p className="text-[22px] font-bold tabular-nums mt-1">{$(fin.monto)}</p>
      <p className="text-[13px] text-zinc-500 mt-2">Este pago vive en la orden de laboratorio. Para corregirlo, hágalo desde Laboratorio.</p>
    </Hoja>
  )
  const usd = fin.metodo_pago === 'efectivo_usd'
  return (
    <Hoja titulo="Editar egreso de la óptica" onCerrar={onCerrar}>
      <label className={lbl}>Concepto</label>
      <input value={concepto} onChange={e => setConcepto(e.target.value)} className={inp} />
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div><label className={lbl}>Monto{usd ? ' (en pesos)' : ''}</label><input value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className={`${inp} font-semibold`} disabled={usd} /></div>
        <div><label className={lbl}>Fecha</label><input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} /></div>
      </div>
      <label className={`${lbl} mt-3`}>Categoría</label>
      <select value={cat} onChange={e => setCat(e.target.value)} className={inp}>{CATS_FIN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      <label className={`${lbl} mt-3`}>Sucursal</label>
      <Chips opciones={SUCURSALES.map(s => [s, s] as [string, string])} valor={suc} onChange={setSuc} />
      {!usd && <><label className={`${lbl} mt-3`}>Forma de pago</label><Chips opciones={METODOS} valor={metodo} onChange={setMetodo} /></>}
      <p className="text-[11.5px] text-zinc-400 mt-3">Si era el pago de algo del calendario, al borrarlo ese pago vuelve a quedar pendiente.</p>
      <Botones guardando={guardando} err={err}
        onBorrar={() => { if (confirm('¿Borrar este egreso? También se quita de Finanzas. No se puede deshacer.')) run({ accion: 'borrar_gasto', id: fin.id }) }}
        onGuardar={() => run({ accion: 'editar_gasto', id: fin.id, concepto, ...(usd ? {} : { monto: Number(monto) }), fecha, categoria: cat, sucursal: suc, ...(metodo && !usd ? { metodo_pago: metodo } : {}) })} />
    </Hoja>
  )
}
