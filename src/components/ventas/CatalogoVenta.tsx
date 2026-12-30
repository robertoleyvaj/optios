'use client'

// Catálogo de consulta en Nueva venta: el vendedor revisa categorías, filtra,
// ve la ficha técnica de cada producto y lo agrega a la venta desde aquí.
import { useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X, Search, ChevronLeft, Plus, Info } from 'lucide-react'

export type TecLC = {
  marca?: string | null; diseno?: string | null; reemplazo?: string | null; material?: string | null
  agua_pct?: number | null; dkt?: number | null; curva_base?: string | null; diametro?: string | null
  rango_esfera?: string | null; rango_cilindro?: string | null; rango_adicion?: string | null
  presentacion?: string | null; notas_tecnicas?: string | null
}

export type ItemCatalogo = {
  id: number; nombre: string; categoria: string; precio: number; sku: string; stock: number
  precioFinal?: number; labMica?: string; labTratamiento?: string; tec?: TecLC
}

export type ArmazonCatalogo = {
  sku: string; marca: string; modelo: string; color: string; medidas: string | null; precio: number
  aqui: number; baja: number | null; mayo: number | null; plaza: number | null; bodega: number | null
}

export type GradUltra = { grad: string; stockBaja: number; stockMayo: number; stockPlaza: number }

type Receta = {
  od_esfera?: unknown; od_cilindro?: unknown; oi_esfera?: unknown; oi_cilindro?: unknown
  od_add?: unknown; oi_add?: unknown
} | null

type Props = {
  productos: ItemCatalogo[]
  armazones: ArmazonCatalogo[]
  sucursal: string
  esAdmin: boolean
  receta: Receta
  gradsUltra: GradUltra[]
  onAgregar: (p: ItemCatalogo) => void
  onAgregarArmazon: (a: ArmazonCatalogo) => void
  onClose: () => void
}

// ── Utilidades ────────────────────────────────────────────────────────────
const LC = 'Lentes de contacto'
const ARMZ = 'Armazones'
const nombreCategoria = (c: string) => {
  const k = c.trim().toLowerCase()
  if (k === 'lentes de contacto') return LC
  if (k === 'filtros') return 'Tratamientos'
  return c
}
const ORDEN = [LC, 'Micas', 'Tratamientos', 'Paquetes', 'Servicios']
const precioTxt = (n: number) => (n > 0 ? `$${n.toLocaleString('es-MX')}` : 'Sin costo')
const norm = (t: string) => t.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const DISENO: Record<string, string> = {
  esferico: 'Esférico', torico: 'Tórico', multifocal: 'Multifocal', color: 'Color', control_miopia: 'Control de miopía',
}
const REEMPLAZO: Record<string, string> = {
  diario: 'Diario', quincenal: 'Quincenal', mensual: 'Mensual', anual: 'Anual',
}
const DESC_LC: Record<string, string> = {
  esferico: 'Corrige miopía o hipermetropía.',
  torico: 'Corrige astigmatismo. Su diseño estabilizado mantiene la posición del lente al parpadear.',
  multifocal: 'Para presbicia: visión de lejos, intermedia y de cerca con el mismo lente.',
  color: 'Cambia o realza el color de los ojos. Disponible sin graduación o con graduación negativa.',
  control_miopia: 'Diseñado para frenar el avance de la miopía en niños.',
}
const DESC_REEMPLAZO: Record<string, string> = {
  diario: 'Se usa un día y se desecha; no requiere solución ni estuche.',
  quincenal: 'Se reemplaza cada dos semanas; requiere limpieza diaria con solución.',
  mensual: 'Se reemplaza cada mes; requiere limpieza diaria con solución.',
  anual: 'Uso prolongado de hasta un año con buen cuidado y limpieza diaria.',
}

