// Mensajes de WhatsApp (solo administrador). El sistema guarda nombres en MAYÚSCULAS y fechas cortas;
// aquí se acomodan para que el mensaje se lea bien. El mensaje correcto se elige solo según el caso.
import { SUCURSAL_CONFIG } from '@/lib/sucursales'
import { numeroInternacional } from '@/lib/telefono'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// "ANA MARÍA RAMÍREZ" → "Ana"
export function nombrePila(nombre: string | null | undefined): string {
  const p = (nombre ?? '').trim().split(/\s+/)[0] ?? ''
  return p ? p.charAt(0).toLocaleUpperCase('es-MX') + p.slice(1).toLocaleLowerCase('es-MX') : ''
}
// "2026-12-18" → "el viernes 18 de diciembre"
export function fechaTexto(f: string): string {
  const d = new Date(f.slice(0, 10) + 'T12:00:00')
  return `el ${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`
}
// "2026-12-18" → "18 de diciembre"
export function fechaCorta(f: string): string {
  const d = new Date(f.slice(0, 10) + 'T12:00:00')
  return `${d.getDate()} de ${MESES[d.getMonth()]}`
}
// "16:30" → "a las 4:30 de la tarde"
export function horaTexto(h: string | null | undefined): string {
  if (!h) return ''
  const [hh, mm] = h.split(':').map(Number)
  if (!Number.isFinite(hh)) return ''
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  const parte = hh < 12 ? 'de la mañana' : hh < 19 ? 'de la tarde' : 'de la noche'
  return `a la${h12 === 1 ? '' : 's'} ${h12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${parte}`
}
// "Óptica Baja Visión" · "Óptica Rosarito · Plaza Laureles"
export function nombreOptica(sucursal: string | null | undefined): string {
  const c = sucursal ? SUCURSAL_CONFIG[sucursal] : undefined
  if (!c) return 'la óptica'
  return c.nombreLinea2 ? `${c.nombreLinea1} · ${sucursal}` : c.nombreLinea1
}
const dinero = (n: number) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

export type CasoMensaje =
  | { tipo: 'cita_primera' | 'cita_seguimiento'; nombre: string; sucursal: string | null; fecha: string; hora: string | null }
  | { tipo: 'no_vino' | 'revision_anual' | 'cotizacion' | 'examen_sin_compra'; nombre: string; sucursal: string | null }
  | { tipo: 'lab_listo' | 'lab_recordar' | 'lab_mes' | 'lab_vence'; nombre: string; sucursal: string | null; saldo?: number; limite?: string }

export function mensajeWhatsApp(c: CasoMensaje): string {
  const n = nombrePila(c.nombre), o = nombreOptica(c.sucursal)
  switch (c.tipo) {
    case 'cita_primera':
      return `Hola ${n}, ¿cómo estás? Te escribimos de ${o} para confirmar tu examen de la vista ${fechaTexto(c.fecha)}${c.hora ? ' ' + horaTexto(c.hora) : ''}. ¿Nos confirmas tu asistencia? ¡Te esperamos! 😊`
    case 'cita_seguimiento':
      return `Hola ${n}, ¿cómo te has sentido con tus lentes nuevos? Te recordamos tu revisión de seguimiento ${fechaTexto(c.fecha)}${c.hora ? ' ' + horaTexto(c.hora) : ''} en ${o}. Es rápida y sin costo. ¿Nos confirmas? 👓`
    case 'no_vino':
      return `Hola ${n}, te esperábamos en tu revisión y queremos asegurarnos de que todo vaya bien con tus lentes. ¿Qué día te acomoda pasar a ${o}? Con gusto te hacemos un espacio. 😊`
    case 'revision_anual':
      return `Hola ${n}, ¡ya pasó un año desde tu último examen de la vista! Es buen momento para revisar que tu graduación siga al día. ¿Te apartamos un espacio en ${o}? 👀`
    case 'cotizacion':
      return `Hola ${n}, ¿cómo estás? Te escribimos de ${o}. Seguimos guardando tu cotización de lentes y, si te decides esta semana, te damos un 10% de descuento. ¿Te gustaría pasar? Con gusto te apartamos tu armazón. 😊`
    case 'examen_sin_compra':
      return `Hola ${n}, ¡gracias por venir a tu examen de la vista en ${o}! Ya tienes tu graduación lista; cuando quieras elegir tus lentes, aquí te ayudamos. 😊`
    case 'lab_listo':
      return `Hola ${n}, ¡buenas noticias! Tus lentes ya están listos en ${o}. Pasa por ellos cuando gustes.${c.saldo && c.saldo > 0 ? ` Te queda un saldo de ${dinero(c.saldo)} para liquidar al recogerlos.` : ''} ¡Te esperamos! 🎉`
    case 'lab_recordar':
      return `Hola ${n}, ¿cómo estás? Solo para recordarte que tus lentes te esperan en ${o}. Pasa cuando gustes y te los ajustamos para que te queden perfectos. 👓`
    case 'lab_mes':
      return `Hola ${n}, tus lentes siguen esperándote en ${o} desde hace un mes. Nos encantaría que ya los estés disfrutando. ¿Qué día te queda bien pasar? 😊`
    case 'lab_vence':
      return `Hola ${n}, te escribimos de ${o} porque tus lentes están por cumplir 2 meses con nosotros, que es el tiempo máximo que los podemos guardar${c.limite ? ` (hasta el ${fechaCorta(c.limite)})` : ''}. ¿Nos ayudas pasando por ellos antes de esa fecha? 🙏`
  }
}

// Etapa de unos lentes listos según los días que llevan esperando (plazo máximo: 2 meses)
export function etapaLab(diasEsperando: number): 'lab_listo' | 'lab_recordar' | 'lab_mes' | 'lab_vence' {
  if (diasEsperando >= 50) return 'lab_vence'
  if (diasEsperando >= 30) return 'lab_mes'
  if (diasEsperando >= 5) return 'lab_recordar'
  return 'lab_listo'
}

// Número para wa.me con su lada (+52 México, +1 EE.UU.). Sin lada registrada se asume la indicada.
export function numeroWhatsApp(tel: string | null | undefined, ladaSiFalta = '52'): string {
  return numeroInternacional(tel, ladaSiFalta)
}
export const enlaceWhatsApp = (tel: string | null | undefined, texto: string, ladaSiFalta = '52') =>
  `https://wa.me/${numeroWhatsApp(tel, ladaSiFalta)}?text=${encodeURIComponent(texto)}`
