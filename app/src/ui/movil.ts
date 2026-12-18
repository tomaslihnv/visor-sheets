// Pantallas de teléfono (menos de 640 px, el corte "sm" de Tailwind). Se evalúa al montar: girar el teléfono no
// cambia lo ya elegido.
import { mesActual, sumarMeses, type ClaveMes } from '../datos/fechas'

export const esMovil = () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 639px)').matches

// En el teléfono, los gráficos mensuales parten con 12 meses (6 atrás y 5 adelante del mes actual, ajustados a lo
// que hay): con 30+ barras las cifras se tapan. El selector de período sigue permitiendo ver todo.
export const MESES_MOVIL = 12
export function ventanaMovil(r: { desde: ClaveMes; hasta: ClaveMes }, hoy = new Date()): { desde: ClaveMes; hasta: ClaveMes } {
  let desde = sumarMeses(mesActual(hoy), -6)
  if (desde < r.desde) desde = r.desde
  let hasta = sumarMeses(desde, MESES_MOVIL - 1)
  if (hasta > r.hasta) hasta = r.hasta
  desde = sumarMeses(hasta, -(MESES_MOVIL - 1))
  if (desde < r.desde) desde = r.desde
  return { desde, hasta }
}
