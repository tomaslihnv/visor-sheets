import { describe, expect, it } from 'vitest'
import { liquidaciones, morosidad } from '../src/morosidad/datos'

const fila = (folio: string, depto: string, vence: string, pago: string, monto: number, estado = 'Moroso', interes = 0, servicios = 0) => ({
  'Folio contrato': folio, 'Depto.': depto, Titular: `Titular ${depto}`, 'F. Inicio': '01/07/2026', 'Folio liquidación': '1',
  Estado: estado, Vencimiento: vence, 'Fecha pago': pago, Monto: String(monto), 'Interés': String(interes), Servicios: String(servicios),
})

describe('morosidad', () => {
  const hoy = new Date(2026, 11, 22)
  const m = morosidad(liquidaciones([
    fila('A-1', '101', '05/10/2026', '20/11/2026', 500000, 'Pagada Atrasada'), // pagada: no cuenta
    fila('A-1', '101', '05/11/2026', '', 530000, 'Moroso', 10000, 20000), // impaga: cupón 500.000 + servicios + interés
    fila('A-1', '101', '05/12/2026', '', 500000),
    fila('C-3', '303', '05/09/2026', '', 300000, 'Incobrable'),
    fila('D-4', '404', '05/01/2027', '', 450000, 'Pendiente'), // aún no vence
  ]), hoy)
  it('una columna por mes desde el primer impago hasta el actual; solo clientes que deben', () => {
    expect(m.meses.map((x) => x.mes)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12'])
    expect(m.clientes.map((c) => c.depto)).toEqual(['101', '303'])
  })
  it('cada mes: lo impago de lo que venció ese mes, en cupón, servicios, interés y total', () => {
    const c = m.clientes[0]
    expect(c.meses.map((d) => d.total)).toEqual([0, 0, 530000, 500000])
    expect(c.meses[2]).toEqual({ cupon: 500000, servicios: 20000, interes: 10000, total: 530000 })
    expect(c.total).toEqual({ cupon: 1000000, servicios: 20000, interes: 10000, total: 1030000 })
  })
  it('totales por columna y general; incobrable marcado', () => {
    expect(m.totales.map((d) => d.total)).toEqual([300000, 0, 530000, 500000])
    expect(m.total.total).toBe(1330000)
    expect(m.clientes.map((c) => c.incobrable)).toEqual([false, true])
  })
})
