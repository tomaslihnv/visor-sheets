// Qué etiquetas lleva el gráfico de ocupación (la meta de 90% va aparte, fija al extremo derecho de su línea).
import type { Etiqueta } from '../etiquetas'
import { formatoPct, type LaminaOcupacion } from './datos'

// `soloClave`: solo el mes del reporte, su presupuesto y el final del forecast (la lámina de PowerPoint: con
// todos los meses rotulados, el gráfico se ensucia). La web rotula además los meses anteriores que quepan.
export function etiquetasOcupacion(l: LaminaOcupacion, colores: { texto: string; presupuesto: string }, soloClave = false) {
  const iReporte = l.puntos.findIndex((p) => p.mes === l.mesReporte)
  const iUltimo = l.puntos.map((p) => p.forecast != null).lastIndexOf(true) // el período puede pasar el final de la hoja
  const etiquetas: Etiqueta[] = []
  const puntos: { i: number; v: number }[] = []

  l.puntos.forEach((p, i) => {
    if (p.real === null) return
    puntos.push({ i, v: p.real })
    // La del mes del reporte siempre; las anteriores si caben.
    if (soloClave && i !== iReporte) return
    etiquetas.push({ id: `real-${i}`, i, v: p.real, texto: formatoPct(p.real), color: colores.texto, prioridad: i === iReporte ? 0 : 2 })
  })
  const ppto = l.puntos[iReporte]?.presupuesto
  if (ppto != null) etiquetas.push({ id: 'ppto', i: iReporte, v: ppto, texto: formatoPct(ppto), color: colores.presupuesto, prioridad: 1 })
  const forecast = l.puntos[iUltimo]?.forecast
  if (iUltimo !== iReporte && forecast != null) {
    puntos.push({ i: iUltimo, v: forecast })
    etiquetas.push({ id: 'forecast', i: iUltimo, v: forecast, texto: formatoPct(forecast), color: colores.texto, prioridad: 0 })
  }
  return { etiquetas, puntos }
}
