// Tipos del contacto con el paciente en Laboratorio (API /api/lab/contactos y vista de tienda)
export type EventoLab = {
  fecha: string
  tipo: 'estado' | 'contacto' | 'nota' | 'verificacion' | 'whatsapp' | 'laboratorio'
  canal?: string | null
  resultado?: string | null
  notas?: string | null
  quien?: string | null
  estadoAntes?: string | null
  estadoDespues?: string | null
}
export type InfoOrdenLab = { saldo: number; ventaId: string | null; folioVenta: string | null; visita: string | null; eventos: EventoLab[] }
