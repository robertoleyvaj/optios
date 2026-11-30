'use client'
// Boceto 4 · Anamnesis (motivo, sintomatología, antecedentes, hábitos visuales, observaciones)
import type { Anamnesis } from '@/lib/examen/tipos'
import {
  MOTIVOS, SINTOMAS_VISUALES, SINTOMAS_OCULARES, SINTOMAS_ALARMA, ANT_OCULARES, ANT_PERSONALES, ANT_FAMILIARES,
  RANGOS_PANTALLAS, RANGOS_AIRE, ACTIVIDADES, NEGADOS, NINGUNO,
} from '@/lib/examen/tipos'
import { ClipboardList, Eye, History, Activity, StickyNote, AlertTriangle, Monitor, Sun, Car, Laptop, BookOpen, SunMedium, Dumbbell, Cigarette, Copy } from 'lucide-react'

const ICONOS: Record<string, React.ElementType> = {
  'Conducción nocturna': Car, 'Trabajo en computadora': Laptop, 'Lectura prolongada': BookOpen,
  'Exposición solar': SunMedium, 'Deporte': Dumbbell, 'Tabaquismo': Cigarette,
}

function Chip({ t, on, onClick, alarma }: { t: string; on: boolean; onClick: () => void; alarma?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-[13px] border transition-colors ${on
        ? (alarma ? 'bg-red-50 border-red-300 text-red-700 font-semibold' : 'bg-teal-50 border-teal-300 text-[#0D9488] font-semibold')
        : (alarma ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-zinc-300 text-zinc-600 hover:bg-zinc-50')}`}>{t}</button>
  )
}

function Tarjeta({ icon: Icon, titulo, children }: { icon: React.ElementType; titulo: string; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-zinc-200 rounded-2xl p-4">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-zinc-900 mb-3"><Icon className="w-[18px] h-[18px] text-[#0D9488]" />{titulo}</h3>
      {children}
    </section>
  )
}

const Sub = ({ children, rojo }: { children: React.ReactNode; rojo?: boolean }) =>
  <p className={`text-[11px] uppercase tracking-wider mt-3 mb-1.5 first:mt-0 ${rojo ? 'text-red-600 flex items-center gap-1' : 'text-zinc-500'}`}>{children}</p>

export function AnamnesisForm({ a, onChange, onCopiarAnterior }: {
  a: Anamnesis; onChange: (a: Anamnesis) => void; onCopiarAnterior?: () => void
}) {
  // Alterna un valor en una lista; "Negados"/"Asintomático" es excluyente con el resto
  const toggle = (k: keyof Anamnesis, v: string, excl: string) => {
    const arr = (a[k] as string[]) || []
    let n = arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]
    if (v === excl && n.includes(excl)) n = [excl]
    else n = n.filter(x => x !== excl)
    onChange({ ...a, [k]: n })
  }
  const lista = (k: keyof Anamnesis, items: string[], excl: string, alarma?: boolean) => (
    <div className="flex flex-wrap gap-1.5">
      {items.map(t => <Chip key={t} t={t} alarma={alarma} on={((a[k] as string[]) || []).includes(t)} onClick={() => toggle(k, t, excl)} />)}
    </div>
  )
  const rango = (k: 'pantallas' | 'aireLibre', ops: string[], icon: React.ElementType, titulo: string) => {
    const Icon = icon
    return (
      <div className="border border-zinc-200 rounded-xl p-3 bg-zinc-50/50">
        <p className="flex items-center gap-2 text-[13px] text-zinc-700 mb-2"><Icon className="w-[18px] h-[18px] text-zinc-400" />{titulo}</p>
        <div className="grid grid-cols-4 border border-zinc-300 rounded-lg overflow-hidden text-[12.5px] bg-white">
          {ops.map(o => (
            <button key={o} type="button" onClick={() => onChange({ ...a, [k]: a[k] === o ? '' : o })}
              className={`py-1.5 transition-colors ${a[k] === o ? 'bg-[#0D9488] text-white font-semibold' : 'text-zinc-600 hover:bg-zinc-50'}`}>{o}</button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {onCopiarAnterior && (
        <div className="flex justify-end">
          <button type="button" onClick={onCopiarAnterior} className="flex items-center gap-1.5 text-[13px] px-3 py-2 rounded-xl border border-zinc-300 text-zinc-700 hover:bg-zinc-50">
            <Copy className="w-4 h-4" /> Copiar de la consulta anterior
          </button>
        </div>
      )}

      <Tarjeta icon={ClipboardList} titulo="Motivo de consulta">
        <div className="flex flex-wrap gap-1.5">
          {MOTIVOS.map(t => <Chip key={t} t={t} on={a.motivos.includes(t)} onClick={() => onChange({ ...a, motivos: a.motivos.includes(t) ? a.motivos.filter(x => x !== t) : [...a.motivos, t] })} />)}
        </div>
      </Tarjeta>

      <Tarjeta icon={Eye} titulo="Sintomatología">
        <Sub>Visuales</Sub>{lista('sintomas', SINTOMAS_VISUALES, NINGUNO)}
        <Sub>Oculares y generales</Sub>{lista('sintomas', SINTOMAS_OCULARES, NINGUNO)}
        <Sub rojo><AlertTriangle className="w-3.5 h-3.5" /> Signos de alarma · sugieren referir</Sub>
        <div className="flex flex-wrap gap-1.5">
          {SINTOMAS_ALARMA.map(t => <Chip key={t} t={t} alarma on={a.sintomas.includes(t)} onClick={() => toggle('sintomas', t, NINGUNO)} />)}
          <Chip t={NINGUNO} on={a.sintomas.includes(NINGUNO)} onClick={() => toggle('sintomas', NINGUNO, NINGUNO)} />
        </div>
      </Tarjeta>

      <Tarjeta icon={History} titulo="Antecedentes">
        <Sub>Oculares</Sub>
        <div className="flex flex-wrap gap-1.5 items-center">
          {[...ANT_OCULARES, NEGADOS].map(t => <Chip key={t} t={t} on={a.antOculares.includes(t)} onClick={() => toggle('antOculares', t, NEGADOS)} />)}
          {a.antOculares.includes('Usuario de lentes') && (
            <input value={a.usaLentesDesde} onChange={e => onChange({ ...a, usaLentesDesde: e.target.value })} placeholder="¿Desde cuándo? (año)"
              className="px-3 py-1.5 rounded-full border border-teal-300 text-[13px] w-44 focus:outline-none" />
          )}
        </div>
        <Sub>Personales patológicos</Sub>{lista('antPersonales', [...ANT_PERSONALES, NEGADOS], NEGADOS)}
        <Sub>Heredofamiliares</Sub>{lista('antFamiliares', [...ANT_FAMILIARES, NEGADOS], NEGADOS)}
      </Tarjeta>

      <Tarjeta icon={Activity} titulo="Hábitos visuales">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {rango('pantallas', RANGOS_PANTALLAS, Monitor, 'Uso de pantallas al día')}
          {rango('aireLibre', RANGOS_AIRE, Sun, 'Tiempo al aire libre')}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-2.5">
          {ACTIVIDADES.map(t => {
            const Icon = ICONOS[t]; const on = a.actividades.includes(t)
            return (
              <button key={t} type="button" onClick={() => onChange({ ...a, actividades: on ? a.actividades.filter(x => x !== t) : [...a.actividades, t] })}
                className={`flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl border text-[12px] text-center transition-colors ${on ? 'bg-teal-50 border-teal-300 text-[#0D9488] font-semibold' : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'}`}>
                <Icon className="w-5 h-5" />{t}
              </button>
            )
          })}
        </div>
      </Tarjeta>

      <Tarjeta icon={StickyNote} titulo="Observaciones">
        <textarea value={a.observaciones} onChange={e => onChange({ ...a, observaciones: e.target.value })} rows={3}
          placeholder="Detalles del motivo o de los síntomas (cuándo, desde hace cuánto, qué ojo…)"
          className="w-full px-3 py-2.5 text-[14px] border border-zinc-300 rounded-xl focus:outline-none focus:border-[#0D9488] resize-none" />
      </Tarjeta>
    </div>
  )
}
