'use client'

// Garantía por cambio de graduación: página de 5 pasos, de la venta original a la hoja de laboratorio.
// Se llega desde Expedientes (botón Garantía → Cambio de graduación). Guarda la receta nueva en el
// expediente y crea la orden de laboratorio como garantía, sin costo para el paciente.
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Check, Printer, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { hoyLocal } from '@/lib/fecha'
import { getSucursalActual, getUsuarioLocal } from '@/lib/session'
import { textoOjo, graduacionLab, esParMonofocal, tieneAdicion, type UsoMonofocal } from '@/lib/graduacion'
import { PrintModal, rowToOrden, COLUMNAS_ORDEN_PUBLICAS } from '../../laboratorio/ImprimirOrden'
import type { OrdenLab } from '../../laboratorio/tipos'

const DIAS_GARANTIA = 60
const PASOS = ['Venta original', 'Nueva graduación', 'Motivo', 'Crear orden', 'Imprimir']
const MOTIVOS = ['No se adaptó a la graduación', 'La graduación cambió', 'Error al tomar la graduación', 'Otro']
const TIPOS = ['Lejos', 'Cerca', 'Progresivo', 'Bifocal'] as const

type Receta = {
  fecha: string; tipo: string
  od_esfera: string; od_cilindro: string; od_eje: string; od_add: string
  oi_esfera: string; oi_cilindro: string; oi_eje: string; oi_add: string
  dp: string; optometrista: string; observaciones: string
}
type Datos = {
  venta: { id: string; folio: string; fecha: string; sucursal: string; items: string[]; dias: number }
  paciente: { id: string; nombre: string; telefono: string }
  anterior: Receta | null
  abiertas: string[]   // garantías de esta venta que aún no se entregan
  orden: { folio: string; tipoMica: string; tratamiento: string; armazon: string; descripcionArmazon: string; altura: string } | null
}

