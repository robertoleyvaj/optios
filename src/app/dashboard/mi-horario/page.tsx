'use client'
// Mi horario — lo que ve cada empleada en su celular: hoy paso a paso, confirmar lectura y su semana.
// Por ahora solo el administrador entra (vista previa "Ver como"); las demás lo verán cuando se publique.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Loader2, Check, ArrowLeft } from 'lucide-react'
import RequireRol from '@/components/RequireRol'
import { COLOR, CORTO, DIAS_CORTOS, MESES, hhmm, minutosDia, diaSemana, type Bloque } from '@/lib/horarios/reglas'

type Persona = { id: string; nombre: string; iniciales: string; puesto: string; cuenta_jornada: boolean }
type Mio = { personal_id: string; fecha: string; tipo: Bloque['tipo']; sucursal: string | null; inicio: number; fin: number; motivo: string | null }
type Otro = { nombre?: string; iniciales?: string; fecha: string; sucursal: string; inicio: number; fin: number }
type Datos = { ok: boolean; error?: string; sinHorario?: boolean; hoy: string; yo?: Persona; jornada: number; esAdmin: boolean; personal: Persona[]; periodo?: { inicio: string; fin: string; estado: string }; anterior: string | null; siguiente: string | null; mios: Mio[]; otros: Otro[]; dias: string[] }

const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const hTxt = (m: number) => `${Math.round(m / 60 * 100) / 100} h`
const comoBloques = (l: Mio[]) => l.map((b, i) => ({ ...b, id: String(i) })) as Bloque[]

export default function MiHorarioPage() {
  return <RequireRol roles={['administrador']}><MiHorario /></RequireRol>
}

