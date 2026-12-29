'use client'
// "Efectivo recibido" y el cambio que hay que regresar. Va debajo del monto en cada cobro en efectivo.
// Es solo una ayuda: a la venta y a caja entra lo cobrado. En dólares, el cambio se da en pesos.
import { cambioEnPesos, sugerenciasRecibido } from '@/lib/cambio'

export default function RecibidoCambio({ aCobrarPesos, aCobrarOrigen, moneda, tc, recibido, setRecibido }: {
  aCobrarPesos: number          // lo que se cobra, en pesos
  aCobrarOrigen: number         // lo que se cobra en la moneda del pago (pesos o dólares)
  moneda: 'MXN' | 'USD'
  tc: number | null
  recibido: string
  setRecibido: (v: string) => void
}) {
  if (!(aCobrarOrigen > 0)) return null
  const r = parseFloat(recibido) || 0
  const cambio = cambioEnPesos(aCobrarPesos, r, moneda, tc)
  const sug = sugerenciasRecibido(aCobrarOrigen, moneda)
  const sim = moneda === 'USD' ? 'US$' : '$'
  const fmt = (n: number) => '$' + n.toLocaleString('es-MX', { maximumFractionDigits: 2 })
  return (
    <div className="mt-2.5 pt-2.5 border-t border-dashed border-zinc-200 grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-zinc-500 mb-1">Efectivo recibido{moneda === 'USD' ? ' (dólares)' : ''} <span className="font-normal text-zinc-400">· opcional</span></p>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">{sim}</span>
          <input value={recibido} onChange={e => setRecibido(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="0"
            className={`w-full border border-zinc-200 rounded-lg ${moneda === 'USD' ? 'pl-10' : 'pl-7'} pr-3 py-2 text-[15px] font-semibold tabular-nums bg-white focus:outline-none focus:border-teal-600`} />
        </div>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {sug.map(v => (
            <button key={v} type="button" onClick={() => setRecibido(String(v))}
              className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border ${r === v ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-teal-700 border-teal-200'}`}>{sim}{v.toLocaleString('es-MX')}</button>
          ))}
        </div>
      </div>
      <div className="text-right pb-1 min-w-[92px]">
        {r > 0 && cambio >= 0 && <>
          <p className="text-[11px] font-semibold text-teal-700">{moneda === 'USD' ? 'Cambio en pesos' : 'Cambio'}</p>
          <p className="text-[22px] font-bold text-emerald-800 tabular-nums leading-tight">{fmt(cambio)}</p>
        </>}
        {r > 0 && cambio < 0 && <>
          <p className="text-[11px] font-semibold text-red-600">Faltan</p>
          <p className="text-[18px] font-bold text-red-600 tabular-nums leading-tight">{fmt(-cambio)}</p>
        </>}
      </div>
    </div>
  )
}
