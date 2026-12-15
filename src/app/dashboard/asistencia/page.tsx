'use client'
// Equipo → Asistencia (solo administrador): la semana de cada empleado con sus 4 marcas,
// lo que no cuadra contra su horario y la corrección de marcas con bitácora (la original nunca se pierde).
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, X, AlertTriangle, Pencil, History } from 'lucide-react'
import RequireRol from '@/components/RequireRol'
import { hm, isoAMin } from '@/lib/asistencia/reglas'

type Corr = { campo: string; valor_anterior: string | null; valor_nuevo: string | null; motivo: string; corregido_por_nombre: string | null; created_at: string }
type Dia = { fecha: string; estado: string; incidencia: string | null; festivo: string | null; entrada: string | null; comida_salida: string | null; comida_regreso: string | null; salida: string | null; esperado: { ini: number; fin: number } | null; trabajado: number; avisos: string[]; correcciones: Corr[] }
type Fila = { id: string; nombre: string; apodo: string | null; rol: string; sucursal: string | null; sueldo_diario: number; bajoMinimo: boolean; dias: Dia[]; totalMin: number; retardos: number; faltas: number; extraMin: number; extraDobleMin: number; extraTripleMin: number }
type Datos = { ok: boolean; error?: string; hoy: string; lunes: string; dias: string[]; jornadaSem: number; tope: number; minimo: number; filas: Fila[] }

const DS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const sumar = (f: string, n: number) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const horas = (m: number) => m > 0 && m < 60 ? `${m} min` : `${Math.round(m / 6) / 10} h`
const CAMPO: Record<string, string> = { entrada: 'Entrada', comida_salida: 'Sale a comer', comida_regreso: 'Regresa', salida: 'Salida', incidencia: 'Justificación' }
const ESTADO: Record<string, [string, string]> = {
  trabajado: ['', ''], falta: ['Falta', 'bg-red-50 text-red-700'], descanso: ['Descanso', 'bg-zinc-100 text-zinc-500'], festivo: ['Festivo', 'bg-sky-50 text-sky-700'],
  vacaciones: ['Vacaciones', 'bg-sky-50 text-sky-700'], incidencia: ['Justificado', 'bg-violet-50 text-violet-700'], pendiente: ['', ''], antes_ingreso: ['', ''], sin_horario: ['Sin horario', 'bg-zinc-50 text-zinc-400'],
}

export default function AsistenciaPage() {
  return <RequireRol roles={['administrador']}><Asistencia /></RequireRol>
}

