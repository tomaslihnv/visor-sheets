import { describe, expect, it } from 'vitest'
import { canonActual, cierresNetos, estatusActual, mesesDesde, percentil, ufDelDia, unidadesFoto, velocidadOcupacion } from '../src/tarifas/foto'

// EA mínima: Destino "-" + Estatus 1 = contrato; "P" = piloto; "RC" = renta corta.
const ea = (unidad: string, tipo: string, sub: string, util: string, destino: string, estatus: string, canon: string, ggcc: string) =>
  ({ Unidad: unidad, Tipo: tipo, 'Sub. Tip (2)': sub, 'Útil': util, Destino: destino, Estatus: estatus, 'Canon Total': canon, 'GGCC Deptos.': ggcc })

const us = unidadesFoto([
  ea('101', 'S', 'SA', '25', '-', '1', '340.000', '90.000'),
  ea('102', 'S', 'SA', '25', '-', '1', '360.000', '90.000'),
  ea('103', 'S', 'SB', '30', '-', '0', '350.000', '0'), // vacante
  ea('104', 'S', 'SB', '30', 'P', '0', '350.000', '0'), // piloto
  ea('201', '1D-1B', '1DAi', '40', '-', '1', '460.000', '120.000'),
  ea('202', '1D-1B', '1DAi', '40', 'RC', '0', '450.000', '0'), // renta corta: "Otro"
])

describe('foto actual', () => {
  it('estatus actual: pilotos, contratos, otro y ocupación neta / bruta', () => {
    const [s, d1, sub] = estatusActual(us, [], [])
    expect(s).toEqual({ nombre: 'S', total: 4, pilotos: 1, contratos: 2, otro: 0, disp: 1, neta: 2 / 3, bruta: 0.5 })
    expect(d1).toMatchObject({ nombre: '1D-1B', contratos: 1, otro: 1, disp: 0 })
    expect(sub).toMatchObject({ nombre: 'Subtotal vivienda', total: 6, contratos: 3 })
  })

  it('canon actual: promedio de las arrendadas redondeado a miles, UF/m² y p90', () => {
    const [s] = canonActual(us, [], [], 40000)
    expect(s).toMatchObject({ m2Total: 110, m2Contratos: 50, m2Prom: 27.5, canonCLP: 350000, canonUF: 8.75 })
    expect(s.ufm2).toBeCloseTo(8.75 / 25)
    expect(s.p90).toBeCloseTo(358000) // entre 340.000 y 360.000
  })

  it('velocidad y ocupación por tipología y subtipo', () => {
    const filas = velocidadOcupacion(us, 36, 40000)
    expect(filas.map((f) => f.nombre)).toEqual(['S', 'SA', 'SB', '1D-1B', '1DAi', 'Total'])
    const s = filas[0]
    expect(s.velocidad).toBeCloseTo(2 / 36)
    expect(s.ocupUnidades).toBe(0.5)
    expect(s.ocupM2).toBeCloseTo(50 / 110)
    expect(s.ocupIngreso).toBeCloseTo(700000 / 1400000)
    expect(s.unidades).toEqual([4, 2, 2])
    expect(s.canon).toEqual([350000, 350000, 350000])
    expect(s.ufm2[1]).toBeCloseTo(350000 / 40000 / 25)
    expect(filas.at(-1)!.unidades).toEqual([6, 3, 3])
  })

  it('meses de renta, percentil y UF del día', () => {
    expect(mesesDesde('2023-12', new Date(2026, 11, 24))).toBe(36)
    expect(percentil([1, 2, 3, 4, 5], 0.9)).toBeCloseTo(4.6)
    expect(ufDelDia([{ fecha: '23-12-2026', valor: '40.100,50' }, { fecha: '24-12-2026', valor: '40.110,00' }, { fecha: '25-12-2026', valor: '40.120,00' }], new Date(2026, 11, 24))).toBe(40110)
  })
})

describe('cierres netos', () => {
  it('usa la foto del mes si existe y, si no, la base histórica sin los pilotos de hoy', () => {
    const reg = (mes: string, unidad: string, renta: number | null) => ({ tipo: 'dep' as const, unidad, tipologia: 'S', m2: 30, mes, renta, efectiva: renta, inferido: false, vacTipologia: null, vacTotal: null, ggcc: null, hito: null })
    const regs = ['a', 'b', 'c', 'd', 'e'].flatMap((u, i) => [reg('2026-10', u, i < 3 ? 10 : null), reg('2026-11', u, 10)])
    const fotos = [{ Mes: '2026-11', Total: '5', Pilotos: '1', Contratos: '3', Otro: '0' }]
    const c = cierresNetos(fotos, regs, ['a'], new Date(2026, 11, 15))
    expect(c).toHaveLength(12)
    expect(c[11]).toEqual({ mes: '2026-11', neta: 0.75, estimado: false }) // foto: 3 / (5 − 1)
    expect(c[10]).toEqual({ mes: '2026-10', neta: 0.5, estimado: true }) // base: 2 con renta sin el piloto 'a' / (5 − 1)
    expect(c[0]).toEqual({ mes: '2025-12', neta: null, estimado: true })
  })
})
