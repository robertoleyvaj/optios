// Tipos y listas del examen nuevo (versión 2)

export type Ojo = { esfera: string; cilindro: string; eje: string }
export type Kera = { r1: string; r2: string }

export type EstadoPrueba = 'pendiente' | 'realizada' | 'omitida'

export type PruebasEstado = {
  orden: string[]
  estado: Record<string, EstadoPrueba>
  datos: Record<string, Record<string, unknown>>
  cambios?: Record<string, string>       // id de prueba → ISO de su último cambio (para no pisar datos)
}

export type Anamnesis = {
  motivos: string[]
  sintomas: string[]
  antOculares: string[]
  usaLentesDesde: string
  antPersonales: string[]
  antFamiliares: string[]
  pantallas: string
  aireLibre: string
  actividades: string[]
  observaciones: string
}

export const anamnesisVacia = (): Anamnesis => ({
  motivos: [], sintomas: [], antOculares: [], usaLentesDesde: '', antPersonales: [], antFamiliares: [],
  pantallas: '', aireLibre: '', actividades: [], observaciones: '',
})

export const MOTIVOS = [
  'Disminución de visión lejana', 'Disminución de visión cercana', 'Revisión de rutina',
  'Cambio de lentes', 'Lentes de contacto', 'Molestia u ojo rojo',
]

export const SINTOMAS_VISUALES = [
  'Visión borrosa', 'Fatiga visual', 'Dificultad para enfocar al cambiar de distancia',
  'Halos o deslumbramiento nocturno', 'Fotofobia', 'Diplopía', 'Mala visión nocturna',
]
export const SINTOMAS_OCULARES = [
  'Cefalea', 'Ojo seco / sensación de arena', 'Ardor', 'Prurito (comezón)', 'Lagrimeo',
  'Secreción', 'Ojo rojo', 'Miodesopsias (moscas volantes)',
]
export const SINTOMAS_ALARMA = [
  'Fotopsias (destellos)', 'Sombra o cortina en la visión', 'Pérdida súbita de visión', 'Dolor ocular intenso',
]

export const ANT_OCULARES = ['Usuario de lentes', 'Lentes de contacto', 'Cirugía ocular', 'Traumatismo', 'Glaucoma', 'Catarata', 'Ambliopía', 'Estrabismo']
export const ANT_PERSONALES = ['Diabetes', 'Hipertensión', 'Tiroides', 'Alergias', 'Embarazo o lactancia', 'Medicamentos']
export const ANT_FAMILIARES = ['Glaucoma', 'Diabetes', 'Miopía alta', 'Desprendimiento de retina', 'Ceguera']

export const RANGOS_PANTALLAS = ['<2 h', '2–4 h', '4–8 h', '+8 h']
export const RANGOS_AIRE = ['<1 h', '1–2 h', '2–4 h', '+4 h']
export const ACTIVIDADES = ['Conducción nocturna', 'Trabajo en computadora', 'Lectura prolongada', 'Exposición solar', 'Deporte', 'Tabaquismo']

export const NEGADOS = 'Negados'
export const NINGUNO = 'Asintomático'
