import { describe, expect, it } from 'vitest'
import { liquidaciones, morosidad } from '../src/morosidad/datos'

const fila = (folio: string, depto: string, vence: string, pago: string, monto: number, estado = 'Moroso', interes = 0) => ({
  'Folio contrato': folio, 'Depto.': depto, Titular: `Titular ${depto}`, 'F. Inicio': '01/07/2026', 'Folio liquidación': '1',
  Estado: estado, Vencimiento: vence, 'Fecha pago': pago, Monto: String(monto), 'Interés': String(interes),
})

describe('morosidad', () => {
  const hoy = new Date(2026, 11, 22)
  const liq = liquidaciones([
    fila('A-1', '101', '05/10/2026', '20/11/2026', 500000, 'Pagada Atrasada'), // debía al cierre de octubre, no de noviembre
    fila('A-1', '101', '05/11/2026', '', 510000, 'Moroso', 10000), // debe desde noviembre
    fila('B-2', '202', '05/12/2026', '06/12/2026', 400000, 'Pagada Atrasada'), // pagó antes de hoy: no debe
    fila('C-3', '303', '05/09/2026', '', 300000, 'Incobrable'),
    fila('D-4', '404', '05/01/2027', '', 450000, 'Pendiente'), // aún no vence
  ])
  const m = morosidad(liq, hoy)
  it('una columna por mes desde el primer vencimiento hasta el actual', () => {
    expect(m.meses.map((x) => x.mes)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12'])
  })
  it('deuda al cierre: vencida y sin pagar a esa fecha; solo clientes que deben', () => {
    const por = Object.fromEntries(m.clientes.map((c) => [c.depto, c.deuda]))
    expect(por).toEqual({ '101': [0, 500000, 510000, 510000], '303': [300000, 300000, 300000, 300000] })
    expect(m.totales).toEqual([300000, 800000, 810000, 810000])
  })
  it('interés e incobrable del último mes', () => {
    const c = Object.fromEntries(m.clientes.map((x) => [x.depto, x]))
    expect([c['101'].interes, c['101'].incobrable, c['303'].incobrable]).toEqual([10000, false, true])
    expect(m.interes).toBe(10000)
  })
})
