import { readFileSync, writeFileSync } from 'node:fs'
import Papa from 'papaparse'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import type { Fila } from '../src/datos/hojas'
import { numero } from '../src/datos/numeros'
import { COLUMNAS_TABLA, formatoComparacion, formatoDesglose, laminaOcupacion, opcionesPorDefecto } from '../src/laminas/ocupacion/datos'
import { agregarLaminaOcupacion, agregarLaminasDesglose } from '../src/laminas/ocupacion/pptx'
import type { Edificio } from '../src/edificios'
import { ubicarEtiquetas } from '../src/laminas/etiquetas'
import { etiquetasOcupacion } from '../src/laminas/ocupacion/etiquetas'

const leer = (f: string) => Papa.parse<Fila>(readFileSync(new URL(`./datos/${f}`, import.meta.url), 'utf8').trim(), { header: true, skipEmptyLines: true }).data
const hoy = new Date(2026, 10, 9) // nov-26

it('lee negativos en formato contable', () => {
  expect(numero('(3)')).toBe(-3)
  expect(numero(' (1.234) ')).toBe(-1234)
})

describe('lámina de ocupación · Tomás Moro', () => {
  const filas = leer('tm_evolucion.csv')
  const o = opcionesPorDefecto(filas, hoy)!
  const l = laminaOcupacion(filas, o)

  it('el mes del reporte es el último con datos reales (nov-26 todavía viene vacío)', () => {
    expect(o.mesReporte).toBe('2026-10')
  })

  it('tabla: solo meses reales, desde el inicio del edificio (oct-26) hasta el mes del reporte', () => {
    expect(l.tabla.map((m) => m.etiqueta)).toEqual(['oct-26'])
    expect(l.tabla[0]).toMatchObject({ ingresos: 5, salidas: 0, neto: 5, presupuesto: 6, variacion: -1 })
  })

  it('ocupación calculada con las unidades (la hoja la redondea a 0%)', () => {
    expect(l.totalUnidades).toBe(291)
    const oct = l.puntos.find((p) => p.mes === '2026-10')!
    expect(oct.real).toBeCloseTo((5 / 291) * 100)
    expect(oct.forecast).toBeCloseTo(oct.real!) // la proyección parte del último real
    expect(l.puntos.find((p) => p.mes === '2026-11')!.real).toBeNull()
  })
})

describe('lámina de ocupación · Irarrázaval', () => {
  const filas = leer('irr_evolucion.csv')
  const l = laminaOcupacion(filas, { mesReporte: '2025-09', desde: '2025-01', hasta: '2026-12' })

  it('neto negativo y variación contra presupuesto', () => {
    const sep = l.tabla.find((m) => m.mes === '2025-09')!
    expect(sep).toMatchObject({ ingresos: 5, salidas: 8, neto: -3, presupuesto: 4 })
    expect(sep.variacion).toBe(-7)
    // Partió antes de 18 meses atrás: van los últimos que caben, terminando en el mes del reporte.
    expect(l.tabla).toHaveLength(COLUMNAS_TABLA)
    expect(l.tabla.at(-1)!.mes).toBe('2025-09')
  })
})

describe('comparación: mes del reporte vs. presupuesto y año anterior', () => {
  const fila = (l: ReturnType<typeof laminaOcupacion>, nombre: string) => l.comparacion.find((c) => c.nombre === nombre)!

  it('Irarrázaval sep-25: real, presupuesto y sep-24', () => {
    const l = laminaOcupacion(leer('irr_evolucion.csv'), { mesReporte: '2025-09', desde: '2025-01', hasta: '2026-12' })
    expect(fila(l, 'Ingresos')).toMatchObject({ mes: 5, presupuesto: 11, anterior: 12 })
    expect(fila(l, 'Salidas')).toMatchObject({ mes: 8, presupuesto: 7, anterior: 0 })
    expect(fila(l, 'Neto')).toMatchObject({ mes: -3, presupuesto: 4, anterior: 12 })
    expect(fila(l, 'Ocupación').mes).toBeGreaterThan(fila(l, 'Ocupación').anterior!)
  })

  it('Tomás Moro oct-26: sin año anterior (el edificio partió ese mes), la columna queda vacía', () => {
    const filas = leer('tm_evolucion.csv')
    const l = laminaOcupacion(filas, opcionesPorDefecto(filas, hoy)!)
    expect(l.comparacion.every((c) => c.anterior === null)).toBe(true)
    expect(formatoComparacion(null, 'un')).toBe('')
    expect(fila(l, 'Ingresos').mes).toBe(5)
  })
})

