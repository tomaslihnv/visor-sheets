import { describe, expect, it } from 'vitest'
import { atajosDias, buscadorContratos, cifras, estadoDe, plazo, renovaciones, resumenPorMes } from '../src/renovaciones/datos'

const hoy = new Date(2026, 11, 22) // 22-dic-2026
const venc = [
  { Fecha: '31/12/2026', 'Depto.': '502', Tipología: 'S', Titular: 'Ana', 'Evento de Término': '' },
  { Fecha: '15/01/2027', 'Depto.': '301', Tipología: '1D-1B', Titular: 'Beto', 'Evento de Término': 'R' },
  { Fecha: '30/11/2026', 'Depto.': '404', Tipología: 'S', Titular: 'Caro', 'Evento de Término': 'NR' },
  { Fecha: '28/02/2027', 'Depto.': '210', Tipología: 'S', Titular: 'Dani', 'Evento de Término': '' },
]

describe('renovaciones', () => {
  it('atajos hacia adelante y hacia atrás', () => {
    const a = Object.fromEntries(atajosDias(hoy).map((x) => [x.nombre, [x.desde, x.hasta]]))
    expect(a['Este mes']).toEqual(['2026-12-01', '2026-12-31'])
    expect(a['Hasta el próximo mes']).toEqual(['2026-12-01', '2027-01-31'])
    expect(a['Hasta dos meses más']).toEqual(['2026-12-01', '2027-02-28'])
    expect(a['Hasta tres meses más']).toEqual(['2026-12-01', '2027-03-31'])
    expect(a['Solo el próximo mes']).toEqual(['2027-01-01', '2027-01-31'])
    expect(a['Próximos 30 días']).toEqual(['2026-12-22', '2027-01-21'])
    expect(a['Mes pasado']).toEqual(['2026-11-01', '2026-11-30'])
    expect(a['Últimos 30 días']).toEqual(['2026-11-22', '2026-12-22'])
  })
  it('filtra por días, ordena y calcula el plazo', () => {
    const r = renovaciones(venc, '2026-12-01', '2027-01-31', undefined, hoy)
    expect(r.map((x) => x.depto)).toEqual(['502', '301'])
    expect(r.map((x) => x.dias)).toEqual([9, 24])
    expect(r.map((x) => x.estado)).toEqual(['sinRespuesta', 'renueva'])
    expect(renovaciones(venc, '2026-11-01', '2026-11-30', undefined, hoy)[0].estado).toBe('noRenueva')
  })
  it('el evento real manda; sin evento, la respuesta manual', () => {
    expect(estadoDe('R (CU)', 'No renueva')).toBe('renueva')
    expect(estadoDe('SA')).toBe('salida')
    expect(estadoDe('', 'Renueva')).toBe('vaARenovar')
    expect(estadoDe('-', 'No contesta')).toBe('noContesta')
    expect(estadoDe('', 'No renueva')).toBe('noVaARenovar')
    expect(estadoDe('', '')).toBe('sinRespuesta')
    // 502 ya tiene la fila de la renovación (vence en 2027): la respuesta y el canon son los del contrato que vence.
    const con = [
      { 'Depto.': '502', 'F. Venc.': '31/12/2026', 'Canon Dpto.': '$ 450.000', 'GGCC Depto.': '$ 90.000', 'Estado de renovación': 'No contesta' },
      { 'Depto.': '502', 'F. Venc.': '31/12/2027', 'Canon Dpto.': '$ 470.000', 'GGCC Depto.': '$ 95.000', 'Estado de renovación': '' },
      { 'Depto.': '210', 'F. Venc.': '28/02/2027', 'Canon Dpto.': '-', 'GGCC Depto.': '-', 'Estado de renovación': 'Renueva' },
      { 'Depto.': '301', 'F. Venc.': '15/01/2027', 'Canon Dpto.': '$ 600.000', 'GGCC Depto.': '$ 100.000', 'Estado de renovación': '' },
      { 'Depto.': '301', 'F. Venc.': '15/01/2028', 'Canon Dpto.': '$ 618.000', 'GGCC Depto.': '$ 105.000', 'Estado de renovación': '' },
    ]
    const r = renovaciones(venc, '2026-12-01', '2027-03-31', buscadorContratos(con), hoy)
    expect(r.map((x) => x.estado)).toEqual(['noContesta', 'renueva', 'vaARenovar'])
    expect(r.map((x) => x.renta)).toEqual([450000, 600000, null])
    expect(r.map((x) => x.ggcc)).toEqual([90000, 100000, null])
    // Canon y GGCC nuevos solo cuando VENC ya dice que renovó (301); 502 tiene fila siguiente pero aún no contesta.
    expect(r.map((x) => [x.rentaNueva, x.ggccNueva])).toEqual([[null, null], [618000, 105000], [null, null]])
    expect(buscadorContratos([{ 'Depto.': '502', 'F. Venc.': '31/12/2026' }])('502', new Date(2026, 11, 31))?.manual).toBe('')
  })
  it('cuadro por mes: estado × tipología con totales', () => {
    const r = renovaciones(venc, '2026-11-01', '2027-02-28', undefined, hoy)
    const { tipos, meses } = resumenPorMes(r)
    expect(tipos).toEqual(['S', '1D-1B'])
    expect(meses.map((m) => m.etiqueta)).toEqual(['noviembre 2026', 'diciembre 2026', 'enero 2027', 'febrero 2027'])
    const nov = Object.fromEntries(meses[0].filas.map((f) => [f.nombre, [...f.n, f.total]]))
    expect(nov).toEqual({ 'No contesta': [0, 0, 0], 'No renueva': [1, 0, 1], Renueva: [0, 0, 0], 'No se le ha preguntado': [0, 0, 0], 'Vencido sin cierre': [0, 0, 0], Total: [1, 0, 1] })
    expect(meses[2].filas.find((f) => f.nombre === 'Renueva')).toEqual({ nombre: 'Renueva', n: [0, 1], total: 1 })
  })
  it('cifras de cierre como en la planilla', () => {
    const base = { fecha: hoy, dias: 0, depto: '1', tipologia: 'S', titular: '', evento: 'R', manual: '', estado: 'renueva' as const, inicio: null, inicioNueva: null, deptoNuevo: null }
    const c = cifras({ ...base, renta: 500000, rentaNueva: 515000, ggcc: 100000, ggccNueva: 105000 }, 25, 40000)
    expect(c.canonUF).toBe(12.5)
    expect(c.canonNuevoUFm2).toBeCloseTo(0.515)
    expect(c.aumentoCanon).toBeCloseTo(0.03)
    expect([c.ggccUF, c.ggccNuevoUF]).toEqual([2.5, 2.625])
    expect(c.ggccUFm2).toBeCloseTo(0.105)
    expect(c.aumentoGGCC).toBeCloseTo(0.05)
    expect(c.aumentoTotal).toBeCloseTo(620000 / 600000 - 1)
    // Sin GGCC nuevo, el aumento total es solo el del canon; sin UF ni renovación, no se calcula.
    expect(cifras({ ...base, renta: 500000, rentaNueva: 515000, ggcc: 100000, ggccNueva: null }, 25, 40000).aumentoTotal).toBeCloseTo(0.03)
    const vacio = cifras({ ...base, renta: 500000, rentaNueva: null, ggcc: null, ggccNueva: null }, null, null)
    expect(Object.values(vacio).every((v) => v === null)).toBe(true)
    // UF distinta para cada contrato: la del inicio del que vence y la del inicio de la renovación.
    const dos = cifras({ ...base, renta: 400000, rentaNueva: 420000, ggcc: 80000, ggccNueva: 84000 }, 20, 40000, 42000)
    expect([dos.canonUF, dos.canonNuevoUFm2, dos.ggccUF, dos.ggccNuevoUF]).toEqual([10, 0.5, 2, 2])
  })
  it('lee F. Inicio de cada contrato', () => {
    const con = [
      { 'Depto.': '7', 'F. Inicio': '01/01/2026', 'F. Venc.': '31/12/2026', 'Canon Dpto.': '$ 400.000' },
      { 'Depto.': '7', 'F. Inicio': '01/01/2027', 'F. Venc.': '31/12/2027', 'Canon Dpto.': '$ 420.000' },
    ]
    const c = buscadorContratos(con)('7', new Date(2026, 11, 31))
    expect([c?.inicio, c?.siguiente?.inicio]).toEqual([new Date(2026, 0, 1), new Date(2027, 0, 1)])
  })
  it('renovación con cambio de unidad: el siguiente es el del mismo RUT, aunque sea otro depto.', () => {
    const con = [
      { 'Depto.': '7', RUT: '1-9', 'F. Inicio': '01/01/2026', 'F. Venc.': '31/12/2026', 'Canon Dpto.': '$ 400.000' },
      { 'Depto.': '7', RUT: '2-7', 'F. Inicio': '01/01/2027', 'F. Venc.': '31/12/2027', 'Canon Dpto.': '$ 380.000' }, // otra persona
      { 'Depto.': '12', RUT: '1-9', 'F. Inicio': '01/01/2027', 'F. Venc.': '31/12/2027', 'Canon Dpto.': '$ 560.000' },
      { 'Depto.': '15', RUT: '1-9', 'F. Inicio': '01/03/2025', 'F. Venc.': '28/02/2026', 'Canon Dpto.': '$ 300.000' }, // anterior
    ]
    expect(buscadorContratos(con)('7', new Date(2026, 11, 31))?.siguiente).toMatchObject({ depto: '12', renta: 560000 })
  })
  it('vencido sin evento ni respuesta: vencido sin cierre; si aún no vence, no se le ha preguntado', () => {
    const venc = [
      { Fecha: '30/09/2026', 'Depto.': '822', 'Evento de Término': '' },
      { Fecha: '30/09/2026', 'Depto.': '823', 'Evento de Término': 'R' },
      { Fecha: '31/01/2027', 'Depto.': '824', 'Evento de Término': '' },
    ]
    const r = renovaciones(venc, '2026-09-01', '2027-01-31', undefined, new Date(2026, 11, 22))
    expect(r.map((x) => x.estado)).toEqual(['vencido', 'renueva', 'sinRespuesta'])
  })
  it('plazo en palabras', () => {
    expect([0, 1, -1, 5, -3].map(plazo)).toEqual(['hoy', 'mañana', 'ayer', 'en 5 días', 'hace 3 días'])
  })
})
