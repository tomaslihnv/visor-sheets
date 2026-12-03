// Lámina de ocupación en PowerPoint: tabla nativa y gráfico de líneas nativo (editables).
import type PptxGenJS from 'pptxgenjs'
import type { Edificio } from '../../edificios'
import { etiquetaMes, etiquetaMesLarga, sumarMeses } from '../../datos/fechas'
import { ANCHO_UTIL, FUENTE, GRIS, MARGEN, OSCURO, cabecera, ejesEstandar, hex, pie, seccion } from '../estilo'
import { ubicarEtiquetas } from '../etiquetas'
import { etiquetasOcupacion } from './etiquetas'
import { META_OCUPACION, formatoComparacion, formatoDesglose, formatoNumero, formatoVariacion, type LaminaOcupacion } from './datos'

export const COLOR_PRESUPUESTO = 'C4C9CE'
export const COLOR_META = '1F2A44' // azul marino
export const COLOR_POSITIVO = '1A8F55'
export const COLOR_NEGATIVO = 'B42318'
// Tabla con el formato de las láminas del equipo: encabezado pizarra, totales en pizarra claro con letra blanca,
// presupuesto en gris y meses proyectados con la columna sombreada.
export const TABLA = { encabezado: '44546A', total: '8497B0', presupuesto: '7F7F7F', proyectado: 'EDEDED', borde: 'D9D9D9' }

// Área del gráfico y del trazado fijas: las etiquetas se ubican a mano (ubicarEtiquetas) para que nunca se tapen,
// cosa que PowerPoint no hace con las suyas.
// El gráfico usa 2/3 del ancho; el tercio derecho es para la comparación con presupuesto y año anterior.
const SEPARACION = 0.3
const GRAFICO = { x: MARGEN, y: 3.3, w: (ANCHO_UTIL * 2) / 3 - SEPARACION, h: 3.7 }
const COMPARACION = { x: MARGEN + (ANCHO_UTIL * 2) / 3, y: 3.55, w: ANCHO_UTIL / 3 }
// Deja espacio arriba para la leyenda, a la izquierda para el título del eje Y y abajo para meses y título del eje X.
const TRAZADO = { x: 0.11, y: 0.13, w: 0.82, h: 0.66 } // a la derecha queda lugar para la etiqueta de la meta

