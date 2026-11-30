// Cálculos del examen nuevo: formatos, conversiones, diagnóstico, alertas y guía para el paciente.
import type { Anamnesis, Ojo, PruebasEstado } from './tipos'
import { SINTOMAS_ALARMA } from './tipos'

// ── Números de graduación ─────────────────────────────────────────
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = parseFloat(String(v).replace('−', '-').replace(',', '.'))
  return isNaN(n) ? null : n
}

// "+1.25" / "−0.50" / "0.00"
export function fmtD(v: number | null | undefined): string {
  if (v === null || v === undefined || isNaN(v)) return ''
  if (Math.abs(v) < 0.001) return '0.00'
  return (v > 0 ? '+' : '-') + Math.abs(v).toFixed(2)
}

// Lo que se teclea en la compu: "-125" → -1.25, "2" → +2.00, "1.3" → +1.25 (redondea a 0.25)
export function normD(txt: string): string {
  const t = txt.trim()
  if (!t) return ''
  let n = num(t)
  if (n === null) return ''
  if (!t.includes('.') && !t.includes(',') && Math.abs(n) >= 25) n = n / 100
  n = Math.round(n * 4) / 4
  return fmtD(n)
}

export function normEje(txt: string): string {
  const n = num(txt)
  if (n === null) return ''
  let e = Math.round(n) % 180
  if (e <= 0) e += 180
  return String(e)
}

// Valores para las ruedas del celular
export const VALORES_ESFERA = Array.from({ length: 161 }, (_, k) => Math.round((20 - k * 0.25) * 100) / 100)
export const VALORES_CIL_NEG = Array.from({ length: 33 }, (_, k) => -(k * 0.25))
export const VALORES_CIL_POS = Array.from({ length: 33 }, (_, k) => k * 0.25)
export const VALORES_EJE = Array.from({ length: 180 }, (_, k) => k + 1)
export const VALORES_ADD = Array.from({ length: 15 }, (_, k) => 0.75 + k * 0.25)   // +0.75 a +4.25

// Pasar cilindro positivo a negativo (transposición)
export function aCilNegativo(o: Ojo): Ojo {
  const e = num(o.esfera) ?? 0, c = num(o.cilindro), ej = num(o.eje)
  if (c === null || c <= 0) return o
  let nuevoEje = ((ej ?? 0) + 90) % 180
  if (nuevoEje === 0) nuevoEje = 180
  return { esfera: fmtD(e + c), cilindro: fmtD(-c), eje: String(nuevoEje) }
}

// ── Agudeza visual: se guarda como "20/40" o "CD" / "MM" / "PL" ──
export const AV_DENOM = [400, 200, 100, 80, 70, 60, 50, 40, 30, 25, 20, 15, 10]
export type UnidadAV = 'snellen' | 'decimal' | 'logmar'
export function avTexto(v: string, u: UnidadAV): string {
  if (!v) return '—'
  const m = /^20\/(\d+)$/.exec(v)
  if (!m) return v === 'CD' ? 'Cuenta dedos' : v === 'MM' ? 'Mov. de manos' : v === 'PL' ? 'Percibe luz' : v
  const d = parseInt(m[1])
  if (u === 'decimal') return (20 / d).toFixed(2)
  if (u === 'logmar') return Math.log10(d / 20).toFixed(2)
  return v
}
export function avDenom(v: string): number | null {
  const m = /^20\/(\d+)$/.exec(v || '')
  return m ? parseInt(m[1]) : (v ? 999 : null)
}

// ── Queratometría ────────────────────────────────────────────────
export const mmADioptrias = (mm: number) => 337.5 / mm
export function kTexto(r: string): string {
  const n = num(r)
  if (n === null || n <= 0) return ''
  return n > 20 ? `${n.toFixed(2)} D` : `${n.toFixed(2)} mm · ${mmADioptrias(n).toFixed(2)} D`
}

// ── ADD sugerida por edad (tabla clínica habitual) ───────────────
export function addSugerida(edad: number | null): number | null {
  if (edad == null || edad < 40) return null
  if (edad < 45) return 1.0
  if (edad < 50) return 1.5
  if (edad < 55) return 2.0
  if (edad < 60) return 2.25
  return 2.5
}

// ── Graduación final a partir de las pruebas ─────────────────────
export type RxFinal = { od: Ojo; oi: Ojo; add: string; dp_od: string; dp_oi: string; dp_total: string; av_od: string; av_oi: string }

const ojoDe = (x: unknown): Ojo => {
  const o = (x || {}) as Partial<Ojo>
  return { esfera: o.esfera ?? '', cilindro: o.cilindro ?? '', eje: o.eje ?? '' }
}

