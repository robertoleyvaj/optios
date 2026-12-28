'use client'
// ─────────────────────────────────────────────────────────────
// Examen de la vista · versión 2
//   alta → tipo de consulta → (completa) anamnesis → pruebas → empezar (papel o celular)
//   → captura → resumen y diagnóstico → Hacer venta
//   (rápida) una pantalla → resumen · (receta externa) una pantalla → resumen
// Todo se guarda en la base al momento (no al final), para que nada se pierda.
// ─────────────────────────────────────────────────────────────
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getSucursalActual, getUsuarioLocal } from '@/lib/session'
import { hoyLocal } from '@/lib/fecha'
import { PRUEBA, rutinaPorEdad } from '@/lib/examen/catalogo'
import { pruebasVacias } from '@/lib/examen/cambios'
import { anamnesisVacia, MOTIVOS, type Anamnesis, type Ojo, type PruebasEstado } from '@/lib/examen/tipos'
import { calcEdad, evaluar, rxFinalDe, num, type RxFinal, type UnidadAV } from '@/lib/examen/calculos'
import { qrSvg } from '@/lib/qr'
import { AltaPaciente } from '@/components/examen/AltaPaciente'
import { AnamnesisForm } from '@/components/examen/AnamnesisForm'
import { ElegirPruebas, AgregarPrueba } from '@/components/examen/ElegirPruebas'
import { CapturaPrueba, TablaRx } from '@/components/examen/CapturaPrueba'
import { CampoGrad } from '@/components/examen/CampoGrad'
import { ResumenExamen, type CierreResumen } from '@/components/examen/ResumenExamen'
import { Zap, ClipboardList, FileText, UserCheck, ChevronRight, Plus, Check, CloudCheck, Loader2, WifiOff, ArrowLeft } from 'lucide-react'

type Paso = 'cargando' | 'alta' | 'tipo' | 'anamnesis' | 'pruebas' | 'consultorio' | 'captura' | 'rapida' | 'externa' | 'resumen'
type Tipo = 'rapida' | 'completa' | 'externa'
type Paciente = { id: string; nombre: string; fecha_nacimiento: string | null }
type Anterior = { fecha: string; od: Ojo; oi: Ojo; add: string }
type Externa = { quien: string; nombre: string; fecha: string }
type Guardado = 'ok' | 'guardando' | 'error'

const cierreVacio = (): CierreResumen => ({ diagnosticos: [], tipoReceta: 'Lejos', revisionMeses: 12, seguimientos: [1, 3, 12], observaciones: '' })
const tieneDatos = (d: Record<string, unknown>) => Object.keys(d).some(k => !k.startsWith('_') && d[k] !== '' && d[k] != null)

function leerPref<T extends string>(k: string, def: T): T {
  try { return (localStorage.getItem(k) as T) || def } catch { return def }
}

export default function Page() {
  return <Suspense fallback={null}><ExamenNuevo /></Suspense>
}

