// Detalle de tarifas actuales: inputs, estatus, canon y velocidad de renta / ocupación, como los cuadros de
// "Evolución de Arriendos" del Rent Roll y con sus mismos colores (cálculos en foto.ts). Lee EA, EST, BOD y UF;
// el inicio de renta viene de la base histórica.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { etiquetaMes, mesActual, type ClaveMes } from '../datos/fechas'
import { construirBodegas, construirEstacionamientos } from '../dominio/subterraneo'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { fechaAPI, valorUF } from '../datos/uf'
import { canonActual, estatusActual, mesesDesde, ufDelDia, unidadesFoto, velocidadOcupacion, type Tripleta } from './foto'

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

function Cuadro({ children, ancho = '' }: { children: ReactNode; ancho?: string }) {
  return (
    <div className={`min-w-0 overflow-x-auto ${ancho}`}>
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

export function FotoActual({ edificio, inicio, encabezado }: { edificio: Edificio; inicio: ClaveMes | null; encabezado: ReactNode }) {
  const ea = useHoja(edificio, 'estatus'), est = useHoja(edificio, 'est'), bod = useHoja(edificio, 'bod'), hojaUF = useHoja(edificio, 'uf')
  const us = useMemo(() => unidadesFoto('datos' in ea ? ea.datos : []), [ea])
  const estac = useMemo(() => construirEstacionamientos('datos' in est ? est.datos : []), [est])
  const bodegas = useMemo(() => construirBodegas('datos' in bod ? bod.datos : []), [bod])
  // UF del día desde la pestaña UF; si no está, desde mindicador.cl.
  const ufPlanilla = useMemo(() => ufDelDia('datos' in hojaUF ? hojaUF.datos : []), [hojaUF])
  const [ufRespaldo, setUfRespaldo] = useState<number | null>(null)
  useEffect(() => { if (!hojaUF.cargando && ufPlanilla === null) valorUF(fechaAPI(new Date())).then(setUfRespaldo) }, [hojaUF.cargando, ufPlanilla])
  const uf = ufPlanilla ?? ufRespaldo
  const meses = mesesDesde(inicio)

  const estatus = useMemo(() => estatusActual(us, estac, bodegas), [us, estac, bodegas])
  const canon = useMemo(() => canonActual(us, estac, bodegas, uf), [us, estac, bodegas, uf])
  const velocidad = useMemo(() => velocidadOcupacion(us, meses, uf), [us, meses, uf])
  const vivienda = (nombre: string) => !['Estacionamientos', 'Bodegas'].includes(nombre)

  let cuerpo
  if (ea.cargando) cuerpo = <EsqueletoTabla filas={8} columnas={8} />
  else if ('error' in ea) cuerpo = <Mensaje>No se pudo leer EA: {ea.error}</Mensaje>
  else if (!us.length) cuerpo = <Mensaje>EA no tiene unidades.</Mensaje>
  else cuerpo = (
    <div className="space-y-8">
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          <Cuadro ancho="max-w-md">
            <thead><Titulo texto="Inputs" columnas={4} /></thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className={`${celda} text-left!`}>Inicio renta</td><td className={celda}>{inicio ? etiquetaMes(inicio) : '—'}</td>
                <td className={`${celda} text-left!`}>Meses de renta</td><td className={celda}>{meses ?? '—'}</td>
              </tr>
              <tr>
                <td className={`${celda} text-left!`}>UF del día</td><td className={celda}>{uf ? n(uf, 2) : '—'}</td>
                <td className={`${celda} text-left!`}>Mes</td><td className={celda}>{etiquetaMes(mesActual())}</td>
              </tr>
            </tbody>
          </Cuadro>

          <Cuadro>
            <thead>
              <Titulo texto="Estatus actual" columnas={8} />
              <Encabezados nombres={['Tipología', 'Total', 'Pilotos', 'Contratos', 'Otro', 'Disp.', 'Neta (%)', 'Bruta (%)']} />
            </thead>
            <tbody>
              {estatus.map((f) => {
                const sub = f.nombre === 'Subtotal vivienda'
                const fila = (
                  <tr key={f.nombre} className={sub ? 'border-t-2 border-[#44546a] font-bold' : 'border-b border-slate-100'}>
                    <td className={`${celda} ${primera} bg-white`}>{f.nombre}</td>
                    <td className={celda}>{f.total}</td><td className={celda}>{f.pilotos || '—'}</td><td className={celda}>{f.contratos}</td>
                    <td className={celda}>{f.otro || '—'}</td><td className={celda}>{f.disp}</td>
                    <td className={celda}>{pct(f.neta)}</td><td className={`${celda} ${sub ? CLAVE : ''}`}>{pct(f.bruta)}</td>
                  </tr>
                )
                return sub ? [fila, <Separador key="sep" columnas={8} />] : fila
              })}
            </tbody>
          </Cuadro>
        </div>

        <Cuadro>
          <thead>
            <Titulo texto="Canon actual" columnas={8} />
            <Encabezados nombres={['Tipología', 'm² total', 'm² contratos', 'm² prom.', 'Canon UF', 'Canon CLP', 'UF/m²', 'Canon p90']} />
          </thead>
          <tbody>
            {canon.map((f) => {
              const sub = f.nombre === 'Subtotal vivienda'
              const fila = (
                <tr key={f.nombre} className={sub ? 'border-t-2 border-[#44546a] font-bold' : 'border-b border-slate-100'}>
                  <td className={`${celda} ${primera} bg-white`}>{f.nombre}</td>
                  <td className={celda}>{vivienda(f.nombre) ? n(f.m2Total, 1) : ''}</td><td className={celda}>{vivienda(f.nombre) ? n(f.m2Contratos, 1) : ''}</td>
                  <td className={celda}>{vivienda(f.nombre) ? n(f.m2Prom, 1) : ''}</td>
                  <td className={celda}>{n(f.canonUF, 2)}</td><td className={celda}>{clp(f.canonCLP)}</td>
                  <td className={`${celda} ${sub ? CLAVE : ''}`}>{vivienda(f.nombre) ? n(f.ufm2, 3) : ''}</td><td className={celda}>{clp(f.p90)}</td>
                </tr>
              )
              return sub ? [fila, <Separador key="sep" columnas={8} />] : fila
            })}
          </tbody>
        </Cuadro>
      </div>

      <Cuadro>
        <thead>
          <tr className="text-[11px]">
            <th className={`${BANDA} ${primera}`} />
            <th colSpan={4} className={`${BANDA} px-2 py-1.5 text-center whitespace-nowrap`}>Velocidad de renta y ocupación</th>
            {['Unidades totales', 'm² útiles totales', 'Promedio m² útiles', 'Promedio UF/m²', 'Promedio GGCC CLP', 'Promedio canon CLP'].map((g) => (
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
          {velocidad.map((f) => {
            const fondo = f.nivel === 'total' ? BANDA : f.nivel === 'tipologia' ? TIPOLOGIA : 'bg-white'
            const tres = (t: Tripleta, ver: (v: number | null) => string) =>
              t.map((v, i) => <td key={i} className={`${celda} ${fondo} ${i === 0 ? 'border-l border-slate-300' : ''}`}>{ver(v)}</td>)
            return (
              <tr key={`${f.nivel}${f.nombre}`} className="border-b border-slate-100">
                <td className={`${celda} ${primera} ${fondo}`}>{f.nombre}</td>
                <td className={`${celda} ${fondo}`}>{n(f.velocidad, 1)}</td><td className={`${celda} ${fondo}`}>{pct(f.ocupUnidades)}</td>
                <td className={`${celda} ${fondo}`}>{pct(f.ocupM2)}</td><td className={`${celda} ${fondo}`}>{pct(f.ocupIngreso)}</td>
                {tres(f.unidades, (v) => n(v))}
                {tres(f.m2, (v) => n(v, 0))}
                {tres(f.m2Prom, (v) => n(v, 1))}
                {tres(f.ufm2, (v) => n(v, 2))}
                {tres(f.ggcc, (v) => n(v))}
                {tres(f.canon, (v) => n(v))}
              </tr>
            )
          })}
        </tbody>
      </Cuadro>
      <p className="text-xs text-gris">Vel. renta: unidades con contrato por mes desde el inicio de renta. Disp. incluye pilotos y renta corta. Ocup. x ing.: canon de las arrendadas ÷ canon de todas (con el canon de lista de las disponibles). UF del día desde la pestaña UF; pilotos desde EA.</p>
    </div>
  )

  return <Tarjeta titulo="Detalle de tarifas actuales" encabezado={encabezado}>{cuerpo}</Tarjeta>
}
