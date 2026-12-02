'use client'
// Pagos · Registrar: monto grande con teclado propio, categorías con ícono y lo demás ya prellenado.
// Negocio → se guarda en Finanzas (y si es un pago del calendario, queda palomeado sin contar doble).
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, Delete, X } from 'lucide-react'
import { sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import { usePagos, post, hoyTJ, fechaCorta, $, CATS_FIN, METODOS, SUCURSALES, catFinanzas, ICONO_CAT, Hoja, FilaPago } from '@/components/pagos/comun'

type Tipo = 'negocio' | 'personal' | 'ingreso'
const PRINCIPALES = ['nomina', 'renta', 'servicios', 'proveedores', 'bonos_comisiones', 'limpieza', 'marketing']
const CORTO: Record<string, string> = { nomina: 'Nómina', renta: 'Renta', servicios: 'Servicios', proveedores: 'Proveedor', bonos_comisiones: 'Comisión', limpieza: 'Limpieza', marketing: 'Publicidad' }
const ICONO_CONC = (c: string) => {
  const t = c.toLowerCase()
  if (/comid|restaur|tacos|cena|desayun/.test(t)) return '🍽️'
  if (/mandado|super|súper|walmart|costco/.test(t)) return '🛒'
  if (/gas(olina)?\b|gasolina/.test(t)) return '⛽'
  if (/caf|starbucks/.test(t)) return '☕'
  if (/perr|mascot/.test(t)) return '🐶'
  if (/evelyn|limpieza/.test(t)) return '🧹'
  if (/regalo/.test(t)) return '🎁'
  if (/propina/.test(t)) return '💵'
  if (/renta/.test(t)) return '🏘️'
  return '✏️'
}
const Pill = ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) =>
  <span onClick={onClick} className="relative inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-zinc-100 text-[12.5px] text-zinc-700 whitespace-nowrap">{children}</span>