// Tratamientos (filtros) por SKU
const DESC_TRAT: Record<string, { desc: string; tec: [string, string][] }> = {
  'FIL-AR':  { desc: 'Elimina los reflejos de luces y pantallas. Mejora la visión nocturna al conducir y la estética del lente.', tec: [['Compatible con', 'Todas las micas'], ['Recomendado para', 'Conducción nocturna y pantallas']] },
  'FIL-BL':  { desc: 'Filtra parte de la luz azul-violeta que emiten las pantallas. Ayuda a reducir el cansancio visual al final del día.', tec: [['Compatible con', 'Todas las micas'], ['Recomendado para', 'Más de 4 horas diarias de pantalla']] },
  'FIL-FC':  { desc: 'El lente se oscurece con la luz solar y se aclara en interiores; evita tener lentes de sol graduados por separado.', tec: [['Colores', 'Según la mica elegida'], ['Requiere', 'Agregar primero la mica']] },
  'FIL-POL': { desc: 'Elimina el deslumbramiento de superficies reflejantes como agua, arena o carretera.', tec: [['Colores', 'Gris, café, verde, azul'], ['Recomendado para', 'Conducción y actividades al aire libre']] },
  'FIL-TIN': { desc: 'Coloración fija del lente, uniforme o degradada, con fines estéticos o de protección solar ligera.', tec: [['Colores', 'Gris, café, verde, azul, rosado, morado, amarillo']] },
  'FIL-TRA': { desc: 'Fotocromático Transitions de respuesta rápida; se oscurece con el sol y se aclara en interiores.', tec: [['Tipos', 'Normal, Style Colors, Extra-Active']] },
}

// Micas: material e índice a partir del nombre
type InfoMica = { vision: string; material: string; indice: string; rango: string; min: number; max: number; nota?: string }
const infoMica = (nombre: string): InfoMica => {
  const n = norm(nombre)
  const vision = n.includes('PROGRESIV') ? 'Progresivo' : n.includes('BIFOCAL') ? 'Bifocal' : n.includes('MONOFOCAL') ? 'Monofocal' : 'Otro'
  if (n.includes('1.74')) return { vision, material: 'Alto índice', indice: '1.74', rango: 'Más de ±6.00', min: 6, max: 99, nota: 'La mica más delgada y ligera para graduaciones muy altas.' }
  if (n.includes('1.67')) return { vision, material: 'Alto índice', indice: '1.67', rango: '±4.00 a ±6.00', min: 4, max: 6, nota: 'Delgada y ligera; reduce el grosor del borde en graduaciones altas.' }
  if (n.includes('POLY') || n.includes('1.58') || n.includes('1.59')) return { vision, material: 'Policarbonato', indice: '1.58', rango: 'Hasta ±4.00', min: 2, max: 4, nota: 'Resistente a impactos. Recomendada para niños, deportistas y armazones al aire.' }
  if (n.includes('1.60')) return { vision, material: 'Alto índice', indice: '1.60', rango: '±2.00 a ±4.00', min: 2, max: 4, nota: 'Más delgada que la CR-39; buena opción para graduaciones medias.' }
  if (n.includes('ESSENTIAL') || n.includes('CR-39') || n.includes('CR39')) return { vision, material: 'CR-39 (resina)', indice: '1.50', rango: 'Hasta ±2.00', min: -1, max: 2, nota: 'Excelente calidad óptica para graduaciones bajas.' }
  return { vision, material: 'Otro', indice: '—', rango: '—', min: -99, max: -99 }
}
const GUIA_MATERIAL: [string, string][] = [
  ['Hasta ±2.00', 'CR-39 1.50'],
  ['±2.00 a ±4.00', 'Alto índice 1.60 o policarbonato 1.58'],
  ['±4.00 a ±6.00', 'Alto índice 1.67'],
  ['Más de ±6.00', 'Alto índice 1.74'],
]

