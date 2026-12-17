import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { categoriaOcupacion, composicionHogar, edadPorTipologia, indicadores, ocupacionResidentes, sexoResidentes, stockPorTipologia } from '../src/caracterizacion/datos'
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
    expect(indicadores(ea, c, [2, 4, null]).personasPorHogar).toBe(1.5)
    expect(indicadores(ea, c, [2, 4, null]).salarioArriendo).toBe(3)
  })

  it('stock por tipología con velocidad desde el inicio de arriendo', () => {
    const s = stockPorTipologia(ea, 'ech', new Date(2024, 11, 15)) // dic-23 a dic-24: 13 meses
    expect(s.meses).toBe(13)
    expect(s.total.stock).toBe(ea.filter((f) => f['Tipo'].trim()).length)
    expect(s.total.firmas).toBe(ea.filter((f) => f['Tipo'].trim() && f['Estatus'].trim() === '1').length)
    expect(s.total.velocidad).toBeCloseTo(s.total.firmas / 13)
  })
})

it('separa contratos con 1 y con 2+ estacionamientos', () => {
  const fila = (estac: string): Fila => ({ Destino: '-', Estatus: '1', 'Estac. ': estac })
  const k = indicadores([fila(' 1'), fila(' 2'), fila(' -'), fila(' 1')], [], [])
  expect([k.pctEstac1, k.pctEstac2, k.estacPorDepto]).toEqual([50, 25, 1])
})