export function agregarLaminaOcupacion(pptx: PptxGenJS, edificio: Edificio, l: LaminaOcupacion, n: number) {
  const s = pptx.addSlide()
  cabecera(s, `${edificio.nombre} | Ocupación y arriendos netos`, `Mes del reporte: ${etiquetaMesLarga(l.mesReporte)}`)
  const color = hex(edificio.color.linea)
  const colorTexto = hex(edificio.color.base)

  // Tabla: una columna por mes, el mes del reporte al final. Cifras a la derecha; los meses proyectados
  // (forecast) con la columna sombreada.
  const fondo = (m: { proyectado: boolean }) => (m.proyectado ? { fill: { color: TABLA.proyectado } } : {})
  const cab = (t: string, align: 'left' | 'right' = 'right'): PptxGenJS.TableCell => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: TABLA.encabezado }, align } })
  const titulo = (t: string, opc: PptxGenJS.TableCellProps = {}): PptxGenJS.TableCell => ({ text: t, options: { align: 'left', ...opc } })
  const total = { bold: true, color: 'FFFFFF', fill: { color: TABLA.total } }
  const ppto = { italic: true, color: TABLA.presupuesto }
  const filas: PptxGenJS.TableRow[] = [
    [cab('', 'left'), ...l.tabla.map((m) => cab(m.etiqueta))],
    [titulo('Ingresos'), ...l.tabla.map((m) => ({ text: formatoNumero(m.ingresos), options: fondo(m) }))],
    [titulo('Salidas'), ...l.tabla.map((m) => ({ text: formatoNumero(m.salidas), options: fondo(m) }))],
    [titulo('Neto', total), ...l.tabla.map((m) => ({ text: formatoNumero(m.neto), options: total }))],
    [titulo('Presupuesto (neto)', ppto), ...l.tabla.map((m) => ({ text: formatoNumero(m.presupuesto), options: { ...ppto, ...fondo(m) } }))],
    [
      titulo('Var. neto vs. ppto. (un.)', { bold: true }),
      ...l.tabla.map((m): PptxGenJS.TableCell => ({
        text: formatoVariacion(m.variacion),
        options: { bold: true, color: m.variacion === null ? GRIS : m.variacion >= 0 ? COLOR_POSITIVO : COLOR_NEGATIVO, ...fondo(m) },
      })),
    ],
  ]
  const anchoEtiqueta = 2.4
  const anchoMes = (ANCHO_UTIL - anchoEtiqueta) / Math.max(1, l.tabla.length) // la tabla ocupa todo el ancho
  s.addTable(filas, {
    x: MARGEN, y: 1.3, w: anchoEtiqueta + anchoMes * l.tabla.length, colW: [anchoEtiqueta, ...l.tabla.map(() => anchoMes)], rowH: 0.3,
    fontFace: FUENTE, fontSize: 11, color: OSCURO, valign: 'middle', align: 'right', border: { type: 'solid', color: TABLA.borde, pt: 0.5 },
  })

  // Gráfico: cuatro series, cada una con su propio estilo (gráfico combinado de líneas).
  const etiquetas = l.puntos.map((p) => p.etiqueta)
  const serie = (name: string, values: (number | null)[]) => [{ name, labels: etiquetas, values: values as number[] }]
  const base = { lineDataSymbol: 'none' as const, lineSize: 2 }
  s.addChart(
    [
      { type: pptx.ChartType.line, data: serie('Presupuesto', l.puntos.map((p) => p.presupuesto)), options: { ...base, chartColors: [COLOR_PRESUPUESTO] } },
      { type: pptx.ChartType.line, data: serie(`Meta ${META_OCUPACION}%`, l.puntos.map(() => META_OCUPACION)), options: { ...base, lineSize: 1.5, chartColors: [COLOR_META] } },
      { type: pptx.ChartType.line, data: serie('Forecast', l.puntos.map((p) => p.forecast)), options: { ...base, lineDash: 'dash', chartColors: [color] } },
      {
        type: pptx.ChartType.line, data: serie('Ocupación real', l.puntos.map((p) => p.real)),
        options: {
          lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 6, chartColors: [color],
        },
      },
    ],
    // En los combinados pptxgenjs toma las opciones del segundo argumento si viene; un [] vacío las taparía.
    null as unknown as [],
    {
      ...GRAFICO,
      layout: TRAZADO,
      displayBlanksAs: 'gap',
      valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 20,
      ...ejesEstandar({ tituloX: 'Mes', tituloY: 'Ocupación (%)', formatoY: '0"%"' }),
      valAxisTitleRotate: 270,
    },
  )

  // Etiquetas: ubicadas para no taparse entre ellas ni tapar puntos; fondo blanco para leerse sobre las líneas.
  const ancho = GRAFICO.w * TRAZADO.w
  const alto = GRAFICO.h * TRAZADO.h
  const origen = { x: GRAFICO.x + GRAFICO.w * TRAZADO.x, y: GRAFICO.y + GRAFICO.h * TRAZADO.y }
  const { etiquetas: lista, puntos } = etiquetasOcupacion(l, { texto: '#' + colorTexto, presupuesto: '#' + GRIS })
  const ubicadas = ubicarEtiquetas(lista, puntos, { meses: l.puntos.length, ancho, alto, max: 100 },
    { anchoTexto: (t) => 0.075 * t.length + 0.08, alto: 0.19, separacion: 0.07 })
  for (const e of ubicadas) {
    s.addText(e.texto, {
      x: origen.x + e.x - e.w / 2, y: origen.y + e.y - e.h / 2, w: e.w, h: e.h, align: 'center', valign: 'middle', margin: 0,
      fontFace: FUENTE, fontSize: 8, bold: true, color: hex(e.color), fill: { color: 'FFFFFF', transparency: 10 },
    })
  }
  // Meta: a la derecha, al final de su línea.
  s.addText(`${META_OCUPACION}%`, {
    x: origen.x + ancho + 0.05, y: origen.y + alto * (1 - META_OCUPACION / 100) - 0.1, w: 0.5, h: 0.2, margin: 0,
    fontFace: FUENTE, fontSize: 9, bold: true, color: COLOR_META,
  })

  // Comparación: mes del reporte, su presupuesto y el mismo mes del año anterior (vacío si no aplica).
  seccion(s, 'Real vs. presupuesto y año anterior', COMPARACION.x, COMPARACION.y - 0.45, COMPARACION.w)
  const anchoNombre = 1.45
  const anchoValor = (COMPARACION.w - anchoNombre) / 3
  s.addTable(
    [
      [cab('', 'left'), cab(etiquetaMes(l.mesReporte)), cab('Ppto.'), cab(etiquetaMes(sumarMeses(l.mesReporte, -12)))],
      ...l.comparacion.map((c): PptxGenJS.TableRow => {
        const neto = c.nombre === 'Neto' ? total : {}
        return [
          titulo(c.nombre, neto),
          { text: formatoComparacion(c.mes, c.tipo), options: { bold: true, ...neto } },
          { text: formatoComparacion(c.presupuesto, c.tipo), options: neto === total ? total : ppto },
          { text: formatoComparacion(c.anterior, c.tipo), options: neto },
        ]
      }),
    ],
    {
      x: COMPARACION.x, y: COMPARACION.y, w: COMPARACION.w, colW: [anchoNombre, anchoValor, anchoValor, anchoValor], rowH: 0.32,
      fontFace: FUENTE, fontSize: 10, color: OSCURO, valign: 'middle', align: 'right', border: { type: 'solid', color: TABLA.borde, pt: 0.5 },
    },
  )

  pie(s, `Fuente: hoja Evolución. Ocupación = arriendos acumulados / ${l.totalUnidades ?? '—'} unidades. Neto = ingresos − salidas. Columnas sombreadas: proyección (forecast).`, n)
}

