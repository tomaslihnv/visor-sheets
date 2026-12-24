import { describe, expect, it } from 'vitest'
import { cifra, conGGCC, indicadores, porUnidad, registros, serieMensual, variaciones } from '../src/tarifas/datos'

const fila = (tipo: string, unidad: string, m2: string, mes: string, renta: string, efectiva = renta, inferido = '0', tipologia = '1D+1B') =>
  ({ tipo, unidad, tipologia, m2_util: m2, mes, renta, renta_efectiva: efectiva, inferido })

describe('tarifas', () => {
  it('lee números con punto decimal (getValues) y también en formato chileno', () => {
    expect(cifra('0.4321')).toBe(0.4321)
    expect(cifra('0,4321')).toBe(0.4321)
    expect(cifra('')).toBeNull()
    expect(registros([fila('dep', '101', '40', '2026-01', '')])[0].renta).toBeNull() // vacante
  })

  // 101 (40 m²): 0,40 → 0,42 (+5 %). 102 (60 m²): 0,50 → vacante → 0,49 (−2 % sobre su última renta conocida).
  const regs = registros([
    fila('dep', '101', '40', '2026-01', '0.40', '0.38'),
    fila('dep', '102', '60', '2026-01', '0.50', '0.45'),
    fila('dep', '101', '40', '2026-02', '0.42', '0.42'),
    fila('dep', '102', '60', '2026-02', ''),
    fila('dep', '101', '40', '2026-03', '0.42', '0.42', '1'),
    fila('dep', '102', '60', '2026-03', '0.49', '0.49'),
  ])

  it('promedio ponderado por m² útil de las unidades arrendadas', () => {
    const s = serieMensual(regs)
    expect(s[0].nominal).toBeCloseTo((0.4 * 40 + 0.5 * 60) / 100) // 0,46
    expect(s[0].efectiva).toBeCloseTo((0.38 * 40 + 0.45 * 60) / 100)
    expect(s[1].nominal).toBeCloseTo(0.42) // solo 101 arrendada
    expect(s.map((p) => p.vacancia)).toEqual([0, 0.5, 0])
  })

  it('variación mensual: renta del mes ÷ última renta conocida − 1, ponderada por m²', () => {
    const v = variaciones(regs)
    expect(v.get('101|2026-02')).toBeCloseTo(0.05)
    expect(v.get('102|2026-03')).toBeCloseTo(-0.02) // salta el mes vacante
    expect(v.has('101|2026-01')).toBe(false) // sin renta anterior
    const s = serieMensual(regs)
    expect(s[0].variacion).toBeNull()
    expect(s[1].variacion).toBeCloseTo(0.05)
    expect(s[2].variacion).toBeCloseTo((0 * 40 + -0.02 * 60) / 100)
  })

  it('estacionamientos y bodegas se promedian sin ponderar', () => {
    const s = serieMensual(registros([fila('est', 'E1', '', '2026-01', '1.5'), fila('est', 'E2', '', '2026-01', '2.5')]))
    expect(s[0].nominal).toBe(2)
  })

  it('indicadores: descuento implícito y variación acumulada desde el período', () => {
    const k = indicadores(serieMensual(regs), '2026-01', '2026-03')
    const nominal = (0.42 * 40 + 0.49 * 60) / 100
    expect(k.nominal).toBeCloseTo(nominal)
    expect(k.descuento).toBeCloseTo(0)
    expect(k.acumulada).toBeCloseTo(nominal / 0.46 - 1)
    expect(indicadores(serieMensual(regs), '2026-01', '2026-01').descuento).toBeCloseTo(1 - ((0.38 * 40 + 0.45 * 60) / 100) / 0.46)
  })

  it('por unidad: renta actual, hace 12 meses, variación e inferido', () => {
    const u = porUnidad(registros([
      fila('dep', '101', '40', '2025-03', '0.40', '0.40', '1'),
      fila('dep', '101', '40', '2026-03', '0.42', '0.40'),
    ]), '2026-03')
    expect(u).toEqual([{ unidad: '101', tipologia: '1D+1B', m2: 40, actual: 0.42, actualInferido: false, anterior: 0.4, anteriorInferido: true, variacion: expect.closeTo(0.05), efectiva: 0.4 }])
  })
})

describe('tarifas: vacancia desde la serie', () => {
  const conVac = (unidad: string, tipologia: string, renta: string, vt: string, vtot: string) =>
    ({ ...fila('dep', unidad, '40', '2026-01', renta, renta, '0', tipologia), vacancia_tipologia: vt, vacancia_total: vtot })
  const regs = registros([
    conVac('101', '1D+1B', '0.40', '0.25', '0.1'),
    conVac('102', '1D+1B', '0', '0.25', '0.1'), // renta 0 = vacante
  ])

  it('renta 0 cuenta como vacante', () => {
    expect(regs[1].renta).toBeNull()
    expect(regs[1].efectiva).toBeNull()
  })

  it('usa vacancia_tipologia para una tipología y vacancia_total para Todas (punto decimal)', () => {
    expect(serieMensual(regs, 'tipologia')[0].vacancia).toBe(0.25)
    expect(serieMensual(regs, 'total')[0].vacancia).toBe(0.1)
  })

  it('sin esas columnas, la calcula: unidades sin renta ÷ unidades', () => {
    const sin = registros([fila('dep', '101', '40', '2026-01', '0.40'), fila('dep', '102', '40', '2026-01', '')])
    expect(sin[0].vacTotal).toBeNull()
    expect(serieMensual(sin, 'tipologia')[0].vacancia).toBe(0.5)
    expect(serieMensual(sin, 'total')[0].vacancia).toBe(0.5)
  })
})

describe('tarifas: sumar GGCC', () => {
  it('suma el gasto común a la renta sin descuento y a la efectiva; vacantes y unidades sin ggcc quedan igual', () => {
    const regs = registros([
      { ...fila('dep', '101', '40', '2026-01', '0.40', '0.38'), ggcc: '0.07' },
      { ...fila('dep', '102', '40', '2026-01', ''), ggcc: '0.07' }, // vacante: sin ggcc
      fila('dep', '103', '40', '2026-01', '0.50'), // la base aún no trae ggcc
    ])
    expect(regs.map((r) => r.ggcc)).toEqual([0.07, null, null])
    const con = conGGCC(regs)
    expect(con[0].renta).toBeCloseTo(0.47)
    expect(con[0].efectiva).toBeCloseTo(0.45)
    expect(con[1]).toBe(regs[1])
    expect(con[2]).toBe(regs[2])
  })
})
