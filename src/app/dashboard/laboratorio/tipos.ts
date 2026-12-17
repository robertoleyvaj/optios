// Tipos compartidos de Laboratorio (página y vista de tienda)
export type EstadoOrden =
  | 'recibido'
  | 'en_laboratorio'
  | 'en_camino'
  | 'en_sucursal'
  | 'listo'
  | 'entregado'
  | 'problema'

export type OrdenLab = {
  id: number
  supabaseId: string   // UUID real en Supabase ('' en mock)
  folio: string
  folioVenta: string   // vínculo con venta (folio de texto)
  ventaId: string      // id real de la venta (uuid) — liga costos/finanzas
  pacienteId: string   // vínculo directo con expediente
  paciente: string
  telefono: string
  sucursal: string
  laboratorio: string
  tipoMica: string
  armazon: 'propio' | 'comprado'
  descripcionArmazon: string
  od: string
  oi: string
  add: string
  dp: string
  altura: string           // altura de montaje (progresivos/bifocales)
  tratamiento: string      // texto libre: filtros que compró (antirreflejo, transition, etc.)
  colorTratamiento: string // para tinte o polarizado
  urgente: boolean
  fechaIngreso: string
  fechaPromesa: string
  fechaEntrega: string
  fechaEnvioLab: string    // cuando Sergio lo dejó en el lab
  fechaRecogidaLab: string // cuando Sergio lo recogió del lab
  pagadoLab: boolean                              // si ya se pagó al laboratorio
  fechaPagoLab: string                            // cuándo se pagó
  metodoPagoLab: 'transferencia' | 'efectivo' | '' // cómo se pagó
  estado: EstadoOrden
  costoLab: number
  precioCliente: number
  anticipo: number
  notas: string
  creadoPor: string            // quién registró la orden
  // Rastreo extendido
  verificado: boolean         // lente revisado al llegar a la óptica
  verificadoPor: string       // quién lo revisó
  fechaVerificacion: string   // cuándo se revisó
  notasVerificacion: string   // qué se revisó / problema encontrado
  motivoRetraso: string       // por qué se retrasó (si aplica)
  // Garantía
  folioOrigen: string         // folio de la orden original (solo en garantías)
  esGarantia: boolean         // true = orden de reposición por garantía
  motivoProblema: string      // motivo del problema al verificar
  archivado: boolean          // true = repartidor ya recogió la orden problema
  recogidoAt?: string
  visitaProgramada?: string   // fecha en que el paciente indicó que pasará (YYYY-MM-DD)         // Sergio ya lo recogió en la óptica (todavía no lo deja en el lab)
}