export function rxFinalDe(p: PruebasEstado): RxFinal {
  const d = p.datos || {}
  const subj = d.subj || {}, auto = d.auto || {}
  const usarSubj = p.estado.subj === 'realizada' || !!(subj.od || subj.oi)
  const src = usarSubj ? subj : auto
  const dp = d.dp || {}
  let dpOd = String(dp.od ?? ''), dpOi = String(dp.oi ?? '')
  const tot = num(dp.total)
  if (dp.modo !== 'ojo' && tot) { dpOd = (tot / 2).toFixed(1); dpOi = (tot / 2).toFixed(1) }
  const totalTxt = dp.modo === 'ojo' ? ((num(dpOd) ?? 0) + (num(dpOi) ?? 0) || '').toString() : (tot ? String(tot) : '')
  return {
    od: ojoDe(src.od), oi: ojoDe(src.oi),
    add: String((d.add || {}).add ?? ''),
    dp_od: dpOd, dp_oi: dpOi, dp_total: totalTxt,
    av_od: String(subj.av_od ?? ''), av_oi: String(subj.av_oi ?? ''),
  }
}

// ── Diagnóstico por ojo ──────────────────────────────────────────
export type DiagOjo = { nombre: string; grado: string }   // Leve / Moderada(o) / Alta(o)

function gradoMiopia(es: number): DiagOjo['grado'] { const a = Math.abs(es); return a < 3 ? 'Leve' : a <= 6 ? 'Moderada' : 'Alta' }
function gradoHiper(es: number): DiagOjo['grado'] { return es < 2 ? 'Leve' : es <= 5 ? 'Moderada' : 'Alta' }
function gradoAstig(c: number): DiagOjo['grado'] { const a = Math.abs(c); return a <= 1 ? 'Leve' : a <= 2 ? 'Moderado' : 'Alto' }

export function diagnosticoOjo(o: Ojo): DiagOjo | null {
  const n = aCilNegativo(o)
  const e = num(n.esfera), c = num(n.cilindro) ?? 0
  if (e === null && !c) return null
  const esf = e ?? 0
  const meridiano2 = esf + c
  if (Math.abs(c) >= 0.5) {
    let tipo = 'Astigmatismo'
    if (esf < 0 && meridiano2 < 0) tipo = 'Astigmatismo miópico compuesto'
    else if (Math.abs(esf) < 0.13 && c < 0) tipo = 'Astigmatismo miópico simple'
    else if (esf > 0 && meridiano2 < 0) tipo = 'Astigmatismo mixto'
    else if (esf > 0 && Math.abs(meridiano2) < 0.13) tipo = 'Astigmatismo hipermetrópico simple'
    else if (esf > 0 && meridiano2 > 0) tipo = 'Astigmatismo hipermetrópico compuesto'
    return { nombre: tipo, grado: gradoAstig(c) }
  }
  const es = esf + c / 2
  if (es <= -0.25) return { nombre: 'Miopía', grado: gradoMiopia(es) }
  if (es >= 0.5) return { nombre: 'Hipermetropía', grado: gradoHiper(es) }
  return { nombre: 'Emetropía', grado: '' }
}

export const equivEsferico = (o: Ojo) => { const n = aCilNegativo(o); return (num(n.esfera) ?? 0) + (num(n.cilindro) ?? 0) / 2 }

export type Resultado = {
  od: DiagOjo | null
  oi: DiagOjo | null
  generales: string[]
  alertas: { nivel: 'roja' | 'amarilla'; texto: string }[]
  revisionMeses: number
  guia: string[]
}

