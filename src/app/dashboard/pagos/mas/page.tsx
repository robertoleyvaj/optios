'use client'
// Pagos · Más: pagos fijos, deudas, conceptos discretos y tipo de cambio.
import { useState } from 'react'
import { Loader2, Plus, X, Pencil } from 'lucide-react'
import { usePagos, post, hoyTJ, $, DIAS, Deudas, NuevoPago, NuevaDeuda, inp, lbl, Hoja } from '@/components/pagos/comun'

type PagoRow = { id: string; ambito: 'optica' | 'personal'; nombre: string; sucursal: string | null; monto: number; moneda: string; frecuencia: string; dia_mes: number | null; dia_semana: number | null; cada_n: number; categoria: string | null; fecha_fin: string | null; tipo_monto: string }

const cuando = (p: PagoRow) => {
  if (p.frecuencia === 'semanal') return `cada ${DIAS[p.dia_semana ?? 0]}`
  if (p.frecuencia === 'cada_n_dias') return `cada ${p.cada_n} días`
  if (p.frecuencia === 'unica') return 'una vez'
  const dia = p.dia_mes === 31 ? 'último día' : `día ${p.dia_mes}`
  return p.frecuencia === 'bimestral' ? `${dia} · cada 2 meses` : p.frecuencia === 'anual' ? `${dia} · cada año` : dia
}

