// Excel de morosidad: la misma tabla de la vista (por cliente y mes de vencimiento: canon, servicios, canon + servicios, interés y total;
// en el total del cliente, además, meses adeudados y total / mes).
// Estilo de hoja de detalle del equipo: banda #2E3338 con título, Roboto 9, encabezado oscuro, sin cuadrícula.
// Total de cada cliente y fila de totales con fórmulas. La librería se carga recién al descargar.
import type { Cell, CellObject, Row, Sheet } from 'write-excel-file/browser'
import type { Desglose, Morosidad } from './datos'

const BANDA = '#2E3338', TEXTO = '#2D3334', ETIQUETA = '#40494A', DETALLE = '#5C696B'
const MONTO = '#,##0;(#,##0);-', FECHA = 'dd-mm-yyyy'
const PARTES = [
  ['Canon', (d: Desglose) => d.cupon], ['Servicios', (d: Desglose) => d.servicios],
  ['Canon + servicios', (d: Desglose) => d.cupon + d.servicios], ['Interés', (d: Desglose) => d.interes], ['Total', (d: Desglose) => d.total],
] as const
const N = PARTES.length
const FIJAS = ['Unidad', 'Titular', 'Folio', 'Término estimado', 'Término real', 'Incobrable'] // desde la columna B
const ALTO = 15

// Índice 0 = columna A.
const letra = (i: number): string => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
const fecha = (d: Date | null): Cell => (d ? { type: Date, value: new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), format: FECHA, textColor: DETALLE, align: 'right', height: ALTO } : null)

export async function descargarMorosidad(m: Morosidad, { edificio, terminos }: {
  edificio: string; terminos: Map<string, { estimado: Date | null; real: Date | null }>
}, nombreArchivo: string) {
  const { default: escribir } = await import('write-excel-file/browser')
  const primera = 1 + FIJAS.length // índice de la primera columna de meses
  const grupos = [...m.meses.map((x) => x.etiqueta), 'Total']
  const ultimaMes = primera + m.meses.length * N - 1
  const colTotal = ultimaMes + N, colMeses = colTotal + 1, colPromedio = colMeses + 1 // columnas del total del cliente
  const ultima = colPromedio
  const banda = (value?: string): CellObject => ({ value, backgroundColor: BANDA, height: ALTO })
  const enc = (value: string, align: 'left' | 'center' | 'right' = 'right', columnSpan?: number): CellObject =>
    ({ value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: BANDA, align, alignVertical: 'center', height: ALTO, columnSpan })
  const bandaFila = (): Row => Array.from({ length: ultima + 1 }, () => banda())

  const filas: Row[] = [
    bandaFila(),
    [banda(), { ...banda(`Morosidad (CLP) | ${edificio}`), fontSize: 11, fontWeight: 'bold', textColor: '#FFFFFF' }, ...Array.from({ length: ultima - 1 }, () => banda())],
    bandaFila(),
    [null],
    // Fila 5: meses (cada uno sobre sus columnas) y Total. Fila 6: nombres de columna.
    [null, ...FIJAS.map(() => enc('')), ...m.meses.flatMap((x) => [enc(x.etiqueta, 'center', N), ...Array<null>(N - 1).fill(null)]), enc('Total', 'center', N + 2), ...Array<null>(N + 1).fill(null)],
    [null, ...FIJAS.map((f, i) => enc(f, i === 0 ? 'center' : 'left')), ...grupos.flatMap(() => PARTES.map(([n]) => enc(n))), enc('Meses adeudados'), enc('Total / mes')],
  ]
  const desde = filas.length + 1 // primera fila de datos (1 = fila 1 de Excel)
  m.clientes.forEach((c, i) => {
    const r = desde + i, t = terminos.get(c.folio)
    const monto = (v: number, n: string): CellObject => ({ type: Number, value: v, format: MONTO, textColor: DETALLE, fontWeight: n === 'Canon + servicios' ? 'bold' : undefined, height: ALTO })
    // Total del cliente: suma de las columnas de meses con el mismo nombre (fila 6).
    const total = ([n]: (typeof PARTES)[number]): CellObject => ({
      type: 'Formula', value: `SUMIF($${letra(primera)}$6:$${letra(ultimaMes)}$6,"${n}",$${letra(primera)}${r}:$${letra(ultimaMes)}${r})`,
      format: MONTO, textColor: TEXTO, fontWeight: n === 'Total' || n === 'Canon + servicios' ? 'bold' : undefined, height: ALTO,
    })
    filas.push([
      null,
      /^\d+$/.test(c.depto) ? { type: Number, value: Number(c.depto), textColor: ETIQUETA, align: 'center', height: ALTO } : { value: c.depto, textColor: ETIQUETA, align: 'center', height: ALTO },
      { value: c.titular, textColor: DETALLE, height: ALTO },
      { value: c.folio, textColor: DETALLE, height: ALTO },
      fecha(t?.estimado ?? null), fecha(t?.real ?? null),
      { value: c.incobrable ? 'Sí' : undefined, textColor: DETALLE, height: ALTO },
      ...c.meses.flatMap((d) => PARTES.map(([n, valor]) => monto(valor(d), n))),
      ...PARTES.map(total),
      // Meses con total mayor a cero (misma regla que la vista) y total / meses.
      { type: 'Formula', value: `COUNTIFS($${letra(primera)}$6:$${letra(ultimaMes)}$6,"Total",$${letra(primera)}${r}:$${letra(ultimaMes)}${r},">0")`, format: '0', textColor: TEXTO, height: ALTO },
      { type: 'Formula', value: `IF(${letra(colMeses)}${r}=0,0,${letra(colTotal)}${r}/${letra(colMeses)}${r})`, format: MONTO, textColor: DETALLE, height: ALTO },
    ])
  })
  const hasta = desde + m.clientes.length - 1
  const pie = (extra: object = {}) =>
    ({ fontWeight: 'bold', textColor: TEXTO, topBorderStyle: 'thin', topBorderColor: ETIQUETA, height: ALTO, ...extra }) as CellObject
  filas.push([
    null, pie({ value: 'Total', align: 'center' }), pie({ value: `${m.clientes.length} ${m.clientes.length === 1 ? 'cliente' : 'clientes'}` }),
    ...Array.from({ length: FIJAS.length - 2 }, () => pie()),
    ...Array.from({ length: colMeses - primera + 1 }, (_, j) => pie({ type: 'Formula', value: `SUM(${letra(primera + j)}${desde}:${letra(primera + j)}${hasta})`, format: primera + j === colMeses ? '0' : MONTO })),
    pie({ type: 'Formula', value: `IF(${letra(colMeses)}${hasta + 1}=0,0,${letra(colTotal)}${hasta + 1}/${letra(colMeses)}${hasta + 1})`, format: MONTO }),
  ])

  const anchos = [2, 8, 30, 12, 14, 14, 10, ...Array.from({ length: ultima - primera + 1 }, () => 12)]
  const hoja: Sheet<Blob> = { sheet: 'Morosidad', data: filas, columns: anchos.map((width) => ({ width })),
    stickyRowsCount: 6, stickyColumnsCount: 2, showGridLines: false }
  await escribir([hoja], { fontFamily: 'Roboto', fontSize: 9 }).toFile(nombreArchivo)
}
