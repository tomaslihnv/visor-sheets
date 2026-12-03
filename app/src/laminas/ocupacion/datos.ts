// Lámina "Ocupación y arriendos netos": tabla de ingresos, salidas, neto y presupuesto por mes, y la ocupación
// real, presupuestada y proyectada contra la meta de 90%. Lógica pura: la usan la vista web y la lámina de PowerPoint.
import type { Fila } from '../../datos/hojas'
import { buscarColumna } from '../../datos/columnas'
import { claveDeFecha, etiquetaMes, mesActual, mesesEntre, sumarMeses, type ClaveMes } from '../../datos/fechas'
import { numero, porcentaje } from '../../datos/numeros'

export const META_OCUPACION = 90
// Columnas de la tabla: las que caben en la lámina. Los meses reales se completan hacia la derecha con la proyección.
export const COLUMNAS_TABLA = 12

export interface MesFlujo {
  mes: ClaveMes
  etiqueta: string
  ingresos: number
  salidas: number
  neto: number // ingresos − salidas
  presupuesto: number | null // neto presupuestado
  variacion: number | null // neto − presupuesto, en unidades
  proyectado: boolean // después del mes del reporte: valores de forecast
}

export interface PuntoOcupacion {
  mes: ClaveMes
  etiqueta: string
  real: number | null // % de ocupación, hasta el mes del reporte
  presupuesto: number | null
  forecast: number | null // desde el mes del reporte (comparte ese punto con la real para que la línea siga)
}

export interface Opciones {
  mesReporte: ClaveMes
  mesesTabla: number // meses reales (terminando en el del reporte); el resto de las columnas es proyección
  desde: ClaveMes
  hasta: ClaveMes
}

// Cuadro junto al gráfico: el mes del reporte contra su presupuesto y contra el mismo mes del año anterior.
// null = no aplica (sin presupuesto ese mes, o el edificio aún no operaba hace un año): la celda queda vacía.
export interface Comparacion {
  nombre: string
  tipo: 'un' | 'pct'
  mes: number | null
  presupuesto: number | null
  anterior: number | null
}

// Lámina siguiente: la hoja Evolución tal cual, fila por fila, en el período del gráfico.
export interface FilaDesglose {
  nombre: string
  tipo: 'un' | 'pct'
  estilo: 'normal' | 'presupuesto' | 'total'
  separar: boolean // deja un espacio antes (separa los grupos, como en la hoja)
  valores: (number | null)[] // uno por mes de `Desglose.meses`
}
export interface Desglose {
  meses: { mes: ClaveMes; etiqueta: string; proyectado: boolean }[]
  filas: FilaDesglose[]
}

export interface LaminaOcupacion {
  mesReporte: ClaveMes
  tabla: MesFlujo[]
  puntos: PuntoOcupacion[]
  totalUnidades: number | null
  comparacion: Comparacion[]
  desglose: Desglose
}

