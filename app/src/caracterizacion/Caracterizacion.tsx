// Pestaña "Caracterización": perfil de los residentes con contrato vigente (mismo contenido del visor anterior).
import { useMemo, type ReactNode } from 'react'
import { Bar, BarChart, Cell, LabelList, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { useUnidades } from '../datos/useUnidades'
import { TINTA } from '../dominio/colores'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { ejeX, ejeY, leyendaArriba, nombreLeyenda } from '../ui/graficos'
import { Cuerpo } from '../indicadores/evolucion/Graficos'
import { composicionHogar, edadPorTipologia, indicadores, ocupacionResidentes, personasPorTipo, salarioArriendoPorTipo, sexoResidentes, stockPorTipologia, type Barra } from './datos'

const GRANATE = '#7c2d3e', SLATE = '#3d5a73', GRIS = '#9fb3c8'
const PALETA_TIPOS = [GRANATE, SLATE, GRIS, '#2d6a4f', '#6d28d9', '#9a3412']
const PALETA_OCUP = [GRANATE, SLATE, GRIS, '#2d6a4f', '#6d28d9', '#9a3412', '#0369a1', '#b45309', '#374151', '#be185d', '#0e7490', '#65a30d', '#57534e', '#a16207']
const COLOR_HOGAR: Record<string, string> = { Individual: SLATE, Pareja: GRIS, Familia: GRANATE, Padres: '#2d6a4f' }
const tooltip = { contentStyle: { fontSize: 13, borderRadius: 8 }, cursor: { fill: '#2d33340a' } }
const coma = (v: number, d = 1) => v.toFixed(d).replace('.', ',')

export function Caracterizacion({ edificio }: { edificio: Edificio }) {
  const { estatus, unidades } = useUnidades(edificio)
  const contratos = useHoja(edificio, 'contratos')
  const ea = useMemo(() => ('datos' in estatus ? estatus.datos : []), [estatus])
  const filasC = useMemo(() => ('datos' in contratos ? contratos.datos : []), [contratos])
  const est = { cargando: estatus.cargando, error: 'error' in estatus ? estatus.error : undefined }
  const con = { cargando: contratos.cargando, error: 'error' in contratos ? contratos.error : undefined }

  const hogar = useMemo(() => composicionHogar(ea), [ea])
  const ocupacion = useMemo(() => ocupacionResidentes(filasC), [filasC])
  const sexo = useMemo(() => sexoResidentes(ea), [ea])
  const edad = useMemo(() => edadPorTipologia(ea), [ea])
  const stock = useMemo(() => stockPorTipologia(ea, edificio.id), [ea, edificio.id])
  const vigentes = useMemo(() => [...unidades.values()].filter((u) => u.categoria === 'contrato'), [unidades])
  const kpi = useMemo(() => indicadores(ea, filasC, vigentes.map((u) => u.salarioArriendo)), [ea, filasC, vigentes])
  const porTipo = useMemo(() => salarioArriendoPorTipo(vigentes), [vigentes])
  const personas = useMemo(() => personasPorTipo(filasC, ea), [filasC, ea])

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Tarjeta exportable titulo="Composición del hogar">
        <Cuerpo {...est} vacio={!hogar.length && 'Sin datos de composición en la columna Descripción.'}>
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
        {estatus.cargando || contratos.cargando ? <EsqueletoTabla filas={5} columnas={1} /> : est.error ? <Mensaje>{est.error}</Mensaje> : (
          <div className="grid gap-3">
            <Indicador icono={AUTO} valor={`${kpi.pctEstac1}%`} sub="Tiene 1 estacionamiento" mas={[
              [`${kpi.pctEstac2}%`, 'Tiene 2+ estacionamientos'],
              [kpi.estacPorDepto !== null ? `${Math.round(kpi.estacPorDepto * 100)}%` : '—', `Estacionamientos ocupados en ${kpi.contratos} contratos`],
            ]} />
            <Indicador icono={PATA} valor={kpi.pctMascota !== null ? `${kpi.pctMascota}%` : '—'} sub="tiene mascota" apagado={kpi.pctMascota === null} />
            <Indicador icono={PERSONAS} valor={kpi.personasPorHogar !== null ? `${coma(kpi.personasPorHogar)} persona por hogar` : '—'}
              sub={kpi.edadPromedio !== null ? `${kpi.edadPromedio} años promedio` : `${kpi.contratos} contratos activos`} apagado={kpi.personasPorHogar === null} />
            {personas.length > 0 && (
              <Indicador icono={PERSONAS} arriba={personas[0].tipo} valor={coma(personas[0].promedio)} sub="Personas por hogar"
                mas={personas.slice(1).map((t) => [coma(t.promedio), 'Personas por hogar', t.tipo])} />
            )}
            <Indicador icono={BANDERA} valor={`${kpi.pctChilenos}%`} sub="chilenos" acento={kpi.pctChilenos >= 60} />
            {porTipo.length > 0 && (() => {
              // Cada columna: promedio grande y mediana abajo.
              const col = (t: (typeof porTipo)[number]): [string, string, string] => [`${coma(t.promedio)}x`, `Salario / arriendo · mediana ${coma(t.mediana)}x`, t.tipo]
              const [v, sub, arriba] = col(porTipo[0])
              return <Indicador icono={BILLETE} arriba={arriba} valor={v} sub={sub} mas={porTipo.slice(1).map(col)} />
            })()}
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
        {estatus.cargando ? <EsqueletoTabla filas={6} columnas={5} /> : est.error ? <Mensaje>{est.error}</Mensaje> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-gris">
                <th className="py-2">Tipología</th><th className="text-right">Stock</th><th className="text-right">Firmas</th>
                <th className="text-right">% Ocup. neta</th><th className="text-right">Vel. renta</th>
              </tr>
            </thead>
            <tbody>
              {[...stock.filas, stock.total].map((f) => (
                <tr key={f.tipo} className={f.tipo === 'Total' ? 'border-t-2 border-slate-300 font-bold' : 'border-b border-slate-100'}>
                  <td className="py-2">{f.tipo}</td>
                  <td className="text-right">{f.stock}</td>
                  <td className="text-right">{f.firmas}</td>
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

// Dona con la leyenda en lista a la derecha; el porcentaje va en las tajadas mayores a `minimo` %. Es función y no componente:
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
      <Legend layout="vertical" align="right" verticalAlign="middle" iconType="square" iconSize={11} wrapperStyle={{ fontSize: 12, lineHeight: "20px", textAlign: "left" }}
        formatter={(n: string) => nombreLeyenda(leyenda(datos.find((b) => b.nombre === n)!))} />
    </PieChart>
  )
}

// `mas`: columnas extra (valor, texto, encabezado opcional) al lado, separadas por una línea.
function Indicador({ icono, valor, sub, arriba, apagado, acento, mas = [] }: { icono: ReactNode; valor: string; sub: string; arriba?: string; apagado?: boolean; acento?: boolean; mas?: [string, string, string?][] }) {
  return (
    <div className="flex items-center gap-4 rounded-xl bg-slate-50 px-4 py-3">
      <div className={`h-8 w-8 shrink-0 ${apagado ? 'text-slate-300' : 'text-slate-600'}`}>{icono}</div>
      <div className="flex flex-1 divide-x divide-slate-300">
        {[[valor, sub, arriba], ...mas].map(([v, t, a], i) => (
          <div key={i} className={`flex-1 ${i ? 'pl-4' : ''} ${i < mas.length ? 'pr-4' : ''}`}>
            {a && <div className="text-xs font-bold uppercase text-gris">{a}</div>}
            <div className={`text-xl font-bold ${acento ? 'text-acento' : apagado ? 'text-slate-400' : ''}`}>{v}</div>
            <div className="text-sm text-gris">{t}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

const svg = (hijos: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{hijos}</svg>
)
const AUTO = svg(<><rect x="1" y="11" width="22" height="9" rx="2" /><path d="M5 11L7 6h10l2 5" /><circle cx="7" cy="20" r="2" /><circle cx="17" cy="20" r="2" /></>)
const PATA = svg(<><circle cx="11" cy="4" r="2" /><circle cx="18" cy="8" r="2" /><circle cx="20" cy="16" r="2" /><circle cx="4" cy="8" r="2" /><path d="M9 10a5 5 0 0 1 6 0l3 6.5a2 2 0 0 1-2 3H8a2 2 0 0 1-2-3L9 10z" /></>)
const PERSONAS = svg(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>)
const BILLETE = svg(<><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></>)
const BANDERA = (
  <svg viewBox="0 0 24 24">
    <clipPath id="banderaChile"><rect x="1" y="4" width="22" height="16" rx="1.5" /></clipPath>
    <g clipPath="url(#banderaChile)"><rect x="1" y="4" width="22" height="16" fill="#fff" /><rect x="1" y="12" width="22" height="8" fill="#D52B1E" /><rect x="1" y="4" width="8" height="8" fill="#0039A6" /></g>
    <path d="M5 6.1l.55 1.55h1.63l-1.32 1 .5 1.55L5 9.3l-1.36.9.5-1.55-1.32-1h1.63z" fill="#fff" />
  </svg>
)
