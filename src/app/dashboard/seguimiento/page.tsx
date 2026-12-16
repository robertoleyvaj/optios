'use client'
// Expedientes → Seguimiento: las llamadas de la semana.
// Confirmar citas de primera vez, seguimientos (citas de Revisión con número y los que no vinieron),
// revisión anual (pacientes que se examinaron esta semana de años anteriores, incluye OptikSoft).
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, Phone, MessageCircle, Check, ChevronRight, ChevronDown, X, CalendarCheck, CalendarX2, CalendarClock, Ban, PhoneOff, Voicemail, Clock, TriangleAlert, ArrowLeft } from 'lucide-react'
import RequireRol from '@/components/RequireRol'
import { getSucursalActual, getUsuarioLocal } from '@/lib/session'
import { mensajeWhatsApp, enlaceWhatsApp } from '@/lib/mensajes'

type Hist = { canal: string; resultado: string; fecha: string; quien: string | null; nota: string | null; volver_el: string | null }
type Item = {
  clave: string; tipo: 'cita' | 'seg' | 'novino' | 'anual' | 'nocompro'; grupo: 'cita' | 'seg' | 'anual' | 'pasada' | 'nocompro'
  paciente_id: string | null; cita_id: string | null; nombre: string; telefono: string | null; sucursal: string | null
  fecha: string; hora: string | null; detalle: string; sub: string; numero_malo: boolean; avisos?: string[]
  est: 'pendiente' | 'hecho' | 'espera' | 'whatsapp'; txt: string; vuelve: string | null; historial: Hist[]
}
type Datos = { ok: boolean; error?: string; sinTablas?: boolean; hoy: string; lunes: string; domingo: string; esAdmin: boolean; esGerente?: boolean; items: Item[] }

const SUCS = ['Baja Visión', '5 de Mayo', 'Plaza Laureles']
const COLOR: Record<string, string> = { 'Baja Visión': '#1D9E75', '5 de Mayo': '#7F77DD', 'Plaza Laureles': '#D85A30' }
const DS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fCorta = (f: string) => { const d = new Date(f.slice(0, 10) + 'T12:00:00'); return `${d.getDate()} ${MESES[d.getMonth()]}` }
const fDia = (f: string, hoy: string) => f === hoy ? 'Hoy' : `${DS[new Date(f + 'T12:00:00').getDay()]} ${Number(f.slice(8))}`
const ini = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase()
const soloDig = (t: string | null) => (t ?? '').replace(/\D/g, '')
const telTxt = (t: string | null) => { const d = soloDig(t).slice(-10); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : (t ?? 'Sin teléfono') }
const telLink = (t: string | null) => { const d = soloDig(t); return d.length === 10 ? `+52${d}` : d.length > 10 ? `+${d}` : d }

const RES: Record<string, string> = {
  confirmo: 'Confirmó', cambia: 'Cambió de día', cancela: 'Canceló', agendo: 'Se agendó', pospone: 'Recordar más adelante', yano: 'Ya no',
  sono: 'Sonó, no contestó', buzon: 'Mandó a buzón', despues: 'Pidió que le llamen después', malo: 'Número equivocado', wa: 'WhatsApp enviado',
  Confirmada: 'Confirmada', 'Ya vino': 'Ya vino', Cancelada: 'Cancelada',
}
const SECCIONES: { k: Item['grupo']; t: string; d: string }[] = [
  { k: 'cita', t: 'Confirmar citas', d: 'Citas de examen de esta semana en la Agenda (primera vez o pacientes que regresan)' },
  { k: 'seg', t: 'Seguimientos', d: 'Citas de seguimiento de esta semana y quienes no llegaron a la suya' },
  { k: 'anual', t: 'Revisión anual', d: 'Se cumple un año de su última compra de lentes (o de su examen, si viene de OptikSoft)' },
  { k: 'nocompro', t: 'No compraron', d: 'Cotizaron o se examinaron en los últimos 30 días y todavía no compran' },
]

function mensaje(i: Item) {
  const base = { nombre: i.nombre, sucursal: i.sucursal }
  if (i.tipo === 'cita') return mensajeWhatsApp({ tipo: 'cita_primera', ...base, fecha: i.fecha, hora: i.hora })
  if (i.tipo === 'seg') return mensajeWhatsApp({ tipo: 'cita_seguimiento', ...base, fecha: i.fecha, hora: i.hora })
  if (i.tipo === 'novino') return mensajeWhatsApp({ tipo: 'no_vino', ...base })
  if (i.tipo === 'nocompro') return mensajeWhatsApp({ tipo: i.detalle === 'Cotizó' ? 'cotizacion' : 'examen_sin_compra', ...base })
  return mensajeWhatsApp({ tipo: 'revision_anual', ...base })
}

