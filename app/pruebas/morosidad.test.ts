import { describe, expect, it } from 'vitest'
import { liquidaciones, morosidad, rangoDisponible } from '../src/morosidad/datos'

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

describe('terminos', () => {
  it('toma el período más reciente de cada contrato (renovaciones después en la hoja)', async () => {
    const { terminos } = await import('../src/morosidad/datos')
    const t = terminos([
      { 'Folio PopEstate': 'EIR-1', 'F. Venc.': '30/06/2026', 'F. Termino': '30/06/2026' },
      { 'Folio PopEstate': 'EIR-1 / Anexo 3', 'F. Venc.': '30/06/2027', 'F. Termino': '' },
      { 'Folio PopEstate': 'EIR-2', 'F. Venc.': '31/12/2026', 'F. Termino': '15/11/2026' },
    ])
    expect(t.get('EIR-1')).toEqual({ estimado: new Date(2027, 5, 30), real: null })
    expect(t.get('EIR-2')).toEqual({ estimado: new Date(2026, 11, 31), real: new Date(2026, 10, 15) })
  })
})

describe('morosidad por período', () => {
  const hoy = new Date(2026, 11, 22)
  const liq = liquidaciones([
    fila('A-1', '101', '05/11/2026', '', 500000),
    fila('A-1', '101', '28/12/2026', '', 500000, 'Pendiente'), // mes actual, aún no vence: no es morosidad
    fila('A-1', '101', '05/01/2027', '', 520000, 'Pendiente'), // futuro: por cobrar
    fila('B-2', '202', '05/02/2027', '', 400000, 'Pendiente'),
  ])
  it('rango disponible incluye los meses futuros con cobros generados', () => {
    expect(rangoDisponible(liq, hoy)).toEqual({ min: '2026-11', max: '2027-02' })
  })
  it('por defecto hasta el mes actual; hacia adelante muestra lo por cobrar', () => {
    expect(morosidad(liq, hoy).total.total).toBe(500000)
    const fut = morosidad(liq, hoy, { desde: '2027-01', hasta: '2027-02' })
    expect(fut.meses.map((x) => x.mes)).toEqual(['2027-01', '2027-02'])
    expect(fut.clientes.map((c) => [c.depto, c.total.total])).toEqual([['101', 520000], ['202', 400000]])
  })
})

describe('morosidad con pagados', () => {
  const hoy = new Date(2026, 11, 22)
  const liq = liquidaciones([
    fila('A-1', '101', '05/08/2026', '20/08/2026', 515000, 'Pagada Atrasada', 15000), // pagada con interés
    fila('A-1', '101', '05/11/2026', '', 500000),
    fila('B-2', '202', '05/09/2026', '30/12/2026', 400000), // se paga después de hoy: sigue impaga
  ])
  it('sin pagados ignora lo ya pagado; con pagados lo suma y abre el rango hacia atrás', () => {
    expect(rangoDisponible(liq, hoy).min).toBe('2026-09')
    expect(rangoDisponible(liq, hoy, true).min).toBe('2026-08')
    expect(morosidad(liq, hoy, { desde: '2026-08', hasta: '2026-12' }).total.interes).toBe(0)
    const con = morosidad(liq, hoy, { desde: '2026-08', hasta: '2026-12' }, true)
    expect(con.total).toEqual({ cupon: 1400000, servicios: 0, interes: 15000, total: 1415000 })
  })
})
