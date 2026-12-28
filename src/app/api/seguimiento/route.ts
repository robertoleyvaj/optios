import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, TIENDA } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// ─────────────────────────────────────────────────────────────
// Seguimiento (Expedientes → Seguimiento) · lista de llamadas de la semana.
// Lee la Agenda (citas) y las recetas (revisión anual, incluye OptikSoft). Escribe solo en
// seg_contactos y, al confirmar o cancelar una cita, el estado de esa cita (igual que la Agenda).
// ─────────────────────────────────────────────────────────────
const fechaOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const hoyTJ = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
const sumar = (f: string, n: number) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const lunesDe = (f: string) => { const w = new Date(f + 'T12:00:00Z').getUTCDay(); return sumar(f, w === 0 ? -6 : 1 - w) }

// Resultados que cierran el pendiente
const FINALES = new Set(['confirmo', 'cambia', 'cancela', 'agendo', 'pospone', 'yano', 'malo'])
const NO_CONTESTO = new Set(['sono', 'buzon'])
const RESULTADOS = new Set([...FINALES, ...NO_CONTESTO, 'despues', 'wa'])

type Contacto = { clave: string; tipo: string; paciente_id: string | null; resultado: string; volver_el: string | null; canal: string; usuario_nombre: string | null; created_at: string; nota: string | null }
type Cita = { id: string; paciente_id: string | null; paciente_nombre: string | null; paciente_telefono: string | null; tipo: string | null; seguimiento: number | null; fecha: string; hora: string | null; sucursal: string | null; estado: string | null; notas: string | null }

