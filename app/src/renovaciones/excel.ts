// Excel de renovaciones: hoja "Detalle" (una fila por contrato que vence, con filtros) y hoja "Resumen" (el cuadro
// estado × tipología de cada mes). La librería se carga recién al descargar.
import type { Cell, Row } from 'write-excel-file/browser'
import { ESTADOS, resumenPorMes, type Renovacion } from './datos'

const ENCABEZADO = { fontWeight: 'bold', color: '#ffffff', backgroundColor: '#44546a', align: 'center' } as const
const PESOS = '"$"#,##0'

export async function descargarExcel(filas: Renovacion[], nombreArchivo: string) {
  const { default: escribir } = await import('write-excel-file/browser')

  const detalle: Row[] = [
    ['Vence', 'Días', 'Depto.', 'Tipología', 'Titular', 'Canon arriendo', 'Estado'].map((value) => ({ value, ...ENCABEZADO })),
    ...filas.map((r): Row => [
      // La librería escribe la fecha en UTC: medianoche UTC para que Excel no le sume las horas del desfase.
      { value: new Date(Date.UTC(r.fecha.getFullYear(), r.fecha.getMonth(), r.fecha.getDate())), format: 'dd/mm/yyyy' },
      r.dias,
      r.depto,
      r.tipologia,
      r.titular,
      r.renta === null ? null : { value: r.renta, format: PESOS },
      r.estado === 'otro' ? r.evento : ESTADOS[r.estado].nombre,
    ]),
  ]

  const { tipos, meses } = resumenPorMes(filas)
  const ancho = tipos.length + 2
  const resumen: Row[] = []
  for (const m of meses) {
    const titulo = m.etiqueta[0].toUpperCase() + m.etiqueta.slice(1)
    resumen.push([{ value: titulo, fontWeight: 'bold', columnSpan: ancho }, ...Array<Cell>(ancho - 1).fill(null)])
    resumen.push(['', ...tipos, 'Total'].map((value) => ({ value, ...ENCABEZADO })))
    for (const f of m.filas) {
      const total = f.nombre === 'Total'
      const negrita = total ? ({ fontWeight: 'bold', backgroundColor: '#f1f5f9' } as const) : {}
      resumen.push([{ value: f.nombre, ...negrita }, ...[...f.n, f.total].map((value) => ({ value, align: 'center', ...negrita }) as const)])
    }
    resumen.push([null])
  }

  await escribir([
    { sheet: 'Detalle', data: detalle, stickyRowsCount: 1, autoFilter: { from: { row: 1, column: 1 }, to: { row: detalle.length, column: 7 } }, columns: [12, 7, 9, 11, 32, 15, 20].map((width) => ({ width })) },
    { sheet: 'Resumen', data: resumen, columns: [16, ...tipos.map(() => 10), 10].map((width) => ({ width })) },
  ], { fontFamily: 'Calibri', fontSize: 11 }).toFile(nombreArchivo)
}
