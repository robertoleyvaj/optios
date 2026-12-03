'use client'
// Sección Pagos (solo administrador) — piezas compartidas por Hoy, Calendario, Registrar, Resumen y Más.
import { useCallback, useEffect, useState } from 'react'
import { Check, Plus, X, ChevronLeft, ChevronRight, Loader2, Eye, EyeOff, TrendingDown, Wallet } from 'lucide-react'
import { inicioSemana, sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'

export type Tab = 'general' | 'optica' | 'personal'
export type DeudaV = { id: string; ambito: 'optica' | 'personal'; nombre: string; sucursal: string | null; saldo_inicial: number; abono: number; dia_abono: number; meta: string | null; saldo: number; abonado: number }
export type Mov = { id: string; fecha: string; tipo: 'gasto' | 'ingreso'; concepto: string; monto: number; moneda: 'MXN' | 'USD'; notas: string | null; metodo_pago?: string | null }
export type FilaFin = { id: string; fecha: string; concepto: string; monto: number; sucursal: string | null; categoria: string; metodo_pago: string | null; empleado_id: string | null }
export type Empleado = { id: string; nombre: string; completo: string; sucursal: string | null }
export type Datos = {
  ok: boolean; sinTablas?: boolean; error?: string; hoy: string; tc: number; discretos: string[]; items: Item[]
  deudas: DeudaV[]; personal: Mov[]; frecuentes: { tipo: string; concepto: string; veces: number }[]
  finanzas: { total: number; porSucursal: Record<string, number> }
  finanzasRows: FilaFin[]; empleados: Empleado[]
  balance?: { desde: string; saldo: number; dinero: number; debe: number; cuentas: { efectivo: number; tarjeta: number; usd: number }; entraHoy: number; saleHoy: number; labPorPagar: number; nLab: number; sueltosSemana: number; libre: number }
}

export const $ = (n: number) => '$' + (Math.round(n * 100) / 100).toLocaleString('es-MX', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const fechaLarga = (f: string) => { const d = new Date(f + 'T12:00:00'); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}` }
export const fechaCorta = (f: string) => { const d = new Date(f + 'T12:00:00'); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}` }
export const finMes = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` }
export const SUCURSALES = ['Baja Visión', '5 de Mayo', 'Plaza Laureles', 'General']

export const CATS_FIN: [string, string][] = [
  ['nomina', 'Nómina'], ['renta', 'Renta'], ['servicios', 'Servicios'], ['bonos_comisiones', 'Comisiones y bonos'],
  ['proveedores', 'Proveedores'], ['marketing', 'Publicidad'], ['mantenimiento', 'Mantenimiento'], ['papeleria', 'Papelería'],
  ['limpieza', 'Limpieza'], ['armazones', 'Armazones'], ['estuches', 'Estuches'], ['material', 'Material'], ['lente_extra', 'Lente extra'], ['sprays', 'Sprays'], ['otros', 'Otros'],
]
export const CAT_LABEL: Record<string, string> = { ...Object.fromEntries(CATS_FIN), comision_terminal: 'Comisión bancaria', laboratorio: 'Laboratorio', garantias: 'Garantías (lab)', bono_diario: 'Bono diario', adelanto: 'Adelanto', comisiones: 'Comisiones', compras: 'Compras' }
export const METODOS: [string, string][] = [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta'], ['dolares', 'Dólares']]
export const hoyTJ = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })

// Categoría de Finanzas que le toca a un pago del calendario
export function catFinanzas(i: Item): string {
  if (i.origen === 'nomina') return 'nomina'
  const c = (i.categoria || '').toLowerCase(), n = i.nombre.toLowerCase()
  if (c === 'comisiones') return 'bonos_comisiones'
  if (c === 'renta' || n.includes('renta')) return 'renta'
  if (c === 'nomina') return 'nomina'
  if (c === 'marketing') return 'marketing'
  if (['servicios', 'suscripciones'].includes(c) || /agua|cfe|telnor|cespt/.test(n)) return 'servicios'
  return 'otros'
}

export function Chips({ opciones, valor, onChange }: { opciones: [string, string][]; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map(([k, t]) => (
        <button key={k} type="button" onClick={() => onChange(k)}
          className={`px-3 py-1.5 rounded-full text-[13px] border transition ${valor === k ? 'bg-[#0B0E14] text-white border-[#0B0E14] font-semibold' : 'bg-white border-zinc-200 text-zinc-600'}`}>{t}</button>
      ))}
    </div>
  )
}

// Datos de la sección (se recargan después de cada cambio)
export function usePagos(mes: string) {
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const cargar = useCallback(async () => {
    if (!mes) return
    setCargando(true); setError('')
    try {
      const hoy = hoyTJ()
      const ini = `${mes}-01`, fin = finMes(mes)
      const sem = inicioSemana(hoy)
      const desde = ini < sem ? ini : sem
      const hasta = fin > sumarDias(sem, 13) ? fin : sumarDias(sem, 13)
      const r = await fetch(`/api/calendario?desde=${desde}&hasta=${hasta}&fdesde=${desde}&fhasta=${fin}`, { cache: 'no-store' })
      if (r.status === 401 || r.status === 403) { setError('Este apartado es solo del administrador.'); setD(null); setCargando(false); return }
      const j = await r.json()
      if (!j.ok) { setError(j.sinTablas ? 'Falta correr el SQL del calendario en Supabase.' : (j.error || 'No se pudo cargar')); setD(null) }
      else setD(j)
    } catch { setError('Sin conexión') }
    setCargando(false)
  }, [mes])
  useEffect(() => { cargar() }, [cargar])
  return { d, error, cargando, recargar: cargar }
}

export async function post(body: Record<string, unknown>) {
  const r = await fetch('/api/calendario', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({ ok: false, error: 'Sin respuesta' }))
  if (!j.ok) throw new Error(j.error || 'No se pudo guardar')
  return j
}

// ── Piezas ───────────────────────────────────────────────────────
export function Kpi({ titulo, valor, sub, rojo }: { titulo: string; valor: number; sub: string; rojo?: boolean }) {
  return (
    <div className={`bg-white border rounded-2xl px-3.5 py-3 ${rojo ? 'border-red-200' : 'border-zinc-200'}`}>
      <p className="text-[11.5px] text-zinc-500 truncate">{titulo}</p>
      <p className={`text-[19px] font-semibold tabular-nums tracking-tight ${rojo ? 'text-red-600' : 'text-zinc-900'}`}>{$(valor)}</p>
      <p className="text-[11px] text-zinc-400 truncate">{sub}</p>
    </div>
  )
}

export function Dia({ titulo, fecha, items, total, onSel, principal }: { titulo: string; fecha: string; items: Item[]; total: number; onSel: (i: Item) => void; principal?: boolean }) {
  return (
    <section className={`rounded-2xl p-4 ${principal ? 'bg-[#0B0E14] text-white' : 'bg-white border border-zinc-200'}`}>
      <div className="flex items-baseline justify-between">
        <p className={`text-[13px] ${principal ? 'text-white/60' : 'text-zinc-500'}`}><span className={`font-semibold ${principal ? 'text-white' : 'text-zinc-900'}`}>{titulo}</span> · <span className="capitalize">{fechaLarga(fecha)}</span></p>
        <p className="text-[22px] font-semibold tabular-nums tracking-tight">{items.length ? $(total) : ''}</p>
      </div>
      {items.length === 0 ? <p className={`text-[13.5px] mt-2 ${principal ? 'text-white/60' : 'text-zinc-400'}`}>Nada que pagar. Tranquilo.</p> : (
        <div className="mt-2 space-y-0.5">
          {items.map(i => (
            <button key={i.key} onClick={() => onSel(i)} className={`w-full flex justify-between gap-3 py-1.5 text-[14px] text-left ${principal ? 'hover:text-white/80' : 'hover:text-zinc-600'}`}>
              <span className="truncate">{i.nombre}{i.ambito === 'personal' ? <span className={`ml-1.5 text-[11px] ${principal ? 'text-white/50' : 'text-zinc-400'}`}>personal</span> : null}</span>
              <span className="tabular-nums flex-none">{i.moneda === 'USD' ? `US$${i.montoOriginal}` : $(restante(i))}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function Fila({ color, t, v }: { color: string; t: string; v: number }) {
  return <p className="flex justify-between text-[13px] py-1"><span className="flex items-center gap-2"><i className="w-2 h-2 rounded-full" style={{ background: color }} />{t}</span><b className="font-semibold tabular-nums">{$(v)}</b></p>
}

export function Renglon({ i, onSel, onCheck, conFecha }: { i: Item; onSel: (i: Item) => void; onCheck: (i: Item) => void; conFecha?: boolean }) {
  const pagado = i.estado === 'pagado'
  const detalle = [
    conFecha ? fechaLarga(i.fecha) : null,
    i.estado === 'vencido' ? `Era el ${fechaCorta(i.fecha)}` : null,
    i.movido ? `Movido del ${fechaCorta(i.fechaOriginal)}` : null,
    i.fechaMeta && !pagado ? `Meta: antes del ${fechaCorta(i.fechaMeta)}` : null,
    i.sucursal && i.sucursal !== 'General' ? i.sucursal : null,
    i.ambito === 'personal' ? 'Personal' : null,
    i.estado === 'parcial' ? `Abonado ${$(Number(i.montoPagado ?? 0))}` : null,
  ].filter(Boolean).join(' · ')
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 border-t border-zinc-100 hover:bg-zinc-50/60">
      <button onClick={() => onCheck(i)} aria-label={pagado ? 'Quitar pagado' : 'Marcar pagado'}
        className={`w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center flex-none transition ${pagado ? 'bg-[#0D9488] border-[#0D9488]' : i.estado === 'vencido' ? 'border-amber-300' : 'border-zinc-300'}`}>
        {pagado && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
      </button>
      <button onClick={() => onSel(i)} className="flex-1 min-w-0 text-left">
        <span className={`block text-[14px] truncate ${pagado ? 'line-through text-zinc-400' : 'text-zinc-900'}`}>{i.nombre}</span>
        {detalle && <span className="block text-[11.5px] text-zinc-500 truncate">{detalle}</span>}
      </button>
      <button onClick={() => onSel(i)} className="text-right flex-none">
        <span className={`block text-[14px] tabular-nums ${pagado ? 'text-zinc-400' : 'text-zinc-900'}`}>
          {i.moneda === 'USD' ? `US$${i.montoOriginal.toLocaleString('es-MX')}` : $(i.monto)}
          {i.estimado && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 align-middle">estimado</span>}
          {i.cambiado && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-100 text-zinc-500 align-middle">este mes</span>}
          {i.gastoId && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 align-middle">Finanzas</span>}
        </span>
        {i.moneda === 'USD' && <span className="block text-[11px] text-zinc-400 tabular-nums">≈ {$(i.monto)}</span>}
      </button>
    </div>
  )
}

export function Grupo({ titulo, items, onSel, onCheck, rojo, vacio, conFecha, plegado }: {
  titulo: string; items: Item[]; onSel: (i: Item) => void; onCheck: (i: Item) => void; rojo?: boolean; vacio?: string; conFecha?: boolean; plegado?: boolean
}) {
  const [abierto, setAbierto] = useState(!plegado)
  if (!items.length && !vacio) return null
  return (
    <div>
      <button onClick={() => setAbierto(!abierto)} className={`w-full flex justify-between items-center px-4 pt-3 pb-1.5 text-[11px] uppercase tracking-wider ${rojo ? 'text-amber-700' : 'text-zinc-500'}`}>
        <span className="flex items-center gap-1">{titulo}</span>
        <span className="normal-case tracking-normal">{items.length ? $(items.reduce((s, i) => s + (i.estado === 'pagado' ? Number(i.montoPagado ?? i.monto) : restante(i)), 0)) : ''}</span>
      </button>
      {abierto && (items.length ? items.map(i => <Renglon key={i.key} i={i} onSel={onSel} onCheck={onCheck} conFecha={conFecha} />)
        : <p className="px-4 pb-3 text-[13px] text-zinc-400">{vacio}</p>)}
    </div>
  )
}

export function PorDia({ titulo, items, onSel, onCheck }: { titulo: string; items: Item[]; onSel: (i: Item) => void; onCheck: (i: Item) => void }) {
  if (!items.length) return null
  const dias = [...new Set(items.map(i => i.fecha))]
  return (
    <div>
      <p className="flex justify-between px-4 pt-3 pb-1 text-[11px] uppercase tracking-wider text-zinc-500"><span>{titulo}</span><span className="normal-case tracking-normal">{$(items.reduce((s, i) => s + restante(i), 0))}</span></p>
      {dias.map(f => (
        <div key={f}>
          <p className="px-4 pt-2 pb-0.5 text-[12px] font-medium text-zinc-700 capitalize">{fechaLarga(f)}</p>
          {items.filter(i => i.fecha === f).map(i => <Renglon key={i.key} i={i} onSel={onSel} onCheck={onCheck} />)}
        </div>
      ))}
    </div>
  )
}

export function Hoja({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-black/35" />
      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[17px] font-semibold">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1 text-zinc-400"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const inp = 'w-full px-3 py-2.5 text-[15px] border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-[#0D9488]'
export const lbl = 'block text-[12px] text-zinc-500 mb-1'

export function DetallePago({ i, tc, empleados = [], montoInicial, onCerrar, onCambio }: { i: Item; tc: number; empleados?: Empleado[]; montoInicial?: number; onCerrar: () => void; onCambio: () => void }) {
  const negocio = i.ambito === 'optica'
  const [aFinanzas, setAFinanzas] = useState(negocio && !i.gastoId && i.origen !== 'deuda')
  const [metodo, setMetodo] = useState(i.metodo || (i.moneda === 'USD' ? 'dolares' : 'efectivo'))
  const [cat, setCat] = useState(catFinanzas(i))
  const [suc, setSuc] = useState(i.sucursal && SUCURSALES.includes(i.sucursal) ? i.sucursal : 'General')
  const [emp, setEmp] = useState(i.origen === 'nomina' ? i.pagoKey.replace('nomina:', '') : '')
  const [preguntarBorrar, setPreguntarBorrar] = useState(false)
  const datosPago = () => ({
    metodo_pago: metodo,
    ...(aFinanzas || i.gastoId ? { finanzas: { concepto: i.nombre, categoria: cat, sucursal: suc, empleado_id: emp || null } } : {}),
  })
  const [monto, setMonto] = useState(String(i.montoOriginal))
  const [adelante, setAdelante] = useState(false)
  const yaAbonado = i.estado === 'parcial' ? Number(i.montoPagado ?? 0) : 0
  const [pagado, setPagado] = useState(String(i.estado === 'pagado' ? Number(i.montoPagado ?? i.monto) : montoInicial ?? Math.round(restante(i) * 100) / 100))
  const [fechaPago, setFechaPago] = useState(i.fechaPago ?? new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' }))
  const [notas, setNotas] = useState(i.estado === 'pagado' ? (i.notas ?? '') : '')
  const [guardando, setGuardando] = useState(false)
  const [err, setErr] = useState('')
  const auto = i.origen !== 'pago'
  const run = async (b: Record<string, unknown>) => {
    setGuardando(true); setErr('')
    try { await post({ pago_key: i.pagoKey, fecha_vencimiento: i.fechaOriginal, ...b }); onCambio() } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setGuardando(false) }
  }
  const montoCambio = Number(monto) !== i.montoOriginal
  const [fecha, setFecha] = useState(i.fecha)
  const [fechaAdelante, setFechaAdelante] = useState(false)
  const fechaCambio = fecha !== i.fecha
  const puedeAdelante = i.origen === 'pago' && i.frecuencia !== 'unica' && i.frecuencia !== 'cada_n_dias'
  const guardarFecha = () => fechaAdelante && puedeAdelante
    ? run({ accion: 'cambiar_dia', id: i.pagoKey, fecha })
    : run({ accion: 'reprogramar', fecha: fechaCambio ? fecha : i.fechaOriginal })
  return (
    <Hoja titulo={i.nombre} onCerrar={onCerrar}>
      <p className="text-[13px] text-zinc-500 -mt-2 mb-3">{i.sucursal ? i.sucursal : ''}{i.notas && i.estado !== 'pagado' ? `${i.sucursal ? ' · ' : ''}${i.notas}` : ''}{i.movido ? `${i.sucursal || i.notas ? ' · ' : ''}Movido (era el ${fechaCorta(i.fechaOriginal)})` : ''}</p>

      {/* Fecha en que toca: se puede mover solo esta vez o de aquí en adelante */}
      {i.estado !== 'pagado' && (
        <div className="mb-4">
          <label className={lbl}>¿Cuándo lo pagas?</label>
          <div className="flex gap-2">
            <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} />
            {(fechaCambio || i.movido) && <button disabled={guardando} onClick={guardarFecha} className="px-4 rounded-xl bg-zinc-900 text-white text-[13px] font-semibold whitespace-nowrap">{fechaCambio ? 'Guardar fecha' : 'Regresar a su día'}</button>}
          </div>
          {fechaCambio && puedeAdelante && (
            <div className="grid grid-cols-2 bg-zinc-100 rounded-xl p-1 mt-2 text-[13px]">
              {[[false, 'Solo esta vez'], [true, 'De aquí en adelante']].map(([v, t]) => (
                <button key={String(v)} onClick={() => setFechaAdelante(v as boolean)} className={`py-1.5 rounded-lg ${fechaAdelante === v ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t as string}</button>
              ))}
            </div>
          )}

        </div>
      )}
      {i.desglose.length > 0 && (
        <div className="bg-zinc-50 rounded-xl px-3 py-2 mb-3">
          {i.desglose.map((l, k) => <p key={k} className="flex justify-between text-[13px] py-0.5"><span className="text-zinc-600">{l.concepto}</span><span className="tabular-nums">{$(Number(l.monto))}</span></p>)}
        </div>
      )}

      {!auto || i.origen === 'deuda' ? (
        <div className="mb-4">
          <label className={lbl}>Monto {i.moneda === 'USD' ? '(USD)' : ''}</label>
          <div className="flex gap-2">
            <input inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} className={inp} />
            {montoCambio && <button disabled={guardando} onClick={() => run({ accion: 'monto', monto: Number(monto), adelante })} className="px-4 rounded-xl bg-zinc-900 text-white text-[13px] font-semibold whitespace-nowrap">Guardar monto</button>}
          </div>
          {montoCambio && !auto && (
            <div className="grid grid-cols-2 bg-zinc-100 rounded-xl p-1 mt-2 text-[13px]">
              {[[false, 'Solo este mes'], [true, 'De aquí en adelante']].map(([v, t]) => (
                <button key={String(v)} onClick={() => setAdelante(v as boolean)} className={`py-1.5 rounded-lg ${adelante === v ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t as string}</button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 mb-2">
        <label><span className={lbl}>{i.estado === 'pagado' ? 'Pagado' : yaAbonado ? `Abono (ya van ${$(yaAbonado)})` : '¿Cuánto pagas?'}</span><input inputMode="decimal" value={pagado} onChange={e => setPagado(e.target.value.replace(/[^\d.]/g, ''))} className={inp} /></label>
        <label><span className={lbl}>Fecha de pago</span><input type="date" value={fechaPago} onChange={e => setFechaPago(e.target.value)} className={inp} /></label>
      </div>
      <input value={notas} onChange={e => setNotas(e.target.value)} placeholder="Nota (opcional)" className={inp + ' mb-3'} />
      {i.estado !== 'pagado' && <>
        <label className={lbl}>¿Con qué pagaste?</label>
        <div className="mb-3"><Chips opciones={METODOS} valor={metodo} onChange={setMetodo} /></div>
      </>}
      {negocio && i.estado !== 'pagado' && !i.gastoId && (
        <div className="rounded-2xl bg-teal-50/70 px-3.5 py-3 mb-3">
          <button type="button" onClick={() => setAFinanzas(!aFinanzas)} className="w-full flex items-center gap-3 text-left">
            <span className="flex-1"><span className="block text-[14px] font-semibold">Registrar también en Finanzas</span>
              </span>
            <span className={`w-11 h-6 rounded-full relative flex-none transition-colors ${aFinanzas ? 'bg-[#0D9488]' : 'bg-zinc-300'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${aFinanzas ? 'right-0.5' : 'right-[22px]'}`} /></span>
          </button>
          {aFinanzas && (
            <div className="grid grid-cols-2 gap-2 mt-3">
              <label><span className={lbl}>Categoría</span><select value={cat} onChange={e => setCat(e.target.value)} className={inp}>{CATS_FIN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
              <label><span className={lbl}>Sucursal</span><select value={suc} onChange={e => setSuc(e.target.value)} className={inp}>{SUCURSALES.map(x => <option key={x}>{x}</option>)}</select></label>
              {(cat === 'nomina' || cat === 'bonos_comisiones') && (
                <label className="col-span-2"><span className={lbl}>Empleado</span><select value={emp} onChange={e => setEmp(e.target.value)} className={inp}>
                  <option value="">—</option>{empleados.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
              )}
            </div>
          )}
        </div>
      )}
      {i.gastoId && <p className="text-[12.5px] text-[#0D9488] mb-3">✓ Ligado a un egreso de Finanzas</p>}
      {preguntarBorrar && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 mb-3 text-[13px]">
          <p className="mb-2">Este pago tiene un egreso en Finanzas. ¿Qué hago con él?</p>
          <div className="flex gap-2">
            <button disabled={guardando} onClick={() => run({ accion: 'desmarcar', borrar_finanzas: true })} className="flex-1 py-2 rounded-xl bg-[#0B0E14] text-white font-semibold">Borrarlo también</button>
            <button disabled={guardando} onClick={() => run({ accion: 'desmarcar' })} className="flex-1 py-2 rounded-xl border border-zinc-300">Dejarlo en Finanzas</button>
          </div>
        </div>
      )}
      {err && <p className="text-[13px] text-red-600 mb-2">{err}</p>}
      <div className="flex gap-2">
        {i.estado === 'pagado' || i.estado === 'parcial'
          ? <button disabled={guardando} onClick={() => i.gastoId ? setPreguntarBorrar(true) : run({ accion: 'desmarcar' })} className="px-4 py-3 rounded-xl border border-zinc-300 text-[14px]">Quitar pagado</button>
          : <button disabled={guardando} onClick={() => run({ accion: 'omitir', notas })} className="px-4 py-3 rounded-xl border border-zinc-300 text-[14px] text-zinc-600">Omitir este</button>}
        {(() => {
          const total = yaAbonado + (Number(pagado) || 0)
          const parcial = total < i.monto - 0.5
          return (
            <button disabled={guardando || !Number(pagado) || i.estado === 'pagado'} onClick={() => run({ accion: 'pagar', parcial, monto_pagado: Math.round(total * 100) / 100, fecha_pago: fechaPago, notas, ...datosPago() })}
              className="flex-1 py-3 rounded-xl bg-[#0D9488] text-white text-[15px] font-semibold disabled:opacity-40">{guardando ? 'Guardando…' : i.estado === 'pagado' ? 'Pagado ✓' : parcial ? 'Abonar' : 'Pagado'}</button>
          )
        })()}
      </div>
      {i.moneda === 'USD' && <p className="text-[11.5px] text-zinc-400 mt-2">US${i.montoOriginal} ≈ {$(i.monto)}</p>}
    </Hoja>
  )
}

export function NuevoPago({ ambito, onCerrar, onCambio }: { ambito: 'optica' | 'personal'; onCerrar: () => void; onCambio: () => void }) {
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
  const [f, setF] = useState({ ambito, nombre: '', sucursal: ambito === 'optica' ? 'General' : '', monto: '', moneda: 'MXN', tipo_monto: 'fijo', frecuencia: 'mensual', dia_mes: '1', dia_semana: '1', cada_n: '1', fecha_inicio: hoy, obligatorio: true })
  const [err, setErr] = useState(''), [g, setG] = useState(false)
  const set = (k: string, v: unknown) => setF(x => ({ ...x, [k]: v }))
  const guardar = async () => {
    setG(true); setErr('')
    try {
      await post({
        accion: 'nuevo_pago', ambito: f.ambito, nombre: f.nombre.trim(), sucursal: f.ambito === 'optica' ? f.sucursal : null,
        monto: Number(f.monto) || 0, moneda: f.moneda, tipo_monto: f.tipo_monto, frecuencia: f.frecuencia,
        dia_mes: ['mensual', 'bimestral', 'anual'].includes(f.frecuencia) ? Number(f.dia_mes) : null,
        dia_semana: f.frecuencia === 'semanal' ? Number(f.dia_semana) : null,
        mes: f.frecuencia === 'anual' ? Number(f.fecha_inicio.slice(5, 7)) : null,
        cada_n: Number(f.cada_n) || 1, fecha_inicio: f.fecha_inicio, obligatorio: f.obligatorio,
      })
      onCambio()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }
  return (
    <Hoja titulo="Nuevo pago" onCerrar={onCerrar}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 bg-zinc-100 rounded-xl p-1 text-[13px]">
          {(['optica', 'personal'] as const).map(a => <button key={a} onClick={() => set('ambito', a)} className={`py-1.5 rounded-lg ${f.ambito === a ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{a === 'optica' ? 'Ópticas' : 'Personal'}</button>)}
        </div>
        <input value={f.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Nombre (ej. Renta, Izzi…)" className={inp} autoFocus />
        {f.ambito === 'optica' && <select value={f.sucursal} onChange={e => set('sucursal', e.target.value)} className={inp}>{SUCURSALES.map(s => <option key={s}>{s}</option>)}</select>}
        <div className="grid grid-cols-[1fr_90px_1fr] gap-2">
          <input inputMode="decimal" value={f.monto} onChange={e => set('monto', e.target.value.replace(/[^\d.]/g, ''))} placeholder="Monto" className={inp} />
          <select value={f.moneda} onChange={e => set('moneda', e.target.value)} className={inp}><option>MXN</option><option>USD</option></select>
          <select value={f.tipo_monto} onChange={e => set('tipo_monto', e.target.value)} className={inp}><option value="fijo">Fijo</option><option value="variable">Variable</option><option value="estimado">Estimado</option></select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select value={f.frecuencia} onChange={e => set('frecuencia', e.target.value)} className={inp}>
            <option value="semanal">Cada semana</option><option value="mensual">Cada mes</option><option value="bimestral">Cada 2 meses</option>
            <option value="anual">Cada año</option><option value="cada_n_dias">Cada N días</option><option value="unica">Una sola vez</option>
          </select>
          {['mensual', 'bimestral', 'anual'].includes(f.frecuencia) && <input inputMode="numeric" value={f.dia_mes} onChange={e => set('dia_mes', e.target.value.replace(/\D/g, ''))} placeholder="Día del mes (31 = último)" className={inp} />}
          {f.frecuencia === 'semanal' && <select value={f.dia_semana} onChange={e => set('dia_semana', e.target.value)} className={inp}>{DIAS.map((x, k) => <option key={k} value={k} className="capitalize">{x}</option>)}</select>}
          {f.frecuencia === 'cada_n_dias' && <input inputMode="numeric" value={f.cada_n} onChange={e => set('cada_n', e.target.value.replace(/\D/g, ''))} placeholder="Cada cuántos días" className={inp} />}
        </div>
        <label className="block"><span className={lbl}>{f.frecuencia === 'unica' ? 'Fecha' : 'Desde'}</span><input type="date" value={f.fecha_inicio} onChange={e => set('fecha_inicio', e.target.value)} className={inp} /></label>
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" checked={f.obligatorio} onChange={e => set('obligatorio', e.target.checked)} className="w-4 h-4" />Obligatorio</label>
        {err && <p className="text-[13px] text-red-600">{err}</p>}
        <button disabled={g || !f.nombre.trim()} onClick={guardar} className="w-full py-3 rounded-xl bg-[#0B0E14] text-white text-[15px] font-semibold disabled:opacity-40">{g ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Hoja>
  )
}

export function NuevaDeuda({ ambito, onCerrar, onCambio }: { ambito: 'optica' | 'personal'; onCerrar: () => void; onCambio: () => void }) {
  const [f, setF] = useState({ ambito, nombre: '', sucursal: 'Plaza Laureles', saldo_inicial: '', abono: '', dia_abono: '21', meta: '' })
  const [err, setErr] = useState(''), [g, setG] = useState(false)
  const set = (k: string, v: unknown) => setF(x => ({ ...x, [k]: v }))
  const meses = Number(f.saldo_inicial) && Number(f.abono) ? Math.ceil(Number(f.saldo_inicial) / Number(f.abono)) : 0
  return (
    <Hoja titulo="Nueva deuda" onCerrar={onCerrar}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 bg-zinc-100 rounded-xl p-1 text-[13px]">
          {(['optica', 'personal'] as const).map(a => <button key={a} onClick={() => set('ambito', a)} className={`py-1.5 rounded-lg ${f.ambito === a ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{a === 'optica' ? 'Ópticas' : 'Personal'}</button>)}
        </div>
        <input value={f.nombre} onChange={e => set('nombre', e.target.value)} placeholder="¿Qué se debe? (ej. Renta atrasada)" className={inp} autoFocus />
        {f.ambito === 'optica' && <select value={f.sucursal} onChange={e => set('sucursal', e.target.value)} className={inp}>{SUCURSALES.map(s => <option key={s}>{s}</option>)}</select>}
        <div className="grid grid-cols-3 gap-2">
          <label><span className={lbl}>Saldo</span><input inputMode="decimal" value={f.saldo_inicial} onChange={e => set('saldo_inicial', e.target.value.replace(/[^\d.]/g, ''))} className={inp} /></label>
          <label><span className={lbl}>Abono al mes</span><input inputMode="decimal" value={f.abono} onChange={e => set('abono', e.target.value.replace(/[^\d.]/g, ''))} className={inp} /></label>
          <label><span className={lbl}>Día</span><input inputMode="numeric" value={f.dia_abono} onChange={e => set('dia_abono', e.target.value.replace(/\D/g, ''))} className={inp} /></label>
        </div>
        {meses > 0 && <p className="text-[12.5px] text-zinc-500">Quedaría pagada en {meses} {meses === 1 ? 'mes' : 'meses'}.</p>}
        <input value={f.meta} onChange={e => set('meta', e.target.value)} placeholder="Meta (opcional, ej. liquidar en marzo)" className={inp} />
        {err && <p className="text-[13px] text-red-600">{err}</p>}
        <button disabled={g || !f.nombre.trim() || !Number(f.saldo_inicial) || !Number(f.abono)}
          onClick={async () => { setG(true); setErr(''); try { await post({ accion: 'nueva_deuda', ...f, sucursal: f.ambito === 'optica' ? f.sucursal : null }); onCambio() } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) } }}
          className="w-full py-3 rounded-xl bg-[#0B0E14] text-white text-[15px] font-semibold disabled:opacity-40">{g ? 'Guardando…' : 'Guardar deuda'}</button>
      </div>
    </Hoja>
  )
}

export function Deudas({ deudas, onCambio }: { deudas: DeudaV[]; onCambio: () => void }) {
  const [abono, setAbono] = useState<DeudaV | null>(null)
  const [monto, setMonto] = useState('')
  if (!deudas.length) return null
  return (
    <section className="bg-white border border-zinc-200 rounded-2xl p-4">
      <h3 className="text-[13.5px] font-semibold mb-3 flex items-center gap-1.5"><TrendingDown className="w-4 h-4 text-[#0D9488]" />Poniéndome al corriente</h3>
      {deudas.map(x => {
        const pct = Math.min(100, (x.abonado / Math.max(1, x.saldo_inicial)) * 100)
        const meses = x.saldo > 0 ? Math.ceil(x.saldo / x.abono) : 0
        return (
          <div key={x.id} className="mb-3.5 last:mb-0">
            <div className="flex justify-between text-[13px]"><span className="font-medium">{x.nombre}</span><span className="tabular-nums text-[#0D9488] font-semibold">{Math.round(pct)}%</span></div>
            <div className="h-2 rounded-full bg-zinc-100 mt-1.5 overflow-hidden"><i className="block h-full bg-[#0D9488] transition-all" style={{ width: `${pct}%` }} /></div>
            <div className="flex justify-between text-[11.5px] text-zinc-500 mt-1">
              <span>{x.saldo <= 0 ? '¡Liquidada!' : `${meses} ${meses === 1 ? 'abono' : 'abonos'} de ${$(x.abono)} · quedan ${$(x.saldo)}`}{x.meta ? ` · ${x.meta}` : ''}</span>
              {x.saldo > 0 ? <button onClick={() => { setAbono(x); setMonto('') }} className="text-[#0D9488] font-medium">Abono extra</button>
                : <button onClick={async () => { await post({ accion: 'cerrar_deuda', id: x.id }); onCambio() }} className="text-zinc-500">Archivar</button>}
            </div>
          </div>
        )
      })}
      {abono && (
        <Hoja titulo={`Abono extra · ${abono.nombre}`} onCerrar={() => setAbono(null)}>
          <p className="text-[13px] text-zinc-500 mb-3">Saldo actual {$(abono.saldo)}. Se registra hoy como pagado y baja el saldo.</p>
          <input inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Monto" className={inp + ' mb-3'} autoFocus />
          <button disabled={!Number(monto)} onClick={async () => { await post({ accion: 'abono_extra', id: abono.id, monto: Number(monto) }); setAbono(null); onCambio() }}
            className="w-full py-3 rounded-xl bg-[#0D9488] text-white text-[15px] font-semibold disabled:opacity-40">Registrar abono</button>
        </Hoja>
      )}
    </section>
  )
}

// ── Personal: gastos e ingresos del día a día ───────────────────
export function Personal({ d, mes, presMes, onRegistrar, onCambio }: { d: Datos; mes: string; presMes: Item[]; onRegistrar: () => void; onCambio: () => void }) {
  const [verDiscretos, setVerDiscretos] = useState(false)
  const [editDisc, setEditDisc] = useState(false)
  const [nuevoDisc, setNuevoDisc] = useState('')
  const movs = d.personal.filter(m => m.fecha.startsWith(mes))
  const pesos = (m: Mov) => m.moneda === 'USD' ? m.monto * d.tc : Number(m.monto)
  const esDisc = (c: string) => d.discretos.some(x => c.toUpperCase().includes(x))
  const gastos = movs.filter(m => m.tipo === 'gasto'), ingresos = movs.filter(m => m.tipo === 'ingreso')
  const totG = gastos.reduce((s, m) => s + pesos(m), 0), totI = ingresos.reduce((s, m) => s + pesos(m), 0)
  const fijosPagados = d.items.filter(i => i.ambito === 'personal' && !i.presupuesto && i.fecha.startsWith(mes) && (i.estado === 'pagado' || i.estado === 'parcial'))
    .reduce((s, i) => s + Number(i.montoPagado ?? i.monto), 0)

  // Por concepto (sin los discretos, que se juntan en "Otros")
  const porConcepto = new Map<string, { total: number; veces: number }>()
  let otros = 0, otrosIngreso = 0
  for (const m of gastos) {
    if (esDisc(m.concepto)) { otros += pesos(m); continue }
    const x = porConcepto.get(m.concepto) ?? { total: 0, veces: 0 }
    x.total += pesos(m); x.veces++; porConcepto.set(m.concepto, x)
  }
  for (const m of ingresos) if (esDisc(m.concepto)) otrosIngreso += pesos(m)
  const ranking = [...porConcepto.entries()].sort((a, b) => b[1].total - a[1].total)
  const max = ranking[0]?.[1].total || 1
  const presupuesto = presMes.reduce((s, i) => s + i.monto, 0)

  return (
    <>
      <section className="bg-white border border-zinc-200 rounded-2xl p-4">
        <h3 className="text-[13.5px] font-semibold mb-2 flex items-center gap-1.5"><Wallet className="w-4 h-4 text-violet-600" />Balance del mes</h3>
        <Fila color="#16a34a" t="Ingresos extra" v={totI} />
        <Fila color="#8B5CF6" t="Gastos registrados" v={totG} />
        <Fila color="#a1a1aa" t="Pagos fijos marcados" v={fijosPagados} />
        <p className="flex justify-between text-[13.5px] pt-2 mt-1 border-t border-zinc-100 font-semibold"><span>Resultado</span><span className={`tabular-nums ${totI - totG - fijosPagados < 0 ? 'text-zinc-900' : 'text-green-700'}`}>{$(totI - totG - fijosPagados)}</span></p>
        {(otros > 0 || otrosIngreso > 0) && (
          <button onClick={() => setVerDiscretos(!verDiscretos)} className="w-full flex justify-between items-center text-[12px] text-zinc-400 mt-2">
            <span className="flex items-center gap-1">{verDiscretos ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}Otros (discretos)</span>
            <span className="tabular-nums">{verDiscretos ? `−${$(otros)} · +${$(otrosIngreso)} · neto ${$(otrosIngreso - otros)}` : 'Toca para ver'}</span>
          </button>
        )}
        <p className="text-[11.5px] text-zinc-400 mt-2">Presupuesto del día a día este mes: {$(presupuesto)}</p>
      </section>

      <section className="bg-white border border-zinc-200 rounded-2xl p-4">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-[13.5px] font-semibold">En qué se va</h3>
          <button onClick={onRegistrar} className="text-[13px] text-[#0D9488] font-medium flex items-center gap-1"><Plus className="w-4 h-4" />Registrar</button>
        </div>
        {!ranking.length && <p className="text-[13px] text-zinc-400">Todavía no hay gastos registrados este mes.</p>}
        {ranking.slice(0, 10).map(([c, x]) => {
          const hormiga = x.veces >= 5 && x.total / x.veces <= 250
          return (
            <div key={c} className="mb-2.5 text-[12.5px]">
              <div className="flex justify-between gap-2"><span className="truncate">{c} · {x.veces} {x.veces === 1 ? 'vez' : 'veces'}{hormiga && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">hormiga</span>}</span><span className="tabular-nums">{$(x.total)}</span></div>
              <div className="h-1.5 rounded-full bg-zinc-100 mt-1 overflow-hidden"><i className="block h-full bg-violet-500" style={{ width: `${(x.total / max) * 100}%` }} /></div>
            </div>
          )
        })}
        <p className="text-[11px] text-zinc-400 mt-2">"Hormiga" = gasto chico que se repite 5 veces o más en el mes.</p>
      </section>

      <section className="bg-white border border-zinc-200 rounded-2xl p-4">
        <h3 className="text-[13.5px] font-semibold mb-2">Últimos registros</h3>
        {movs.slice(0, 25).map(m => (
          <div key={m.id} className="flex items-center gap-2 py-1.5 border-t border-zinc-100 first:border-0 text-[13px]">
            <span className="text-zinc-400 w-12 flex-none">{fechaCorta(m.fecha)}</span>
            <span className="flex-1 truncate">{esDisc(m.concepto) && !verDiscretos ? 'Otro' : m.concepto}</span>
            <span className={`tabular-nums ${m.tipo === 'ingreso' ? 'text-green-700' : ''}`}>{m.tipo === 'ingreso' ? '+' : ''}{m.moneda === 'USD' ? `US$${m.monto}` : $(Number(m.monto))}</span>
            <button onClick={async () => { if (confirm('¿Borrar este registro?')) { await post({ accion: 'borrar_personal', id: m.id }); onCambio() } }} aria-label="Borrar" className="text-zinc-300 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        {!movs.length && <p className="text-[13px] text-zinc-400">Sin registros.</p>}
        <div className="border-t border-zinc-100 mt-2 pt-2">
          <button onClick={() => setEditDisc(!editDisc)} className="text-[11.5px] text-zinc-400">Conceptos discretos ({d.discretos.length})</button>
          {editDisc && (
            <div className="mt-2 flex flex-wrap gap-1.5 items-center">
              {d.discretos.map(x => <span key={x} className="flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-zinc-100 text-[12px]">{x}
                <button onClick={async () => { await post({ accion: 'discretos', lista: d.discretos.filter(y => y !== x) }); onCambio() }} aria-label="Quitar"><X className="w-3 h-3" /></button></span>)}
              <input value={nuevoDisc} onChange={e => setNuevoDisc(e.target.value)} placeholder="Agregar…" className="px-2.5 py-1 rounded-full border border-zinc-300 text-[12px] w-28" />
              <button onClick={async () => { if (!nuevoDisc.trim()) return; await post({ accion: 'discretos', lista: [...d.discretos, nuevoDisc.trim()] }); setNuevoDisc(''); onCambio() }} className="text-[12px] text-[#0D9488]">Agregar</button>
              <p className="w-full text-[11px] text-zinc-400">Los que contengan estas palabras no salen en "En qué se va"; se juntan en "Otros" del balance.</p>
            </div>
          )}
        </div>
      </section>
    </>
  )
}

export function RegistroRapido({ frecuentes, discretos, onCerrar, onCambio }: { frecuentes: Datos['frecuentes']; discretos: string[]; onCerrar: () => void; onCambio: () => void }) {
  const [tipo, setTipo] = useState<'gasto' | 'ingreso'>('gasto')
  const [monto, setMonto] = useState('')
  const [concepto, setConcepto] = useState('')
  const [moneda, setMoneda] = useState<'MXN' | 'USD'>('MXN')
  const [fecha, setFecha] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' }))
  const [g, setG] = useState(false), [err, setErr] = useState('')
  const esDisc = (c: string) => discretos.some(x => c.toUpperCase().includes(x))
  const chips = frecuentes.filter(x => x.tipo === tipo && !esDisc(x.concepto)).slice(0, 8).map(x => x.concepto)
  const guardar = async () => {
    setG(true); setErr('')
    try { await post({ accion: 'personal', tipo, monto: Number(monto), concepto, moneda, fecha }); onCambio() }
    catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }
  return (
    <Hoja titulo={tipo === 'gasto' ? 'Gasto personal' : 'Ingreso extra'} onCerrar={onCerrar}>
      <div className="grid grid-cols-2 bg-zinc-100 rounded-xl p-1 text-[13px] mb-3">
        {(['gasto', 'ingreso'] as const).map(t => <button key={t} onClick={() => setTipo(t)} className={`py-1.5 rounded-lg ${tipo === t ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t === 'gasto' ? 'Gasto' : 'Ingreso extra'}</button>)}
      </div>
      <div className="flex items-center justify-center gap-2 my-2">
        <span className="text-[34px] font-semibold text-zinc-300">{moneda === 'USD' ? 'US$' : '$'}</span>
        <input autoFocus inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0"
          className="w-44 text-[44px] font-semibold tracking-tight text-center tabular-nums focus:outline-none bg-transparent" />
        <button onClick={() => setMoneda(moneda === 'MXN' ? 'USD' : 'MXN')} className="text-[12px] px-2 py-1 rounded-lg bg-zinc-100 text-zinc-600">{moneda}</button>
      </div>
      <input value={concepto} onChange={e => setConcepto(e.target.value)} placeholder={tipo === 'gasto' ? '¿En qué? (comida, mandado, gasolina…)' : '¿De qué? (propina, renta familiar…)'} className={inp + ' mb-2'} />
      {chips.length > 0 && <div className="flex flex-wrap gap-1.5 mb-3">{chips.map(c => <button key={c} onClick={() => setConcepto(c)} className={`px-3 py-1.5 rounded-full text-[13px] ${concepto.toUpperCase() === c ? 'bg-teal-50 text-[#0D9488] font-semibold' : 'bg-zinc-100 text-zinc-600'}`}>{c}</button>)}</div>}
      <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp + ' mb-3'} />
      {err && <p className="text-[13px] text-red-600 mb-2">{err}</p>}
      <button disabled={g || !Number(monto) || !concepto.trim()} onClick={guardar} className="w-full py-3.5 rounded-xl bg-[#0B0E14] text-white text-[16px] font-semibold disabled:opacity-40">{g ? 'Guardando…' : 'Guardar'}</button>
    </Hoja>
  )
}

// ── Lo gastado en un rango (cada peso una sola vez) ──────────────
// Negocio = egresos de Finanzas (sin caja ni retiros). Personal = pagos fijos personales marcados + gastos registrados.
export type Mvto = { key: string; fecha: string; tipo: 'negocio' | 'personal' | 'ingreso'; concepto: string; monto: number; detalle: string; discreto: boolean }
export function movimientos(d: Datos, desde: string, hasta: string): Mvto[] {
  const enRango = (f: string | null | undefined) => !!f && f >= desde && f <= hasta
  const esDisc = (c: string) => d.discretos.some(x => c.toUpperCase().includes(x))
  const out: Mvto[] = []
  for (const r of d.finanzasRows ?? []) if (enRango(r.fecha))
    out.push({ key: 'f' + r.id, fecha: r.fecha, tipo: 'negocio', concepto: r.concepto || CAT_LABEL[r.categoria] || 'Egreso', monto: Number(r.monto), detalle: [CAT_LABEL[r.categoria] ?? r.categoria, r.sucursal].filter(Boolean).join(' · '), discreto: false })
  for (const i of d.items) if (i.ambito === 'personal' && !i.presupuesto && i.origen !== 'deuda' && (i.estado === 'pagado' || i.estado === 'parcial') && enRango(i.fechaPago))
    out.push({ key: 'c' + i.key, fecha: i.fechaPago!, tipo: 'personal', concepto: i.nombre, monto: Number(i.montoPagado ?? i.monto), detalle: 'Pago fijo', discreto: false })
  for (const m of d.personal) if (enRango(m.fecha)) {
    const v = m.moneda === 'USD' ? Number(m.monto) * d.tc : Number(m.monto)
    out.push({ key: 'p' + m.id, fecha: m.fecha, tipo: m.tipo === 'ingreso' ? 'ingreso' : 'personal', concepto: m.concepto, monto: v, detalle: METODOS.find(x => x[0] === m.metodo_pago)?.[1] ?? '', discreto: esDisc(m.concepto) })
  }
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha))
}
export function sumar(l: Mvto[], tipo: Mvto['tipo']) { return l.filter(x => x.tipo === tipo).reduce((s, x) => s + x.monto, 0) }

// ── Íconos y gráficas ────────────────────────────────────────────
export function iconoDe(i: Pick<Item, 'nombre' | 'categoria' | 'origen' | 'ambito'>): string {
  const n = i.nombre.toLowerCase(), c = (i.categoria || '').toLowerCase()
  if (i.origen === 'nomina' || c === 'nomina' || n.startsWith('aguinaldo')) return '👤'
  if (i.origen === 'deuda') return '📉'
  if (/agua|cespt/.test(n)) return '💧'
  if (/cfe/.test(n)) return '⚡'
  if (/telnor|izzi/.test(n)) return '📶'
  if (c === 'renta' || n.includes('renta')) return i.ambito === 'personal' ? '🏡' : '🏠'
  if (c === 'comisiones') return '⭐'
  if (c === 'suscripciones') return '🔁'
  if (c === 'marketing') return '📣'
  if (c === 'escuela') return '🎒'
  if (c === 'seguros') return '🛡️'
  if (c === 'cuotas') return '🤝'
  return '💳'
}
export const ICONO_CAT: Record<string, string> = {
  nomina: '👤', renta: '🏠', servicios: '💡', proveedores: '📦', bonos_comisiones: '⭐', limpieza: '🧽', marketing: '📣',
  mantenimiento: '🔧', papeleria: '📎', armazones: '👓', estuches: '💼', material: '🧰', lente_extra: '🔍', sprays: '🧴', otros: '•••', comision_terminal: '🏦', laboratorio: '🔬', garantias: '🔁',
}

// Anillo / dona en SVG. partes: [valor, color]
export function Dona({ partes, size = 96, grosor = 7, fondo = '#f0f0f2', children }: { partes: [number, string][]; size?: number; grosor?: number; fondo?: string; children?: React.ReactNode }) {
  const total = partes.reduce((s, p) => s + p[0], 0)
  const r = 15.9155, C = 100
  let acc = 0
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg viewBox="0 0 42 42" width={size} height={size} className="-rotate-90">
        <circle cx="21" cy="21" r={r} fill="none" stroke={fondo} strokeWidth={grosor} />
        {total > 0 && partes.map(([v, col], k) => {
          const len = (v / total) * C
          const el = <circle key={k} cx="21" cy="21" r={r} fill="none" stroke={col} strokeWidth={grosor} strokeDasharray={`${Math.max(0, len - (partes.length > 1 ? 0.8 : 0))} ${C}`} strokeDashoffset={-acc} />
          acc += len
          return el
        })}
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  )
}

export function FilaPago({ i, onSel }: { i: Item; onSel: (i: Item) => void }) {
  const pagado = i.estado === 'pagado'
  const sub = [
    i.estado === 'vencido' ? `Era el ${fechaCorta(i.fecha)}` : null,
    i.movido ? `Movido del ${fechaCorta(i.fechaOriginal)}` : null,
    i.fechaMeta && !pagado ? `Meta: antes del ${fechaCorta(i.fechaMeta)}` : null,
    i.sucursal && i.sucursal !== 'General' ? i.sucursal : null,
    i.ambito === 'personal' ? 'Personal' : null,
    i.estado === 'parcial' ? `Abonado ${$(Number(i.montoPagado ?? 0))}` : null,
  ].filter(Boolean).join(' · ')
  return (
    <button onClick={() => onSel(i)} className={`w-full flex items-center gap-3 py-2.5 text-left active:scale-[.99] transition-transform ${pagado ? 'opacity-45' : ''}`}>
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center text-[16px] flex-none ${pagado ? 'bg-zinc-100' : i.ambito === 'personal' ? 'bg-violet-50' : 'bg-teal-50'}`}>{pagado ? '✓' : iconoDe(i)}</span>
      <span className="flex-1 min-w-0">
        <span className={`block text-[14.5px] truncate ${pagado ? 'line-through' : ''}`}>{i.nombre}</span>
        {sub && <span className={`block text-[11.5px] truncate ${i.estado === 'vencido' ? 'text-amber-700' : 'text-zinc-400'}`}>{sub}</span>}
      </span>
      <span className="text-right flex-none">
        <span className={`block text-[14.5px] font-semibold tabular-nums ${i.estimado && !pagado ? 'text-zinc-400' : ''}`}>{i.moneda === 'USD' && i.estado !== 'parcial' ? `US$${i.montoOriginal.toLocaleString('es-MX')}` : $(pagado ? Number(i.montoPagado ?? i.monto) : restante(i))}</span>
      </span>
    </button>
  )
}

export const card = 'bg-white rounded-[20px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-zinc-100'

// ── Calendario del mes: cada día muestra lo que falta; ✓ cuando se liquida; amarillo/rojo si se atrasa ──
export function resumenDia(items: Item[], f: string, hoy: string) {
  const delDia = items.filter(i => i.fecha === f && !i.presupuesto && i.estado !== 'omitido' && i.estado !== 'cancelado')
  const falta = delDia.filter(pendiente).reduce((s, i) => s + restante(i), 0)
  const estado: 'nada' | 'ok' | 'futuro' | 'atrasado' | 'muy' =
    !delDia.length ? 'nada' : falta <= 0.5 ? 'ok' : f >= hoy ? 'futuro'
      : (new Date(hoy + 'T12:00:00').getTime() - new Date(f + 'T12:00:00').getTime()) / 86400000 > 7 ? 'muy' : 'atrasado'
  return { delDia, falta, estado }
}
const k$ = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1).replace('.0', '')}k` : `$${Math.round(v)}`

export function CalMes({ items, mes, hoy, sel, onSel, grande }: { items: Item[]; mes: string; hoy: string; sel: string; onSel: (f: string) => void; grande?: boolean }) {
  const [y, m] = mes.split('-').map(Number)
  const dias = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const primero = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7   // lunes = 0
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] text-zinc-400 mb-1">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, k) => <span key={k}>{l}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: primero }).map((_, k) => <span key={'v' + k} />)}
        {Array.from({ length: dias }).map((_, k) => {
          const f = `${mes}-${String(k + 1).padStart(2, '0')}`
          const r = resumenDia(items, f, hoy)
          const on = f === sel, esHoy = f === hoy
          const fondo = r.estado === 'atrasado' ? 'bg-amber-50 border-amber-200' : r.estado === 'muy' ? 'bg-red-50 border-red-200' : 'bg-white border-zinc-100'
          return (
            <button key={f} onClick={() => onSel(f)}
              className={`rounded-xl border flex flex-col items-center justify-start transition-transform active:scale-95 ${grande ? 'min-h-[58px] pt-1.5' : 'min-h-[44px] pt-1'} ${fondo} ${on ? 'ring-2 ring-[#0D9488] ring-offset-0' : ''}`}>
              <span className={`text-[12.5px] font-semibold leading-none ${esHoy ? 'text-[#0D9488]' : ''}`}>{k + 1}</span>
              <span className={`mt-1 text-[10.5px] leading-none tabular-nums font-semibold ${r.estado === 'ok' ? 'text-green-600' : r.estado === 'atrasado' ? 'text-amber-700' : r.estado === 'muy' ? 'text-red-600' : 'text-[#0D9488]'}`}>
                {r.estado === 'ok' ? '✓' : r.estado === 'nada' ? '' : k$(r.falta)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function DiaDetalle({ items, f, hoy, onSel }: { items: Item[]; f: string; hoy: string; onSel: (i: Item) => void }) {
  const r = resumenDia(items, f, hoy)
  return (
    <section className={card}>
      <div className="flex justify-between items-baseline">
        <h2 className="text-[15px] font-semibold capitalize">{f === hoy ? 'Hoy' : fechaLarga(f)}</h2>
        {r.delDia.length > 0 && <span className={`text-[13px] font-semibold tabular-nums ${r.estado === 'ok' ? 'text-green-600' : r.estado === 'atrasado' ? 'text-amber-700' : r.estado === 'muy' ? 'text-red-600' : 'text-zinc-500'}`}>{r.estado === 'ok' ? '✓' : $(r.falta)}</span>}
      </div>
      {r.delDia.length ? <div className="mt-1 divide-y divide-zinc-100">{[...r.delDia].sort((a, b) => Number(!pendiente(a)) - Number(!pendiente(b))).map(i => <FilaPago key={i.key} i={i} onSel={onSel} />)}</div>
        : <p className="pt-2 text-[13.5px] text-zinc-400">—</p>}
    </section>
  )
}

// ── Pasar dinero entre cuentas (el balance no cambia) ────────────
export const CUENTAS: [string, string][] = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['usd', 'Dólares']]
export function PasarDinero({ tc, onCerrar, onCambio }: { tc: number; onCerrar: () => void; onCambio: () => void }) {
  const [de, setDe] = useState('efectivo'), [a, setA] = useState('tarjeta')
  const [m, setM] = useState(''), [recibe, setRecibe] = useState('')
  const [g, setG] = useState(false), [err, setErr] = useState('')
  const conUsd = de === 'usd' || a === 'usd'
  const sugerido = !Number(m) ? '' : de === 'usd' ? String(Math.round(Number(m) * tc * 100) / 100) : a === 'usd' ? String(Math.round(Number(m) / tc * 100) / 100) : m
  const guardar = async () => {
    const md = Number(m), ma = conUsd ? Number(recibe || sugerido) : md
    if (de === a) { setErr('Elige dos cuentas distintas'); return }
    if (!(md > 0) || !(ma > 0)) { setErr('Escribe un monto'); return }
    setG(true); setErr('')
    try { await post({ accion: 'traspaso', de, a, monto_de: md, monto_a: ma }); onCambio() } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }
  return (
    <Hoja titulo="Pasar dinero" onCerrar={onCerrar}>
      <p className="text-[12.5px] text-zinc-500 mb-1">De</p>
      <Chips opciones={CUENTAS} valor={de} onChange={v => { setDe(v); setErr('') }} />
      <p className="text-[12.5px] text-zinc-500 mt-3 mb-1">A</p>
      <Chips opciones={CUENTAS} valor={a} onChange={v => { setA(v); setErr('') }} />
      <input inputMode="decimal" value={m} onChange={e => { setM(e.target.value.replace(/[^\d.]/g, '')); setErr('') }}
        placeholder={de === 'usd' ? 'Dólares que salen' : 'Monto'} className={inp + ' mt-4'} />
      {conUsd && <input inputMode="decimal" value={recibe} onChange={e => setRecibe(e.target.value.replace(/[^\d.]/g, ''))}
        placeholder={`Recibes ${sugerido ? (a === 'usd' ? 'US$' : '$') + sugerido : ''}`} className={inp + ' mt-2'} />}
      {err && <p className="text-[13px] text-red-600 mt-2">{err}</p>}
      <button disabled={g} onClick={guardar} className="w-full mt-4 py-3 rounded-xl bg-[#0D9488] text-white text-[15px] font-semibold disabled:opacity-40">{g ? 'Guardando…' : 'Pasar'}</button>
    </Hoja>
  )
}