export default function PagosMas() {
  const hoy = hoyTJ()
  const { d, error, cargando, recargar } = usePagos(hoy.slice(0, 7))
  const [ver, setVer] = useState<'optica' | 'personal'>('optica')
  const [nuevo, setNuevo] = useState(false)
  const [nuevaDeuda, setNuevaDeuda] = useState(false)
  const [disc, setDisc] = useState('')
  const [tc, setTc] = useState('')
  const [bEf, setBEf] = useState('')
  const [editar, setEditar] = useState<PagoRow | null>(null)

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>
  if (cargando && !d) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d) return null
  const raw = d as unknown as { pagos: PagoRow[]; nomina: { id: string; nombre: string; monto: number; dia_semana: number }[] }
  const pagos = (raw.pagos ?? []).filter(p => p.ambito === ver && !(p.fecha_fin && p.fecha_fin < hoy))
  const fijos = pagos.filter(p => p.categoria !== 'presupuesto'), pres = pagos.filter(p => p.categoria === 'presupuesto')

  const Lista = ({ l }: { l: PagoRow[] }) => <>{l.map(p => (
    <div key={p.id} className="flex items-center gap-3 py-2.5 border-t border-zinc-100 first:border-0 text-[13.5px]">
      <span className="flex-1 min-w-0"><span className="block truncate">{p.nombre}</span>
        <span className="block text-[11.5px] text-zinc-400">{cuando(p)}{p.sucursal && p.sucursal !== 'General' ? ` · ${p.sucursal}` : ''}{p.tipo_monto !== 'fijo' ? ` · ${p.tipo_monto}` : ''}</span></span>
      <span className="tabular-nums">{p.moneda === 'USD' ? `US$${Number(p.monto)}` : $(Number(p.monto))}</span>
      <button onClick={() => setEditar(p)} aria-label="Editar" className="text-zinc-400 hover:text-zinc-700"><Pencil className="w-4 h-4" /></button>
      <button onClick={async () => { if (confirm(`¿Quitar "${p.nombre}" del calendario? Lo ya pagado se queda.`)) { await post({ accion: 'desactivar_pago', id: p.id }); recargar() } }}
        aria-label="Quitar" className="text-zinc-300 hover:text-red-600"><X className="w-4 h-4" /></button>
    </div>
  ))}</>

  return (
    <div className="space-y-3 lg:max-w-3xl lg:mx-auto">
      <h1 className="text-[28px] font-bold tracking-tight leading-tight">Más</h1>

      <section className="bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-zinc-100">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[14px] font-semibold">Pagos fijos</h2>
          <div className="inline-flex bg-zinc-100 rounded-lg p-0.5 text-[12.5px]">
            {(['optica', 'personal'] as const).map(a => <button key={a} onClick={() => setVer(a)} className={`px-3 py-1 rounded-md ${ver === a ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{a === 'optica' ? 'Negocio' : 'Personal'}</button>)}
          </div>
        </div>
        {ver === 'optica' && (raw.nomina ?? []).map(n => (
          <div key={n.id} className="flex items-center gap-3 py-2.5 border-t border-zinc-100 first:border-0 text-[13.5px]">
            <span className="flex-1"><span className="block">{n.nombre}</span><span className="block text-[11.5px] text-zinc-400">cada {DIAS[n.dia_semana]} · sale del perfil del empleado</span></span>
            <span className="tabular-nums">{$(Number(n.monto))}</span><span className="w-4" />
          </div>
        ))}
        <Lista l={fijos} />
        {pres.length > 0 && <><p className="text-[11px] uppercase tracking-wider text-zinc-400 mt-3 mb-1">Presupuesto del día a día</p><Lista l={pres} /></>}
        <button onClick={() => setNuevo(true)} className="w-full mt-3 py-2.5 rounded-xl border border-dashed border-zinc-300 text-[13px] flex items-center justify-center gap-1"><Plus className="w-4 h-4" />Nuevo pago</button>
      </section>

      <Deudas deudas={d.deudas} onCambio={recargar} />
      <button onClick={() => setNuevaDeuda(true)} className="w-full py-2.5 rounded-xl border border-dashed border-zinc-300 text-[13px] flex items-center justify-center gap-1 bg-white"><Plus className="w-4 h-4" />Nueva deuda</button>

      <section className="bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-zinc-100">
        <h2 className="text-[14px] font-semibold mb-1">Conceptos discretos</h2>
        <div className="flex flex-wrap gap-1.5 items-center">
          {d.discretos.map(x => <span key={x} className="flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full bg-zinc-100 text-[12.5px]">{x}
            <button onClick={async () => { await post({ accion: 'discretos', lista: d.discretos.filter(y => y !== x) }); recargar() }} aria-label="Quitar"><X className="w-3.5 h-3.5" /></button></span>)}
          <input value={disc} onChange={e => setDisc(e.target.value)} placeholder="Agregar…" className="px-3 py-1 rounded-full border border-zinc-300 text-[13px] w-28" />
          <button onClick={async () => { if (!disc.trim()) return; await post({ accion: 'discretos', lista: [...d.discretos, disc.trim()] }); setDisc(''); recargar() }} className="text-[13px] text-[#0D9488]">Agregar</button>
        </div>
      </section>

      <section className="bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-zinc-100">
        <h2 className="text-[14px] font-semibold mb-1">Lo que tienes ahora</h2>
        <p className="text-[12.5px] text-zinc-500 mb-2">Desde {d.balance?.desde ?? '—'} · hoy {$(d.balance?.dinero ?? 0)}</p>
        <div className="flex gap-2">
          <input inputMode="decimal" value={bEf} onChange={e => setBEf(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Lo que tienes, todo junto" className={inp} />
          <button disabled={!bEf} onClick={async () => {
            if (!confirm(`¿Empezar con ${$(Number(bEf) || 0)}? Lo de antes ya no cuenta.`)) return
            await post({ accion: 'balance_inicio', efectivo: Number(bEf) || 0, tarjeta: 0, usd: 0 }); setBEf(''); recargar()
          }} className="px-4 rounded-xl bg-[#0B0E14] text-white text-[13px] font-semibold disabled:opacity-40 whitespace-nowrap">Empezar</button>
        </div>
      </section>

      <section className="bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-zinc-100">
        <h2 className="text-[14px] font-semibold mb-2">Tipo de cambio para el presupuesto</h2>
        <div className="flex gap-2">
          <input inputMode="decimal" value={tc} onChange={e => setTc(e.target.value.replace(/[^\d.]/g, ''))} placeholder={`$${d.tc} por dólar`} className={inp} />
          <button disabled={!Number(tc)} onClick={async () => { await post({ accion: 'tipo_cambio', valor: Number(tc) }); setTc(''); recargar() }} className="px-4 rounded-xl bg-[#0B0E14] text-white text-[13px] font-semibold disabled:opacity-40">Guardar</button>
        </div>
      </section>

      {nuevo && <NuevoPago ambito={ver} onCerrar={() => setNuevo(false)} onCambio={() => { setNuevo(false); recargar() }} />}
      {nuevaDeuda && <NuevaDeuda ambito={ver} onCerrar={() => setNuevaDeuda(false)} onCambio={() => { setNuevaDeuda(false); recargar() }} />}
      {editar && <EditarFijo p={editar} onCerrar={() => setEditar(null)} onCambio={() => { setEditar(null); recargar() }} />}
    </div>
  )
}

// Editar un pago fijo: nombre, monto (de aquí en adelante; lo ya pagado no cambia) y día de pago
function EditarFijo({ p, onCerrar, onCambio }: { p: PagoRow; onCerrar: () => void; onCambio: () => void }) {
  const hoy = hoyTJ()
  const [nombre, setNombre] = useState(p.nombre)
  const [monto, setMonto] = useState(String(Number(p.monto)))
  const conDia = ['mensual', 'bimestral', 'anual'].includes(p.frecuencia) && p.dia_mes !== null
  const [dia, setDia] = useState(String(p.dia_mes ?? ''))
  const [guardando, setGuardando] = useState(false)
  const [err, setErr] = useState('')
  const guardar = async () => {
    setGuardando(true); setErr('')
    try {
      if (nombre.trim() && nombre.trim() !== p.nombre) await post({ accion: 'editar_pago', id: p.id, nombre: nombre.trim() })
      if (p.tipo_monto === 'fijo' && Number(monto) > 0 && Number(monto) !== Number(p.monto))
        await post({ accion: 'monto', pago_key: p.id, fecha_vencimiento: hoy, monto: Number(monto), adelante: true })
      const nd = Math.min(31, Math.max(1, Number(dia) || 0))
      if (conDia && nd && nd !== p.dia_mes) {
        // siguiente fecha con ese día (este mes si aún no pasa, si no el siguiente)
        const [y, m] = hoy.split('-').map(Number)
        const ult = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate()
        let f = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(nd, ult(y, m))).padStart(2, '0')}`
        if (f < hoy) { const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1; f = `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(nd, ult(ny, nm))).padStart(2, '0')}` }
        await post({ accion: 'cambiar_dia', id: p.id, fecha: f })
      }
      onCambio()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setGuardando(false) }
  }
  return (
    <Hoja titulo="Editar pago fijo" onCerrar={onCerrar}>
      <label className={lbl}>Nombre</label>
      <input value={nombre} onChange={e => setNombre(e.target.value)} className={inp} />
      {p.tipo_monto === 'fijo' && (<>
        <label className={`${lbl} mt-3`}>Monto {p.moneda === 'USD' ? '(dólares)' : ''}</label>
        <input value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className={`${inp} font-semibold`} />
        <p className="text-[11.5px] text-zinc-400 mt-1">Aplica de hoy en adelante; lo ya pagado se queda como estaba.</p>
      </>)}
      {conDia && (<>
        <label className={`${lbl} mt-3`}>Día de pago</label>
        <input value={dia} onChange={e => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" className={inp} />
      </>)}
      {err && <p className="text-[13px] text-red-600 mt-3">{err}</p>}
      <button disabled={guardando} onClick={guardar} className="w-full mt-4 py-3 rounded-xl bg-[#0B0E14] text-white font-semibold text-[14px] disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
    </Hoja>
  )
}
