'use client'
// Agenda + Seguimiento: el recorrido de la cita, el "¿Qué pasó?", el mini test de seguimiento y la vista del mes.
import { useState } from 'react'
import { CalendarCheck, UserCheck, DoorOpen, CalendarClock, XCircle, Stethoscope, Eye, ShoppingBag, CheckCircle2, RotateCcw, X, Loader2, ShieldCheck } from 'lucide-react'

export type EstadoCitaS = 'agendada' | 'confirmada' | 'atendida' | 'cancelada' | 'no_asistio' | 'llego' | 'en_consulta' | 'en_espera'
type CitaS = { id: string; pacienteId: string | null; paciente: string; tipo: string; seguimiento: number | null; fecha: string; hora: string; sucursal: string; estado: EstadoCitaS }

const PASOS: [EstadoCitaS, string][] = [['agendada', 'Agendada'], ['confirmada', 'Confirmada'], ['llego', 'Llegó'], ['en_consulta', 'En consulta'], ['atendida', 'Atendida']]
const orden = (e: EstadoCitaS) => e === 'en_espera' ? 2 : PASOS.findIndex(p => p[0] === e)

export function Recorrido({ estado }: { estado: EstadoCitaS }) {
  const i = orden(estado)
  if (i < 0) return null
  return (
    <div className="grid grid-cols-5 gap-1 my-3">
      {PASOS.map(([k, t], n) => (
        <span key={k} className={`text-center text-[10.5px] font-semibold py-1.5 rounded-lg leading-tight ${n < i ? 'bg-emerald-50 text-emerald-700' : n === i ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-400'}`}>{t}</span>
      ))}
    </div>
  )
}

