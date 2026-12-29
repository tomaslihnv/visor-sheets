// Detalle de tarifas actuales: estatus, canon y velocidad de renta / ocupación, como los cuadros de
// "Evolución de Arriendos" del Rent Roll y con sus mismos colores (cálculos en foto.ts). Lee EA, EST, BOD y UF;
// el inicio de renta viene de la base histórica.
import { enMoneda, useCLP } from '../ui/Moneda'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { etiquetaMes, type ClaveMes } from '../datos/fechas'
import { construirBodegas, construirEstacionamientos } from '../dominio/subterraneo'
import { Datos, Mensaje, Tarjeta } from '../ui/Tarjeta'
import { Bloque } from '../ui/Esqueleto'
import { fechaAPI, valorUF } from '../datos/uf'
import { registros } from './datos'
import { canonActual, cierresNetos, estatusActual, mesesDesde, ufDelDia, unidadesFoto, velocidadOcupacion, type Tripleta } from './foto'

const n = (v: number | null, d = 0) => (v === null ? '—' : v.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }))
const pct = (v: number | null) => (v === null ? '—' : `${n(v * 100, 1)}%`)
const clp = (v: number | null) => (v === null ? '—' : `$ ${n(v)}`)

// Colores de los cuadros de la planilla: banda pizarra (títulos, grupos, total), tipologías en gris azulado claro
// y el valor clave del subtotal en turquesa.
const BANDA = 'bg-[#44546a] text-white font-bold'
const TIPOLOGIA = 'bg-[#e3e8ee] font-bold'
const CLAVE = 'bg-[#3e8fa3] text-white font-bold'

const celda = 'px-2 py-1.5 text-right whitespace-nowrap tabular-nums'
// Primera columna fija al deslizar: hereda el fondo de su fila.
const primera = 'sticky left-0 z-10 pl-2 pr-3 text-left!'

function Cuadro({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full bg-white text-[13px] text-oscuro">{children}</table>
    </div>
  )
}

// Banda de título que cruza todo el cuadro y fila de encabezados (fondo blanco, línea oscura abajo).
const Titulo = ({ texto, columnas }: { texto: string; columnas: number }) => (
  <tr><th colSpan={columnas} className={`${BANDA} px-2 py-1.5 text-left`}>{texto}</th></tr>
)
const Encabezados = ({ nombres }: { nombres: string[] }) => (
  <tr className="border-b-2 border-[#44546a] text-[11px]">
    {nombres.map((h, i) => <th key={h} className={`${celda} bg-white font-bold ${i ? '' : primera}`}>{h}</th>)}
  </tr>
)
const Separador = ({ columnas }: { columnas: number }) => <tr><td colSpan={columnas} className="h-3 bg-white" /></tr>

// Celda pendiente: mientras falta el dato que la alimenta, un bloque gris del ancho de un número.
const P = <Bloque className="ml-auto h-3 w-12" />
const NOMBRE_P = <Bloque className="h-3 w-24" />

// Filas de relleno mientras se lee EA: la misma estructura que el cuadro final (3 tipologías, subtotal, est. y bod.).
const RELLENO = ['a', 'b', 'c']

