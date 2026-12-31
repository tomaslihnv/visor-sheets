// Pestaña "Caracterización": perfil de los residentes con contrato vigente (mismo contenido del visor anterior).
import { useMemo, type ReactNode } from 'react'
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
import { bodegaPorTipo, composicionHogar, edadPorTipologia, estacPorTipo, indicadores, nacionalidades, ocupacionResidentes, personasPorTipo, salarioArriendoPorTipo, salarioPorTipo, sexoResidentes, stockPorTipologia, type Barra, type Nacionalidad, type PorTipo } from './datos'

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

  return (
    <div className="grid gap-6 xl:grid-cols-3">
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

      <Tarjeta exportable titulo="Caracterización">
        {estatus.cargando || contratos.cargando ? <EsqueletoSecciones /> : est.error ? <Mensaje>{est.error}</Mensaje> : (
          <div className="divide-y divide-slate-100">
            <Seccion icono={PERSONAS} titulo="Personas por hogar">
              <PorTipologia filas={personas} cifra={(v) => coma(v)} />
            </Seccion>
            <Seccion icono={BILLETE} titulo="Salario (MM$)">
              <PorTipologia filas={salarios} cifra={(v) => coma(v / 1e6, 2)} />
            </Seccion>
            <Seccion icono={BILLETE} titulo="Salario / arriendo">
              <PorTipologia filas={porTipo} cifra={(v) => `${coma(v)}x`} />
            </Seccion>
            <Seccion icono={AUTO} titulo="Estacionamientos" nota={`${kpi.contratos} contratos`}>
              {estacTipos.length > 0 && (
                <>
                  <h4 className="mb-2 text-xs text-gris">Con estacionamiento, por tipología</h4>
                  <div className={`grid gap-2 ${columnas(estacTipos.length)}`}>
                    {estacTipos.map((t) => {
                      const total = t.tipo === 'Total edificio'
                      return <Dato key={t.tipo} etiqueta={total ? 'Total' : t.tipo} valor={`${t.pct}%`} detalle={`${t.con} de ${t.contratos}`} destacado={total} />
                    })}
                  </div>
                  <h4 className="mt-4 mb-2 text-xs text-gris">Por número de estacionamientos</h4>
                </>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Dato etiqueta="Sin estac." valor={`${kpi.pctEstac0}%`} />
                <Dato etiqueta="1 estac." valor={`${kpi.pctEstac1}%`} />
                <Dato etiqueta="2+ estac." valor={`${kpi.pctEstac2}%`} />
                <Dato etiqueta="Estac. por contrato" valor={kpi.estacPorDepto !== null ? `${Math.round(kpi.estacPorDepto * 100)}%` : '—'} destacado />
              </div>
            </Seccion>
            {bodTipos.length > 0 && (
              <Seccion icono={CAJA} titulo="Bodegas" nota={`${kpi.contratos} contratos`}>
                <h4 className="mb-2 text-xs text-gris">Con bodega, por tipología</h4>
                <div className={`grid gap-2 ${columnas(bodTipos.length)}`}>
                  {bodTipos.map((t) => {
                    const total = t.tipo === 'Total edificio'
                    return <Dato key={t.tipo} etiqueta={total ? 'Total' : t.tipo} valor={`${t.pct}%`} detalle={`${t.con} de ${t.contratos}`} destacado={total} />
                  })}
                </div>
              </Seccion>
            )}
            <Seccion icono={BANDERA} titulo="Nacionalidad">
              <Nacionalidades paises={paises} />
            </Seccion>
            <Seccion icono={PATA} titulo="Mascota">
              <p className="text-sm text-gris">
                {kpi.pctMascota !== null ? <><span className="text-2xl font-bold text-[#2d3334]">{kpi.pctMascota}%</span> de los contratos tiene mascota</> : 'Sin datos de mascotas'}
              </p>
            </Seccion>
          </div>
        )}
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

      <Tarjeta exportable titulo="Residentes por sexo">
        <Cuerpo {...est} forma="dona" vacio={!sexo.some((b) => b.n) && 'Sin datos en la columna Sexo.'}>
          {dona({ datos: sexo, colores: [SLATE, GRANATE, GRIS], leyenda: (b) => `${b.nombre} (${b.n})`, minimo: 0 })}
        </Cuerpo>
      </Tarjeta>

      <Tarjeta exportable titulo="Arriendos vs stock total" subtitulo={`Neto de pilotos · velocidad sobre ${stock.meses} meses de arriendo`}>
        {estatus.cargando || salidas.cargando ? <EsqueletoStock /> : est.error ? <Mensaje>{est.error}</Mensaje> : (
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

// Un bloque de la tarjeta: encabezado chico (ícono, título y nota a la derecha) y su contenido.
// Esqueletos con la forma final: secciones con su título y cuatro datos; y la tabla de stock con sus encabezados.
function EsqueletoSecciones() {
  return (
    <div className="divide-y divide-slate-100" role="status" aria-label="Cargando caracterización">
      {[PERSONAS, BILLETE, BILLETE, AUTO].map((icono, i) => (
        <section key={i} className="py-4 first:pt-0">
          <header className="mb-3 flex items-center gap-2 text-gris"><span className="h-4 w-4 shrink-0 opacity-40">{icono}</span><Bloque className="h-3 w-28" /></header>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, j) => (
              <div key={j} className="rounded-lg bg-slate-50 px-2.5 py-2 sm:px-3"><Bloque className="h-3 w-8" /><Bloque className="mt-1.5 h-6 w-12" /><Bloque className="mt-1.5 h-2.5 w-16" /></div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
const COLS_STOCK = ['Tipología', 'Stock', 'Firmas', 'Vigentes', '% Ocup.', 'Vel. renta']
function EsqueletoStock() {
  return (
    <table className="w-full text-sm [&_:is(th,td):not(:first-child)]:pl-3" role="status" aria-label="Cargando stock">
      <thead>
        <tr className="border-b border-slate-200 text-left text-xs uppercase text-gris">
          {COLS_STOCK.map((c, i) => <th key={c} className={i ? 'text-right' : 'py-2'} title={c === 'Firmas' ? 'Arriendos brutos: vigentes + los que se fueron' : undefined}>{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: 4 }, (_, r) => (
          <tr key={r} className={r === 3 ? 'border-t-2 border-slate-300' : 'border-b border-slate-100'}>
            <td className="py-2.5">{r === 3 ? <span className="font-bold">Total</span> : <Bloque className="h-3 w-14" />}</td>
            {Array.from({ length: COLS_STOCK.length - 1 }, (_, i) => <td key={i}><Bloque className="ml-auto h-3 w-10" /></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Seccion({ icono, titulo, nota, children }: { icono: ReactNode; titulo: string; nota?: string; children: ReactNode }) {
  return (
    <section className="py-4 first:pt-0 last:pb-0">
      <header className="mb-3 flex items-center gap-2 text-gris">
        <span className="h-4 w-4 shrink-0">{icono}</span>
        <h3 className="text-xs font-semibold tracking-wide uppercase">{titulo}</h3>
        {nota && <span className="ml-auto text-xs">{nota}</span>}
      </header>
      {children}
    </section>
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

// Columnas de las filas de datos: hasta 3 en una línea; 4 o más, de a 2 en el teléfono (de 4 no caben las cifras).
const columnas = (n: number) => (n <= 3 ? ['grid-cols-1', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3'][n] : n === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-5')

// Una columna por tipología y el total del edificio al final, destacado: el promedio grande y la mediana abajo.
function PorTipologia({ filas, cifra }: { filas: PorTipo[]; cifra: (v: number) => string }) {
  if (!filas.length) return <p className="text-sm text-gris">Sin datos.</p>
  return (
    <div className={`grid gap-2 ${columnas(filas.length)}`}>
      {filas.map((t) => {
        const total = t.tipo === 'Total edificio'
        return <Dato key={t.tipo} etiqueta={total ? 'Total' : t.tipo} valor={cifra(t.promedio)} detalle={`mediana = ${cifra(t.mediana)}`} destacado={total} />
      })}
    </div>
  )
}

// Nacionalidades de mayor a menor: la principal grande y el resto como lista con bandera.
const Bandera = ({ codigo, grande }: { codigo: string | null; grande?: boolean }) => {
  const tam = grande ? 'h-6 w-9' : 'h-3.5 w-5'
  return codigo
    ? <img src={`https://flagcdn.com/${codigo.toLowerCase()}.svg`} crossOrigin="anonymous" alt="" className={`${tam} shrink-0 rounded-sm object-cover ring-1 ring-slate-200`} />
    : <span className={`${tam} shrink-0 rounded-sm bg-slate-200`} />
}
const porcentaje = (p: Nacionalidad) => (p.pct === 0 && p.n > 0 ? '<1%' : `${p.pct}%`)
function Nacionalidades({ paises }: { paises: Nacionalidad[] }) {
  if (!paises.length) return <p className="text-sm text-gris">Sin datos.</p>
  const [primero, ...resto] = paises
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="flex items-center gap-3">
        <Bandera codigo={primero.codigo} grande />
        <div>
          <div className={`text-2xl leading-tight font-bold tabular-nums ${primero.codigo === 'CL' && primero.pct >= 60 ? 'text-acento' : ''}`}>{porcentaje(primero)}</div>
          <div className="text-xs text-gris">{primero.pais}</div>
        </div>
      </div>
      {resto.length > 0 && (
        <ul className="flex flex-1 flex-wrap gap-x-4 gap-y-1.5 border-l border-slate-200 pl-6 text-sm">
          {resto.map((p) => (
            <li key={p.pais} className="flex items-center gap-1.5 whitespace-nowrap">
              <Bandera codigo={p.codigo} />
              <span>{p.pais}</span>
              <span className="font-semibold tabular-nums">{porcentaje(p)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const svg = (hijos: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{hijos}</svg>
)
const AUTO = svg(<><rect x="1" y="11" width="22" height="9" rx="2" /><path d="M5 11L7 6h10l2 5" /><circle cx="7" cy="20" r="2" /><circle cx="17" cy="20" r="2" /></>)
const CAJA = svg(<><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" /><path d="M3 8l9 5 9-5M12 13v8" /></>)
const PATA = svg(<><circle cx="11" cy="4" r="2" /><circle cx="18" cy="8" r="2" /><circle cx="20" cy="16" r="2" /><circle cx="4" cy="8" r="2" /><path d="M9 10a5 5 0 0 1 6 0l3 6.5a2 2 0 0 1-2 3H8a2 2 0 0 1-2-3L9 10z" /></>)
const PERSONAS = svg(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>)
const BILLETE = svg(<><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></>)
const BANDERA = svg(<><path d="M4 22V4" /><path d="M4 4h13l-2 4 2 4H4" /></>)