function Asistencia() {
  const [lunes, setLunes] = useState<string | null>(null)
  const [d, setD] = useState<Datos | null>(null)
  const [sel, setSel] = useState<{ f: Fila; dia: Dia } | null>(null)
  const cargar = useCallback(async () => {
    const j = await fetch(`/api/asistencia${lunes ? `?lunes=${lunes}` : ''}`).then(r => r.json()).catch(() => ({ ok: false, error: 'Sin conexión' }))
    setD(j)
    if (j.ok && !lunes) setLunes(j.lunes)
  }, [lunes])
  useEffect(() => { cargar() }, [cargar])

  if (!d) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d.ok) return <p className="m-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{d.error}</p>
  const tit = `${Number(d.dias[0].slice(8))} ${MESES[Number(d.dias[0].slice(5, 7)) - 1]} – ${Number(d.dias[6].slice(8))} ${MESES[Number(d.dias[6].slice(5, 7)) - 1]} ${d.dias[6].slice(0, 4)}`
  const bajos = d.filas.filter(f => f.bajoMinimo)

  return (
    <div className="max-w-[1240px] mx-auto pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight leading-tight">Asistencia</h1>
          <div className="flex items-center gap-1 text-[14px] text-zinc-500 mt-0.5">
            <button onClick={() => setLunes(sumar(d.lunes, -7))} aria-label="Semana anterior" className="w-7 h-7 rounded-lg hover:bg-zinc-200/60 flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button>
            <span>Semana {tit}</span>
            <button onClick={() => setLunes(sumar(d.lunes, 7))} aria-label="Semana siguiente" className="w-7 h-7 rounded-lg hover:bg-zinc-200/60 flex items-center justify-center"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
        <p className="text-[12.5px] text-zinc-400">Jornada {d.jornadaSem / 60} h · extra al doble hasta {d.tope / 60} h, luego al triple · tolerancia 10 min</p>
      </div>

      {bajos.length > 0 && (
        <div className="mt-4 flex gap-2.5 px-4 py-3 rounded-2xl bg-red-50 text-red-800 text-[13.5px]">
          <AlertTriangle className="w-4 h-4 flex-none mt-0.5" />
          <span>Sueldo diario abajo del salario mínimo de la zona fronteriza (${d.minimo.toFixed(2)}): {bajos.map(f => `${f.apodo || f.nombre.split(' ')[0]} ($${f.sueldo_diario})`).join(', ')}. Ajústalo en Empleados.</span>
        </div>
      )}

      <div className="mt-4 bg-white rounded-[22px] border border-[#EDEDEA] overflow-x-auto">
        <table className="w-full min-w-[980px] text-[12.5px]">
          <thead>
            <tr className="text-zinc-400 text-[11.5px]">
              <th className="text-left font-medium px-4 py-3 w-[170px]">Empleado</th>
              {d.dias.map((f, i) => <th key={f} className={`font-medium px-1.5 py-3 ${f === d.hoy ? 'text-zinc-900' : ''}`}>{DS[i]} {Number(f.slice(8))}</th>)}
              <th className="font-medium px-3 py-3 text-right">Semana</th>
            </tr>
          </thead>
          <tbody>
            {d.filas.map(f => (
              <tr key={f.id} className="border-t border-[#F3F3F1] align-top">
                <td className="px-4 py-3">
                  <p className="text-[14px] font-semibold">{f.apodo || f.nombre.split(' ')[0]}</p>
                  <p className="text-[11.5px] text-zinc-400">{f.sucursal && f.sucursal !== 'Todas' ? f.sucursal : f.rol}</p>
                </td>
                {f.dias.map(dia => {
                  const [et, cls] = ESTADO[dia.estado] ?? ['', '']
                  const malo = dia.avisos.length > 0
                  return (
                    <td key={dia.fecha} className="px-1 py-2">
                      <button onClick={() => setSel({ f, dia })} className={`w-full min-h-[62px] rounded-xl px-2 py-1.5 text-left border transition hover:border-zinc-400 ${malo ? 'border-amber-300 bg-amber-50/50' : 'border-transparent bg-[#FAFAF9]'}`}>
                        {dia.entrada ? <>
                          <span className="block font-semibold tabular-nums">{hm(isoAMin(dia.entrada))}–{hm(isoAMin(dia.salida))}</span>
                          <span className="block text-[11px] text-zinc-400">{dia.trabajado ? horas(dia.trabajado) : 'en turno'}{dia.comida_salida ? ' · comió' : ''}</span>
                          {malo && <span className="block text-[11px] text-amber-700 truncate">{dia.avisos[0]}{dia.avisos.length > 1 ? ` +${dia.avisos.length - 1}` : ''}</span>}
                        </> : et ? <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}`}>{et}</span> : <span className="text-zinc-300">—</span>}
                        {dia.correcciones.length > 0 && <span className="block text-[10.5px] text-violet-600 mt-0.5">Corregido</span>}
                      </button>
                    </td>
                  )
                })}
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  <p className={`font-semibold ${f.totalMin > d.jornadaSem ? 'text-amber-700' : ''}`}>{horas(f.totalMin)}<span className="text-zinc-300 font-normal"> / {d.jornadaSem / 60}</span></p>
                  {f.extraMin > 0 && <p className="text-[11px] text-amber-700">Extra {horas(f.extraDobleMin)} doble{f.extraTripleMin ? ` + ${horas(f.extraTripleMin)} triple` : ''}</p>}
                  {(f.retardos > 0 || f.faltas > 0) && <p className="text-[11px] text-red-600">{f.retardos ? `${f.retardos} retardo${f.retardos > 1 ? 's' : ''}` : ''}{f.retardos && f.faltas ? ' · ' : ''}{f.faltas ? `${f.faltas} falta${f.faltas > 1 ? 's' : ''}` : ''}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-zinc-400 mt-3">Las marcas las pone el sistema con su propia hora. Toca un día para ver el detalle o corregir una marca; la marca original queda guardada en la bitácora.</p>

      {sel && <Detalle sel={sel} cerrar={() => setSel(null)} listo={async () => { setSel(null); await cargar() }} />}
    </div>
  )
}

function Detalle({ sel, cerrar, listo }: { sel: { f: Fila; dia: Dia }; cerrar: () => void; listo: () => Promise<void> }) {
  const { f, dia } = sel
  const [edit, setEdit] = useState<string | null>(null)
  const [hora, setHora] = useState(''), [motivo, setMotivo] = useState('')
  const [g, setG] = useState(false), [err, setErr] = useState('')
  const fechaTxt = new Date(dia.fecha + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
  const marcas: [string, string | null][] = [['entrada', dia.entrada], ['comida_salida', dia.comida_salida], ['comida_regreso', dia.comida_regreso], ['salida', dia.salida]]
  const abrir = (campo: string, actual: string | null) => { setEdit(campo); setHora(campo === 'incidencia' ? (actual ?? '') : actual ? hm(isoAMin(actual)) : ''); setMotivo(''); setErr('') }
  const guardar = async () => {
    setG(true); setErr('')
    try {
      const r = await fetch('/api/asistencia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario_id: f.id, fecha: dia.fecha, campo: edit, hora, motivo }) })
      const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error')
      await listo()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); setG(false) }
  }
  const valorTxt = (campo: string, v: string | null) => v == null ? 'vacío' : campo === 'incidencia' ? v : hm(isoAMin(v))
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={cerrar} className="absolute inset-0 bg-black/30" />
      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[92dvh] overflow-y-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <button onClick={cerrar} aria-label="Cerrar" className="absolute right-4 top-4 text-zinc-400"><X className="w-5 h-5" /></button>
        <p className="text-[12.5px] text-zinc-400 capitalize">{fechaTxt}{dia.festivo ? ` · ${dia.festivo}` : ''}</p>
        <p className="text-[19px] font-bold">{f.apodo || f.nombre}</p>
        <p className="text-[12.5px] text-zinc-500">{dia.esperado ? `Horario esperado ${hm(dia.esperado.ini)} a ${hm(dia.esperado.fin)}` : 'Sin horario esperado ese día'}{dia.trabajado ? ` · trabajó ${horas(dia.trabajado)}` : ''}</p>

        <div className="mt-3 divide-y divide-[#F3F3F1]">
          {marcas.map(([c, v]) => (
            <div key={c} className="flex items-center justify-between py-2.5">
              <span className="text-[14px] text-zinc-600">{CAMPO[c]}</span>
              <span className="flex items-center gap-2"><b className={`text-[15px] tabular-nums ${v ? '' : 'text-zinc-300'}`}>{hm(isoAMin(v))}</b>
                <button onClick={() => abrir(c, v)} aria-label={`Corregir ${CAMPO[c]}`} className="w-8 h-8 rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 flex items-center justify-center"><Pencil className="w-3.5 h-3.5" /></button></span>
            </div>
          ))}
          {!dia.entrada && (
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[14px] text-zinc-600">Justificación del día</span>
              <span className="flex items-center gap-2"><b className="text-[14px]">{dia.incidencia ?? <span className="text-zinc-300">—</span>}</b>
                <button onClick={() => abrir('incidencia', dia.incidencia)} aria-label="Justificar" className="w-8 h-8 rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 flex items-center justify-center"><Pencil className="w-3.5 h-3.5" /></button></span>
            </div>
          )}
        </div>

        {dia.avisos.length > 0 && <div className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900 space-y-0.5">{dia.avisos.map(a => <p key={a}>{a}</p>)}</div>}

        {edit && (
          <div className="mt-4 rounded-2xl border border-zinc-200 p-4">
            <p className="text-[13.5px] font-semibold">Corregir {CAMPO[edit].toLowerCase()}</p>
            {edit === 'incidencia'
              ? <div className="flex flex-wrap gap-1.5 mt-2">{['Permiso con goce', 'Permiso sin goce', 'Incapacidad', 'Falta justificada', ''].map(o => (
                  <button key={o || 'quitar'} onClick={() => setHora(o)} className={`px-3 py-1.5 rounded-full text-[12.5px] border ${hora === o ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-200 text-zinc-600'}`}>{o || 'Quitar'}</button>))}</div>
              : <div className="flex items-center gap-2 mt-2">
                  <input type="time" value={hora} onChange={e => setHora(e.target.value)} className="px-3 py-2 rounded-xl border border-zinc-200 text-[15px]" />
                  <button onClick={() => setHora('')} className="text-[12.5px] text-zinc-500 underline">Dejar vacía</button>
                </div>}
            <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={2} placeholder="Motivo (obligatorio): olvidó checar al salir, se fue la luz…" className="w-full mt-3 px-3 py-2 rounded-xl border border-zinc-200 text-[14px] resize-none" />
            {err && <p className="text-[13px] text-red-600 mt-1">{err}</p>}
            <div className="flex gap-2 mt-2">
              <button onClick={() => setEdit(null)} className="px-4 py-2.5 rounded-xl text-[13.5px] text-zinc-500">Cancelar</button>
              <button disabled={g || motivo.trim().length < 3} onClick={guardar} className="flex-1 py-2.5 rounded-xl bg-zinc-900 text-white text-[14px] font-bold disabled:opacity-30">{g ? 'Guardando…' : 'Guardar corrección'}</button>
            </div>
          </div>
        )}

        {dia.correcciones.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide flex items-center gap-1.5"><History className="w-3.5 h-3.5" />Bitácora</p>
            {dia.correcciones.map((c, i) => (
              <p key={i} className="text-[12.5px] text-zinc-600 py-1.5 border-t border-[#F3F3F1] first-of-type:border-0">
                {CAMPO[c.campo]}: {valorTxt(c.campo, c.valor_anterior)} → <b>{valorTxt(c.campo, c.valor_nuevo)}</b> · {c.motivo}
                <span className="block text-[11px] text-zinc-400">{c.corregido_por_nombre?.split(' ')[0]} · {new Date(c.created_at).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