export function FotoActual({ edificio, inicio, cargandoInicio, encabezado }: { edificio: Edificio; inicio: ClaveMes | null; cargandoInicio: boolean; encabezado: ReactNode }) {
  const ea = useHoja(edificio, 'estatus'), est = useHoja(edificio, 'est'), bod = useHoja(edificio, 'bod'), hojaUF = useHoja(edificio, 'uf')
  const serie = useHoja(edificio, 'serie'), fotos = useHoja(edificio, 'cierres')
  const us = useMemo(() => unidadesFoto('datos' in ea ? ea.datos : []), [ea])
  const estac = useMemo(() => construirEstacionamientos('datos' in est ? est.datos : []), [est])
  const bodegas = useMemo(() => construirBodegas('datos' in bod ? bod.datos : []), [bod])
  // UF del día desde la pestaña UF; si no está, desde mindicador.cl (undefined = todavía preguntando).
  const ufPlanilla = useMemo(() => ufDelDia('datos' in hojaUF ? hojaUF.datos : []), [hojaUF])
  const [ufRespaldo, setUfRespaldo] = useState<number | null | undefined>(undefined)
  useEffect(() => { if (!hojaUF.cargando && ufPlanilla === null) valorUF(fechaAPI(new Date())).then(setUfRespaldo) }, [hojaUF.cargando, ufPlanilla])
  const uf = ufPlanilla ?? ufRespaldo ?? null
  const ufPend = hojaUF.cargando || (ufPlanilla === null && ufRespaldo === undefined)
  const meses = mesesDesde(inicio)
  // En CLP los montos en UF (pesos ÷ UF) vuelven a pesos: se calcula con UF = 1 y no hay que esperarla.
  const enCLP = useCLP(), ufCalc = enCLP ? 1 : uf, ufPendCalc = !enCLP && ufPend, colsCanon = enCLP ? 7 : 8

  const estatus = useMemo(() => estatusActual(us, estac, bodegas), [us, estac, bodegas])
  const canon = useMemo(() => canonActual(us, estac, bodegas, ufCalc), [us, estac, bodegas, ufCalc])
  const velocidad = useMemo(() => velocidadOcupacion(us, meses, ufCalc), [us, meses, ufCalc])
  // Cierres netos: si _Cierres no existe todavía (error), todo sale de la base histórica.
  const pilotosHoy = useMemo(() => us.filter((u) => u.categoria === 'piloto').map((u) => u.unidad), [us])
  const regs = useMemo(() => registros('datos' in serie ? serie.datos : []), [serie])
  const cierres = useMemo(() => cierresNetos('datos' in fotos ? fotos.datos : [], regs, pilotosHoy), [fotos, regs, pilotosHoy])
  const cierresPend = ea.cargando || serie.cargando || fotos.cargando
  const vivienda = (nombre: string) => !['Estacionamientos', 'Bodegas'].includes(nombre)

  if ('error' in ea) return <Tarjeta titulo="Detalle de tarifas actuales" encabezado={encabezado}><Mensaje>No se pudo leer EA: {ea.error}</Mensaje></Tarjeta>
  if (!ea.cargando && !us.length) return <Tarjeta titulo="Detalle de tarifas actuales" encabezado={encabezado}><Mensaje>EA no tiene unidades.</Mensaje></Tarjeta>

  // Orden fijo de filas: tipologías, subtotal, estacionamientos y bodegas. Cada parte queda pendiente hasta que llega su hoja.
  type Parte<F> = { clave: string; nombre: ReactNode; fila: F | null; sub?: boolean }
  function partes<F extends { nombre: string }>(filas: F[]): Parte<F>[] {
    const viv: Parte<F>[] = ea.cargando
      ? [...RELLENO.map((c) => ({ clave: c, nombre: NOMBRE_P, fila: null })), { clave: 'sub', nombre: 'Subtotal vivienda', fila: null, sub: true }]
      : filas.filter((f) => vivienda(f.nombre)).map((f) => ({ clave: f.nombre, nombre: f.nombre, fila: f, sub: f.nombre === 'Subtotal vivienda' }))
    const simple = (nombre: string, h: typeof est) => h.cargando
      ? [{ clave: nombre, nombre, fila: null }]
      : filas.filter((f) => f.nombre === nombre).map((f) => ({ clave: nombre, nombre, fila: f }))
    return [...viv, ...simple('Estacionamientos', est), ...simple('Bodegas', bod)]
  }
  const claseFila = (sub?: boolean) => (sub ? 'border-t-2 border-[#44546a] font-bold' : 'border-b border-slate-100')

  const cuerpo = (
    <div className="space-y-8">
      <div>
        <Cuadro>
          <thead>
            <Titulo texto="Evolución cierres netos (deptos.)" columnas={13} />
            <Encabezados nombres={['Mes', ...cierres.map((c) => etiquetaMes(c.mes))]} />
          </thead>
          <tbody>
            <tr className="border-b border-slate-100">
              <td className={`${celda} ${primera} bg-white`}>Ocupación neta</td>
              {cierres.map((c) => <td key={c.mes} className={`${celda} ${c.estimado ? 'italic text-gris' : ''}`}>{cierresPend ? P : pct(c.neta)}</td>)}
            </tr>
          </tbody>
        </Cuadro>
        {!cierresPend && cierres.some((c) => c.estimado && c.neta !== null) && <p className="mt-1 px-2 text-xs text-gris">En cursiva: estimado con la base histórica y los pilotos de hoy.</p>}
      </div>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Cuadro>
          <thead>
            <Titulo texto="Estatus actual" columnas={8} />
            <Encabezados nombres={['Tipología', 'Total', 'Pilotos', 'Contratos', 'Otro', 'Disp.', 'Neta (%)', 'Bruta (%)']} />
          </thead>
          <tbody>
            {partes(estatus).map(({ clave, nombre, fila: f, sub }) => {
              const v = (x: ReactNode) => (f ? x : P)
              const tr = (
                <tr key={clave} className={claseFila(sub)}>
                  <td className={`${celda} ${primera} bg-white`}>{nombre}</td>
                  <td className={celda}>{v(f?.total)}</td><td className={celda}>{v(f?.pilotos || '—')}</td><td className={celda}>{v(f?.contratos)}</td>
                  <td className={celda}>{v(f?.otro || '—')}</td><td className={celda}>{v(f?.disp)}</td>
                  <td className={celda}>{v(f && pct(f.neta))}</td><td className={`${celda} ${sub ? CLAVE : ''}`}>{v(f && pct(f.bruta))}</td>
                </tr>
              )
              return sub ? [tr, <Separador key="sep" columnas={8} />] : tr
            })}
          </tbody>
        </Cuadro>

        <Cuadro>
          <thead>
            <Titulo texto="Canon actual" columnas={colsCanon} />
            <Encabezados nombres={['Tipología', 'm² total', 'm² contratos', 'm² prom.', ...(enCLP ? [] : ['Canon UF']), 'Canon CLP', enMoneda('UF/m²', enCLP), 'Canon p90']} />
          </thead>
          <tbody>
            {partes(canon).map(({ clave, nombre, fila: f, sub }) => {
              const viv = typeof nombre !== 'string' || vivienda(nombre)
              const v = (x: ReactNode, conUF = false) => (!f || (conUF && ufPendCalc) ? P : x)
              const tr = (
                <tr key={clave} className={claseFila(sub)}>
                  <td className={`${celda} ${primera} bg-white`}>{nombre}</td>
                  <td className={celda}>{viv && v(f && n(f.m2Total, 1))}</td><td className={celda}>{viv && v(f && n(f.m2Contratos, 1))}</td>
                  <td className={celda}>{viv && v(f && n(f.m2Prom, 1))}</td>
                  {!enCLP && <td className={celda}>{v(f && n(f.canonUF, 2), true)}</td>}<td className={celda}>{v(f && clp(f.canonCLP))}</td>
                  <td className={`${celda} ${sub ? CLAVE : ''}`}>{viv && v(f && n(f.ufm2, enCLP ? 0 : 3), true)}</td><td className={celda}>{v(f && clp(f.p90))}</td>
                </tr>
              )
              return sub ? [tr, <Separador key="sep" columnas={colsCanon} />] : tr
            })}
          </tbody>
        </Cuadro>
      </div>

      <Cuadro>
        <thead>
          <tr className="text-[11px]">
            <th className={`${BANDA} ${primera}`} />
            <th colSpan={4} className={`${BANDA} px-2 py-1.5 text-center whitespace-nowrap`}>Velocidad de renta y ocupación</th>
            {['Unidades totales', 'm² útiles totales', 'Promedio m² útiles', enMoneda('Promedio UF/m²', enCLP), 'Promedio GGCC CLP', 'Promedio canon CLP'].map((g) => (
              <th key={g} colSpan={3} className={`${BANDA} border-l border-white/30 px-2 py-1.5 text-center whitespace-nowrap`}>{g}</th>
            ))}
          </tr>
          <tr className="border-b-2 border-[#44546a] text-[11px]">
            {['Tipologías', 'Vel. renta', 'Ocup. x un.', 'Ocup. x m²', 'Ocup. x ing.'].map((h, i) => <th key={h} className={`${celda} bg-white font-bold ${i ? '' : primera}`}>{h}</th>)}
            {Array.from({ length: 6 }, (_, g) => ['Total', 'Renta', 'Disp.'].map((h, i) => (
              <th key={`${g}${h}`} className={`${celda} bg-white font-bold ${i === 0 ? 'border-l border-slate-300' : ''}`}>{h}</th>
            )))}
          </tr>
        </thead>
        <tbody>
          {ea.cargando
            ? (['tipologia', 'subtipo', 'subtipo', 'tipologia', 'subtipo', 'tipologia', 'total'] as const).map((nivel, r) => {
                const fondo = nivel === 'total' ? BANDA : nivel === 'tipologia' ? TIPOLOGIA : 'bg-white'
                return (
                  <tr key={r} className="border-b border-slate-100">
                    <td className={`${celda} ${primera} ${fondo}`}>{nivel === 'total' ? 'Total' : NOMBRE_P}</td>
                    {Array.from({ length: 22 }, (_, i) => <td key={i} className={`${celda} ${fondo} ${i >= 4 && (i - 4) % 3 === 0 ? 'border-l border-slate-300' : ''}`}>{P}</td>)}
                  </tr>
                )
              })
            : velocidad.map((f) => {
                const fondo = f.nivel === 'total' ? BANDA : f.nivel === 'tipologia' ? TIPOLOGIA : 'bg-white'
                const tres = (t: Tripleta, ver: (v: number | null) => string, pend = false) =>
                  t.map((v, i) => <td key={i} className={`${celda} ${fondo} ${i === 0 ? 'border-l border-slate-300' : ''}`}>{pend ? P : ver(v)}</td>)
                return (
                  <tr key={`${f.nivel}${f.nombre}`} className="border-b border-slate-100">
                    <td className={`${celda} ${primera} ${fondo}`}>{f.nombre}</td>
                    <td className={`${celda} ${fondo}`}>{cargandoInicio ? P : n(f.velocidad, 1)}</td><td className={`${celda} ${fondo}`}>{pct(f.ocupUnidades)}</td>
                    <td className={`${celda} ${fondo}`}>{pct(f.ocupM2)}</td><td className={`${celda} ${fondo}`}>{pct(f.ocupIngreso)}</td>
                    {tres(f.unidades, (v) => n(v))}
                    {tres(f.m2, (v) => n(v, 0))}
                    {tres(f.m2Prom, (v) => n(v, 1))}
                    {tres(f.ufm2, (v) => n(v, enCLP ? 0 : 2), ufPendCalc)}
                    {tres(f.ggcc, (v) => n(v))}
                    {tres(f.canon, (v) => n(v))}
                  </tr>
                )
              })}
        </tbody>
      </Cuadro>
    </div>
  )

  // Lo que en la planilla es el bloque "Inputs" queda como subtítulo.
  const dato = (pend: boolean, v: ReactNode) => (pend ? <Bloque className="mt-0.5 h-3.5 w-14" /> : v)
  const subtitulo = <Datos pares={[
    ['UF del día', dato(ufPend, uf ? n(uf, 2) : '–')],
    ['Inicio de renta', dato(cargandoInicio, inicio ? etiquetaMes(inicio) : '–')],
    ['Meses en renta', dato(cargandoInicio, inicio ? meses : '–')],
  ]} />
  return <Tarjeta titulo="Detalle de tarifas actuales" encabezado={encabezado} subtitulo={subtitulo}>{cuerpo}</Tarjeta>
}
