import { describe, expect, it } from 'vitest'
import { cifra, conGGCC, enPesos, hitosPorUnidad, indicadores, porUnidad, registros, serieMensual, serieSpot, spotMensual, variaciones } from '../src/tarifas/datos'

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
    expect(s[0].sinDescuento).toBeCloseTo((0.4 * 40 + 0.5 * 60) / 100) // 0,46
    expect(s[0].efectiva).toBeCloseTo((0.38 * 40 + 0.45 * 60) / 100)
    expect(s[1].sinDescuento).toBeCloseTo(0.42) // solo 101 arrendada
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
    expect(s[0].sinDescuento).toBe(2)
  })

  it('indicadores: descuento implícito y variación acumulada desde el período', () => {
    const k = indicadores(serieMensual(regs), '2026-01', '2026-03')
    const sinDescuento = (0.42 * 40 + 0.49 * 60) / 100
    expect(k.sinDescuento).toBeCloseTo(sinDescuento)
    expect(k.descuento).toBeCloseTo(0)
    expect(k.acumulada).toBeCloseTo(sinDescuento / 0.46 - 1)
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

describe('precio spot', () => {
  // Solo las filas con hito = 1 y renta. 2026-02 no tiene contratos. 103 tiene hito en 2026-03 pero está vacante.
  const f = (unidad: string, m2: string, mes: string, renta: string, efectiva: string, hito: string, ggcc = '', tipo = 'dep') =>
    ({ tipo, unidad, tipologia: '1D+1B', m2_util: m2, mes, renta, renta_efectiva: efectiva, inferido: '0', ggcc, hito })
  const regs = registros([
    f('101', '40', '2026-01', '0.40', '0.38', '1', '0.05'),
    f('102', '60', '2026-01', '0.50', '0.45', '1', '0.06'),
    f('104', '50', '2026-01', '0.90', '0.90', '0'), // sin hito: no entra aunque esté arrendada
    f('101', '40', '2026-02', '0.40', '0.38', '0'),
    f('102', '60', '2026-02', '0.50', '0.45', '0'),
    f('101', '40', '2026-03', '0.44', '0.44', '1', '0.05'),
    f('103', '30', '2026-03', '', '', '1'),
  ])

  it('pondera por m² útil solo las filas con hito y renta; efectivo con renta_efectiva', () => {
    const s = spotMensual(regs)
    expect(s.get('2026-01')!.sinDescuento).toBeCloseTo((0.4 * 40 + 0.5 * 60) / 100) // 0,46 (sin 104)
    expect(s.get('2026-01')!.efectiva).toBeCloseTo((0.38 * 40 + 0.45 * 60) / 100)
    expect(s.get('2026-01')!.contratos).toBe(2)
    expect(s.get('2026-03')!.sinDescuento).toBeCloseTo(0.44)
    expect(s.get('2026-03')!.contratos).toBe(1) // 103 vacante no cuenta
  })

  it('mes sin contratos queda sin valor (no 0)', () => {
    expect(spotMensual(regs).get('2026-02')).toEqual({ sinDescuento: null, efectiva: null, contratos: 0 })
    const serie = serieSpot(regs)
    expect(serie[1].sinDescuento).toBeNull()
    // KPI: último mes con contratos y variación entre el primer y el último spot con contratos.
    const k = indicadores(serie, '2026-01', '2026-03', true)
    expect(k.mes).toBe('2026-03')
    expect(k.contratos).toBe(1)
    expect(k.acumulada).toBeCloseTo(0.44 / 0.46 - 1)
  })

  it('con GGCC suma el ggcc de las mismas filas con hito', () => {
    const s = spotMensual(conGGCC(regs))
    expect(s.get('2026-01')!.sinDescuento).toBeCloseTo((0.45 * 40 + 0.56 * 60) / 100)
    expect(s.get('2026-01')!.efectiva).toBeCloseTo((0.43 * 40 + 0.51 * 60) / 100)
  })

  it('estacionamientos: promedio simple en UF/mes', () => {
    const est = registros([f('E1', '', '2026-01', '1.0', '1.0', '1', '', 'est'), f('E2', '', '2026-01', '2.0', '2.0', '1', '', 'est')])
    expect(spotMensual(est).get('2026-01')!.sinDescuento).toBeCloseTo(1.5)
  })

  it('tabla: contratos del período con variación contra la renta anterior; sin columna hito, hito = null', () => {
    const h = hitosPorUnidad(regs, '2026-02', '2026-03')
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ unidad: '101', mes: '2026-03', anterior: 0.4 })
    expect(h[0].variacion).toBeCloseTo(0.1)
    expect(registros([{ tipo: 'dep', unidad: '1', mes: '2026-01', renta: '1' }])[0].hito).toBeNull()
  })
})

describe('tarifas: en pesos', () => {
  it('multiplica renta, efectiva y ggcc por la UF de su mes; vacantes quedan vacantes', () => {
    const regs = registros([
      { ...fila('dep', '101', '40', '2026-01', '0.40', '0.38'), ggcc: '0.07' },
      fila('dep', '101', '40', '2026-02', '0.40'),
      fila('dep', '102', '40', '2026-02', ''),
    ])
    const p = enPesos(regs, new Map([['2026-01', 39000], ['2026-02', 40000]]))
    expect(p[0].renta).toBeCloseTo(15600)
    expect(p[0].efectiva).toBeCloseTo(14820)
    expect(p[0].ggcc).toBeCloseTo(2730)
    expect(p[1].renta).toBeCloseTo(16000)
    expect(p[2].renta).toBeNull()
  })
})
