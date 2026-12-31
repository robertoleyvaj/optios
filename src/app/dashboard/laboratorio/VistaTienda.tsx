'use client'
// ─────────────────────────────────────────────────────────────
// Laboratorio · vista de tienda (administrador, gerente y vendedoras)
// Etapas: En laboratorio · En tránsito · Por revisar · Listos para entrega · Retrasos e incidencias
// Listos se separa en Sin contactar / Visita programada / En espera.
// Al picar una orden se abre su resumen (a la derecha; en celular, desde abajo).
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  FlaskConical, Truck, CheckCircle2, Eye, AlertTriangle, Phone, PhoneOff, MessageCircle,
  CalendarDays, StickyNote, Clock, X, Package, Plus, Search, Send, Bell, Printer, Check, Archive, Copy,
} from 'lucide-react'
import type { OrdenLab } from './tipos'
import type { EventoLab, InfoOrdenLab } from '@/lib/lab-contactos'
import { hoyLocal, fechaLocal } from '@/lib/fecha'
import { mensajeWhatsApp, enlaceWhatsApp } from '@/lib/mensajes'
import { leerTelefono, telefonoTexto, nombreLada, numeroInternacional } from '@/lib/telefono'
import { getSucursalActual, getUsuarioLocal } from '@/lib/session'
import { createClient } from '@/lib/supabase/client'
import RecibidoCambio from '@/components/RecibidoCambio'
import { useSucursalCobro } from '@/components/SucursalCobro'
import { registrarCambioEnCaja } from '@/lib/cambio'
import {
  FORMAS_PAGO_ABONO, leerVentaParaAbono, montoEnPesos, registrarAbonoVenta,
  type FormaPagoAbono, type VentaParaAbono,
} from '@/lib/abono-venta'

type Props = {
  ordenes: OrdenLab[]
  sucursal: string
  rol: string
  onPrint: (o: OrdenLab) => void
  onUpdate: (id: number, changes: Partial<OrdenLab>) => void
  onProblema: (original: OrdenLab, motivo: string) => void
  onNuevaOrden: () => void
}

type Etapa = 'enviar' | 'lab' | 'transito' | 'revisar' | 'listos' | 'retrasos'
type GrupoListo = 'sin' | 'visita' | 'espera'
type Resultado = 'visita' | 'avisado' | 'sin_respuesta' | 'tel_incorrecto'
type Modal =
  | { tipo: 'wa'; cola: OrdenLab[]; i: number }
  | { tipo: 'entrega'; o: OrdenLab }
  | { tipo: 'incidencia'; o: OrdenLab }
  | { tipo: 'llamar'; o: OrdenLab }
  | null

const PLAZO = 60
const RECORDATORIO_DIAS = 7
const SUCS = ['Baja Visión', '5 de Mayo', 'Plaza Laureles']
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

// ── Fechas (YYYY-MM-DD, hora Tijuana) ──
const aFecha = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
const difDias = (desde: string, hasta: string) => Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 864e5)
const sumarDias = (s: string, n: number) => { const d = aFecha(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const fc = (s: string) => { const d = aFecha(s); return `${d.getUTCDate()} ${MES[d.getUTCMonth()]}` }
const fl = (s: string) => { const d = aFecha(s); return `${DIA[d.getUTCDay()]} ${d.getUTCDate()} de ${MESL[d.getUTCMonth()]}` }
const dia = (s: string) => { const d = aFecha(s); return `${DIA[d.getUTCDay()]} ${d.getUTCDate()} ${MES[d.getUTCMonth()]}` }
const proximoSabado = (hoy: string) => { const d = aFecha(hoy).getUTCDay(); return sumarDias(hoy, ((6 - d + 7) % 7) || 7) }
const $$ = (n: number) => '$' + Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 })
const telValido = (t: string) => leerTelefono(t).valido

// Resultados viejos del historial → resultados actuales
const normalizar = (e: EventoLab): Resultado | null => {
  if (e.tipo === 'whatsapp' || e.canal === 'whatsapp') return e.resultado === 'visita' ? 'visita' : 'avisado'
  if (e.tipo !== 'contacto') return null
  const r = e.resultado ?? ''
  if (r === 'contesto' || r === 'enviado') return 'avisado'
  if (r === 'no_contesto' || r === 'buzon') return 'sin_respuesta'
  return (['visita', 'avisado', 'sin_respuesta', 'tel_incorrecto'] as string[]).includes(r) ? r as Resultado : null
}

const ETAPAS: { k: Etapa; t: string; d: string; Icon: React.ElementType; tono?: 'warn' | 'red' }[] = [
  { k: 'enviar', t: 'Por enviar', d: 'En sucursal, sin llevar al laboratorio', Icon: Package },
  { k: 'lab', t: 'En laboratorio', d: 'En proceso', Icon: FlaskConical },
  { k: 'transito', t: 'En tránsito', d: 'Recolectados del laboratorio', Icon: Truck },
  { k: 'revisar', t: 'Por revisar', d: 'En sucursal, sin verificar', Icon: Eye, tono: 'warn' },
  { k: 'listos', t: 'Listos para entrega', d: 'Verificados', Icon: CheckCircle2 },
  { k: 'retrasos', t: 'Retrasos e incidencias', d: 'Requieren atención', Icon: AlertTriangle, tono: 'red' },
]