function MiHorario() {
  const [d, setD] = useState<Datos | null>(null)
  const [quien, setQuien] = useState<string | null>(null)
  const [inicio, setInicio] = useState<string | null>(null)
  const [sem, setSem] = useState(0)
  const [leido, setLeido] = useState<Record<string, boolean>>({})   // vista previa: la confirmación real llega al publicar

  const cargar = useCallback(async () => {
    const q = new URLSearchParams(); if (quien) q.set('personal_id', quien); if (inicio) q.set('inicio', inicio)
    const j = await fetch(`/api/horarios/mio?${q}`).then(r => r.json()).catch(() => ({ ok: false, error: 'Sin conexión' }))
    setD(j)
    if (j.ok && j.dias) setSem(j.dias.indexOf(j.hoy) >= 7 ? 1 : 0)
  }, [quien, inicio])
  useEffect(() => { cargar() }, [cargar])

  if (!d) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d.ok) return <p className="m-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{d.error}</p>

  const yo = d.yo
  const dias = d.dias ?? []
  const hoy = dias.includes(d.hoy) ? d.hoy : dias[0]
  const semana = dias.slice(sem * 7, sem * 7 + 7)
  const del = (f: string) => (d.mios ?? []).filter(b => b.fecha === f)
  const turnos = (f: string) => del(f).filter(b => b.tipo === 'turno').sort((a, b) => a.inicio - b.inicio)
  const minDia = (f: string) => minutosDia(comoBloques(del(f)))
  const totSem = semana.reduce((t, f) => t + minDia(f), 0)
  const clave = `${yo?.id}${d.periodo?.inicio}${sem}`

  return (
    <div className="max-w-md mx-auto pb-24">
      {d.esAdmin && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <Link href="/dashboard/horarios" className="inline-flex items-center gap-1 text-[13px] text-zinc-500 hover:text-zinc-900"><ArrowLeft className="w-4 h-4" />Armar horarios</Link>
            <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">Vista previa · solo tú</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="text-[12.5px] text-zinc-400 self-center mr-1">Ver como:</span>
            {d.personal.map(p => <button key={p.id} onClick={() => setQuien(p.id)} className={`px-3 py-1 rounded-full text-[12.5px] border ${yo?.id === p.id ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white border-zinc-200 text-zinc-600'}`}>{p.nombre}</button>)}
          </div>
        </div>
      )}

      <p className="text-[13.5px] text-zinc-500">Hola, {yo?.nombre ?? ''}</p>
      <h1 className="text-[28px] font-bold tracking-tight leading-tight">Mi horario</h1>

      {d.sinHorario || !d.periodo ? (
        <div className="mt-5 bg-white rounded-[22px] border border-[#EDEDEA] p-6 text-center">
          <p className="text-[15px] font-semibold">Todavía no hay horario</p>
          <p className="text-[13.5px] text-zinc-500 mt-1">Cuando se publique tu catorcena, aquí la vas a ver.</p>
        </div>
      ) : <>
        {/* Hoy */}
        <Hoy f={hoy} mios={del(hoy)} t={turnos(hoy)} otros={(d.otros ?? []).filter(o => o.fecha === hoy)} esHoy={hoy === d.hoy} min={minDia(hoy)} />

        {/* Confirmar lectura */}
        {leido[clave]
          ? <div className="mt-3 flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 text-emerald-800 text-[13.5px] font-semibold"><Check className="w-4 h-4" />Confirmaste tu horario de esta semana</div>
          : <div className="mt-3 flex items-center gap-3 px-4 py-3.5 rounded-[18px] bg-zinc-900 text-white">
              <p className="flex-1 text-[13.5px] leading-snug">Tu horario de la semana ya está listo. Revísalo y confirma.</p>
              <button onClick={() => setLeido({ ...leido, [clave]: true })} className="px-3.5 py-2 rounded-xl bg-white text-zinc-900 text-[13.5px] font-bold whitespace-nowrap">Ya lo leí</button>
            </div>}

        {/* Semana */}
        <div className="flex items-center justify-between mt-6 mb-1">
          <button onClick={() => sem === 1 ? setSem(0) : d.anterior && (setInicio(d.anterior), setSem(1))} disabled={sem === 0 && !d.anterior} aria-label="Semana anterior" className="w-8 h-8 rounded-[10px] bg-white border border-[#EDEDEA] flex items-center justify-center text-zinc-500 disabled:opacity-30"><ChevronLeft className="w-4 h-4" /></button>
          <h2 className="text-[17px] font-semibold">Semana {Number(semana[0].slice(8))}–{Number(semana[6].slice(8))} {MESES[Number(semana[6].slice(5, 7)) - 1].slice(0, 3)}</h2>
          <button onClick={() => sem === 0 ? setSem(1) : d.siguiente && (setInicio(d.siguiente), setSem(0))} disabled={sem === 1 && !d.siguiente} aria-label="Semana siguiente" className="w-8 h-8 rounded-[10px] bg-white border border-[#EDEDEA] flex items-center justify-center text-zinc-500 disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="bg-white rounded-[22px] border border-[#EDEDEA] px-4 py-1.5 mt-2">
          {semana.map((f, i) => {
            const t = turnos(f), libre = del(f).find(b => b.tipo === 'descanso' || b.tipo === 'ausencia'), c = del(f).filter(b => b.tipo === 'comida')
            const sucs = [...new Set(t.map(x => x.sucursal!))]
            return (
              <div key={f} className="grid grid-cols-[46px_1fr_auto] gap-3 items-center py-3 border-t border-[#F3F3F1] first:border-0">
                <div className="text-center">
                  <span className="block text-[11px] text-zinc-400">{DIAS_CORTOS[i]}</span>
                  {f === d.hoy ? <span className="inline-block w-9 h-9 leading-9 rounded-xl bg-zinc-900 text-white text-[16px] font-bold">{Number(f.slice(8))}</span> : <span className="block text-[20px] font-bold leading-tight">{Number(f.slice(8))}</span>}
                </div>
                <div className="min-w-0">
                  {libre ? <p className="text-[14px] font-semibold text-zinc-400">{libre.tipo === 'descanso' ? 'Descanso' : libre.motivo || 'Ausencia'}</p>
                    : !t.length ? <p className="text-[14px] font-semibold text-zinc-300">Libre</p>
                    : <>
                      <p className="flex flex-wrap items-center gap-x-1.5 text-[14px] font-semibold">{sucs.map((s, k) => <span key={s} className="inline-flex items-center gap-1.5">{k > 0 && <span className="text-zinc-300 font-normal">→</span>}<span className="w-2 h-2 rounded-full" style={{ background: COLOR[s] }} />{sucs.length > 1 ? CORTO[s] : s}</span>)}</p>
                      <p className="text-[12.5px] text-zinc-400 mt-0.5">{hhmm(t[0].inicio)} – {hhmm(t[t.length - 1].fin)}{c.length ? ` · comida ${hhmm(c[0].inicio)}` : ''}</p>
                    </>}
                </div>
                <span className="text-[13px] font-semibold text-zinc-500">{t.length ? hTxt(minDia(f)) : ''}</span>
              </div>
            )
          })}
        </div>
        {yo?.cuenta_jornada && (
          <div className="bg-white rounded-[22px] border border-[#EDEDEA] p-4 mt-3">
            <div className="flex justify-between items-baseline"><span className="text-[13.5px] text-zinc-500">Total de la semana</span><span className="text-[20px] font-bold">{hTxt(totSem)}<span className="text-[13px] text-zinc-400 font-medium"> / {d.jornada} h</span></span></div>
            <div className="h-[5px] rounded-full bg-[#F0F0EE] mt-2 overflow-hidden"><div className="h-full rounded-full bg-[#1D9E75]" style={{ width: `${Math.min(100, totSem / (d.jornada * 60) * 100)}%` }} /></div>
          </div>
        )}
      </>}
    </div>
  )
}

