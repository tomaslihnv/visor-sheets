// Botón "Descargar Excel" de las tablas: muestra "Preparando…" mientras se arma el archivo.
import { useState } from 'react'

export function BotonExcel({ bajar, deshabilitado }: { bajar: () => Promise<void>; deshabilitado?: boolean }) {
  const [bajando, setBajando] = useState(false)
  const clic = async () => { setBajando(true); try { await bajar() } finally { setBajando(false) } }
  return (
    <button onClick={clic} disabled={deshabilitado || bajando}
      className="flex items-center gap-1.5 rounded-lg bg-oscuro px-3 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-40">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" /></svg>
      {bajando ? 'Preparando…' : 'Descargar Excel'}
    </button>
  )
}
