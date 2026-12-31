import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { bodegaPorTipo, estacPorTipo, categoriaOcupacion, codigoPais, nacionalidades, composicionHogar, edadPorTipologia, indicadores, ocupacionResidentes, personasPorTipo, salarioArriendoPorTipo, sexoResidentes, stockPorTipologia } from '../src/caracterizacion/datos'
import type { Fila } from '../src/datos/hojas'

const ea = Papa.parse<Fila>(readFileSync(new URL('./datos/ech_estatus.csv', import.meta.url), 'utf8').trim(), { header: true, skipEmptyLines: true }).data
const vigentes = ea.filter((f) => f['Destino'].trim() === '-' && f['Estatus'].trim() === '1')

describe('caracterización', () => {
  it('composición, sexo y edad cuentan solo contratos vigentes', () => {
    expect(composicionHogar(ea).reduce((s, b) => s + b.n, 0)).toBe(vigentes.filter((f) => f['Descripción'].trim()).length)
    expect(sexoResidentes(ea).reduce((s, b) => s + b.n, 0)).toBe(vigentes.filter((f) => f['Sexo'].trim()).length)
    const e = edadPorTipologia(ea)
    const total = e.filas.reduce((s, f) => s + e.tipos.reduce((a, t) => a + (f[t] as number), 0), 0)
    expect(total).toBe(vigentes.filter((f) => parseInt(f['Edad']) >= 20).length)
  })

  it('agrupa ocupaciones y suma estudiantes desde Estatus', () => {
    expect(categoriaOcupacion('Ingeniera Civil')).toBe('Ingeniería y Tecnología')
    expect(categoriaOcupacion('Médico')).toBe('Salud')
    expect(categoriaOcupacion('Dueño de casa')).toBe('Empresarios e Independientes')
    expect(categoriaOcupacion('Astronauta')).toBe('Otros')
    expect(categoriaOcupacion('Jubilada')).toBe('Jubilados')
    expect(categoriaOcupacion('Estudiante de Derecho')).toBe('Estudiantes')
    const c: Fila[] = [
      { 'Actividad Laboral': 'Abogado', Estatus: 'Trabajador', 'Habitantes (n°)': '2' },
      { 'Actividad Laboral': 'Profesora', Estatus: 'Estudiante', 'Habitantes (n°)': '1' },
    ]
    expect(ocupacionResidentes(c).map((b) => [b.nombre, b.n])).toEqual([['Legal', 1], ['Educación', 1], ['Estudiantes', 1]])
    expect(ocupacionResidentes([...c, { 'Actividad Laboral': 'Astronauta' }]).map((b) => b.pct)).toEqual([33, 33, 33]) // 'Otros' fuera del 100%
    expect(indicadores(ea, c, [2, 4, null]).personasPorHogar).toBe(1.5)
    expect(indicadores(ea, c, [2, 4, null]).salarioArriendo).toBe(3)
  })

  it('stock por tipología con velocidad desde el inicio de arriendo', () => {
    const sal: Fila[] = [{ Fecha: '31/10/2024', 'Depto.': ea[0]['Unidad'] }, { Fecha: '31/01/2025', 'Depto.': ea[1]['Unidad'] }] // la 2ª es futura
    const s = stockPorTipologia(ea, sal, 'ech', new Date(2024, 11, 15)) // dic-23 a dic-24: 13 meses
    const vig = ea.filter((f) => f['Tipo'].trim() && f['Estatus'].trim() === '1').length
    expect(s.meses).toBe(13)
    expect(s.total.stock).toBe(ea.filter((f) => f['Tipo'].trim()).length)
    expect(s.total.vigentes).toBe(vig)
    expect(s.total.firmas).toBe(vig + 1) // brutas: vigentes + la salida ya ocurrida
    expect(s.total.velocidad).toBeCloseTo((vig + 1) / 13)
  })
})

it('separa contratos con 1 y con 2+ estacionamientos', () => {
  const fila = (estac: string): Fila => ({ Destino: '-', Estatus: '1', 'Estac. ': estac })
  const k = indicadores([fila(' 1'), fila(' 2'), fila(' -'), fila(' 1')], [], [])
  expect([k.pctEstac0, k.pctEstac1, k.pctEstac2, k.estacPorDepto]).toEqual([25, 50, 25, 1])
})

it('mediana de salario/arriendo por tipología, estudios primero', () => {
  const u = (tipo: string, salarioArriendo: number | null) => ({ tipo, salarioArriendo })
  expect(salarioArriendoPorTipo([u('2D-2B', 5), u('1D-1B', 3), u('S', 2), u('1D-1B', 4), u('S', 6), u('S', 3), u('2D-2B', null)]))
    .toEqual([
      { tipo: 'S', promedio: 3.7, mediana: 3 }, { tipo: '1D-1B', promedio: 3.5, mediana: 3.5 }, { tipo: '2D-2B', promedio: 5, mediana: 5 },
      { tipo: 'Total edificio', promedio: 3.8, mediana: 3.5 },
    ])
})

