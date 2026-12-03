'use client'
// Pagos · Inicio. Celular: lo que toca hoy, el avance del mes, lo gastado hoy y los pendientes plegados.
// Computadora: tres columnas (hoy · calendario · detalle del día y deudas).
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, ChevronDown } from 'lucide-react'
import { sumarDias, pendiente, restante, type Item } from '@/lib/calendario/motor'
import { getUsuarioLocal } from '@/lib/session'
import {
  usePagos, movimientos, sumar, hoyTJ, fechaLarga, MESES, $, DetallePago, Dona, FilaPago, card,
  CalMes, DiaDetalle, Deudas, PasarDinero,
} from '@/components/pagos/comun'

export default function PagosInicio() {
  const hoy = hoyTJ()
  const mes = hoy.slice(0, 7)
  const { d, error, cargando, recargar } = usePagos(mes)
  const [sel, setSel] = useState<Item | null>(null)
  const [montoSug, setMontoSug] = useState<number | undefined>(undefined)
  const [dia, setDia] = useState(hoy)
  const [verPend, setVerPend] = useState(false)
  const [verCtas, setVerCtas] = useState(false)
  const [pasar, setPasar] = useState(false)
  const nombre = (getUsuarioLocal().apodo || getUsuarioLocal().nombre || '').split(' ')[0]

  const c = useMemo(() => {
    if (!d) return null
    const pagables = d.items.filter(i => !i.presupuesto && i.estado !== 'omitido' && i.estado !== 'cancelado')
    const hoyL = pagables.filter(i => i.fecha === hoy)
    const falta = hoyL.filter(pendiente)
    // Próximo día con pagos (después de hoy) para la línea de "lo que sigue"
    const futuros = pagables.filter(i => i.fecha > hoy && pendiente(i))
    const manana = sumarDias(hoy, 1)
    const totManana = futuros.filter(i => i.fecha === manana).reduce((s, i) => s + restante(i), 0)
    const sigDia = futuros.filter(i => i.fecha > manana).map(i => i.fecha).sort()[0]
    const totSig = sigDia ? futuros.filter(i => i.fecha === sigDia).reduce((s, i) => s + restante(i), 0) : 0
    const movHoy = movimientos(d, hoy, hoy)
    const mov = movimientos(d, `${mes}-01`, `${mes}-31`)
    const pagadoMes = sumar(mov, 'negocio') + sumar(mov, 'personal')
    const faltanMes = pagables.filter(i => i.fecha.startsWith(mes) && i.fecha >= hoy && pendiente(i))
    const pend = pagables.filter(i => pendiente(i) && i.fecha < hoy)
    // Sugerencias: solo si queda dinero libre de verdad. Máximo 3. Primero lo atrasado, luego lo que viene en 7 días
    // (sin nóminas ni aguinaldos: esas no se adelantan).
    const sugerencias: { i: Item; monto: number }[] = []
    let libre = d.balance?.libre ?? 0
    if (libre >= 500) {
      const candidatos = [
        ...pend.filter(i => i.origen !== 'nomina' && i.categoria !== 'nomina'),
        ...futuros.filter(i => i.fecha <= sumarDias(hoy, 7) && i.origen !== 'nomina' && i.categoria !== 'nomina'),
      ]
      for (const i of candidatos) {
        if (sugerencias.length >= 3 || libre < 300) break
        const m = Math.min(restante(i), Math.floor(libre / 100) * 100)
        if (m < 300) continue
        sugerencias.push({ i, monto: m }); libre -= m
      }
    }
    return {
      sugerencias,
      hoyL, falta, totFalta: falta.reduce((s, i) => s + restante(i), 0),
      totManana, sigDia, totSig,
      negHoy: sumar(movHoy, 'negocio'), perHoy: sumar(movHoy, 'personal'),
      pagadoMes, faltaMes: faltanMes.reduce((s, i) => s + restante(i), 0), nFaltan: faltanMes.length,
      pend, totPend: pend.reduce((s, i) => s + restante(i), 0),
    }
  }, [d, hoy, mes])

  if (error) return <p className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800">{error}</p>
  if (cargando && !d) return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-400" /></div>
  if (!d || !c) return null
  const pct = Math.round((c.pagadoMes / Math.max(1, c.pagadoMes + c.faltaMes)) * 100)
  const diaSemana = (f: string) => fechaLarga(f).split(' ')[0]

  const b = d.balance
  const columnaHoy = (
    <div className="space-y-3">
      {b && (
        <section className={`${card} !p-0 overflow-hidden`}>
          <div className="p-4">
            <p className="text-[12px] text-zinc-500">Balance</p>
            <p className={`text-[30px] font-bold tracking-tight tabular-nums leading-tight ${b.saldo < 0 ? 'text-red-600' : 'text-zinc-900'}`}>{b.saldo < 0 ? '−' : ''}{$(Math.abs(b.saldo))}</p>
            <button onClick={() => setVerCtas(!verCtas)} className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-zinc-200 text-[12.5px] text-zinc-600 tabular-nums">
              Tienes {$(b.dinero)}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${verCtas ? 'rotate-180' : ''}`} />
            </button>
            {verCtas && b.cuentas && (
              <div className="mt-2 divide-y divide-zinc-100 text-[13.5px] tabular-nums">
                <p className="flex justify-between py-2"><span>Efectivo</span><span>{$(b.cuentas.efectivo)}</span></p>
                <p className="flex justify-between py-2"><span>Tarjeta</span><span>{$(b.cuentas.tarjeta)}</span></p>
                {Math.abs(b.cuentas.usd) >= 0.01 && <p className="flex justify-between py-2"><span>Dólares</span><span>US${Math.round(b.cuentas.usd * 100) / 100} <span className="text-zinc-400">({$(b.cuentas.usd * d.tc)})</span></span></p>}
                <button onClick={() => setPasar(true)} className="w-full pt-2.5 text-left text-[13px] text-[#0D9488] font-medium">Pasar dinero</button>
              </div>
            )}
            {b.labPorPagar > 0 && (
              <p className="text-[12.5px] text-zinc-500 tabular-nums mt-2">Por pagar a laboratorio {$(b.labPorPagar)} · quedarías en <span className={b.saldo - b.labPorPagar < 0 ? 'text-red-600' : ''}>{b.saldo - b.labPorPagar < 0 ? '−' : ''}{$(Math.abs(b.saldo - b.labPorPagar))}</span></p>
            )}
          </div>
          {c.sugerencias.length > 0 && (
            <div className="border-t border-zinc-100 bg-teal-50/40 px-4 py-2.5">
              <p className="text-[12px] text-teal-800 font-medium mb-1">Puedes adelantar</p>
              {c.sugerencias.map(({ i, monto }) => (
                <button key={i.key} onClick={() => { setMontoSug(monto); setSel(i) }} className="w-full flex items-center justify-between py-1.5 text-[13.5px] text-left active:scale-[.99] transition-transform">
                  <span className="min-w-0 truncate">{monto < restante(i) - 0.5 ? 'Abonar a' : 'Pagar'} {i.nombre} <span className="text-zinc-400">· {i.fecha < hoy ? 'atrasado' : diaSemana(i.fecha)}</span></span>
                  <span className="flex-none ml-2 px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-[12.5px] font-semibold tabular-nums">{$(monto)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <section className={card}>
        <div className="flex justify-between items-baseline">
          <h2 className="text-[16px] font-semibold">{c.falta.length ? 'Hoy te toca' : 'Hoy'}</h2>
          {c.falta.length > 0 && <span className="text-[13px] text-zinc-500 tabular-nums">{$(c.totFalta)}</span>}
        </div>
        {c.falta.length ? <div className="mt-1 divide-y divide-zinc-100">{c.falta.map(i => <FilaPago key={i.key} i={i} onSel={x => { setMontoSug(undefined); setSel(x) }} />)}</div>
          : <p className="pt-2 text-[14px] text-zinc-500">{c.hoyL.length ? 'Todo listo ✓' : 'Nada por pagar'}</p>}
        <p className="text-[12.5px] text-zinc-400 mt-2">
          Mañana: {c.totManana ? $(c.totManana) : 'nada'}{c.sigDia ? ` · ${diaSemana(c.sigDia).replace(/^./, x => x.toUpperCase())} ${Number(c.sigDia.slice(8))}: ${$(c.totSig)}` : ''}
        </p>
      </section>

      <section className={`${card} flex items-center gap-4`}>
        <Dona size={84} grosor={5} partes={[[c.pagadoMes, '#0D9488'], [c.faltaMes, '#F0F0F2']]} fondo="#F0F0F2">
          <span className="text-[15px] font-bold text-[#0D9488] tabular-nums">{pct}%</span>
        </Dona>
        <div className="min-w-0">
          <p className="text-[12px] text-zinc-500 capitalize">{MESES[Number(mes.slice(5)) - 1]}</p>
          <p className="text-[20px] font-bold tracking-tight tabular-nums">{$(c.pagadoMes)}</p>
          <p className="text-[12.5px] text-zinc-500 tabular-nums">de {$(c.pagadoMes + c.faltaMes)} · {c.nFaltan} por delante</p>
        </div>
      </section>

      <section className={`${card} !py-3`}>
        <div className="flex justify-between items-baseline text-[13px]"><span className="text-zinc-500">Gastado hoy</span><b className="text-[16px] tabular-nums">{$(c.negHoy + c.perHoy)}</b></div>
        <div className="flex gap-1.5 mt-2 text-[12px]">
          <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 tabular-nums">Negocio {$(c.negHoy)}</span>
          <span className="px-2.5 py-1 rounded-full bg-violet-50 text-violet-800 tabular-nums">Personal {$(c.perHoy)}</span>
        </div>
      </section>

      {c.pend.length > 0 && (
        <section className="bg-amber-50 rounded-[20px] overflow-hidden">
          <button onClick={() => setVerPend(!verPend)} className="w-full flex justify-between items-center px-4 py-3 text-[13.5px]">
            <span>Pendientes · {c.pend.length}</span>
            <span className="flex items-center gap-1 font-semibold text-amber-800 tabular-nums">{$(c.totPend)}<ChevronDown className={`w-4 h-4 transition-transform ${verPend ? 'rotate-180' : ''}`} /></span>
          </button>
          {verPend && <div className="px-4 pb-2 divide-y divide-amber-100">{c.pend.map(i => <FilaPago key={i.key} i={i} onSel={x => { setMontoSug(undefined); setSel(x) }} />)}</div>}
        </section>
      )}
    </div>
  )

  return (
    <div className="pb-2">
      <div className="mb-3">
        <p className="text-[13px] text-zinc-500 capitalize">{fechaLarga(hoy)}</p>
        <h1 className="text-[28px] font-bold tracking-tight leading-tight">{nombre ? `Buen día, ${nombre}` : 'Pagos'}</h1>
      </div>

      {/* Celular: una columna */}
      <div className="lg:hidden">{columnaHoy}</div>

      {/* Computadora: hoy · calendario · detalle */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_1.45fr_1fr] gap-4 items-start">
        {columnaHoy}
        <section className={card}>
          <div className="flex justify-between items-baseline mb-3">
            <h2 className="text-[16px] font-semibold capitalize">{MESES[Number(mes.slice(5)) - 1]} {mes.slice(0, 4)}</h2>
            <Link href="/dashboard/pagos/calendario" className="text-[12.5px] text-zinc-500 hover:text-zinc-900">Otros meses</Link>
          </div>
          <CalMes items={d.items} mes={mes} hoy={hoy} sel={dia} onSel={setDia} grande />
        </section>
        <div className="space-y-3">
          <DiaDetalle items={d.items} f={dia} hoy={hoy} onSel={setSel} />
          <Deudas deudas={d.deudas} onCambio={recargar} />
        </div>
      </div>

      {pasar && <PasarDinero tc={d.tc} onCerrar={() => setPasar(false)} onCambio={() => { setPasar(false); recargar() }} />}
      {sel && <DetallePago i={sel} tc={d.tc} empleados={d.empleados} montoInicial={montoSug} onCerrar={() => { setSel(null); setMontoSug(undefined) }} onCambio={() => { setSel(null); setMontoSug(undefined); recargar() }} />}
    </div>
  )
}
