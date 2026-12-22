import { describe, expect, it } from 'vitest'
import { atajosDias, estadoDe, plazo, renovaciones, respuestasManuales } from '../src/renovaciones/datos'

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
    const r = renovaciones(venc, '2026-12-01', '2027-01-31', new Map(), hoy)
    expect(r.map((x) => x.depto)).toEqual(['502', '301'])
    expect(r.map((x) => x.dias)).toEqual([9, 24])
    expect(r.map((x) => x.estado)).toEqual(['sinRespuesta', 'renueva'])
    expect(renovaciones(venc, '2026-11-01', '2026-11-30', new Map(), hoy)[0].estado).toBe('noRenueva')
  })
  it('el evento real manda; sin evento, la respuesta manual', () => {
    expect(estadoDe('R (CU)', 'No renueva')).toBe('renueva')
    expect(estadoDe('SA')).toBe('salida')
    expect(estadoDe('', 'Renueva')).toBe('vaARenovar')
    expect(estadoDe('-', 'No contesta')).toBe('noContesta')
    expect(estadoDe('', 'No renueva')).toBe('noVaARenovar')
    expect(estadoDe('', '')).toBe('sinRespuesta')
    const con = [
      { 'Depto.': '502', 'Estado de renovación': 'No contesta' },
      { 'Depto.': '210', 'Estado de renovación': 'Renueva' },
    ]
    const r = renovaciones(venc, '2026-12-01', '2027-03-31', respuestasManuales(con), hoy)
    expect(r.map((x) => x.estado)).toEqual(['noContesta', 'renueva', 'vaARenovar'])
    expect(respuestasManuales([{ 'Depto.': '502' }]).size).toBe(0)
  })
  it('plazo en palabras', () => {
    expect([0, 1, -1, 5, -3].map(plazo)).toEqual(['hoy', 'mañana', 'ayer', 'en 5 días', 'hace 3 días'])
  })
})
