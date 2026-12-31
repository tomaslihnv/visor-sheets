// Pestaña "Caracterización": perfil de los residentes con contrato vigente (mismo contenido del visor anterior).
import { useMemo } from 'react'
import { Bar, BarChart, Cell, LabelList, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { useUnidades } from '../datos/useUnidades'
import { TINTA } from '../dominio/colores'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { Bloque } from '../ui/Esqueleto'
import { ejeX, ejeY, leyendaArriba, nombreLeyenda } from '../ui/graficos'
import { Cuerpo } from '../indicadores/evolucion/Graficos'
import { esMovil } from '../ui/movil'
import { bodegaPorTipo, composicionHogar, edadPorTipologia, estacPorTipo, indicadores, nacionalidades, ocupacionResidentes, personasPorTipo, salarioArriendoPorTipo, salarioPorTipo, sexoResidentes, stockPorTipologia, ordenTipos, type Barra, type EstacTipo, type Nacionalidad, type PorTipo } from './datos'

const GRANATE = '#7c2d3e', SLATE = '#3d5a73', GRIS = '#9fb3c8'
const PALETA_TIPOS = [GRANATE, SLATE, GRIS, '#2d6a4f', '#6d28d9', '#9a3412']
const PALETA_OCUP = [GRANATE, SLATE, GRIS, '#2d6a4f', '#6d28d9', '#9a3412', '#0369a1', '#b45309', '#374151', '#be185d', '#0e7490', '#65a30d', '#57534e', '#a16207']
const COLOR_HOGAR: Record<string, string> = { Individual: SLATE, Pareja: GRIS, Familia: GRANATE, Padres: '#2d6a4f' }
const tooltip = { contentStyle: { fontSize: 13, borderRadius: 8 }, cursor: { fill: '#2d33340a' } }
const coma = (v: number, d = 1) => v.toFixed(d).replace('.', ',')

export function Caracterizacion({ edificio }: { edificio: Edificio }) {
  const { estatus, unidades } = useUnidades(edificio)
  const contratos = useHoja(edificio, 'contratos'), salidas = useHoja(edificio, 'sal')
  const ea = useMemo(() => ('datos' in estatus ? estatus.datos : []), [estatus])
  const filasC = useMemo(() => ('datos' in contratos ? contratos.datos : []), [contratos])
  const est = { cargando: estatus.cargando, error: 'error' in estatus ? estatus.error : undefined }
  const con = { cargando: contratos.cargando, error: 'error' in contratos ? contratos.error : undefined }

  const hogar = useMemo(() => composicionHogar(ea), [ea])
  const ocupacion = useMemo(() => ocupacionResidentes(filasC), [filasC])
  const sexo = useMemo(() => sexoResidentes(ea), [ea])
  const edad = useMemo(() => edadPorTipologia(ea), [ea])
  const stock = useMemo(() => stockPorTipologia(ea, 'datos' in salidas ? salidas.datos : [], edificio.id), [ea, salidas, edificio.id])
  const vigentes = useMemo(() => [...unidades.values()].filter((u) => u.categoria === 'contrato'), [unidades])
  const kpi = useMemo(() => indicadores(ea, filasC, vigentes.map((u) => u.salarioArriendo)), [ea, filasC, vigentes])
  const porTipo = useMemo(() => salarioArriendoPorTipo(vigentes), [vigentes])
  const salarios = useMemo(() => salarioPorTipo(vigentes), [vigentes])
  const estacTipos = useMemo(() => estacPorTipo(ea), [ea])
  const bodTipos = useMemo(() => bodegaPorTipo(ea), [ea])
  const paises = useMemo(() => nacionalidades(ea), [ea])
  const personas = useMemo(() => personasPorTipo(filasC, ea), [filasC, ea])
  const porTipologia = useMemo(() => tablaTipologia(personas, salarios, porTipo, estacTipos, bodTipos), [personas, salarios, porTipo, estacTipos, bodTipos])
  const cargandoPerfil = estatus.cargando || contratos.cargando

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="xl:col-span-3">
      <Tarjeta exportable titulo="Caracterización">
        {cargandoPerfil ? <EsqueletoFranja /> : est.error ? <Mensaje>{est.error}</Mensaje> : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              <Dato etiqueta="Contratos" valor={String(kpi.contratos)} />
              <Dato etiqueta="Personas por hogar" valor={total(personas, (v) => coma(v))} />
              <Dato etiqueta="Salario (MM$)" valor={total(salarios, (v) => coma(v / 1e6, 2))} />
              <Dato etiqueta="Salario / arriendo" valor={total(porTipo, (v) => `${coma(v)}x`)} destacado />
              <Dato etiqueta="Con estacionamiento" valor={pctTotal(estacTipos)} />
              <Dato etiqueta="Con bodega" valor={pctTotal(bodTipos)} />
              <Dato etiqueta="Chilenos" valor={`${kpi.pctChilenos}%`} />
              <Dato etiqueta="Con mascota" valor={kpi.pctMascota !== null ? `${kpi.pctMascota}%` : '—'} />
            </div>
            <LineaNacionalidades paises={paises} />
          </>
        )}
      </Tarjeta>
      </div>

      <Tarjeta exportable titulo="Composición del hogar">
        <Cuerpo {...est} forma="barrasH" vacio={!hogar.length && 'Sin datos de composición en la columna Descripción.'}>
          <BarChart data={hogar} layout="vertical" margin={{ top: 4, right: 64, bottom: 4, left: 8 }}>
            <XAxis type="number" {...ejeX} allowDecimals={false} label={{ value: '# Contratos', position: 'insideBottom', offset: -2, fontSize: 12 }} height={36} />
            <YAxis type="category" dataKey="nombre" {...ejeX} width={90} />
            <Tooltip {...tooltip} formatter={(v) => [`${v} contratos`, '']} />
            <Bar dataKey="n" isAnimationActive={false} radius={[0, 4, 4, 0]}>
              {hogar.map((b, i) => <Cell key={b.nombre} fill={COLOR_HOGAR[b.nombre] ?? PALETA_TIPOS[i % PALETA_TIPOS.length]} />)}
              <LabelList dataKey="n" position="right" style={{ fontSize: 12, fontWeight: 700, fill: TINTA }}
                formatter={(v: unknown) => `${v} (${hogar.find((b) => b.n === v)?.pct ?? 0}%)`} />
            </Bar>
          </BarChart>
        </Cuerpo>
      </Tarjeta>

      <Tarjeta exportable titulo="Ocupación residentes">
        <Cuerpo {...con} forma="dona" vacio={!ocupacion.length && 'Sin datos de ocupación en I. Contratos.'}>
          {dona({ datos: ocupacion, colores: PALETA_OCUP, leyenda: (b) => `${b.nombre} (${b.pct}%)`, minimo: 6 })}
        </Cuerpo>
      </Tarjeta>

      <Tarjeta exportable titulo="Residentes por sexo">
        <Cuerpo {...est} forma="dona" vacio={!sexo.some((b) => b.n) && 'Sin datos en la columna Sexo.'}>
          {dona({ datos: sexo, colores: [SLATE, GRANATE, GRIS], leyenda: (b) => `${b.nombre} (${b.n})`, minimo: 0 })}
        </Cuerpo>
      </Tarjeta>

      <Tarjeta exportable titulo="Residente por grupo etario y tipología">
        <Cuerpo {...est} vacio={!edad.tipos.length && 'Sin contratos vigentes con edad.'}>
          <BarChart data={edad.filas} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
            <XAxis dataKey="rango" {...ejeX} />
            <YAxis {...ejeY('Residentes')} allowDecimals={false} />
            <Tooltip {...tooltip} />
            <Legend {...leyendaArriba} />
            {edad.tipos.map((t, i) => <Bar key={t} dataKey={t} stackId="a" fill={PALETA_TIPOS[i % PALETA_TIPOS.length]} isAnimationActive={false} />)}
          </BarChart>
        </Cuerpo>
      </Tarjeta>


      <Tarjeta exportable titulo="Por tipología">
        {cargandoPerfil ? <EsqueletoTabla columnas={COLS_TIPO} /> : est.error ? <Mensaje>{est.error}</Mensaje> : <TablaTipologia filas={porTipologia} />}
      </Tarjeta>

      <Tarjeta exportable titulo="Arriendos vs stock total" subtitulo={`Neto de pilotos · velocidad sobre ${stock.meses} meses de arriendo`}>
        {estatus.cargando || salidas.cargando ? <EsqueletoTabla columnas={COLS_STOCK} /> : est.error ? <Mensaje>{est.error}</Mensaje> : (
          <table className="w-full text-sm [&_:is(th,td):not(:first-child)]:pl-3">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-gris">
                {COLS_STOCK.map((c, i) => <th key={c} className={i ? 'text-right' : 'py-2'} title={c === 'Firmas' ? 'Arriendos brutos: vigentes + los que se fueron' : undefined}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...stock.filas, stock.total].map((f) => (
                <tr key={f.tipo} className={f.tipo === 'Total' ? 'border-t-2 border-slate-300 font-bold' : 'border-b border-slate-100'}>
                  <td className="py-2">{f.tipo}</td>
                  <td className="text-right">{f.stock}</td>
                  <td className="text-right">{f.firmas}</td>
                  <td className="text-right">{f.vigentes}</td>
                  <td className="text-right">{f.ocupacion !== null ? `${coma(f.ocupacion)}%` : '—'}</td>
                  <td className="text-right">{f.velocidad !== null ? `${coma(f.velocidad)}/mes` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Tarjeta>
    </div>
  )
}

// Dona con la leyenda en lista a la derecha (abajo en el teléfono, donde al lado aplasta la dona); el porcentaje va en las tajadas mayores a `minimo` %. Es función y no componente:
// ResponsiveContainer le pasa el ancho y alto a su hijo directo, que tiene que ser el PieChart.
function dona({ datos, colores, leyenda, minimo }: { datos: Barra[]; colores: string[]; leyenda: (b: Barra) => string; minimo: number }) {
  return (
    <PieChart>
      <Pie data={datos} dataKey="n" nameKey="nombre" innerRadius="50%" outerRadius="80%" stroke="#fff" strokeWidth={2} isAnimationActive={false} labelLine={false}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        label={({ x, y, pct }: any) => (pct > minimo ? <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} fill={TINTA}>{`${pct}%`}</text> : null)}>
        {datos.map((b, i) => <Cell key={b.nombre} fill={colores[i % colores.length]} />)}
      </Pie>
      <Tooltip {...tooltip} formatter={(v, n) => [`${v}`, n]} />
      <Legend {...(esMovil() ? { layout: 'horizontal', align: 'center', verticalAlign: 'bottom' } : { layout: 'vertical', align: 'right', verticalAlign: 'middle' })}
        iconType="square" iconSize={11} wrapperStyle={{ fontSize: 12, lineHeight: '20px', textAlign: 'left' }}
        formatter={(n: string) => nombreLeyenda(leyenda(datos.find((b) => b.nombre === n)!))} />
    </PieChart>
  )
}

// Esqueletos con la forma final: la franja de 8 cifras y una tabla con sus encabezados y 4 filas (la última, Total).
function EsqueletoFranja() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8" role="status" aria-label="Cargando caracterización">
      {Array.from({ length: 8 }, (_, j) => <div key={j} className="rounded-lg bg-slate-50 px-2.5 py-2 sm:px-3"><Bloque className="h-3 w-16" /><Bloque className="mt-1.5 h-6 w-12" /></div>)}
    </div>
  )
}
function EsqueletoTabla({ columnas }: { columnas: string[] }) {
  return (
    <table className="w-full text-sm [&_:is(th,td):not(:first-child)]:pl-3" role="status" aria-label="Cargando tabla">
      <thead>
        <tr className="border-b border-slate-200 text-left text-xs uppercase text-gris">
          {columnas.map((c, i) => <th key={c} className={i ? 'text-right' : 'py-2'}>{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: 4 }, (_, r) => (
          <tr key={r} className={r === 3 ? 'border-t-2 border-slate-300' : 'border-b border-slate-100'}>
            <td className="py-2.5">{r === 3 ? <span className="font-bold">Total</span> : <Bloque className="h-3 w-14" />}</td>
            {columnas.slice(1).map((c) => <td key={c}><Bloque className="ml-auto h-3 w-10" /></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
const COLS_STOCK = ['Tipología', 'Stock', 'Firmas', 'Vigentes', '% Ocup.', 'Vel. renta']
const COLS_TIPO = ['Tipología', 'Pers./hogar', 'Salario MM$', 'Sal./arriendo', '% estac.', '% bodega']

// Una fila por tipología (y el total) con los promedios de la franja; la mediana va en el tooltip de cada cifra.
interface FilaTipologia { tipo: string; personas?: PorTipo; salario?: PorTipo; ratio?: PorTipo; estac?: EstacTipo; bodega?: EstacTipo }
function tablaTipologia(personas: PorTipo[], salarios: PorTipo[], ratios: PorTipo[], estac: EstacTipo[], bodegas: EstacTipo[]): FilaTipologia[] {
  const tipos = [...new Set([personas, salarios, ratios, estac, bodegas].flatMap((l) => l.map((x) => x.tipo)))]
    .filter((t) => t !== 'Total edificio').sort(ordenTipos)
  const de = <T extends { tipo: string }>(l: T[], t: string) => l.find((x) => x.tipo === t)
  return [...tipos, 'Total edificio'].map((t) => ({ tipo: t, personas: de(personas, t), salario: de(salarios, t), ratio: de(ratios, t), estac: de(estac, t), bodega: de(bodegas, t) }))
}
function TablaTipologia({ filas }: { filas: FilaTipologia[] }) {
  const prom = (p: PorTipo | undefined, f: (v: number) => string) => <td className="text-right tabular-nums" title={p ? `mediana = ${f(p.mediana)}` : undefined}>{p ? f(p.promedio) : '—'}</td>
  const pct = (e: EstacTipo | undefined) => <td className="text-right tabular-nums" title={e ? `${e.con} de ${e.contratos}` : undefined}>{e ? `${e.pct}%` : '—'}</td>
  return (
    <table className="w-full text-sm [&_:is(th,td):not(:first-child)]:pl-3">
      <thead>
        <tr className="border-b border-slate-200 text-left text-xs uppercase text-gris">
          {COLS_TIPO.map((c, i) => <th key={c} className={i ? 'text-right' : 'py-2'}>{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.tipo} className={f.tipo === 'Total edificio' ? 'border-t-2 border-slate-300 font-bold' : 'border-b border-slate-100'}>
            <td className="py-2">{f.tipo === 'Total edificio' ? 'Total' : f.tipo}</td>
            {prom(f.personas, (v) => coma(v))}{prom(f.salario, (v) => coma(v / 1e6, 2))}{prom(f.ratio, (v) => `${coma(v)}x`)}
            {pct(f.estac)}{pct(f.bodega)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
const total = (l: PorTipo[], f: (v: number) => string) => { const t = l.find((x) => x.tipo === 'Total edificio'); return t ? f(t.promedio) : '—' }
const pctTotal = (l: EstacTipo[]) => { const t = l.find((x) => x.tipo === 'Total edificio'); return t ? `${t.pct}%` : '—' }

// Nacionalidades en una línea bajo la franja: las 6 principales con bandera.
function LineaNacionalidades({ paises }: { paises: Nacionalidad[] }) {
  if (!paises.length) return null
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-gris">
      {paises.slice(0, 6).map((p) => (
        <li key={p.pais} className="flex items-center gap-1.5 whitespace-nowrap">
          <Bandera codigo={p.codigo} /><span>{p.pais}</span><span className="font-semibold text-oscuro tabular-nums">{porcentaje(p)}</span>
        </li>
      ))}
    </ul>
  )
}

// Una cifra con su etiqueta arriba y un detalle abajo; `destacado` la pone sobre fondo de color (el total).
function Dato({ etiqueta, valor, detalle, destacado }: { etiqueta: string; valor: string; detalle?: string; destacado?: boolean }) {
  return (
    <div className={`rounded-lg px-2.5 py-2 sm:px-3 ${destacado ? 'bg-acento-suave' : 'bg-slate-50'}`}>
      <div className={`truncate text-xs leading-4 font-medium ${destacado ? 'text-acento' : 'text-gris'}`}>{etiqueta}</div>
      <div className={`text-2xl leading-8 font-bold tabular-nums ${destacado ? 'text-acento' : ''}`}>{valor}</div>
      {detalle && <div className="text-xs leading-4 whitespace-nowrap text-gris tabular-nums">{detalle}</div>}
    </div>
  )
}

const Bandera = ({ codigo }: { codigo: string | null }) => {
  const tam = 'h-3.5 w-5'
  return codigo
    ? <img src={`https://flagcdn.com/${codigo.toLowerCase()}.svg`} crossOrigin="anonymous" alt="" className={`${tam} shrink-0 rounded-sm object-cover ring-1 ring-slate-200`} />
    : <span className={`${tam} shrink-0 rounded-sm bg-slate-200`} />
}
const porcentaje = (p: Nacionalidad) => (p.pct === 0 && p.n > 0 ? '<1%' : `${p.pct}%`)