// Filas del desglose, en el orden y con los grupos de la hoja. null = separador.
const FILAS_DESGLOSE: ([string, string, 'un' | 'pct', FilaDesglose['estilo']] | null)[] = [
  ['Nuevos arriendos reales', 'NUEVOS ARRIENDOS REALES', 'un', 'normal'],
  ['Nuevos arriendos presupuesto', 'NUEVOS ARRIENDOS PRESUPUESTO', 'un', 'presupuesto'],
  ['Nuevos arriendos (reales + forecast)', 'NUEVOS ARRIENDOS (REALES + FORECAST)', 'un', 'total'],
  null,
  ['Salidas x no renovación reales', 'SALIDAS X NO RENOVACION REALES', 'un', 'normal'],
  ['Salidas x no renovación presupuesto', 'SALIDAS X NO RENOVACION PRESUPUESTO', 'un', 'presupuesto'],
  ['Salidas x no renovación (real + forecast)', 'SALIDAS X NO RENOVACION (REAL + FORECAST)', 'un', 'normal'],
  null,
  ['Salidas anticipadas reales', 'SALIDAS ANTICIPADAS REALES', 'un', 'normal'],
  ['Salidas anticipadas presupuesto', 'SALIDAS ANTICIPADAS PRESUPUESTO', 'un', 'presupuesto'],
  ['Salidas anticipadas (real + forecast)', 'SALIDAS ANTICIPADAS (REAL + FORECAST)', 'un', 'normal'],
  ['Salidas (reales + forecast)', 'SALIDAS (REALES + FORECAST)', 'un', 'total'],
  null,
  ['Nuevos arriendos netos reales', 'NUEVOS ARRIENDOS NETOS REALES', 'un', 'normal'],
  ['Nuevos arriendos netos presupuesto', 'NUEVOS ARRIENDOS NETOS PRESUPUESTO', 'un', 'presupuesto'],
  ['Nuevos arriendos netos (reales + forecast)', 'NUEVOS ARRIENDOS NETOS (REALES + FORECAST)', 'un', 'total'],
  null,
  ['Arriendos acumulados reales (un.)', 'ARRIENDOS ACUMULADOS REALES (UN.)', 'un', 'normal'],
  ['Arriendos acumulados presupuesto (un.)', 'ARRIENDOS ACUMULADOS PRESUPUESTO (UN.)', 'un', 'presupuesto'],
  ['Arriendos acumulados (reales + forecast) (un.)', 'ARRIENDOS ACUMULADOS (REALES + FORECAST) (UN.)', 'un', 'total'],
  null,
  ['Arriendos acumulados reales (%)', 'ARRIENDOS ACUMULADOS REALES (%)', 'pct', 'normal'],
  ['Arriendos acumulados presupuesto (%)', 'ARRIENDOS ACUMULADOS PRESUPUESTO (%)', 'pct', 'presupuesto'],
  ['Arriendos acumulados (reales + forecast) (%)', 'ARRIENDOS ACUMULADOS (REALES + FORECAST) (%)', 'pct', 'total'],
]

function columnas(filas: Fila[]) {
  const h = filas.length ? Object.keys(filas[0]) : []
  const exacta = (nombre: string) => buscarColumna(h, (k) => k === nombre)
  return {
    ingresos: exacta('NUEVOS ARRIENDOS REALES'),
    ingresosForecast: exacta('NUEVOS ARRIENDOS (REALES + FORECAST)'),
    salidasNoRenovacionForecast: exacta('SALIDAS X NO RENOVACION (REAL + FORECAST)'),
    salidasAnticipadasForecast: exacta('SALIDAS ANTICIPADAS (REAL + FORECAST)'),
    salidasNoRenovacion: exacta('SALIDAS X NO RENOVACION REALES'),
    salidasAnticipadas: exacta('SALIDAS ANTICIPADAS REALES'),
    presupuestoNeto: exacta('NUEVOS ARRIENDOS NETOS PRESUPUESTO'),
    presupuestoIngresos: exacta('NUEVOS ARRIENDOS PRESUPUESTO'),
    presupuestoNoRenovacion: exacta('SALIDAS X NO RENOVACION PRESUPUESTO'),
    presupuestoAnticipadas: exacta('SALIDAS ANTICIPADAS PRESUPUESTO'),
    realUn: exacta('ARRIENDOS ACUMULADOS REALES (UN.)'),
    presupuestoUn: exacta('ARRIENDOS ACUMULADOS PRESUPUESTO (UN.)'),
    forecastUn: exacta('ARRIENDOS ACUMULADOS (REALES + FORECAST) (UN.)'),
    forecastPct: exacta('ARRIENDOS ACUMULADOS (REALES + FORECAST) (%)'),
  }
}

const valor = (f: Fila, col: string | null) => (col ? numero(f[col]) : null)

function porMes(filas: Fila[]): Map<ClaveMes, Fila> {
  const m = new Map<ClaveMes, Fila>()
  for (const f of filas) {
    const k = claveDeFecha(f['Fecha'] ?? '')
    if (k) m.set(k, f)
  }
  return m
}


