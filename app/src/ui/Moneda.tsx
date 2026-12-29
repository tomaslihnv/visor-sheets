// Moneda del visor (UF o CLP), global: el interruptor del encabezado la cambia en todas las páginas y se recuerda
// entre visitas. Los valores en UF que salen de pesos ÷ UF (canon, UF/m²) pasan a los pesos originales; las series
// de la base histórica (en UF) se multiplican por la UF de cada mes.
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

let clp = localStorage.getItem('moneda') === 'CLP'
const oyentes = new Set<() => void>()
const avisar = (valor: boolean) => { clp = valor; localStorage.setItem('moneda', valor ? 'CLP' : 'UF'); oyentes.forEach((f) => f()) }

// Al cambiar (View Transitions del navegador): la moneda gira (cara UF ↔ cara $) y la página hace de tragamonedas:
// la vieja sube y se desenfoca, la nueva llega desde abajo con rebote (CSS en index.css). Sin soporte o con
// movimiento reducido: un fundido con desenfoque, o nada.
export function cambiarMoneda(valor: boolean) {
  const raiz = document.documentElement
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return avisar(valor)
  if (!document.startViewTransition) {
    avisar(valor)
    raiz.classList.remove('cambio-moneda'); void raiz.offsetWidth; raiz.classList.add('cambio-moneda')
    setTimeout(() => raiz.classList.remove('cambio-moneda'), 450)
    return
  }
  raiz.dataset.moneda = valor ? 'clp' : 'uf' // el CSS elige el sentido del giro
  document.startViewTransition(() => flushSync(() => avisar(valor))).ready.catch(() => {}) // omitida (pestaña oculta): el cambio ya se hizo
}

// true = CLP.
export const useCLP = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f) }, () => clp)

// 'UF', 'UF/m²', 'Canon UF'… → lo mismo con CLP.
export const enMoneda = (etiqueta: string, enCLP: boolean) => (enCLP ? etiqueta.replace(/UF/g, 'CLP') : etiqueta)

// Monto con los decimales de UF, o en pesos enteros.
export const monto = (v: number | null, decimalesUF: number, enCLP: boolean) =>
  v === null ? '—' : v.toLocaleString('es-CL', { minimumFractionDigits: enCLP ? 0 : decimalesUF, maximumFractionDigits: enCLP ? 0 : decimalesUF })

// Botón: una moneda (cara UF oscura, cara $ del color del edificio) y el nombre de la moneda al lado.
export function InterruptorMoneda() {
  const enCLP = useCLP()
  return (
    <button role="switch" aria-checked={enCLP} aria-label="Ver montos en pesos (CLP)" onClick={() => cambiarMoneda(!enCLP)} title={enCLP ? 'Ver en UF' : 'Ver en pesos'}
      className="group flex shrink-0 items-center gap-1.5 rounded-full bg-white py-0.5 pr-2.5 pl-0.5 ring-1 ring-slate-200 transition-colors hover:bg-slate-50">
      <span className={`moneda grid size-6 place-items-center rounded-full text-[10px] font-black text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform duration-300 group-hover:-rotate-12 ${enCLP ? 'bg-acento' : 'bg-[#2E3338]'}`}>
        {enCLP ? '$' : 'UF'}
      </span>
      <span className="moneda-nombre text-[11px] font-bold text-oscuro">{enCLP ? 'CLP' : 'UF'}</span>
    </button>
  )
}