const vacia = (): Receta => ({
  fecha: hoyLocal(), tipo: 'Lejos', od_esfera: '', od_cilindro: '', od_eje: '', od_add: '',
  oi_esfera: '', oi_cilindro: '', oi_eje: '', oi_add: '', dp: '', optometrista: '', observaciones: '',
})
const s = (v: unknown) => (v == null ? '' : String(v))
const n = (v: string) => parseFloat((v || '').replace(',', '.'))
const fechaTxt = (f: string) => f ? new Date(f.slice(0, 10) + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

// Clasifica los productos de la venta cuando no hay orden de laboratorio previa
const esMica = (t: string) => ['mica', 'monofocal', 'progres', 'bifocal', 'transitions'].some(k => t.toLowerCase().includes(k))
const esFiltro = (t: string) => ['filtro', 'antirreflej', 'blue', 'fotocrom', 'polariz', 'tinte', 'crizal'].some(k => t.toLowerCase().includes(k))

function Contenido() {
  const router = useRouter()
  const sp = useSearchParams()
  const ventaId = sp.get('venta') || ''
  const volverA = sp.get('from') || '/dashboard/expedientes'

  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [paso, setPaso] = useState(1)
  const [rx, setRx] = useState<Receta>(vacia())
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [uso, setUso] = useState<{ uso: UsoMonofocal | null; valor: string }>({ uso: null, valor: '' })
  const [motivo, setMotivo] = useState('')
  const [motivoOtro, setMotivoOtro] = useState('')
  const [notas, setNotas] = useState('')
  const [altura, setAltura] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [creada, setCreada] = useState<OrdenLab | null>(null)
  const [imprimir, setImprimir] = useState(false)

  // ── Carga: venta, paciente, receta anterior y la orden de laboratorio original ──
  useEffect(() => {
    if (!ventaId) { setTimeout(() => setError('Falta la venta.'), 0); return }
    let vivo = true
    ;(async () => {
      const sb = createClient()
      const { data: v, error: ev } = await sb.from('ventas')
        .select('id, folio, created_at, sucursal, estado, paciente_id, paciente_nombre, ventas_items(nombre)')
        .eq('id', ventaId).maybeSingle()
      if (!vivo) return
      if (ev || !v) { setError('No se encontró la venta.'); return }
      if (!v.paciente_id) { setError('La venta no está ligada a un expediente.'); return }
      const [p, r, o] = await Promise.all([
        sb.from('pacientes').select('id, nombre, apellido, telefono').eq('id', v.paciente_id).maybeSingle(),
        sb.from('recetas').select('*').eq('paciente_id', v.paciente_id).order('fecha', { ascending: false }).limit(1),
        sb.from('ordenes_lab').select(COLUMNAS_ORDEN_PUBLICAS).or(`venta_id.eq.${v.id},folio_venta.eq.${v.folio}`)
          .order('created_at', { ascending: true }).limit(20),
      ])
      if (!vivo) return
      const items = ((v.ventas_items ?? []) as { nombre: string }[]).map(i => i.nombre)
      const ant = (r.data?.[0] ?? null) as Record<string, unknown> | null
      const ordenes = (o.data ?? []) as unknown as Record<string, unknown>[]
      const orig = ordenes.find(x => !x.es_garantia) ?? ordenes[0] ?? null
      const abiertas = ordenes.filter(x => x.es_garantia && x.estado !== 'entregado' && !x.archivado).map(x => s(x.folio))
      const micas = items.filter(esMica), filtros = items.filter(i => esFiltro(i) && !esMica(i))
      const armz = items.find(i => !esMica(i) && !esFiltro(i)) ?? ''
      const anterior: Receta | null = ant ? {
        fecha: s(ant.fecha), tipo: s(ant.tipo) || 'Lejos',
        od_esfera: s(ant.od_esfera), od_cilindro: s(ant.od_cilindro), od_eje: s(ant.od_eje), od_add: s(ant.od_add),
        oi_esfera: s(ant.oi_esfera), oi_cilindro: s(ant.oi_cilindro), oi_eje: s(ant.oi_eje), oi_add: s(ant.oi_add),
        dp: s(ant.dp), optometrista: s(ant.optometrista), observaciones: '',
      } : null
      const orden = orig ? {
        folio: s(orig.folio), tipoMica: s(orig.tipo_mica), tratamiento: s(orig.tratamiento),
        armazon: s(orig.armazon) || 'propio', descripcionArmazon: s(orig.descripcion_armazon), altura: s(orig.altura),
      } : {
        folio: '', tipoMica: micas.join(' + '), tratamiento: filtros.join(' + '),
        armazon: armz ? 'comprado' : 'propio', descripcionArmazon: armz, altura: '',
      }
      setDatos({
        venta: { id: s(v.id), folio: s(v.folio), fecha: s(v.created_at), sucursal: s(v.sucursal), items, dias: Math.floor((Date.now() - new Date(s(v.created_at)).getTime()) / 86_400_000) },
        paciente: { id: s(v.paciente_id), nombre: p.data ? `${p.data.nombre ?? ''} ${p.data.apellido ?? ''}`.trim() : s(v.paciente_nombre), telefono: s(p.data?.telefono) },
        anterior, orden, abiertas,
      })
      // La receta nueva arranca con el tipo de lente que ya usa y su DP/ADD
      const micaU = orden.tipoMica.toUpperCase()
      const tipo = /PROGRESIV/.test(micaU) ? 'Progresivo' : /BIFOCAL/.test(micaU) ? 'Bifocal' : (anterior?.tipo || 'Lejos')
      let opt = ''
      try { opt = JSON.parse(localStorage.getItem('optios_demo_user') || '{}').nombreReceta || '' } catch { /* noop */ }
      setRx({ ...vacia(), tipo, dp: anterior?.dp || '', od_add: anterior?.od_add || '', oi_add: anterior?.oi_add || '', optometrista: opt })
      setAltura(orden.altura)
    })()
    return () => { vivo = false }
  }, [ventaId])

  const dias = datos?.venta.dias ?? 0
  const vigente = dias < DIAS_GARANTIA
  const pideUso = !!datos?.orden && esParMonofocal([datos.orden.tipoMica]) && tieneAdicion(rx)
  const valorUso = n(uso.valor)
  const usoListo = !pideUso || (!!uso.uso && (uso.uso !== 'personalizada' || (valorUso > 0 && valorUso <= 4)))
  const conAdd = rx.tipo === 'Progresivo' || rx.tipo === 'Bifocal' || !!rx.od_add || !!rx.oi_add
  const gLab = useMemo(() => graduacionLab(rx, pideUso ? uso.uso : null, uso.uso === 'personalizada' ? valorUso : null), [rx, pideUso, uso, valorUso])
  const motivoFinal = motivo === 'Otro' ? motivoOtro.trim() : motivo

  const validarRx = () => {
    const e: Record<string, string> = {}
    if (!rx.od_esfera.trim()) e.od_esfera = 'Requerido'
    if (!rx.oi_esfera.trim()) e.oi_esfera = 'Requerido'
    if (!rx.dp.trim()) e.dp = 'Requerido'
    if (n(rx.od_cilindro) && !rx.od_eje.trim()) e.od_eje = 'Requerido'
    if (n(rx.oi_cilindro) && !rx.oi_eje.trim()) e.oi_eje = 'Requerido'
    setErrores(e)
    return Object.keys(e).length === 0 && usoListo
  }
  const puede = (p: number) => p === 1 ? vigente : p === 2 ? true : p === 3 ? !!motivoFinal : true
  const siguiente = () => {
    if (paso === 2 && !validarRx()) return
    if (!puede(paso)) return
    setPaso(p => p + 1)
  }

  // ── Confirmar: receta + orden de laboratorio ──
  const confirmar = async () => {
    if (!datos || guardando) return
    if (datos.abiertas.length && !confirm(`Esta venta ya tiene una garantía abierta (${datos.abiertas.join(', ')}). ¿Crear otra orden de todos modos?`)) return
    setGuardando(true)
    try {
      const sb = createClient()
      const { error: er } = await sb.from('recetas').insert({
        paciente_id: datos.paciente.id, fecha: rx.fecha, tipo: rx.tipo,
        od_esfera: rx.od_esfera, od_cilindro: rx.od_cilindro, od_eje: rx.od_eje, od_add: rx.od_add,
        oi_esfera: rx.oi_esfera, oi_cilindro: rx.oi_cilindro, oi_eje: rx.oi_eje, oi_add: rx.oi_add,
        dp: rx.dp, optometrista: rx.optometrista, observaciones: rx.observaciones || `Garantía por cambio de graduación · ${datos.venta.folio}`,
      })
      if (er) throw new Error('No se pudo guardar la receta: ' + er.message)

      const { data: ult } = await sb.from('ordenes_lab').select('folio').ilike('folio', 'L-%').order('folio', { ascending: false }).limit(1)
      const nL = ult?.[0]?.folio ? parseInt(String(ult[0].folio).replace(/\D/g, '')) + 1 : 1
      const folio = `L-${String(nL).padStart(4, '0')}`
      const creadoPor = getUsuarioLocal()?.nombre ?? ''
      const { data: ins, error: eo } = await sb.from('ordenes_lab').insert({
        folio, folio_venta: datos.venta.folio, venta_id: datos.venta.id,
        paciente_id: datos.paciente.id, paciente: datos.paciente.nombre, telefono: datos.paciente.telefono,
        sucursal: getSucursalActual(), laboratorio: '',
        tipo_mica: datos.orden?.tipoMica ?? '', armazon: datos.orden?.armazon ?? 'propio', descripcion_armazon: datos.orden?.descripcionArmazon ?? '',
        od: textoOjo(gLab.od.esf, gLab.od.cil, gLab.od.eje), oi: textoOjo(gLab.oi.esf, gLab.oi.cil, gLab.oi.eje), add_graduacion: gLab.add,
        dp: rx.dp, altura, tratamiento: datos.orden?.tratamiento ?? '', color_tratamiento: '', urgente: false,
        fecha_ingreso: hoyLocal(), fecha_promesa: new Date(Date.now() + 7 * 86_400_000).toISOString().split('T')[0],
        estado: 'recibido', costo_lab: 0, precio_cliente: 0, anticipo: 0,
        notas, creado_por: creadoPor, es_garantia: true, folio_origen: datos.orden?.folio || null,
        motivo_problema: `Cambio de graduación: ${motivoFinal}`,
      }).select(COLUMNAS_ORDEN_PUBLICAS).single()
      if (eo || !ins) throw new Error('Se guardó la receta, pero no se pudo crear la orden: ' + (eo?.message ?? ''))
      const row = ins as unknown as Record<string, unknown>
      await sb.from('ordenes_lab_historial').insert({
        orden_id: row.id, evento: 'estado', estado_antes: null, estado_despues: 'recibido', registrado_por: creadoPor,
        notas: `Garantía por cambio de graduación (${motivoFinal}) · venta ${datos.venta.folio}`,
      })
      setCreada(rowToOrden(row, 0))
      setPaso(5)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error al crear la garantía.')
    } finally { setGuardando(false) }
  }

  // ── UI ──
  if (error) return (
    <div className="max-w-xl mx-auto p-6">
      <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center">
        <AlertCircle className="w-6 h-6 text-amber-500 mx-auto mb-2" />
        <p className="text-sm text-zinc-700">{error}</p>
        <button onClick={() => router.push(volverA)} className="mt-4 text-sm font-semibold text-teal-700">Regresar</button>
      </div>
    </div>
  )
  if (!datos) return <div className="p-6 text-sm text-zinc-400">Cargando…</div>

  const inp = (k: keyof Receta, ph = '') => (
    <div>
      <input value={rx[k]} placeholder={ph} inputMode="decimal"
        onChange={e => { const v = e.target.value; setRx(r => ({ ...r, [k]: v })) }}
        className={`w-full border rounded-lg px-2 py-2 text-center text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 ${errores[k] ? 'border-red-300 bg-red-50/40' : 'border-zinc-200'}`} />
    </div>
  )
  const antes = (k: keyof Receta) => {
    const a = datos.anterior?.[k] ?? ''
    const cambio = a !== '' && rx[k] !== '' && n(a) !== n(rx[k])
    return <span className={`block text-[11px] mt-1 ${cambio ? 'text-amber-700 font-semibold' : 'text-zinc-400'}`}>antes {a || '—'}</span>
  }
  const kv = (k: string, v: string) => (
    <div className="flex justify-between gap-3 text-[13px] py-1.5 border-b border-zinc-100 last:border-0">
      <span className="text-zinc-500">{k}</span><span className="font-semibold text-zinc-800 text-right tabular-nums">{v || '—'}</span>
    </div>
  )
  const caja = (t: string, hijos: React.ReactNode) => (
    <div className="border border-zinc-100 rounded-xl p-4 bg-zinc-50/50">
      <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide mb-2">{t}</p>{hijos}
    </div>
  )
  const a = datos.anterior

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-5 pb-28">
      <button onClick={() => router.push(volverA)} className="flex items-center gap-1 text-[13px] text-zinc-500 hover:text-zinc-800 mb-3">
        <ArrowLeft className="w-4 h-4" /> Regresar
      </button>
      <h1 className="text-xl font-semibold text-zinc-900">Garantía · Cambio de graduación</h1>
      <p className="text-[13px] text-zinc-500 mt-0.5">{datos.paciente.nombre} · Venta {datos.venta.folio}</p>

      {/* Avance */}
      <div className="flex gap-1.5 mt-4 mb-4">
        {PASOS.map((t, i) => {
          const k = i + 1
          const hecho = k < paso || (!!creada && k < 5)
          return (
            <button key={t} type="button" disabled={!!creada || k > paso} onClick={() => setPaso(k)} className="flex-1 text-left disabled:cursor-default">
              <span className={`block h-1 rounded-full ${hecho ? 'bg-[#0D9488]' : k === paso ? 'bg-[#0B0E14]' : 'bg-zinc-200'}`} />
              <span className={`hidden sm:block text-[11.5px] mt-1.5 ${k === paso ? 'text-zinc-900 font-semibold' : hecho ? 'text-teal-700' : 'text-zinc-400'}`}>{k}. {t}</span>
            </button>
          )
        })}
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl">
        <div className="p-5 min-h-[340px]">
          {paso === 1 && <>
            <h2 className="text-base font-semibold">Venta original</h2>
            <p className="text-[12.5px] text-zinc-500 mb-4">Revise que sea la venta correcta antes de continuar.</p>
            {datos.abiertas.length > 0 && (
              <p className="mb-4 text-[12.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Esta venta ya tiene una garantía abierta: {datos.abiertas.join(', ')}. Revise en Laboratorio antes de crear otra.
              </p>
            )}
            {!vigente && (
              <p className="mb-4 text-[12.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Esta venta tiene {dias} días; el plazo de garantía es de {DIAS_GARANTIA} días.
              </p>
            )}
            <div className="grid md:grid-cols-2 gap-3">
              {caja(`Venta ${datos.venta.folio}`, <>
                {kv('Fecha', fechaTxt(datos.venta.fecha))}
                {kv('Sucursal', datos.venta.sucursal)}
                {kv('Mica', datos.orden?.tipoMica ?? '')}
                {kv('Tratamiento', datos.orden?.tratamiento ?? '')}
                {kv('Armazón', datos.orden?.armazon === 'propio' ? 'Del paciente' : datos.orden?.descripcionArmazon ?? '')}
                {kv('Días desde la venta', `${dias}${vigente ? ' (dentro de garantía)' : ''}`)}
              </>)}
              {caja(a ? `Graduación anterior · ${fechaTxt(a.fecha)}` : 'Graduación anterior', a ? <>
                {kv('OD', textoOjo(a.od_esfera, a.od_cilindro, a.od_eje))}
                {kv('OI', textoOjo(a.oi_esfera, a.oi_cilindro, a.oi_eje))}
                {kv('ADD', a.od_add || a.oi_add)}
                {kv('DP', a.dp ? `${a.dp} mm` : '')}
                {kv('Tipo', a.tipo)}
                {kv('Optometrista', a.optometrista)}
              </> : <p className="text-[12.5px] text-zinc-500">El paciente no tiene receta registrada.</p>)}
            </div>
          </>}

          {paso === 2 && <>
            <h2 className="text-base font-semibold">Nueva graduación</h2>
            <p className="text-[12.5px] text-zinc-500 mb-4">Capture la graduación del nuevo examen. Debajo de cada campo se ve el valor anterior; en ámbar, lo que cambió.</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2 mb-4 text-[12.5px] text-zinc-500">
              <label className="flex items-center gap-1.5">Tipo de lente:
                <select value={rx.tipo} onChange={e => setRx(r => ({ ...r, tipo: e.target.value }))}
                  className="bg-transparent font-semibold text-zinc-900 border-b border-dashed border-zinc-400 focus:outline-none">
                  {TIPOS.map(t => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1.5">Fecha:
                <input type="date" value={rx.fecha} onChange={e => setRx(r => ({ ...r, fecha: e.target.value }))} className="font-semibold text-zinc-900 bg-transparent focus:outline-none" />
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-sm">
                <thead><tr className="text-[11px] text-zinc-500">
                  <th className="w-12" /><th className="font-semibold pb-1">Esfera</th><th className="font-semibold pb-1">Cilindro</th><th className="font-semibold pb-1">Eje</th>
                  {conAdd && <th className="font-semibold pb-1">ADD</th>}
                </tr></thead>
                <tbody>
                  {(['od', 'oi'] as const).map(o => (
                    <tr key={o} className="align-top">
                      <td className="pt-2.5 font-bold text-zinc-700">{o.toUpperCase()}</td>
                      <td className="p-1">{inp(`${o}_esfera`, '-2.00')}{antes(`${o}_esfera`)}</td>
                      <td className="p-1">{inp(`${o}_cilindro`, '-0.75')}{antes(`${o}_cilindro`)}</td>
                      <td className="p-1">{inp(`${o}_eje`, '180')}{antes(`${o}_eje`)}</td>
                      {conAdd && <td className="p-1">{inp(`${o}_add`, '+2.00')}{antes(`${o}_add`)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mt-3">
              <label className="text-[11.5px] font-semibold text-zinc-500">DP (mm)
                <input value={rx.dp} onChange={e => setRx(r => ({ ...r, dp: e.target.value }))} inputMode="decimal"
                  className={`mt-1 w-full border rounded-lg px-3 py-2 text-sm font-normal ${errores.dp ? 'border-red-300' : 'border-zinc-200'}`} /></label>
              <label className="text-[11.5px] font-semibold text-zinc-500">Altura (mm, opcional)
                <input value={altura} onChange={e => setAltura(e.target.value)} inputMode="decimal" className="mt-1 w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm font-normal" /></label>
              <label className="text-[11.5px] font-semibold text-zinc-500">Optometrista
                <input value={rx.optometrista} onChange={e => setRx(r => ({ ...r, optometrista: e.target.value }))} className="mt-1 w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm font-normal" /></label>
            </div>
            {pideUso && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                <p className="text-xs font-bold text-amber-800">Monofocal: ¿para qué visión es?</p>
                <p className="text-[11px] text-amber-700/80 mt-0.5">La receta trae adición y la mica es monofocal. Elija para calcular la graduación que va al laboratorio.</p>
                <div className="grid grid-cols-3 gap-1.5 mt-2.5 max-w-md">
                  {([['lejos', 'Visión lejana'], ['cerca', 'Visión cercana'], ['personalizada', 'Personalizada']] as const).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setUso(p => ({ ...p, uso: k }))}
                      className={`py-2 rounded-md text-xs font-semibold border ${uso.uso === k ? 'bg-[#0B0E14] text-white border-[#0B0E14]' : 'bg-white text-zinc-700 border-zinc-200'}`}>{l}</button>
                  ))}
                </div>
                {uso.uso === 'personalizada' && (
                  <input value={uso.valor} onChange={e => setUso(p => ({ ...p, valor: e.target.value.replace(/[^\d.,]/g, '') }))} placeholder="Suma a la esfera, ej. 1.00"
                    className="mt-2.5 w-52 border border-zinc-200 rounded-md px-2.5 py-1.5 text-sm bg-white" />
                )}
              </div>
            )}
            <p className="text-[12px] text-zinc-500 mt-4">La mica se mantiene: <span className="font-semibold text-zinc-800">{datos.orden?.tipoMica || 'la de la venta'}</span>{datos.orden?.tratamiento ? ` con ${datos.orden.tratamiento}` : ''}.</p>
            {Object.keys(errores).length > 0 && <p className="text-[12px] text-red-600 mt-2">Complete los campos marcados en rojo.</p>}
          </>}

          {paso === 3 && <>
            <h2 className="text-base font-semibold">Motivo</h2>
            <p className="text-[12.5px] text-zinc-500 mb-4">Queda registrado en la orden y en el historial del paciente.</p>
            <div className="flex flex-col gap-2 max-w-lg">
              {MOTIVOS.map(m => (
                <label key={m} className={`flex items-center gap-2.5 border rounded-lg px-3 py-2.5 text-sm cursor-pointer ${motivo === m ? 'border-[#0D9488] bg-teal-50/50' : 'border-zinc-200'}`}>
                  <input type="radio" name="motivo" checked={motivo === m} onChange={() => setMotivo(m)} className="accent-[#0D9488]" /> {m}
                </label>
              ))}
              {motivo === 'Otro' && <input value={motivoOtro} onChange={e => setMotivoOtro(e.target.value)} placeholder="Describa el motivo"
                className="border border-zinc-200 rounded-lg px-3 py-2 text-sm" />}
              <textarea value={notas} onChange={e => setNotas(e.target.value)} rows={3} placeholder="Notas para el laboratorio (opcional)"
                className="mt-1 border border-zinc-200 rounded-lg px-3 py-2 text-sm resize-none" />
            </div>
          </>}

          {paso === 4 && <>
            <h2 className="text-base font-semibold">Crear orden de laboratorio</h2>
            <p className="text-[12.5px] text-zinc-500 mb-4">Revise los datos. Al crear la orden se guarda la receta nueva en el expediente y la orden queda en Laboratorio como garantía.</p>
            <div className="grid md:grid-cols-2 gap-3">
              {caja('Receta nueva', <>
                {kv('OD', textoOjo(rx.od_esfera, rx.od_cilindro, rx.od_eje))}
                {kv('OI', textoOjo(rx.oi_esfera, rx.oi_cilindro, rx.oi_eje))}
                {kv('ADD', rx.od_add || rx.oi_add)}
                {kv('DP', `${rx.dp} mm`)}
                {kv('Tipo', rx.tipo)}
              </>)}
              {caja('Orden de laboratorio', <>
                {kv('Tipo', 'Garantía · cambio de graduación')}
                {kv('Venta', datos.venta.folio)}
                {kv('Mica', datos.orden?.tipoMica ?? '')}
                {kv('Armazón', datos.orden?.armazon === 'propio' ? 'Del paciente' : datos.orden?.descripcionArmazon ?? '')}
                {pideUso && kv('Va al laboratorio', `OD ${textoOjo(gLab.od.esf, gLab.od.cil, gLab.od.eje)} · OI ${textoOjo(gLab.oi.esf, gLab.oi.cil, gLab.oi.eje)}`)}
                {kv('Motivo', motivoFinal)}
                {kv('Cobro al paciente', 'Sin costo')}
              </>)}
            </div>
          </>}

          {paso === 5 && creada && (
            <div className="max-w-md mx-auto text-center py-6">
              <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center mx-auto mb-3"><Check className="w-5 h-5" /></div>
              <h2 className="text-base font-semibold text-zinc-900">Orden {creada.folio} creada</h2>
              <p className="text-[13px] text-zinc-500 mt-1">
                Garantía de {datos.paciente.nombre} · venta {datos.venta.folio}. La receta nueva ya está en su expediente.
              </p>
              <p className="text-[13px] text-zinc-700 font-medium mt-5">¿Desea imprimir la hoja de laboratorio ahora?</p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center mt-3">
                <button onClick={() => setImprimir(true)} className="flex items-center justify-center gap-1.5 bg-[#0B0E14] text-white rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-zinc-800">
                  <Printer className="w-4 h-4" /> Imprimir ahora
                </button>
                <button onClick={() => router.push(volverA)} className="border border-zinc-200 rounded-lg px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
                  Imprimir después
                </button>
              </div>
              <p className="text-[12px] text-zinc-400 mt-4">Si la imprime después, la encuentra en Laboratorio, en “Por enviar”.</p>
            </div>
          )}
        </div>

        {paso < 5 && (
          <div className="flex items-center justify-between px-5 py-3.5 border-t border-zinc-100">
            {paso > 1 ? <button onClick={() => setPaso(p => p - 1)} className="border border-zinc-200 rounded-lg px-4 py-2 text-sm font-semibold text-zinc-700">Atrás</button> : <span />}
            <span className="text-xs text-zinc-400">Paso {paso} de 5</span>
            {paso === 4
              ? <button onClick={confirmar} disabled={guardando} className="bg-[#0D9488] text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">{guardando ? 'Creando…' : 'Crear orden de laboratorio'}</button>
              : <button onClick={siguiente} disabled={!puede(paso)} className="bg-[#0B0E14] text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-35">Continuar</button>}
          </div>
        )}
      </div>

      {imprimir && creada && <PrintModal orden={creada} onClose={() => setImprimir(false)} />}
    </div>
  )
}

export default function GarantiaGraduacionPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-zinc-400">Cargando…</div>}><Contenido /></Suspense>
}
