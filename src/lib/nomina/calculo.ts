// Pre-nómina semanal a partir de la asistencia (LFT). Valores de referencia: valídalos con tu contador.
//  · Se paga cada día trabajado, más los días que la ley o la empresa pagan sin trabajar
//    (festivo, vacaciones, permiso con goce). Falta sin justificar = ese día no se paga.
//  · Séptimo día: proporcional a los días pagados de la semana (art. 72).
//  · Prima dominical: 25% del sueldo diario por domingo trabajado (art. 71).
//  · Trabajar el descanso o un festivo: salario doble además del día (arts. 73 y 75).
//  · Horas extra (solo si tú las incluyes): al doble hasta el tope semanal, el resto al triple (arts. 67 y 68).

import { salarioMinimo } from '@/lib/asistencia/reglas'

export type DiaAsis = { fecha: string; estado: string; incidencia: string | null; avisos: string[] }
export type FilaAsis = {
  id: string; nombre: string; apodo: string | null; sueldo_diario: number; dias_semana: number
  adicional_semanal: number; adicional_concepto: string | null; dias: DiaAsis[]
  faltas: number; retardos: number; extraDobleMin: number; extraTripleMin: number
}
export type Ajuste = { concepto: string; monto: number }
export type Linea = { concepto: string; detalle: string; monto: number }

const r2 = (n: number) => Math.round(n * 100) / 100
const esDomingo = (f: string) => new Date(f + 'T12:00:00Z').getUTCDay() === 0

export function calcularNomina(f: FilaAsis, opts: { incluirExtra: boolean; ajustes: Ajuste[] }) {
  // Desde 2027 el sueldo diario nunca queda abajo del salario mínimo de la zona fronteriza del año de la semana
  const anioSemana = Number((f.dias[f.dias.length - 1]?.fecha ?? '').slice(0, 4)) || new Date().getFullYear()
  const SD = anioSemana >= 2027 ? Math.max(f.sueldo_diario, salarioMinimo(anioSemana)) : f.sueldo_diario
  const prog = f.dias_semana || 6
  const trabajados = f.dias.filter(d => d.estado === 'trabajado')
  const trabEnDescanso = trabajados.filter(d => d.avisos.includes('Trabajó en su descanso')).length
  const trabEnFestivo = trabajados.filter(d => d.avisos.some(a => a.startsWith('Trabajó en festivo'))).length
  const domingos = trabajados.filter(d => esDomingo(d.fecha)).length
  const pagadosSinTrabajar = f.dias.filter(d => d.estado === 'festivo' || d.estado === 'vacaciones' || (d.estado === 'incidencia' && /con goce/i.test(d.incidencia ?? ''))).length
  // Días que se pagan como sueldo normal (el trabajo en descanso se paga aparte, como extra)
  const diasBase = Math.min(prog, trabajados.length - trabEnDescanso + pagadosSinTrabajar)
  const lineas: Linea[] = []
  if (diasBase > 0) lineas.push({ concepto: 'Sueldo', detalle: `${diasBase} día${diasBase > 1 ? 's' : ''} × $${SD.toFixed(2)}`, monto: r2(SD * diasBase) })
  const septimo = r2(SD * Math.min(1, diasBase / prog))
  if (septimo > 0) lineas.push({ concepto: 'Séptimo día', detalle: diasBase >= prog ? 'semana completa' : `proporcional (${diasBase} de ${prog})`, monto: septimo })
  if (domingos) lineas.push({ concepto: 'Prima dominical', detalle: `${domingos} domingo${domingos > 1 ? 's' : ''} × 25%`, monto: r2(SD * 0.25 * domingos) })
  if (trabEnDescanso) lineas.push({ concepto: 'Trabajó en su descanso', detalle: `${trabEnDescanso} × salario doble`, monto: r2(SD * 2 * trabEnDescanso) })
  if (trabEnFestivo) lineas.push({ concepto: 'Trabajó en festivo', detalle: `${trabEnFestivo} × salario doble`, monto: r2(SD * 2 * trabEnFestivo) })
  const hora = SD / 8
  const extraPend = { doble: f.extraDobleMin / 60, triple: f.extraTripleMin / 60 }
  if (opts.incluirExtra) {
    if (extraPend.doble > 0) lineas.push({ concepto: 'Horas extra dobles', detalle: `${r2(extraPend.doble)} h × $${r2(hora * 2)}`, monto: r2(extraPend.doble * hora * 2) })
    if (extraPend.triple > 0) lineas.push({ concepto: 'Horas extra triples', detalle: `${r2(extraPend.triple)} h × $${r2(hora * 3)}`, monto: r2(extraPend.triple * hora * 3) })
  }
  if (f.adicional_semanal) lineas.push({ concepto: f.adicional_concepto || 'Adicional semanal', detalle: 'fijo', monto: r2(f.adicional_semanal) })
  for (const a of opts.ajustes) if (a.monto) lineas.push({ concepto: a.concepto || (a.monto > 0 ? 'Ajuste' : 'Descuento'), detalle: 'ajuste', monto: r2(a.monto) })
  const total = r2(lineas.reduce((t, l) => t + l.monto, 0))
  const avisos: string[] = []
  if (!SD) avisos.push('No tiene sueldo diario en su ficha')
  if (f.faltas) avisos.push(`${f.faltas} falta${f.faltas > 1 ? 's' : ''} sin justificar: ese día no se paga`)
  if (!opts.incluirExtra && (extraPend.doble + extraPend.triple) > 0) avisos.push(`${r2(extraPend.doble + extraPend.triple)} h de más registradas (no incluidas)`)
  const sinSalida = f.dias.filter(d => d.avisos.includes('Sin salida')).length
  if (sinSalida) avisos.push(`${sinSalida} día${sinSalida > 1 ? 's' : ''} sin salida: corrígelo en Asistencia`)
  return { lineas, total, avisos, extraHoras: r2(extraPend.doble + extraPend.triple) }
}
