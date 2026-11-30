// Cambios de pruebas que manda el celular (o la compu). Se aplican prueba por prueba:
// si llega un cambio más viejo que el que ya está guardado, se ignora (no pisa datos nuevos).
import type { EstadoPrueba, PruebasEstado } from './tipos'
import { ordenar, PRUEBA } from './catalogo'

export type Cambio = { id: string; at: string; datos?: Record<string, unknown>; estado?: EstadoPrueba }

export const pruebasVacias = (orden: string[] = []): PruebasEstado => ({
  orden, estado: Object.fromEntries(orden.map(id => [id, 'pendiente'])), datos: {}, cambios: {},
})

export function aplicarCambios(base: PruebasEstado | null, cambios: Cambio[]): PruebasEstado {
  const p: PruebasEstado = {
    orden: [...(base?.orden ?? [])],
    estado: { ...(base?.estado ?? {}) },
    datos: { ...(base?.datos ?? {}) },
    cambios: { ...(base?.cambios ?? {}) },
  }
  for (const c of cambios) {
    if (!c || typeof c.id !== 'string' || !PRUEBA[c.id]) continue
    const prev = p.cambios![c.id]
    if (prev && c.at && c.at < prev) continue
    if (!p.orden.includes(c.id)) p.orden = ordenar([...p.orden, c.id])
    if (c.datos && typeof c.datos === 'object') p.datos[c.id] = c.datos
    if (c.estado) p.estado[c.id] = c.estado
    else if (!p.estado[c.id]) p.estado[c.id] = 'pendiente'
    p.cambios![c.id] = c.at || new Date().toISOString()
  }
  return p
}
