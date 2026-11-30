'use client'
// Casilla de graduación (esfera, cilindro, eje, adición, DP).
//  · modo 'rueda'   (celular): al tocarla sube una rueda tipo iPhone con botones ±
//  · modo 'teclado' (compu):   se teclea ("-125" → −1.25) y las flechas ↑ ↓ suben o bajan
import { useEffect, useRef, useState } from 'react'
import { fmtD, normD, normEje, num, VALORES_ESFERA, VALORES_CIL_NEG, VALORES_CIL_POS, VALORES_EJE, VALORES_ADD } from '@/lib/examen/calculos'

export type TipoCampo = 'esf' | 'cil' | 'eje' | 'add' | 'dp' | 'dpojo' | 'k'
export type ModoCampo = 'rueda' | 'teclado'

const VALORES_DP = Array.from({ length: 31 }, (_, k) => 50 + k)                     // 50–80 mm
const VALORES_DPOJO = Array.from({ length: 31 }, (_, k) => 25 + k * 0.5)             // 25–40 mm

function lista(t: TipoCampo, cilPos: boolean): number[] {
  switch (t) {
    case 'esf': return VALORES_ESFERA
    case 'cil': return cilPos ? VALORES_CIL_POS : VALORES_CIL_NEG
    case 'eje': return VALORES_EJE
    case 'add': return VALORES_ADD
    case 'dp': return VALORES_DP
    case 'dpojo': return VALORES_DPOJO
    case 'k': return Array.from({ length: 251 }, (_, k) => Math.round((6.5 + k * 0.01) * 100) / 100)   // 6.50–9.00 mm
  }
}

export function mostrar(t: TipoCampo, v: string): string {
  if (!v) return '—'
  if (t === 'eje') return `${v}°`
  if (t === 'dp' || t === 'dpojo') return v
  if (t === 'k') return v
  return v.replace('-', '−')
}

function aTexto(t: TipoCampo, n: number): string {
  if (t === 'eje') return String(n)
  if (t === 'dp') return String(n)
  if (t === 'dpojo') return n.toFixed(1)
  if (t === 'k') return n.toFixed(2)
  return fmtD(n)
}

function paso(t: TipoCampo) { return t === 'eje' ? 1 : t === 'dp' ? 1 : t === 'dpojo' ? 0.5 : t === 'k' ? 0.01 : 0.25 }

function valorInicial(t: TipoCampo, cilPos: boolean): number {
  if (t === 'eje') return 180
  if (t === 'add') return 1.0
  if (t === 'dp') return 62
  if (t === 'dpojo') return 31
  if (t === 'k') return 7.7
  if (t === 'cil') return cilPos ? 0 : 0
  return 0
}

export function normalizar(t: TipoCampo, txt: string): string {
  if (!txt.trim()) return ''
  if (t === 'eje') return normEje(txt)
  if (t === 'dp' || t === 'dpojo' || t === 'k') {
    const n = num(txt); if (n === null) return ''
    return t === 'dp' ? String(Math.round(n)) : t === 'dpojo' ? (Math.round(n * 2) / 2).toFixed(1) : n.toFixed(2)
  }
  return normD(txt)
}

// ── Rueda (hoja que sube desde abajo) ─────────────────────────────
const ALTO = 44

