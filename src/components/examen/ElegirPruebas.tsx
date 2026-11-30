'use client'
// Boceto 3 · Pruebas de la consulta: rutina general (se adapta a la edad) + agregar extras
import { useState } from 'react'
import { PRUEBAS, PRUEBA, CATEGORIAS, ordenar, sugeridas, EDAD_PRESBICIA } from '@/lib/examen/catalogo'
import type { PruebasEstado } from '@/lib/examen/tipos'
import { Search, Plus, X, ChevronRight } from 'lucide-react'

// Hoja para agregar una prueba (en la compu y en el celular, también a media consulta)
export function AgregarPrueba({ yaEstan, sintomas, antecedentes, onAgregar, onCerrar, celular }: {
  yaEstan: string[]; sintomas: string[]; antecedentes: string[]
  onAgregar: (id: string) => void; onCerrar: () => void; celular?: boolean
}) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string | null>(null)
  const sug = sugeridas(sintomas, antecedentes).filter(id => !yaEstan.includes(id))
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const resultados = q.trim()
    ? PRUEBAS.filter(p => !yaEstan.includes(p.id) && (norm(p.nombre).includes(norm(q)) || norm(p.categoria).includes(norm(q))))
    : cat ? PRUEBAS.filter(p => p.categoria === cat && !yaEstan.includes(p.id)) : []

  const Fila = ({ id }: { id: string }) => (
    <button type="button" onClick={() => onAgregar(id)} className="w-full flex items-center gap-3 py-3 border-t border-zinc-100 text-left">
      <div className="flex-1"><p className="text-[14.5px] text-zinc-900">{PRUEBA[id].nombre}</p><p className="text-[12px] text-zinc-500">{PRUEBA[id].categoria} · {PRUEBA[id].minutos} min</p></div>
      <Plus className="w-5 h-5 text-[#0D9488]" />
    </button>
  )

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
      <button aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-black/35" />
      <div className={`relative w-full ${celular ? '' : 'sm:max-w-lg sm:rounded-2xl'} bg-white rounded-t-3xl max-h-[85dvh] flex flex-col`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="px-5 pt-4 pb-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[17px] font-semibold">Agregar prueba</h3>
            <button onClick={onCerrar} aria-label="Cerrar" className="p-1 text-zinc-400"><X className="w-5 h-5" /></button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar: Maddox, PPC, fondo de ojo…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-zinc-100 text-[15px] focus:outline-none" />
          </div>
        </div>
        <div className="overflow-y-auto px-5 pb-5">
          {q.trim() || cat ? (
            <>
              {cat && !q.trim() && <button onClick={() => setCat(null)} className="text-[13px] text-[#0D9488] py-2">‹ Todas las categorías</button>}
              {resultados.length ? resultados.map(p => <Fila key={p.id} id={p.id} />) : <p className="text-[13px] text-zinc-500 py-4">No hay pruebas con ese nombre.</p>}
            </>
          ) : (
            <>
              {sug.length > 0 && <>
                <p className="text-[11px] uppercase tracking-wider text-zinc-500 mt-2">Sugeridas por la anamnesis</p>
                {sug.map(id => <Fila key={id} id={id} />)}
              </>}
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 mt-4">Por categoría</p>
              {CATEGORIAS.map(c => {
                const n = PRUEBAS.filter(p => p.categoria === c && !yaEstan.includes(p.id)).length
                if (!n) return null
                return (
                  <button key={c} type="button" onClick={() => setCat(c)} className="w-full flex items-center justify-between py-3 border-t border-zinc-100 text-[14.5px]">
                    <span>{c}</span><span className="flex items-center gap-1 text-zinc-400 text-[13px]">{n}<ChevronRight className="w-4 h-4" /></span>
                  </button>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export function ElegirPruebas({ p, onChange, edad, sintomas, antecedentes }: {
  p: PruebasEstado; onChange: (p: PruebasEstado) => void; edad: number | null; sintomas: string[]; antecedentes: string[]
}) {
  const [agregar, setAgregar] = useState(false)
  const activas = p.orden.filter(id => p.estado[id] !== 'omitida')
  const minutos = activas.reduce((s, id) => s + (PRUEBA[id]?.minutos ?? 0), 0)
  const alternar = (id: string) => onChange({ ...p, estado: { ...p.estado, [id]: p.estado[id] === 'omitida' ? 'pendiente' : 'omitida' } })
  const quitar = (id: string) => {
    const { [id]: _e, ...estado } = p.estado; void _e
    onChange({ ...p, orden: p.orden.filter(x => x !== id), estado })
  }
  const agregarId = (id: string) => { onChange({ ...p, orden: ordenar([...p.orden, id]), estado: { ...p.estado, [id]: 'pendiente' } }); setAgregar(false) }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[14px] font-semibold text-zinc-900">Rutina general</h3>
        {edad != null && <span className="text-[12px] text-zinc-500">{edad >= EDAD_PRESBICIA ? '40 años o más: incluye agudeza cercana y adición' : 'Menor de 40: sin agudeza cercana'}</span>}
      </div>
      <div className="bg-white border border-zinc-200 rounded-2xl divide-y divide-zinc-100">
        {p.orden.map((id, i) => {
          const pr = PRUEBA[id]; if (!pr) return null
          const off = p.estado[id] === 'omitida'
          const extra = !['av', 'avc', 'lenso', 'auto', 'subj', 'add', 'dom', 'pup', 'dp'].includes(id)
          return (
            <div key={id} className="flex items-center gap-3 px-4 py-3">
              <span className={`w-6 h-6 rounded-full text-[11.5px] font-semibold flex items-center justify-center flex-none ${off ? 'bg-zinc-100 text-zinc-400' : 'bg-teal-50 text-[#0D9488]'}`}>{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className={`text-[14px] ${off ? 'text-zinc-400 line-through' : 'text-zinc-900'}`}>{pr.nombre}
                  {extra && <span className="ml-2 text-[10.5px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 no-underline">extra</span>}</p>
                {id === 'subj' && <p className="text-[12px] text-zinc-500">RX final</p>}
              </div>
              <span className="text-[12px] text-zinc-400">{pr.minutos}′</span>
              {extra ? (
                <button onClick={() => quitar(id)} aria-label="Quitar" className="p-1 text-zinc-400 hover:text-red-600"><X className="w-4 h-4" /></button>
              ) : (
                <button onClick={() => alternar(id)} aria-label={off ? 'Activar' : 'Omitir'}
                  className={`w-10 h-6 rounded-full relative transition-colors flex-none ${off ? 'bg-zinc-300' : 'bg-[#0D9488]'}`}>
                  <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${off ? 'right-[18px]' : 'right-0.5'}`} />
                </button>
              )}
            </div>
          )
        })}
      </div>
      <button type="button" onClick={() => setAgregar(true)}
        className="w-full mt-3 py-3 rounded-2xl border border-dashed border-teal-300 text-[#0D9488] text-[14px] font-medium flex items-center justify-center gap-1.5">
        <Plus className="w-4 h-4" /> Agregar pruebas (córnea, binocular, sensorial, salud ocular…)
      </button>
      <p className="text-[12.5px] text-zinc-500 mt-3">{activas.length} pruebas · ≈ {minutos} min · las apagadas se guardan como omitidas</p>
      {agregar && <AgregarPrueba yaEstan={p.orden} sintomas={sintomas} antecedentes={antecedentes} onAgregar={agregarId} onCerrar={() => setAgregar(false)} />}
    </div>
  )
}
