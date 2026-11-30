'use client'
// Captura de cada prueba. La misma pieza sirve en el celular (modo 'rueda', una prueba por pantalla)
// y en la compu (modo 'teclado', todas en una sola pantalla).
import { useState } from 'react'
import { CampoGrad, type ModoCampo } from './CampoGrad'
import { PRUEBA } from '@/lib/examen/catalogo'
import { AV_DENOM, avTexto, num, addSugerida, mmADioptrias, fmtD, type UnidadAV } from '@/lib/examen/calculos'

type D = Record<string, unknown>
type OjoD = { esfera?: string; cilindro?: string; eje?: string }

export type Ctx = { edad: number | null; auto?: D; unidadAV: UnidadAV; cilPos: boolean }

const s = (v: unknown) => (v == null ? '' : String(v))
const ojo = (v: unknown): OjoD => (v && typeof v === 'object' ? v as OjoD : {})

function Seg<T extends string>({ opciones, valor, onChange, grande }: { opciones: [T, string][]; valor: T | ''; onChange: (v: T) => void; grande?: boolean }) {
  return (
    <div className={`grid bg-zinc-100 rounded-xl p-[3px]`} style={{ gridTemplateColumns: `repeat(${opciones.length}, 1fr)` }}>
      {opciones.map(([k, t]) => (
        <button key={k} type="button" onClick={() => onChange(k)}
          className={`rounded-[9px] ${grande ? 'py-2.5 text-[15px]' : 'py-1.5 text-[13px]'} transition-colors ${valor === k ? 'bg-white text-zinc-900 font-semibold shadow-sm' : 'text-zinc-500'}`}>{t}</button>
      ))}
    </div>
  )
}

function Grande({ opciones, valor, onChange, alerta }: { opciones: [string, string][]; valor: string; onChange: (v: string) => void; alerta?: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {opciones.map(([k, t]) => (
        <button key={k} type="button" onClick={() => onChange(k)}
          className={`rounded-2xl py-4 text-[15px] active:scale-[.97] transition ${valor === k ? (k === alerta ? 'bg-red-600 text-white font-semibold' : 'bg-[#0D9488] text-white font-semibold') : 'bg-zinc-100 text-zinc-700'}`}>{t}</button>
      ))}
    </div>
  )
}

function Chips({ opciones, valor, onChange }: { opciones: string[]; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map(o => (
        <button key={o} type="button" onClick={() => onChange(valor === o ? '' : o)}
          className={`px-3 py-1.5 rounded-full text-[13px] transition-colors ${valor === o ? 'bg-teal-50 text-[#0D9488] font-semibold ring-1 ring-teal-200' : 'bg-zinc-100 text-zinc-600'}`}>{o}</button>
      ))}
    </div>
  )
}

// Tabla OD / OI de esfera, cilindro, eje
export function TablaRx({ d, onChange, modo, cilPos, conAV, unidadAV }: {
  d: D; onChange: (d: D) => void; modo: ModoCampo; cilPos: boolean; conAV?: boolean; unidadAV?: UnidadAV
}) {
  const set = (lado: 'od' | 'oi', k: keyof OjoD, v: string) => {
    const o = { ...ojo(d[lado]), [k]: v }
    if (k === 'cilindro' && !num(v)) o.eje = ''          // sin cilindro no hay eje
    onChange({ ...d, [lado]: o })
  }
  const sinCil = (lado: 'od' | 'oi') => !num(ojo(d[lado]).cilindro)
  const cols = conAV && modo === 'teclado' ? 'grid-cols-[30px_1fr_1fr_1fr_1fr]' : 'grid-cols-[30px_1fr_1fr_1fr]'
  return (
    <div>
      <div className={`grid ${cols} gap-1.5 text-[11.5px] text-zinc-500 text-center mb-1`}>
        <span /><span>Esfera</span><span>Cilindro</span><span>Eje</span>{conAV && modo === 'teclado' && <span>AV</span>}
      </div>
      {(['od', 'oi'] as const).map(l => (
        <div key={l} className={`grid ${cols} gap-1.5 items-center mb-1.5`}>
          <b className="text-sm text-zinc-800">{l.toUpperCase()}</b>
          <CampoGrad modo={modo} tipo="esf" valor={s(ojo(d[l]).esfera)} onChange={v => set(l, 'esfera', v)} titulo={`${l.toUpperCase()} · Esfera`} />
          <CampoGrad modo={modo} tipo="cil" cilPos={cilPos} valor={s(ojo(d[l]).cilindro)} onChange={v => set(l, 'cilindro', v)} titulo={`${l.toUpperCase()} · Cilindro`} />
          {sinCil(l)
            ? <span className={`w-full text-center text-zinc-300 ${modo === 'rueda' ? 'py-4 text-[17px] rounded-2xl bg-zinc-50' : 'py-2 text-sm rounded-lg border border-dashed border-zinc-200'}`} title="Sin cilindro no lleva eje">—</span>
            : <CampoGrad modo={modo} tipo="eje" valor={s(ojo(d[l]).eje)} onChange={v => set(l, 'eje', v)} titulo={`${l.toUpperCase()} · Eje`} />}
          {conAV && modo === 'teclado' && (
            <select value={s(d[`av_${l}`])} onChange={e => onChange({ ...d, [`av_${l}`]: e.target.value })}
              className="w-full px-1 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
              <option value="">—</option>
              {AV_DENOM.map(x => <option key={x} value={`20/${x}`}>{avTexto(`20/${x}`, unidadAV ?? 'snellen')}</option>)}
            </select>
          )}
        </div>
      ))}
    </div>
  )
}

