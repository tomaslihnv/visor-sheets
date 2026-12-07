import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { leerContratos } from '../src/datos/hojas'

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