// Mayor potencia de la receta (considerando el meridiano con cilindro)
const num = (v: unknown) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0 }
const potenciaMax = (r: Receta): number | null => {
  if (!r) return null
  const ojo = (e: unknown, c: unknown) => Math.max(Math.abs(num(e)), Math.abs(num(e) + num(c)))
  const p = Math.max(ojo(r.od_esfera, r.od_cilindro), ojo(r.oi_esfera, r.oi_cilindro))
  return p > 0 ? p : null
}
const tieneAdd = (r: Receta) => !!r && (num(r.od_add) > 0 || num(r.oi_add) > 0)

// ── Componente ────────────────────────────────────────────────────────────
type Fila =
  | { tipo: 'prod'; key: string; titulo: string; meta: string; precio: number; precioAntes?: number; p: ItemCatalogo; sugerida?: boolean }
  | { tipo: 'armz'; key: string; titulo: string; meta: string; precio: number; a: ArmazonCatalogo }

export default function CatalogoVenta({ productos, armazones, sucursal, esAdmin, receta, gradsUltra, onAgregar, onAgregarArmazon, onClose }: Props) {
  // Agrupar por categoría
  const grupos = useMemo(() => {
    const m = new Map<string, ItemCatalogo[]>()
    for (const p of productos) {
      if (p.sku === 'ULTRA-LC') continue                // Ultra ya viene en la lista de lentes de contacto
      const c = nombreCategoria(p.categoria || 'Otros')
      if (c === ARMZ) continue
      if (!m.has(c)) m.set(c, [])
      m.get(c)!.push(p)
    }
    return m
  }, [productos])

  const categorias = useMemo(() => {
    const otras = [...grupos.keys()].filter(c => !ORDEN.includes(c)).sort()
    const lista = [...ORDEN.filter(c => grupos.has(c)), ...otras]
    if (armazones.length > 0) lista.push(ARMZ)
    return lista
  }, [grupos, armazones.length])

  const [cat, setCat] = useState<string>(() => categorias[0] ?? LC)
  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState<Record<string, string>>({})
  const [sel, setSel] = useState<string | null>(null)
  const [fichaMovil, setFichaMovil] = useState(false)

  const pot = potenciaMax(receta)
  const conAdd = tieneAdd(receta)

  const cambiarCat = (c: string) => { setCat(c); setFiltros({}); setTexto(''); setSel(null); setFichaMovil(false) }
  const setFiltro = (k: string, v: string) => { setFiltros(f => ({ ...f, [k]: v })); setSel(null) }

  // Stock de Ultra
  const ultraAqui = (g: GradUltra) => sucursal === 'Baja Visión' ? g.stockBaja : sucursal === '5 de Mayo' ? g.stockMayo : g.stockPlaza
  const esUltra = (p: ItemCatalogo) => norm(p.nombre) === 'ULTRA'

  // Opciones de filtro por categoría
  const opcionesFiltro = useMemo((): Record<string, string[]> => {
    const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b))
    if (cat === LC) {
      const items = grupos.get(LC) ?? []
      return {
        Diseño: uniq(items.map(p => p.tec?.diseno ? DISENO[p.tec.diseno] ?? p.tec.diseno : null)),
        Reemplazo: ['Diario', 'Quincenal', 'Mensual', 'Anual'].filter(r => items.some(p => REEMPLAZO[p.tec?.reemplazo ?? ''] === r)),
        Marca: uniq(items.map(p => p.tec?.marca)),
      }
    }
    if (cat === 'Micas') {
      const items = grupos.get('Micas') ?? []
      return {
        Visión: ['Monofocal', 'Bifocal', 'Progresivo', 'Otro'].filter(v => items.some(p => infoMica(p.nombre).vision === v)),
        Material: uniq(items.map(p => infoMica(p.nombre).material)),
      }
    }
    if (cat === ARMZ) return { Marca: uniq(armazones.map(a => a.marca)), Existencia: ['En esta sucursal'] }
    return {}
  }, [cat, grupos, armazones])

  // Filas visibles
  const filas: Fila[] = useMemo(() => {
    const t = norm(texto.trim())
    const okTexto = (s: string) => !t || t.split(/\s+/).every(w => norm(s).includes(w))
    if (cat === ARMZ) {
      return armazones
        .filter(a => (!filtros.Marca || a.marca === filtros.Marca) && (!filtros.Existencia || a.aqui > 0))
        .filter(a => okTexto(`${a.marca} ${a.modelo} ${a.color} ${a.sku}`))
        .sort((a, b) => (b.aqui > 0 ? 1 : 0) - (a.aqui > 0 ? 1 : 0) || `${a.marca} ${a.modelo}`.localeCompare(`${b.marca} ${b.modelo}`))
        .slice(0, 200)
        .map(a => ({
          tipo: 'armz' as const, key: a.sku, titulo: `${a.marca} ${a.modelo}`.trim(), precio: a.precio, a,
          meta: [a.color, a.aqui > 0 ? `${a.aqui} en esta sucursal` : 'Sin existencia aquí'].filter(Boolean).join(' · '),
        }))
    }
    const items = grupos.get(cat) ?? []
    return items
      .filter(p => {
        if (cat === LC) {
          if (filtros['Diseño'] && (DISENO[p.tec?.diseno ?? ''] ?? p.tec?.diseno) !== filtros['Diseño']) return false
          if (filtros.Reemplazo && REEMPLAZO[p.tec?.reemplazo ?? ''] !== filtros.Reemplazo) return false
          if (filtros.Marca && p.tec?.marca !== filtros.Marca) return false
        }
        if (cat === 'Micas') {
          const im = infoMica(p.nombre)
          if (filtros['Visión'] && im.vision !== filtros['Visión']) return false
          if (filtros.Material && im.material !== filtros.Material) return false
        }
        return okTexto(`${p.nombre} ${p.sku} ${p.tec?.marca ?? ''}`)
      })
      .map(p => {
        let meta = ''
        let sugerida = false
        if (cat === LC) {
          meta = [DISENO[p.tec?.diseno ?? ''], REEMPLAZO[p.tec?.reemplazo ?? ''], p.tec?.marca].filter(Boolean).join(' · ')
          if (esUltra(p) && gradsUltra.some(g => ultraAqui(g) > 0)) meta += (meta ? ' · ' : '') + 'En existencia'
        } else if (cat === 'Micas') {
          const im = infoMica(p.nombre)
          meta = [im.vision !== 'Otro' ? im.vision : '', im.material !== 'Otro' ? `${im.material} ${im.indice}` : ''].filter(Boolean).join(' · ')
          if (pot != null && im.min > -99) sugerida = pot > im.min && pot <= im.max
        } else if (cat === 'Paquetes') {
          meta = [p.labMica, p.labTratamiento].filter(Boolean).join(' · ')
        } else {
          meta = p.sku
        }
        return {
          tipo: 'prod' as const, key: `${p.sku}-${p.id}`, titulo: p.nombre, meta, p, sugerida,
          precio: p.precioFinal || p.precio, precioAntes: p.precioFinal ? p.precio : undefined,
        }
      })
  }, [cat, grupos, armazones, filtros, texto, pot, gradsUltra]) // eslint-disable-line react-hooks/exhaustive-deps

  const actual = filas.find(f => f.key === sel) ?? filas[0] ?? null

  const elegir = (k: string) => { setSel(k); setFichaMovil(true) }
  const agregar = (f: Fila) => {
    if (f.tipo === 'armz') { if (f.a.aqui > 0) onAgregarArmazon(f.a) }
    else onAgregar(f.p)
  }

  // ── Ficha ──
  const renderFicha = (f: Fila) => {
    let sub = ''
    let desc = ''
    let tec: [string, string][] = []
    let stock: string | null = null
    let puedeAgregar = true
    let extra: ReactNode = null

    if (f.tipo === 'armz') {
      const a = f.a
      sub = `${a.marca} · ${a.sku}`
      tec = [['Color', a.color || '—'], ['Medidas', a.medidas || '—']]
      stock = esAdmin && a.baja != null
        ? `Baja Visión ${a.baja} · 5 de Mayo ${a.mayo} · Plaza Laureles ${a.plaza}${a.bodega != null ? ` · Bodega ${a.bodega}` : ''}`
        : a.aqui > 0 ? `${a.aqui} en esta sucursal` : 'Sin existencia en esta sucursal'
      puedeAgregar = a.aqui > 0
    } else {
      const p = f.p
      if (cat === LC) {
        const t = p.tec ?? {}
        sub = [t.marca, t.presentacion].filter(Boolean).join(' · ') || 'Lente de contacto'
        desc = [DESC_LC[t.diseno ?? ''], DESC_REEMPLAZO[t.reemplazo ?? '']].filter(Boolean).join(' ')
        tec = ([
          ['Diseño', DISENO[t.diseno ?? ''] ?? ''],
          ['Reemplazo', REEMPLAZO[t.reemplazo ?? ''] ?? ''],
          ['Material', t.material ?? ''],
          ['Oxígeno (Dk/t)', t.dkt != null ? String(t.dkt) : ''],
          ['Contenido de agua', t.agua_pct != null ? `${t.agua_pct}%` : ''],
          ['Curva base', t.curva_base ? `${t.curva_base} mm` : ''],
          ['Diámetro', t.diametro ? `${t.diametro} mm` : ''],
          ['Esfera', t.rango_esfera ?? ''],
          ['Cilindro', t.rango_cilindro ?? ''],
          ['Adición', t.rango_adicion ?? ''],
        ] as [string, string][]).filter(([, v]) => v)
        if (t.dkt != null && t.dkt >= 100) extra = <p className="text-[11.5px] text-teal-700 bg-teal-50 rounded-md px-2.5 py-1.5">Alta oxigenación: adecuado para uso prolongado durante el día.</p>
        if (t.notas_tecnicas) desc += (desc ? ' ' : '') + t.notas_tecnicas
        if (esUltra(p) && gradsUltra.length > 0) {
          const aqui = gradsUltra.filter(g => ultraAqui(g) > 0)
          if (esAdmin) {
            const suma = (k: keyof GradUltra) => gradsUltra.reduce((s, g) => s + Number(g[k] || 0), 0)
            stock = `En existencia: Baja Visión ${suma('stockBaja')} · 5 de Mayo ${suma('stockMayo')} · Plaza Laureles ${suma('stockPlaza')} cajas. Las demás graduaciones, sobre pedido.`
          } else {
            stock = aqui.length > 0
              ? `${aqui.length} graduaciones en existencia en esta sucursal. Las demás, sobre pedido.`
              : 'Sin existencia en esta sucursal; disponible sobre pedido.'
          }
        } else {
          stock = 'Sobre pedido'
        }
        if (tec.length === 0) extra = <p className="text-[11.5px] text-zinc-500">La ficha técnica de este lente aún no se ha capturado en Inventario.</p>
      } else if (cat === 'Micas') {
        const im = infoMica(p.nombre)
        sub = 'Mica por par'
        desc = [
          im.vision === 'Monofocal' ? 'Corrige la visión de lejos o de cerca con una sola graduación.'
            : im.vision === 'Bifocal' ? 'Dos zonas de graduación (lejos y cerca) con línea visible.'
            : im.vision === 'Progresivo' ? 'Visión de lejos, intermedia y de cerca en un solo lente, sin línea visible.' : '',
          im.nota ?? '',
        ].filter(Boolean).join(' ')
        tec = ([['Visión', im.vision], ['Material', im.material], ['Índice', im.indice], ['Graduación recomendada', im.rango]] as [string, string][])
          .filter(([, v]) => v && v !== '—' && v !== 'Otro')
        extra = (
          <div className="rounded-lg border border-zinc-100 bg-white">
            <p className="px-3 pt-2.5 pb-1 text-[11px] font-semibold text-zinc-500 uppercase tracking-wide">Guía de material por graduación</p>
            <table className="w-full text-[11.5px]">
              <tbody>
                {GUIA_MATERIAL.map(([g, m]) => (
                  <tr key={g} className="border-t border-zinc-50"><td className="px-3 py-1.5 text-zinc-500">{g}</td><td className="px-3 py-1.5 text-right font-medium text-zinc-700">{m}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      } else if (cat === 'Tratamientos') {
        const d = DESC_TRAT[p.sku]
        sub = 'Se agrega a la mica'
        desc = d?.desc ?? ''
        tec = d?.tec ?? []
      } else if (cat === 'Paquetes') {
        sub = 'Paquete'
        tec = ([['Mica', p.labMica ?? ''], ['Tratamiento', p.labTratamiento ?? ''], ['Armazón', 'Línea económica']] as [string, string][]).filter(([, v]) => v)
      } else {
        sub = cat === 'Servicios' ? 'Servicio' : cat
        tec = [['Código', p.sku]]
      }
    }

    return (
      <div className="flex flex-col gap-3 h-full">
        <div>
          <h3 className="text-[16px] font-semibold text-zinc-900 leading-snug">{f.titulo}</h3>
          {sub && <p className="text-xs text-zinc-500 mt-0.5">{sub}</p>}
        </div>
        {desc && <p className="text-[12.5px] leading-relaxed text-zinc-600">{desc}</p>}
        {tec.length > 0 && (
          <table className="w-full text-xs">
            <tbody>
              {tec.map(([k, v]) => (
                <tr key={k} className="border-b border-zinc-100 last:border-0">
                  <td className="py-1.5 pr-3 text-zinc-500 align-top">{k}</td>
                  <td className="py-1.5 text-right font-semibold text-zinc-800 tabular-nums">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {extra}
        {stock && <p className="text-xs text-zinc-600">{stock}</p>}
        <div className="mt-auto pt-2">
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-xl font-bold text-zinc-900 tabular-nums">{precioTxt(f.precio)}</span>
            {f.tipo === 'prod' && f.precioAntes && <span className="text-xs text-zinc-400 line-through">{precioTxt(f.precioAntes)}</span>}
          </div>
          <button onClick={() => agregar(f)} disabled={!puedeAgregar}
            className="w-full flex items-center justify-center gap-1.5 bg-[#0B0E14] text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed">
            <Plus className="w-4 h-4" /> Agregar a la venta
          </button>
        </div>
      </div>
    )
  }

  const filtrosUI = Object.entries(opcionesFiltro).filter(([, ops]) => ops.length > 0)

  // Se monta en <body> para quedar por encima del menú lateral y de cualquier contenedor de la página
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-stretch md:items-center justify-center md:p-6" onClick={onClose}>
      <div className="bg-white w-full md:max-w-6xl md:h-[85vh] h-full md:rounded-2xl shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Encabezado */}
        <div className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-zinc-100">
          {fichaMovil && actual ? (
            <button onClick={() => setFichaMovil(false)} className="md:hidden p-1 -ml-1 text-zinc-500" aria-label="Volver"><ChevronLeft className="w-5 h-5" /></button>
          ) : null}
          <h2 className="text-sm font-semibold text-zinc-900">Catálogo</h2>
          <span className="text-xs text-zinc-400 hidden sm:inline">{sucursal}</span>
          <div className="relative flex-1 max-w-md ml-auto">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input value={texto} onChange={e => { setTexto(e.target.value); setSel(null) }} placeholder={`Buscar en ${cat.toLowerCase()}`}
              className="w-full pl-8 pr-3 py-1.5 text-[13px] bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30" />
          </div>
          <button onClick={onClose} className="p-1.5 text-zinc-400 hover:text-zinc-700" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        </div>

        {/* Categorías en celular */}
        <div className={`md:hidden px-4 py-2 border-b border-zinc-100 ${fichaMovil ? 'hidden' : ''}`}>
          <label className="text-xs text-zinc-500 flex items-center gap-2">Categoría:
            <select value={cat} onChange={e => cambiarCat(e.target.value)}
              className="bg-transparent font-semibold text-zinc-900 border-b border-dashed border-zinc-400 focus:outline-none">
              {categorias.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>

        <div className="flex-1 min-h-0 grid md:grid-cols-[180px_minmax(0,1fr)_320px]">
          {/* Categorías (escritorio) */}
          <nav className="hidden md:flex flex-col gap-0.5 border-r border-zinc-100 p-2 overflow-y-auto">
            {categorias.map(c => {
              const n = c === ARMZ ? armazones.length : (grupos.get(c)?.length ?? 0)
              return (
                <button key={c} onClick={() => cambiarCat(c)}
                  className={`flex items-center justify-between text-left px-3 py-2 rounded-lg text-[13px] ${c === cat ? 'bg-zinc-100 text-zinc-900 font-semibold' : 'text-zinc-600 hover:bg-zinc-50'}`}>
                  <span className="truncate">{c}</span><span className="text-[11px] text-zinc-400 font-normal">{n}</span>
                </button>
              )
            })}
          </nav>

          {/* Lista */}
          <div className={`flex flex-col min-h-0 ${fichaMovil ? 'hidden md:flex' : 'flex'}`}>
            {(filtrosUI.length > 0 || (cat === 'Micas' && pot != null)) && (
              <div className="px-4 py-2.5 border-b border-zinc-100 flex flex-col gap-2">
                {filtrosUI.length > 0 && (
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-zinc-500">
                    {filtrosUI.map(([k, ops]) => (
                      <label key={k} className="flex items-center gap-1.5">{k}:
                        <select value={filtros[k] ?? ''} onChange={e => setFiltro(k, e.target.value)}
                          className="bg-transparent font-semibold text-zinc-900 border-b border-dashed border-zinc-400 focus:outline-none cursor-pointer">
                          <option value="">{k === 'Existencia' ? 'Todas' : k === 'Marca' || k === 'Visión' ? 'Todas' : 'Todos'}</option>
                          {ops.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                {cat === 'Micas' && pot != null && (
                  <p className="flex items-start gap-1.5 text-[12px] text-teal-800 bg-teal-50 rounded-md px-2.5 py-1.5">
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Graduación del paciente: potencia máxima ±{pot.toFixed(2)}. Las micas marcadas como sugeridas corresponden a ese rango.{conAdd ? ' La receta incluye adición: considere bifocal o progresivo.' : ''}</span>
                  </p>
                )}
              </div>
            )}
            <div className="flex-1 overflow-y-auto p-2">
              {filas.length === 0 && <p className="text-sm text-zinc-400 text-center py-10">Sin resultados</p>}
              {filas.map(f => {
                const on = actual?.key === f.key
                return (
                  <button key={f.key} onClick={() => elegir(f.key)}
                    className={`w-full grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-left px-3 py-2.5 rounded-lg ${on ? 'md:bg-teal-50 md:shadow-[inset_3px_0_0_#0D9488]' : 'hover:bg-zinc-50'}`}>
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-[13.5px] font-semibold text-zinc-900 truncate">{f.titulo}</span>
                      {f.tipo === 'prod' && f.sugerida && <span className="shrink-0 text-[10px] font-semibold text-teal-700 border border-teal-200 rounded px-1.5 py-px">Sugerida</span>}
                    </span>
                    <span className="row-span-2 self-center text-right text-[13.5px] font-semibold text-zinc-900 tabular-nums">{precioTxt(f.precio)}</span>
                    <span className={`text-xs truncate ${f.tipo === 'armz' && f.a.aqui <= 0 ? 'text-amber-600' : 'text-zinc-500'}`}>{f.meta}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ficha */}
          <aside className={`md:border-l border-zinc-100 bg-zinc-50/60 p-4 md:p-5 overflow-y-auto ${fichaMovil ? 'block' : 'hidden md:block'}`}>
            {actual ? renderFicha(actual) : <p className="text-sm text-zinc-400">Seleccione un producto para ver su ficha.</p>}
          </aside>
        </div>
      </div>
    </div>
  , document.body)
}
