'use client'
// Inicio: tareas pendientes de la sucursal, en una línea cada una (sin datos de la venta).
import { useState } from 'react'
import { Check } from 'lucide-react'
import { useTareasSeparar } from '@/hooks/useTareasSeparar'

const SUC: Record<string, string> = { baja: 'Baja Visión', mayo: '5 de Mayo', plaza: 'Plaza Laureles', bodega: 'Bodega' }

export default function TareasSeparar() {
  const { tareas } = useTareasSeparar()
  const [hechas, setHechas] = useState<number[]>([])
  const [guardando, setGuardando] = useState<number | null>(null)
  const pendientes = tareas.filter(t => !hechas.includes(t.id))
  const variasSuc = new Set(pendientes.map(t => t.ubicacion)).size > 1

  const listo = async (id: number) => {
    setGuardando(id)
    try {
      const r = await fetch('/api/tareas/separar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      const j = await r.json()
      if (j.ok) { setHechas(h => [...h, id]); window.dispatchEvent(new Event('tareas-separar')) }
    } finally { setGuardando(null) }
  }

  if (!pendientes.length) return null
  return (
    <div className="flex flex-col gap-2">
      {pendientes.map(t => {
        const modelo = [t.marca, t.modelo].filter(Boolean).join(' ') || t.nombre || 'Armazón'
        const detalle = [t.nombre && t.nombre !== t.modelo ? t.nombre : null, t.color, t.medidas, t.sku].filter(Boolean).join(' · ')
        return (
          <div key={t.id} className="flex items-center gap-3 bg-white border border-zinc-200 rounded-xl pl-3.5 pr-2 py-2">
            <span className="w-2 h-2 rounded-full bg-red-500 flex-none" />
            <div className="flex-1 min-w-0">
              <p className="text-[13.5px] text-zinc-800 truncate">Separe de exhibición: <span className="font-semibold">{modelo}</span></p>
              {(detalle || variasSuc) && <p className="text-[12px] text-zinc-500 truncate">{detalle}{variasSuc ? `${detalle ? ' · ' : ''}${SUC[t.ubicacion] ?? t.ubicacion}` : ''}</p>}
            </div>
            <button onClick={() => listo(t.id)} disabled={guardando === t.id}
              className="flex-none inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-[12.5px] font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50">
              <Check className="w-3.5 h-3.5" />{guardando === t.id ? 'Guardando…' : 'Listo'}
            </button>
          </div>
        )
      })}
    </div>
  )
}