describe('desglose: la hoja Evolución completa, sin importar el período del gráfico', () => {
  const filas = leer('irr_evolucion.csv')
  const l = laminaOcupacion(filas, { mesReporte: '2025-09', desde: '2025-01', hasta: '2025-12' })

  it('un mes por columna (dic-23 a dic-26), con los proyectados marcados, y todas las filas de la hoja', () => {
    const meses = l.desglose.meses.map((m) => m.mes)
    expect(meses).toHaveLength(37)
    expect([meses[0], meses.at(-1)]).toEqual(['2023-12', '2026-12'])
    expect(l.desglose.meses.filter((m) => m.proyectado)[0].mes).toBe('2025-10')
    expect(l.desglose.filas).toHaveLength(19) // las 19 filas de la hoja
    expect(l.desglose.filas.every((f) => f.valores.length === 37)).toBe(true)
  })

  it('valores tal cual la hoja; un vacío se muestra como "-"', () => {
    const sep = l.desglose.meses.findIndex((m) => m.mes === '2025-09')
    const v = (nombre: string) => l.desglose.filas.find((f) => f.nombre === nombre)!.valores[sep]
    expect(v('Nuevos arriendos reales')).toBe(5)
    expect(v('Salidas (reales + forecast)')).toBe(8)
    expect(v('Nuevos arriendos netos reales')).toBe(-3)
    expect(v('Arriendos acumulados reales (%)')).toBe(72)
    expect(formatoDesglose(null, 'un')).toBe('-')
    expect(formatoDesglose(-3, 'un')).toBe('(3)')
  })
})

it('arma la lámina de PowerPoint, con el desglose (todo el histórico) repartido en láminas de 18 meses', async () => {
  const filas = leer('tm_evolucion.csv')
  const l = laminaOcupacion(filas, { ...opcionesPorDefecto(filas, hoy)!, desde: '2026-10', hasta: '2027-03' }) // el desglose igual trae los 37 meses de la hoja
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  const edificio = { nombre: 'INSITU Tomás Moro', color: { linea: '#c9ac80', base: '#956e37' } } as unknown as Edificio
  agregarLaminaOcupacion(pptx, edificio, l, 1)
  expect(agregarLaminasDesglose(pptx, edificio, l, 2)).toBe(3)
  const archivo = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer
  expect(archivo.length).toBeGreaterThan(10_000)
  if (process.env.SALIDA_LAMINAS) writeFileSync(`${process.env.SALIDA_LAMINAS}/ocupacion.pptx`, archivo)
})

describe('etiquetas inteligentes', () => {
  const filas = leer('irr_evolucion.csv')
  // Oct-26 en Irarrázaval: real, presupuesto y meta casi en el mismo punto.
  const l = laminaOcupacion(filas, { mesReporte: '2026-10', desde: '2025-11', hasta: '2026-12' })
  const { etiquetas, puntos } = etiquetasOcupacion(l, { texto: '#000', presupuesto: '#666' })
  const ubicadas = ubicarEtiquetas(etiquetas, puntos, { meses: l.puntos.length, ancho: 10.8, alto: 2.44, max: 100 },
    { anchoTexto: (t) => 0.075 * t.length + 0.08, alto: 0.19, separacion: 0.07 })

  it('ninguna etiqueta se superpone con otra', () => {
    for (const a of ubicadas) for (const b of ubicadas) {
      if (a === b) continue
      const tapan = Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2
      expect(tapan, `${a.id} tapa a ${b.id}`).toBe(false)
    }
  })

  it('las del mes del reporte y el presupuesto siempre aparecen', () => {
    const ids = ubicadas.map((e) => e.id)
    expect(ids).toContain('ppto')
    expect(ids).toContain(`real-${l.puntos.findIndex((p) => p.mes === '2026-10')}`)
    expect(ids).toContain('forecast')
  })
})

it('en PowerPoint solo van las etiquetas clave: real y presupuesto del mes del reporte, y el final del forecast', async () => {
  const filas = leer('irr_evolucion.csv')
  const l = laminaOcupacion(filas, { mesReporte: '2026-10', desde: '2023-12', hasta: '2028-12' })
  const { etiquetas } = etiquetasOcupacion(l, { texto: '#000', presupuesto: '#666' }, true)
  expect(etiquetas.map((e) => e.id).sort()).toEqual(['forecast', 'ppto', `real-${l.puntos.findIndex((p) => p.mes === '2026-10')}`].sort())
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  agregarLaminaOcupacion(pptx, { nombre: 'INSITU Echaurren', color: { linea: '#34c1d6', base: '#1d8798' } } as unknown as Edificio, l, 1)
  if (process.env.SALIDA_LAMINAS) writeFileSync(`${process.env.SALIDA_LAMINAS}/ocupacion_ech.pptx`, (await pptx.write({ outputType: 'nodebuffer' })) as Buffer)
})

it('el período del gráfico se puede extender más allá de la hoja (meses vacíos)', () => {
  const filas = leer('tm_evolucion.csv') // termina en oct-29
  const l = laminaOcupacion(filas, { ...opcionesPorDefecto(filas, hoy)!, hasta: '2030-06' })
  expect(l.puntos.at(-1)).toMatchObject({ mes: '2030-06', real: null, presupuesto: null, forecast: null })
  expect(l.puntos.find((p) => p.mes === '2029-10')!.forecast).not.toBeNull()
})
