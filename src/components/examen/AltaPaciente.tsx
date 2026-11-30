'use client'
// Boceto 0 · Alta corta del paciente
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getSucursalActual } from '@/lib/session'
import { calcEdad } from '@/lib/examen/calculos'
import { AlertTriangle, ChevronDown, Plus, MessageCircle } from 'lucide-react'

const LADAS = [['+52', '🇲🇽 +52'], ['+1', '🇺🇸 +1']] as const
const up = (s: string) => s.toUpperCase()

export function AltaPaciente({ onCreado, onSoloGuardar, onAbrirExistente }: {
  onCreado: (p: { id: string; nombre: string; fecha_nacimiento: string | null }) => void
  onSoloGuardar: (id: string) => void
  onAbrirExistente: (id: string) => void
}) {
  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [fecha, setFecha] = useState('')
  const [sexo, setSexo] = useState('')
  const [lada, setLada] = useState('+52')
  const [tel, setTel] = useState('')
  const [mismoWa, setMismoWa] = useState(true)
  const [wa, setWa] = useState('')
  const [mas, setMas] = useState(false)
  const [email, setEmail] = useState('')
  const [direccion, setDireccion] = useState('')
  const [ocupacion, setOcupacion] = useState('')
  const [dup, setDup] = useState<{ id: string; nombre: string; sucursal: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const edad = calcEdad(fecha)
  const iniciales = useMemo(() => ((nombre.trim()[0] || '') + (apellido.trim()[0] || '')).toUpperCase() || '+', [nombre, apellido])
  const digitos = tel.replace(/\D/g, '')
  const telFmt = digitos.length === 10 ? `${digitos.slice(0, 3)} ${digitos.slice(3, 6)} ${digitos.slice(6)}` : tel

  // Aviso de duplicado por teléfono
  useEffect(() => {
    setDup(null)
    if (digitos.length !== 10) return
    const t = setTimeout(async () => {
      const { data } = await createClient().from('pacientes')
        .select('id, nombre, apellido, sucursal_principal')
        .or(`telefono.eq.${lada}${digitos},telefono.eq.${digitos},whatsapp.eq.${lada}${digitos}`).limit(1)
      const p = data?.[0]
      if (p) setDup({ id: p.id, nombre: `${p.nombre ?? ''} ${p.apellido ?? ''}`.trim(), sucursal: p.sucursal_principal ?? '' })
    }, 350)
    return () => clearTimeout(t)
  }, [digitos, lada])

  const valido = nombre.trim() && apellido.trim()

  const guardar = async (continuar: boolean) => {
    if (!valido) { setError('Falta nombre y apellidos'); return }
    setGuardando(true); setError('')
    const telefono = digitos ? `${lada}${digitos}` : ''
    const waDig = wa.replace(/\D/g, '')
    const { data, error } = await createClient().from('pacientes').insert({
      nombre: up(nombre.trim()), apellido: up(apellido.trim()),
      telefono, whatsapp: mismoWa ? telefono : (waDig ? `${lada}${waDig}` : ''),
      email: email.trim(), direccion: up(direccion.trim()), ocupacion: up(ocupacion.trim()), empresa: '',
      sexo, fecha_nacimiento: fecha || null, sucursal_principal: getSucursalActual(), notas: '',
    }).select('id').single()
    setGuardando(false)
    if (error || !data) { setError('No se pudo guardar: ' + (error?.message ?? '')); return }
    if (continuar) onCreado({ id: data.id, nombre: `${up(nombre.trim())} ${up(apellido.trim())}`, fecha_nacimiento: fecha || null })
    else onSoloGuardar(data.id)
  }

  const inp = 'w-full px-3 py-2.5 text-[15px] border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15'
  const lbl = 'block text-[12px] text-zinc-500 mb-1'

  return (
    <div className="max-w-xl mx-auto">
      <div className="flex items-center gap-3.5 mb-5">
        <div className="w-14 h-14 rounded-full bg-teal-50 text-[#0D9488] flex items-center justify-center text-xl font-semibold">{iniciales}</div>
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">Nuevo paciente</h1>
          <p className="text-[13px] text-zinc-500">Solo lo básico. Lo demás lo puedes llenar después.</p>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label><span className={lbl}>Nombre(s)</span><input autoFocus value={nombre} onChange={e => setNombre(up(e.target.value))} className={inp} /></label>
          <label><span className={lbl}>Apellidos</span><input value={apellido} onChange={e => setApellido(up(e.target.value))} className={inp} /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <label><span className={lbl}>Fecha de nacimiento</span>
            <div className="relative">
              <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} />
              {edad != null && <span className="absolute right-10 top-1/2 -translate-y-1/2 text-[12px] px-2 py-0.5 rounded-full bg-teal-50 text-[#0D9488] font-medium pointer-events-none">{edad} años</span>}
            </div>
          </label>
          <div><span className={lbl}>Sexo</span>
            <div className="grid grid-cols-3 border border-zinc-300 rounded-xl overflow-hidden text-[14px]">
              {['Femenino', 'Masculino', 'Otro'].map((s, i) => (
                <button key={s} type="button" onClick={() => setSexo(s)}
                  className={`py-2.5 transition-colors ${sexo === s ? 'bg-[#0B0E14] text-white font-medium' : 'text-zinc-600 hover:bg-zinc-50'}`}>{['Mujer', 'Hombre', 'Otro'][i]}</button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <span className={lbl}>Teléfono</span>
          <div className="flex gap-2">
            <div className="relative flex-none">
              <select value={lada} onChange={e => setLada(e.target.value)} className="appearance-none pl-3 pr-8 py-2.5 text-[15px] border border-zinc-300 rounded-xl bg-white">
                {LADAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <input inputMode="tel" value={telFmt} onChange={e => setTel(e.target.value.replace(/[^\d ]/g, '').slice(0, 14))} placeholder="661 123 4567" className={`${inp} tracking-wide`} />
          </div>
          <button type="button" onClick={() => setMismoWa(!mismoWa)} className="flex items-center gap-2 mt-2.5 text-[13.5px] text-zinc-700">
            <span className={`w-9 h-5 rounded-full relative transition-colors ${mismoWa ? 'bg-[#0D9488]' : 'bg-zinc-300'}`}>
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${mismoWa ? 'right-0.5' : 'right-[18px]'}`} />
            </span>
            <MessageCircle className="w-4 h-4 text-green-600" /> Este mismo número tiene WhatsApp
          </button>
          {!mismoWa && <input inputMode="tel" value={wa} onChange={e => setWa(e.target.value)} placeholder="WhatsApp (10 dígitos)" className={`${inp} mt-2`} />}
        </div>

        {dup && (
          <div className="flex items-center gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-[13px] text-amber-800">
            <AlertTriangle className="w-4 h-4 flex-none" />
            <span className="flex-1">Ya hay un paciente con este teléfono: <b className="font-semibold">{dup.nombre}</b>{dup.sucursal ? ` · ${dup.sucursal}` : ''}</span>
            <button type="button" onClick={() => onAbrirExistente(dup.id)} className="font-semibold whitespace-nowrap">Abrir su expediente</button>
          </div>
        )}

        <div className="border-t border-zinc-100 pt-3">
          <button type="button" onClick={() => setMas(!mas)} className="w-full flex items-center justify-between text-[13.5px] text-zinc-500">
            <span className="flex items-center gap-1.5"><Plus className={`w-4 h-4 transition-transform ${mas ? 'rotate-45' : ''}`} /> Más datos (correo, dirección, ocupación)</span><span>Opcional</span>
          </button>
          {mas && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              <label><span className={lbl}>Correo</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} className={inp} /></label>
              <label><span className={lbl}>Ocupación</span><input value={ocupacion} onChange={e => setOcupacion(e.target.value)} className={inp} /></label>
              <label className="sm:col-span-2"><span className={lbl}>Dirección</span><input value={direccion} onChange={e => setDireccion(e.target.value)} className={inp} /></label>
            </div>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
      <div className="flex gap-2 mt-4">
        <button type="button" disabled={guardando || !valido} onClick={() => guardar(false)}
          className="px-4 py-3 rounded-xl border border-zinc-300 text-[14px] text-zinc-700 disabled:opacity-40">Guardar sin consulta</button>
        <button type="button" disabled={guardando || !valido} onClick={() => guardar(true)}
          className="flex-1 py-3 rounded-xl bg-[#0B0E14] text-white text-[15px] font-semibold disabled:opacity-40">{guardando ? 'Guardando…' : 'Siguiente: elegir consulta →'}</button>
      </div>
    </div>
  )
}
