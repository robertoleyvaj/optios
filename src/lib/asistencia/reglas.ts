// Asistencia — reglas de la Ley Federal del Trabajo que usa el checador (reforma DOF 1-may-2026).
// Son valores de referencia; valídalos con tu contador.

export const TOLERANCIA_MIN = 10          // minutos de tolerancia para retardo / salida temprana
export const JORNADA_DIARIA_MIN = 8 * 60  // jornada diurna (art. 61)
export const COMIDA_LARGA_MIN = 70        // comida que se pasa de 1 h + tolerancia

// Salario mínimo diario · Zona Libre de la Frontera Norte (Rosarito)
export const SALARIO_MINIMO_ZLFN: Record<number, number> = { 2026: 440.87, 2027: 462.91 }
export const salarioMinimo = (anio: number) => {
  const ks = Object.keys(SALARIO_MINIMO_ZLFN).map(Number).filter(a => a <= anio).sort((a, b) => b - a)
  return ks.length ? SALARIO_MINIMO_ZLFN[ks[0]] : SALARIO_MINIMO_ZLFN[2026]
}

// Tope semanal de horas extra pagadas al doble (Transitorio Cuarto); lo que pase se paga al triple (art. 68)
export const TOPE_EXTRA_SEMANA: Record<number, number> = { 2026: 9, 2027: 9, 2028: 10, 2029: 11, 2030: 12 }
export const topeExtra = (anio: number) => TOPE_EXTRA_SEMANA[Math.min(Math.max(anio, 2026), 2030)]

// Convierte "HH:MM" de un día en Tijuana a ISO (respeta horario de verano)
export function tjAISO(fecha: string, hhmm: string): string {
  for (const off of ['-08:00', '-07:00']) {
    const d = new Date(`${fecha}T${hhmm}:00${off}`)
    const loc = d.toLocaleTimeString('en-GB', { timeZone: 'America/Tijuana', hour: '2-digit', minute: '2-digit' })
    if (loc === hhmm) return d.toISOString()
  }
  return new Date(`${fecha}T${hhmm}:00-08:00`).toISOString()
}
export const isoAMin = (iso: string | null | undefined) => {
  if (!iso) return null
  const t = new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'America/Tijuana', hour: '2-digit', minute: '2-digit' })
  const [h, m] = t.split(':').map(Number); return h * 60 + m
}
export const hm = (m: number | null) => m == null ? '—' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
