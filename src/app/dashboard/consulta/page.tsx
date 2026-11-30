'use client'
// Consultas en curso (examen nuevo): las que se quedaron en anamnesis, pruebas o consultorio.
// Desde aquí se retoman, por ejemplo al salir del consultorio para capturar lo apuntado.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getSucursalActual } from '@/lib/session'
import { Plus, Smartphone, Pencil, ClipboardList, ChevronRight } from 'lucide-react'

type Fila = { id: string; created_at: string; etapa: string | null; captura: string | null; atendido_por: string | null; tipo_consulta: string | null; pacientes: { nombre: string; apellido: string } | null }

const ETAPA: Record<string, string> = { anamnesis: 'Anamnesis', pruebas: 'Eligiendo pruebas', consultorio: 'En consultorio', resumen: 'Resumen pendiente' }

export default function ConsultasEnCurso() {
  const router = useRouter()
  const [filas, setFilas] = useState<Fila[] | null>(null)

  useEffect(() => {
    const cargar = async () => {
      const desde = new Date(Date.now() - 36 * 3600_000).toISOString()
      const { data } = await createClient().from('consultas')
        .select('id, created_at, etapa, captura, atendido_por, tipo_consulta, pacientes(nombre, apellido)')
        .eq('version_examen', 2).eq('sucursal', getSucursalActual())
        .in('etapa', ['anamnesis', 'pruebas', 'consultorio', 'resumen'])
        .gte('created_at', desde).order('created_at', { ascending: false })
      setFilas((data ?? []) as unknown as Fila[])
    }
    cargar()
    const t = setInterval(cargar, 10_000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="px-4 py-5 sm:px-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold text-zinc-900">Consultas en curso</h1>
        <button onClick={() => router.push('/dashboard/consulta/nueva')} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B0E14] text-white text-[13px] font-semibold"><Plus className="w-4 h-4" />Nuevo paciente</button>
      </div>
      {filas === null ? <p className="text-sm text-zinc-500">Cargando…</p> : filas.length === 0 ? (
        <p className="text-sm text-zinc-500 bg-zinc-50 border border-zinc-200 rounded-2xl p-6 text-center">No hay consultas abiertas en {getSucursalActual()}.</p>
      ) : (
        <div className="bg-white border border-zinc-200 rounded-2xl divide-y divide-zinc-100">
          {filas.map(f => {
            const Icon = f.etapa === 'consultorio' ? (f.captura === 'celular' ? Smartphone : Pencil) : ClipboardList
            return (
              <button key={f.id} onClick={() => router.push(`/dashboard/consulta/nueva?consulta=${f.id}`)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-zinc-50">
                <span className="w-10 h-10 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center flex-none"><Icon className="w-5 h-5" /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14.5px] font-semibold text-zinc-900 truncate">{f.pacientes ? `${f.pacientes.nombre} ${f.pacientes.apellido}` : 'Paciente'}</span>
                  <span className="block text-[12.5px] text-zinc-500">{ETAPA[f.etapa ?? ''] ?? f.etapa}{f.etapa === 'consultorio' ? (f.captura === 'celular' ? ' · celular' : ' · lo pasará al salir') : ''} · {f.atendido_por} · {new Date(f.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
