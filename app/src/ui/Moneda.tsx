// Moneda del visor (UF o CLP), global: el interruptor del encabezado la cambia en todas las páginas y se recuerda
// entre visitas. Los valores en UF que salen de pesos ÷ UF (canon, UF/m²) pasan a los pesos originales; las series
// de la base histórica (en UF) se multiplican por la UF de cada mes.
import { useSyncExternalStore } from 'react'

let clp = localStorage.getItem('moneda') === 'CLP'
const oyentes = new Set<() => void>()

export function cambiarMoneda(valor: boolean) {
  clp = valor
  localStorage.setItem('moneda', valor ? 'CLP' : 'UF')
  // Las cifras cambian con un fundido con desenfoque (como "Text states swap" de transitions.dev).
  const raiz = document.documentElement
  raiz.classList.remove('cambio-moneda'); void raiz.offsetWidth; raiz.classList.add('cambio-moneda')
  setTimeout(() => raiz.classList.remove('cambio-moneda'), 450)
  oyentes.forEach((f) => f())
}

// true = CLP.
export const useCLP = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f) }, () => clp)

// 'UF', 'UF/m²', 'Canon UF'… → lo mismo con CLP.
export const enMoneda = (etiqueta: string, enCLP: boolean) => (enCLP ? etiqueta.replace(/UF/g, 'CLP') : etiqueta)

// Monto con los decimales de UF, o en pesos enteros.
export const monto = (v: number | null, decimalesUF: number, enCLP: boolean) =>
  v === null ? '—' : v.toLocaleString('es-CL', { minimumFractionDigits: enCLP ? 0 : decimalesUF, maximumFractionDigits: enCLP ? 0 : decimalesUF })

// Interruptor UF | CLP: la perilla se desliza con un pequeño rebote (como "Toggle" de transitions.dev).
export function InterruptorMoneda() {
  const enCLP = useCLP()
  return (
    <button role="switch" aria-checked={enCLP} aria-label="Ver montos en pesos (CLP)" onClick={() => cambiarMoneda(!enCLP)}
      className="relative grid shrink-0 grid-cols-2 rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
      <span aria-hidden className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-white shadow-sm ring-1 ring-slate-200 transition-[translate] duration-500 ease-[cubic-bezier(0.34,1.8,0.64,1)] motion-reduce:transition-none ${enCLP ? 'translate-x-full' : ''}`} />
      {['UF', 'CLP'].map((m, i) => (
        <span key={m} className={`relative px-2.5 py-1 transition-colors duration-300 ${(i === 1) === enCLP ? 'text-acento' : 'text-gris'}`}>{m}</span>
      ))}
    </button>
  )
}
