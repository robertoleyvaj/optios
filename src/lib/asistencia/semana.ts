import { createAdminClient } from '@/lib/supabase/admin'
import { festivo, jornadaMax, CONFIG_BASE } from '@/lib/horarios/reglas'
import { TOLERANCIA_MIN, JORNADA_DIARIA_MIN, COMIDA_LARGA_MIN, salarioMinimo, topeExtra, isoAMin } from '@/lib/asistencia/reglas'

// La semana de asistencia de todos los empleados (lunes a domingo), comparada contra su horario.
// La usan Equipo → Asistencia y la pre-nómina.
const hoyTJ = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' })
export const sumarDias = (f: string, n: number) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const lunesDe = (f: string) => { const w = new Date(f + 'T12:00:00Z').getUTCDay(); return sumarDias(f, w === 0 ? -6 : 1 - w) }
const sumar = sumarDias
const fechaOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const sinAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const aMin = (t: string | null) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null }

export async function calcularSemana(sb: ReturnType<typeof createAdminClient>, lunesPedido?: string | null) {
    const hoy = hoyTJ()
    const q = lunesPedido
    const lunes = fechaOk(q) ? lunesDe(q) : lunesDe(hoy)
    const dias = Array.from({ length: 7 }, (_, i) => sumar(lunes, i))
    const domingo = dias[6]

    const { data: us } = await sb.from('usuarios').select('id, nombre, apodo, rol, sucursal, activo, horario_entrada, horario_salida, dia_descanso, sueldo_diario, fecha_ingreso, created_at, dias_semana, adicional_semanal, adicional_concepto, dia_pago')
      .eq('activo', true).not('rol', 'in', '(administrador,web)').order('nombre')
    const empleados = us ?? []
    const ids = empleados.map(e => e.id)
    const [aR, cR, vR, pR, cfgR] = await Promise.all([
      sb.from('asistencias').select('*').in('usuario_id', ids).gte('fecha', lunes).lte('fecha', domingo),
      sb.from('asistencia_correcciones').select('usuario_id, fecha, campo, valor_anterior, valor_nuevo, motivo, corregido_por_nombre, created_at').in('usuario_id', ids).gte('fecha', lunes).lte('fecha', domingo).order('created_at'),
      sb.from('solicitudes_vacaciones').select('usuario_id, tipo, fecha_inicio, fecha_fin').eq('estado', 'aprobada').lte('fecha_inicio', domingo).gte('fecha_fin', lunes),
      sb.from('hor_personal').select('id, usuario_id').not('usuario_id', 'is', null),
      sb.from('hor_config').select('clave, valor').eq('clave', 'jornada_semanal').maybeSingle(),
    ])
    const asis = aR.data ?? [], corr = cR.error ? [] : cR.data ?? [], vac = vR.data ?? []
    // Horario esperado desde Horarios (si ya se armó esa semana)
    const perPorUsuario = new Map((pR.data ?? []).map(p => [p.usuario_id as string, p.id as string]))
    const perIds = [...perPorUsuario.values()]
    const { data: bl } = perIds.length ? await sb.from('hor_bloques').select('personal_id, fecha, tipo, inicio, fin').in('personal_id', perIds).gte('fecha', lunes).lte('fecha', domingo) : { data: [] }
    const bloques = bl ?? []
    const cfg = { ...CONFIG_BASE, jornada: (cfgR.data?.valor as Record<string, number>) ?? CONFIG_BASE.jornada }
    const anio = Number(lunes.slice(0, 4))
    const jornadaSem = jornadaMax(cfg, lunes) * 60, tope = topeExtra(anio) * 60, minimo = salarioMinimo(anio)

    const filas = empleados.map(e => {
      const pid = perPorUsuario.get(e.id)
      const descansoFicha = e.dia_descanso ? DIAS.indexOf(sinAcento(e.dia_descanso)) : -1
      const variable = sinAcento(String(e.dia_descanso ?? '')) === 'variable'
      // Antes de su ingreso no cuenta nada (ni faltas)
      const ingreso = String(e.fecha_ingreso || (e.created_at ? new Date(e.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Tijuana' }) : '') || '0000-00-00').slice(0, 10)
      let totalMin = 0, extraDia = 0, retardos = 0, faltas = 0
      const dd = dias.map(f => {
        const a = asis.find(x => x.usuario_id === e.id && x.fecha === f)
        const bs = pid ? bloques.filter(b => b.personal_id === pid && b.fecha === f) : []
        const turnos = bs.filter(b => b.tipo === 'turno')
        // Esperado: Horarios si existe; si no, el horario de su ficha
        let esp: { ini: number; fin: number } | null = null, descanso = false
        if (bs.length) {
          descanso = bs.some(b => b.tipo === 'descanso')
          if (turnos.length) esp = { ini: Math.min(...turnos.map(b => b.inicio)), fin: Math.max(...turnos.map(b => b.fin)) }
        } else {
          descanso = new Date(f + 'T12:00:00Z').getUTCDay() === descansoFicha
          const i = aMin(e.horario_entrada), fi = aMin(e.horario_salida)
          if (!descanso && i != null && fi != null) esp = { ini: i, fin: fi }
        }
        const fe = festivo(f)
        const v = vac.find(x => x.usuario_id === e.id && x.fecha_inicio <= f && x.fecha_fin >= f)
        const ent = isoAMin(a?.entrada), sal = isoAMin(a?.salida), cs = isoAMin(a?.comida_salida), cr = isoAMin(a?.comida_regreso)
        const comida = cs != null && cr != null ? Math.max(0, cr - cs) : 0
        const trabajado = ent != null && sal != null ? Math.max(0, sal - ent - comida) : 0
        totalMin += trabajado
        // Tolerancia: 10 min de más al día no son hora extra
        const deMas = trabajado - JORNADA_DIARIA_MIN
        if (deMas > TOLERANCIA_MIN) extraDia += deMas
        const avisos: string[] = []
        let estado: string
        if (f < ingreso && ent == null) estado = 'antes_ingreso'
        else if (ent != null) {
          estado = 'trabajado'
          if (esp && ent > esp.ini + TOLERANCIA_MIN) { avisos.push(`Retardo ${ent - esp.ini} min`); retardos++ }
          if (esp && sal != null && sal < esp.fin - TOLERANCIA_MIN) avisos.push(`Salió ${esp.fin - sal} min antes`)
          if (comida > COMIDA_LARGA_MIN) avisos.push(`Comida de ${comida} min`)
          if (cs != null && cr == null) avisos.push('No marcó regreso de comida')
          if (sal == null && f < hoy) avisos.push('Sin salida')
          if (deMas > TOLERANCIA_MIN) avisos.push(deMas < 60 ? `${deMas} min de más` : `${Math.round(deMas / 6) / 10} h de más`)
          if (descanso && !variable) avisos.push('Trabajó en su descanso')
          if (fe && !fe.cerrado) avisos.push(`Trabajó en festivo (${fe.nombre})`)
        } else if (a?.incidencia) estado = 'incidencia'
        else if (v) estado = 'vacaciones'
        else if (fe) estado = 'festivo'
        else if (descanso) estado = 'descanso'
        else if (f > hoy || (f === hoy)) estado = 'pendiente'
        else if (esp) { estado = 'falta'; faltas++ }
        else estado = 'sin_horario'
        return { fecha: f, estado, incidencia: a?.incidencia ?? null, festivo: fe?.nombre ?? null,
          entrada: a?.entrada ?? null, comida_salida: a?.comida_salida ?? null, comida_regreso: a?.comida_regreso ?? null, salida: a?.salida ?? null,
          esperado: esp, trabajado, avisos, correcciones: corr.filter(c => c.usuario_id === e.id && c.fecha === f) }
      })
      // Descanso variable: el primer día de la semana sin marcas (que no sea otra cosa) es su descanso
      if (variable && !dd.some(x => x.estado === 'descanso')) {
        const x = dd.find(y => y.estado === 'falta' || y.estado === 'sin_horario')
        if (x) { if (x.estado === 'falta') faltas--; x.estado = 'descanso' }
      }
      const excSem = totalMin - jornadaSem
      const extra = Math.max(extraDia, excSem > TOLERANCIA_MIN ? excSem : 0)
      return {
        id: e.id, nombre: e.nombre, apodo: e.apodo, rol: e.rol, sucursal: e.sucursal, sueldo_diario: Number(e.sueldo_diario) || 0,
        bajoMinimo: Number(e.sueldo_diario) > 0 && Number(e.sueldo_diario) < minimo,
        dias_semana: Number(e.dias_semana) || 6, adicional_semanal: Number(e.adicional_semanal) || 0, adicional_concepto: e.adicional_concepto ?? null, dia_pago: e.dia_pago ?? null,
        dias: dd, totalMin, retardos, faltas, extraMin: extra, extraDobleMin: Math.min(extra, tope), extraTripleMin: Math.max(0, extra - tope),
      }
    })
    return { hoy, lunes, dias, jornadaSem, tope, minimo, filas }
}
export type Semana = Awaited<ReturnType<typeof calcularSemana>>
