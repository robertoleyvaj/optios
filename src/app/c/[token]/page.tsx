'use client'
// ─────────────────────────────────────────────────────────────
// Captura en el celular (se abre con el QR, sin usuario ni contraseña)
// Cada cambio se guarda primero EN ESTE CELULAR y luego se manda a OptiOS.
// Si no hay internet, se queda guardado aquí y se reintenta solo.
// "Terminar consulta" solo se da por hecho cuando OptiOS confirma que recibió todo.
// ─────────────────────────────────────────────────────────────
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { PRUEBA } from '@/lib/examen/catalogo'
import { aplicarCambios, type Cambio } from '@/lib/examen/cambios'
import type { PruebasEstado } from '@/lib/examen/tipos'
import { calcEdad, type UnidadAV } from '@/lib/examen/calculos'
import { CapturaPrueba } from '@/components/examen/CapturaPrueba'
import { AgregarPrueba } from '@/components/examen/ElegirPruebas'
import { CloudCheck, Loader2, WifiOff, Clock, Plus, ChevronLeft, Check } from 'lucide-react'

type Info = {
  paciente: { nombre: string; fecha_nacimiento: string | null } | null
  optometrista: string | null; sucursal: string | null
  motivos: string[]; sintomas: string[]; antecedentes: string[]
  expira: string | null; vencido: boolean; terminada: boolean
}
type Red = 'ok' | 'enviando' | 'offline'

const tieneDatos = (d: Record<string, unknown>) => Object.keys(d).some(k => !k.startsWith('_') && d[k] !== '' && d[k] != null)
const leer = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : null } catch { return null } }
const escribir = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* lleno */ } }