// Selector de agudeza: botones (celular) o select (compu)
function SelAV({ valor, onChange, unidad, modo }: { valor: string; onChange: (v: string) => void; unidad: UnidadAV; modo: ModoCampo }) {
  if (modo === 'teclado') return (
    <select value={valor} onChange={e => onChange(e.target.value)} className="w-full px-1 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
      <option value="">—</option>
      {AV_DENOM.map(x => <option key={x} value={`20/${x}`}>{avTexto(`20/${x}`, unidad)}</option>)}
    </select>
  )
  return null
}

const NOMBRE_OJO: Record<string, string> = { od: 'Ojo derecho', oi: 'Ojo izquierdo', ao: 'Ambos ojos' }

function AVCelular({ d, onChange, unidad, conLentes, ojos, distancia }: { d: D; onChange: (d: D) => void; unidad: UnidadAV; conLentes: boolean; ojos: ('od' | 'oi' | 'ao')[]; distancia: string }) {
  const grupo = conLentes ? 'cc' : 'sc'
  const g = (d[grupo] as D) || {}
  const actual = (s(d._ojo) || 'od') as 'od' | 'oi' | 'ao'
  const [recien, setRecien] = useState<string | null>(null)
  const tocar = (v: string) => {
    onChange({ ...d, [grupo]: { ...g, [actual]: v } })
    setRecien(actual)
    // Pausa corta para que se vea qué se marcó antes de pasar al otro ojo
    const sig = actual === 'od' ? 'oi' : actual === 'oi' && ojos.includes('ao') ? 'ao' : null
    if (sig) setTimeout(() => { onChange({ ...d, [grupo]: { ...g, [actual]: v }, _ojo: sig }); setRecien(null) }, 550)
    else setTimeout(() => setRecien(null), 550)
  }
  return (
    <div className="space-y-3">
      {/* Qué se está midiendo, bien grande */}
      <div className={`rounded-2xl px-4 py-3 transition-colors ${actual === 'od' ? 'bg-sky-50 ring-1 ring-sky-200' : actual === 'oi' ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-teal-50 ring-1 ring-teal-200'}`}>
        <p className="text-[12px] uppercase tracking-wider text-zinc-500">{distancia} · {conLentes ? 'Con sus lentes' : 'Sin lentes'}</p>
        <p className={`text-[22px] font-semibold leading-tight ${actual === 'od' ? 'text-sky-800' : actual === 'oi' ? 'text-amber-800' : 'text-teal-800'}`}>{NOMBRE_OJO[actual]} <span className="text-[15px] font-medium opacity-60">({actual.toUpperCase()})</span></p>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {AV_DENOM.map(x => {
          const v = `20/${x}`
          const on = s(g[actual]) === v
          return <button key={x} type="button" onClick={() => tocar(v)}
            className={`py-3.5 rounded-xl text-[16px] tabular-nums active:scale-95 transition ${on ? 'bg-[#0B0E14] text-white font-semibold' : 'bg-zinc-100 text-zinc-800'}`}>{avTexto(v, unidad)}</button>
        })}
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${ojos.length}, 1fr)` }}>
        {ojos.map(o => (
          <button key={o} type="button" onClick={() => onChange({ ...d, _ojo: o })}
            className={`rounded-xl py-2 text-center transition ${actual === o ? 'bg-white ring-2 ring-[#0B0E14]' : 'bg-zinc-100'} ${recien === o ? 'scale-105' : ''}`}>
            <span className="block text-[11.5px] text-zinc-500">{o.toUpperCase()}</span>
            <b className="block text-[16px] text-zinc-900 font-semibold tabular-nums">{avTexto(s(g[o]), unidad)}</b>
          </button>
        ))}
      </div>
    </div>
  )
}

export function CapturaPrueba({ id, datos, onChange, modo, ctx }: {
  id: string; datos: D | undefined; onChange: (d: D) => void; modo: ModoCampo; ctx: Ctx
}) {
  const p = PRUEBA[id]
  const d: D = datos || {}
  const cel = modo === 'rueda'
  if (!p) return null
  const lbl = 'text-[12px] text-zinc-500 mb-1.5'

  switch (p.tipo) {
    case 'av': {
      if (cel) return (
        <div className="space-y-2.5">
          <Seg grande opciones={[['sc', 'Sin lentes'], ['cc', 'Con sus lentes']]} valor={(s(d._grupo) || 'sc') as 'sc' | 'cc'} onChange={v => onChange({ ...d, _grupo: v, _ojo: 'od' })} />
          <AVCelular d={d} onChange={onChange} unidad={ctx.unidadAV} conLentes={s(d._grupo) === 'cc'} ojos={['od', 'oi', 'ao']} distancia="Lejos" />
        </div>
      )
      return (
        <div className="grid grid-cols-[110px_1fr_1fr_1fr] gap-1.5 items-center text-sm">
          <span /><span className="text-center text-[11.5px] text-zinc-500">OD</span><span className="text-center text-[11.5px] text-zinc-500">OI</span><span className="text-center text-[11.5px] text-zinc-500">AO</span>
          {(['sc', 'cc'] as const).map(g => (
            <div key={g} className="contents">
              <span className="text-zinc-600 text-[13px]">{g === 'sc' ? 'Sin lentes' : 'Con sus lentes'}</span>
              {(['od', 'oi', 'ao'] as const).map(o => (
                <SelAV key={o} modo="teclado" unidad={ctx.unidadAV} valor={s(((d[g] as D) || {})[o])}
                  onChange={v => onChange({ ...d, [g]: { ...((d[g] as D) || {}), [o]: v } })} />
              ))}
            </div>
          ))}
        </div>
      )
    }

    case 'avc': {
      if (cel) return <AVCelular d={d} onChange={onChange} unidad={ctx.unidadAV} conLentes={false} ojos={['od', 'oi', 'ao']} distancia="Cerca" />
      return (
        <div className="grid grid-cols-3 gap-1.5">
          {(['od', 'oi', 'ao'] as const).map(o => (
            <label key={o} className="text-[11.5px] text-zinc-500 text-center">{o.toUpperCase()}
              <SelAV modo="teclado" unidad={ctx.unidadAV} valor={s(((d.sc as D) || {})[o])} onChange={v => onChange({ ...d, sc: { ...((d.sc as D) || {}), [o]: v } })} />
            </label>
          ))}
        </div>
      )
    }

    case 'lenso': {
      const trae = d.trae !== false
      const tipo = s(d.tipo)
      return (
        <div className="space-y-3">
          <Grande opciones={[['si', 'Trae lentes'], ['no', 'No trae']]} valor={trae ? 'si' : 'no'} onChange={v => onChange({ ...d, trae: v === 'si' })} />
          {trae && <>
            <div><p className={lbl}>Tipo de lente</p><Chips opciones={['Monofocal', 'Bifocal', 'Progresivo', 'Ocupacional']} valor={tipo} onChange={v => onChange({ ...d, tipo: v })} /></div>
            <TablaRx d={d} onChange={onChange} modo={modo} cilPos={ctx.cilPos} />
            {tipo && tipo !== 'Monofocal' && (
              <div className="grid grid-cols-[30px_1fr] gap-1.5 items-center"><b className="text-[12px]">ADD</b>
                <CampoGrad modo={modo} tipo="add" valor={s(d.add)} onChange={v => onChange({ ...d, add: v })} titulo="Adición de sus lentes" />
              </div>
            )}
            <div><p className={lbl}>Antigüedad de sus lentes</p><Chips opciones={['<1 año', '1–2 años', '2–3 años', '+3 años']} valor={s(d.antiguedad)} onChange={v => onChange({ ...d, antiguedad: v })} /></div>
          </>}
        </div>
      )
    }

    case 'auto': {
      const conK = !!d.k
      return (
        <div className="space-y-3">
          <TablaRx d={d} onChange={onChange} modo={modo} cilPos={ctx.cilPos} />
          <button type="button" onClick={() => onChange({ ...d, k: !conK })}
            className="w-full flex items-center justify-between py-2.5 border-t border-zinc-100 text-[14px]">
            <span>Queratometría</span>
            <span className={`w-11 h-6 rounded-full relative transition-colors ${conK ? 'bg-[#0D9488]' : 'bg-zinc-300'}`}>
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${conK ? 'right-0.5' : 'right-[22px]'}`} />
            </span>
          </button>
          {conK && <Kera d={d} onChange={onChange} modo={modo} />}
        </div>
      )
    }

    case 'quer': return <Kera d={d} onChange={onChange} modo={modo} />

    case 'subj': {
      // Precarga con el autorrefractómetro la primera vez
      const vacio = !ojo(d.od).esfera && !ojo(d.oi).esfera
      const a = ctx.auto || {}
      const puedeCargar = vacio && (ojo(a.od).esfera || ojo(a.oi).esfera)
      const sug = addSugerida(ctx.edad)
      const atajo = 'flex-1 py-2.5 rounded-xl border border-zinc-300 bg-white text-[13.5px] font-medium text-zinc-800 active:scale-[.97] transition'
      return (
        <div className="space-y-3">
          {puedeCargar && (
            <button type="button" onClick={() => onChange({ ...d, od: { ...ojo(a.od) }, oi: { ...ojo(a.oi) } })}
              className="w-full py-3 rounded-xl bg-teal-50 text-[#0D9488] text-[14px] font-semibold ring-1 ring-teal-200">Usar lo del autorrefractómetro</button>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => onChange({ ...d, oi: { ...ojo(d.od) } })} className={atajo}>Copiar OD → OI</button>
            <button type="button" onClick={() => onChange({ ...d, od: { ...ojo(d.od), cilindro: '', eje: '' }, oi: { ...ojo(d.oi), cilindro: '', eje: '' } })} className={atajo}>Sin cilindro</button>
          </div>
          <TablaRx d={d} onChange={onChange} modo={modo} cilPos={ctx.cilPos} conAV unidadAV={ctx.unidadAV} />
          {cel && (
            <div>
              <p className={lbl}>AV con esta graduación</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['od', 'oi'] as const).map(o => (
                  <select key={o} value={s(d[`av_${o}`])} onChange={e => onChange({ ...d, [`av_${o}`]: e.target.value })}
                    className="w-full px-3 py-3 rounded-xl bg-zinc-100 text-[15px]">
                    <option value="">{o.toUpperCase()} —</option>
                    {AV_DENOM.map(x => <option key={x} value={`20/${x}`}>{o.toUpperCase()} {avTexto(`20/${x}`, ctx.unidadAV)}</option>)}
                  </select>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className={lbl}>Adición (ADD)</p>
            <div className="flex items-center gap-2">
              <div className={cel ? 'w-32' : 'w-28'}><CampoGrad modo={modo} tipo="add" valor={s(d.add)} onChange={v => onChange({ ...d, add: v })} titulo="Adición" /></div>
              {sug != null && s(d.add) !== fmtD(sug) && (
                <button type="button" onClick={() => onChange({ ...d, add: fmtD(sug) })} className="text-[13px] text-[#0D9488] font-medium">Sugerida por edad: {fmtD(sug)} · usar</button>
              )}
              {s(d.add) && <button type="button" onClick={() => onChange({ ...d, add: '' })} className="text-[12.5px] text-zinc-400 ml-auto">Quitar</button>}
            </div>
          </div>
        </div>
      )
    }

    case 'add': {
      const sug = addSugerida(ctx.edad)
      return (
        <div className="space-y-2">
          <div className={cel ? '' : 'max-w-[140px]'}>
            <CampoGrad modo={modo} grande={cel} tipo="add" valor={s(d.add)} onChange={v => onChange({ ...d, add: v })} titulo="Adición" />
          </div>
          {sug != null && <button type="button" onClick={() => onChange({ ...d, add: fmtD(sug) })} className="text-[13px] text-[#0D9488]">Sugerida por edad: {fmtD(sug)} · usar</button>}
        </div>
      )
    }

    case 'dom': return <Grande opciones={[['OD', 'Derecho'], ['OI', 'Izquierdo']]} valor={s(d.ojo)} onChange={v => onChange({ ...d, ojo: v })} />

    case 'pup': {
      const normal = d.normal
      const items: [string, string][] = [['iso', 'Iguales (isocoria)'], ['redondas', 'Redondas'], ['luz', 'Reactivas a la luz'], ['acomod', 'Reactivas a la acomodación'], ['dpa', 'Defecto pupilar aferente']]
      return (
        <div className="space-y-3">
          <Grande alerta="h" opciones={[['n', 'Normal'], ['h', 'Con hallazgo']]} valor={normal === true ? 'n' : normal === false ? 'h' : ''}
            onChange={v => onChange(v === 'n' ? { normal: true } : { normal: false, iso: true, redondas: true, luz: true, acomod: true, dpa: false })} />
          {normal === true && <p className="text-[13px] text-zinc-500">Iguales, redondas, reactivas a la luz y a la acomodación.</p>}
          {normal === false && (
            <div className="divide-y divide-zinc-100">
              {items.map(([k, t]) => {
                const on = !!d[k]
                return (
                  <button key={k} type="button" onClick={() => onChange({ ...d, [k]: !on })} className="w-full flex items-center justify-between py-2.5 text-[14px]">
                    <span>{t}</span>
                    <span className={`w-11 h-6 rounded-full relative transition-colors ${on ? (k === 'dpa' ? 'bg-red-600' : 'bg-[#0D9488]') : 'bg-zinc-300'}`}>
                      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? 'right-0.5' : 'right-[22px]'}`} />
                    </span>
                  </button>
                )
              })}
              <input value={s(d.nota)} onChange={e => onChange({ ...d, nota: e.target.value })} placeholder="Detalle (opcional)"
                className="w-full mt-2 px-3 py-2.5 rounded-xl bg-zinc-100 text-[15px]" />
            </div>
          )}
        </div>
      )
    }

    case 'dp': {
      const porOjo = d.modo === 'ojo'
      const tot = (num(d.od) ?? 0) + (num(d.oi) ?? 0)
      return (
        <div className="space-y-3">
          <Seg grande={cel} opciones={[['total', 'Total'], ['ojo', 'Por ojo']]} valor={porOjo ? 'ojo' : 'total'} onChange={v => onChange({ ...d, modo: v })} />
          {!porOjo ? (
            <div className="space-y-2">
              <div className={cel ? '' : 'max-w-[140px]'}><CampoGrad modo={modo} grande={cel} tipo="dp" valor={s(d.total)} onChange={v => onChange({ ...d, total: v })} titulo="DP total (mm)" /></div>
              <div className="flex gap-1.5">{['60', '61', '62', '63', '64'].map(v => (
                <button key={v} type="button" onClick={() => onChange({ ...d, total: v })}
                  className={`px-3 py-1.5 rounded-full text-[13px] ${s(d.total) === v ? 'bg-teal-50 text-[#0D9488] font-semibold ring-1 ring-teal-200' : 'bg-zinc-100 text-zinc-600'}`}>{v}</button>
              ))}</div>
            </div>
          ) : (
            <div>
              <div className={`grid grid-cols-2 gap-2 ${cel ? '' : 'max-w-[300px]'}`}>
                {(['od', 'oi'] as const).map(o => (
                  <div key={o}><p className="text-[11.5px] text-zinc-500 text-center mb-1">{o.toUpperCase()}</p>
                    <CampoGrad modo={modo} tipo="dpojo" valor={s(d[o])} onChange={v => onChange({ ...d, [o]: v })} titulo={`DP ${o.toUpperCase()} (mm)`} /></div>
                ))}
              </div>
              {tot > 0 && <p className="text-[13px] text-zinc-600 mt-2">Total <b>{tot.toFixed(1)} mm</b></p>}
            </div>
          )}
        </div>
      )
    }

    default: {
      // Formato base de las pruebas extra
      const campos = p.campos ?? []
      const c = (d.campos as D) || {}
      const setC = (k: string, v: unknown) => onChange({ ...d, campos: { ...c, [k]: v } })
      return (
        <div className="space-y-3">
          <Grande alerta="h" opciones={[['n', 'Normal'], ['h', 'Con hallazgo']]} valor={d.normal === true ? 'n' : d.normal === false ? 'h' : ''} onChange={v => onChange({ ...d, normal: v === 'n' })} />
          {campos.map(f => f.porOjo ? (
            <div key={f.k}><p className={lbl}>{f.label}{f.unidad ? ` (${f.unidad})` : ''}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['od', 'oi'] as const).map(o => (
                  <input key={o} value={s(((c[f.k] as D) || {})[o])} placeholder={o.toUpperCase()}
                    onChange={e => setC(f.k, { ...((c[f.k] as D) || {}), [o]: e.target.value })}
                    className={`w-full px-3 ${cel ? 'py-3 text-[15px]' : 'py-2 text-sm'} rounded-xl bg-zinc-100 border border-transparent focus:border-[#0D9488] focus:outline-none`} />
                ))}
              </div>
            </div>
          ) : (
            <div key={f.k}><p className={lbl}>{f.label}{f.unidad ? ` (${f.unidad})` : ''}</p>
              <input value={s(c[f.k])} onChange={e => setC(f.k, e.target.value)}
                className={`w-full px-3 ${cel ? 'py-3 text-[15px]' : 'py-2 text-sm'} rounded-xl bg-zinc-100 border border-transparent focus:border-[#0D9488] focus:outline-none`} />
            </div>
          ))}
          <textarea value={s(d.nota)} onChange={e => onChange({ ...d, nota: e.target.value })} placeholder="Notas (opcional)" rows={2}
            className={`w-full px-3 py-2.5 rounded-xl bg-zinc-100 ${cel ? 'text-[15px]' : 'text-sm'} border border-transparent focus:border-[#0D9488] focus:outline-none resize-none`} />
        </div>
      )
    }
  }
}

function Kera({ d, onChange, modo }: { d: D; onChange: (d: D) => void; modo: ModoCampo }) {
  const k = (lado: string) => ((d[`k_${lado}`] as D) || {})
  const set = (lado: string, r: string, v: string) => onChange({ ...d, [`k_${lado}`]: { ...k(lado), [r]: v } })
  const astig = (lado: string) => {
    const a = num(k(lado).r1), b = num(k(lado).r2)
    if (!a || !b) return ''
    return `${mmADioptrias(a).toFixed(2)} · ${mmADioptrias(b).toFixed(2)} D · astig. corneal ${Math.abs(mmADioptrias(a) - mmADioptrias(b)).toFixed(2)} D`
  }
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[30px_1fr_1fr] gap-1.5 text-[11.5px] text-zinc-500 text-center"><span /><span>R1 (mm)</span><span>R2 (mm)</span></div>
      {['od', 'oi'].map(l => (
        <div key={l}>
          <div className="grid grid-cols-[30px_1fr_1fr] gap-1.5 items-center">
            <b className="text-sm">{l.toUpperCase()}</b>
            <CampoGrad modo={modo} tipo="k" valor={s(k(l).r1)} onChange={v => set(l, 'r1', v)} titulo={`${l.toUpperCase()} · R1`} />
            <CampoGrad modo={modo} tipo="k" valor={s(k(l).r2)} onChange={v => set(l, 'r2', v)} titulo={`${l.toUpperCase()} · R2`} />
          </div>
          {astig(l) && <p className="text-[11.5px] text-zinc-500 text-center mt-0.5">{astig(l)}</p>}
        </div>
      ))}
    </div>
  )
}
