// Teléfonos con lada. En Expedientes el teléfono se guarda con su lada al frente
// ("+526611234567", "+16195551234"). Los registros viejos pueden venir solo con 10 dígitos;
// en ese caso no sabemos la lada y se asume México (+52), avisándolo en pantalla.

export type Telefono = {
  lada: string | null   // '52', '1', 'otro' (número internacional completo) · null = no registrada
  numero: string        // 10 dígitos nacionales (o el número completo si lada = 'otro')
  valido: boolean
}

export function leerTelefono(t: string | null | undefined): Telefono {
  const crudo = (t ?? '').trim()
  const d = crudo.replace(/\D/g, '')
  const conMas = crudo.startsWith('+')
  if (d.length === 10) return { lada: null, numero: d, valido: true }
  if (d.length === 12 && d.startsWith('52')) return { lada: '52', numero: d.slice(2), valido: true }
  if (d.length === 13 && d.startsWith('521')) return { lada: '52', numero: d.slice(3), valido: true }   // formato viejo de celular MX
  if (d.length === 11 && d.startsWith('1')) return { lada: '1', numero: d.slice(1), valido: true }
  // Otro país (p. ej. +34): se respeta el número completo tal como se capturó
  if (conMas && d.length >= 8 && d.length <= 15) return { lada: 'otro', numero: d, valido: true }
  return { lada: null, numero: d, valido: false }
}

const agrupar = (n: string) => n.length === 10 ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : n

/** "+52 661 254 6453" · si no hay lada registrada: "661 254 6453" */
export function telefonoTexto(t: string | null | undefined): string {
  const p = leerTelefono(t)
  if (!p.valido) return (t ?? '').trim()
  if (p.lada === 'otro') return `+${p.numero}`
  return p.lada ? `+${p.lada} ${agrupar(p.numero)}` : agrupar(p.numero)
}

export const nombreLada = (lada: string | null) =>
  lada === '52' ? 'México' : lada === '1' ? 'Estados Unidos' : lada === 'otro' ? 'Internacional' : 'Sin lada registrada'

/** Número internacional sin "+" para wa.me (si no hay lada se usa la indicada, por defecto México). */
export function numeroInternacional(t: string | null | undefined, ladaSiFalta = '52'): string {
  const p = leerTelefono(t)
  if (!p.valido || p.lada === 'otro') return p.numero
  return `${p.lada ?? ladaSiFalta}${p.numero}`
}
