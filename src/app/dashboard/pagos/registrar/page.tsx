'use client'
// Pagos · Registrar: egreso del negocio (va a Finanzas), gasto personal o ingreso extra.
// Si el egreso del negocio es un pago del calendario, se liga y queda palomeado (no se cuenta doble).
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, Loader2 } from 'lucide-react'
import { sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import { usePagos, post, hoyTJ, fechaCorta, $, CATS_FIN, METODOS, SUCURSALES, catFinanzas, Chips, inp, lbl } from '@/components/pagos/comun'

type Tipo = 'negocio' | 'personal' | 'ingreso'

export default function PagosRegistrar() {
  const hoy = hoyTJ()
  const { d, error, cargando, recargar } = usePagos(hoy.slice(0, 7))
  const [tipo, setTipo] = useState<Tipo>('negocio')
  const [monto, setMonto] = useState('')
  const [concepto, setConcepto] = useState('')
  const [cat, setCat] = useState('otros')
  const [suc, setSuc] = useState('General')
  const [emp, setEmp] = useState('')
  const [metodo, setMetodo] = useState('efectivo')
  const [fecha, setFecha] = useState(hoy)
  const [liga, setLiga] = useState<Item | null>(null)
  const [moneda, setMoneda] = useState<'MXN' | 'USD'>('MXN')
  const [g, setG] = useState(false), [err, setErr] = useState(''), [listo, setListo] = useState('')

  // Pagos del negocio pendientes cerca de hoy (para ligar)
  const candidatos = useMemo(() => !d ? [] : d.items.filter(i => i.ambito === 'optica' && !i.presupuesto && pendiente(i)
    && i.fecha >= sumarDias(hoy, -20) && i.fecha <= sumarDias(hoy, 7)).slice(0, 12), [d, hoy])
  const discretos = d?.discretos ?? []
  const chips = useMemo(() => (d?.frecuentes ?? []).filter(x => x.tipo === (tipo === 'ingreso' ? 'ingreso' : 'gasto') && !discretos.some(z => x.concepto.includes(z))).slice(0, 8).map(x => x.concepto), [d, tipo, discretos])

  const elegir = (i: Item | null) => {
    setLiga(i)
    if (!i) return
    setConcepto(i.nombre); setMonto(String(Math.round(restante(i) * 100) / 100)); setCat(catFinanzas(i))
    setSuc(i.sucursal && SUCURSALES.includes(i.sucursal) ? i.sucursal : 'General')
    setEmp(i.origen === 'nomina' ? i.pagoKey.replace('nomina:', '') : '')
    if (i.moneda === 'USD') setMetodo('dolares')
  }
  useEffect(() => { setLiga(null); setErr(''); setListo('') }, [tipo])

  const limpiar = () => { setMonto(''); setConcepto(''); setLiga(null); setEmp(''); setFecha(hoy); setMoneda('MXN') }
  const guardar = async () => {
    setG(true); setErr(''); setListo('')
    try {
      if (tipo === 'negocio') {
        await post({
          accion: 'egreso_negocio', monto: Number(monto), fecha, metodo_pago: metodo,
          finanzas: { concepto, categoria: cat, sucursal: suc, empleado_id: emp || null },
          ...(liga ? { pago_key: liga.pagoKey, fecha_vencimiento: liga.fechaOriginal } : {}),
        })
        setListo(`Guardado en Finanzas${liga ? ` y palomeado: ${liga.nombre}` : ''}`)
      } else {
        await post({ accion: 'personal', tipo: tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: Number(monto), concepto, moneda, fecha, metodo_pago: metodo })
        setListo(tipo === 'ingreso' ? 'Ingreso guardado' : 'Gasto guardado')
      }
      limpiar(); recargar()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error') }
    setG(false)
  }

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>
  const puede = Number(monto) > 0 && concepto.trim() && !g

  return (
    <div className="space-y-3 pb-4">
      <h1 className="text-[22px] font-semibold tracking-tight">Registrar</h1>
      <div className="grid grid-cols-3 bg-zinc-100 rounded-xl p-1 text-[13.5px]">
        {([['negocio', 'Negocio'], ['personal', 'Personal'], ['ingreso', 'Ingreso']] as [Tipo, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTipo(k)} className={`py-2 rounded-lg ${tipo === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t}</button>
        ))}
      </div>

      {listo && <p className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-50 text-[13.5px] text-emerald-800"><Check className="w-4 h-4" />{listo} · <Link href="/dashboard/pagos" className="underline">ver hoy</Link></p>}

      <div className="flex items-center justify-center gap-2 py-2">
        <span className="text-[34px] font-semibold text-zinc-300">{moneda === 'USD' ? 'US$' : '$'}</span>
        <input inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0"
          className="w-48 text-[46px] font-semibold tracking-tight text-center tabular-nums focus:outline-none bg-transparent" />
        {tipo !== 'negocio' && <button onClick={() => setMoneda(moneda === 'MXN' ? 'USD' : 'MXN')} className="text-[12px] px-2 py-1 rounded-lg bg-zinc-100 text-zinc-600">{moneda}</button>}
      </div>

      {tipo === 'negocio' && (
        <>
          {cargando && !d ? <Loader2 className="w-5 h-5 animate-spin text-zinc-400 mx-auto" /> : candidatos.length > 0 && (
            <div>
              <p className={lbl}>¿Es alguno de estos pagos?</p>
              <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none]">
                {candidatos.map(i => (
                  <button key={i.key} onClick={() => elegir(liga?.key === i.key ? null : i)}
                    className={`flex-none text-left px-3 py-2 rounded-xl border text-[12.5px] ${liga?.key === i.key ? 'bg-[#0B0E14] text-white border-[#0B0E14]' : 'bg-white border-zinc-200'}`}>
                    <span className="block font-medium whitespace-nowrap">{i.nombre}</span>
                    <span className={`block whitespace-nowrap ${liga?.key === i.key ? 'text-white/60' : 'text-zinc-400'}`}>{fechaCorta(i.fecha)} · {i.moneda === 'USD' ? `US$${i.montoOriginal}` : $(restante(i))}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <input value={concepto} onChange={e => setConcepto(e.target.value)} placeholder="Concepto (ej. Renta, estuches, laboratorio…)" className={inp} />
          <div><p className={lbl}>Categoría</p><Chips opciones={CATS_FIN} valor={cat} onChange={setCat} /></div>
          {(cat === 'nomina' || cat === 'bonos_comisiones') && (
            <div><p className={lbl}>Empleado</p>
              <Chips opciones={(d?.empleados ?? []).map(x => [x.id, x.nombre] as [string, string])} valor={emp} onChange={v => setEmp(emp === v ? '' : v)} /></div>
          )}
          <div><p className={lbl}>Sucursal</p><Chips opciones={SUCURSALES.map(x => [x, x] as [string, string])} valor={suc} onChange={setSuc} /></div>
        </>
      )}

      {tipo !== 'negocio' && (
        <>
          <input value={concepto} onChange={e => setConcepto(e.target.value)} placeholder={tipo === 'personal' ? '¿En qué? (comida, mandado, gasolina…)' : '¿De qué? (propina, renta familiar…)'} className={inp} />
          {chips.length > 0 && <div className="flex flex-wrap gap-1.5">{chips.map(x => (
            <button key={x} onClick={() => setConcepto(x)} className={`px-3 py-1.5 rounded-full text-[13px] ${concepto.toUpperCase() === x ? 'bg-teal-50 text-[#0D9488] font-semibold' : 'bg-zinc-100 text-zinc-600'}`}>{x}</button>
          ))}</div>}
        </>
      )}

      <div><p className={lbl}>{tipo === 'ingreso' ? '¿Cómo te llegó?' : '¿Con qué pagaste?'}</p><Chips opciones={METODOS} valor={metodo} onChange={setMetodo} /></div>
      <label className="block"><span className={lbl}>Fecha</span><input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} /></label>

      {err && <p className="text-[13px] text-red-600">{err}</p>}
      <button disabled={!puede} onClick={guardar} className="w-full py-3.5 rounded-2xl bg-[#0B0E14] text-white text-[16px] font-semibold disabled:opacity-40">
        {g ? 'Guardando…' : tipo === 'negocio' ? 'Guardar en Finanzas' : tipo === 'personal' ? 'Guardar gasto personal' : 'Guardar ingreso'}
      </button>
      {tipo === 'negocio' && <p className="text-[11.5px] text-zinc-400 text-center">Se guarda como egreso en Finanzas (no toca la caja).</p>}
    </div>
  )
}
