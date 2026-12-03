import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import type { Fila } from '../src/datos/hojas'
import { EDIFICIOS } from '../src/edificios'
import { construirUnidades } from '../src/dominio/unidades'
import { construirBodegas, construirEstacionamientos } from '../src/dominio/subterraneo'
import { generarStackingPdf } from '../src/stacking/pdf'
import { DRIVE, enlaceDrive, leerCarpetas, urlDrive } from '../src/drive'

describe('link a la carpeta de Drive', () => {
  const { bod, depto } = leerCarpetas('tipo,numero,folder_id\nbod,1,id-1\nbod,3-A,id-3A\nbod,5,id-5\ndepto,106B,id-106B')
  it('"1-A" no cae en la bodega 1', () => expect(enlaceDrive(bod, '1-A')).toBeUndefined())
  it('"3-A" usa su propia carpeta', () => expect(enlaceDrive(bod, '3-A')).toBe(urlDrive('id-3A')))
  it('"05" usa la de la 5', () => expect(enlaceDrive(bod, '05')).toBe(urlDrive('id-5')))
  it('"106 B" del Rent Roll encuentra "106B"', () => expect(enlaceDrive(depto, ' 106 B ')).toBe(urlDrive('id-106B')))
})

// En la app las carga el plano desde el sitio publicado; aquí, desde los mismos CSV del repo.
for (const id of ['irr', 'ech', 'tm']) DRIVE[id] = leerCarpetas(readFileSync(new URL(`../../data/drive-folders-${id}.csv`, import.meta.url), 'utf8'))

const leer = (f: string) => Papa.parse<Fila>(readFileSync(new URL(`./datos/${f}`, import.meta.url), 'utf8').trim(), { header: true, skipEmptyLines: true }).data
const pdf = (id: string, conLinks: boolean) => {
  const e = EDIFICIOS.find((x) => x.id === id)!
  return generarStackingPdf({ edificio: e, unidades: construirUnidades(leer(`${id}_estatus.csv`), {}), estac: construirEstacionamientos(leer(`${id}_est.csv`)), bodegas: construirBodegas(leer(`${id}_bod.csv`)), conLinks })
}
const links = (texto: string) => (texto.match(/\/URI \(/g) ?? []).length

describe.each(['irr', 'ech', 'tm'])('stacking en PDF · %s', (id) => {
  it('edificio y subterráneo en dos páginas A3', () => {
    const doc = pdf(id, false)
    expect(doc.getNumberOfPages()).toBe(2)
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(420)
  })
  it('los links a Drive aparecen solo si se piden', () => {
    expect(links(pdf(id, false).output())).toBe(0)
    expect(links(pdf(id, true).output())).toBeGreaterThan(id === 'tm' ? 15 : 100) // Tomás Moro: solo las unidades con contrato tienen carpeta
  })
})
