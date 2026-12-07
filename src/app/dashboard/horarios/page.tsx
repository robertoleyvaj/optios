'use client'
// Horarios · Fase 1: armar la catorcena por sucursal o por persona, con alertas en vivo.
// Por ahora solo el administrador (ver ARMAN en /api/horarios).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Loader2, X, Coffee, Moon, AlertTriangle, Clock, Check, Plus, CalendarHeart, Plane } from 'lucide-react'
import RequireRol from '@/components/RequireRol'
import {
  SUCURSALES, CORTO, COLOR, DIAS_CORTOS, MESES, hhmm, sumarDias, diaSemana, lunesDe, festivo, abre,
  minutosDia, minutosSemana, jornadaMax, validar, exceso, huecos, libres,
  type Bloque, type Config, type Personal, type Ausencia, type Especial,
} from '@/lib/horarios/reglas'

type Datos = { ok: boolean; error?: string; sinTablas?: boolean; inicio: string; fin: string; config: Config; personal: Personal[]; periodo: { id: string; estado: string } | null; bloques: Bloque[]; ausencias: Ausencia[]; periodos: { inicio: string; estado: string }[]; esAdmin: boolean }
type Hoja = { modo: 'ver'; id: string } | { modo: 'add'; p: string | null; t: 'turno' | 'comida' | 'descanso' | 'ausencia'; s: string; a: number; b: number; motivo: string; err: string; conComida?: boolean; ca?: number; cb?: number }

const V0 = 540, V1 = 1200   // 9:00 a 20:00 en la línea de tiempo
const pc = (m: number) => ((m - V0) / (V1 - V0)) * 100
const tint = (c: string, a: number) => `color-mix(in srgb, ${c} ${a}%, transparent)`
const hTxt = (min: number) => `${Math.round(min / 60 * 100) / 100}`
const hoyTJ = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
const fechaTit = (ini: string, fin: string) => {
  const [, m1, d1] = ini.split('-').map(Number), [y2, m2, d2] = fin.split('-').map(Number)
  return m1 === m2 ? `${d1} – ${d2} de ${MESES[m2 - 1]} ${y2}` : `${d1} de ${MESES[m1 - 1]} – ${d2} de ${MESES[m2 - 1]} ${y2}`
}
const card = 'bg-white rounded-2xl border border-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
const rayado = 'repeating-linear-gradient(135deg,transparent,transparent 6px,rgba(0,0,0,.06) 6px,rgba(0,0,0,.06) 7px)'

async function post(body: Record<string, unknown>) {
  const r = await fetch('/api/horarios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error'); return j.data
}

export default function HorariosPage() {
  return <RequireRol roles={['administrador']}><Horarios /></RequireRol>
}