// La hoja trae el % redondeado a entero (5 de 291 aparece como 0%). Se estima el total de unidades con el punto
// de mayor %, donde el redondeo pesa menos, y la ocupación se calcula con las unidades.
export function estimarTotalUnidades(filas: Fila[]): number | null {
  const c = columnas(filas)
  let total: number | null = null
  let mejor = 0
  for (const f of filas) {
    const u = valor(f, c.forecastUn)
    const p = c.forecastPct ? porcentaje(f[c.forecastPct]) : null
    if (u && p && p > mejor) { mejor = p; total = Math.round(u / (p / 100)) }
  }
  return total
}

// Por defecto, el último mes con datos reales que no sea futuro (el mes en curso suele venir vacío).
export function opcionesPorDefecto(filas: Fila[], hoy = new Date()): Opciones | null {
  const c = columnas(filas)
  const meses = [...porMes(filas)].sort(([a], [b]) => (a < b ? -1 : 1))
  if (!meses.length) return null
  const conReal = meses.filter(([m, f]) => m <= mesActual(hoy) && valor(f, c.realUn) !== null)
  const mesReporte = (conReal.at(-1) ?? meses[0])[0]
  const primero = meses[0][0]
  const desde = sumarMeses(mesReporte, -11) > primero ? sumarMeses(mesReporte, -11) : primero
  return { mesReporte, mesesTabla: 6, desde, hasta: meses.at(-1)![0] }
}