export function evaluar(rx: RxFinal, an: Anamnesis | null, p: PruebasEstado, edad: number | null, anterior?: { od: Ojo; oi: Ojo } | null): Resultado {
  const a = an || { sintomas: [], antPersonales: [], antFamiliares: [], pantallas: '', actividades: [] } as unknown as Anamnesis
  const od = diagnosticoOjo(rx.od), oi = diagnosticoOjo(rx.oi)
  const generales: string[] = []
  const alertas: Resultado['alertas'] = []
  const guia: string[] = []

  const addN = num(rx.add)
  if ((addN && addN > 0) || (edad != null && edad >= 40 && p.orden.includes('add'))) generales.push('Presbicia')
  if (Math.abs(equivEsferico(rx.od) - equivEsferico(rx.oi)) >= 2) generales.push('Anisometropía')
  const pantallaAlta = a.pantallas === '4–8 h' || a.pantallas === '+8 h'
  const molestias = ['Cefalea', 'Fatiga visual', 'Ojo seco / sensación de arena', 'Ardor'].filter(s => a.sintomas?.includes(s))
  if (pantallaAlta && molestias.length) generales.push('Síndrome visual informático (probable)')

  // Alertas
  const alarma = (a.sintomas || []).filter(s => SINTOMAS_ALARMA.includes(s))
  if (alarma.length) alertas.push({ nivel: 'roja', texto: `Signos de alarma (${alarma.join(', ')}): referir a oftalmólogo` })
  const pup = (p.datos.pup || {}) as Record<string, unknown>
  if (p.estado.pup === 'realizada' && pup.normal === false) alertas.push({ nivel: 'roja', texto: 'Hallazgo en pupilas (PIRLA): valorar y considerar referir' })
  const avMal = [rx.av_od, rx.av_oi].map(avDenom).some(d => d != null && d > 30)
  if (avMal) alertas.push({ nivel: 'amarilla', texto: 'La agudeza con la graduación final no llega a 20/30: investigar causa' })
  const personales = a.antPersonales || [], familiares = a.antFamiliares || []
  if (personales.includes('Diabetes') || personales.includes('Hipertensión') || familiares.includes('Diabetes'))
    alertas.push({ nivel: 'amarilla', texto: 'Antecedentes de diabetes o hipertensión: sugerir revisión de fondo de ojo una vez al año' })
  if (familiares.includes('Glaucoma')) alertas.push({ nivel: 'amarilla', texto: 'Glaucoma en la familia: sugerir medición de presión intraocular' })

  // Próxima revisión
  let revisionMeses = 12
  if (edad != null && edad < 18) revisionMeses = 6
  if (alarma.length) revisionMeses = 3

  // Guía en palabras sencillas
  if (anterior) {
    const cambio = Math.abs(equivEsferico(rx.od) - equivEsferico(anterior.od)) + Math.abs(equivEsferico(rx.oi) - equivEsferico(anterior.oi))
    if (cambio >= 0.5) guia.push('Su graduación cambió desde su último examen; es normal con el tiempo. Por eso ya no ve igual de bien con sus lentes actuales.')
    else guia.push('Su graduación casi no cambió desde su último examen.')
  }
  const nombres = [od?.nombre, oi?.nombre].filter(Boolean).join(' ')
  if (nombres.includes('Miopía') || nombres.includes('miópico')) guia.push('Tiene miopía: ve bien de cerca pero borroso de lejos (letreros, la tele, al manejar). Los lentes le ayudan a enfocar de lejos.')
  if (nombres.includes('Hipermetropía') || nombres.includes('hipermetrópico')) guia.push('Tiene hipermetropía: su ojo hace un esfuerzo extra para enfocar, sobre todo de cerca. Eso cansa la vista y puede dar dolor de cabeza.')
  if (nombres.includes('Astigmatismo')) guia.push('Tiene astigmatismo: la córnea no es perfectamente redonda y la luz se enfoca un poco chueca. Se corrige con sus lentes.')
  if (generales.includes('Presbicia')) guia.push('Después de los 40 el ojo pierde poco a poco la capacidad de enfocar de cerca. Es parte natural de la edad y se corrige con la adición.')
  if (generales.includes('Anisometropía')) guia.push('Un ojo tiene bastante más graduación que el otro. Es importante usar los lentes para que los dos trabajen parejo.')
  if (generales.some(g => g.startsWith('Síndrome visual'))) guia.push('Las molestias vienen en buena parte de las horas frente a pantallas. Descanse la vista cada 20 minutos mirando a lo lejos y parpadee seguido.')
  if (alarma.length) guia.push('Algunos síntomas que nos platicó necesitan que lo revise un oftalmólogo pronto. No es para alarmarse, pero sí para no dejarlo pasar.')
  if (alertas.some(x => x.texto.includes('fondo de ojo'))) guia.push('Por sus antecedentes le recomendamos revisar el fondo de ojo una vez al año.')
  if (!guia.length) guia.push('Su vista está bien. Le recomendamos revisarse una vez al año.')

  return { od, oi, generales, alertas, revisionMeses, guia }
}

export function calcEdad(fecha: string | null | undefined): number | null {
  if (!fecha) return null
  const n = new Date(fecha + 'T12:00:00'), h = new Date()
  if (isNaN(n.getTime())) return null
  let e = h.getFullYear() - n.getFullYear()
  const m = h.getMonth() - n.getMonth()
  if (m < 0 || (m === 0 && h.getDate() < n.getDate())) e--
  return e >= 0 && e < 130 ? e : null
}
