// Excel de morosidad: la misma tabla de la vista (por cliente y mes de vencimiento: cupón, servicios, interés y total).
// Estilo de hoja de detalle del equipo: banda #2E3338 con título, Roboto 9, encabezado oscuro, sin cuadrícula.
// Total de cada cliente y fila de totales con fórmulas. La librería se carga recién al descargar.
import type { Cell, CellObject, Row, Sheet } from 'write-excel-file/browser'
import type { Morosidad } from './datos'

const BANDA = '#2E3338', TEXTO = '#2D3334', ETIQUETA = '#40494A', DETALLE = '#5C696B'
const MONTO = '#,##0;(#,##0);-', FECHA = 'dd-mm-yyyy'
const PARTES = [['cupon', 'Cupón'], ['servicios', 'Servicios'], ['interes', 'Interés'], ['total', 'Total']] as const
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
  const ultima = primera + grupos.length * 4 - 1
  const ultimaMes = primera + m.meses.length * 4 - 1
  const banda = (value?: string): CellObject => ({ value, backgroundColor: BANDA, height: ALTO })
  const enc = (value: string, align: 'left' | 'center' | 'right' = 'right', columnSpan?: number): CellObject =>
    ({ value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: BANDA, align, alignVertical: 'center', height: ALTO, columnSpan })
  const bandaFila = (): Row => Array.from({ length: ultima + 1 }, () => banda())

  const filas: Row[] = [
    bandaFila(),
    [banda(), { ...banda(`Morosidad (CLP) | ${edificio}`), fontSize: 11, fontWeight: 'bold', textColor: '#FFFFFF' }, ...Array.from({ length: ultima - 1 }, () => banda())],
    bandaFila(),
    [null],
    // Fila 5: meses (cada uno sobre sus 4 columnas). Fila 6: nombres de columna.
    [null, ...FIJAS.map(() => enc('')), ...grupos.flatMap((g) => [enc(g, 'center', 4), null, null, null])],
    [null, ...FIJAS.map((f, i) => enc(f, i === 0 ? 'center' : 'left')), ...grupos.flatMap(() => PARTES.map(([, n]) => enc(n)))],
  ]
  const desde = filas.length + 1 // primera fila de datos (1 = fila 1 de Excel)
  m.clientes.forEach((c, i) => {
    const r = desde + i, t = terminos.get(c.folio)
    const monto = (v: number): CellObject => ({ type: Number, value: v, format: MONTO, textColor: DETALLE, height: ALTO })
    // Total del cliente: suma de las columnas de meses con el mismo nombre (fila 6).
    const total = ([, n]: (typeof PARTES)[number]): CellObject => ({
      type: 'Formula', value: `SUMIF($${letra(primera)}$6:$${letra(ultimaMes)}$6,"${n}",$${letra(primera)}${r}:$${letra(ultimaMes)}${r})`,
      format: MONTO, textColor: TEXTO, fontWeight: n === 'Total' ? 'bold' : undefined, height: ALTO,
    })
    filas.push([
      null,
      /^\d+$/.test(c.depto) ? { type: Number, value: Number(c.depto), textColor: ETIQUETA, align: 'center', height: ALTO } : { value: c.depto, textColor: ETIQUETA, align: 'center', height: ALTO },
      { value: c.titular, textColor: DETALLE, height: ALTO },
      { value: c.folio, textColor: DETALLE, height: ALTO },
      fecha(t?.estimado ?? null), fecha(t?.real ?? null),
      { value: c.incobrable ? 'Sí' : undefined, textColor: DETALLE, height: ALTO },
      ...c.meses.flatMap((d) => PARTES.map(([k]) => monto(d[k]))),
      ...PARTES.map(total),
    ])
  })
  const hasta = desde + m.clientes.length - 1
  const pie = (extra: object = {}) =>
    ({ fontWeight: 'bold', textColor: TEXTO, topBorderStyle: 'thin', topBorderColor: ETIQUETA, height: ALTO, ...extra }) as CellObject
  filas.push([
    null, pie({ value: 'Total', align: 'center' }), pie({ value: `${m.clientes.length} ${m.clientes.length === 1 ? 'cliente' : 'clientes'}` }),
    ...Array.from({ length: FIJAS.length - 2 }, () => pie()),
    ...Array.from({ length: ultima - primera + 1 }, (_, j) => pie({ type: 'Formula', value: `SUM(${letra(primera + j)}${desde}:${letra(primera + j)}${hasta})`, format: MONTO })),
  ])

  const anchos = [2, 8, 30, 12, 14, 14, 10, ...Array.from({ length: ultima - primera + 1 }, () => 12)]
  const hoja: Sheet<Blob> = { sheet: 'Morosidad', data: filas, columns: anchos.map((width) => ({ width })),
    stickyRowsCount: 6, stickyColumnsCount: 2, showGridLines: false }
  await escribir([hoja], { fontFamily: 'Roboto', fontSize: 9 }).toFile(nombreArchivo)
}
