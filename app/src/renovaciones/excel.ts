// Excel de cierre de renovaciones, con la estructura de la planilla "Cierres Semanales Renovaciones" del equipo:
// lo que sale de PopEstate (vía el Rent Roll) viene lleno; el resto (canon y GGCC nuevos si aún no renueva, semana,
// fecha de comité) queda en blanco, con sus fórmulas y listas, para completarlo a mano. Las hojas por edificio de la
// planilla original no van (traen datos personales): la superficie se escribe como valor.
// Las librerías se cargan recién al descargar.
import type { Cell, CellObject, Row, Sheet } from 'write-excel-file/browser'
import type { DataValidationSheetOptions } from '@onparallel/write-excel-file-data-validation'
import type { Renovacion } from './datos'

const HOJA = 'Cierres Semanales Renovaciones'
const REF = `'${HOJA}'!`
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const PROYECTOS = ['Irarrázaval', 'Echaurren', 'Tomás Moro']
const RESPUESTAS = ['Renueva', 'No renueva', 'Sin respuesta']
const FILAS_EXTRA = 20 // filas vacías (con fórmulas y listas) para agregar a mano

const AZUL = '#0000ff', OSCURO = '#1f3864', ENCABEZADO = '#2f5496', CALCULO = '#f6f8f9'
const PESOS = '"$"#,##0', UF = '#,##0.00\\ "UF"', PCT = '0.0%'
const borde = { borderStyle: 'thin', borderColor: '#bfbfbf' } as const
const titulo = (value: string, columnas: number): Cell[] =>
  [{ value, fontWeight: 'bold', fontSize: 12, textColor: '#ffffff', backgroundColor: OSCURO }, ...Array.from({ length: columnas - 1 }, (): Cell => ({ value: '', backgroundColor: OSCURO }))]
const encabezados = (nombres: string[]): CellObject[] =>
  nombres.map((value) => ({ value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: ENCABEZADO, align: 'center', alignVertical: 'center', wrap: true, ...borde }))
const formula = (value: string, format?: string, negrita = false): Cell => ({ type: 'Formula', value, format, backgroundColor: CALCULO, fontWeight: negrita ? 'bold' : undefined, ...borde })
// Las fórmulas van sin "=": la librería lo agrega.
// Una celda vacía con formato necesita su tipo (si no, la librería no sabe aplicar el formato).
const dato = (value: string | number | null, format?: string, align?: 'center'): Cell =>
  value === null && format ? { type: Number, format, align, textColor: AZUL, ...borde } : { value: value ?? '', format, align, textColor: AZUL, ...borde }

// La planilla usa "Estudio, 1D1B, 2D2B"; el Rent Roll, "S, 1D-1B, 2D-2B".
const tipologia = (t: string) => (t === 'S' ? 'Estudio' : t.replace(/-/g, ''))
// Lo que va en la lista "Renueva": el resultado real si ya pasó; si no, lo que dijo el residente.
const respuesta = (r: Renovacion) =>
  r.estado === 'renueva' || r.estado === 'vaARenovar' ? 'Renueva'
    : r.estado === 'noRenueva' || r.estado === 'noVaARenovar' || r.estado === 'salida' ? 'No renueva'
      : r.estado === 'noContesta' ? 'Sin respuesta' : ''