export function Rueda({ titulo, tipo, valor, cilPos, onListo, onCerrar }: {
  titulo: string; tipo: TipoCampo; valor: string; cilPos: boolean
  onListo: (v: string) => void; onCerrar: () => void
}) {
  const vals = lista(tipo, cilPos)
  const max = vals.length - 1
  const ini = (() => {
    const n = num(valor) ?? valorInicial(tipo, cilPos)
    let best = 0
    vals.forEach((v, i) => { if (Math.abs(v - n) < Math.abs(vals[best] - n)) best = i })
    return best
  })()
  // La rueda se mueve con el dedo directamente (no con el scroll del navegador),
  // así en el iPhone nunca se arrastra la pantalla de atrás.
  const [pos, setPos] = useState(ini)              // posición con decimales mientras se arrastra
  const [suave, setSuave] = useState(false)        // animación al soltar / tocar
  const [abierta, setAbierta] = useState(false)
  const drag = useRef<{ y: number; p: number; ly: number; t: number; v: number } | null>(null)
  const wheelT = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clamp = (k: number) => Math.max(0, Math.min(max, k))
  const idx = clamp(Math.round(pos))

  useEffect(() => {
    requestAnimationFrame(() => setAbierta(true))
    // Mientras está abierta, la página de atrás no se mueve
    const html = document.documentElement, body = document.body
    const prev = [html.style.overflow, body.style.overflow]
    html.style.overflow = 'hidden'; body.style.overflow = 'hidden'
    return () => { html.style.overflow = prev[0]; body.style.overflow = prev[1] }
  }, [])

  const ir = (k: number) => { setSuave(true); setPos(clamp(Math.round(k))) }
  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setSuave(false)
    drag.current = { y: e.clientY, p: pos, ly: e.clientY, t: performance.now(), v: 0 }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return
    const now = performance.now()
    const p = d.p - (e.clientY - d.y) / ALTO
    const dt = Math.max(1, now - d.t)
    d.v = -((e.clientY - d.ly) / ALTO) / dt   // filas por ms (para la inercia)
    d.ly = e.clientY; d.t = now
    setPos(Math.max(-0.4, Math.min(max + 0.4, p)))
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null
    if (!d) return
    const movio = Math.abs(e.clientY - d.y) > 6
    if (!movio) {
      // Toque: ir a la fila tocada
      const caja = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const fila = Math.floor((e.clientY - caja.top) / ALTO) - 2
      ir(pos + fila)
      return
    }
    ir(pos + d.v * 120)   // un poco de inercia
  }
  const onWheel = (e: React.WheelEvent) => {
    setSuave(false)
    setPos(p => clamp(p + e.deltaY / ALTO / 2))
    if (wheelT.current) clearTimeout(wheelT.current)
    wheelT.current = setTimeout(() => setPos(p => { setSuave(true); return clamp(Math.round(p)) }), 120)
  }
  const listo = () => onListo(aTexto(tipo, vals[idx]))

  // Botones rápidos: la lista de esfera va de + a −, por eso el signo se invierte
  const descendente = tipo === 'esf' || (tipo === 'cil' && !cilPos)
  const mover = (delta: number) => ir(idx + (descendente ? -delta : delta))
  const rapidos: [number, string][] = tipo === 'eje'
    ? [[-10, '−10'], [-1, '−1'], [1, '+1'], [10, '+10']]
    : tipo === 'dp' ? [[-1, '−1'], [1, '+1']]
    : tipo === 'dpojo' ? [[-1, '−0.5'], [1, '+0.5']]
    : tipo === 'k' ? [[-10, '−0.10'], [-1, '−0.01'], [1, '+0.01'], [10, '+0.10']]
    : [[-4, '−1.00'], [-1, '−0.25'], [1, '+0.25'], [4, '+1.00']]

  // Solo se dibujan las filas cercanas (la del eje tiene 180)
  const desde = Math.max(0, idx - 6), hasta = Math.min(max, idx + 6)

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={titulo} style={{ touchAction: 'none' }}>
      <button aria-label="Cerrar" onClick={onCerrar}
        className={`absolute inset-0 bg-black/35 transition-opacity duration-300 ${abierta ? 'opacity-100' : 'opacity-0'}`} />
      <div className={`absolute inset-x-0 bottom-0 bg-white rounded-t-3xl px-5 pt-3 shadow-2xl transition-transform duration-300 ease-[cubic-bezier(.32,.72,0,1)] ${abierta ? 'translate-y-0' : 'translate-y-full'}`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 18px)', touchAction: 'none' }}>
        <div className="w-10 h-1.5 rounded-full bg-zinc-300 mx-auto mb-3" />
        <div className="flex items-center justify-between mb-1">
          <span className="text-[17px] font-semibold text-zinc-900">{titulo}</span>
          <button onClick={listo} className="text-[17px] font-semibold text-[#0D9488] px-2 py-1">Listo</button>
        </div>
        <div className="relative overflow-hidden select-none cursor-grab active:cursor-grabbing"
          style={{ height: ALTO * 5, touchAction: 'none', maskImage: 'linear-gradient(transparent, #000 28%, #000 72%, transparent)', WebkitMaskImage: 'linear-gradient(transparent, #000 28%, #000 72%, transparent)' }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
          <div className="absolute inset-x-0 rounded-xl bg-zinc-100" style={{ top: ALTO * 2, height: ALTO }} />
          <div className="absolute inset-x-0 top-0" style={{ transform: `translateY(${(2 - pos) * ALTO}px)`, transition: suave ? 'transform 260ms cubic-bezier(.22,1,.36,1)' : 'none' }}>
            {vals.slice(desde, hasta + 1).map((v, j) => {
              const i = desde + j
              return (
                <div key={i} className={`absolute inset-x-0 flex items-center justify-center tabular-nums text-[24px] ${i === idx ? 'text-zinc-900 font-semibold' : 'text-zinc-400'}`}
                  style={{ top: i * ALTO, height: ALTO }}>
                  {mostrar(tipo, aTexto(tipo, v))}
                </div>
              )
            })}
          </div>
        </div>
        <div className={`grid gap-2 mt-3 ${rapidos.length === 2 ? 'grid-cols-2' : 'grid-cols-4'}`}>
          {rapidos.map(([d, t]) => (
            <button key={t} onClick={() => mover(d)} className="py-3 rounded-xl bg-zinc-100 text-[15px] tabular-nums active:scale-95 transition-transform">{t}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Casilla ───────────────────────────────────────────────────────
export function CampoGrad({ tipo, valor, onChange, modo, titulo, cilPos = false, grande = false }: {
  tipo: TipoCampo; valor: string; onChange: (v: string) => void; modo: ModoCampo
  titulo: string; cilPos?: boolean; grande?: boolean
}) {
  const [abierta, setAbierta] = useState(false)
  const [txt, setTxt] = useState(valor)
  const [foco, setFoco] = useState(false)
  useEffect(() => { if (!foco) setTxt(valor) }, [valor, foco])

  if (modo === 'rueda') return (
    <>
      <button type="button" onClick={() => setAbierta(true)}
        className={`w-full rounded-2xl bg-zinc-100 text-center tabular-nums font-medium active:scale-[.97] transition-transform border-2 ${abierta ? 'border-[#0D9488] text-[#0D9488]' : 'border-transparent text-zinc-900'} ${grande ? 'py-5 text-[26px]' : 'py-4 text-[17px]'}`}>
        {mostrar(tipo, valor)}
      </button>
      {abierta && <Rueda titulo={titulo} tipo={tipo} valor={valor} cilPos={cilPos}
        onCerrar={() => setAbierta(false)} onListo={v => { onChange(v); setAbierta(false) }} />}
    </>
  )

  const subir = (dir: number) => {
    const n = num(valor) ?? valorInicial(tipo, cilPos)
    let r = n + dir * paso(tipo)
    if (tipo === 'eje') { r = ((Math.round(r) - 1 + 180) % 180) + 1 }
    if (tipo === 'cil' && !cilPos && r > 0) r = 0
    if (tipo === 'cil' && cilPos && r < 0) r = 0
    const t = aTexto(tipo, r)
    onChange(t); setTxt(t)
  }
  return (
    <input
      value={foco ? txt : (valor ? mostrar(tipo, valor).replace('°', '') : '')}
      inputMode="decimal" aria-label={titulo} placeholder="—"
      onFocus={e => { setFoco(true); setTxt(valor); e.target.select() }}
      onChange={e => setTxt(e.target.value)}
      onBlur={() => { setFoco(false); const n = normalizar(tipo, txt); if (n !== valor) onChange(n) }}
      onKeyDown={e => {
        if (e.key === 'ArrowUp') { e.preventDefault(); subir(1) }
        if (e.key === 'ArrowDown') { e.preventDefault(); subir(-1) }
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      className="w-full min-w-0 px-2 py-2 text-center tabular-nums text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15 bg-white"
    />
  )
}
