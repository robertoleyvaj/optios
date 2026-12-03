'use client'
// Pagos · Registrar: monto grande (teclado del celular) y una lista sencilla de datos, sin íconos.
// Negocio → se guarda en Finanzas (y si es un pago del calendario, queda palomeado sin contar doble).
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, X } from 'lucide-react'
import { sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import { usePagos, post, hoyTJ, $, CATS_FIN, METODOS, SUCURSALES, catFinanzas, Hoja, FilaPago } from '@/components/pagos/comun'

type Tipo = 'negocio' | 'personal' | 'ingreso'
const COLOR: Record<Tipo, string> = { personal: '#7C3AED', negocio: '#0D9488', ingreso: '#16A34A' }

// Renglón tipo "Ajustes" del iPhone: etiqueta a la izquierda, valor a la derecha
function Fila({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-3 px-4 min-h-[48px] border-t border-zinc-100 first:border-0">
      <span className="text-[15px] text-zinc-500 flex-none">{label}</span>
      <span className="flex-1 min-w-0 flex justify-end text-[15px]">{children}</span>
    </label>
  )
}
const selectCls = 'appearance-none bg-transparent text-right focus:outline-none max-w-full truncate'

export default function PagosRegistrar() {
  const hoy = hoyTJ()
  const { d, error, recargar } = usePagos(hoy.slice(0, 7))
  const [tipo, setTipo] = useState<Tipo>('personal')
  const [monto, setMonto] = useState('')
  const [concepto, setConcepto] = useState('')
  const [cat, setCat] = useState('otros')
  const [suc, setSuc] = useState('General')
  const [emp, setEmp] = useState('')
  const [metodo, setMetodo] = useState('efectivo')
  const [fecha, setFecha] = useState(hoy)
  const [liga, setLiga] = useState<Item | null>(null)
  const [verPend, setVerPend] = useState(false)
  const [g, setG] = useState(false), [err, setErr] = useState(''), [listo, setListo] = useState('')
  const montoRef = useRef<HTMLInputElement>(null)

  useEffect(() => { montoRef.current?.focus() }, [])
  useEffect(() => { setLiga(null); setErr(''); setConcepto('') }, [tipo])

  // Pagos pendientes del calendario para ligar (negocio o personal, según la pestaña)
  const candidatos = useMemo(() => !d || tipo === 'ingreso' ? [] : d.items.filter(i => i.ambito === (tipo === 'negocio' ? 'optica' : 'personal') && !i.presupuesto && pendiente(i)
    && i.fecha >= sumarDias(hoy, -30) && i.fecha <= sumarDias(hoy, 10)), [d, hoy, tipo])
  // Tus conceptos más usados (sin los discretos), solo texto
  const recientes = useMemo(() => (d?.frecuentes ?? [])
    .filter(x => x.tipo === (tipo === 'ingreso' ? 'ingreso' : 'gasto') && !(d?.discretos ?? []).some(z => x.concepto.includes(z)))
    .slice(0, 6).map(x => x.concepto), [d, tipo])

  const elegir = (i: Item) => {
    setLiga(i); setVerPend(false)
    setMonto(String(Math.round(restante(i) * 100) / 100)); setCat(catFinanzas(i)); setConcepto(i.nombre)
    setSuc(i.sucursal && SUCURSALES.includes(i.sucursal) ? i.sucursal : 'General')
    setEmp(i.origen === 'nomina' ? i.pagoKey.replace('nomina:', '') : '')
    if (i.moneda === 'USD') setMetodo('dolares')
  }

  const valor = Number(monto) || 0
  const conEmpleado = tipo === 'negocio' && (cat === 'nomina' || cat === 'bonos_comisiones')
  const nombreEmp = d?.empleados.find(e => e.id === emp)?.nombre
  const conceptoFinal = concepto.trim() || (tipo === 'negocio' ? `${CATS_FIN.find(x => x[0] === cat)?.[1] ?? 'Pago'}${conEmpleado && nombreEmp ? ' ' + nombreEmp : ''}` : '')
  const puede = valor > 0 && !!conceptoFinal && !g

  const guardar = async () => {
    setG(true); setErr(''); setListo('')
    try {
      if (tipo === 'negocio') {
        await post({
          accion: 'egreso_negocio', monto: valor, fecha, metodo_pago: metodo,
          finanzas: { concepto: conceptoFinal, categoria: cat, sucursal: suc, empleado_id: conEmpleado ? emp || null : null },
          ...(liga ? { pago_key: liga.pagoKey, fecha_vencimiento: liga.fechaOriginal } : {}),
        })
        setListo(`${$(valor)} guardado en Finanzas${liga ? ` · ${liga.nombre} palomeado` : ''}`)
      } else if (liga) {
        // Pago fijo personal del calendario: se palomea (o se abona) ahí mismo, sin registrarlo dos veces
        const total = (liga.estado === 'parcial' ? Number(liga.montoPagado ?? 0) : 0) + valor
        await post({ accion: 'pagar', pago_key: liga.pagoKey, fecha_vencimiento: liga.fechaOriginal, parcial: total < liga.monto - 0.5,
          monto_pagado: Math.round(total * 100) / 100, fecha_pago: fecha, metodo_pago: metodo })
        setListo(`${$(valor)} · ${liga.nombre} ${total < liga.monto - 0.5 ? 'abonado' : 'palomeado'}`)
      } else {
        await post({ accion: 'personal', tipo: tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: valor, concepto: conceptoFinal, fecha, metodo_pago: metodo })
        setListo(`${$(valor)} guardado`)
      }
      setMonto(''); setConcepto(''); setLiga(null); setFecha(hoy); recargar()
      montoRef.current?.focus()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error') }
    setG(false)
  }

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>

  return (
    <div className="space-y-4 pb-6 lg:max-w-md lg:mx-auto">
      <div className="grid grid-cols-3 bg-zinc-200/70 rounded-xl p-[3px] text-[13.5px]">
        {([['personal', 'Personal'], ['negocio', 'Negocio'], ['ingreso', 'Ingreso']] as [Tipo, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTipo(k)} style={tipo === k ? { background: COLOR[k] } : undefined}
            className={`py-1.5 rounded-[9px] transition-colors ${tipo === k ? 'text-white font-semibold shadow-sm' : 'text-zinc-600'}`}>{t}</button>
        ))}
      </div>

      {/* Monto: grande y ya enfocado (sale el teclado de números del celular) */}
      <div onClick={() => montoRef.current?.focus()} className="flex items-baseline justify-center gap-1 pt-2 cursor-text">
        <span className="text-[40px] font-semibold" style={{ color: monto ? COLOR[tipo] : '#d4d4d8' }}>$</span>
        <input ref={montoRef} inputMode="decimal" enterKeyHint="next" value={monto} placeholder="0"
          onChange={e => { const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, ''); if ((t.match(/\./g) ?? []).length <= 1) setMonto(t) }}
          style={{ width: `${Math.max(1, monto.length || 1) + 0.6}ch`, color: COLOR[tipo], caretColor: COLOR[tipo] }}
          className="monto-grande text-[56px] font-bold tracking-tight tabular-nums bg-transparent focus:outline-none placeholder:text-zinc-300 min-w-[1.6ch] max-w-[9ch] text-center" />
      </div>
      {listo && <p className="flex justify-center"><span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-[12.5px] text-emerald-800"><Check className="w-3.5 h-3.5" />{listo} · <Link href="/dashboard/pagos" className="underline">ver hoy</Link></span></p>}

      {/* Concepto + tus más usados (solo texto) */}
      <div>
        <input value={concepto} onChange={e => setConcepto(e.target.value)} enterKeyHint="done"
          placeholder={tipo === 'negocio' ? (conceptoFinal || 'Concepto') : tipo === 'ingreso' ? '¿De qué fue?' : '¿En qué fue?'}
          className="w-full px-4 py-3 rounded-2xl bg-white border border-zinc-100 text-[16px] focus:outline-none focus:border-zinc-300" />
        {tipo !== 'negocio' && !liga && recientes.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto mt-2 pb-0.5 [scrollbar-width:none]">
            {recientes.map(c => (
              <button key={c} onClick={() => setConcepto(c)}
                className={`flex-none px-3 py-1.5 rounded-full text-[13px] capitalize transition-colors ${concepto.toUpperCase() === c ? 'bg-[#0B0E14] text-white' : 'bg-white border border-zinc-200 text-zinc-600'}`}>{c.toLowerCase()}</button>
            ))}
          </div>
        )}
        {tipo !== 'ingreso' && (liga
          ? <p className="flex items-center gap-1.5 mt-2 text-[13px] text-teal-800">Pago del calendario: <b className="font-semibold">{liga.nombre}</b><button onClick={() => { setLiga(null); setConcepto('') }} aria-label="Quitar" className="text-zinc-400"><X className="w-4 h-4" /></button></p>
          : candidatos.length > 0 && <button onClick={() => setVerPend(true)} className="flex items-center gap-0.5 mt-2 text-[13px] text-[#0D9488] font-medium">¿Es un pago pendiente? ({candidatos.length})<ChevronRight className="w-4 h-4" /></button>)}
      </div>

      {/* Datos: lista sencilla */}
      <div className="bg-white rounded-2xl border border-zinc-100 overflow-hidden">
        {tipo === 'negocio' && (
          <Fila label="Categoría">
            <select value={cat} onChange={e => { setCat(e.target.value); setLiga(null) }} className={selectCls}>{CATS_FIN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          </Fila>
        )}
        {conEmpleado && (
          <Fila label="Empleado">
            <select value={emp} onChange={e => setEmp(e.target.value)} className={`${selectCls} ${emp ? '' : 'text-zinc-400'}`}><option value="">Elegir</option>{(d?.empleados ?? []).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          </Fila>
        )}
        {tipo === 'negocio' && (
          <Fila label="Sucursal">
            <select value={suc} onChange={e => setSuc(e.target.value)} className={selectCls}>{SUCURSALES.map(x => <option key={x}>{x}</option>)}</select>
          </Fila>
        )}
        <Fila label={tipo === 'ingreso' ? 'Llegó en' : 'Pagado con'}>
          <select value={metodo} onChange={e => setMetodo(e.target.value)} className={selectCls}>{METODOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </Fila>
        <Fila label="Fecha">
          <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="bg-transparent text-right focus:outline-none" />
        </Fila>
      </div>

      {err && <p className="text-[13px] text-red-600 text-center">{err}</p>}
      <button disabled={!puede} onClick={guardar} style={{ background: COLOR[tipo] }} className="w-full py-4 rounded-2xl text-white text-[16px] font-semibold disabled:opacity-30 active:scale-[.98] transition-transform">
        {g ? 'Guardando…' : tipo === 'negocio' ? 'Guardar en Finanzas' : 'Guardar'}
      </button>

      {verPend && (
        <Hoja titulo="¿Cuál pago es?" onCerrar={() => setVerPend(false)}>
          <div className="divide-y divide-zinc-100 max-h-[60dvh] overflow-y-auto">
            {candidatos.map(i => <FilaPago key={i.key} i={i} onSel={elegir} />)}
          </div>
        </Hoja>
      )}
    </div>
  )
}