// Meses por lámina del desglose: con más, las cifras no caben. Un período largo se reparte en varias láminas.
export const MESES_POR_LAMINA_DESGLOSE = 18

// Lámina siguiente a la de ocupación: la hoja Evolución completa en el período del gráfico. Devuelve cuántas
// láminas agregó (más de una si el período es largo).
export function agregarLaminasDesglose(pptx: PptxGenJS, edificio: Edificio, l: LaminaOcupacion, n: number): number {
  const { meses, filas } = l.desglose
  const partes = Math.max(1, Math.ceil(meses.length / MESES_POR_LAMINA_DESGLOSE))
  for (let p = 0; p < partes; p++) {
    const tramo = meses.slice(p * MESES_POR_LAMINA_DESGLOSE, (p + 1) * MESES_POR_LAMINA_DESGLOSE)
    const desde = p * MESES_POR_LAMINA_DESGLOSE
    const s = pptx.addSlide()
    const rango = tramo.length ? `${tramo[0].etiqueta} a ${tramo.at(-1)!.etiqueta}` : ''
    cabecera(s, `${edificio.nombre} | Evolución de arriendos${partes > 1 ? ` (${p + 1}/${partes})` : ''}`, rango)

    const fondo = (proyectado: boolean) => (proyectado ? { fill: { color: TABLA.proyectado } } : {})
    const estilo = { normal: {}, presupuesto: { italic: true, color: TABLA.presupuesto }, total: { bold: true, color: 'FFFFFF', fill: { color: TABLA.total } } }
    // Separador: letra mínima para que PowerPoint respete su alto (si no, lo agranda al de una línea de texto).
    const separador = { text: '', options: { border: { type: 'none' as const }, fontSize: 1, margin: 0 } }
    const vacia = (): PptxGenJS.TableRow => [separador, ...tramo.map(() => separador)]
    const tabla: PptxGenJS.TableRow[] = [[
      { text: 'Fecha', options: { bold: true, color: 'FFFFFF', fill: { color: TABLA.encabezado }, align: 'left' } },
      ...tramo.map((m) => ({ text: m.etiqueta, options: { bold: true, color: 'FFFFFF', fill: { color: TABLA.encabezado } } })),
    ]]
    const altos = [0.24]
    for (const f of filas) {
      if (f.separar) { tabla.push(vacia()); altos.push(0.08) }
      const e = estilo[f.estilo]
      tabla.push([
        { text: f.nombre, options: { align: 'left', ...e } },
        ...tramo.map((m, i) => ({ text: formatoDesglose(f.valores[desde + i], f.tipo), options: { ...(f.estilo === 'total' ? {} : fondo(m.proyectado)), ...e } })),
      ])
      altos.push(0.24)
    }
    const anchoNombre = 2.75
    const anchoMes = (ANCHO_UTIL - anchoNombre) / MESES_POR_LAMINA_DESGLOSE // mismo ancho de columna en todas las partes
    s.addTable(tabla, {
      x: MARGEN, y: 1.25, w: anchoNombre + anchoMes * tramo.length, colW: [anchoNombre, ...tramo.map(() => anchoMes)], rowH: altos,
      // Márgenes chicos (en pulgadas): con los de PowerPoint "oct-26" no cabe en su columna y se parte en dos.
      fontFace: FUENTE, fontSize: 8, color: OSCURO, valign: 'middle', align: 'right', margin: [0, 0.04, 0, 0.04],
      border: { type: 'solid', color: TABLA.borde, pt: 0.5 },
    })
    pie(s, 'Fuente: hoja Evolución, tal como la entrega la planilla. Columnas sombreadas: proyección (forecast). Presupuesto en gris.', n + p)
  }
  return partes
}