export function laminaOcupacion(filas: Fila[], o: Opciones): LaminaOcupacion {
  const c = columnas(filas)
  const mapa = porMes(filas)
  const total = estimarTotalUnidades(filas)
  const pct = (u: number | null) => (u === null || !total ? null : (u / total) * 100)

  const tabla: MesFlujo[] = []
  for (let i = -(o.mesesTabla - 1); tabla.length < COLUMNAS_TABLA; i++) {
    const mes = sumarMeses(o.mesReporte, i)
    if (i > 0 && !mapa.has(mes) && mes > [...mapa.keys()].sort().at(-1)!) break // se acabó la hoja
    const f = mapa.get(mes)
    if (!f) continue
    const proyectado = i > 0
    // Una celda vacía es cero (no hubo ingresos o salidas ese mes).
    const ingresos = valor(f, proyectado ? c.ingresosForecast : c.ingresos) ?? 0
    const salidas = proyectado
      ? (valor(f, c.salidasNoRenovacionForecast) ?? 0) + (valor(f, c.salidasAnticipadasForecast) ?? 0)
      : (valor(f, c.salidasNoRenovacion) ?? 0) + (valor(f, c.salidasAnticipadas) ?? 0)
    const neto = ingresos - salidas
    const presupuesto = valor(f, c.presupuestoNeto)
    tabla.push({
      mes, etiqueta: etiquetaMes(mes), ingresos, salidas, neto, presupuesto, proyectado,
      variacion: presupuesto === null ? null : neto - presupuesto,
    })
  }

  // Todos los meses del período: el usuario puede extenderlo más allá de la hoja (esos meses quedan vacíos).
  const puntos: PuntoOcupacion[] = mesesEntre(o).map((mes) => {
    const f = mapa.get(mes)
    return {
      mes,
      etiqueta: etiquetaMes(mes),
      real: f && mes <= o.mesReporte ? pct(valor(f, c.realUn)) : null,
      presupuesto: f ? pct(valor(f, c.presupuestoUn)) : null,
      forecast: f && mes >= o.mesReporte ? pct(valor(f, c.forecastUn)) : null,
    }
  })

  // Comparación. Dentro de un mes que existe, una celda vacía es cero (como en la tabla); un mes que no aplica
  // (sin presupuesto, o antes del primer arriendo) deja toda su columna vacía.
  const real = (f: Fila | undefined) => {
    if (!f || valor(f, c.realUn) === null) return null
    const ingresos = valor(f, c.ingresos) ?? 0
    const salidas = (valor(f, c.salidasNoRenovacion) ?? 0) + (valor(f, c.salidasAnticipadas) ?? 0)
    return { ingresos, salidas, neto: ingresos - salidas, un: valor(f, c.realUn), pct: pct(valor(f, c.realUn)) }
  }
  const actual = real(mapa.get(o.mesReporte))
  const anterior = real(mapa.get(sumarMeses(o.mesReporte, -12)))
  const fp = mapa.get(o.mesReporte)
  const ppto = fp && valor(fp, c.presupuestoUn) !== null ? {
    ingresos: valor(fp, c.presupuestoIngresos) ?? 0,
    salidas: (valor(fp, c.presupuestoNoRenovacion) ?? 0) + (valor(fp, c.presupuestoAnticipadas) ?? 0),
    neto: valor(fp, c.presupuestoNeto) ?? 0,
    un: valor(fp, c.presupuestoUn),
    pct: pct(valor(fp, c.presupuestoUn)),
  } : null
  const comparacion: Comparacion[] = ([
    ['Ingresos', 'ingresos', 'un'], ['Salidas', 'salidas', 'un'], ['Neto', 'neto', 'un'],
    ['Arriendos acumulados (un.)', 'un', 'un'], ['Ocupación', 'pct', 'pct'],
  ] as const).map(([nombre, k, tipo]) => ({ nombre, tipo, mes: actual?.[k] ?? null, presupuesto: ppto?.[k] ?? null, anterior: anterior?.[k] ?? null }))

  // Desglose: la hoja tal cual en el período del gráfico (los meses fuera de la hoja no aparecen).
  const h = filas.length ? Object.keys(filas[0]) : []
  const mesesDesglose = mesesEntre(o).filter((m) => mapa.has(m))
  let separar = false
  const filasDesglose: FilaDesglose[] = []
  for (const def of FILAS_DESGLOSE) {
    if (!def) { separar = true; continue }
    const [nombre, encabezado, tipo, estilo] = def
    const col = buscarColumna(h, (k) => k === encabezado)
    const leer = tipo === 'pct' ? porcentaje : numero
    filasDesglose.push({ nombre, tipo, estilo, separar, valores: mesesDesglose.map((m) => (col ? leer(mapa.get(m)![col]) : null)) })
    separar = false
  }
  const desglose: Desglose = {
    meses: mesesDesglose.map((mes) => ({ mes, etiqueta: etiquetaMes(mes), proyectado: mes > o.mesReporte })),
    filas: filasDesglose,
  }

  return { mesReporte: o.mesReporte, tabla, puntos, totalUnidades: total, comparacion, desglose }
}

// Celdas de la comparación: vacías si no aplica.
export const formatoComparacion = (v: number | null, tipo: 'un' | 'pct') => (v === null ? '' : tipo === 'pct' ? formatoPct(v) : formatoNumero(v))
// Celdas del desglose: como la hoja, un vacío es "-" (cero).
export const formatoDesglose = (v: number | null, tipo: 'un' | 'pct') => (tipo === 'pct' ? (v === null ? '-' : `${Math.round(v)}%`) : formatoNumero(v ?? 0))

export const formatoPct = (v: number | null) => (v === null ? '—' : `${Math.round(v)}%`)
// Variación en unidades: con signo + si supera el presupuesto; negativos entre paréntesis como el resto de la tabla.
export const formatoVariacion = (v: number | null) => (v === null ? '—' : v > 0 ? `+${v.toLocaleString('es-CL')}` : formatoNumero(v))
// Formato contable, como las tablas del equipo: negativos entre paréntesis y cero como guion.
export const formatoNumero = (v: number | null) => (v === null ? '—' : v === 0 ? '-' : v < 0 ? `(${(-v).toLocaleString('es-CL')})` : v.toLocaleString('es-CL'))