export async function descargarCierre(filas: Renovacion[], { proyecto, superficie, uf }: { proyecto: string; superficie: Map<string, number>; uf: number | null }, nombreArchivo: string) {
  const [{ default: escribir }, { default: listas }] = await Promise.all([import('write-excel-file/browser'), import('@onparallel/write-excel-file-data-validation')])
  const ultima = 4 + filas.length + FILAS_EXTRA // última fila de datos de la hoja principal

  // ── Hoja principal ─────────────────────────────────────────────────────────────────────────────────────────────
  const fila = (r: Renovacion | null, n: number): Row => [
    dato(r ? MESES[r.fecha.getMonth()] : null, undefined, 'center'),
    dato(r ? (/^\d+$/.test(r.depto) ? +r.depto : r.depto) : null, undefined, 'center'),
    dato(r ? proyecto : null, undefined, 'center'),
    dato(r ? tipologia(r.tipologia) : null, undefined, 'center'),
    dato(r ? respuesta(r) || null : null, undefined, 'center'),
    dato(r?.renta ?? null, PESOS),
    formula(`IF(F${n}="","",F${n}/$F$2)`, UF),
    dato(r?.rentaNueva ?? null, PESOS),
    formula(`IF(OR(H${n}="",K${n}=""),"",H${n}/$F$2/K${n})`, '0.00'),
    formula(`IF(OR(F${n}="",H${n}=""),"",H${n}/F${n}-1)`, PCT),
    dato(r ? superficie.get(r.depto) ?? null : null, '#,##0.0'),
    dato(r?.ggcc ?? null, PESOS),
    formula(`IF(L${n}="","",L${n}/$F$2)`, UF),
    dato(r?.ggccNueva ?? null, PESOS),
    formula(`IF(N${n}="","",N${n}/$F$2)`, UF),
    formula(`IF(OR(O${n}="",K${n}=""),"",O${n}/K${n})`, '0.00'),
    formula(`IF(OR(L${n}="",N${n}=""),"",N${n}/L${n}-1)`, PCT),
    formula(`IF(OR(F${n}="",H${n}=""),"",IF(AND(L${n}<>"",N${n}<>""),(H${n}+N${n})/(F${n}+L${n})-1,H${n}/F${n}-1))`, PCT, true),
  ]
  const etiqueta = (value: string): Cell => ({ value, fontWeight: 'bold' })
  const editable = { textColor: AZUL, backgroundColor: '#fff2cc', align: 'center' } as const
  const principal: Row[] = [
    titulo('CONDICIONES DE CIERRE · CONTRATOS Y RENOVACIONES SEMANALES', 18),
    [etiqueta('Semana:'), { value: '', ...editable }, etiqueta('Fecha comité:'), { type: Date, format: 'dd-mm-yy', ...editable },
      etiqueta('Valor UF ($):'), { type: Number, value: uf ?? undefined, format: '#,##0', ...editable, backgroundColor: '#ffff00' }],
    [null],
    encabezados(['Mes', 'Unidad', 'Proyecto', 'Tipología', 'Renueva', 'Canon anterior ($)', 'Canon anterior (UF)', 'Canon ($)', 'Canon (UF/m²)',
      'Aumento en canon', 'Superficie (m²)', 'GGCC anterior ($)', 'GGCC anterior (UF)', 'GGCC ($)', 'GGCC (UF)', 'GGCC (UF/m²)', 'Aumento en GGCC',
      'Aumento total (canon + GGCC)']).map((c, i) => (i === 0 ? { ...c, height: 34 } : c)),
    ...filas.map((r, i) => fila(r, 5 + i)),
    ...Array.from({ length: FILAS_EXTRA }, (_, i) => fila(null, 5 + filas.length + i)),
  ]
  const lista = (columna: number, values: string[]) => ({ cellRange: { from: { row: 5, column: columna }, to: { row: ultima, column: columna } }, validation: { type: 'list' as const, values } })
  const tipos = [...new Set(['Estudio', '1D1B', '2D2B', ...filas.map((r) => tipologia(r.tipologia))])].filter(Boolean)

  // ── Resumen Socios ─────────────────────────────────────────────────────────────────────────────────────────────
  const rango = (c: string) => `${REF}${c}5:${c}${ultima}`
  const kpi = (value: string, format: string): Cell => ({ type: 'Formula', value, format, fontWeight: 'bold', textColor: OSCURO })
  const resumen: Row[] = [
    titulo('RENOVACIONES · AUMENTO DE PRECIO', 11),
    [{ type: 'Formula', value: `"Semana: "&${REF}B2&"   ·   Valor UF: $"&FIXED(${REF}F2,0)`, textColor: '#595959' }],
    [null],
    ['Unidades en renovación', 'Aumento promedio canon', 'Aumento promedio total (canon + GGCC)', 'Canon nuevo promedio (UF/m²)', 'Aumento promedio GGCC']
      .map((value): Cell => ({ value, fontWeight: 'bold', textColor: OSCURO, backgroundColor: '#d9e1f2', wrap: true, alignVertical: 'center' })),
    [kpi(`COUNTA(${rango('B')})`, '0'), kpi(`IFERROR(AVERAGE(${rango('J')}),0)`, PCT), kpi(`IFERROR(AVERAGE(${rango('R')}),0)`, PCT),
      kpi(`IFERROR(AVERAGE(${rango('I')}),0)`, '0.00'), kpi(`IFERROR(AVERAGE(${rango('Q')}),0)`, PCT)],
    [null],
    encabezados(['Unidad', 'Proyecto', 'Tipología', 'Estado renovación', 'Canon anterior ($)', 'Canon nuevo ($)', 'Canon anterior (UF/m²)',
      'Canon nuevo (UF/m²)', 'Aumento canon', 'Aumento GGCC', 'Aumento total (canon + GGCC)']),
    // Una fila por fila de la hoja principal (la planilla original usaba FILTER; así funciona en cualquier Excel).
    ...Array.from({ length: ultima - 4 }, (_, i): Row => {
      const n = 5 + i
      const c = (expr: string, format?: string, negrita = false): Cell =>
        ({ type: 'Formula', value: `IF(${REF}$B${n}="","",${expr})`, format, fontWeight: negrita ? 'bold' : undefined })
      return [c(`${REF}B${n}`), c(`${REF}C${n}`), c(`${REF}D${n}`), c(`${REF}E${n}`), c(`${REF}F${n}`, PESOS), c(`${REF}H${n}`, PESOS),
        c(`IFERROR(${REF}G${n}/${REF}K${n},"")`, '0.00'), c(`${REF}I${n}`, '0.00'), c(`${REF}J${n}`, PCT), c(`${REF}Q${n}`, PCT), c(`${REF}R${n}`, PCT, true)]
    }),
  ]

  const hojas: (Sheet<Blob> & DataValidationSheetOptions)[] = [
    { sheet: HOJA, data: principal, stickyRowsCount: 4,
      columns: [13.6, 18.2, 14.3, 21.8, 18.2, 14, 14, 14, 13, 13, 13, 14, 14, 14, 13, 20, 13, 23.6].map((width) => ({ width })),
      dataValidation: [lista(1, MESES), lista(3, PROYECTOS), lista(4, tipos), lista(5, RESPUESTAS)] },
    { sheet: 'Resumen Socios', data: resumen, autoFilter: { from: { row: 7, column: 1 }, to: { row: 7 + ultima - 4, column: 11 } },
      columns: [17.3, 14, 12, 16, 15, 15, 15, 15, 13, 13, 16].map((width) => ({ width })) },
  ]
  await escribir(hojas, { fontFamily: 'Calibri', fontSize: 10, features: [listas] }).toFile(nombreArchivo)
}