function ExamenNuevo() {
  const router = useRouter()
  const sp = useSearchParams()
  const sb = useMemo(() => createClient(), [])

  const [paso, setPaso] = useState<Paso>('cargando')
  const [paciente, setPaciente] = useState<Paciente | null>(null)
  const [consultaId, setConsultaId] = useState<string | null>(null)
  const [tipo, setTipo] = useState<Tipo | null>(null)
  const [optometrista, setOptometrista] = useState('')
  const [anamnesis, setAnamnesis] = useState<Anamnesis>(anamnesisVacia())
  const [pruebas, setPruebas] = useState<PruebasEstado>(pruebasVacias())
  const [anterior, setAnterior] = useState<Anterior | null>(null)
  const [externa, setExterna] = useState<Externa>({ quien: 'Oftalmólogo', nombre: '', fecha: '' })
  const [qr, setQr] = useState<{ token: string; expira: string } | null>(null)
  const [elegirCaptura, setElegirCaptura] = useState(false)
  const [agregar, setAgregar] = useState(false)
  const [rx, setRx] = useState<RxFinal | null>(null)
  const [cierre, setCierre] = useState<CierreResumen>(cierreVacio())
  const [guardado, setGuardado] = useState<Guardado>('ok')
  const [cerrando, setCerrando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [unidadAV, setUnidadAV] = useState<UnidadAV>('snellen')
  const [cilPos, setCilPos] = useState(false)

  useEffect(() => {
    setUnidadAV(leerPref<UnidadAV>('optios_av_unidad', 'snellen'))
    setCilPos(leerPref<string>('optios_cil', 'neg') === 'pos')
  }, [])
  const cambiarUnidad = (u: UnidadAV) => { setUnidadAV(u); try { localStorage.setItem('optios_av_unidad', u) } catch { /* */ } }
  const cambiarCil = (pos: boolean) => { setCilPos(pos); try { localStorage.setItem('optios_cil', pos ? 'pos' : 'neg') } catch { /* */ } }

  const edad = calcEdad(paciente?.fecha_nacimiento)

  // ── Optometrista = el usuario con sesión (no se cambia) ──
  useEffect(() => {
    const u = getUsuarioLocal()
    setOptometrista(o => o || u.nombre || '')
  }, [sb])

  // ── Receta anterior del paciente ──
  const cargarAnterior = useCallback(async (pid: string, excluirConsulta?: string | null) => {
    const { data } = await sb.from('recetas').select('fecha, consulta_id, od_esfera, od_cilindro, od_eje, od_add, oi_esfera, oi_cilindro, oi_eje, oi_add')
      .eq('paciente_id', pid).order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(2)
    const r = (data ?? []).find(x => !excluirConsulta || x.consulta_id !== excluirConsulta)
    if (r) setAnterior({
      fecha: r.fecha,
      od: { esfera: r.od_esfera ?? '', cilindro: r.od_cilindro ?? '', eje: r.od_eje ?? '' },
      oi: { esfera: r.oi_esfera ?? '', cilindro: r.oi_cilindro ?? '', eje: r.oi_eje ?? '' },
      add: r.od_add || r.oi_add || '',
    })
  }, [sb])

  const cargarPaciente = useCallback(async (pid: string) => {
    const { data } = await sb.from('pacientes').select('id, nombre, apellido, fecha_nacimiento').eq('id', pid).maybeSingle()
    if (!data) return null
    const p = { id: data.id, nombre: `${data.nombre ?? ''} ${data.apellido ?? ''}`.trim(), fecha_nacimiento: data.fecha_nacimiento }
    setPaciente(p)
    return p
  }, [sb])

  // ── Arranque según la URL ──
  useEffect(() => {
    const cid = sp.get('consulta'), pid = sp.get('pacienteId') || sp.get('paciente_id')
    ;(async () => {
      if (cid) {
        const { data: c } = await sb.from('consultas').select('*').eq('id', cid).maybeSingle()
        if (!c) { setPaso('alta'); return }
        const pc = await cargarPaciente(c.paciente_id)
        cargarAnterior(c.paciente_id, c.id)
        setConsultaId(c.id); setTipo(c.tipo_consulta); setOptometrista(c.atendido_por || '')
        if (c.anamnesis) setAnamnesis({ ...anamnesisVacia(), ...c.anamnesis })
        if (c.pruebas) setPruebas(c.pruebas)
        if (c.pruebas?.datos?.externa) setExterna(c.pruebas.datos.externa)
        if (Array.isArray(c.diagnosticos) && c.diagnosticos.length) setCierre(x => ({ ...x, diagnosticos: c.diagnosticos }))
        const vigente = c.token_consultorio && c.token_expira && new Date(c.token_expira).getTime() > Date.now()
        if (vigente) setQr({ token: c.token_consultorio, expira: c.token_expira })
        const e = c.etapa as string
        if (e === 'resumen' || e === 'terminada') irResumen(c.pruebas ?? pruebasVacias(), c.anamnesis, c.tipo_consulta, calcEdad(pc?.fecha_nacimiento))
        else if (c.tipo_consulta === 'rapida') setPaso('rapida')
        else if (c.tipo_consulta === 'externa') setPaso('externa')
        else if (e === 'consultorio') setPaso(vigente ? 'consultorio' : 'captura')
        else if (e === 'pruebas') setPaso('pruebas')
        else setPaso('anamnesis')
        return
      }
      if (pid) {
        const p = await cargarPaciente(pid)
        if (p) { cargarAnterior(p.id); setPaso('tipo'); return }
      }
      setPaso('alta')
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Guardado en la base ──
  const guardar = useCallback(async (upd: Record<string, unknown>, id = consultaId) => {
    if (!id) return false
    setGuardado('guardando')
    const { data, error } = await sb.from('consultas').update({ ...upd, actualizado_at: new Date().toISOString() }).eq('id', id).select('id')
    const ok = !error && !!data?.length
    setGuardado(ok ? 'ok' : 'error')
    return ok
  }, [sb, consultaId])

  // Guardado automático (con un respiro para no guardar en cada tecla)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendiente = useRef<Record<string, unknown>>({})
  const autoGuardar = useCallback((upd: Record<string, unknown>) => {
    pendiente.current = { ...pendiente.current, ...upd }
    setGuardado('guardando')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { const u = pendiente.current; pendiente.current = {}; guardar(u) }, 700)
  }, [guardar])
  const vaciarPendiente = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    const u = pendiente.current; pendiente.current = {}
    if (Object.keys(u).length) return guardar(u)
    return true
  }, [guardar])

  const crearConsulta = async (t: Tipo, etapa: string, extra: Record<string, unknown> = {}) => {
    if (!paciente) return null
    const { data, error } = await sb.from('consultas').insert({
      paciente_id: paciente.id, sucursal: getSucursalActual(), atendido_por: optometrista,
      version_examen: 2, tipo_consulta: t, etapa, motivo: '', paso_actual: 2, ...extra,
    }).select('id').single()
    if (error || !data) { setAviso('No se pudo crear la consulta: ' + (error?.message ?? '') + ' · ¿Ya se corrió el SQL examen_1_columnas?'); return null }
    setConsultaId(data.id)
    return data.id as string
  }

  // ── Elegir tipo ──
  const elegirTipo = async (t: Tipo) => {
    setTipo(t); setAviso('')
    if (t === 'completa') {
      const id = consultaId ?? await crearConsulta('completa', 'anamnesis')
      if (id) setPaso('anamnesis')
    } else if (t === 'rapida') {
      const p = pruebasVacias(['av', 'subj', 'dp'])   // la adición va dentro de la graduación
      setPruebas(p)
      const id = consultaId ?? await crearConsulta('rapida', 'pruebas', { pruebas: p })
      if (id) setPaso('rapida')
    } else {
      const p = pruebasVacias(['subj', 'dp'])
      setPruebas(p)
      const id = consultaId ?? await crearConsulta('externa', 'pruebas', { pruebas: p })
      if (id) setPaso('externa')
    }
  }

  const copiarAnamnesis = async () => {
    if (!paciente) return
    const { data } = await sb.from('consultas').select('anamnesis').eq('paciente_id', paciente.id).not('anamnesis', 'is', null)
      .neq('id', consultaId ?? '').order('created_at', { ascending: false }).limit(1)
    const a = data?.[0]?.anamnesis
    if (a) { const n = { ...anamnesisVacia(), ...a }; setAnamnesis(n); autoGuardar({ anamnesis: n }) }
    else setAviso('Este paciente no tiene una anamnesis anterior en el sistema nuevo.')
  }

  // ── Pruebas ──
  const irPruebas = async () => {
    await vaciarPendiente()
    let p = pruebas
    if (!p.orden.length) { p = pruebasVacias(rutinaPorEdad(edad)); setPruebas(p) }
    await guardar({ anamnesis, pruebas: p, etapa: 'pruebas' })
    setPaso('pruebas')
  }
  const cambiarPruebas = (p: PruebasEstado) => { setPruebas(p); autoGuardar({ pruebas: p }) }

  const cambiarDatos = (id: string, datos: Record<string, unknown>) => {
    setPruebas(prev => {
      const n: PruebasEstado = {
        ...prev,
        datos: { ...prev.datos, [id]: datos },
        estado: { ...prev.estado, [id]: tieneDatos(datos) ? 'realizada' : (prev.estado[id] === 'omitida' ? 'omitida' : 'pendiente') },
        cambios: { ...(prev.cambios ?? {}), [id]: new Date().toISOString() },
      }
      autoGuardar({ pruebas: n })
      return n
    })
  }
  const omitir = (id: string) => setPruebas(prev => {
    const n = { ...prev, estado: { ...prev.estado, [id]: prev.estado[id] === 'omitida' ? (tieneDatos(prev.datos[id] || {}) ? 'realizada' : 'pendiente') : 'omitida' } } as PruebasEstado
    autoGuardar({ pruebas: n }); return n
  })
  const agregarPrueba = (id: string) => {
    setPruebas(prev => {
      const orden = prev.orden.includes(id) ? prev.orden : [...prev.orden, id]
      const n = { ...prev, orden, estado: { ...prev.estado, [id]: prev.estado[id] === 'omitida' || !prev.estado[id] ? 'pendiente' : prev.estado[id] } } as PruebasEstado
      autoGuardar({ pruebas: n }); return n
    })
    setAgregar(false)
  }

  // ── Empezar: papel o celular ──
  const empezarPapel = async () => {
    setElegirCaptura(false)
    await guardar({ pruebas, etapa: 'consultorio', captura: 'compu' })
    setPaso('captura')
  }
  const empezarCelular = async () => {
    await vaciarPendiente()
    await guardar({ pruebas })
    const r = await fetch('/api/consultorio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'qr', consultaId }) })
    const j = await r.json().catch(() => ({}))
    if (!j.ok) { setAviso(j.error || 'No se pudo crear el código'); return }
    setQr({ token: j.token, expira: j.expira })
    setElegirCaptura(false)
    setPaso('consultorio')
  }
  const terminarEnCompu = async () => {
    if (consultaId) await fetch('/api/consultorio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'cancelar', consultaId }) })
    setQr(null)
    const { data } = await sb.from('consultas').select('pruebas').eq('id', consultaId!).maybeSingle()
    if (data?.pruebas) setPruebas(data.pruebas)
    setPaso('captura')
  }

  // En consultorio con celular: la compu lee de la base cada 3 s
  useEffect(() => {
    if (paso !== 'consultorio' || !consultaId) return
    let vivo = true
    const leer = async () => {
      const { data } = await sb.from('consultas').select('pruebas, etapa, token_expira').eq('id', consultaId).maybeSingle()
      if (!vivo || !data) return
      if (data.pruebas) setPruebas(data.pruebas)
      if (data.etapa === 'resumen') irResumen(data.pruebas ?? pruebas, anamnesis, tipo)
    }
    leer()
    const t = setInterval(leer, 3000)
    return () => { vivo = false; clearInterval(t) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso, consultaId])

  // ── Resumen ──
  function irResumen(p: PruebasEstado, an: Anamnesis | null, t: Tipo | null, e: number | null = edad) {
    const r = rxFinalDe(p)
    setRx(r)
    const res = evaluar(r, t === 'completa' ? an : null, p, e, null)
    const dx: string[] = []
    const fmt = (d: { nombre: string; grado: string } | null) => d ? `${d.nombre}${d.grado ? ' ' + d.grado.toLowerCase() : ''}` : ''
    const a = fmt(res.od), b = fmt(res.oi)
    if (a && a === b) dx.push(`${a} (AO)`)
    else { if (a) dx.push(`${a} (OD)`); if (b) dx.push(`${b} (OI)`) }
    dx.push(...res.generales)
    setCierre(c => ({
      ...c,
      diagnosticos: c.diagnosticos.length ? c.diagnosticos : dx,
      tipoReceta: num(r.add) ? 'Progresivo' : c.tipoReceta,
      revisionMeses: res.revisionMeses,
    }))
    void t
    setPaso('resumen')
  }
  const verResumen = async () => {
    await vaciarPendiente()
    await guardar({ pruebas, etapa: 'resumen' })
    irResumen(pruebas, tipo === 'completa' ? anamnesis : null, tipo)
  }

  const resultado = useMemo(() => rx ? evaluar(rx, tipo === 'completa' ? anamnesis : null, pruebas, edad, anterior) : null, [rx, anamnesis, pruebas, edad, anterior, tipo])

  // ── Cerrar: receta + campos del expediente actual ──
  const finalizar = async (irVenta: boolean) => {
    if (!rx || !consultaId || !paciente) return
    setCerrando(true); setAviso('')
    try {
      await vaciarPendiente()
      const d = pruebas.datos as Record<string, Record<string, Record<string, string> & Record<string, unknown>>>
      const ojoRx = (o: Ojo, add = '') => ({ esfera: o.esfera, cilindro: o.cilindro, eje: o.eje, add })
      const av = d.av || {}, avc = d.avc || {}
      const sc = (av.sc || {}) as Record<string, string>, cc = (av.cc || {}) as Record<string, string>
      const cerca = (avc.sc || {}) as Record<string, string>
      const lenso = (d.lenso || {}) as Record<string, unknown>, auto = (d.auto || {}) as Record<string, unknown>
      const obj = (arr: string[]) => Object.fromEntries(arr.filter(x => x !== 'Negados').map(k => [k, true]))
      const ok = await guardar({
        motivo: anamnesis.motivos.join(', '),
        sintomas_lista: anamnesis.sintomas, sintomas_obs: anamnesis.observaciones,
        antecedentes_oculares: obj(anamnesis.antOculares), antecedentes_medicos: obj(anamnesis.antPersonales),
        antecedentes_familiares: obj(anamnesis.antFamiliares),
        av_sc_od: sc.od ?? '', av_sc_oi: sc.oi ?? '',
        av_vl_od: rx.av_od || cc.od || '', av_vl_oi: rx.av_oi || cc.oi || '',
        av_vc_od: cerca.od ?? '', av_vc_oi: cerca.oi ?? '',
        lens_od: lenso.od ? ojoRx(lenso.od as Ojo, String(lenso.add ?? '')) : null,
        lens_oi: lenso.oi ? ojoRx(lenso.oi as Ojo, String(lenso.add ?? '')) : null,
        auto_od: auto.od ? ojoRx(auto.od as Ojo) : null, auto_oi: auto.oi ? ojoRx(auto.oi as Ojo) : null,
        rx_od: ojoRx(rx.od, rx.add), rx_oi: ojoRx(rx.oi, rx.add), rx_dp_od: rx.dp_od || rx.dp_total, rx_dp_oi: rx.dp_oi,
        diagnosticos: cierre.diagnosticos, observaciones_clinicas: anamnesis.observaciones,
        rec_clinicas: cierre.seguimientos.length ? [`Seguimiento: ${cierre.seguimientos.map(m => m === 1 ? '1 mes' : `${m} meses`).join(', ')}`] : [],
        estado: 'completada', paso_actual: 9, etapa: 'terminada', token_consultorio: null, token_expira: null,
      })
      if (!ok) throw new Error('No se pudo guardar la consulta')

      const receta: Record<string, unknown> = {
        consulta_id: consultaId, paciente_id: paciente.id,
        od_esfera: rx.od.esfera, od_cilindro: rx.od.cilindro, od_eje: rx.od.eje, od_add: rx.add,
        oi_esfera: rx.oi.esfera, oi_cilindro: rx.oi.cilindro, oi_eje: rx.oi.eje, oi_add: rx.add,
        dp_od: rx.dp_od || rx.dp_total, dp_oi: rx.dp_oi, dp: rx.dp_total,   // total: 60 en dp_od y dp_oi vacío (igual que la web)
        tipo: cierre.tipoReceta, optometrista: tipo === 'externa' ? externa.nombre : optometrista,
        observaciones: cierre.observaciones.toUpperCase(), diagnostico: cierre.diagnosticos.join(', '),
        origen: tipo === 'externa' ? 'externa' : 'propia',
      }
      if (tipo === 'externa') Object.assign(receta, { externa_quien: externa.quien, externa_nombre: externa.nombre.toUpperCase(), externa_fecha: externa.fecha || null })
      for (const k of Object.keys(receta)) if (receta[k] === '') receta[k] = null   // la base no acepta texto vacío en columnas numéricas
      const { data: ya } = await sb.from('recetas').select('id').eq('consulta_id', consultaId).limit(1)
      const r = ya?.[0]
        ? await sb.from('recetas').update(receta).eq('id', ya[0].id).select('id')
        : await sb.from('recetas').insert({ ...receta, fecha: tipo === 'externa' && externa.fecha ? externa.fecha : hoyLocal() }).select('id')
      if (r.error || !r.data?.length) throw new Error('No se pudo guardar la receta: ' + (r.error?.message ?? ''))

      if (irVenta) router.push(`/dashboard/ventas/nueva?paciente_id=${paciente.id}&nombre=${encodeURIComponent(paciente.nombre)}`)
      else router.push(`/dashboard/expedientes?id=${paciente.id}`)
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Error al guardar')
      setCerrando(false)
    }
  }

  // ── Pantallas ──
  const cab = paciente && (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <p className="text-[12.5px] text-zinc-500 truncate">{paciente.nombre}{edad != null ? ` · ${edad} años` : ''}{tipo ? ` · ${tipo === 'rapida' ? 'Consulta rápida' : tipo === 'completa' ? 'Consulta completa' : 'Receta externa'}` : ''}</p>
        <h1 className="text-xl font-semibold text-zinc-900">{({ tipo: 'Inicio de consulta', anamnesis: 'Anamnesis', pruebas: 'Pruebas de la consulta', consultorio: 'En consultorio', captura: 'Captura de pruebas', rapida: 'Consulta rápida', externa: 'Receta externa', resumen: 'Resumen y diagnóstico' } as Record<string, string>)[paso] ?? ''}</h1>
      </div>
      {consultaId && (
        <span className={`flex items-center gap-1.5 text-[12px] whitespace-nowrap mt-1 ${guardado === 'error' ? 'text-red-600' : 'text-zinc-500'}`}>
          {guardado === 'ok' && <><CloudCheck className="w-4 h-4 text-green-600" />Guardado</>}
          {guardado === 'guardando' && <><Loader2 className="w-4 h-4 animate-spin" />Guardando…</>}
          {guardado === 'error' && <><WifiOff className="w-4 h-4" />Sin guardar · revisa el internet</>}
        </span>
      )}
    </div>
  )
  const pasos = tipo === 'completa' && ['anamnesis', 'pruebas', 'consultorio', 'captura', 'resumen'].includes(paso) && (
    <div className="flex gap-1.5 mb-4 text-[12px]">
      {[['anamnesis', '1 · Anamnesis'], ['pruebas', '2 · Pruebas'], ['resumen', '3 · Resumen y diagnóstico']].map(([k, t], i) => {
        const nivel = paso === 'anamnesis' ? 0 : paso === 'resumen' ? 2 : 1
        return <span key={k} className={`flex-1 border-t-[3px] pt-1.5 ${i <= nivel ? 'border-[#0D9488]' : 'border-zinc-200'} ${i === nivel ? 'text-[#0D9488] font-semibold' : 'text-zinc-500'}`}>{t}</span>
      })}
    </div>
  )
  const barra = (izq: React.ReactNode, der: React.ReactNode) => (
    <div className="sticky bottom-0 z-10 -mx-4 px-4 py-3 mt-4 bg-white/95 backdrop-blur border-t border-zinc-200 flex gap-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>{izq}{der}</div>
  )
  const btnSec = 'px-4 py-3 rounded-xl border border-zinc-300 text-[14px] text-zinc-700 hover:bg-zinc-50'
  const btnPri = 'flex-1 py-3 rounded-xl bg-[#0B0E14] text-white text-[15px] font-semibold disabled:opacity-40'

  const prefs = (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-zinc-500">
      <span>Agudeza</span>
      <select value={unidadAV} onChange={e => cambiarUnidad(e.target.value as UnidadAV)} className="border border-zinc-300 rounded-lg px-2 py-1 text-[12px]">
        <option value="snellen">20/20</option><option value="decimal">Decimal</option><option value="logmar">LogMAR</option>
      </select>
      <span className="ml-2">Cilindro</span>
      <select value={cilPos ? 'pos' : 'neg'} onChange={e => cambiarCil(e.target.value === 'pos')} className="border border-zinc-300 rounded-lg px-2 py-1 text-[12px]">
        <option value="neg">Negativo (−)</option><option value="pos">Positivo (+)</option>
      </select>
    </div>
  )

  if (paso === 'cargando') return <div className="p-8 text-sm text-zinc-500">Cargando…</div>

  return (
    <div className="px-4 py-5 sm:px-6 max-w-3xl mx-auto">
      <button onClick={() => router.push(paciente ? `/dashboard/expedientes?id=${paciente.id}` : '/dashboard/expedientes')} className="flex items-center gap-1 text-[13px] text-zinc-500 mb-3 hover:text-zinc-800">
        <ArrowLeft className="w-4 h-4" /> Expedientes
      </button>
      {aviso && <div className="mb-3 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{aviso}</div>}

      {paso === 'alta' && (
        <AltaPaciente
          onCreado={p => { setPaciente(p); setPaso('tipo') }}
          onSoloGuardar={id => router.push(`/dashboard/expedientes?id=${id}`)}
          onAbrirExistente={id => router.push(`/dashboard/expedientes?id=${id}`)} />
      )}

      {paso === 'tipo' && paciente && (
        <div>
          {cab}
          <div className="flex flex-wrap items-center gap-2 mb-5 text-[12.5px]">
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 text-zinc-700"><UserCheck className="w-3.5 h-3.5 text-zinc-500" />Optometrista: <b className="font-semibold">{optometrista || '—'}</b></span>
            {anterior ? (
              <span className="px-3 py-1.5 rounded-full bg-zinc-100 text-zinc-700 tabular-nums">Última receta · {anterior.fecha} · OD {anterior.od.esfera || '—'} {anterior.od.cilindro} {anterior.od.eje && `× ${anterior.od.eje}°`} · OI {anterior.oi.esfera || '—'} {anterior.oi.cilindro} {anterior.oi.eje && `× ${anterior.oi.eje}°`}{anterior.add ? ` · ADD ${anterior.add}` : ''}</span>
            ) : <span className="px-3 py-1.5 rounded-full bg-zinc-100 text-zinc-500">Sin receta anterior</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              ['rapida', Zap, 'Rápida', '≈ 5 min', 'Agudeza, graduación nueva y DP en una sola pantalla.', ['Sin anamnesis', 'Receta anterior precargada']],
              ['completa', ClipboardList, 'Completa', '≈ 15–20 min', 'Anamnesis, rutina general y pruebas extra, con diagnóstico.', ['Papel o celular', 'Guía para el paciente']],
              ['externa', FileText, 'Receta externa', '≈ 1 min', 'Graduación de un oftalmólogo u otra óptica.', ['Sin agudeza visual', 'Queda marcada Externa']],
            ] as [Tipo, React.ElementType, string, string, string, string[]][]).map(([k, Icon, t, min, d, tags]) => {
              const ext = k === 'externa'
              return (
                <button key={k} onClick={() => elegirTipo(k)}
                  className={`group relative flex flex-col text-left p-5 rounded-2xl border bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_30px_-12px_rgba(0,0,0,0.18)] active:translate-y-0 ${ext ? 'border-violet-200 hover:border-violet-400' : 'border-zinc-200 hover:border-[#0D9488]'}`}>
                  <span className="flex items-center justify-between mb-4">
                    <span className={`w-11 h-11 rounded-xl flex items-center justify-center ${ext ? 'bg-violet-50 text-violet-700' : 'bg-teal-50 text-[#0D9488]'}`}><Icon className="w-5 h-5" /></span>
                    <span className="text-[11.5px] text-zinc-400 tabular-nums">{min}</span>
                  </span>
                  <span className="text-[16px] font-semibold text-zinc-900">{t}</span>
                  <span className="text-[13px] text-zinc-500 mt-1 leading-snug flex-1">{d}</span>
                  <span className="flex flex-wrap gap-1 mt-4">
                    {tags.map(x => <span key={x} className={`text-[11px] px-2 py-0.5 rounded-full ${ext ? 'bg-violet-50 text-violet-700' : 'bg-zinc-100 text-zinc-600'}`}>{x}</span>)}
                  </span>
                  <span className={`mt-4 text-[13px] font-semibold ${ext ? 'text-violet-700' : 'text-[#0D9488]'} opacity-70 group-hover:opacity-100 transition-opacity`}>Empezar →</span>
                </button>
              )
            })}
          </div>
          <div className="mt-2">
            <button onClick={() => router.push(`/dashboard/expedientes?id=${paciente.id}`)} className="w-full flex items-center gap-2 justify-center py-3 text-[13.5px] text-zinc-500 hover:text-zinc-800"><UserCheck className="w-4 h-4" />Solo registrar paciente</button>
          </div>
        </div>
      )}

      {paso === 'anamnesis' && (
        <div>
          {cab}{pasos}
          <AnamnesisForm a={anamnesis} onChange={a => { setAnamnesis(a); autoGuardar({ anamnesis: a }) }} onCopiarAnterior={anterior ? copiarAnamnesis : undefined} />
          {barra(<button onClick={() => setPaso('tipo')} className={btnSec}>← Atrás</button>, <button onClick={irPruebas} className={btnPri}>Siguiente: elegir pruebas →</button>)}
        </div>
      )}

      {paso === 'pruebas' && (
        <div>
          {cab}{pasos}
          <ElegirPruebas p={pruebas} onChange={cambiarPruebas} edad={edad} sintomas={anamnesis.sintomas} antecedentes={[...anamnesis.antPersonales, ...anamnesis.antFamiliares, ...anamnesis.antOculares]} />
          {barra(<button onClick={() => setPaso('anamnesis')} className={btnSec}>← Anamnesis</button>, <button onClick={() => setElegirCaptura(true)} className={btnPri}>Empezar →</button>)}
        </div>
      )}

      {elegirCaptura && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
          <button aria-label="Cerrar" onClick={() => setElegirCaptura(false)} className="absolute inset-0 bg-black/35" />
          <div className="relative w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl p-5">
            <p className="text-[12.5px] text-zinc-500">{paciente?.nombre} · {pruebas.orden.filter(id => pruebas.estado[id] !== 'omitida').length} pruebas · {optometrista}</p>
            <h2 className="text-[19px] font-semibold tracking-tight mb-4">¿Dónde vas a capturar las pruebas?</h2>
            <div className="rounded-2xl border border-zinc-200 divide-y divide-zinc-200 overflow-hidden">
              {([
                [empezarPapel, 'En la computadora, al salir', 'Apuntas en el consultorio y aquí lo pasas en una sola pantalla.'],
                [empezarCelular, 'En mi celular', 'Escaneas un código y se abre esta consulta, sin usuario ni contraseña. Todo aparece aquí al momento.'],
              ] as [() => void, string, string][]).map(([fn, t, d]) => (
                <button key={t} onClick={fn} className="group w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-zinc-50 transition-colors">
                  <span className="flex-1">
                    <span className="block text-[16px] font-semibold text-zinc-900">{t}</span>
                    <span className="block text-[13px] text-zinc-500 mt-0.5 leading-snug">{d}</span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-zinc-300 group-hover:text-zinc-700 group-hover:translate-x-0.5 transition" />
                </button>
              ))}
            </div>
            <button onClick={() => setElegirCaptura(false)} className="w-full mt-3 py-2 text-[13px] text-zinc-500">Cancelar</button>
          </div>
        </div>
      )}

      {paso === 'consultorio' && qr && (
        <div>
          {cab}{pasos}
          <EnConsultorio qr={qr} pruebas={pruebas} onTerminarCompu={terminarEnCompu} />
        </div>
      )}

      {paso === 'captura' && (
        <div>
          {cab}{pasos}
          <div className="flex items-center justify-between mb-3">{prefs}</div>
          <div className="space-y-3">
            {pruebas.orden.map((id, i) => {
              const pr = PRUEBA[id]; if (!pr) return null
              const off = pruebas.estado[id] === 'omitida'
              return (
                <section key={id} className={`bg-white border rounded-2xl p-4 ${off ? 'border-zinc-200 opacity-60' : 'border-zinc-200'}`}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[14px] font-semibold text-zinc-900 flex items-center gap-2">
                      <span className={`w-6 h-6 rounded-full text-[11.5px] flex items-center justify-center ${pruebas.estado[id] === 'realizada' ? 'bg-[#0D9488] text-white' : 'bg-zinc-100 text-zinc-500'}`}>{pruebas.estado[id] === 'realizada' ? <Check className="w-3.5 h-3.5" /> : i + 1}</span>
                      {pr.nombre}</h3>
                    <button onClick={() => omitir(id)} className="text-[12.5px] text-zinc-500 hover:text-zinc-800">{off ? 'Hacer esta prueba' : 'Omitir'}</button>
                  </div>
                  {!off && <CapturaPrueba id={id} datos={pruebas.datos[id]} onChange={d => cambiarDatos(id, d)} modo="teclado"
                    ctx={{ edad, auto: pruebas.datos.auto, unidadAV, cilPos }} />}
                </section>
              )
            })}
          </div>
          <button onClick={() => setAgregar(true)} className="w-full mt-3 py-3 rounded-2xl border border-dashed border-teal-300 text-[#0D9488] text-[14px] font-medium flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />Agregar prueba</button>
          {barra(<button onClick={() => setPaso('pruebas')} className={btnSec}>← Pruebas</button>, <button onClick={verResumen} className={btnPri}>Ver resumen y diagnóstico →</button>)}
        </div>
      )}

      {paso === 'rapida' && (
        <div>
          {cab}
          <div className="mb-3">{prefs}</div>
          <div className="space-y-3">
            <section className="bg-white border border-zinc-200 rounded-2xl p-4">
              <h3 className="text-[14px] font-semibold mb-2.5">Motivo</h3>
              <div className="flex flex-wrap gap-1.5">
                {MOTIVOS.map(m => {
                  const on = anamnesis.motivos.includes(m)
                  return <button key={m} onClick={() => { const a = { ...anamnesis, motivos: on ? anamnesis.motivos.filter(x => x !== m) : [...anamnesis.motivos, m] }; setAnamnesis(a); autoGuardar({ anamnesis: a }) }}
                    className={`px-3 py-1.5 rounded-full text-[13px] border ${on ? 'bg-teal-50 border-teal-300 text-[#0D9488] font-semibold' : 'border-zinc-300 text-zinc-600'}`}>{m}</button>
                })}
              </div>
            </section>
            {anterior && (
              <section className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="text-[13px] text-zinc-700"><b className="block text-[13.5px] text-zinc-900 mb-0.5">Última receta · {anterior.fecha}</b>
                  OD {anterior.od.esfera || '—'} {anterior.od.cilindro} {anterior.od.eje && `× ${anterior.od.eje}°`} · OI {anterior.oi.esfera || '—'} {anterior.oi.cilindro} {anterior.oi.eje && `× ${anterior.oi.eje}°`}{anterior.add ? ` · ADD ${anterior.add}` : ''}</div>
                <button onClick={() => cambiarDatos('subj', { ...(pruebas.datos.subj || {}), od: { ...anterior.od }, oi: { ...anterior.oi } })} className="text-[13px] text-[#0D9488] font-medium whitespace-nowrap">Usar como base</button>
              </section>
            )}
            {pruebas.orden.map(id => (
              <section key={id} className="bg-white border border-zinc-200 rounded-2xl p-4">
                <h3 className="text-[14px] font-semibold mb-3">{id === 'subj' ? 'Graduación nueva' : PRUEBA[id]?.nombre}</h3>
                <CapturaPrueba id={id} datos={pruebas.datos[id]} onChange={d => cambiarDatos(id, d)} modo="teclado" ctx={{ edad, auto: undefined, unidadAV, cilPos }} />
              </section>
            ))}
          </div>
          {barra(<button onClick={() => setPaso('tipo')} className={btnSec}>← Atrás</button>, <button onClick={verResumen} className={btnPri}>Ver resumen →</button>)}
        </div>
      )}

      {paso === 'externa' && (
        <div>
          {cab}
          <div className="space-y-3">
            <section className="bg-violet-50/50 border border-violet-200 rounded-2xl p-4 space-y-3">
              <p className="text-[13px] text-violet-800">Esta graduación no es nuestra: queda marcada como <b>Externa</b> en el expediente. No se captura agudeza visual.</p>
              <div className="flex flex-wrap gap-1.5">
                {['Oftalmólogo', 'Otra óptica', 'Otro'].map(q => (
                  <button key={q} onClick={() => { const e = { ...externa, quien: q }; setExterna(e); cambiarDatos('externa', e) }}
                    className={`px-3 py-1.5 rounded-full text-[13px] border ${externa.quien === q ? 'bg-violet-600 border-violet-600 text-white font-semibold' : 'border-violet-200 text-violet-700 bg-white'}`}>{q}</button>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                <input value={externa.nombre} onChange={e => { const x = { ...externa, nombre: e.target.value }; setExterna(x); cambiarDatos('externa', x) }} placeholder="Nombre del doctor u óptica"
                  className="px-3 py-2.5 text-[14px] border border-zinc-300 rounded-xl bg-white" />
                <input type="date" value={externa.fecha} onChange={e => { const x = { ...externa, fecha: e.target.value }; setExterna(x); cambiarDatos('externa', x) }}
                  className="px-3 py-2.5 text-[14px] border border-zinc-300 rounded-xl bg-white" />
              </div>
            </section>
            <section className="bg-white border border-zinc-200 rounded-2xl p-4">
              <h3 className="text-[14px] font-semibold mb-3">Graduación de la receta</h3>
              <TablaRx d={pruebas.datos.subj || {}} onChange={d => cambiarDatos('subj', d)} modo="teclado" cilPos={cilPos} />
              <div className="grid grid-cols-3 gap-2 max-w-sm mt-2">
                <label className="text-[11.5px] text-zinc-500">ADD<CampoGrad modo="teclado" tipo="add" valor={String((pruebas.datos.add || {}).add ?? '')} onChange={v => cambiarDatos('add', { add: v })} titulo="ADD" /></label>
                <label className="text-[11.5px] text-zinc-500">DP total<CampoGrad modo="teclado" tipo="dp" valor={String((pruebas.datos.dp || {}).total ?? '')} onChange={v => cambiarDatos('dp', { modo: 'total', total: v })} titulo="DP" /></label>
              </div>
            </section>
          </div>
          {barra(<button onClick={() => setPaso('tipo')} className={btnSec}>← Atrás</button>, <button onClick={verResumen} className={btnPri}>Ver resumen →</button>)}
        </div>
      )}

      {paso === 'resumen' && rx && resultado && (
        <div>
          {cab}{pasos}
          <ResumenExamen rx={rx} setRx={setRx} res={resultado} cierre={cierre} setCierre={setCierre} anterior={anterior}
            pruebas={tipo === 'completa' ? pruebas : null} unidadAV={unidadAV} cilPos={cilPos} externa={tipo === 'externa'}
            guardando={cerrando} onGuardar={() => finalizar(false)} onVenta={() => finalizar(true)}
            onAtras={() => setPaso(tipo === 'rapida' ? 'rapida' : tipo === 'externa' ? 'externa' : 'captura')} />
        </div>
      )}

      {agregar && <AgregarPrueba yaEstan={pruebas.orden.filter(id => pruebas.estado[id] !== 'omitida')} sintomas={anamnesis.sintomas}
        antecedentes={[...anamnesis.antPersonales, ...anamnesis.antFamiliares]} onAgregar={agregarPrueba} onCerrar={() => setAgregar(false)} />}
    </div>
  )
}

// Pantalla de la compu mientras la optometrista captura en su celular
function EnConsultorio({ qr, pruebas, onTerminarCompu }: { qr: { token: string; expira: string }; pruebas: PruebasEstado; onTerminarCompu: () => void }) {
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 1000); return () => clearInterval(t) }, [])
  const url = typeof window !== 'undefined' ? `${window.location.origin}/c/${qr.token}` : ''
  const resta = Math.max(0, new Date(qr.expira).getTime() - ahora)
  const min = Math.floor(resta / 60000), seg = Math.floor((resta % 60000) / 1000)
  const svg = useMemo(() => url ? qrSvg(url, 200) : '', [url])
  const hechas = pruebas.orden.filter(id => pruebas.estado[id] === 'realizada').length
  const activas = pruebas.orden.filter(id => pruebas.estado[id] !== 'omitida').length
  return (
    <div className="grid sm:grid-cols-[auto_1fr] gap-4">
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col items-center">
        <div className="rounded-xl overflow-hidden border border-zinc-100" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-[13px] text-zinc-600 mt-3 text-center">Escanéalo con la cámara del celular</p>
        <p className={`text-[12px] mt-1 tabular-nums ${resta < 10 * 60000 ? 'text-amber-600' : 'text-zinc-400'}`}>{resta > 0 ? `Vence en ${min}:${String(seg).padStart(2, '0')}` : 'El código venció'}</p>
      </div>
      <div className="bg-white border border-zinc-200 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[14px] font-semibold">En consultorio · {hechas} de {activas}</span>
          <span className="flex items-center gap-1.5 text-[12px] text-green-700"><span className="w-2 h-2 rounded-full bg-green-600 animate-pulse" />en vivo</span>
        </div>
        <div className="divide-y divide-zinc-100">
          {pruebas.orden.map(id => {
            const e = pruebas.estado[id]
            return <p key={id} className={`py-2 text-[13.5px] flex items-center gap-2 ${e === 'omitida' ? 'text-zinc-400 line-through' : e === 'realizada' ? 'text-zinc-900' : 'text-zinc-500'}`}>
              <span className={`w-4 text-center ${e === 'realizada' ? 'text-[#0D9488]' : ''}`}>{e === 'realizada' ? '✓' : e === 'omitida' ? '–' : '○'}</span>{PRUEBA[id]?.nombre}</p>
          })}
        </div>
        <p className="text-[12.5px] text-zinc-500 mt-3">Cuando la optometrista toque <b>Terminar consulta</b> en el celular, aquí se abre solo el Resumen.</p>
        <button onClick={onTerminarCompu} className="mt-3 text-[13px] text-[#0D9488] font-medium">Terminar en la computadora</button>
      </div>
    </div>
  )
}