export default function VistaTienda({ ordenes, sucursal, rol, onPrint, onUpdate, onProblema, onNuevaOrden }: Props) {
  const hoy = hoyLocal()
  const esGestion = rol === 'administrador' || rol === 'gerente'
  // El laboratorio es confidencial: solo el administrador (y Sergio, en su vista) lo ven
  const verLab = rol === 'administrador'
  const multiSucursal = sucursal === 'Todas'
  const [filtroSuc, setFiltroSuc] = useState('Todas')
  const [q, setQ] = useState('')
  const [etapa, setEtapa] = useState<Etapa>('listos')
  const [grupoListos, setGrupoListos] = useState<'todos' | GrupoListo>('sin')
  const [grupoRet, setGrupoRet] = useState<'lab' | 'incid' | 'vencido'>('lab')
  const [selId, setSelId] = useState<number | null>(null)
  const [info, setInfo] = useState<Record<string, InfoOrdenLab>>({})
  const [res, setRes] = useState<Resultado | null>(null)
  const [fechaVisita, setFechaVisita] = useState('')
  const [obs, setObs] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState('')
  const [esMovil, setEsMovil] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)')
    const f = () => setEsMovil(mq.matches); f()
    mq.addEventListener('change', f); return () => mq.removeEventListener('change', f)
  }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2800); return () => clearTimeout(t) }, [toast])

  // ── Órdenes visibles ──
  const qq = q.toLowerCase().trim()
  const base = useMemo(() => ordenes.filter(o => {
    const matchSuc = multiSucursal ? (filtroSuc === 'Todas' || o.sucursal === filtroSuc) : o.sucursal === sucursal
    const matchQ = !qq || o.paciente.toLowerCase().includes(qq) || o.folio.toLowerCase().includes(qq)
      || o.tipoMica.toLowerCase().includes(qq) || (o.folioVenta ?? '').toLowerCase().includes(qq)
    return matchSuc && matchQ
  }), [ordenes, multiSucursal, filtroSuc, sucursal, qq])
  const activas = base.filter(o => o.estado !== 'entregado' && !o.archivado)
  const entregadas = qq ? base.filter(o => o.estado === 'entregado') : []

  // ── Contactos, saldo y visita de cada orden ──
  const idsInfo = activas.filter(o => o.supabaseId && ['listo', 'en_sucursal', 'problema'].includes(o.estado)).map(o => o.supabaseId).sort().join(',')
  const cargarInfo = useCallback(async (ids: string) => {
    if (!ids) return
    try {
      const r = await fetch(`/api/lab/contactos?ids=${ids}`)
      const j = await r.json()
      if (j.ok) setInfo(prev => ({ ...prev, ...j.ordenes }))
    } catch { /* sin conexión: se muestra lo que haya */ }
  }, [])
  useEffect(() => { const t = setTimeout(() => cargarInfo(idsInfo), 0); return () => clearTimeout(t) }, [idsInfo, cargarInfo])

  // ── Reglas ──
  const diasListo = (o: OrdenLab) => Math.max(0, difDias((o.fechaVerificacion || o.fechaIngreso || hoy).slice(0, 10), hoy))
  const visitaDe = (o: OrdenLab) => info[o.supabaseId]?.visita || o.visitaProgramada || null
  const ultimo = (o: OrdenLab) => {
    const ev = info[o.supabaseId]?.eventos ?? []
    for (let k = ev.length - 1; k >= 0; k--) { const r = normalizar(ev[k]); if (r) return { r, fecha: fechaLocal(ev[k].fecha), canal: ev[k].canal } }
    return null
  }
  const grupoListo = (o: OrdenLab): GrupoListo => {
    const v = visitaDe(o)
    if (v && v >= hoy) return 'visita'
    const u = ultimo(o)
    if (!u || u.r === 'sin_respuesta' || u.r === 'tel_incorrecto') return 'sin'
    if (u.r === 'visita') return 'sin'          // tenía visita programada y no se presentó
    return 'espera'
  }
  const noSePresento = (o: OrdenLab) => { const v = visitaDe(o); return !!v && v < hoy && ultimo(o)?.r === 'visita' }
  const recordatorioHoy = (o: OrdenLab) => { const u = ultimo(o); return grupoListo(o) === 'espera' && !!u && difDias(u.fecha, hoy) >= RECORDATORIO_DIAS }
  const etapaDe = (o: OrdenLab): Etapa | null => {
    if (o.estado === 'entregado' || o.archivado) return null
    if (o.estado === 'recibido') return 'enviar'
    if (o.estado === 'en_laboratorio') return o.fechaPromesa && o.fechaPromesa < hoy ? 'retrasos' : 'lab'
    if (o.estado === 'en_camino') return 'transito'
    if (o.estado === 'en_sucursal') return 'revisar'
    if (o.estado === 'listo') return diasListo(o) > PLAZO ? 'retrasos' : 'listos'
    if (o.estado === 'problema') return 'retrasos'
    return null
  }
  const grupoRetraso = (o: OrdenLab) => o.estado === 'problema' ? 'incid' : o.estado === 'listo' ? 'vencido' : 'lab'
  const porNotificar = (o: OrdenLab) => etapaDe(o) === 'listos' && telValido(o.telefono) && (grupoListo(o) === 'sin' || recordatorioHoy(o))

  const enEtapa = (k: Etapa) => activas.filter(o => etapaDe(o) === k)
  const actual = enEtapa(etapa)
  const grupos: { k: string; t: string; f: (o: OrdenLab) => boolean }[] | null =
    etapa === 'listos' ? [
      { k: 'todos', t: 'Todos', f: () => true },
      { k: 'sin', t: 'Sin contactar', f: o => grupoListo(o) === 'sin' },
      { k: 'visita', t: 'Visita programada', f: o => grupoListo(o) === 'visita' },
      { k: 'espera', t: 'En espera', f: o => grupoListo(o) === 'espera' },
    ] : etapa === 'retrasos' ? [
      { k: 'lab', t: 'Retraso del laboratorio', f: o => grupoRetraso(o) === 'lab' },
      { k: 'incid', t: 'Incidencias', f: o => grupoRetraso(o) === 'incid' },
      { k: 'vencido', t: 'Plazo vencido', f: o => grupoRetraso(o) === 'vencido' },
    ] : null
  const grupoSel = etapa === 'listos' ? grupoListos : etapa === 'retrasos' ? grupoRet : ''
  const setGrupo = (k: string) => {
    if (etapa === 'listos') setGrupoListos(k as typeof grupoListos)
    if (etapa === 'retrasos') setGrupoRet(k as typeof grupoRet)
  }
  const filtroGrupo = grupos?.find(g => g.k === grupoSel) ?? grupos?.[0]
  const peso = (o: OrdenLab) => {
    if (o.estado === 'listo') return (diasListo(o) >= 50 ? -100000 : 0) + (recordatorioHoy(o) ? -50000 : 0) + (noSePresento(o) ? -30000 : 0) - diasListo(o)
    if (o.estado === 'en_laboratorio' && o.fechaPromesa) return -difDias(o.fechaPromesa, hoy) * 100 + (o.urgente ? -100000 : 0)
    return (o.urgente ? -100000 : 0)
  }
  const lista = (filtroGrupo ? actual.filter(filtroGrupo.f) : actual).slice().sort((a, b) => peso(a) - peso(b))
  const nNotificar = esGestion ? activas.filter(porNotificar).length : 0
  const sel = selId !== null ? ordenes.find(o => o.id === selId) ?? null : null

  const abrir = (o: OrdenLab) => {
    setSelId(selId === o.id ? null : o.id)
    setRes(null); setObs(''); setFechaVisita(proximoSabado(hoy))
    if (o.supabaseId && !info[o.supabaseId]) cargarInfo(o.supabaseId)
  }
  const cerrar = () => { setSelId(null); setRes(null); setObs('') }
  const cambiarEtapa = (k: Etapa) => { setEtapa(k); cerrar() }

  // ── Registrar contacto / observación ──
  const guardarContacto = async (o: OrdenLab) => {
    if (guardando || (!res && !obs.trim())) return
    setGuardando(true)
    try {
      const body = res
        ? { orden_id: o.supabaseId, tipo: 'contacto', resultado: res, fecha_visita: res === 'visita' ? fechaVisita : undefined, notas: obs.trim() || undefined }
        : { orden_id: o.supabaseId, tipo: 'nota', notas: obs.trim() }
      const r = await fetch('/api/lab/contactos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json()
      if (!j.ok) { setToast(j.error || 'No se pudo guardar'); return }
      await cargarInfo(o.supabaseId)
      setToast(res === 'visita' ? `Visita programada para el ${fl(fechaVisita)}` : res === 'avisado' ? 'Registrado. Pasó a En espera' : res ? 'Contacto registrado' : 'Observación agregada')
      setRes(null); setObs('')
    } finally { setGuardando(false) }
  }

  // ── Lada elegida a mano: se guarda en la orden y en el expediente para no volver a preguntar ──
  const guardarLada = async (o: OrdenLab, lada: string) => {
    const t = leerTelefono(o.telefono)
    if (!t.valido || t.lada) return
    const nuevo = `+${lada}${t.numero}`
    onUpdate(o.id, { telefono: nuevo })
    if (o.pacienteId) {
      const sb = createClient()
      const { data: p } = await sb.from('pacientes').select('telefono').eq('id', o.pacienteId).maybeSingle()
      // solo si el expediente tiene ese mismo número sin lada (no se pisa otro teléfono)
      if (p && leerTelefono(p.telefono as string).numero === t.numero && !leerTelefono(p.telefono as string).lada)
        await sb.from('pacientes').update({ telefono: nuevo }).eq('id', o.pacienteId)
    }
    setToast('Lada guardada')
  }

  // ── WhatsApp ──
  const mensajeDe = (o: OrdenLab) => {
    const dias = diasListo(o)
    const avisado = (info[o.supabaseId]?.eventos ?? []).some(e => normalizar(e) === 'avisado' || normalizar(e) === 'visita')
    const tipo = dias >= 50 ? 'lab_vence' : dias >= 30 ? 'lab_mes' : !avisado ? 'lab_listo' : 'lab_recordar'
    const limite = sumarDias((o.fechaVerificacion || o.fechaIngreso || hoy).slice(0, 10), PLAZO)
    return mensajeWhatsApp({ tipo, nombre: o.paciente, sucursal: o.sucursal, saldo: info[o.supabaseId]?.saldo ?? 0, limite })
  }
  const registrarWA = async (o: OrdenLab) => {
    const dias = diasListo(o)
    const etapaTxt = dias >= 50 ? 'lab_vence' : dias >= 30 ? 'lab_mes' : 'lab_listo'
    await fetch('/api/lab/contactos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orden_id: o.supabaseId, tipo: 'whatsapp', etapa: etapaTxt }) }).catch(() => {})
    await cargarInfo(o.supabaseId)
  }

  // ─────────────────────────────────────────
  return (
    <div className="space-y-4 pb-10">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-900">Laboratorio</h1>
          <p className="text-sm text-zinc-500 mt-0.5">{multiSucursal ? (filtroSuc === 'Todas' ? 'Todas las sucursales' : filtroSuc) : sucursal} · {activas.length} órdenes activas</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar paciente, folio o mica"
              className="w-full sm:w-64 pl-9 pr-8 py-2 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-teal-600 focus:ring-[3px] focus:ring-teal-600/10" />
            {q && <button onClick={() => setQ('')} aria-label="Limpiar" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400"><X className="w-3.5 h-3.5" /></button>}
          </div>
          {multiSucursal && (
            <select value={filtroSuc} onChange={e => { setFiltroSuc(e.target.value); cerrar() }}
              className="py-2 pl-3 pr-8 text-sm font-medium bg-white border border-zinc-200 rounded-xl focus:outline-none">
              <option value="Todas">Todas las sucursales</option>
              {SUCS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          {esGestion && (
            <button onClick={onNuevaOrden} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0E14] text-white text-sm font-semibold hover:bg-zinc-800 flex-none">
              <Plus className="w-4 h-4" /><span className="hidden sm:inline">Nueva orden</span>
            </button>
          )}
        </div>
      </div>

      {/* Etapas */}
      <div className="flex lg:grid lg:grid-cols-6 overflow-x-auto snap-x bg-white border border-zinc-200 rounded-2xl [scrollbar-width:none]">
        {ETAPAS.map(e => {
          const n = enEtapa(e.k).length, on = etapa === e.k
          return (
            <button key={e.k} onClick={() => cambiarEtapa(e.k)}
              className={`relative min-w-[132px] lg:min-w-0 snap-start text-left px-4 py-3 border-r border-zinc-100 last:border-r-0 transition-colors ${on ? 'bg-teal-50/70' : 'hover:bg-zinc-50'}`}>
              <span className={`flex items-center gap-1.5 text-[12.5px] font-semibold ${on ? 'text-teal-700' : 'text-zinc-500'}`}><e.Icon className="w-4 h-4 flex-none" />{e.t}</span>
              <span className={`block text-[22px] lg:text-2xl font-bold tabular-nums mt-1 ${e.tono === 'warn' && n ? 'text-amber-600' : e.tono === 'red' && n ? 'text-red-600' : 'text-zinc-900'}`}>{n}</span>
              <span className="hidden lg:block text-[11.5px] text-zinc-400">{e.d}</span>
              {on && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-teal-600" />}
            </button>
          )
        })}
      </div>

      {/* Grupos + acciones */}
      {(grupos || (etapa === 'listos' && esGestion)) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {grupos ? (
            <div className="inline-flex max-w-full overflow-x-auto bg-zinc-100 rounded-xl p-[3px] gap-0.5 [scrollbar-width:none]">
              {grupos.map(g => {
                const on = (filtroGrupo?.k ?? '') === g.k
                return (
                  <button key={g.k} onClick={() => setGrupo(g.k)}
                    className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold whitespace-nowrap transition-colors ${on ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}>
                    {g.t} <span className="text-[11px] text-zinc-400 tabular-nums">{actual.filter(g.f).length}</span>
                  </button>
                )
              })}
            </div>
          ) : <span />}
          {etapa === 'listos' && esGestion && (
            <button disabled={!nNotificar}
              onClick={() => setModal({ tipo: 'wa', cola: activas.filter(porNotificar).sort((a, b) => diasListo(b) - diasListo(a)), i: 0 })}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-green-200 bg-green-50 text-green-700 text-[13px] font-semibold hover:bg-green-100 disabled:opacity-40">
              <MessageCircle className="w-4 h-4" />Notificar por WhatsApp{nNotificar ? ` (${nNotificar})` : ''}
            </button>
          )}
        </div>
      )}
      {etapa === 'revisar' && actual.length > 0 && (
        <p className="text-[12.5px] text-zinc-500">Verifique graduación, tratamiento y estado del armazón antes de aprobar.</p>
      )}

      {/* Lista + panel */}
      <div className={`grid gap-4 items-start ${sel && !esMovil ? 'lg:grid-cols-[minmax(0,1fr)_410px]' : ''}`}>
        <div className="space-y-2 min-w-0">
          {lista.length === 0 ? (
            <div className="bg-white border border-dashed border-zinc-200 rounded-2xl py-12 text-center text-sm text-zinc-400">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-zinc-200" />
              {qq ? `Sin resultados para “${q}”.` : etapa === 'retrasos' ? 'Sin retrasos ni incidencias.' : etapa === 'revisar' ? 'No hay órdenes pendientes de verificación.' : etapa === 'enviar' ? 'No hay lentes pendientes de enviar al laboratorio.' : 'No hay órdenes en este grupo.'}
            </div>
          ) : lista.map(o => (
            <Tarjeta key={o.id} o={o} sel={selId === o.id} onClick={() => abrir(o)} onPrint={() => onPrint(o)} hoy={hoy} multi={multiSucursal} verLab={verLab}
              dias={o.estado === 'listo' ? diasListo(o) : 0} saldo={info[o.supabaseId]?.saldo}
              grupo={o.estado === 'listo' ? grupoListo(o) : null} visita={visitaDe(o)} ultimo={o.estado === 'listo' ? ultimo(o) : null}
              recordatorio={o.estado === 'listo' && recordatorioHoy(o)} noVino={o.estado === 'listo' && noSePresento(o)} />
          ))}

          {entregadas.length > 0 && (
            <div className="pt-4 space-y-2">
              <p className="text-[11px] font-bold tracking-wider uppercase text-zinc-400">Entregadas · historial</p>
              {entregadas.map(o => (
                <div key={o.id} className="bg-white border border-zinc-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0"><p className="text-sm font-semibold text-zinc-600 truncate">{o.paciente}</p>
                    <p className="text-xs text-zinc-400 truncate">{o.folio} · {o.tipoMica}{o.fechaEntrega ? ` · entregada ${fc(o.fechaEntrega)}` : ''}</p></div>
                  <button onClick={() => onPrint(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-200 rounded-lg text-xs text-zinc-600 hover:bg-zinc-50 flex-none"><Printer className="w-3.5 h-3.5" />Reimprimir</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {sel && (
          <>
            {esMovil && <button aria-label="Cerrar" onClick={cerrar} className="fixed inset-0 z-40 bg-black/40" />}
            <aside className={esMovil
              ? 'fixed inset-x-0 bottom-0 z-50 max-h-[88vh] flex flex-col bg-white rounded-t-3xl shadow-2xl'
              : 'sticky top-4 max-h-[calc(100vh-2rem)] flex flex-col bg-white border border-zinc-200 rounded-2xl overflow-hidden'}>
              {esMovil && <span className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-zinc-200 flex-none" />}
              <Panel o={sel} hoy={hoy} rol={rol} esGestion={esGestion} esMovil={esMovil} verLab={verLab} info={info[sel.supabaseId]}
                dias={diasListo(sel)} grupo={sel.estado === 'listo' ? grupoListo(sel) : null}
                res={res} setRes={setRes} fechaVisita={fechaVisita} setFechaVisita={setFechaVisita} obs={obs} setObs={setObs}
                guardando={guardando} onGuardar={() => guardarContacto(sel)} onCerrar={cerrar} onPrint={() => onPrint(sel)}
                onWA={() => setModal({ tipo: 'wa', cola: [sel], i: 0 })}
                onLlamar={() => setModal({ tipo: 'llamar', o: sel })}
                onEntregar={() => setModal({ tipo: 'entrega', o: sel })}
                onConforme={() => { onUpdate(sel.id, { estado: 'listo' }); cerrar(); setToast('Verificación conforme. Pasó a Listos para entrega') }}
                onIncidencia={() => setModal({ tipo: 'incidencia', o: sel })}
                onArchivar={() => { onUpdate(sel.id, { archivado: true }); cerrar(); setToast('Orden archivada') }} />
            </aside>
          </>
        )}
      </div>

      {/* Modales */}
      {modal?.tipo === 'wa' && (() => {
        const o = modal.cola[modal.i]
        if (!o) return null
        return <ModalWA key={o.id} o={o} onGuardarLada={l => guardarLada(o, l)} n={modal.i + 1} total={modal.cola.length} dias={diasListo(o)} texto={mensajeDe(o)}
          onCerrar={() => setModal(null)}
          onEnviado={async () => {
            await registrarWA(o)
            if (modal.i + 1 < modal.cola.length) setModal({ ...modal, i: modal.i + 1 })
            else { setModal(null); setToast(modal.cola.length > 1 ? 'Notificaciones completadas' : 'WhatsApp registrado') }
          }}
          onOmitir={() => { if (modal.i + 1 < modal.cola.length) setModal({ ...modal, i: modal.i + 1 }); else setModal(null) }} />
      })()}
      {modal?.tipo === 'entrega' && (
        <ModalEntrega o={modal.o} rol={rol} ventaId={info[modal.o.supabaseId]?.ventaId ?? modal.o.ventaId ?? null} folioVenta={info[modal.o.supabaseId]?.folioVenta ?? modal.o.folioVenta ?? null}
          onCerrar={() => setModal(null)}
          onAbono={() => cargarInfo(modal.o.supabaseId)}
          onEntregar={() => { onUpdate(modal.o.id, { estado: 'entregado' }); setModal(null); cerrar(); setToast('Entrega registrada') }} />
      )}
      {modal?.tipo === 'llamar' && <ModalLlamar o={modal.o} onGuardarLada={l => guardarLada(modal.o, l)} onCerrar={() => setModal(null)} />}
      {modal?.tipo === 'incidencia' && (
        <ModalIncidencia o={modal.o} onCerrar={() => setModal(null)}
          onReportar={motivo => { onProblema(modal.o, motivo); setModal(null); cerrar(); setToast('Incidencia reportada. Pasó a Retrasos e incidencias') }} />
      )}

      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-24 lg:bottom-6 z-[70] flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B0E14] text-white text-[13px] font-medium shadow-xl">
          <Check className="w-4 h-4 text-teal-300" />{toast}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────
// Tarjeta de la lista
// ─────────────────────────────────────────
function Tag({ tono, Icon, children }: { tono: 'teal' | 'amber' | 'red' | 'zinc' | 'blue' | 'violet'; Icon?: React.ElementType; children: React.ReactNode }) {
  const c = { teal: 'bg-teal-50 text-teal-700', amber: 'bg-amber-50 text-amber-700', red: 'bg-red-50 text-red-700', zinc: 'bg-zinc-100 text-zinc-600', blue: 'bg-blue-50 text-blue-700', violet: 'bg-violet-50 text-violet-700' }[tono]
  return <span className={`inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${c}`}>{Icon && <Icon className="w-3 h-3" />}{children}</span>
}

function Tarjeta({ o, sel, onClick, onPrint, hoy, multi, verLab, dias, saldo, grupo, visita, ultimo, recordatorio, noVino }: {
  o: OrdenLab; sel: boolean; onClick: () => void; onPrint: () => void; hoy: string; multi: boolean; verLab: boolean; dias: number; saldo?: number
  grupo: GrupoListo | null; visita: string | null; ultimo: { r: Resultado; fecha: string; canal?: string | null } | null
  recordatorio: boolean; noVino: boolean
}) {
  const rel = (f: string) => { const n = difDias(f, hoy); return n === 0 ? 'hoy' : n === 1 ? 'ayer' : fc(f) }
  let derecha: React.ReactNode = null, borde = ''
  const tags: React.ReactNode[] = []
  if (o.esGarantia) tags.push(<Tag key="g" tono="violet">Garantía{o.folioOrigen ? ` · ${o.folioOrigen}` : ''}</Tag>)
  if (o.urgente && !['listo', 'entregado'].includes(o.estado)) tags.push(<Tag key="u" tono="red">Urgente</Tag>)

  if (o.estado === 'listo') {
    const vencido = dias > PLAZO, pct = Math.min(100, dias / PLAZO * 100)
    const color = dias >= 50 ? 'bg-red-500' : dias >= 30 ? 'bg-amber-500' : 'bg-emerald-500'
    derecha = vencido
      ? <p className="text-[13px] font-bold text-red-600 whitespace-nowrap">Vencido hace {dias - PLAZO} d</p>
      : <><p className={`text-[13px] font-bold tabular-nums whitespace-nowrap ${dias >= 50 ? 'text-red-600' : dias >= 30 ? 'text-amber-700' : 'text-zinc-900'}`}>Día {dias} de {PLAZO}</p>
          <div className="h-1 w-16 sm:w-24 bg-zinc-100 rounded-full overflow-hidden mt-1.5 ml-auto"><div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} /></div></>
    if (dias >= 50) borde = 'border-l-[3px] border-l-red-500'
    if (dias >= 50 && !vencido) tags.push(<Tag key="p" tono="red" Icon={Clock}>Plazo vence el {fc(sumarDias((o.fechaVerificacion || o.fechaIngreso).slice(0, 10), PLAZO))}</Tag>)
    if (grupo === 'visita' && visita) tags.push(<Tag key="v" tono="violet" Icon={CalendarDays}>Visita programada · {visita === hoy ? 'hoy' : dia(visita)}</Tag>)
    if (noVino && visita) tags.push(<Tag key="n" tono="amber" Icon={CalendarDays}>No se presentó · {fc(visita)}</Tag>)
    if (recordatorio) tags.push(<Tag key="r" tono="amber" Icon={Bell}>Recordatorio hoy</Tag>)
    if (!ultimo) tags.push(<Tag key="s" tono="blue">Sin notificar</Tag>)
    else if (ultimo.r === 'sin_respuesta') tags.push(<Tag key="s" tono="zinc" Icon={Phone}>Sin respuesta · {rel(ultimo.fecha)}</Tag>)
    else if (ultimo.r === 'tel_incorrecto') tags.push(<Tag key="s" tono="red" Icon={PhoneOff}>Teléfono incorrecto</Tag>)
    else if (ultimo.r === 'avisado') tags.push(<Tag key="s" tono="teal" Icon={ultimo.canal === 'whatsapp' ? MessageCircle : Phone}>Notificado · {rel(ultimo.fecha)}</Tag>)
  } else if (o.estado === 'recibido') {
    derecha = <p className="text-[13px] font-semibold text-zinc-500 whitespace-nowrap">Por enviar</p>
    if (o.recogidoAt) tags.push(<Tag key="r" tono="teal" Icon={Truck}>Sergio ya lo recogió</Tag>)
    if (verLab && o.laboratorio) tags.push(<Tag key="l" tono="zinc" Icon={FlaskConical}>{o.laboratorio}</Tag>)
  } else if (o.estado === 'en_laboratorio') {
    const atraso = o.fechaPromesa ? difDias(o.fechaPromesa, hoy) : 0
    derecha = atraso > 0
      ? <p className="text-[13px] font-bold text-red-600 whitespace-nowrap">{atraso} día{atraso === 1 ? '' : 's'} de atraso</p>
      : <p className="text-[13px] font-semibold text-zinc-700 whitespace-nowrap">{o.fechaPromesa ? `Promesa ${difDias(hoy, o.fechaPromesa) === 0 ? 'hoy' : fc(o.fechaPromesa)}` : 'Sin fecha promesa'}</p>
    if (atraso > 0) borde = 'border-l-[3px] border-l-red-500'
    tags.push(<Tag key="l" tono="zinc" Icon={FlaskConical}>{verLab ? (o.laboratorio || 'Laboratorio') : 'En laboratorio'}{o.fechaEnvioLab ? ` · enviada ${rel(o.fechaEnvioLab)}` : ''}</Tag>)
  } else if (o.estado === 'en_camino') {
    derecha = <p className="text-[13px] font-semibold text-teal-700 whitespace-nowrap">En ruta</p>
    tags.push(<Tag key="t" tono="teal" Icon={Truck}>Recolectada{o.fechaRecogidaLab ? ` ${rel(o.fechaRecogidaLab)}` : ''}</Tag>)
  } else if (o.estado === 'en_sucursal') {
    derecha = <p className="text-[13px] font-bold text-amber-700 whitespace-nowrap">Por verificar</p>
    borde = 'border-l-[3px] border-l-amber-400'
    tags.push(<Tag key="t" tono="amber" Icon={Package}>{verLab && o.laboratorio ? o.laboratorio : 'Recibida en sucursal'}</Tag>)
  } else if (o.estado === 'problema') {
    derecha = <p className="text-[13px] font-bold text-red-600 whitespace-nowrap">Incidencia</p>
    borde = 'border-l-[3px] border-l-red-500'
    if (o.motivoProblema) tags.push(<Tag key="m" tono="red" Icon={AlertTriangle}>{o.motivoProblema.length > 48 ? o.motivoProblema.slice(0, 48) + '…' : o.motivoProblema}</Tag>)
  }

  const imprimible = o.estado === 'recibido' || o.estado === 'en_laboratorio'
  const saldoTxt = saldo === undefined ? '' : saldo > 0 ? ` · Saldo ${$$(saldo)}` : ' · Liquidado'
  return (
    <div role="button" tabIndex={0} onClick={onClick} onKeyDown={e => { if (e.key === 'Enter') onClick() }}
      className={`w-full cursor-pointer text-left bg-white border rounded-xl px-4 py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 transition-shadow outline-none focus-visible:ring-[3px] focus-visible:ring-teal-600/20 ${borde} ${sel ? 'border-teal-600 ring-[3px] ring-teal-600/10' : 'border-zinc-200 hover:border-zinc-300'}`}>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-zinc-900 truncate">{o.paciente}</p>
        <p className="text-xs text-zinc-500 truncate mt-0.5">{o.folio} · {o.tipoMica || 'Sin mica'}{o.estado === 'listo' ? saldoTxt : ''}{multi ? ` · ${o.sucursal}` : ''}</p>
      </div>
      <div className="text-right">{derecha}</div>
      {(tags.length > 0 || imprimible) && (
        <div className="col-span-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">{tags}</div>
          {imprimible && (
            <button onClick={e => { e.stopPropagation(); onPrint() }}
              className="flex-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 text-[12px] font-semibold text-zinc-600 hover:bg-zinc-50">
              <Printer className="w-3.5 h-3.5" />{o.esGarantia ? 'Etiqueta' : 'Imprimir orden'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────
// Panel de resumen
// ─────────────────────────────────────────
const TXT_ESTADO: Record<string, string> = {
  recibido: 'Orden creada', en_laboratorio: 'Enviada al laboratorio', en_camino: 'Recolectada del laboratorio',
  en_sucursal: 'Recibida en sucursal', listo: 'Verificación conforme', entregado: 'Entregada al paciente', problema: 'Incidencia reportada',
}
const TXT_RES: Record<string, string> = { avisado: 'notificado', sin_respuesta: 'sin respuesta', tel_incorrecto: 'teléfono incorrecto', visita: 'visita programada' }

function Panel({ o, hoy, rol, esGestion, esMovil, verLab, info, dias, grupo, res, setRes, fechaVisita, setFechaVisita, obs, setObs, guardando,
  onGuardar, onCerrar, onPrint, onWA, onLlamar, onEntregar, onConforme, onIncidencia, onArchivar }: {
  o: OrdenLab; hoy: string; rol: string; esGestion: boolean; esMovil: boolean; verLab: boolean; info?: InfoOrdenLab; dias: number; grupo: GrupoListo | null
  res: Resultado | null; setRes: (r: Resultado | null) => void; fechaVisita: string; setFechaVisita: (s: string) => void
  obs: string; setObs: (s: string) => void; guardando: boolean
  onGuardar: () => void; onCerrar: () => void; onPrint: () => void; onWA: () => void; onLlamar: () => void; onEntregar: () => void
  onConforme: () => void; onIncidencia: () => void; onArchivar: () => void
}) {
  const listo = o.estado === 'listo'
  const btn = 'flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold border transition-colors disabled:opacity-40'
  const falta = rol === 'administrador' && o.costoLab === 0 && !o.esGarantia
  const eventos = [...(info?.eventos ?? [])].reverse()

  let acciones: React.ReactNode = null
  if (listo) acciones = <>
    {esMovil
      ? <a href={telValido(o.telefono) ? `tel:+${numeroInternacional(o.telefono)}` : undefined} className={`${btn} border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 ${telValido(o.telefono) ? '' : 'pointer-events-none opacity-40'}`}><Phone className="w-4 h-4" />Llamar</a>
      : <button onClick={onLlamar} disabled={!o.telefono} className={`${btn} border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50`}><Phone className="w-4 h-4" />Llamar</button>}
    {esGestion && <button onClick={onWA} disabled={!telValido(o.telefono)} className={`${btn} border-green-200 bg-green-50 text-green-700 hover:bg-green-100`}><MessageCircle className="w-4 h-4" />WhatsApp</button>}
    <button onClick={onEntregar} disabled={falta} className={`${btn} border-[#0B0E14] bg-[#0B0E14] text-white hover:bg-zinc-800`}><Package className="w-4 h-4" />Entregar</button>
  </>
  if (o.estado === 'en_sucursal') acciones = <>
    <button onClick={onIncidencia} className={`${btn} border-red-200 bg-white text-red-600 hover:bg-red-50`}><AlertTriangle className="w-4 h-4" />Reportar incidencia</button>
    <button onClick={onConforme} className={`${btn} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}><Check className="w-4 h-4" />Verificación conforme</button>
  </>
  if (o.estado === 'recibido' || o.estado === 'en_laboratorio') acciones =
    <button onClick={onPrint} className={`${btn} border-[#0B0E14] bg-[#0B0E14] text-white hover:bg-zinc-800`}><Printer className="w-4 h-4" />{o.esGarantia ? 'Imprimir etiqueta de garantía' : 'Imprimir orden de laboratorio'}</button>
  if (o.estado === 'problema' && !o.archivado) acciones =
    <button onClick={onArchivar} className={`${btn} border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50`}><Archive className="w-4 h-4" />Sergio recogió el lente · archivar</button>

  const limite = sumarDias((o.fechaVerificacion || o.fechaIngreso || hoy).slice(0, 10), PLAZO)
  const R: [Resultado, string, React.ElementType][] = [['visita', 'Visita programada', CalendarDays], ['avisado', 'Notificado sin fecha', Check], ['sin_respuesta', 'Sin respuesta', Phone], ['tel_incorrecto', 'Teléfono incorrecto', PhoneOff]]
  const ayuda = res === 'visita' && fechaVisita ? `No se le contactará antes de esa fecha. Si no se presenta, regresará a Sin contactar el ${fl(sumarDias(fechaVisita, 1))}.`
    : res === 'avisado' ? `Pasará a En espera, con recordatorio cada ${RECORDATORIO_DIAS} días.`
    : res === 'sin_respuesta' ? 'Permanecerá en Sin contactar.'
    : res === 'tel_incorrecto' ? 'Corrija el teléfono en el expediente del paciente.' : ''
  const tonoPlazo = dias >= 50 ? 'bg-red-50 border-red-200 text-red-800' : dias >= 30 ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
  const barra = dias >= 50 ? 'bg-red-500' : dias >= 30 ? 'bg-amber-500' : 'bg-emerald-500'
  const fondoBarra = dias >= 50 ? 'bg-red-100' : dias >= 30 ? 'bg-amber-100' : 'bg-emerald-100'

  return (
    <>
      <div className="px-5 pt-4 pb-4 border-b border-zinc-100 flex-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[16px] font-semibold text-zinc-900 leading-snug">{o.paciente}</p>
            <p className="text-xs text-zinc-500 mt-0.5">{o.folio} · {o.tipoMica || 'Sin mica'} · {o.sucursal}</p>
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"><X className="w-4 h-4" /></button>
        </div>
        {acciones && <div className="flex gap-2 mt-3">{acciones}</div>}
        {listo && falta && <p className="mt-2 text-[12px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Falta registrar el costo del laboratorio antes de entregar.</p>}
      </div>

      <div className="px-5 py-4 space-y-5 overflow-y-auto overscroll-contain flex-1" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        {listo && (
          <div className={`rounded-xl border px-3.5 py-3 ${tonoPlazo}`}>
            <p className="text-[13.5px] font-semibold">{dias > PLAZO ? `Plazo vencido hace ${dias - PLAZO} día${dias - PLAZO === 1 ? '' : 's'}` : `Plazo de resguardo: ${PLAZO - dias === 0 ? 'vence hoy' : `quedan ${PLAZO - dias} días`}`}</p>
            <div className={`h-1.5 rounded-full overflow-hidden my-2 ${fondoBarra}`}><div className={`h-full rounded-full ${barra}`} style={{ width: `${Math.min(100, dias / PLAZO * 100)}%` }} /></div>
            <div className="flex justify-between gap-2 text-[11.5px] opacity-90"><span>Verificado el {fc(o.fechaVerificacion || o.fechaIngreso)} · día {dias} de {PLAZO}</span><span>{dias > PLAZO ? 'Venció' : 'Vence'} el {fc(limite)}</span></div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {listo
            ? <Dato t="Saldo pendiente" v={info ? (info.saldo > 0 ? $$(info.saldo) : 'Liquidado') : '…'} />
            : verLab ? <Dato t="Laboratorio" v={o.laboratorio || '—'} /> : <Dato t="Ingreso" v={o.fechaIngreso ? fc(o.fechaIngreso) : '—'} />}
          <Dato t={leerTelefono(o.telefono).valido && !leerTelefono(o.telefono).lada ? 'Teléfono · sin lada' : 'Teléfono'} v={o.telefono ? telefonoTexto(o.telefono) : 'Sin teléfono'} rojo={!telValido(o.telefono)} />
          {!listo && o.fechaPromesa && <Dato t="Fecha promesa" v={fc(o.fechaPromesa)} rojo={o.estado === 'en_laboratorio' && o.fechaPromesa < hoy} />}
          {!listo && o.folioVenta && <Dato t="Venta" v={o.folioVenta} />}
        </div>

        {o.motivoProblema && (
          <div className="rounded-xl bg-red-50 border border-red-200 text-red-800 text-[12.5px] px-3.5 py-2.5 flex gap-2"><AlertTriangle className="w-4 h-4 flex-none mt-0.5" />{o.motivoProblema}</div>
        )}

        {listo && (
          <div>
            <p className="text-[11px] font-bold tracking-wider uppercase text-zinc-400 mb-2">Resultado del contacto</p>
            <div className="grid grid-cols-2 gap-1.5">
              {R.map(([k, t, I]) => (
                <button key={k} onClick={() => setRes(res === k ? null : k)}
                  className={`flex items-center gap-2 text-left px-3 py-2.5 rounded-xl border text-[12.5px] font-semibold transition-colors ${res === k ? 'border-teal-600 bg-teal-50 text-teal-700' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300'}`}>
                  <I className="w-4 h-4 flex-none" />{t}
                </button>
              ))}
            </div>
            {res === 'visita' && <input type="date" min={hoy} value={fechaVisita} onChange={e => setFechaVisita(e.target.value)}
              className="mt-2 w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-teal-600" />}
            {ayuda && <p className="mt-1.5 text-[11.5px] text-zinc-500 leading-snug">{ayuda}</p>}
            {grupo === 'visita' && !res && <p className="mt-1.5 text-[11.5px] text-violet-700">Tiene visita programada; no requiere contacto por ahora.</p>}
          </div>
        )}

        <div>
          {!listo && <p className="text-[11px] font-bold tracking-wider uppercase text-zinc-400 mb-2">Observaciones</p>}
          <textarea value={obs} onChange={e => setObs(e.target.value)} rows={2} placeholder={listo ? 'Observaciones (opcional)' : 'Agregar observación'}
            className="w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm resize-y focus:outline-none focus:border-teal-600" />
          <button onClick={onGuardar} disabled={guardando || (!res && !obs.trim()) || (res === 'visita' && !fechaVisita)}
            className={`mt-2 w-full py-2.5 rounded-xl text-[13px] font-semibold disabled:opacity-40 ${listo ? 'bg-[#0B0E14] text-white hover:bg-zinc-800' : 'border border-zinc-200 text-zinc-700 hover:bg-zinc-50'}`}>
            {guardando ? 'Guardando…' : listo ? 'Guardar' : 'Agregar observación'}
          </button>
        </div>

        <div>
          <p className="text-[11px] font-bold tracking-wider uppercase text-zinc-400 mb-2.5">Historial</p>
          {eventos.length === 0 ? <p className="text-xs text-zinc-400">{info ? 'Sin movimientos registrados.' : 'Cargando…'}</p> : (
            <div className="space-y-3">
              {eventos.map((e, k) => {
                const r = normalizar(e)
                const I = e.tipo === 'whatsapp' || e.canal === 'whatsapp' ? MessageCircle : e.tipo === 'contacto' ? (r === 'tel_incorrecto' ? PhoneOff : Phone) : e.tipo === 'nota' ? StickyNote : e.estadoDespues === 'problema' ? AlertTriangle : e.estadoDespues === 'en_camino' ? Truck : e.estadoDespues === 'en_laboratorio' ? FlaskConical : CheckCircle2
                const titulo = e.tipo === 'estado' ? (TXT_ESTADO[e.estadoDespues ?? ''] ?? 'Cambio de estado')
                  : e.tipo === 'nota' ? 'Observación'
                  : e.tipo === 'laboratorio' ? 'Corrección de laboratorio'
                  : `${e.tipo === 'whatsapp' || e.canal === 'whatsapp' ? 'WhatsApp' : 'Llamada'}${r ? ` · ${TXT_RES[r]}` : ''}`
                return (
                  <div key={k} className="grid grid-cols-[24px_1fr] gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-zinc-100 text-zinc-500 grid place-items-center"><I className="w-3 h-3" /></span>
                    <div className="min-w-0">
                      <p className="text-[13px] text-zinc-800 leading-snug">{titulo}</p>
                      {e.notas && <p className="text-[12.5px] text-zinc-500 leading-snug">“{e.notas}”</p>}
                      <p className="text-[11.5px] text-zinc-400">{fc(fechaLocal(e.fecha))}{e.quien ? ` · ${e.quien}` : ''}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <button onClick={onPrint} className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-zinc-200 text-[12.5px] text-zinc-600 hover:bg-zinc-50">
          <Printer className="w-3.5 h-3.5" />{o.esGarantia ? 'Etiqueta de garantía' : 'Imprimir orden'}
        </button>
      </div>
    </>
  )
}

function Dato({ t, v, rojo }: { t: string; v: string; rojo?: boolean }) {
  return (
    <div className="bg-zinc-50 rounded-xl px-3 py-2 min-w-0">
      <p className="text-[11px] text-zinc-400">{t}</p>
      <p className={`text-[13.5px] font-semibold truncate tabular-nums ${rojo ? 'text-red-600' : 'text-zinc-900'}`}>{v}</p>
    </div>
  )
}

// ─────────────────────────────────────────
// Modales
// ─────────────────────────────────────────
function Hoja({ titulo, onCerrar, children, pie }: { titulo: string; onCerrar: () => void; children: React.ReactNode; pie: React.ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f)
  }, [onCerrar])
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]" />
      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-2">
          <h2 className="text-[16px] font-semibold text-zinc-900">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-2 space-y-3 overflow-y-auto">{children}</div>
        <div className="px-5 pt-3 flex gap-2 justify-end" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>{pie}</div>
      </div>
    </div>
  )
}
const bSec = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-zinc-200 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50'
const bPri = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B0E14] text-white text-[13px] font-semibold hover:bg-zinc-800 disabled:opacity-40'

function SelectorLada({ lada, setLada, onGuardar }: { lada: string; setLada: (l: string) => void; onGuardar?: (l: string) => void }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
      <p className="text-[12px] text-amber-800 mb-2">Este teléfono no tiene lada registrada. Elija el país; se guardará en la orden y en el expediente.</p>
      <div className="inline-flex bg-white rounded-lg p-[3px] gap-0.5 border border-amber-200">
        {[['52', 'México +52'], ['1', 'EE.UU. +1']].map(([k, t]) => (
          <button key={k} onClick={() => { setLada(k); onGuardar?.(k) }}
            className={`px-3 py-1.5 rounded-md text-[12.5px] font-semibold ${lada === k ? 'bg-[#0B0E14] text-white' : 'text-zinc-600'}`}>{t}</button>
        ))}
      </div>
    </div>
  )
}

function ModalWA({ o, n, total, dias, texto, onCerrar, onEnviado, onOmitir, onGuardarLada }: {
  o: OrdenLab; n: number; total: number; dias: number; texto: string; onCerrar: () => void; onEnviado: () => void; onOmitir: () => void; onGuardarLada: (l: string) => void
}) {
  const [txt, setTxt] = useState(texto)
  const tel = leerTelefono(o.telefono)
  const [lada, setLada] = useState(tel.lada ?? '52')
  const destino = tel.lada === 'otro' ? telefonoTexto(o.telefono) : `+${tel.lada ?? lada} ${telefonoTexto(tel.numero)}`
  return (
    <Hoja titulo={total > 1 ? 'Notificar por WhatsApp' : 'Enviar WhatsApp'} onCerrar={onCerrar}
      pie={<>
        {total > 1 ? <button onClick={onOmitir} className={bSec}>Omitir</button> : <button onClick={onCerrar} className={bSec}>Cancelar</button>}
        <a href={enlaceWhatsApp(o.telefono, txt, lada)} target="_blank" rel="noreferrer" onClick={onEnviado}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F9D55] text-white text-[13px] font-semibold hover:bg-[#1a8a4a]"><Send className="w-4 h-4" />Abrir WhatsApp</a>
      </>}>
      {total > 1 && <p className="text-xs font-semibold text-zinc-400">{n} de {total}</p>}
      <div><p className="text-sm font-semibold text-zinc-900">{o.paciente}</p>
        <p className="text-xs text-zinc-500">{o.folio} · día {dias} de {PLAZO}</p></div>
      <div className="flex items-baseline justify-between gap-3 rounded-xl bg-zinc-50 px-3.5 py-2.5">
        <span className="text-[12px] text-zinc-500">Enviar a</span>
        <span className="text-[15px] font-semibold tabular-nums text-zinc-900">{destino}</span>
      </div>
      {!tel.lada && <SelectorLada lada={lada} setLada={setLada} onGuardar={onGuardarLada} />}
      <textarea value={txt} onChange={e => setTxt(e.target.value)} rows={6}
        className="w-full rounded-xl bg-green-50 border border-green-100 text-green-900 text-[13.5px] leading-relaxed px-3.5 py-3 resize-y focus:outline-none focus:border-green-300" />
    </Hoja>
  )
}

function ModalLlamar({ o, onCerrar, onGuardarLada }: { o: OrdenLab; onCerrar: () => void; onGuardarLada: (l: string) => void }) {
  const tel = leerTelefono(o.telefono)
  const [lada, setLada] = useState(tel.lada ?? '52')
  const [copiado, setCopiado] = useState(false)
  const l = tel.lada ?? lada
  const nacional = telefonoTexto(tel.numero)
  // Desde México a un celular de EE.UU. se marca 001 + número; a México, solo los 10 dígitos.
  const comoMarcar = l === '52' ? tel.numero : l === '1' ? `001 ${nacional}` : `00${tel.numero}`
  const copiar = async () => { try { await navigator.clipboard.writeText(comoMarcar.replace(/\s/g, '')); setCopiado(true); setTimeout(() => setCopiado(false), 1800) } catch { /* noop */ } }
  return (
    <Hoja titulo="Llamar" onCerrar={onCerrar}
      pie={<><button onClick={copiar} className={bSec}><Copy className="w-4 h-4" />{copiado ? 'Copiado' : 'Copiar número'}</button>
        <button onClick={onCerrar} className={bPri}>Listo</button></>}>
      <div><p className="text-sm font-semibold text-zinc-900">{o.paciente}</p><p className="text-xs text-zinc-500">{o.folio} · {o.sucursal}</p></div>
      {tel.valido ? (
        <div className="rounded-2xl bg-zinc-50 border border-zinc-200 px-4 py-5 text-center">
          <p className="text-[12px] font-semibold text-zinc-500">{nombreLada(l)}{l !== 'otro' ? ` · +${l}` : ''}</p>
          <p className="text-[30px] font-bold tracking-tight tabular-nums text-zinc-900 mt-1">{l === 'otro' ? telefonoTexto(o.telefono) : nacional}</p>
          <p className="text-[12px] text-zinc-500 mt-2">Desde un teléfono en México marque: <b className="tabular-nums text-zinc-700">{comoMarcar}</b></p>
        </div>
      ) : <p className="text-[12.5px] rounded-xl px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-700">El teléfono registrado ({o.telefono || 'vacío'}) no es válido. Corríjalo en el expediente del paciente.</p>}
      {tel.valido && !tel.lada && <SelectorLada lada={lada} setLada={setLada} onGuardar={onGuardarLada} />}
      <p className="text-[11.5px] text-zinc-500">Al terminar, registre el resultado del contacto en el resumen.</p>
    </Hoja>
  )
}

function ModalEntrega({ o, rol, ventaId, folioVenta, onCerrar, onAbono, onEntregar }: {
  o: OrdenLab; rol: string; ventaId: string | null; folioVenta: string | null; onCerrar: () => void; onAbono: () => void; onEntregar: () => void
}) {
  const [venta, setVenta] = useState<VentaParaAbono | null>(null)
  const [cargando, setCargando] = useState(true)
  const [forma, setForma] = useState<FormaPagoAbono>('efectivo')
  const [monto, setMonto] = useState('')
  const [tc, setTc] = useState<number | null>(null)
  const [recibido, setRecibido] = useState('')
  const [sucCobro, uiSucCobro] = useSucursalCobro()   // dónde se registra el abono (el admin la elige)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const sinVenta = !ventaId && !folioVenta
  // Revisión de adaptación (seguimiento 1) en la Agenda, a los 30 días (si cae domingo, el lunes)
  const sugerida = (() => { let f = sumarDias(hoyLocal(), 30); if (aFecha(f).getUTCDay() === 0) f = sumarDias(f, 1); return f })()
  const [agendar, setAgendar] = useState(true)
  const [fechaSeg, setFechaSeg] = useState(sugerida)
  const [horaSeg, setHoraSegRaw] = useState('11:00')
  const [errSeg, setErrSeg] = useState('')
  const [ocupadas, setOcupadas] = useState<{ hora: string; duracion: number }[]>([])
  const horaManual = useRef(false)
  const setHoraSeg = (h: string) => { horaManual.current = true; setHoraSegRaw(h) }
  // Citas de ese día en la sucursal: la hora propuesta es el primer espacio libre (desde las 11:00)
  useEffect(() => {
    if (!agendar || !fechaSeg) return
    let vivo = true
    citasDelDia(fechaSeg, o.sucursal).then(cs => {
      if (!vivo) return
      setOcupadas(cs)
      if (!horaManual.current) setHoraSegRaw(primeraHoraLibre(cs))
    })
    return () => { vivo = false }
  }, [agendar, fechaSeg, o.sucursal])
  const choca = agendar && seEmpalma(horaSeg, ocupadas)
  const entregar = async () => {
    if (guardando) return
    setErrSeg('')
    if (agendar) {
      setGuardando(true)
      // Se vuelve a revisar al guardar, por si alguien agendó en ese momento
      const cs = await citasDelDia(fechaSeg, o.sucursal)
      if (seEmpalma(horaSeg, cs)) {
        const libre = primeraHoraLibre(cs, horaSeg)
        setOcupadas(cs); setHoraSegRaw(libre); setGuardando(false)
        setErrSeg(`Ya hay una cita a las ${horaSeg} en ${o.sucursal}. Se propuso las ${libre}; revise y vuelva a confirmar.`)
        return
      }
      const { error } = await createClient().from('citas').insert({
        paciente_id: o.pacienteId || null, paciente_nombre: o.paciente, paciente_telefono: o.telefono || null,
        tipo: 'Revisión', seguimiento: 1, fecha: fechaSeg, hora: horaSeg, duracion: 30,
        sucursal: o.sucursal, notas: `Revisión de adaptación · ${o.folio}`, estado: 'agendada',
      })
      setGuardando(false)
      if (error) { setErrSeg(`No se pudo agendar la revisión: ${error.message}`); return }
    }
    onEntregar()
  }

  const cargar = useCallback(async () => {
    setCargando(true)
    const v = sinVenta ? null : await leerVentaParaAbono(ventaId, folioVenta)
    setVenta(v); setMonto(v && v.saldo > 0 ? String(v.saldo) : ''); setForma('efectivo'); setCargando(false)
  }, [ventaId, folioVenta, sinVenta])
  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t) }, [cargar])

  const elegir = async (f: FormaPagoAbono) => {
    setForma(f); setError(''); setRecibido('')
    if (f === 'usd') {
      let t = tc
      if (!t) {
        try { const r = await fetch('/api/tipo-cambio'); const j = await r.json(); if (r.ok && j?.tipoCambio) { t = Math.round(j.tipoCambio * 100) / 100; setTc(t) } } catch { /* noop */ }
      }
      setMonto(t && venta ? String(Math.round(venta.saldo / t)) : '')
    } else if (venta) setMonto(String(venta.saldo))
  }

  const abonar = async () => {
    if (!venta || guardando) return
    setError(''); setGuardando(true)
    try {
      const u = getUsuarioLocal()
      const rec = parseFloat(recibido) || 0
      const r = await registrarAbonoVenta({
        venta, entrada: parseFloat(monto), forma, tc, sucursalPago: sucCobro ?? getSucursalActual(),
        usuarioNombre: u.nombre ?? '', usuarioId: u.id ?? null,
        recibidoUsd: forma === 'usd' ? rec : undefined,
      })
      if (!r.ok) { setError(r.error); return }
      // Pagó con dólares de más: el cambio sale en pesos del cajón (se anota solo)
      if (forma === 'usd' && tc && rec * tc > r.monto) {
        const e = await registrarCambioEnCaja({ monto: rec * tc - r.monto, sucursal: sucCobro ?? getSucursalActual(), folio: venta.folio })
        if (e) setError(`El abono quedó registrado, pero no se pudo anotar el cambio en caja (${e}). Anótelo a mano.`)
      }
      setRecibido('')
      onAbono()
      await cargar()
    } finally { setGuardando(false) }
  }

  const saldo = venta?.saldo ?? 0
  const entrada = parseFloat(monto) || 0
  const equivale = forma === 'usd' && tc ? montoEnPesos(entrada, 'usd', tc, saldo) : entrada
  const falta = rol === 'administrador' && o.costoLab === 0 && !o.esGarantia
  const puedeEntregar = !cargando && !falta && (sinVenta || (venta !== null && saldo <= 0))

  return (
    <Hoja titulo="Registrar entrega" onCerrar={onCerrar}
      pie={<>
        <button onClick={onCerrar} className={bSec}>Cancelar</button>
        {!cargando && venta && saldo > 0
          ? <button onClick={abonar} disabled={guardando || !sucCobro || !(entrada > 0) || (forma === 'usd' && !tc)} className={bPri}>{guardando ? 'Registrando…' : 'Registrar abono'}</button>
          : <button onClick={entregar} disabled={!puedeEntregar || guardando} className={bPri}><Package className="w-4 h-4" />{guardando ? 'Guardando…' : 'Confirmar entrega'}</button>}
      </>}>
      <div><p className="text-sm font-semibold text-zinc-900">{o.paciente}</p>
        <p className="text-xs text-zinc-500">{o.folio} · {o.tipoMica} · {o.sucursal}{venta ? ` · Venta ${venta.folio}` : ''}</p></div>

      {cargando ? <p className="text-sm text-zinc-400 py-3">Revisando saldo de la venta…</p>
      : falta ? <p className="text-[12.5px] rounded-xl px-3.5 py-2.5 bg-amber-50 border border-amber-200 text-amber-800">Falta registrar el costo del laboratorio antes de entregar.</p>
      : sinVenta ? <>
          <p className="text-[12.5px] rounded-xl px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 text-zinc-600">Esta orden no está ligada a una venta.</p>
          <SeguimientoEntrega agendar={agendar} setAgendar={setAgendar} fecha={fechaSeg} setFecha={f => { horaManual.current = false; setFechaSeg(f) }} hora={horaSeg} setHora={setHoraSeg} err={errSeg} choca={choca} citasDia={ocupadas.length} />
        </>
      : !venta ? <p className="text-[12.5px] rounded-xl px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-700">No se encontró la venta {folioVenta}. Revísela en Ventas antes de entregar.</p>
      : saldo > 0 ? (
        <>
          <p className="text-[12.5px] rounded-xl px-3.5 py-2.5 bg-amber-50 border border-amber-200 text-amber-800">Saldo pendiente de <b>{$$(saldo)}</b>. Para entregar, la venta debe quedar liquidada.</p>
          <div>
            <p className="text-xs font-semibold text-zinc-500 mb-1.5">Forma de pago</p>
            <div className="grid grid-cols-2 gap-1.5">
              {FORMAS_PAGO_ABONO.map(f => (
                <button key={f.key} onClick={() => elegir(f.key)}
                  className={`px-3 py-2 rounded-xl border text-[12.5px] font-semibold text-left transition-colors ${forma === f.key ? 'border-teal-600 bg-teal-50 text-teal-700' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300'}`}>{f.label}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-500 mb-1.5">{forma === 'usd' ? 'Monto en dólares' : 'Monto en pesos'}</p>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-400">{forma === 'usd' ? 'USD $' : '$'}</span>
              <input value={monto} onChange={e => setMonto(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal"
                className={`w-full border border-zinc-200 rounded-xl ${forma === 'usd' ? 'pl-16' : 'pl-7'} pr-3 py-2.5 text-lg font-bold tabular-nums focus:outline-none focus:border-teal-600`} />
            </div>
            {forma === 'usd'
              ? (tc ? <p className="text-[11.5px] text-zinc-500 mt-1.5">Tipo de cambio ${tc.toFixed(2)} · equivale a {$$(equivale)} MXN · para liquidar: USD ${Math.round(saldo / tc)}</p>
                    : <p className="text-[11.5px] text-red-600 mt-1.5">No hay tipo de cambio configurado (Ajustes → Pagos).</p>)
              : <p className="text-[11.5px] text-zinc-500 mt-1.5">Máximo {$$(saldo)}{entrada > 0 && entrada < saldo ? ` · quedará un saldo de ${$$(saldo - entrada)}` : ''}</p>}
            {(forma === 'efectivo' || (forma === 'usd' && tc)) && (
              <RecibidoCambio aCobrarPesos={forma === 'usd' ? equivale : entrada} aCobrarOrigen={entrada} moneda={forma === 'usd' ? 'USD' : 'MXN'} tc={tc}
                recibido={recibido} setRecibido={setRecibido} />
            )}
          </div>
          {uiSucCobro}
          {error && <p className="text-[12.5px] text-red-600">{error}</p>}
        </>
      ) : (
        <>
          <p className="text-[12.5px] rounded-xl px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2"><Check className="w-4 h-4" />Venta liquidada. Puede entregar.</p>
          <SeguimientoEntrega agendar={agendar} setAgendar={setAgendar} fecha={fechaSeg} setFecha={f => { horaManual.current = false; setFechaSeg(f) }} hora={horaSeg} setHora={setHoraSeg} err={errSeg} choca={choca} citasDia={ocupadas.length} />
        </>
      )}
    </Hoja>
  )
}

// ── Citas del día y primer espacio libre (bloques de 30 min, 10:00 a 18:30) ──
async function citasDelDia(fecha: string, sucursal: string) {
  const { data } = await createClient().from('citas').select('hora, duracion, estado')
    .eq('fecha', fecha).eq('sucursal', sucursal).neq('estado', 'cancelada')
  return (data ?? []).map(c => ({ hora: String(c.hora ?? '').slice(0, 5), duracion: Number(c.duracion) || 30 }))
}
const aMin = (h: string) => { const [a, b] = h.split(':').map(Number); return (a || 0) * 60 + (b || 0) }
const aHora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
function seEmpalma(hora: string, citas: { hora: string; duracion: number }[], dur = 30) {
  const ini = aMin(hora), fin = ini + dur
  return citas.some(c => { const ci = aMin(c.hora), cf = ci + c.duracion; return ini < cf && ci < fin })
}
function primeraHoraLibre(citas: { hora: string; duracion: number }[], desde = '11:00') {
  const orden: number[] = []
  for (let m = aMin(desde); m <= aMin('18:30'); m += 30) orden.push(m)
  for (let m = aMin('10:00'); m < aMin(desde); m += 30) orden.push(m)
  const libre = orden.find(m => !seEmpalma(aHora(m), citas))
  return libre != null ? aHora(libre) : desde
}

function SeguimientoEntrega({ agendar, setAgendar, fecha, setFecha, hora, setHora, err, choca, citasDia }: {
  agendar: boolean; setAgendar: (v: boolean) => void; fecha: string; setFecha: (v: string) => void; hora: string; setHora: (v: string) => void; err: string
  choca: boolean; citasDia: number
}) {
  return (
    <div className="rounded-xl border border-zinc-200 px-3.5 py-3">
      <label className="flex items-center gap-2.5 text-[13px] font-semibold text-zinc-800">
        <input type="checkbox" checked={agendar} onChange={e => setAgendar(e.target.checked)} className="w-4 h-4 accent-teal-600" />
        Agendar revisión de adaptación
      </label>
      {agendar && (
        <div className="grid grid-cols-[1fr_110px] gap-2 mt-2.5">
          <input type="date" value={fecha} min={hoyLocal()} onChange={e => setFecha(e.target.value)} className="border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600" />
          <input type="time" value={hora} step={900} onChange={e => setHora(e.target.value)} className="border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600" />
        </div>
      )}
      {agendar && choca && <p className="text-[12px] text-amber-700 mt-1.5">Ya hay una cita a esa hora en esta sucursal. Elija otra hora.</p>}
      <p className="text-[11.5px] text-zinc-500 mt-1.5">
        {agendar ? `Queda en la Agenda y en Seguimiento para confirmarla.${citasDia ? ` Ese día hay ${citasDia} cita${citasDia > 1 ? 's' : ''} en la sucursal; se propone la primera hora libre.` : ''}` : 'No se agendará la revisión.'}
      </p>
      {err && <p className="text-[12px] text-red-600 mt-1">{err}</p>}
    </div>
  )
}

function ModalIncidencia({ o, onCerrar, onReportar }: { o: OrdenLab; onCerrar: () => void; onReportar: (motivo: string) => void }) {
  const M = ['Graduación incorrecta', 'Tratamiento incorrecto', 'Mica rayada o dañada', 'Armazón dañado', 'Medidas o centrado', 'Otro']
  const [mot, setMot] = useState(M[0])
  const [det, setDet] = useState('')
  const ok = mot !== 'Otro' || det.trim().length > 0
  return (
    <Hoja titulo="Reportar incidencia" onCerrar={onCerrar}
      pie={<><button onClick={onCerrar} className={bSec}>Cancelar</button>
        <button disabled={!ok} onClick={() => onReportar(`${mot}${det.trim() ? ` · ${det.trim()}` : ''}`.toUpperCase())}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-white text-red-600 text-[13px] font-semibold hover:bg-red-50 disabled:opacity-40"><AlertTriangle className="w-4 h-4" />Reportar</button></>}>
      <div><p className="text-sm font-semibold text-zinc-900">{o.paciente}</p><p className="text-xs text-zinc-500">{o.folio} · {o.tipoMica}</p></div>
      <div>
        <p className="text-xs font-semibold text-zinc-500 mb-1.5">Motivo</p>
        <div className="grid grid-cols-2 gap-1.5">
          {M.map(m => <button key={m} onClick={() => setMot(m)}
            className={`px-3 py-2 rounded-xl border text-[12.5px] font-semibold text-left ${mot === m ? 'border-red-300 bg-red-50 text-red-700' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300'}`}>{m}</button>)}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-zinc-500 mb-1.5">Detalle{mot === 'Otro' ? '' : ' (opcional)'}</p>
        <textarea value={det} onChange={e => setDet(e.target.value)} rows={2} placeholder="Describa lo que se encontró"
          className="w-full border border-zinc-200 rounded-xl px-3 py-2.5 text-sm resize-y focus:outline-none focus:border-red-300" />
      </div>
      <p className="text-[11.5px] text-zinc-500">Se generará la orden de reposición y Sergio verá el lente para regresarlo al laboratorio.</p>
    </Hoja>
  )
}