it('personas por hogar por tipología, cruzando Depto. con Estatus actual', () => {
  const ea: Fila[] = [{ Unidad: '101', Tipo: '1D-1B' }, { Unidad: '102', Tipo: 'S' }, { Unidad: '904B', Tipo: '2D-2B' }]
  const c: Fila[] = [
    { 'Depto.': '101', 'Habitantes (n°)': '1' }, { 'Depto.': '101', 'Habitantes (n°)': '2' },
    { 'Depto.': '102', 'Habitantes (n°)': '1' }, { 'Depto.': '904b', 'Habitantes (n°)': '3' }, { 'Depto.': '999', 'Habitantes (n°)': '4' },
  ]
  expect(personasPorTipo(c, ea)).toEqual([
    { tipo: 'S', promedio: 1, mediana: 1 }, { tipo: '1D-1B', promedio: 1.5, mediana: 1.5 }, { tipo: '2D-2B', promedio: 3, mediana: 3 },
    { tipo: 'Total edificio', promedio: 2.2, mediana: 2 },
  ])
})

it('nacionalidades con su código de país', () => {
  expect(['CHILE', 'Perú', 'PERU', 'Haiti', 'INGLATERRA', 'RUSIA', 'Venezuela', 'ALEMANIA', 'Brasil', 'Ruso/a', 'Chilena', 'ALEMANA', 'francesa', 'Marte'].map(codigoPais)).toEqual(['CL', 'PE', 'PE', 'HT', 'GB', 'RU', 'VE', 'DE', 'BR', 'RU', 'CL', 'DE', 'FR', null])
  const f = (n: string): Fila => ({ Destino: '-', Estatus: '1', Nacionalidad: n })
  expect(nacionalidades([f('CHILE'), f('Chile'), f('PERU'), f('-')]).map((p) => [p.pais, p.codigo, p.n, p.pct])).toEqual([['Chile', 'CL', 2, 50], ['Perú', 'PE', 1, 25]])
})

it('% con estacionamiento por tipología', () => {
  const f = (Tipo: string, estac: string): Fila => ({ Destino: '-', Estatus: '1', Tipo, 'Estac. ': estac })
  expect(estacPorTipo([f('1D-1B', ' 1'), f('1D-1B', ' -'), f('S', ' -'), f('2D-2B', ' 2')]).map((t) => [t.tipo, t.con, t.contratos, t.pct]))
    .toEqual([['S', 0, 1, 0], ['1D-1B', 1, 2, 50], ['2D-2B', 1, 1, 100], ['Total edificio', 2, 4, 50]])
})

it('% con bodega por tipología', () => {
  const f = (Tipo: string, bod: string): Fila => ({ Destino: '-', Estatus: '1', Tipo, 'Bod.': bod })
  expect(bodegaPorTipo([f('S', '1'), f('S', '-'), f('1D-1B', '-')]).map((t) => [t.tipo, t.con, t.contratos, t.pct]))
    .toEqual([['S', 1, 2, 50], ['1D-1B', 0, 1, 0], ['Total edificio', 1, 3, 33]])
})

it('ventana de 12 meses para el teléfono', async () => {
  const { ventanaMovil } = await import('../src/ui/movil')
  const hoy = new Date(2026, 11, 18) // dic-26
  expect(ventanaMovil({ desde: '2023-12', hasta: '2026-12' }, hoy)).toEqual({ desde: '2026-01', hasta: '2026-12' })
  expect(ventanaMovil({ desde: '2026-10', hasta: '2029-10' }, hoy)).toEqual({ desde: '2026-10', hasta: '2027-09' })
  expect(ventanaMovil({ desde: '2024-12', hasta: '2027-11' }, hoy)).toEqual({ desde: '2026-06', hasta: '2027-05' })
  expect(ventanaMovil({ desde: '2026-11', hasta: '2026-12' }, hoy)).toEqual({ desde: '2026-11', hasta: '2026-12' })
})

it('firmas brutas = vigentes + salidas: cuadra con Nuevos arriendos reales de Evolución (Irarrázaval)', () => {
  const leer = (n: string) => Papa.parse<Fila>(readFileSync(new URL(`./datos/${n}.csv`, import.meta.url), 'utf8').trim(), { header: true, skipEmptyLines: true }).data
  const ev = leer('irr_evolucion').reduce((s, f) => s + (Number(f['Nuevos arriendos reales']) || 0), 0)
  expect(stockPorTipologia(leer('irr_estatus'), leer('irr_sal'), 'irr', new Date(2026, 11, 31)).total.firmas).toBe(ev)
})
