// Catálogo de pruebas del examen nuevo (versión 2).
// Cada prueba tiene un "tipo" de captura. Las de tipo 'base' usan el formato común
// (Normal / Con hallazgo + campos simples + nota) hasta que se detallen una por una.

export type TipoCaptura =
  | 'av' | 'avc' | 'lenso' | 'auto' | 'subj' | 'add' | 'dom' | 'pup' | 'dp' | 'quer' | 'base'

export type CampoBase = { k: string; label: string; porOjo?: boolean; unidad?: string }

export type Prueba = {
  id: string
  nombre: string
  categoria: string
  minutos: number
  tipo: TipoCaptura
  campos?: CampoBase[]
  ayuda?: string
}

export const CATEGORIAS = [
  'Agudeza visual', 'Refracción', 'Córnea', 'Cerca y acomodación', 'Visión binocular',
  'Sensorial', 'Salud ocular', 'Baja visión', 'Medidas', 'Lentes de contacto',
] as const

export const PRUEBAS: Prueba[] = [
  // Agudeza
  { id: 'av',    nombre: 'Agudeza visual lejana',  categoria: 'Agudeza visual', minutos: 2, tipo: 'av' },
  { id: 'avc',   nombre: 'Agudeza visual cercana', categoria: 'Agudeza visual', minutos: 1, tipo: 'avc' },
  { id: 'est',   nombre: 'Agujero estenopeico',    categoria: 'Agudeza visual', minutos: 1, tipo: 'base', campos: [{ k: 'av', label: 'AV con estenopeico', porOjo: true }] },
  // Refracción
  { id: 'lenso', nombre: 'Lensometría',            categoria: 'Refracción', minutos: 2, tipo: 'lenso' },
  { id: 'auto',  nombre: 'Autorrefractómetro',     categoria: 'Refracción', minutos: 2, tipo: 'auto' },
  { id: 'reti',  nombre: 'Retinoscopía',           categoria: 'Refracción', minutos: 4, tipo: 'base', campos: [{ k: 'rx', label: 'Resultado', porOjo: true }] },
  { id: 'subj',  nombre: 'Refracción subjetiva',   categoria: 'Refracción', minutos: 6, tipo: 'subj' },
  { id: 'add',   nombre: 'Adición',                categoria: 'Refracción', minutos: 2, tipo: 'add' },
  // Córnea
  { id: 'quer',  nombre: 'Queratometría',          categoria: 'Córnea', minutos: 1, tipo: 'quer' },
  { id: 'topo',  nombre: 'Topografía',             categoria: 'Córnea', minutos: 3, tipo: 'base' },
  // Cerca y acomodación
  { id: 'amp',   nombre: 'Amplitud de acomodación',       categoria: 'Cerca y acomodación', minutos: 2, tipo: 'base', campos: [{ k: 'd', label: 'Amplitud', porOjo: true, unidad: 'D' }] },
  { id: 'ppc',   nombre: 'Punto próximo de convergencia', categoria: 'Cerca y acomodación', minutos: 1, tipo: 'base', campos: [{ k: 'rotura', label: 'Rotura', unidad: 'cm' }, { k: 'recobro', label: 'Recobro', unidad: 'cm' }] },
  { id: 'flex',  nombre: 'Flexibilidad acomodativa',      categoria: 'Cerca y acomodación', minutos: 3, tipo: 'base', campos: [{ k: 'cpm', label: 'Ciclos por minuto', unidad: 'cpm' }] },
  // Binocular
  { id: 'dom',   nombre: 'Ojo dominante',          categoria: 'Visión binocular', minutos: 1, tipo: 'dom' },
  { id: 'mot',   nombre: 'Motilidad ocular',       categoria: 'Visión binocular', minutos: 1, tipo: 'base' },
  { id: 'cover', nombre: 'Cover test',             categoria: 'Visión binocular', minutos: 2, tipo: 'base', campos: [{ k: 'lejos', label: 'Lejos' }, { k: 'cerca', label: 'Cerca' }] },
  { id: 'mad',   nombre: 'Varilla de Maddox',      categoria: 'Visión binocular', minutos: 2, tipo: 'base', campos: [{ k: 'h', label: 'Horizontal', unidad: 'Δ' }, { k: 'v', label: 'Vertical', unidad: 'Δ' }] },
  { id: 'verg',  nombre: 'Vergencias',             categoria: 'Visión binocular', minutos: 4, tipo: 'base', campos: [{ k: 'bn', label: 'Base nasal' }, { k: 'bt', label: 'Base temporal' }] },
  { id: 'worth', nombre: 'Luces de Worth',         categoria: 'Visión binocular', minutos: 1, tipo: 'base', campos: [{ k: 'luces', label: 'Luces que ve' }] },
  { id: 'ster',  nombre: 'Estereopsis',            categoria: 'Visión binocular', minutos: 2, tipo: 'base', campos: [{ k: 'seg', label: 'Resultado', unidad: '″ de arco' }] },
  // Sensorial
  { id: 'ishi',  nombre: 'Ishihara (color)',       categoria: 'Sensorial', minutos: 2, tipo: 'base', campos: [{ k: 'aciertos', label: 'Láminas correctas', porOjo: true }] },
  { id: 'd15',   nombre: 'Farnsworth D-15',        categoria: 'Sensorial', minutos: 4, tipo: 'base' },
  { id: 'ams',   nombre: 'Rejilla de Amsler',      categoria: 'Sensorial', minutos: 1, tipo: 'base' },
  { id: 'cont',  nombre: 'Sensibilidad al contraste', categoria: 'Sensorial', minutos: 3, tipo: 'base', campos: [{ k: 'v', label: 'Resultado', porOjo: true }] },
  // Salud ocular
  { id: 'pup',   nombre: 'Reflejos pupilares (PIRLA)', categoria: 'Salud ocular', minutos: 1, tipo: 'pup' },
  { id: 'bio',   nombre: 'Segmento anterior',      categoria: 'Salud ocular', minutos: 3, tipo: 'base' },
  { id: 'fondo', nombre: 'Fondo de ojo',           categoria: 'Salud ocular', minutos: 4, tipo: 'base', campos: [{ k: 'equipo', label: 'Equipo (oftalmoscopio, lámpara, retinógrafo)' }, { k: 'mac', label: 'Mácula', porOjo: true }, { k: 'nervio', label: 'Nervio óptico', porOjo: true }] },
  { id: 'pio',   nombre: 'Presión intraocular',    categoria: 'Salud ocular', minutos: 2, tipo: 'base', campos: [{ k: 'mmhg', label: 'PIO', porOjo: true, unidad: 'mmHg' }] },
  { id: 'seco',  nombre: 'Ojo seco (BUT / Schirmer)', categoria: 'Salud ocular', minutos: 4, tipo: 'base', campos: [{ k: 'but', label: 'BUT', porOjo: true, unidad: 's' }, { k: 'sch', label: 'Schirmer', porOjo: true, unidad: 'mm' }] },
  { id: 'cvc',   nombre: 'Campo visual por confrontación', categoria: 'Salud ocular', minutos: 2, tipo: 'base' },
  // Baja visión
  { id: 'avbv',  nombre: 'Agudeza de baja visión', categoria: 'Baja visión', minutos: 3, tipo: 'base', campos: [{ k: 'av', label: 'AV', porOjo: true }] },
  { id: 'mag',   nombre: 'Magnificación requerida', categoria: 'Baja visión', minutos: 4, tipo: 'base', campos: [{ k: 'x', label: 'Aumento', unidad: 'x' }] },
  { id: 'ayu',   nombre: 'Prueba de ayudas ópticas', categoria: 'Baja visión', minutos: 8, tipo: 'base', campos: [{ k: 'ayuda', label: 'Ayuda probada' }] },
  // Medidas
  { id: 'dp',    nombre: 'Distancia pupilar',      categoria: 'Medidas', minutos: 1, tipo: 'dp' },
  { id: 'alt',   nombre: 'Altura de montaje',      categoria: 'Medidas', minutos: 1, tipo: 'base', campos: [{ k: 'mm', label: 'Altura', porOjo: true, unidad: 'mm' }] },
  // Lentes de contacto
  { id: 'lcpar', nombre: 'Parámetros del lente de contacto', categoria: 'Lentes de contacto', minutos: 2, tipo: 'base', campos: [{ k: 'marca', label: 'Marca / modelo' }, { k: 'cb', label: 'Curva base', porOjo: true }, { k: 'pot', label: 'Poder', porOjo: true }] },
  { id: 'lcsob', nombre: 'Sobre-refracción',       categoria: 'Lentes de contacto', minutos: 3, tipo: 'base', campos: [{ k: 'rx', label: 'Resultado', porOjo: true }] },
  { id: 'lcadap', nombre: 'Evaluación de adaptación', categoria: 'Lentes de contacto', minutos: 4, tipo: 'base' },
]

