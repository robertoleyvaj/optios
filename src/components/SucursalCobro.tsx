'use client'
// "Venta en: 5 de Mayo" antes de guardar un cobro o una venta.
// Vendedoras: solo se muestra (es la sucursal del equipo). Admin (o gerente en su teléfono): elige
// la sucursal; si ya eligió hoy, viene propuesta. Lo que elija queda para el resto del día.
import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { sucursalParaCobrar, setSucursalSesion } from '@/lib/session'

const SUCS = ['Baja Visión', '5 de Mayo', 'Plaza Laureles']

/** Devuelve [sucursal elegida o null, elemento a pintar]. */
export function useSucursalCobro(): [string | null, React.ReactNode] {
  const [info, setInfo] = useState<{ sucursal: string | null; preguntar: boolean }>({ sucursal: null, preguntar: false })
  useEffect(() => { const t = setTimeout(() => setInfo(sucursalParaCobrar()), 0); return () => clearTimeout(t) }, [])
  const elegir = (s: string) => { setSucursalSesion(s); setInfo(i => ({ ...i, sucursal: s })) }
  const ui = info.preguntar ? (
    <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
      <p className="text-xs font-semibold text-zinc-500 mb-1.5 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />¿En qué sucursal estás?</p>
      <div className="flex flex-wrap gap-1.5">
        {SUCS.map(s => (
          <button key={s} type="button" onClick={() => elegir(s)}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border transition-colors ${info.sucursal === s ? 'bg-[#0B0E14] text-white border-[#0B0E14]' : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300'}`}>{s}</button>
        ))}
      </div>
    </div>
  ) : info.sucursal ? (
    <p className="text-[12.5px] text-zinc-500 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />Venta en: <span className="font-semibold text-zinc-800">{info.sucursal}</span></p>
  ) : null
  return [info.sucursal, ui]
}

export const SUCURSALES_COBRO = SUCS