function Horarios() {
  const [inicio, setInicio] = useState(() => lunesDe(hoyTJ()))
  const [d, setD] = useState<Datos | null>(null)
  const [cargando, setCargando] = useState(true)
  const [dia, setDia] = useState(inicio)
  const [vista, setVista] = useState<'suc' | 'per'>('suc')
  const [tab, setTab] = useState<'armar' | 'ajustes'>('armar')
  const [hoja, setHoja] = useState<Hoja | null>(null)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    const j = await fetch(`/api/horarios?inicio=${inicio}`).then(r => r.json()).catch(() => ({ ok: false, error: 'Sin conexión' }))
    setD(j); setCargando(false)
  }, [inicio])
  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { setDia(inicio) }, [inicio])

  const dias = useMemo(() => Array.from({ length: 14 }, (_, i) => sumarDias(inicio, i)), [inicio])
  const nombre = (id: string) => d?.personal.find(p => p.id === id)?.nombre ?? ''

  const accion = async (body: Record<string, unknown>, msg?: string) => {
    try { await post(body); if (msg) setAviso(msg); await cargar(); return true }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Error'); return false }
  }

  if (cargando && !d) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d?.ok) return <p className="m-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{d?.sinTablas ? 'Falta correr horarios_1_tablas.sql en Supabase.' : d?.error}</p>

  const cfg = d.config, B = d.bloques, P = d.personal
  const delDia = (f: string) => B.filter(b => b.fecha === f)
  const semIdx = dias.indexOf(dia) >= 7 ? 1 : 0
  const lunesSem = sumarDias(inicio, semIdx * 7)
  const fest = festivo(dia, cfg)

  // ── Alertas del día y de la semana ──
  type Alerta = { tipo: 'rojo' | 'ambar' | 'info'; icono: React.ElementType; texto: React.ReactNode; extra?: React.ReactNode }
  const alertas: Alerta[] = []
  if (d.periodo) {
    if (fest) alertas.push({ tipo: 'info', icono: CalendarHeart, texto: fest.cerrado ? `${fest.nombre}: las sucursales cierran.` : `${fest.nombre} (festivo de ley): quien trabaje este día se le paga doble, además de su sueldo.` })
    for (const s of SUCURSALES) for (const [a, b] of huecos(cfg, s, dia, delDia(dia), P)) {
      const lb = libres(delDia(dia), P, a, b, cfg.traslado, d.ausencias, dia)
      alertas.push({ tipo: 'rojo', icono: AlertTriangle, texto: <>{s} se queda sin nadie de <b className="font-semibold">{hhmm(a)} a {hhmm(b)}</b></>,
        extra: lb.length ? <div className="mt-1"><span className="text-[12px] text-zinc-500">Libres a esa hora:</span><div className="flex flex-wrap gap-1.5 mt-1">{lb.map(p => (
          <button key={p.id} onClick={() => setHoja({ modo: 'add', p: p.id, t: 'turno', s, a, b, motivo: '', err: '' })} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-zinc-200 text-[12px] hover:bg-zinc-50"><Plus className="w-3 h-3" />{p.nombre}</button>
        ))}</div></div> : <p className="text-[12px] text-zinc-500">Nadie está libre a esa hora.</p> })
    }
    for (const p of P) {
      const md = minutosDia(B.filter(b => b.personal_id === p.id && b.fecha === dia))
      if (p.cuenta_jornada && md > cfg.maxDia * 60) alertas.push({ tipo: 'ambar', icono: Clock, texto: `${p.nombre} trabaja ${hTxt(md)} h este día: ${hTxt(md - cfg.maxDia * 60)} h de hora extra.` })
      if (B.some(b => b.personal_id === p.id && b.fecha === dia && b.tipo === 'turno') && !B.some(b => b.personal_id === p.id && b.fecha === dia && b.tipo === 'comida') && md > 6 * 60)
        alertas.push({ tipo: 'ambar', icono: Coffee, texto: `${p.nombre} no tiene comida asignada.` })
    }
    for (const p of P.filter(p => p.cuenta_jornada)) {
      const ms = minutosSemana(B, p.id, lunesSem), max = jornadaMax(cfg, lunesSem) * 60
      if (ms > max) alertas.push({ tipo: 'ambar', icono: Clock, texto: `${p.nombre} lleva ${hTxt(ms)} h en la semana ${semIdx + 1}: ${hTxt(ms - max)} h arriba de las ${max / 60}.` })
      const trabaja = Array.from({ length: 7 }, (_, i) => sumarDias(lunesSem, i)).filter(f => B.some(b => b.personal_id === p.id && b.fecha === f && b.tipo === 'turno')).length
      if (trabaja === 7) alertas.push({ tipo: 'rojo', icono: Moon, texto: `${p.nombre} no tiene día de descanso en la semana ${semIdx + 1}.` })
    }
    // Horas extra del día pendientes de autorizar
    for (const x of B.filter(b => b.fecha === dia && b.extra && b.extra_estado === 'pendiente')) alertas.push({ tipo: 'ambar', icono: Clock,
      texto: `Hora extra de ${nombre(x.personal_id)} (${x.sucursal} ${hhmm(x.inicio)}–${hhmm(x.fin)}) espera autorización.`,
      extra: d.esAdmin ? <div className="flex gap-2 mt-1.5"><button onClick={() => accion({ accion: 'extra', id: x.id, ok: true }, 'Hora extra autorizada')} className="px-3 py-1 rounded-lg bg-zinc-900 text-white text-[12px] font-semibold">Autorizar</button><button onClick={() => accion({ accion: 'extra', id: x.id, ok: false }, 'Hora extra rechazada')} className="px-3 py-1 rounded-lg border border-zinc-200 text-[12px]">Rechazar</button></div> : null })
  }

  const estadoDia = (f: string) => {
    if (!d.periodo || !B.some(b => b.fecha === f)) return 'vacio'
    return SUCURSALES.some(s => huecos(cfg, s, f, delDia(f), P).length) ? 'mal' : 'bien'
  }

  return (
    <div className="max-w-6xl mx-auto pb-16">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div>
          <p className="text-[12.5px] text-zinc-500">Horarios · {d.periodo ? (d.periodo.estado === 'borrador' ? 'borrador' : d.periodo.estado) : 'sin armar'}</p>
          <div className="flex items-center gap-2">
            <button onClick={() => setInicio(sumarDias(inicio, -14))} aria-label="Catorcena anterior" className="p-1.5 rounded-lg hover:bg-zinc-100"><ChevronLeft className="w-5 h-5" /></button>
            <h1 className="text-[24px] font-bold tracking-tight">{fechaTit(inicio, d.fin)}</h1>
            <button onClick={() => setInicio(sumarDias(inicio, 14))} aria-label="Catorcena siguiente" className="p-1.5 rounded-lg hover:bg-zinc-100"><ChevronRight className="w-5 h-5" /></button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input type="date" aria-label="Ir a fecha" onChange={e => e.target.value && setInicio(lunesDe(e.target.value))} className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-[13px] bg-white" />
          <div className="inline-grid grid-cols-2 bg-zinc-100 rounded-xl p-[3px] text-[13px]">
            {(['armar', 'ajustes'] as const).map(t => <button key={t} onClick={() => setTab(t)} className={`px-3.5 py-1.5 rounded-[9px] ${tab === t ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t === 'armar' ? 'Armar' : 'Ajustes'}</button>)}
          </div>
        </div>
      </div>

      {aviso && <div className="mb-3 flex items-center justify-between px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-[13px]">{aviso}<button onClick={() => setAviso('')} aria-label="Cerrar"><X className="w-4 h-4" /></button></div>}

      {tab === 'ajustes' ? <Ajustes d={d} onCambio={cargar} setAviso={setAviso} /> : !d.periodo ? (
        <div className={`${card} p-8 text-center`}>
          <p className="text-[15px] font-semibold">Esta catorcena todavía no se arma</p>
          <p className="text-[13px] text-zinc-500 mt-1">{fechaTit(inicio, d.fin)} · jornada de {jornadaMax(cfg, inicio)} h por semana</p>
          <button onClick={() => accion({ accion: 'crear_periodo', inicio }, 'Catorcena creada')} className="mt-4 px-5 py-2.5 rounded-xl bg-zinc-900 text-white text-[14px] font-semibold">Empezar a armarla</button>
        </div>
      ) : (
        <>
          {/* Tira de 14 días */}
          <div className="grid gap-1 mb-4" style={{ gridTemplateColumns: 'repeat(7,minmax(0,1fr)) 10px repeat(7,minmax(0,1fr))' }}>
            {dias.map((f, i) => {
              const e = estadoDia(f), on = f === dia, fe = festivo(f, cfg)
              return [i === 7 ? <span key="sep" /> : null,
                <button key={f} onClick={() => setDia(f)} className={`rounded-xl py-1.5 text-center border transition ${on ? 'bg-zinc-900 border-zinc-900 text-white' : 'bg-white border-zinc-100 hover:border-zinc-300'}`}>
                  <span className={`block text-[11px] ${on ? 'text-white/70' : 'text-zinc-400'}`}>{DIAS_CORTOS[i % 7]}</span>
                  <span className="block text-[17px] font-semibold leading-tight">{Number(f.slice(8))}</span>
                  <span className="flex justify-center gap-1 mt-0.5 h-[6px]">
                    <span className="w-[5px] h-[5px] rounded-full" style={{ background: e === 'bien' ? '#1D9E75' : e === 'mal' ? '#E24B4A' : on ? 'rgba(255,255,255,.4)' : '#d4d4d8' }} />
                    {fe && <span className="w-[5px] h-[5px] rounded-full bg-amber-400" title={fe.nombre} />}
                  </span>
                </button>]
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p className="text-[15px] font-semibold capitalize">{['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][diaSemana(dia) - 1]} {Number(dia.slice(8))}{fest && <span className="ml-2 text-[12px] font-normal text-amber-700">· {fest.nombre}</span>}</p>
            <div className="flex items-center gap-2">
              <div className="inline-grid grid-cols-2 bg-zinc-100 rounded-xl p-[3px] text-[12.5px]">
                {(['suc', 'per'] as const).map(v => <button key={v} onClick={() => setVista(v)} className={`px-3 py-1 rounded-[9px] ${vista === v ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{v === 'suc' ? 'Por sucursal' : 'Por persona'}</button>)}
              </div>
              <button onClick={() => { const i = dias.indexOf(dia), o = dias[i < 7 ? i + 7 : i - 7]; if (confirm(`¿Copiar este día al ${DIAS_CORTOS[(i + 7) % 7]} ${Number(o.slice(8))}? Lo que haya ese día se reemplaza.`)) accion({ accion: 'copiar_dia', periodo_id: d.periodo!.id, de: dia, a: o }, 'Día copiado').then(() => setDia(o)) }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-[12.5px]"><Copy className="w-3.5 h-3.5" />Copiar a la otra semana</button>
            </div>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
            <div className={`${card} p-4`}>
              <Eje />
              {vista === 'suc'
                ? SUCURSALES.map(s => <FilaSucursal key={s} s={s} dia={dia} cfg={cfg} bs={delDia(dia)} P={P} onVer={id => setHoja({ modo: 'ver', id })}
                    onPista={a => setHoja({ modo: 'add', p: null, t: 'turno', s, a, b: Math.min(a + 240, V1), motivo: '', err: '' })} />)
                : P.map(p => <FilaPersona key={p.id} p={p} dia={dia} cfg={cfg} B={B} lunes={lunesSem} aus={d.ausencias} onVer={id => setHoja({ modo: 'ver', id })}
                    onPista={a => setHoja({ modo: 'add', p: p.id, t: 'turno', s: SUCURSALES[0], a, b: Math.min(a + 240, V1), motivo: '', err: '' })} />)}
            </div>

            <div className={`${card} p-4`}>
              <p className="text-[14px] font-semibold mb-1">{alertas.some(a => a.tipo !== 'info') ? 'Qué no cuadra' : 'Revisión'}</p>
              {alertas.filter(a => a.tipo !== 'info').length === 0 && <div className="flex items-center gap-2.5 py-2 text-[13px]"><span className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center"><Check className="w-4 h-4" /></span>Este día cuadra: las tres sucursales están cubiertas.</div>}
              <div className="divide-y divide-zinc-100">
                {alertas.map((a, i) => (
                  <div key={i} className="flex gap-2.5 py-2.5 text-[13px] leading-snug">
                    <span className={`flex-none w-7 h-7 rounded-full flex items-center justify-center ${a.tipo === 'rojo' ? 'bg-red-50 text-red-600' : a.tipo === 'ambar' ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700'}`}><a.icono className="w-4 h-4" /></span>
                    <div className="flex-1 pt-1">{a.texto}{a.extra}</div>
                  </div>
                ))}
              </div>
              <ResumenHoras P={P} B={B} cfg={cfg} inicio={inicio} />
            </div>
          </div>
        </>
      )}

      {hoja && d.periodo && <HojaBloque hoja={hoja} setHoja={setHoja} d={d} dia={dia} periodoId={d.periodo.id}
        onListo={async msg => { setHoja(null); setAviso(msg); await cargar() }} />}
    </div>
  )
}

function Eje() {
  return (
    <div className="grid grid-cols-[124px_minmax(0,1fr)_44px] gap-2 text-[11px] text-zinc-400 mb-1">
      <span /><div className="flex justify-between">{[9, 11, 13, 15, 17, 19].map(h => <span key={h}>{h}:00</span>)}</div><span />
    </div>
  )
}
const pista = 'relative rounded-xl cursor-copy bg-zinc-50'
const rejilla = { backgroundImage: 'repeating-linear-gradient(90deg,transparent 0,transparent calc(100%/11 - 1px),rgba(0,0,0,.06) calc(100%/11 - 1px),rgba(0,0,0,.06) calc(100%/11))' }
const clicHora = (e: React.MouseEvent<HTMLDivElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  const x = V0 + Math.round(((e.clientX - r.left) / r.width) * (V1 - V0) / 30) * 30
  return Math.min(Math.max(x, V0), V1 - 60)
}

function BloqueTurno({ b, top, children, onVer }: { b: Bloque; top: number; children: React.ReactNode; onVer: (id: string) => void }) {
  const c = COLOR[b.sucursal!] ?? '#888'
  return (
    <button onClick={e => { e.stopPropagation(); onVer(b.id) }} title={`${b.sucursal} ${hhmm(b.inicio)}–${hhmm(b.fin)}`}
      className="absolute h-7 rounded-lg px-2 flex items-center gap-1.5 text-[11.5px] text-zinc-800 overflow-hidden whitespace-nowrap hover:brightness-95"
      style={{ top, left: `${pc(b.inicio)}%`, width: `calc(${pc(b.fin) - pc(b.inicio)}% - 2px)`, background: tint(c, 18), boxShadow: `inset 3px 0 0 ${c}` }}>
      {children}{b.extra && <Clock className={`w-3 h-3 flex-none ${b.extra_estado === 'pendiente' ? 'text-amber-600' : 'text-zinc-500'}`} />}
    </button>
  )
}
function Comida({ b, top, onVer }: { b: Bloque; top: number; onVer: (id: string) => void }) {
  return <button onClick={e => { e.stopPropagation(); onVer(b.id) }} title={`Comida ${hhmm(b.inicio)}–${hhmm(b.fin)}`} className="absolute h-5 rounded-full bg-white border border-dashed border-amber-400 text-amber-700 flex items-center justify-center"
    style={{ top, left: `${pc(b.inicio)}%`, width: `${pc(b.fin) - pc(b.inicio)}%` }}><Coffee className="w-3 h-3" /></button>
}

function FilaSucursal({ s, dia, cfg, bs, P, onVer, onPista }: { s: string; dia: string; cfg: Config; bs: Bloque[]; P: Personal[]; onVer: (id: string) => void; onPista: (a: number) => void }) {
  const h = abre(cfg, s, dia)
  const ts = bs.filter(b => b.tipo === 'turno' && b.sucursal === s).sort((a, b) => a.inicio - b.inicio)
  const carril: Record<string, number> = {}; const fines: number[] = []
  for (const b of ts) { let l = fines.findIndex(f => f <= b.inicio); if (l < 0) { l = fines.length; fines.push(0) } fines[l] = b.fin; carril[b.id] = l }
  const alto = Math.max(1, fines.length) * 32 + 6
  const hu = h ? huecos(cfg, s, dia, bs, P) : []
  const falta = hu.reduce((t, [a, b]) => t + b - a, 0)
  const ini = (id: string) => P.find(p => p.id === id)
  return (
    <div className="grid grid-cols-[124px_minmax(0,1fr)_44px] gap-2 items-start my-2">
      <div className="flex items-center gap-2.5 pt-1.5 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full flex-none ml-1" style={{ background: COLOR[s] }} />
        <span className="min-w-0"><span className="block text-[13px] truncate">{s}</span><span className="block text-[11px] text-zinc-400">{h ? `${hhmm(h[0])}–${hhmm(h[1])}` : 'Cerrada'}</span></span>
      </div>
      <div className={pista} style={{ ...rejilla, height: alto }} onClick={e => h && onPista(clicHora(e))}>
        {h ? <>
          <div className="absolute inset-y-0 left-0 rounded-l-xl" style={{ width: `${pc(h[0])}%`, background: rayado }} />
          {h[1] < V1 && <div className="absolute inset-y-0 right-0 rounded-r-xl" style={{ left: `${pc(h[1])}%`, background: rayado }} />}
          {hu.map(([a, b]) => <div key={a} className="absolute inset-y-0 border-x-[1.5px] border-red-500" style={{ left: `${pc(a)}%`, width: `${pc(b) - pc(a)}%`, background: tint('#E24B4A', 18) }} />)}
          {ts.map(b => {
            const p = ini(b.personal_id), top = 3 + carril[b.id] * 32
            return <div key={b.id}>
              <BloqueTurno b={b} top={top} onVer={onVer}><span className="w-[18px] h-[18px] flex-none rounded-full bg-white text-[9.5px] font-semibold text-zinc-500 flex items-center justify-center">{p?.iniciales}</span>{b.fin - b.inicio >= 75 ? p?.nombre : ''}</BloqueTurno>
              {bs.filter(c => c.tipo === 'comida' && c.personal_id === b.personal_id && c.inicio >= b.inicio && c.fin <= b.fin).map(c => <Comida key={c.id} b={c} top={top + 4} onVer={onVer} />)}
            </div>
          })}
        </> : <div className="absolute inset-0 rounded-xl" style={{ background: rayado }} />}
      </div>
      <span className={`text-[12px] text-right pt-2 ${falta ? 'text-red-600 font-semibold' : 'text-emerald-600'}`}>{!h ? '' : falta ? `−${hTxt(falta)} h` : <Check className="w-4 h-4 inline" />}</span>
    </div>
  )
}

function FilaPersona({ p, dia, cfg, B, lunes, aus, onVer, onPista }: { p: Personal; dia: string; cfg: Config; B: Bloque[]; lunes: string; aus: Ausencia[]; onVer: (id: string) => void; onPista: (a: number) => void }) {
  const mios = B.filter(b => b.personal_id === p.id && b.fecha === dia)
  const t = mios.filter(b => b.tipo === 'turno').sort((a, b) => a.inicio - b.inicio)
  const libre = mios.find(b => b.tipo === 'descanso' || b.tipo === 'ausencia')
  const vac = aus.find(a => a.personal_id === p.id && a.inicio <= dia && a.fin >= dia)
  const ms = minutosSemana(B, p.id, lunes), max = jornadaMax(cfg, lunes) * 60, md = minutosDia(mios)
  return (
    <div className="grid grid-cols-[124px_minmax(0,1fr)_44px] gap-2 items-center my-1.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-7 h-7 flex-none rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-500 flex items-center justify-center">{p.iniciales}</span>
        <span className="min-w-0"><span className="block text-[13px] truncate">{p.nombre}</span>
          <span className={`block text-[11px] ${p.cuenta_jornada && ms > max ? 'text-red-600' : 'text-zinc-400'}`}>{hTxt(ms)}{p.cuenta_jornada ? ` / ${max / 60}` : ''} h semana</span></span>
      </div>
      <div className={pista} style={{ ...rejilla, height: 34 }} onClick={e => !libre && !vac && onPista(clicHora(e))}>
        {vac ? <div className="absolute inset-[3px] rounded-lg flex items-center justify-center gap-1.5 text-[12px] text-sky-700 bg-sky-50"><Plane className="w-3.5 h-3.5" />Vacaciones</div>
          : libre ? <button onClick={e => { e.stopPropagation(); onVer(libre.id) }} className="absolute inset-[3px] rounded-lg flex items-center justify-center gap-1.5 text-[12px] text-zinc-500" style={{ background: rayado }}>
            {libre.tipo === 'descanso' ? <><Moon className="w-3.5 h-3.5" />Descanso</> : <><Plane className="w-3.5 h-3.5" />{libre.motivo || 'Ausencia'}</>}</button>
          : <>
            {t.map((b, i) => <div key={b.id}>
              {i > 0 && t[i - 1].sucursal !== b.sucursal && b.inicio > t[i - 1].fin && <div className="absolute top-1/2 border-t-[1.5px] border-dashed border-zinc-400" style={{ left: `${pc(t[i - 1].fin)}%`, width: `${pc(b.inicio) - pc(t[i - 1].fin)}%` }} />}
              <BloqueTurno b={b} top={3} onVer={onVer}>{b.fin - b.inicio >= 60 ? b.sucursal : CORTO[b.sucursal!]}</BloqueTurno>
            </div>)}
            {mios.filter(b => b.tipo === 'comida').map(c => <Comida key={c.id} b={c} top={7} onVer={onVer} />)}
          </>}
      </div>
      <span className={`text-[12px] text-right ${p.cuenta_jornada && md > cfg.maxDia * 60 ? 'text-amber-700 font-semibold' : 'text-zinc-500'}`}>{md ? `${hTxt(md)} h` : ''}</span>
    </div>
  )
}

function ResumenHoras({ P, B, cfg, inicio }: { P: Personal[]; B: Bloque[]; cfg: Config; inicio: string }) {
  return (
    <div className="mt-3 pt-3 border-t border-zinc-100">
      <p className="text-[12.5px] font-semibold mb-1.5">Horas de la catorcena</p>
      <table className="w-full text-[12.5px] tabular-nums">
        <thead><tr className="text-zinc-400 text-[11px]"><th className="text-left font-normal" /><th className="text-right font-normal">Sem 1</th><th className="text-right font-normal">Sem 2</th></tr></thead>
        <tbody>{P.map(p => {
          const s = [0, 1].map(w => minutosSemana(B, p.id, sumarDias(inicio, w * 7))), max = jornadaMax(cfg, inicio) * 60
          return <tr key={p.id} className="border-t border-zinc-50"><td className="py-1">{p.nombre}</td>
            {s.map((m, i) => <td key={i} className={`text-right ${p.cuenta_jornada && m > max ? 'text-red-600 font-semibold' : ''}`}>{hTxt(m)}{p.cuenta_jornada ? <span className="text-zinc-300">/{max / 60}</span> : ''}</td>)}</tr>
        })}</tbody>
      </table>
    </div>
  )
}

// Comida sugerida: una hora a la mitad del turno, en múltiplos de 30 min
const comidaSugerida = (a: number, b: number): [number, number] => {
  const m = Math.round(((a + b) / 2 - 30) / 30) * 30
  const ini = Math.max(a + 60, Math.min(m, b - 120))
  return [ini, ini + 60]
}

function HojaBloque({ hoja, setHoja, d, dia, periodoId, onListo }: { hoja: Hoja; setHoja: (h: Hoja | null) => void; d: Datos; dia: string; periodoId: string; onListo: (msg: string) => Promise<void> }) {
  const [g, setG] = useState(false)
  const [err, setErr] = useState('')
  const P = d.personal, cfg = d.config
  const cerrar = () => setHoja(null)
  const horas: number[] = []; for (let m = V0 - 60; m <= V1 + 60; m += 15) horas.push(m)
  const Hora = ({ v, on, desde }: { v: number; on: (n: number) => void; desde?: boolean }) => (
    <select value={v} onChange={e => on(Number(e.target.value))} className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-[13px]">
      {(desde ? horas.slice(0, -1) : horas.slice(1)).map(m => <option key={m} value={m}>{hhmm(m)}</option>)}
    </select>
  )
  const correr = async (pasos: Record<string, unknown>[], msg: string) => {
    setG(true); setErr('')
    try { for (const b of pasos) await post({ periodo_id: periodoId, ...b }); await onListo(msg) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }

  let cuerpo: React.ReactNode
  if (hoja.modo === 'ver') {
    const x = d.bloques.find(b => b.id === hoja.id)
    if (!x) return null
    const p = P.find(q => q.id === x.personal_id)
    return <VerBloque x={x} nombre={p?.nombre ?? ''} d={d} Hora={Hora} g={g} err={err} cerrar={cerrar}
      onEditar={(a, b) => correr([{ accion: 'editar', id: x.id, inicio: a, fin: b }], 'Cambiado')}
      onQuitar={() => correr([{ accion: 'quitar', id: x.id }], 'Quitado')}
      onComida={() => { const [a, b] = comidaSugerida(x.inicio, x.fin); setHoja({ modo: 'add', p: x.personal_id, t: 'comida', s: x.sucursal ?? SUCURSALES[0], a, b, motivo: '', err: '' }) }} />
  }
  const h = hoja
  const set = (c: Partial<Extract<Hoja, { modo: 'add' }>>) => { setErr(''); setHoja({ ...h, ...c, err: '' }) }
  // Al cambiar a "Comida", se acomoda sola dentro del turno de esa persona (1 h a la mitad)
  const aTipo = (t: Extract<Hoja, { modo: 'add' }>['t']) => {
    if (t === 'comida') {
      const tu = h.p ? d.bloques.find(b => b.personal_id === h.p && b.fecha === dia && b.tipo === 'turno') : null
      const [a, b] = tu ? comidaSugerida(tu.inicio, tu.fin) : [h.a, h.a + 60]
      return set({ t, a, b })
    }
    set({ t })
  }
  const aPersona = (pid: string) => {
    if (h.t === 'comida') {
      const tu = d.bloques.find(b => b.personal_id === pid && b.fecha === dia && b.tipo === 'turno')
      if (tu && !(tu.inicio <= h.a && tu.fin >= h.b)) { const [a, b] = comidaSugerida(tu.inicio, tu.fin); return set({ p: pid, a, b }) }
    }
    set({ p: pid })
  }
  const largo = h.t === 'turno' && h.b - h.a > 5 * 60
  const conComida = largo && h.conComida !== false
  const [sca, scb] = comidaSugerida(h.a, h.b)
  const ca = h.ca ?? sca, cb = h.cb ?? scb
  const nuevo = (pid: string) => ({ personal_id: pid, fecha: dia, tipo: h.t, sucursal: h.t === 'turno' ? h.s : null, inicio: h.t === 'turno' || h.t === 'comida' ? h.a : 0, fin: h.t === 'turno' || h.t === 'comida' ? h.b : 1440 })
  const motivo = (pid: string) => validar(nuevo(pid), d.bloques, cfg, P.find(p => p.id === pid)?.nombre ?? '', d.ausencias)
  const sel = h.p ? P.find(p => p.id === h.p) : null
  // Si lleva comida, las horas se cuentan ya sin ella
  const conTodo = sel && conComida ? [...d.bloques, { id: '_c', personal_id: sel.id, fecha: dia, tipo: 'comida' as const, sucursal: h.s, inicio: ca, fin: cb }] : d.bloques
  const ex = sel && !motivo(sel.id) ? exceso(nuevo(sel.id), conTodo, cfg, sel.cuenta_jornada) : null
  const hayExtra = !!ex && (ex.dia > 0 || ex.semana > 0)
  const tieneTurno = (pid: string) => d.bloques.some(b => b.personal_id === pid && b.fecha === dia && b.tipo === 'turno')
  const personas = h.t === 'comida' ? P.filter(p => tieneTurno(p.id)) : P
  cuerpo = <>
    <p className="text-[12px] text-zinc-500">{DIAS_CORTOS[diaSemana(dia) - 1]} {Number(dia.slice(8))} de {MESES[Number(dia.slice(5, 7)) - 1]}</p>
    <p className="text-[19px] font-semibold">{h.t === 'turno' ? h.s : 'Agregar'}</p>
    <div className="grid grid-cols-4 bg-zinc-100 rounded-xl p-[3px] gap-[3px] my-3 text-[12.5px]">
      {([['turno', 'Turno'], ['comida', 'Comida'], ['descanso', 'Descanso'], ['ausencia', 'Ausencia']] as const).map(([k, t]) => <button key={k} onClick={() => aTipo(k)} className={`py-1.5 rounded-[9px] ${h.t === k ? 'bg-white shadow-sm font-semibold' : 'text-zinc-500'}`}>{t}</button>)}
    </div>
    {h.t === 'turno' && <div className="flex flex-wrap gap-1.5">{SUCURSALES.map(s => (
      <button key={s} onClick={() => set({ s })} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12.5px]" style={h.s === s ? { background: tint(COLOR[s], 20), borderColor: COLOR[s] } : { borderColor: '#e4e4e7' }}>
        <span className="w-2 h-2 rounded-full" style={{ background: COLOR[s] }} />{s}</button>))}</div>}
    {h.t === 'ausencia' && <div className="flex gap-1.5">{['Vacaciones', 'Permiso', 'Incapacidad'].map(m => <button key={m} onClick={() => set({ motivo: m })} className={`px-3 py-1.5 rounded-full border text-[12.5px] ${(h.motivo || 'Permiso') === m ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-200'}`}>{m}</button>)}</div>}
    {(h.t === 'turno' || h.t === 'comida') && <div className="flex items-center gap-2 mt-3">
      <Hora v={h.a} desde on={a => set({ a, b: Math.max(h.b, a + 15), ca: undefined, cb: undefined })} /><span className="text-zinc-400 text-[13px]">a</span><Hora v={h.b} on={b => set({ b, ca: undefined, cb: undefined })} />
    </div>}
    {largo && <div className="mt-3 rounded-xl bg-amber-50/60 border border-amber-100 px-3 py-2.5">
      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={conComida} onChange={e => set({ conComida: e.target.checked })} className="accent-amber-600" /><Coffee className="w-3.5 h-3.5 text-amber-700" />Con comida</label>
      {conComida && <div className="flex items-center gap-2 mt-2"><Hora v={ca} desde on={a => set({ ca: a, cb: a + 60 })} /><span className="text-zinc-400 text-[13px]">a</span><Hora v={cb} on={b => set({ ca, cb: b })} /></div>}
    </div>}
    <p className="text-[12px] text-zinc-500 mt-3 mb-1">¿Quién?</p>
    {personas.length ? <div className="flex flex-wrap gap-1.5">{personas.map(p => {
      const no = motivo(p.id)
      return <button key={p.id} title={no ?? ''} onClick={() => aPersona(p.id)} className={`px-3 py-1.5 rounded-full border text-[12.5px] ${h.p === p.id ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-200'} ${no && h.p !== p.id ? 'opacity-40' : ''}`}>{p.nombre}</button>
    })}</div> : <p className="text-[13px] text-zinc-500">Nadie tiene turno este día todavía. Primero agrega un turno.</p>}
    {sel && motivo(sel.id) && <p className="mt-3 text-[13px] text-red-600 leading-snug">{motivo(sel.id)}</p>}
    {hayExtra && <div className="mt-3 px-3 py-2.5 rounded-xl bg-amber-50 text-amber-800 text-[13px] leading-snug">
      <Clock className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />Con esto {sel!.nombre} se pasa {ex!.dia > 0 ? `${hTxt(ex!.dia)} h de las ${cfg.maxDia} del día` : ''}{ex!.dia > 0 && ex!.semana > 0 ? ' y ' : ''}{ex!.semana > 0 ? `${hTxt(ex!.semana)} h de las ${jornadaMax(cfg, dia)} de la semana` : ''}. Es hora extra: {d.esAdmin ? 'queda autorizada por ti.' : 'necesita autorización de la administración.'}
    </div>}
    {err && <p className="mt-3 text-[13px] text-red-600 leading-snug">{err}</p>}
    <button disabled={g || !h.p || !!(sel && motivo(sel.id))}
      onClick={() => correr([
        { accion: 'agregar', personal_id: h.p, fecha: dia, tipo: h.t, sucursal: h.s, inicio: h.a, fin: h.b, motivo: h.motivo || 'Permiso', ...(conComida ? { comida: [ca, cb] } : {}) },
      ], 'Agregado')}
      className="w-full mt-4 py-3 rounded-xl bg-zinc-900 text-white text-[14px] font-semibold disabled:opacity-30">{g ? 'Guardando…' : hayExtra ? 'Agregar con hora extra' : 'Agregar'}</button>
  </>
  return <Modal cerrar={cerrar}>{cuerpo}</Modal>
}

function Modal({ cerrar, children }: { cerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={cerrar} className="absolute inset-0 bg-black/30" />
      <div className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[92dvh] overflow-y-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <button onClick={cerrar} aria-label="Cerrar" className="absolute right-4 top-4 text-zinc-400"><X className="w-5 h-5" /></button>
        {children}
      </div>
    </div>
  )
}

function VerBloque({ x, nombre, d, Hora, g, err, cerrar, onEditar, onQuitar, onComida }: {
  x: Bloque; nombre: string; d: Datos; Hora: (p: { v: number; on: (n: number) => void; desde?: boolean }) => React.ReactElement; g: boolean; err: string
  cerrar: () => void; onEditar: (a: number, b: number) => void; onQuitar: () => void; onComida: () => void
}) {
  const [a, setA] = useState(x.inicio), [b, setB] = useState(x.fin)
  const conHora = x.tipo === 'turno' || x.tipo === 'comida'
  const tieneComida = x.tipo === 'turno' && d.bloques.some(c => c.personal_id === x.personal_id && c.fecha === x.fecha && c.tipo === 'comida' && c.inicio >= x.inicio && c.fin <= x.fin)
  const cambio = a !== x.inicio || b !== x.fin
  return (
    <Modal cerrar={cerrar}>
      <p className="text-[12px] text-zinc-500">{nombre}</p>
      <p className="text-[19px] font-semibold flex items-center gap-2">
        {x.tipo === 'turno' && <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLOR[x.sucursal!] }} />}
        {x.tipo === 'turno' ? x.sucursal : x.tipo === 'comida' ? 'Comida' : x.tipo === 'descanso' ? 'Descanso' : x.motivo || 'Ausencia'}
      </p>
      {x.extra && <p className="text-[12.5px] text-amber-700 mt-0.5">Hora extra · {x.extra_estado}</p>}
      {conHora && <div className="flex items-center gap-2 mt-3"><Hora v={a} desde on={n => { setA(n); if (b <= n) setB(n + 15) }} /><span className="text-zinc-400 text-[13px]">a</span><Hora v={b} on={setB} /></div>}
      {err && <p className="mt-3 text-[13px] text-red-600 leading-snug">{err}</p>}
      {conHora && cambio && <button disabled={g} onClick={() => onEditar(a, b)} className="w-full mt-3 py-3 rounded-xl bg-zinc-900 text-white text-[14px] font-semibold disabled:opacity-40">{g ? 'Guardando…' : 'Guardar cambio'}</button>}
      {x.tipo === 'turno' && !tieneComida && !cambio && <button onClick={onComida} className="w-full mt-3 py-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-[14px] font-semibold flex items-center justify-center gap-2"><Coffee className="w-4 h-4" />Agregar comida</button>}
      <button disabled={g} onClick={onQuitar} className="w-full mt-2 py-3 rounded-xl text-red-600 text-[14px] font-semibold hover:bg-red-50 disabled:opacity-40">Quitar</button>
    </Modal>
  )
}

