'use client'
// El calendario ahora vive en la sección Pagos (Hoy · Calendario · Registrar · Resumen · Más).
import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

function Redirigir() {
  const router = useRouter()
  const sp = useSearchParams()
  useEffect(() => { router.replace(sp.get('registrar') ? '/dashboard/pagos/registrar' : '/dashboard/pagos/calendario') }, [router, sp])
  return null
}
export default function Page() { return <Suspense fallback={null}><Redirigir /></Suspense> }