export default function PagosRegistrar() {
  const hoy = hoyTJ()
  const { d, error, recargar } = usePagos(hoy.slice(0, 7))
  const [tipo, setTipo] = useState<Tipo>('negocio')
  const [v, setV] = useState('')                       // monto tecleado
  const [cat, setCat] = useState('nomina')
  const [concepto, setConcepto] = useState('')
  const [suc, setSuc] = useState('General')
  const [emp, setEmp] = useState('')
  const [metodo, setMetodo] = useState('efectivo')
  const [fecha, setFecha] = useState(hoy)
  const [liga, setLiga] = useState<Item | null>(null)
  const [verPend, setVerPend] = useState(false)
  const [verCats, setVerCats] = useState(false)
  const [otro, setOtro] = useState(false)
  const [g, setG] = useState(false), [err, setErr] = useState(''), [listo, setListo] = useState('')

  const candidatos = useMemo(() => !d ? [] : d.items.filter(i => i.ambito === 'optica' && !i.presupuesto && pendiente(i)
    && i.fecha >= sumarDias(hoy, -20) && i.fecha <= sumarDias(hoy, 7)), [d, hoy])
  const frecuentes = useMemo(() => (d?.frecuentes ?? [])
    .filter(x => x.tipo === (tipo === 'ingreso' ? 'ingreso' : 'gasto') && !(d?.discretos ?? []).some(z => x.concepto.includes(z)))
    .slice(0, 7).map(x => x.concepto), [d, tipo])
  const sugeridos = tipo === 'ingreso' ? ['PROPINA', 'RENTA FAMILIAR', 'GANANCIA'] : ['COMIDA', 'MANDADO', 'GASOLINA', 'CAFÉ', 'PERROS', 'EVELYN', 'REGALO']
  const conceptos = [...new Set([...frecuentes, ...sugeridos])].slice(0, 7)

  useEffect(() => { setLiga(null); setErr(''); setConcepto(''); setOtro(false) }, [tipo])
  const tecla = (k: string) => {
    if (k === '⌫') return setV(x => x.slice(0, -1))
    if (k === '.') return setV(x => x.includes('.') ? x : (x || '0') + '.')
    setV(x => (x === '0' ? '' : x).length >= 8 || (x.includes('.') && x.split('.')[1].length >= 2) ? x : (x === '0' ? '' : x) + k)
  }
  const monto = Number(v) || 0
  const elegir = (i: Item) => {
    setLiga(i); setVerPend(false)
    setV(String(Math.round(restante(i) * 100) / 100)); setCat(catFinanzas(i)); setConcepto(i.nombre)
    setSuc(i.sucursal && SUCURSALES.includes(i.sucursal) ? i.sucursal : 'General')
    setEmp(i.origen === 'nomina' ? i.pagoKey.replace('nomina:', '') : '')
    if (i.moneda === 'USD') setMetodo('dolares')
  }

  const conceptoFinal = tipo === 'negocio' ? (concepto.trim() || (liga?.nombre ?? `${CORTO[cat] ?? CATS_FIN.find(x => x[0] === cat)?.[1] ?? 'Pago'}${(cat === 'nomina' || cat === 'bonos_comisiones') && emp ? ' ' + (d?.empleados.find(e => e.id === emp)?.nombre ?? '') : ''}`)) : concepto.trim()
  const puede = monto > 0 && !!conceptoFinal && !g

  const guardar = async () => {
    setG(true); setErr(''); setListo('')
    try {
      if (tipo === 'negocio') {
        await post({
          accion: 'egreso_negocio', monto, fecha, metodo_pago: metodo,
          finanzas: { concepto: conceptoFinal, categoria: cat, sucursal: suc, empleado_id: (cat === 'nomina' || cat === 'bonos_comisiones') ? emp || null : null },
          ...(liga ? { pago_key: liga.pagoKey, fecha_vencimiento: liga.fechaOriginal } : {}),
        })
        setListo(liga ? `${$(monto)} guardado en Finanzas · ${liga.nombre} palomeado` : `${$(monto)} guardado en Finanzas`)
      } else {
        await post({ accion: 'personal', tipo: tipo === 'ingreso' ? 'ingreso' : 'gasto', monto, concepto: conceptoFinal, fecha, metodo_pago: metodo })
        setListo(`${$(monto)} ${tipo === 'ingreso' ? 'de ingreso' : 'de gasto personal'} guardado`)
      }
      setV(''); setConcepto(''); setLiga(null); setOtro(false); setFecha(hoy); recargar()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error') }
    setG(false)
  }

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>
  const sel = 'appearance-none bg-transparent pr-0 focus:outline-none'

  return (
    <div className="flex flex-col min-h-[calc(100dvh-11rem)] lg:min-h-0 lg:max-w-sm lg:mx-auto">
      <div className="grid grid-cols-3 bg-zinc-200/70 rounded-xl p-[3px] text-[13px]">
        {([['negocio', 'Negocio'], ['personal', 'Personal'], ['ingreso', 'Ingreso']] as [Tipo, string][]).map(([k, t]) => (
          <button key={k} onClick={() => setTipo(k)} className={`py-1.5 rounded-[9px] transition-colors ${tipo === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-600'}`}>{t}</button>
        ))}
      </div>

      {/* Monto */}
      <div className="text-center pt-5 pb-1">
        <span className={`text-[52px] font-bold tracking-[-0.035em] tabular-nums ${v ? 'text-zinc-900' : 'text-zinc-300'}`}>${v ? Number(v.endsWith('.') ? v.slice(0, -1) : v).toLocaleString('es-MX', { maximumFractionDigits: 2 }) + (v.endsWith('.') ? '.' : '') : '0'}</span>
        <span className="inline-block w-[2px] h-11 bg-[#0D9488] ml-0.5 align-[-6px] animate-pulse" />
      </div>
      {listo ? <p className="mx-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-[12.5px] text-emerald-800"><Check className="w-3.5 h-3.5" />{listo} · <Link href="/dashboard/pagos" className="underline">ver hoy</Link></p>
        : liga ? <p className="mx-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-50 text-[12.5px] text-teal-800">Pago de: {liga.nombre}<button onClick={() => { setLiga(null); setConcepto('') }} aria-label="Quitar"><X className="w-3.5 h-3.5" /></button></p>
          : tipo === 'negocio' && candidatos.length > 0 ? <button onClick={() => setVerPend(true)} className="mx-auto flex items-center gap-1 text-[12.5px] text-[#0D9488] font-medium py-1.5">¿Es un pago pendiente? ({candidatos.length})<ChevronRight className="w-3.5 h-3.5" /></button>
            : <p className="text-center text-[12px] text-zinc-400 py-1.5">&nbsp;</p>}

      {/* Categorías (negocio) o conceptos (personal / ingreso) */}
      <div className="grid grid-cols-4 gap-y-3 gap-x-1 mt-3">
        {tipo === 'negocio' ? <>
          {PRINCIPALES.map(k => (
            <button key={k} onClick={() => { setCat(k); setLiga(null) }} className="flex flex-col items-center gap-1 active:scale-95 transition-transform">
              <span className={`w-12 h-12 rounded-2xl flex items-center justify-center text-[20px] transition-colors ${cat === k ? 'bg-[#0B0E14]' : 'bg-white border border-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)]'}`}>{ICONO_CAT[k]}</span>
              <span className={`text-[11px] ${cat === k ? 'font-semibold text-zinc-900' : 'text-zinc-500'}`}>{CORTO[k]}</span>
            </button>
          ))}
          <button onClick={() => setVerCats(true)} className="flex flex-col items-center gap-1 active:scale-95 transition-transform">
            <span className={`w-12 h-12 rounded-2xl flex items-center justify-center text-[15px] ${!PRINCIPALES.includes(cat) ? 'bg-[#0B0E14] text-white' : 'bg-white border border-zinc-100'}`}>{!PRINCIPALES.includes(cat) ? ICONO_CAT[cat] ?? '•••' : '•••'}</span>
            <span className={`text-[11px] ${!PRINCIPALES.includes(cat) ? 'font-semibold' : 'text-zinc-500'}`}>{!PRINCIPALES.includes(cat) ? CATS_FIN.find(x => x[0] === cat)?.[1] : 'Más'}</span>
          </button>
        </> : <>
          {conceptos.map(c => (
            <button key={c} onClick={() => { setConcepto(c); setOtro(false) }} className="flex flex-col items-center gap-1 active:scale-95 transition-transform">
              <span className={`w-12 h-12 rounded-2xl flex items-center justify-center text-[20px] transition-colors ${concepto === c ? 'bg-[#0B0E14]' : 'bg-white border border-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)]'}`}>{ICONO_CONC(c)}</span>
              <span className={`text-[11px] max-w-[72px] truncate capitalize ${concepto === c ? 'font-semibold text-zinc-900' : 'text-zinc-500'}`}>{c.toLowerCase()}</span>
            </button>
          ))}
          <button onClick={() => { setOtro(true); setConcepto('') }} className="flex flex-col items-center gap-1 active:scale-95 transition-transform">
            <span className={`w-12 h-12 rounded-2xl flex items-center justify-center text-[18px] ${otro ? 'bg-[#0B0E14] text-white' : 'bg-white border border-zinc-100'}`}>✏️</span>
            <span className={`text-[11px] ${otro ? 'font-semibold' : 'text-zinc-500'}`}>Otro</span>
          </button>
        </>}
      </div>
      {(otro || (tipo === 'negocio' && !liga)) && (
        <input value={concepto} onChange={e => setConcepto(e.target.value)} placeholder={tipo === 'negocio' ? `Concepto (opcional) · ${conceptoFinal}` : '¿En qué fue?'}
          autoFocus={otro} className="mt-3 w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 text-[15px] focus:outline-none" />
      )}

      {/* Detalles ya prellenados */}
      <div className="flex gap-1.5 overflow-x-auto mt-3 pb-1 [scrollbar-width:none]">
        {tipo === 'negocio' && (cat === 'nomina' || cat === 'bonos_comisiones') && (
          <Pill>👤<select value={emp} onChange={e => setEmp(e.target.value)} className={sel}><option value="">¿Quién?</option>{(d?.empleados ?? []).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Pill>
        )}
        {tipo === 'negocio' && <Pill>📍<select value={suc} onChange={e => setSuc(e.target.value)} className={sel}>{SUCURSALES.map(x => <option key={x}>{x}</option>)}</select></Pill>}
        <Pill>💳<select value={metodo} onChange={e => setMetodo(e.target.value)} className={sel}>{METODOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Pill>
        <Pill>📅<input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="bg-transparent w-[104px] focus:outline-none" /></Pill>
      </div>

      {/* Teclado */}
      <div className="grid grid-cols-3 gap-1 mt-auto pt-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(k => (
          <button key={k} onClick={() => tecla(k)} className="h-[52px] rounded-2xl text-[24px] font-medium active:bg-zinc-200 transition-colors flex items-center justify-center select-none">
            {k === '⌫' ? <Delete className="w-6 h-6" /> : k}
          </button>
        ))}
      </div>
      {err && <p className="text-[13px] text-red-600 text-center mt-1">{err}</p>}
      <button disabled={!puede} onClick={guardar} className="mt-2 w-full py-4 rounded-2xl bg-[#0B0E14] text-white text-[16px] font-semibold disabled:opacity-30 active:scale-[.98] transition-transform">
        {g ? 'Guardando…' : tipo === 'negocio' ? 'Guardar en Finanzas' : 'Guardar'}
      </button>

      {verPend && (
        <Hoja titulo="¿Cuál pago es?" onCerrar={() => setVerPend(false)}>
          <div className="divide-y divide-zinc-100 max-h-[60dvh] overflow-y-auto">
            {candidatos.map(i => <FilaPago key={i.key} i={i} onSel={elegir} />)}
          </div>
          <p className="text-[11.5px] text-zinc-400 mt-2">Al guardar queda palomeado en el calendario ({fechaCorta(hoy)}).</p>
        </Hoja>
      )}
      {verCats && (
        <Hoja titulo="Categoría" onCerrar={() => setVerCats(false)}>
          <div className="grid grid-cols-4 gap-y-3">
            {CATS_FIN.map(([k, t]) => (
              <button key={k} onClick={() => { setCat(k); setVerCats(false); setLiga(null) }} className="flex flex-col items-center gap-1">
                <span className={`w-12 h-12 rounded-2xl flex items-center justify-center text-[20px] ${cat === k ? 'bg-[#0B0E14]' : 'bg-zinc-100'}`}>{ICONO_CAT[k] ?? '•'}</span>
                <span className="text-[11px] text-zinc-600 text-center leading-tight">{t}</span>
              </button>
            ))}
          </div>
        </Hoja>
      )}
    </div>
  )
}
