import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { leerContratos, leerUF } from '../src/datos/hojas'

// El Apps Script entrega la pestaña como matriz (getDisplayValues); el visor la pasa a CSV y usa los mismos lectores.
describe('matriz del Apps Script → filas', () => {
  it('Contratos: títulos arriba, encabezados en la fila 5 y nombres repetidos', () => {
    const matriz = [
      ['', '', ''],
      ['', 'INSITU Irarrázaval', ''],
      ['', '', ''],
      ['', '', ''],
      ['Depto.', 'Nombre', 'Nombre'],
      ['203', 'Ana, "la" Pérez', 'Juan'],
      ['', '', ''],
    ]
    expect(leerContratos(Papa.unparse(matriz))).toEqual([{ 'Depto.': '203', Nombre: 'Ana, "la" Pérez', 'Nombre (2)': 'Juan' }])
  })
})

describe('leerUF', () => {
  it('fecha d/m/aaaa a dd-mm-aaaa (como mindicador) y valor tal cual; sin encabezado', () => {
    const f = leerUF('30/10/2025,"39.500,10"\n1/11/2025,"39.520,50"\n,\n')
    expect(f).toEqual([{ fecha: '30-10-2025', valor: '39.500,10' }, { fecha: '01-11-2025', valor: '39.520,50' }])
  })
})