// Hoy paso a paso: sucursal, comida, traslado, sucursal…
function Hoy({ f, mios, t, otros, esHoy, min }: { f: string; mios: Mio[]; t: Mio[]; otros: Otro[]; esHoy: boolean; min: number }) {
  const et = `${esHoy ? 'Hoy · ' : ''}${DIAS_LARGOS[diaSemana(f) - 1]} ${Number(f.slice(8))}`
  const libre = mios.find(b => b.tipo === 'descanso' || b.tipo === 'ausencia')
  const caja = 'mt-4 bg-white rounded-[22px] border border-[#EDEDEA] p-5'
  if (libre) return <div className={caja}><p className="text-[12px] font-semibold tracking-wide uppercase text-zinc-400">{et}</p><p className="text-[30px] font-bold tracking-tight mt-1">{libre.tipo === 'descanso' ? 'Descansas' : libre.motivo || 'Ausencia'}</p>{libre.tipo === 'descanso' && <p className="text-[13.5px] text-zinc-500">Disfruta tu día.</p>}</div>
  if (!t.length) return <div className={caja}><p className="text-[12px] font-semibold tracking-wide uppercase text-zinc-400">{et}</p><p className="text-[30px] font-bold tracking-tight mt-1">Sin turno</p></div>
  const comidas = mios.filter(b => b.tipo === 'comida')
  const pasos: { k: 's' | 'c' | 't'; s?: string; a: number; b: number }[] = []
  t.forEach((x, i) => {
    if (i && t[i - 1].sucursal !== x.sucursal) pasos.push({ k: 't', s: x.sucursal!, a: t[i - 1].fin, b: x.inicio })
    let ini = x.inicio
    for (const c of comidas.filter(c => c.inicio >= x.inicio && c.fin <= x.fin)) { if (c.inicio > ini) pasos.push({ k: 's', s: x.sucursal!, a: ini, b: c.inicio }); pasos.push({ k: 'c', a: c.inicio, b: c.fin }); ini = c.fin }
    if (x.fin > ini) pasos.push({ k: 's', s: x.sucursal!, a: ini, b: x.fin })
  })
  const sucs = [...new Set(t.map(x => x.sucursal))]
  const coinciden = [...new Map(otros.filter(o => t.some(m => m.sucursal === o.sucursal && m.inicio < o.fin && m.fin > o.inicio)).map(o => [o.nombre, o])).values()]
  return (
    <div className={caja}>
      <p className="text-[12px] font-semibold tracking-wide uppercase text-zinc-400">{et}</p>
      <p className="text-[30px] font-bold tracking-tight mt-1 leading-tight">{hhmm(t[0].inicio)} – {hhmm(t[t.length - 1].fin)}</p>
      <p className="text-[13.5px] text-zinc-500">{sucs.length === 1 ? sucs[0] : 'Varias sucursales'} · {hTxt(min)}</p>
      <div className="mt-3">
        {pasos.map((x, i) => (
          <div key={i} className="grid grid-cols-[48px_14px_1fr] gap-2.5 items-start py-1.5">
            <span className="text-[13px] text-zinc-400 text-right">{hhmm(x.a)}</span>
            <span className="w-2 h-2 rounded-full mt-1.5 ml-[3px]" style={{ background: x.k === 's' ? COLOR[x.s!] : x.k === 'c' ? '#E9B44C' : '#C9C9C4' }} />
            <span><span className={`block text-[14.5px] ${x.k === 's' ? 'font-semibold' : 'text-zinc-500'}`}>{x.k === 's' ? x.s : x.k === 'c' ? 'Comida' : `Traslado a ${x.s}`}</span><span className="block text-[12.5px] text-zinc-400">hasta las {hhmm(x.b)}</span></span>
          </div>
        ))}
      </div>
      {coinciden.length > 0 && (
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#F3F3F1] text-[13px] text-zinc-600">
          <span className="flex">{coinciden.map(o => <span key={o.nombre} className="w-7 h-7 -mr-1.5 rounded-full bg-[#F0F0EE] border-2 border-white text-[10.5px] font-bold text-zinc-500 flex items-center justify-center">{o.iniciales}</span>)}</span>
          <span className="ml-2">Hoy coincides con {coinciden.map(o => o.nombre).join(', ').replace(/, ([^,]*)$/, ' y $1')}</span>
        </div>
      )}
    </div>
  )
}
