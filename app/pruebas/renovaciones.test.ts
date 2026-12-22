import { describe, expect, it } from 'vitest'
import { atajosDias, buscadorContratos, estadoDe, plazo, renovaciones, resumenPorMes } from '../src/renovaciones/datos'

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
    expect(nov).toEqual({ 'No contesta': [0, 0, 0], 'No renueva': [1, 0, 1], Renueva: [0, 0, 0], 'Sin gestión': [0, 0, 0], Total: [1, 0, 1] })
    expect(meses[2].filas.find((f) => f.nombre === 'Renueva')).toEqual({ nombre: 'Renueva', n: [0, 1], total: 1 })
  })
  it('plazo en palabras', () => {
    expect([0, 1, -1, 5, -3].map(plazo)).toEqual(['hoy', 'mañana', 'ayer', 'en 5 días', 'hace 3 días'])
  })
})