export default function CapturaCelular({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const kCola = `optios_c_cola_${token}`, kFoto = `optios_c_foto_${token}`, kFin = `optios_c_fin_${token}`

  const [info, setInfo] = useState<Info | null>(null)
  const [pruebas, setPruebas] = useState<PruebasEstado | null>(null)
  const [error, setError] = useState('')
  const [pant, setPant] = useState(-1)                // -1 inicio · n prueba · 999 terminado
  const [red, setRed] = useState<Red>('ok')
  const [pendientes, setPendientes] = useState(0)
  const [terminando, setTerminando] = useState(false)
  const [agregar, setAgregar] = useState(false)
  const [ahora, setAhora] = useState(Date.now())
  const [unidadAV, setUnidadAV] = useState<UnidadAV>('snellen')
  const [cilPos, setCilPos] = useState(false)
  const enviando = useRef(false)

  useEffect(() => {
    try { setUnidadAV((localStorage.getItem('optios_av_unidad') as UnidadAV) || 'snellen'); setCilPos(localStorage.getItem('optios_cil') === 'pos') } catch { /* */ }
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // ── Mandar lo pendiente a OptiOS ──
  const enviar = useCallback(async () => {
    if (enviando.current) return
    const cola = leer<Cambio[]>(kCola) ?? []
    const terminar = !!leer<boolean>(kFin)
    if (!cola.length && !terminar) { setRed('ok'); setPendientes(0); return }
    enviando.current = true; setRed('enviando')
    try {
      const r = await fetch(`/api/consultorio/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cambios: cola, terminar }) })
      const j = await r.json().catch(() => ({}))
      if (r.status === 410 || r.status === 404) {
        // El código ya no vale: lo que no entró se queda en este celular
        setError(r.status === 410 ? 'El código venció. Lo que ya capturaste está guardado; termina la consulta en la computadora.' : 'Este código ya no es válido.')
        setRed('offline'); return
      }
      if (!r.ok || !j.ok) throw new Error(j.error || 'error')
      // Quitar de la cola solo lo que se mandó (pudieron entrar cambios nuevos mientras tanto)
      const enviados = new Map(cola.map(c => [c.id, c.at]))
      const resto = (leer<Cambio[]>(kCola) ?? []).filter(c => enviados.get(c.id) !== c.at)
      escribir(kCola, resto)
      setPendientes(resto.length)
      if (terminar) { localStorage.removeItem(kFin); setPant(999) }
      setRed(resto.length ? 'enviando' : 'ok')
      if (resto.length) setTimeout(() => { enviando.current = false; enviar() }, 50)
    } catch {
      setRed('offline')
    } finally {
      enviando.current = false
    }
  }, [token, kCola, kFin])

  // Reintentos: cada 4 s, al volver el internet y al regresar a la pestaña
  useEffect(() => {
    const t = setInterval(enviar, 4000)
    const on = () => enviar()
    window.addEventListener('online', on)
    document.addEventListener('visibilitychange', on)
    return () => { clearInterval(t); window.removeEventListener('online', on); document.removeEventListener('visibilitychange', on) }
  }, [enviar])

  // ── Cargar la consulta ──
  useEffect(() => {
    (async () => {
      const cola = leer<Cambio[]>(kCola) ?? []
      try {
        const r = await fetch(`/api/consultorio/${token}`, { cache: 'no-store' })
        const j = await r.json()
        if (!j.ok) { setError(j.error || 'Este código ya no es válido'); return }
        const i: Info = j
        setInfo(i); escribir(kFoto, { info: i, pruebas: j.pruebas })
        setPruebas(aplicarCambios(j.pruebas, cola))
        if (i.terminada && !cola.length) setPant(999)
        else if (i.vencido) setError('El código venció. Lo que ya capturaste está guardado; termina la consulta en la computadora.')
      } catch {
        // Sin internet al abrir: usar lo último que se vio en este celular
        const foto = leer<{ info: Info; pruebas: PruebasEstado }>(kFoto)
        if (foto) { setInfo(foto.info); setPruebas(aplicarCambios(foto.pruebas, cola)); setRed('offline') }
        else setError('Sin internet. Vuelve a escanear el código cuando tengas señal.')
      }
      setPendientes(cola.length)
      if (cola.length) enviar()
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // ── Registrar un cambio: primero aquí, luego a OptiOS ──
  const registrar = (c: Cambio) => {
    setPruebas(prev => {
      const n = aplicarCambios(prev, [c])
      const foto = leer<{ info: Info; pruebas: PruebasEstado }>(kFoto)
      if (foto) escribir(kFoto, { ...foto, pruebas: n })
      return n
    })
    const cola = (leer<Cambio[]>(kCola) ?? []).filter(x => x.id !== c.id)
    cola.push(c)
    escribir(kCola, cola)
    setPendientes(cola.length)
    enviar()
  }
  const cambiarDatos = (id: string, datos: Record<string, unknown>) =>
    registrar({ id, at: new Date().toISOString(), datos, estado: tieneDatos(datos) ? 'realizada' : 'pendiente' })
  const omitir = (id: string) => registrar({ id, at: new Date().toISOString(), datos: pruebas?.datos[id] ?? {}, estado: 'omitida' })

  const terminar = () => { setTerminando(true); escribir(kFin, true); enviar() }

  // ── Pantallas ──
  const resta = info?.expira ? Math.max(0, new Date(info.expira).getTime() - ahora) : 0
  const reloj = `${Math.floor(resta / 3600000)}:${String(Math.floor((resta % 3600000) / 60000)).padStart(2, '0')}`
  const estadoRed = (
    <span className={`flex items-center gap-1 text-[12px] ${red === 'offline' ? 'text-amber-600' : 'text-zinc-500'}`}>
      {red === 'ok' && <><CloudCheck className="w-4 h-4 text-green-600" />Guardado</>}
      {red === 'enviando' && <><Loader2 className="w-4 h-4 animate-spin" />Guardando…</>}
      {red === 'offline' && <><WifiOff className="w-4 h-4" />Sin internet · guardado en este celular{pendientes ? ` (${pendientes})` : ''}</>}
    </span>
  )
  const marco = (contenido: React.ReactNode, pie?: React.ReactNode) => (
    <div className="min-h-[100dvh] flex flex-col bg-white text-zinc-900" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="px-5 pt-3 pb-2 flex items-center justify-between">
        <span className="text-[12.5px] text-zinc-500">OptiOS · Consultorio</span>
        <span className="flex items-center gap-3">{estadoRed}{info?.expira && !info.vencido && <span className="flex items-center gap-1 text-[12px] text-zinc-500 tabular-nums"><Clock className="w-3.5 h-3.5" />{reloj}</span>}</span>
      </header>
      <main className="flex-1 px-5 pb-4 overflow-y-auto">{contenido}</main>
      {pie && <footer className="px-5 pt-2 border-t border-zinc-100 bg-white" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>{pie}</footer>}
    </div>
  )

  if (!info || !pruebas) return marco(
    <div className="pt-24 text-center text-[15px] text-zinc-500">{error || <Loader2 className="w-6 h-6 animate-spin mx-auto" />}</div>
  )

  const orden = pruebas.orden.filter(id => PRUEBA[id])
  const edad = calcEdad(info.paciente?.fecha_nacimiento)
  const ctx = { edad, auto: pruebas.datos.auto, unidadAV, cilPos }

  if (pant === 999) return marco(
    <div className="pt-24 text-center">
      <div className="w-16 h-16 rounded-full bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto mb-4"><Check className="w-8 h-8" /></div>
      <h1 className="text-[22px] font-semibold">Consulta enviada</h1>
      <p className="text-[15px] text-zinc-500 mt-2">✓ {orden.filter(id => pruebas.estado[id] === 'realizada').length} de {orden.filter(id => pruebas.estado[id] !== 'omitida').length} pruebas guardadas en OptiOS.<br />El resumen ya está en la computadora.</p>
    </div>
  )

  if (pant === -1) return marco(
    <div className="pt-2">
      {error && <p className="mb-3 px-3 py-2.5 rounded-xl bg-amber-50 text-[13.5px] text-amber-800">{error}</p>}
      <p className="text-[13px] text-zinc-500">{info.optometrista}{info.sucursal ? ` · ${info.sucursal}` : ''}</p>
      <h1 className="text-[26px] font-semibold tracking-tight">{info.paciente?.nombre}</h1>
      <p className="text-[14px] text-zinc-500 mb-4">{edad != null ? `${edad} años` : ''}{info.motivos.length ? ` · ${info.motivos.join(', ')}` : ''}</p>
      <div className="rounded-2xl bg-zinc-50 divide-y divide-zinc-100">
        {orden.map((id, i) => {
          const e = pruebas.estado[id]
          return (
            <button key={id} onClick={() => setPant(i)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] ${e === 'realizada' ? 'bg-[#0D9488] text-white' : 'bg-white border border-zinc-300 text-zinc-500'}`}>{e === 'realizada' ? <Check className="w-3.5 h-3.5" /> : e === 'omitida' ? '–' : i + 1}</span>
              <span className={`text-[15.5px] ${e === 'omitida' ? 'line-through text-zinc-400' : ''}`}>{PRUEBA[id].nombre}</span>
            </button>
          )
        })}
      </div>
      <button onClick={() => setAgregar(true)} className="w-full mt-3 py-3 rounded-2xl border border-dashed border-teal-300 text-[#0D9488] text-[15px] font-medium flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />Agregar prueba</button>
      {agregar && <AgregarPrueba celular yaEstan={orden.filter(id => pruebas.estado[id] !== 'omitida')} sintomas={info.sintomas} antecedentes={info.antecedentes}
        onCerrar={() => setAgregar(false)} onAgregar={id => { registrar({ id, at: new Date().toISOString(), estado: 'pendiente' }); setAgregar(false) }} />}
    </div>,
    <button onClick={() => setPant(Math.max(0, orden.findIndex(id => pruebas.estado[id] === 'pendiente')))} disabled={info.vencido}
      className="w-full py-4 rounded-2xl bg-[#0B0E14] text-white text-[17px] font-semibold disabled:opacity-40 active:scale-[.98] transition">Empezar</button>
  )

  const id = orden[Math.min(pant, orden.length - 1)]
  const i = orden.indexOf(id)
  const ultimo = i === orden.length - 1
  const pr = PRUEBA[id]
  return marco(
    <div className="pt-1">
      <div className="flex items-center justify-between text-[13.5px] text-zinc-500">
        <button onClick={() => setPant(i === 0 ? -1 : i - 1)} className="flex items-center -ml-1 py-1"><ChevronLeft className="w-5 h-5" />{i === 0 ? 'Inicio' : PRUEBA[orden[i - 1]].nombre}</button>
        <span>{i + 1} de {orden.length}</span>
      </div>
      <div className="h-1 rounded-full bg-zinc-100 my-3 overflow-hidden"><div className="h-full bg-[#0D9488] transition-all" style={{ width: `${((i + 1) / orden.length) * 100}%` }} /></div>
      <div className="flex items-baseline justify-between gap-2 mb-4">
        <h1 className="text-[25px] font-semibold tracking-tight leading-tight">{pr.nombre}</h1>
        {(pr.tipo === 'av' || pr.tipo === 'avc') && (
          <button onClick={() => { const u: UnidadAV = unidadAV === 'snellen' ? 'decimal' : unidadAV === 'decimal' ? 'logmar' : 'snellen'; setUnidadAV(u); try { localStorage.setItem('optios_av_unidad', u) } catch { /* */ } }}
            className="text-[13.5px] font-semibold text-[#0D9488] whitespace-nowrap">{unidadAV === 'snellen' ? '20/20' : unidadAV === 'decimal' ? 'Decimal' : 'LogMAR'} ▾</button>
        )}
        {(pr.tipo === 'subj' || pr.tipo === 'auto' || pr.tipo === 'lenso') && (
          <button onClick={() => { setCilPos(!cilPos); try { localStorage.setItem('optios_cil', !cilPos ? 'pos' : 'neg') } catch { /* */ } }}
            className="text-[13.5px] font-semibold text-[#0D9488] whitespace-nowrap">Cil {cilPos ? '+' : '−'} ▾</button>
        )}
      </div>
      {pruebas.estado[id] === 'omitida'
        ? <p className="text-[15px] text-zinc-500 py-8 text-center">Prueba omitida.<button onClick={() => cambiarDatos(id, pruebas.datos[id] ?? {})} className="block mx-auto mt-2 text-[#0D9488] font-medium">Hacerla</button></p>
        : <CapturaPrueba id={id} datos={pruebas.datos[id]} onChange={d => cambiarDatos(id, d)} modo="rueda" ctx={ctx} />}
      {error && <p className="mt-4 px-3 py-2.5 rounded-xl bg-amber-50 text-[13.5px] text-amber-800">{error}</p>}
    </div>,
    <div className="flex gap-2">
      {pruebas.estado[id] !== 'omitida' && <button onClick={() => { omitir(id); if (!ultimo) setPant(i + 1) }} className="px-5 py-4 rounded-2xl bg-zinc-100 text-[16px] text-zinc-700">Omitir</button>}
      {ultimo
        ? <button onClick={terminar} disabled={terminando && red !== 'offline'} className="flex-1 py-4 rounded-2xl bg-[#0D9488] text-white text-[17px] font-semibold active:scale-[.98] transition disabled:opacity-60">
            {terminando ? (red === 'offline' ? 'Se enviará al volver el internet' : 'Enviando…') : 'Terminar consulta'}</button>
        : <button onClick={() => setPant(i + 1)} className="flex-1 py-4 rounded-2xl bg-[#0B0E14] text-white text-[17px] font-semibold active:scale-[.98] transition">Siguiente</button>}
    </div>
  )
}
