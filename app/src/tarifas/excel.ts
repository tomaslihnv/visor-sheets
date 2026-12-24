// Excel de seguimiento de tarifas por unidad: la misma tabla de la vista, en el orden en que se ve.
// Estilo de hoja de detalle del equipo (banda #2E3338 con título, Roboto 9, encabezado oscuro, sin cuadrícula).
// Valores inferidos en cursiva. La variación es fórmula. La librería se carga recién al descargar.
import type { CellObject, Row, Sheet } from 'write-excel-file/browser'
import type { FilaUnidad, Tipo } from './datos'
import { etiquetaMesLarga, sumarMeses, type ClaveMes } from '../datos/fechas'

const BANDA = '#2E3338', ETIQUETA = '#40494A', DETALLE = '#5C696B'
const ALTO = 15

export async function descargarTarifas(filas: FilaUnidad[], { edificio, tipo, mes, titulo }: { edificio: string; tipo: Tipo; mes: ClaveMes; titulo: string }, nombreArchivo: string) {
  const { default: escribir } = await import('write-excel-file/browser')
  const dep = tipo === 'dep', unidad = dep ? 'UF/m²' : 'UF/mes', formato = dep ? '#,##0.000' : '#,##0.00'
  const encabezados = ['Unidad', ...(dep ? ['Tipología', 'm² útil'] : []),
    `${dep ? 'Sin descuento' : 'Renta'} ${etiquetaMesLarga(mes)} (${unidad})`, `${dep ? 'Sin descuento' : 'Renta'} ${etiquetaMesLarga(sumarMeses(mes, -12))} (${unidad})`, 'Variación (%)', ...(dep ? [`Efectiva ${etiquetaMesLarga(mes)} (${unidad})`] : [])]
  const ancho = encabezados.length + 1 // con la columna A de margen
  const banda = (value?: string): CellObject => ({ value, backgroundColor: BANDA, height: ALTO })
  const enc = (value: string, i: number): CellObject =>
    ({ value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: BANDA, align: i === 0 ? 'center' : 'right', alignVertical: 'center', height: ALTO, wrap: true })
  const valor = (v: number | null, cursiva = false, fmt = formato): CellObject =>
    (v === null ? { value: 'Vacante', textColor: DETALLE, align: 'right', height: ALTO } : { type: Number, value: v, format: fmt, textColor: DETALLE, fontStyle: cursiva ? 'italic' : undefined, height: ALTO })

  // Columnas de renta actual y anterior (letras), para la fórmula de variación.
  const colActual = String.fromCharCode(66 + (dep ? 3 : 1)), colAnterior = String.fromCharCode(66 + (dep ? 4 : 2))
  const datos: Row[] = [
    Array.from({ length: ancho }, () => banda()),
    [banda(), { ...banda(`Tarifas (${unidad}) | ${edificio} · ${titulo}`), fontSize: 11, fontWeight: 'bold', textColor: '#FFFFFF' }, ...Array.from({ length: ancho - 2 }, () => banda())],
    Array.from({ length: ancho }, () => banda()),
    [null],
    [null, ...encabezados.map(enc)],
    ...filas.map((f, i): Row => {
      const r = 6 + i
      return [
        null,
        /^\d+$/.test(f.unidad) ? { type: Number, value: Number(f.unidad), textColor: ETIQUETA, align: 'center', height: ALTO } : { value: f.unidad, textColor: ETIQUETA, align: 'center', height: ALTO },
        ...(dep ? [{ value: f.tipologia, textColor: DETALLE, align: 'right', height: ALTO } as CellObject, valor(f.m2, false, '#,##0.0')] : []),
        valor(f.actual, f.actualInferido), valor(f.anterior, f.anteriorInferido),
        { type: 'Formula', value: `IF(AND(ISNUMBER(${colActual}${r}),ISNUMBER(${colAnterior}${r}),${colAnterior}${r}<>0),${colActual}${r}/${colAnterior}${r}-1,"")`, format: '0.00%', textColor: DETALLE, height: ALTO },
        ...(dep ? [valor(f.efectiva, f.actualInferido)] : []),
      ]
    }),
  ]
  const hoja: Sheet<Blob> = { sheet: 'Tarifas', data: datos, columns: [2, 10, ...(dep ? [12, 10] : []), 16, 16, 12, ...(dep ? [16] : [])].map((width) => ({ width })),
    stickyRowsCount: 5, stickyColumnsCount: 2, showGridLines: false }
  await escribir([hoja], { fontFamily: 'Roboto', fontSize: 9 }).toFile(nombreArchivo)
}