function Op({ Icono, t, s, onClick, fuerte, rojo }: { Icono: React.ElementType; t: string; s?: string; onClick: () => void; fuerte?: boolean; rojo?: boolean }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 text-left px-3 py-2.5 rounded-xl border mt-1.5 hover:bg-zinc-50 ${fuerte ? 'border-zinc-900' : 'border-zinc-200'}`}>
      <span className={`w-7 h-7 flex-none rounded-full flex items-center justify-center ${rojo ? 'bg-red-50 text-red-600' : 'bg-zinc-100 text-zinc-600'}`}><Icono className="w-3.5 h-3.5" /></span>
      <span className="min-w-0"><span className={`block text-[13px] font-semibold ${rojo ? 'text-red-600' : 'text-zinc-800'}`}>{t}</span>{s && <span className="block text-[11px] text-zinc-400">{s}</span>}</span>
    </button>
  )
}

// "¿Qué pasó?" según el momento de la cita
export function QuePaso({ c, cambiar, editar, irExamen, irVenta, abrirMiniTest }: {
  c: CitaS; cambiar: (e: EstadoCitaS) => void; editar: () => void; irExamen: () => void; irVenta: () => void; abrirMiniTest: () => void
}) {
  const esSeg = c.tipo === 'Revisión'
  const t = 'text-[10px] font-bold text-zinc-400 uppercase tracking-wide mt-1 mb-0.5'
  if (c.estado === 'agendada' || c.estado === 'confirmada') return (
    <div>
      <p className={t}>¿Qué pasó?</p>
      {c.estado === 'agendada' && <Op Icono={CalendarCheck} t="Confirmó" s="Por llamada o WhatsApp" onClick={() => cambiar('confirmada')} />}
      <Op Icono={UserCheck} t="Llegó" s="El paciente ya está aquí" onClick={() => cambiar('llego')} fuerte />
      <Op Icono={DoorOpen} t="No llegó" s="Pasa a Seguimiento para llamarle" onClick={() => cambiar('no_asistio')} />
      <div className="grid grid-cols-2 gap-1.5">
        <Op Icono={CalendarClock} t="Cambiar día" onClick={editar} />
        <Op Icono={XCircle} t="Cancelar" onClick={() => cambiar('cancelada')} rojo />
      </div>
    </div>
  )
  if (c.estado === 'llego' || c.estado === 'en_espera') return (
    <div>
      <p className={t}>¿Qué le vas a hacer?</p>
      {esSeg && <Op Icono={Stethoscope} t={`Revisión de seguimiento${c.seguimiento ? ' ' + c.seguimiento : ''}`} s="Mini test de 1 a 2 minutos" onClick={abrirMiniTest} fuerte />}
      <Op Icono={Eye} t="Examen de la vista" s="Abre el examen con el paciente cargado" onClick={irExamen} fuerte={!esSeg} />
      {!esSeg && <Op Icono={Stethoscope} t="Revisión de seguimiento" s="Mini test" onClick={abrirMiniTest} />}
      <Op Icono={ShoppingBag} t="Venta" s="Abre una venta con el paciente" onClick={irVenta} />
      <Op Icono={RotateCcw} t="Regresar" s="Se marcó por error" onClick={() => cambiar('confirmada')} />
    </div>
  )
  if (c.estado === 'en_consulta') return (
    <div>
      <p className="text-[12.5px] text-zinc-500 mt-1">En consulta. Al guardar el examen, el mini test o la venta, márcala como atendida.</p>
      <Op Icono={CheckCircle2} t="Marcar atendida" onClick={() => cambiar('atendida')} fuerte />
    </div>
  )
  return (
    <div>
      <p className="text-[12.5px] text-zinc-500 mt-1">{c.estado === 'atendida' ? 'Cita atendida.' : c.estado === 'no_asistio' ? 'No llegó. Ya aparece en Seguimiento para llamarle y reagendar.' : 'Cita cancelada. También se quitó de Seguimiento.'}</p>
      <Op Icono={RotateCcw} t="Deshacer" s="Regresar a agendada" onClick={() => cambiar('agendada')} />
    </div>
  )
}

// ── Mini test de la revisión de seguimiento ──────────────────────
const LEJOS = ['20/20', '20/25', '20/30', '20/40', '20/50+']
const CERCA = ['J1', 'J2', 'J3', 'J4+']
const PREG: [string, string, 'si' | 'no' | null][] = [
  ['bien', '¿Los siente bien?', 'no'],
  ['dolor', '¿Dolor de cabeza, mareo o ardor?', 'si'],
  ['borroso', '¿Ve borroso de lejos o de cerca?', 'si'],
  ['armazon', '¿Hubo que ajustar el armazón?', null],
]
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const sumarMeses = (f: string, n: number) => { const d = new Date(f + 'T12:00:00'); d.setMonth(d.getMonth() + n); return d.toLocaleDateString('en-CA') }

export function MiniTest({ c, cerrar, listo, irExamen }: { c: CitaS; cerrar: () => void; listo: (siguiente: { fecha: string; seguimiento: number } | null) => Promise<void>; irExamen: () => void }) {
  const [av, setAv] = useState<Record<string, string>>({})
  const [r, setR] = useState<Record<string, 'si' | 'no'>>({})
  const [paso, setPaso] = useState<'test' | 'fin'>('test')
  const [g, setG] = useState(false), [err, setErr] = useState('')
  const n = c.seguimiento ?? 1
  const malAV = ['20/40', '20/50+'].includes(av.od) || ['20/40', '20/50+'].includes(av.oi) || av.cerca === 'J4+'
  const molestias = PREG.some(([k, , mal]) => mal && r[k] === mal)
  const sugiereExamen = malAV || molestias
  // Siguiente revisión: 1 → a los 3 meses de la entrega (≈ 2 meses después), 2 → a los 6 meses (≈ 3 después). Después de la 3 sigue la anual.
  const sig = n < 3 ? { seguimiento: n + 1, fecha: sumarMeses(c.fecha, n === 1 ? 2 : 3) } : null
  const guardar = async (resultado: 'bien' | 'examen' | 'garantia') => {
    setG(true); setErr('')
    try {
      const res = await fetch('/api/seguimiento/paciente', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        paciente_id: c.pacienteId, cita_id: c.id, seguimiento: c.seguimiento, av_od: av.od, av_oi: av.oi, av_cerca: av.cerca, respuestas: r, resultado, sucursal: c.sucursal }) })
      const j = await res.json(); if (!j.ok) throw new Error(j.error || 'Error')
      if (resultado === 'examen') return irExamen()
      if (resultado === 'garantia') { window.location.href = c.pacienteId ? `/dashboard/expedientes?id=${c.pacienteId}` : '/dashboard/expedientes'; return }
      setPaso('fin'); setG(false)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }
  const chip = (on: boolean) => `px-2.5 py-1.5 rounded-lg border text-[12.5px] ${on ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-200 text-zinc-600 bg-white'}`
  const fFecha = (f: string) => { const d = new Date(f + 'T12:00:00'); return `${d.getDate()} de ${MESES[d.getMonth()]}` }
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={cerrar} className="absolute inset-0 bg-black/30" />
      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[92dvh] overflow-y-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <button onClick={cerrar} aria-label="Cerrar" className="absolute right-4 top-4 text-zinc-400"><X className="w-5 h-5" /></button>
        <p className="text-[12px] text-zinc-400">Revisión de seguimiento {n}</p>
        <p className="text-[19px] font-bold pr-8">{c.paciente}</p>
        {paso === 'test' ? <>
          <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide mt-4 mb-1">1 · Agudeza visual con sus lentes</p>
          {[['od', 'OD lejos', LEJOS], ['oi', 'OI lejos', LEJOS], ['cerca', 'Cerca', CERCA]].map(([k, l, ops]) => (
            <div key={k as string} className="grid grid-cols-[64px_1fr] gap-2 items-center mt-2">
              <span className="text-[12.5px] text-zinc-500 font-medium">{l as string}</span>
              <div className="flex flex-wrap gap-1">{(ops as string[]).map(v => <button key={v} onClick={() => setAv({ ...av, [k as string]: v })} className={chip(av[k as string] === v)}>{v}</button>)}</div>
            </div>
          ))}
          <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide mt-5 mb-1">2 · Preguntas</p>
          {PREG.map(([k, q, mal]) => (
            <div key={k} className="flex items-center justify-between gap-3 py-2.5 border-t border-zinc-100 first-of-type:border-0">
              <span className="text-[14px]">{q}</span>
              <span className="inline-flex bg-zinc-100 rounded-lg p-0.5 flex-none">{(['si', 'no'] as const).map(x => (
                <button key={x} onClick={() => setR({ ...r, [k]: x })} className={`px-3 py-1 rounded-md text-[12.5px] ${r[k] === x ? (mal === x ? 'bg-red-50 text-red-700 font-semibold' : 'bg-white font-semibold shadow-sm') : 'text-zinc-500'}`}>{x === 'si' ? 'Sí' : 'No'}</button>
              ))}</span>
            </div>
          ))}
          <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide mt-5 mb-1">3 · Resultado</p>
          {sugiereExamen ? <>
            <div className="rounded-2xl bg-amber-50 text-amber-900 px-4 py-3 text-[13.5px] leading-snug">
              <b>Conviene hacerle examen.</b> {malAV ? 'Su visión con los lentes salió baja. ' : ''}{molestias ? 'Reporta molestias.' : ''} Si cambia la graduación, queda como consulta nueva en su expediente.
            </div>
            <button disabled={g} onClick={() => guardar('examen')} className="w-full mt-3 py-3 rounded-2xl bg-zinc-900 text-white text-[14.5px] font-bold disabled:opacity-40">Hacer examen ahora</button>
            <button disabled={g} onClick={() => guardar('garantia')} className="w-full mt-2 py-2.5 rounded-2xl border border-zinc-200 text-[14px] font-semibold flex items-center justify-center gap-2"><ShieldCheck className="w-4 h-4" />Es garantía</button>
            <button disabled={g} onClick={() => guardar('bien')} className="w-full mt-2 py-2.5 rounded-2xl text-[13.5px] text-zinc-500">Guardar así, sin examen</button>
          </> : <>
            <div className="rounded-2xl bg-emerald-50 text-emerald-900 px-4 py-3 text-[13.5px]"><b>Todo bien.</b> Se guarda en su historial como revisión de seguimiento {n}.</div>
            <button disabled={g || !av.od || !av.oi} onClick={() => guardar('bien')} className="w-full mt-3 py-3 rounded-2xl bg-zinc-900 text-white text-[14.5px] font-bold disabled:opacity-30">{g ? 'Guardando…' : 'Guardar'}</button>
            {(!av.od || !av.oi) && <p className="text-[12px] text-zinc-400 mt-1.5 text-center">Anota la agudeza de los dos ojos para guardar.</p>}
          </>}
        </> : <>
          <div className="text-center py-3"><CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" /><p className="text-[17px] font-bold mt-2">Revisión guardada</p><p className="text-[13px] text-zinc-500">La cita queda atendida en la Agenda y en Seguimiento.</p></div>
          {sig ? <>
            <div className="rounded-2xl bg-zinc-50 px-4 py-3 text-[13.5px]"><b>¿Le agendamos su seguimiento {sig.seguimiento}?</b><br /><span className="text-zinc-500">Alrededor del {fFecha(sig.fecha)}, a la misma hora. Se le llama la semana de su cita para confirmar.</span></div>
            <button disabled={g} onClick={async () => { setG(true); await listo(sig) }} className="w-full mt-3 py-3 rounded-2xl bg-zinc-900 text-white text-[14.5px] font-bold disabled:opacity-40">{g ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : `Sí, agendar para el ${fFecha(sig.fecha)}`}</button>
            <button disabled={g} onClick={() => listo(null)} className="w-full mt-2 py-2.5 rounded-2xl border border-zinc-200 text-[14px] font-semibold">Ahora no</button>
          </> : <>
            <p className="text-[13px] text-zinc-500 text-center">Su siguiente contacto es la revisión anual; le aparecerá solo en Seguimiento.</p>
            <button onClick={() => listo(null)} className="w-full mt-3 py-3 rounded-2xl bg-zinc-900 text-white text-[14.5px] font-bold">Listo</button>
          </>}
        </>}
        {err && <p className="text-[13px] text-red-600 mt-2">{err}</p>}
      </div>
    </div>
  )
}