export default function SeguimientoPage() {
  return <RequireRol roles={['administrador', 'gerente', 'vendedor']}><Seguimiento /></RequireRol>
}

function Seguimiento() {
  const esAdminLocal = getUsuarioLocal().rol === 'administrador'
  const [suc, setSuc] = useState(esAdminLocal ? 'Todas' : getSucursalActual())
  const [d, setD] = useState<Datos | null>(null)
  const [hoja, setHoja] = useState<{ modo: 'que' | 'tel' | 'wa'; i: Item } | null>(null)
  const [verPasadas, setVerPasadas] = useState(false)

  const cargar = useCallback(async () => {
    const j = await fetch(`/api/seguimiento?sucursal=${encodeURIComponent(suc)}`).then(r => r.json()).catch(() => ({ ok: false, error: 'Sin conexión' }))
    setD(j)
  }, [suc])
  useEffect(() => { cargar() }, [cargar])

  const items = useMemo(() => d?.items ?? [], [d])
  if (!d) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d.ok) return <p className="m-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{d.sinTablas ? 'Falta correr seguimiento_1_tablas.sql en Supabase.' : d.error}</p>

  const semana = items.filter(i => i.grupo !== 'pasada' && i.grupo !== 'nocompro')
  const resueltos = semana.filter(i => i.est === 'hecho' || i.est === 'whatsapp').length
  const pasadas = items.filter(i => i.grupo === 'pasada' && i.est !== 'hecho')
  const paraWA = items.filter(i => i.est === 'whatsapp')
  const tit = `${Number(d.lunes.slice(8))} ${MESES[Number(d.lunes.slice(5, 7)) - 1]} al ${Number(d.domingo.slice(8))} ${MESES[Number(d.domingo.slice(5, 7)) - 1]}`

  return (
    <div className="max-w-5xl mx-auto pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/expedientes" className="inline-flex items-center gap-1 text-[13px] text-zinc-400 hover:text-zinc-700"><ArrowLeft className="w-3.5 h-3.5" />Expedientes</Link>
          <h1 className="text-[30px] font-bold tracking-tight leading-tight">Seguimiento</h1>
          <p className="text-[13.5px] text-zinc-500">Semana del {tit}{!d.esAdmin && suc ? ` · ${suc}` : ''}</p>
        </div>
        {d.esAdmin && <div className="flex flex-wrap gap-1.5">{['Todas', ...SUCS].map(s => (
          <button key={s} onClick={() => setSuc(s)} className={`px-3.5 py-1.5 rounded-full text-[13px] border ${suc === s ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white border-zinc-200 text-zinc-600'}`}>{s}</button>
        ))}</div>}
      </div>

      {/* Avance de la semana */}
      <div className="mt-4 bg-white rounded-[18px] border border-[#EDEDEA] px-5 py-4 flex items-center gap-4">
        <span className="text-[14.5px] font-semibold whitespace-nowrap">Llevas {resueltos} de {semana.length}</span>
        <div className="flex-1 h-1.5 rounded-full bg-[#F0F0EE] overflow-hidden"><div className="h-full rounded-full bg-[#1D9E75] transition-all" style={{ width: `${semana.length ? resueltos / semana.length * 100 : 0}%` }} /></div>
        <span className="text-[12.5px] text-zinc-400 whitespace-nowrap">esta semana</span>
      </div>

      {SECCIONES.map(sec => {
        const l = items.filter(i => i.grupo === sec.k && i.est !== 'espera' && !(i.est === 'whatsapp' && !d.esAdmin))
        const espera = items.filter(i => i.grupo === sec.k && i.est === 'espera').length
        const pend = l.filter(i => i.est === 'pendiente').length
        if (!l.length && !espera) return null
        return (
          <section key={sec.k} className="mt-6">
            <h2 className="text-[16.5px] font-semibold px-0.5">{sec.t} <span className="text-[13px] font-normal text-zinc-400">· {pend} por hacer{espera ? ` · ${espera} vuelven a salir en unos días` : ''}</span></h2>
            <p className="text-[12.5px] text-zinc-400 px-0.5 mb-2">{sec.d}</p>
            {l.length > 0 && <div className="bg-white rounded-[22px] border border-[#EDEDEA] px-4 sm:px-5">
              {[...l].sort((a, b) => Number(a.est !== 'pendiente') - Number(b.est !== 'pendiente') || a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? '')).map(i =>
                <Fila key={i.clave} i={i} hoy={d.hoy} admin={d.esAdmin} gerente={!!d.esGerente} abrir={m => setHoja({ modo: m, i })} />)}
            </div>}
          </section>
        )
      })}

      {pasadas.length > 0 && (
        <section className="mt-6">
          <button onClick={() => setVerPasadas(!verPasadas)} className="w-full flex items-center justify-between bg-white rounded-[18px] border border-[#EDEDEA] px-5 py-3.5 text-[14px]">
            <span className="font-semibold">De semanas pasadas</span>
            <span className="flex items-center gap-1 text-red-600 font-semibold">{pasadas.filter(i => i.est === 'pendiente').length} pendientes<ChevronDown className={`w-4 h-4 transition-transform ${verPasadas ? 'rotate-180' : ''}`} /></span>
          </button>
          {verPasadas && <div className="mt-2 bg-white rounded-[22px] border border-[#EDEDEA] px-4 sm:px-5">
            {pasadas.filter(i => i.est !== 'espera' && !(i.est === 'whatsapp' && !d.esAdmin)).map(i => <Fila key={i.clave} i={i} hoy={d.hoy} admin={d.esAdmin} gerente={!!d.esGerente} abrir={m => setHoja({ modo: m, i })} />)}
          </div>}
        </section>
      )}

      {d.esAdmin && paraWA.length > 0 && (
        <section className="mt-6">
          <h2 className="text-[16.5px] font-semibold px-0.5">Para WhatsApp <span className="text-[13px] font-normal text-zinc-400">· 3 llamadas sin respuesta</span></h2>
          <p className="text-[12.5px] text-zinc-400 px-0.5 mb-2">Ya no les salen a las vendedoras. Escríbeles tú.</p>
          <div className="bg-white rounded-[22px] border border-[#EDEDEA] px-4 sm:px-5">{paraWA.map(i => <Fila key={i.clave} i={i} hoy={d.hoy} admin gerente={false} abrir={m => setHoja({ modo: m, i })} />)}</div>
        </section>
      )}

      {!items.length && <div className="mt-8 text-center text-[14px] text-zinc-400">No hay llamadas pendientes esta semana.</div>}

      {hoja && <Hoja hoja={hoja} setHoja={setHoja} sucursal={suc} onListo={async () => { setHoja(null); await cargar() }} />}
    </div>
  )
}

