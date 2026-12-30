// Fecha promesa del laboratorio: al editar solo el día y el mes en el calendario del navegador,
// el año se queda en el anterior (ej. 02/01 en diciembre se guarda como enero de ESTE año).
// Si la fecha quedó antes de la referencia y con un año más cae dentro de los próximos 4 meses,
// se corrige al año siguiente.
export function corregirAnioPromesa(fecha: string, referencia: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !/^\d{4}-\d{2}-\d{2}/.test(referencia || '')) return fecha
  const ref = referencia.slice(0, 10)
  if (fecha >= ref) return fecha
  const siguiente = `${Number(fecha.slice(0, 4)) + 1}${fecha.slice(4)}`
  const dias = (Date.parse(siguiente + 'T12:00:00Z') - Date.parse(ref + 'T12:00:00Z')) / 86_400_000
  return dias >= 0 && dias <= 120 ? siguiente : fecha
}