export const PRUEBA: Record<string, Prueba> = Object.fromEntries(PRUEBAS.map(p => [p.id, p]))

// Rutina general de GON. AV cercana y adición solo desde los 40 años.
export const RUTINA_BASE = ['av', 'lenso', 'auto', 'subj', 'dom', 'pup', 'dp']
export const EDAD_PRESBICIA = 40

export function rutinaPorEdad(edad: number | null): string[] {
  const r = [...RUTINA_BASE]
  if (edad != null && edad >= EDAD_PRESBICIA) {
    r.splice(r.indexOf('av') + 1, 0, 'avc')
    r.splice(r.indexOf('subj') + 1, 0, 'add')
  }
  return r
}

// Orden natural del examen: al agregar una prueba se acomoda en su lugar del catálogo
export function ordenar(ids: string[]): string[] {
  const pos = new Map(PRUEBAS.map((p, i) => [p.id, i]))
  return [...new Set(ids)].sort((a, b) => (pos.get(a) ?? 99) - (pos.get(b) ?? 99))
}

// Sugerencias para agregar a media consulta según la anamnesis
export function sugeridas(sintomas: string[], antecedentes: string[]): string[] {
  const s = new Set<string>()
  const tiene = (x: string) => sintomas.includes(x)
  if (tiene('Cefalea') || tiene('Fatiga visual') || tiene('Dificultad para enfocar al cambiar de distancia')) { s.add('ppc'); s.add('mad'); s.add('amp') }
  if (tiene('Diplopía')) { s.add('cover'); s.add('mad'); s.add('mot') }
  if (tiene('Ojo seco / sensación de arena') || tiene('Ardor')) s.add('seco')
  if (tiene('Miodesopsias (moscas volantes)') || tiene('Fotopsias (destellos)') || tiene('Sombra o cortina en la visión')) s.add('fondo')
  if (antecedentes.includes('Diabetes') || antecedentes.includes('Hipertensión')) s.add('fondo')
  if (antecedentes.includes('Glaucoma')) s.add('pio')
  return [...s]
}