export async function GET(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  try {
    const sb = createAdminClient()
    const esAdmin = g.usuario.rol === 'administrador'
    const sp = req.nextUrl.searchParams
    const hoy = hoyTJ()
    const lunes = lunesDe(hoy), domingo = sumar(lunes, 6)
    // Vendedoras: siempre su sucursal. Admin: la que elija o todas.
    const suc = (sp.get('sucursal') || '').trim()
    const sucursal = esAdmin ? (suc && suc !== 'Todas' ? suc : null) : (suc || g.usuario.sucursal || null)

    // 1) Citas de la semana (Agenda) y las que no se presentaron en los últimos 30 días
    let qc = sb.from('citas').select('id, paciente_id, paciente_nombre, paciente_telefono, tipo, seguimiento, fecha, hora, sucursal, estado, notas')
      .gte('fecha', lunes).lte('fecha', domingo).order('fecha').order('hora')
    let qn = sb.from('citas').select('id, paciente_id, paciente_nombre, paciente_telefono, tipo, seguimiento, fecha, hora, sucursal, estado, notas')
      .eq('estado', 'no_asistio').gte('fecha', sumar(lunes, -30)).lte('fecha', domingo)
    if (sucursal) { qc = qc.eq('sucursal', sucursal); qn = qn.eq('sucursal', sucursal) }
    const [cR, nR, futR] = await Promise.all([qc, qn,
      sb.from('citas').select('paciente_id, fecha, estado').gte('fecha', sumar(lunes, -30)).neq('estado', 'cancelada').limit(5000)])
    if (cR.error) return NextResponse.json({ ok: false, error: cR.error.message }, { status: 500 })
    const citas = (cR.data ?? []) as Cita[]
    const futuras = (futR.data ?? []) as { paciente_id: string | null; fecha: string; estado: string }[]
    // "No vino": solo si no tiene otra cita después
    const novino = ((nR.data ?? []) as Cita[]).filter(c => !futuras.some(f => f.paciente_id && f.paciente_id === c.paciente_id && f.fecha > c.fecha))

    // 2) Revisión anual: solo quien compró lentes graduados (micas). Esta semana + las pasadas
    //    del mes en curso (máximo 3 semanas atrás). Así en enero solo salen los de enero.
    const inicioMes = hoy.slice(0, 8) + '01'
    const iniPasadas = sumar(lunes, -21) > inicioMes ? sumar(lunes, -21) : inicioMes
    const [aR, pR] = await Promise.all([
      sb.rpc('seg_revision_anual', { p_ini: lunes, p_fin: domingo }),
      iniPasadas <= sumar(lunes, -1)
        ? sb.rpc('seg_revision_anual', { p_ini: iniPasadas, p_fin: sumar(lunes, -1) })
        : Promise.resolve({ data: [], error: null }),
    ])
    if (aR.error) return NextResponse.json({ ok: false, sinTablas: true, error: aR.error.message })
    type Anual = { paciente_id: string; ultima: string; aniversario: string; origen?: string; compra?: string | null }
    const anuales = [...((aR.data ?? []) as Anual[]).map(x => ({ ...x, pasada: false })),
      ...((pR.data ?? []) as Anual[]).map(x => ({ ...x, pasada: true }))]

    // 2b) No compraron: cotizaciones y exámenes de los últimos 30 días sin compra real después
    const desdeNC = sumar(hoy, -30) + 'T00:00:00-08:00', hastaNC = sumar(hoy, -1) + 'T23:59:59-08:00'
    const [cotR, recR, realR] = await Promise.all([
      sb.from('ventas').select('id, folio, paciente_id, paciente_nombre, paciente_telefono, sucursal, total, created_at')
        .eq('es_cotizacion', true).neq('estado', 'cancelada').gte('created_at', desdeNC).lte('created_at', hastaNC).limit(500),
      sb.from('recetas').select('paciente_id, fecha').gte('fecha', sumar(hoy, -30)).lte('fecha', sumar(hoy, -1)).not('paciente_id', 'is', null).limit(1000),
      sb.from('ventas').select('paciente_id, created_at').eq('es_cotizacion', false).neq('estado', 'cancelada').gte('created_at', desdeNC).not('paciente_id', 'is', null).limit(2000),
    ])
    const compraDespues = (pid: string | null, desde: string) => !!pid && (realR.data ?? []).some(v => v.paciente_id === pid && v.created_at.slice(0, 10) >= desde.slice(0, 10))
    const cotizaciones = (cotR.data ?? []).filter(c => !compraDespues(c.paciente_id, c.created_at) && (!sucursal || c.sucursal === sucursal))
    const conCot = new Set(cotizaciones.map(c => c.paciente_id).filter(Boolean))
    const examenesSinCompra = [...new Map((recR.data ?? []).filter(r => !conCot.has(r.paciente_id) && !compraDespues(r.paciente_id, String(r.fecha))).map(r => [r.paciente_id as string, String(r.fecha).slice(0, 10)])).entries()]

    // Datos de los pacientes (nombre, teléfono, sucursal)
    const ids = [...new Set([...anuales.map(a => a.paciente_id), ...citas.map(c => c.paciente_id), ...novino.map(c => c.paciente_id), ...examenesSinCompra.map(e => e[0])].filter(Boolean) as string[])]
    const pac = new Map<string, { nombre: string; telefono: string | null; sucursal: string | null }>()
    for (let i = 0; i < ids.length; i += 300) {
      const { data } = await sb.from('pacientes').select('id, nombre, apellido, telefono, sucursal_principal').in('id', ids.slice(i, i + 300))
      for (const p of data ?? []) pac.set(p.id, { nombre: `${p.nombre ?? ''} ${p.apellido ?? ''}`.trim(), telefono: p.telefono, sucursal: p.sucursal_principal })
    }

    // 3) Contactos ya hechos (últimos 400 días: alcanza para "ya no" y "número malo")
    // Supabase entrega máximo 1,000 filas por consulta: se leen todas por páginas (antes se cortaban
    // y las llamadas más recientes no aparecían, así que el estado "no se actualizaba").
    const contactos: Contacto[] = []
    for (let i = 0; i < 100000; i += 1000) {
      const { data: ct, error: eCt } = await sb.from('seg_contactos').select('clave, tipo, paciente_id, resultado, volver_el, canal, usuario_nombre, created_at, nota')
        .gte('created_at', sumar(hoy, -400) + 'T00:00:00Z').order('created_at').range(i, i + 999)
      if (eCt) break
      contactos.push(...((ct ?? []) as Contacto[]))
      if (!ct || ct.length < 1000) break
    }
    const porClave = new Map<string, Contacto[]>()
    for (const c of contactos) { const l = porClave.get(c.clave) ?? []; l.push(c); porClave.set(c.clave, l) }
    // Pacientes fuera de la revisión anual: "ya no", número malo, o "recuérdamelo" vigente
    // "Ya no" solo saca de la revisión anual si se dijo EN una llamada de revisión anual: si no quiso
    // su seguimiento de 1 mes, igual se le busca al año para que no se pierda.
    const excluidos = new Set(contactos.filter(c => c.paciente_id && ((c.resultado === 'yano' && c.tipo === 'anual') || c.resultado === 'malo' || (c.resultado === 'pospone' && c.volver_el && c.volver_el > hoy))).map(c => c.paciente_id!))
    const conCitaFutura = new Set(futuras.filter(f => f.paciente_id && f.fecha >= hoy && f.estado !== 'no_asistio').map(f => f.paciente_id!))

    // Estado de un pendiente según su historial
    const estado = (clave: string, citaEstado?: string | null) => {
      const h = porClave.get(clave) ?? []
      const llamadas = h.filter(c => c.canal === 'llamada')
      const ult = llamadas[llamadas.length - 1]
      const fin = h.find(c => FINALES.has(c.resultado))
      let est: 'pendiente' | 'hecho' | 'espera' | 'whatsapp' = 'pendiente', txt = '', vuelve: string | null = null
      if (citaEstado && ['confirmada', 'llego', 'en_consulta', 'en_espera', 'atendida'].includes(citaEstado)) { est = 'hecho'; txt = citaEstado === 'confirmada' ? 'Confirmada' : 'Ya vino' }
      else if (citaEstado === 'cancelada') { est = 'hecho'; txt = 'Cancelada' }
      else if (fin) { est = 'hecho'; txt = fin.resultado }
      else if (llamadas.filter(c => NO_CONTESTO.has(c.resultado)).length >= 3) { est = 'whatsapp'; txt = '3 intentos sin respuesta' }
      else if (ult && (NO_CONTESTO.has(ult.resultado) || ult.resultado === 'despues') && ult.volver_el && ult.volver_el > hoy) { est = 'espera'; vuelve = ult.volver_el }
      return { est, txt, vuelve, historial: h.map(c => ({ canal: c.canal, resultado: c.resultado, fecha: c.created_at, quien: c.usuario_nombre, nota: c.nota, volver_el: c.volver_el })) }
    }

    // ¿Ya era paciente? (tiene examen antes de la cita) y ¿tiene más de una cita esta semana?
    const idsCita = [...new Set(citas.map(c => c.paciente_id).filter(Boolean) as string[])]
    const primerExamen = new Map<string, string>()
    for (let i = 0; i < idsCita.length; i += 300) {
      const { data } = await sb.from('recetas').select('paciente_id, fecha').in('paciente_id', idsCita.slice(i, i + 300)).order('fecha').limit(5000)
      for (const r of data ?? []) if (r.paciente_id && r.fecha && !primerExamen.has(r.paciente_id)) primerExamen.set(r.paciente_id, String(r.fecha).slice(0, 10))
    }
    const citasPorPaciente = new Map<string, number>()
    for (const c of citas) if (c.paciente_id && c.estado !== 'cancelada') citasPorPaciente.set(c.paciente_id, (citasPorPaciente.get(c.paciente_id) ?? 0) + 1)

    type Item = ReturnType<typeof estado> & { clave: string; tipo: string; grupo: string; paciente_id: string | null; cita_id: string | null; nombre: string; telefono: string | null; sucursal: string | null; fecha: string; hora: string | null; detalle: string; sub: string; numero_malo: boolean; avisos?: string[] }
    const malos = new Set(contactos.filter(c => c.resultado === 'malo' && c.paciente_id).map(c => c.paciente_id!))
    const items: Item[] = []
    const datosCita = (c: Cita) => { const p = c.paciente_id ? pac.get(c.paciente_id) : undefined; return { nombre: p?.nombre || c.paciente_nombre || 'Sin nombre', telefono: p?.telefono || c.paciente_telefono, sucursal: c.sucursal } }
    for (const c of citas) {
      if (c.estado === 'no_asistio') continue
      const esSeg = (c.tipo ?? '').toLowerCase().startsWith('revisi') && !!c.seguimiento
      const clave = `cita:${c.id}`
      const yaEra = !!c.paciente_id && !!primerExamen.get(c.paciente_id) && primerExamen.get(c.paciente_id)! < c.fecha
      const dobles = c.paciente_id ? citasPorPaciente.get(c.paciente_id) ?? 0 : 0
      const avisos = [!esSeg && yaEra ? `Ya es paciente (examen desde ${primerExamen.get(c.paciente_id!)})` : '', dobles > 1 ? `Tiene ${dobles} citas esta semana` : ''].filter(Boolean)
      items.push({ ...estado(clave, c.estado), clave, tipo: esSeg ? 'seg' : 'cita', grupo: esSeg ? 'seg' : 'cita', paciente_id: c.paciente_id, cita_id: c.id, ...datosCita(c),
        fecha: c.fecha, hora: c.hora?.slice(0, 5) ?? null, detalle: esSeg ? `Seguimiento ${c.seguimiento}` : c.tipo === 'Ajuste o garantía' ? 'Ajuste o garantía' : (yaEra ? 'Examen · ya es paciente' : 'Primera vez'), sub: c.notas?.slice(0, 80) || '',
        numero_malo: !!c.paciente_id && malos.has(c.paciente_id), avisos })
    }
    for (const c of novino) {
      const clave = `novino:${c.id}`
      items.push({ ...estado(clave), clave, tipo: 'novino', grupo: 'seg', paciente_id: c.paciente_id, cita_id: c.id, ...datosCita(c),
        fecha: c.fecha, hora: c.hora?.slice(0, 5) ?? null, detalle: `No vino a su cita`, sub: c.seguimiento ? `Seguimiento ${c.seguimiento}` : (c.tipo || ''), numero_malo: !!c.paciente_id && malos.has(c.paciente_id) })
    }
    for (const a of anuales) {
      if (excluidos.has(a.paciente_id) || conCitaFutura.has(a.paciente_id)) continue
      const p = pac.get(a.paciente_id); if (!p) continue
      if (sucursal && p.sucursal !== sucursal) continue
      const clave = `anual:${a.paciente_id}:${a.aniversario.slice(0, 4)}`
      const e = estado(clave)
      if (a.pasada && e.est === 'hecho') continue   // de semanas pasadas solo lo que quedó pendiente
      items.push({ ...e, clave, tipo: 'anual', grupo: a.pasada ? 'pasada' : 'anual', paciente_id: a.paciente_id, cita_id: null, nombre: p.nombre || 'Sin nombre', telefono: p.telefono, sucursal: p.sucursal,
        fecha: a.aniversario, hora: null, detalle: 'Revisión anual', sub: `Compró ${a.ultima}${a.compra ? ` · ${a.compra.length > 70 ? a.compra.slice(0, 70) + '…' : a.compra}` : ''}`, numero_malo: false })
    }
    for (const c of cotizaciones) {
      const p = c.paciente_id ? pac.get(c.paciente_id) : undefined
      const clave = `cotizo:${c.id}`, e = estado(clave)
      if (excluidos.has(c.paciente_id ?? '')) continue
      items.push({ ...e, clave, tipo: 'nocompro', grupo: 'nocompro', paciente_id: c.paciente_id, cita_id: null, nombre: p?.nombre || c.paciente_nombre || 'Sin nombre',
        telefono: p?.telefono || c.paciente_telefono, sucursal: c.sucursal, fecha: c.created_at.slice(0, 10), hora: null, detalle: 'Cotizó',
        sub: `Cotización ${c.folio ?? ''} por $${Number(c.total ?? 0).toLocaleString('es-MX')}`, numero_malo: !!c.paciente_id && malos.has(c.paciente_id) })
    }
    for (const [pid, fecha] of examenesSinCompra) {
      const p = pac.get(pid); if (!p || excluidos.has(pid)) continue
      if (sucursal && p.sucursal !== sucursal) continue
      const clave = `examen:${pid}:${fecha}`, e = estado(clave)
      items.push({ ...e, clave, tipo: 'nocompro', grupo: 'nocompro', paciente_id: pid, cita_id: null, nombre: p.nombre || 'Sin nombre', telefono: p.telefono,
        sucursal: p.sucursal, fecha, hora: null, detalle: 'Se examinó', sub: `Examen ${fecha} sin compra`, numero_malo: malos.has(pid) })
    }
    return NextResponse.json({ ok: true, hoy, lunes, domingo, sucursal, esAdmin, esGerente: g.usuario.rol === 'gerente', items })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}

// Registrar lo que pasó con una llamada o un WhatsApp
export async function POST(req: NextRequest) {
  const g = await requireRol(TIENDA); if (!g.ok) return g.res
  try {
    const b = await req.json() as Record<string, unknown>
    const sb = createAdminClient()
    const resultado = String(b.resultado ?? ''), tipo = String(b.tipo ?? ''), clave = String(b.clave ?? '')
    if (!RESULTADOS.has(resultado)) return NextResponse.json({ ok: false, error: 'Resultado no válido' }, { status: 400 })
    if (!['cita', 'seg', 'novino', 'anual', 'nocompro', 'lab'].includes(tipo) || !/^(cita|novino|anual|cotizo|examen|lab):/.test(clave)) return NextResponse.json({ ok: false, error: 'Pendiente no válido' }, { status: 400 })
    const canal = resultado === 'wa' ? 'whatsapp' : 'llamada'
    if (canal === 'whatsapp' && !(g.usuario.rol === 'administrador' || (g.usuario.rol === 'gerente' && tipo === 'nocompro'))) return NextResponse.json({ ok: false, error: 'No tienes permiso para mandar WhatsApp aquí' }, { status: 403 })
    const hoy = hoyTJ()
    let volver: string | null = null
    if (NO_CONTESTO.has(resultado)) volver = sumar(hoy, 3)
    if (resultado === 'despues') { if (!fechaOk(b.volver_el) || b.volver_el <= hoy) return NextResponse.json({ ok: false, error: 'Elige qué día volver a llamar' }, { status: 400 }); volver = b.volver_el }
    if (resultado === 'pospone') volver = sumar(hoy, 90)
    const citaId = b.cita_id ? String(b.cita_id) : null
    const { error } = await sb.from('seg_contactos').insert({
      clave, tipo, paciente_id: b.paciente_id ? String(b.paciente_id) : null, cita_id: citaId, canal, resultado, volver_el: volver,
      nota: b.nota ? String(b.nota).slice(0, 300) : null, usuario_id: g.usuario.id, usuario_nombre: g.usuario.nombre, sucursal: b.sucursal ? String(b.sucursal) : null,
    })
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    // La cita es una sola: confirmar o cancelar aquí la cambia también en la Agenda
    if (citaId && tipo !== 'novino') {
      if (resultado === 'confirmo') await sb.from('citas').update({ estado: 'confirmada' }).eq('id', citaId).or('estado.is.null,estado.eq.agendada')
      if (resultado === 'cancela') await sb.from('citas').update({ estado: 'cancelada' }).eq('id', citaId)
    }
    return NextResponse.json({ ok: true, volver_el: volver })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