// ── Vista del mes ────────────────────────────────────────────────
export function VistaMes({ mes, citas, hoy, colorTipo, onDia }: { mes: Date; citas: { fecha: string; tipo: string; estado: string }[]; hoy: string; colorTipo: (t: string) => string; onDia: (d: Date) => void }) {
  const y = mes.getFullYear(), m = mes.getMonth()
  const primer = (new Date(y, m, 1).getDay() + 6) % 7, dias = new Date(y, m + 1, 0).getDate()
  const ds = (d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return (
    <div className="p-3 md:p-5">
      <div className="grid grid-cols-7 gap-1.5 mb-1.5">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => <div key={d} className="text-center text-[11px] font-semibold text-zinc-400">{d}</div>)}</div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: primer }).map((_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: dias }).map((_, i) => {
          const f = ds(i + 1), cs = citas.filter(c => c.fecha === f && c.estado !== 'cancelada')
          return (
            <button key={f} onClick={() => onDia(new Date(f + 'T12:00:00'))} className={`min-h-[76px] rounded-xl border text-left p-2 hover:border-zinc-400 transition ${f === hoy ? 'border-teal-500 bg-teal-50/40' : 'border-zinc-200 bg-white'}`}>
              <span className={`text-[13px] font-bold ${f === hoy ? 'text-teal-700' : 'text-zinc-700'}`}>{i + 1}</span>
              {cs.length > 0 && <>
                <div className="flex flex-wrap gap-0.5 mt-1.5">{cs.slice(0, 8).map((c, k) => <span key={k} className="w-2 h-2 rounded-full" style={{ background: colorTipo(c.tipo) }} />)}</div>
                <span className="block text-[11px] text-zinc-500 mt-1">{cs.length} cita{cs.length > 1 ? 's' : ''}</span>
              </>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