// ── Ajustes: personal, jornada, horarios de sucursal y días especiales ──
function Ajustes({ d, onCambio, setAviso }: { d: Datos; onCambio: () => Promise<void>; setAviso: (s: string) => void }) {
  const cfg = d.config
  const [jor, setJor] = useState(() => Object.entries(cfg.jornada).map(([a, h]) => [a, String(h)]))
  const [maxDia, setMaxDia] = useState(String(cfg.maxDia)), [tras, setTras] = useState(String(cfg.traslado))
  const [hor, setHor] = useState(() => JSON.parse(JSON.stringify(cfg.horario)) as Config['horario'])
  const [esp, setEsp] = useState<Especial[]>(cfg.especiales)
  const [nE, setNE] = useState<Especial>({ fecha: '', nombre: '', cerrado: true })
  const [per, setPer] = useState(() => d.personal.map(p => ({ id: p.id, nombre: p.nombre, iniciales: p.iniciales })))
  const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
  const guarda = async (body: Record<string, unknown>, msg: string) => { try { await post(body); setAviso(msg); await onCambio() } catch (e) { setAviso(e instanceof Error ? e.message : 'Error') } }
  const anio = Number(d.inicio.slice(0, 4))
  const festivosAnio = useMemo(() => { const r: { f: string; n: string }[] = []; for (let f = `${anio}-01-01`; f <= `${anio}-12-31`; f = sumarDias(f, 1)) { const x = festivo(f); if (x) r.push({ f, n: x.nombre }) } return r }, [anio])
  if (!d.esAdmin) return <p className="text-[13px] text-zinc-500">Solo la administración cambia los ajustes.</p>
  const sec = `${card} p-4`
  const inp = 'px-2.5 py-1.5 rounded-lg border border-zinc-200 text-[13px] bg-white'
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <section className={sec}>
        <h2 className="text-[14px] font-semibold mb-2">Personal del horario</h2>
        {per.map((p, i) => <div key={p.id} className="flex gap-2 mb-2">
          <input value={p.nombre} onChange={e => setPer(per.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x))} className={`${inp} flex-1`} />
          <input value={p.iniciales} onChange={e => setPer(per.map((x, j) => j === i ? { ...x, iniciales: e.target.value } : x))} className={`${inp} w-16 text-center`} />
          <button onClick={() => guarda({ accion: 'personal', ...p }, 'Personal guardado')} className="px-3 rounded-lg border border-zinc-200 text-[12.5px]">Guardar</button>
        </div>)}
        <p className="text-[11.5px] text-zinc-400">Cuando entren las nuevas vendedoras, cámbiales aquí el nombre.</p>
      </section>

      <section className={sec}>
        <h2 className="text-[14px] font-semibold mb-2">Jornada</h2>
        <div className="grid grid-cols-4 gap-2">{jor.map(([a, h], i) => <label key={a} className="text-[12px] text-zinc-500">{a}<input value={h} inputMode="numeric" onChange={e => setJor(jor.map((x, j) => j === i ? [a, e.target.value.replace(/\D/g, '')] : x))} className={`${inp} w-full mt-0.5`} /></label>)}</div>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <label className="text-[12px] text-zinc-500">Máximo por día (h)<input value={maxDia} inputMode="numeric" onChange={e => setMaxDia(e.target.value.replace(/\D/g, ''))} className={`${inp} w-full mt-0.5`} /></label>
          <label className="text-[12px] text-zinc-500">Traslado (min)<input value={tras} inputMode="numeric" onChange={e => setTras(e.target.value.replace(/\D/g, ''))} className={`${inp} w-full mt-0.5`} /></label>
        </div>
        <button onClick={async () => {
          await guarda({ accion: 'config', clave: 'jornada_semanal', valor: Object.fromEntries(jor.map(([a, h]) => [a, Number(h) || 0])) }, 'Jornada guardada')
          await guarda({ accion: 'config', clave: 'max_dia', valor: Number(maxDia) || 8 }, 'Jornada guardada')
          await guarda({ accion: 'config', clave: 'traslado_min', valor: Number(tras) || 15 }, 'Jornada guardada')
        }} className="mt-3 px-4 py-2 rounded-xl bg-zinc-900 text-white text-[13px] font-semibold">Guardar</button>
      </section>

      <section className={`${sec} lg:col-span-2`}>
        <h2 className="text-[14px] font-semibold mb-2">Horario de cada sucursal</h2>
        <div className="overflow-x-auto"><table className="text-[12.5px]">
          <thead><tr><th />{DIAS_CORTOS.map(x => <th key={x} className="px-1 font-normal text-zinc-400">{x}</th>)}</tr></thead>
          <tbody>{SUCURSALES.map(s => <tr key={s}><td className="pr-3 py-1 whitespace-nowrap"><span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: COLOR[s] }} />{s}</td>
            {[1, 2, 3, 4, 5, 6, 7].map(n => { const v = hor[s]?.[String(n)] ?? [0, 0]; const put = (k: 0 | 1, t: string) => setHor({ ...hor, [s]: { ...hor[s], [String(n)]: (k ? [v[0], toMin(t)] : [toMin(t), v[1]]) as [number, number] } })
              return <td key={n} className="px-1 py-1"><div className="flex flex-col gap-0.5"><input type="time" step={900} value={hhmm(v[0])} onChange={e => put(0, e.target.value)} className={`${inp} !py-1 !px-1.5`} /><input type="time" step={900} value={hhmm(v[1])} onChange={e => put(1, e.target.value)} className={`${inp} !py-1 !px-1.5`} /></div></td> })}
          </tr>)}</tbody>
        </table></div>
        <p className="text-[11.5px] text-zinc-400 mt-1">Para cerrar un día, pon la misma hora en abre y cierra.</p>
        <button onClick={() => guarda({ accion: 'config', clave: 'horario_sucursales', valor: hor }, 'Horarios guardados')} className="mt-2 px-4 py-2 rounded-xl bg-zinc-900 text-white text-[13px] font-semibold">Guardar horarios</button>
      </section>

      <section className={sec}>
        <h2 className="text-[14px] font-semibold mb-2">Festivos de ley {anio}</h2>
        <div className="divide-y divide-zinc-100 text-[13px]">{festivosAnio.map(x => <div key={x.f} className="flex justify-between py-1.5"><span>{x.n}</span><span className="text-zinc-500 tabular-nums">{Number(x.f.slice(8))} {MESES[Number(x.f.slice(5, 7)) - 1].slice(0, 3)}</span></div>)}</div>
        <p className="text-[11.5px] text-zinc-400 mt-1">Se calculan solos cada año. En el horario se marcan con un punto amarillo.</p>
      </section>

      <section className={sec}>
        <h2 className="text-[14px] font-semibold mb-2">Días especiales</h2>
        {esp.map((x, i) => <div key={i} className="flex items-center justify-between py-1.5 text-[13px] border-b border-zinc-100">
          <span>{x.nombre} <span className="text-zinc-400">· {x.fecha}{x.cerrado ? ' · cerrado' : ''}</span></span>
          <button onClick={() => { const l = esp.filter((_, j) => j !== i); setEsp(l); guarda({ accion: 'config', clave: 'dias_especiales', valor: l }, 'Día quitado') }} aria-label="Quitar" className="text-zinc-400 hover:text-red-600"><X className="w-4 h-4" /></button>
        </div>)}
        <div className="flex flex-wrap gap-2 mt-2">
          <input type="date" value={nE.fecha} onChange={e => setNE({ ...nE, fecha: e.target.value })} className={inp} />
          <input value={nE.nombre} onChange={e => setNE({ ...nE, nombre: e.target.value })} placeholder="Inventario, evento…" className={`${inp} flex-1 min-w-[120px]`} />
          <label className="flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" checked={nE.cerrado} onChange={e => setNE({ ...nE, cerrado: e.target.checked })} />Cerrado</label>
          <button disabled={!nE.fecha || !nE.nombre.trim()} onClick={() => { const l = [...esp, { ...nE, nombre: nE.nombre.trim() }].sort((a, b) => a.fecha.localeCompare(b.fecha)); setEsp(l); setNE({ fecha: '', nombre: '', cerrado: true }); guarda({ accion: 'config', clave: 'dias_especiales', valor: l }, 'Día agregado') }}
            className="px-3 rounded-lg bg-zinc-900 text-white text-[12.5px] font-semibold disabled:opacity-30">Agregar</button>
        </div>
      </section>
    </div>
  )
}
