'use client'
// ¿El usuario está escribiendo en un campo? (en celular = teclado abierto)
// Sirve para esconder barras fijas de abajo que, con el teclado abierto, tapan el campo o los resultados.
import { useEffect, useState } from 'react'

const esCampo = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' ||
    (t.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'file'].includes((t as HTMLInputElement).type)))

export function useEscribiendo() {
  const [escribiendo, setEscribiendo] = useState(false)
  useEffect(() => {
    const entra = (e: FocusEvent) => { if (esCampo(e.target)) setEscribiendo(true) }
    const sale = () => setTimeout(() => { if (!esCampo(document.activeElement)) setEscribiendo(false) }, 120)
    document.addEventListener('focusin', entra)
    document.addEventListener('focusout', sale)
    return () => { document.removeEventListener('focusin', entra); document.removeEventListener('focusout', sale) }
  }, [])
  return escribiendo
}