function Fila({ i, hoy, admin, gerente, abrir }: { i: Item; hoy: string; admin: boolean; gerente: boolean; abrir: (m: 'que' | 'tel' | 'wa') => void }) {
  // WhatsApp: el administrador en todo; la gerente solo en cotizaciones (No compraron)
  const puedeWA = admin || (gerente && i.tipo === 'nocompro')
  const hecho = i.est === 'hecho'
  const intentos = i.historial.filter(h => h.canal === 'llamada' && (h.resultado === 'sono' || h.resultado === 'buzon')).length
  return (
    <div className={`grid grid-cols-[42px_minmax(0,1fr)] md:grid-cols-[42px_minmax(0,1.2fr)_minmax(0,1fr)_auto] gap-x-3.5 gap-y-2 items-center py-3.5 border-t border-[#F3F3F1] first:border-0 ${hecho ? 'opacity-55' : ''}`}>
      <span className="w-[42px] h-[42px] rounded-full bg-[#F0F0EE] text-zinc-600 text-[13px] font-bold flex items-center justify-center">{ini(i.nombre)}</span>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold truncate">{i.nombre}{i.numero_malo && <span className="ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 align-middle">Número malo</span>}</p>
        <p className="text-[12.5px] text-zinc-400 truncate">
          {admin && i.sucursal && <span className="inline-flex items-center gap-1.5 mr-2"><span className="w-1.5 h-1.5 rounded-full" style={{ background: COLOR[i.sucursal] ?? '#999' }} />{i.sucursal}</span>}
          {i.sub}
        </p>
        {i.historial.map((h, k) => (
          <p key={k} className="flex items-center gap-1.5 text-[12px] text-zinc-400 mt-0.5">
            {h.canal === 'whatsapp' ? <MessageCircle className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
            {RES[h.resultado] ?? h.resultado} · {fCorta(h.fecha)}{h.quien ? ` · ${h.quien.split(' ')[0]}` : ''}{h.resultado === 'despues' && h.volver_el ? ` · llamar el ${fCorta(h.volver_el)}` : ''}
          </p>
        ))}
        {(i.avisos ?? []).map(a => <p key={a} className="text-[12px] text-amber-700 mt-0.5">{a}</p>)}
        {i.est === 'whatsapp' && <p className="text-[12px] text-red-700 mt-0.5">{intentos} intentos sin respuesta · pasa a WhatsApp</p>}
      </div>
      <div className="col-start-2 md:col-start-auto flex items-center gap-2 text-[13.5px] min-w-0">
        <span className={`flex-none text-[11.5px] font-bold px-2 py-1 rounded-lg ${i.fecha === hoy ? 'bg-zinc-900 text-white' : 'bg-[#F0F0EE] text-zinc-600'}`}>{fDia(i.fecha, hoy)}</span>
        <span className="truncate">{i.detalle}{i.hora ? ` · ${i.hora}` : ''}</span>
      </div>
      <div className="col-span-2 md:col-span-1 flex items-center gap-1.5 md:justify-end">
        {hecho ? <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800"><Check className="w-3.5 h-3.5" />{RES[i.txt] ?? i.txt}</span> : <>
          {puedeWA && <button onClick={() => abrir('wa')} aria-label="WhatsApp" className="h-9 px-3 rounded-xl bg-[#1F9D55] text-white inline-flex items-center gap-1.5 text-[13px] font-semibold"><MessageCircle className="w-4 h-4" /><span className="hidden lg:inline">WhatsApp</span></button>}
          <button onClick={() => abrir('tel')} className="h-9 px-3 rounded-xl border border-zinc-200 bg-white inline-flex items-center gap-1.5 text-[13px] font-semibold"><Phone className="w-4 h-4" />Llamar</button>
          <button onClick={() => abrir('que')} className="h-9 px-3.5 rounded-xl bg-zinc-900 text-white text-[13px] font-semibold">¿Qué pasó?</button>
        </>}
      </div>
    </div>
  )
}

function Hoja({ hoja, setHoja, sucursal, onListo }: { hoja: { modo: 'que' | 'tel' | 'wa'; i: Item }; setHoja: (h: { modo: 'que' | 'tel' | 'wa'; i: Item } | null) => void; sucursal: string; onListo: () => Promise<void> }) {
  const { i } = hoja
  const [paso, setPaso] = useState<1 | 2 | 3 | 4>(1)   // 1 contestó/no · 2 contestó · 3 no contestó · 4 elegir día
  const [dia, setDia] = useState('')
  const [g, setG] = useState(false), [err, setErr] = useState('')
  const esCita = i.tipo === 'cita' || i.tipo === 'seg'
  const registrar = async (resultado: string, extra: Record<string, unknown> = {}) => {
    setG(true); setErr('')
    try {
      const r = await fetch('/api/seguimiento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        clave: i.clave, tipo: i.tipo, paciente_id: i.paciente_id, cita_id: i.cita_id, resultado, sucursal: i.sucursal ?? sucursal, ...extra }) })
      const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error')
      await onListo()
      if (resultado === 'cambia' && i.cita_id) window.location.href = `/dashboard/agenda?cita=${i.cita_id}&editar=1`
      if (resultado === 'agendo') {
        const q = new URLSearchParams({ nueva: '1', nombre: i.nombre, tel: i.telefono ?? '' })
        if (i.paciente_id) q.set('paciente_id', i.paciente_id)
        if (i.tipo === 'novino' && /seguimiento/i.test(i.sub)) { q.set('tipo', 'Revisión'); q.set('seguimiento', i.sub.replace(/\D/g, '') || '1') }
        window.location.href = `/dashboard/agenda?${q}`
      }
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }
  const Op = ({ r, Icono, t, s, onClick }: { r?: string; Icono: React.ElementType; t: string; s?: string; onClick?: () => void }) => (
    <button disabled={g} onClick={onClick ?? (() => r && registrar(r))} className="w-full flex items-center gap-3 text-left px-3.5 py-3 rounded-2xl border border-[#EDEDEA] mt-2 hover:bg-zinc-50 disabled:opacity-50">
      <span className="w-8 h-8 flex-none rounded-full bg-[#F3F3F1] flex items-center justify-center text-zinc-600"><Icono className="w-4 h-4" /></span>
      <span><span className="block text-[14.5px] font-medium">{t}</span>{s && <span className="block text-[12px] text-zinc-400">{s}</span>}</span>
    </button>
  )
  const manana = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={() => setHoja(null)} className="absolute inset-0 bg-black/30" />
      <div className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[92dvh] overflow-y-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <button onClick={() => setHoja(null)} aria-label="Cerrar" className="absolute right-4 top-4 text-zinc-400"><X className="w-5 h-5" /></button>
        <p className="text-[12.5px] text-zinc-400 pr-8">{i.detalle}{i.hora ? ` · ${i.hora}` : ''} · {telTxt(i.telefono)}</p>
        <p className="text-[19px] font-bold">{i.nombre}</p>

        {hoja.modo === 'tel' && <div className="text-center">
          <p className="text-[30px] font-bold tracking-wide mt-3">{telTxt(i.telefono)}</p>
          <p className="text-[12.5px] text-zinc-400 mt-1 mb-4">En el celular, "Marcar" llama directo. En la computadora, márcalo desde el teléfono de la óptica.</p>
          {soloDig(i.telefono) ? <a href={`tel:${telLink(i.telefono)}`} className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-zinc-900 text-white text-[15px] font-bold"><Phone className="w-4 h-4" />Marcar</a>
            : <p className="text-[13px] text-red-600">Este paciente no tiene teléfono guardado.</p>}
          <button onClick={() => setHoja({ modo: 'que', i })} className="w-full mt-2 py-3 rounded-2xl border border-zinc-200 text-[14px] font-semibold">Ya le hablé · ¿qué pasó?</button>
        </div>}

        {hoja.modo === 'wa' && <>
          <div className="mt-3 rounded-2xl bg-[#E7F8EE] px-4 py-3 text-[14px] leading-relaxed text-[#14532D]">{mensaje(i)}</div>
          <p className="text-[12.5px] text-zinc-400 mt-2">Se abre WhatsApp en la conversación con este mensaje ya escrito. Puedes cambiarlo antes de enviarlo.</p>
          <a href={enlaceWhatsApp(i.telefono, mensaje(i))} target="_blank" rel="noreferrer"
            onClick={() => registrar('wa')} className="w-full mt-3 flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#1F9D55] text-white text-[15px] font-bold"><MessageCircle className="w-4 h-4" />Abrir WhatsApp</a>
        </>}

        {hoja.modo === 'que' && <>
          {paso > 1 && <button onClick={() => setPaso(paso === 4 ? 3 : 1)} className="mt-3 text-[13px] text-zinc-500">‹ {paso === 2 ? 'Contestó' : paso === 3 ? 'No contestó' : 'Pidió que le llamen después'}</button>}
          {paso === 1 && <>
            <Op Icono={Check} t="Contestó" s="Habló con el paciente" onClick={() => setPaso(2)} />
            <Op Icono={PhoneOff} t="No contestó" s="Sonó, buzón, número malo…" onClick={() => setPaso(3)} />
          </>}
          {paso === 2 && (esCita ? <>
            <Op r="confirmo" Icono={CalendarCheck} t="Confirmó su cita" s="En la Agenda queda Confirmada" />
            <Op r="cambia" Icono={CalendarClock} t="Quiere cambiar el día" s="Se abre su cita en la Agenda para moverla" />
            <Op r="cancela" Icono={CalendarX2} t="Cancela" s="En la Agenda queda Cancelada" />
          </> : <>
            <Op r="agendo" Icono={CalendarCheck} t="Se agendó" s="Se abre la Agenda para ponerle su cita" />
            <Op r="pospone" Icono={Clock} t="Recuérdamelo más adelante" s="Vuelve a salir en 3 meses" />
            <Op r="yano" Icono={Ban} t="Ya no" s="Se mudó, no le interesa o va a otro lado. Sale para siempre" />
          </>)}
          {paso === 3 && <>
            <Op r="sono" Icono={Phone} t="Sonó y no contestó" s="Vuelve a salir en 3 días" />
            <Op r="buzon" Icono={Voicemail} t="Mandó a buzón" s="Vuelve a salir en 3 días" />
            <Op Icono={Clock} t="Pidió que le llamen después" s="Eliges qué día" onClick={() => setPaso(4)} />
            <Op r="malo" Icono={TriangleAlert} t="Número equivocado o no existe" s="Sale de seguimiento; queda marcado para actualizarlo" />
          </>}
          {paso === 4 && <div className="mt-3">
            <label className="block text-[12.5px] text-zinc-500 mb-1">¿Qué día le llamamos?</label>
            <input type="date" min={manana} value={dia} onChange={e => setDia(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 text-[15px]" />
            <button disabled={!dia || g} onClick={() => registrar('despues', { volver_el: dia })} className="w-full mt-3 py-3 rounded-2xl bg-zinc-900 text-white text-[15px] font-bold disabled:opacity-30">Guardar</button>
          </div>}
          <p className="text-[11.5px] text-zinc-400 mt-3 flex items-center gap-1"><ChevronRight className="w-3 h-3" />Queda anotado en su historial con tu nombre.</p>
        </>}
        {err && <p className="text-[13px] text-red-600 mt-2">{err}</p>}
      </div>
    </div>
  )
}
