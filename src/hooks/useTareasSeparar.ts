'use client'
// Tareas "Separe de exhibición" de la sucursal actual. Se refresca cada minuto y cuando
// alguien marca una como hecha (evento 'tareas-separar'), para que el número rojo del
// menú y la lista del Inicio siempre coincidan.
import { useCallback, useEffect, useState } from 'react'
import { getSucursalActual, getUsuarioLocal } from '@/lib/session'

export type TareaSeparar = {
  id: number; created_at: string; sku: string | null; marca: string | null; modelo: string | null
  nombre: string | null; color: string | null; medidas: string | null; ubicacion: string
}

export function useTareasSeparar() {
  const [tareas, setTareas] = useState<TareaSeparar[]>([])
  const cargar = useCallback(async () => {
    const u = getUsuarioLocal()
    if (!u?.rol || u.rol === 'repartidor' || u.rol === 'web') return
    const todas = (u.rol === 'administrador' || u.rol === 'gerente') && (!u.sucursal || u.sucursal === 'Todas')
    try {
      const r = await fetch(`/api/tareas/separar${todas ? '' : `?sucursal=${encodeURIComponent(getSucursalActual())}`}`)
      const j = await r.json()
      if (j.ok) setTareas(j.tareas ?? [])
    } catch { /* sin conexión */ }
  }, [])
  useEffect(() => {
    const t0 = setTimeout(cargar, 0)
    const t = setInterval(cargar, 60000)
    const f = () => { cargar() }
    window.addEventListener('tareas-separar', f)
    window.addEventListener('sucursal-cambio', f)
    return () => { clearTimeout(t0); clearInterval(t); window.removeEventListener('tareas-separar', f); window.removeEventListener('sucursal-cambio', f) }
  }, [cargar])
  return { tareas, recargar: cargar }
}
