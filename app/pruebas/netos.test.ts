import { describe, expect, it } from 'vitest'
import { netosMensuales } from '../src/indicadores/evolucion/datos'

describe('nuevos arriendos netos', () => {
  it('el mes en curso cuenta como real; los siguientes, proyectados', () => {
    const evol = ['nov-26', 'dic-26', 'ene-27'].map((Fecha, i) => ({ Fecha, 'Nuevos arriendos netos (reales + forecast)': String(i + 1) }))
    const p = netosMensuales(evol, { desde: '2026-11', hasta: '2027-01' }, '2026-12')
    expect(p.map((x) => [x.mes, x.neto, x.real])).toEqual([['2026-11', 1, true], ['2026-12', 2, true], ['2027-01', 3, false]])
  })
})
