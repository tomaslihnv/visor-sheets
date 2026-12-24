// Foto actual: estatus, canon y velocidad de renta / ocupación, como los cuadros de "Evolución de Arriendos" del
// Rent Roll (cálculos en foto.ts). Lee EA, EST, BOD y UF; el inicio de renta viene de la base histórica.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { etiquetaMesLarga, type ClaveMes } from '../datos/fechas'
import { construirBodegas, construirEstacionamientos } from '../dominio/subterraneo'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { fechaAPI, valorUF } from '../datos/uf'
import { canonActual, estatusActual, mesesDesde, ufDelDia, unidadesFoto, velocidadOcupacion, type Tripleta } from './foto'

const n = (v: number | null, d = 0) => (v === null ? '—' : v.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }))
const pct = (v: number | null) => (v === null ? '—' : `${n(v * 100, 1)}%`)
const clp = (v: number | null) => (v === null ? '—' : `$ ${n(v)}`)

const th = 'px-2 py-1.5 font-semibold whitespace-nowrap text-right'
const td = 'px-2 py-1.5 text-right whitespace-nowrap tabular-nums'
const primera = 'sticky left-0 z-10 bg-white pl-0 pr-3 text-left!'

function Cuadro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-sm font-bold text-oscuro">{titulo}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">{children}</table>
      </div>
    </div>
  )
}

// Filas de subtotal y total en negrita con línea arriba; subtipos sangrados y en gris.
const claseFila = (nivel: 'tipologia' | 'subtipo' | 'total') =>
  nivel === 'total' ? 'border-t-2 border-slate-300 font-bold' : nivel === 'subtipo' ? 'text-gris' : 'font-semibold'

export function FotoActual({ edificio, inicio }: { edificio: Edificio; inicio: ClaveMes | null }) {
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

  const subtitulo = `UF del día: ${uf ? `$ ${n(uf, 2)}` : 'sin dato'} · inicio de renta: ${inicio ? `${etiquetaMesLarga(inicio)} (${meses} meses)` : 'sin dato'}`
  let cuerpo
  if (ea.cargando) cuerpo = <EsqueletoTabla filas={8} columnas={8} />
  else if ('error' in ea) cuerpo = <Mensaje>No se pudo leer EA: {ea.error}</Mensaje>
  else if (!us.length) cuerpo = <Mensaje>EA no tiene unidades.</Mensaje>
  else cuerpo = (
    <div className="space-y-8">
      <div className="grid gap-8 xl:grid-cols-2">
        <Cuadro titulo="Estatus actual">
          <thead className="text-[11px] text-gris uppercase"><tr className="border-b border-slate-200">
            {['Tipología', 'Total', 'Pilotos', 'Contratos', 'Otro', 'Disp.', 'Neta', 'Bruta'].map((h, i) => <th key={h} className={i ? th : `${th} ${primera}`}>{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {estatus.map((f) => (
              <tr key={f.nombre} className={f.nombre === 'Subtotal vivienda' ? 'border-t-2 border-slate-300 font-bold' : ''}>
                <td className={`${td} ${primera} font-semibold`}>{f.nombre}</td>
                <td className={td}>{f.total}</td><td className={td}>{f.pilotos || '—'}</td><td className={td}>{f.contratos}</td>
                <td className={td}>{f.otro || '—'}</td><td className={`${td} font-semibold`}>{f.disp}</td>
                <td className={td}>{pct(f.neta)}</td><td className={td}>{pct(f.bruta)}</td>
              </tr>
            ))}
          </tbody>
        </Cuadro>

        <Cuadro titulo="Canon actual">
          <thead className="text-[11px] text-gris uppercase"><tr className="border-b border-slate-200">
            {['Tipología', 'm² total', 'm² contratos', 'm² prom.', 'Canon UF', 'Canon CLP', 'UF/m²', 'Canon p90'].map((h, i) => <th key={h} className={i ? th : `${th} ${primera}`}>{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {canon.map((f) => (
              <tr key={f.nombre} className={f.nombre === 'Subtotal vivienda' ? 'border-t-2 border-slate-300 font-bold' : ''}>
                <td className={`${td} ${primera} font-semibold`}>{f.nombre}</td>
                <td className={td}>{n(f.m2Total, 1)}</td><td className={td}>{n(f.m2Contratos, 1)}</td><td className={td}>{n(f.m2Prom, 1)}</td>
                <td className={td}>{n(f.canonUF, 2)}</td><td className={`${td} font-semibold`}>{clp(f.canonCLP)}</td>
                <td className={td}>{n(f.ufm2, 3)}</td><td className={td}>{clp(f.p90)}</td>
              </tr>
            ))}
          </tbody>
        </Cuadro>
      </div>

      <Cuadro titulo="Velocidad de renta y ocupación">
        <thead className="text-[11px] text-gris">
          <tr>
            <th className={`${primera}`} colSpan={1} /><th colSpan={4} />
            {['Unidades', 'm² útiles', 'Promedio m² útiles', 'Promedio UF/m²', 'Promedio GGCC CLP', 'Promedio canon CLP'].map((g) => (
              <th key={g} colSpan={3} className="border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-bold whitespace-nowrap text-oscuro">{g}</th>
            ))}
          </tr>
          <tr className="border-b border-slate-200 uppercase">
            {['Tipología', 'Vel. renta', 'Ocup. x un.', 'Ocup. x m²', 'Ocup. x ing.'].map((h, i) => <th key={h} className={i ? th : `${th} ${primera}`}>{h}</th>)}
            {Array.from({ length: 6 }, (_, g) => ['Total', 'Renta', 'Disp.'].map((h, i) => <th key={`${g}${h}`} className={`${th} ${i === 0 ? 'border-l border-slate-200' : ''}`}>{h}</th>))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {velocidad.map((f) => {
            const tres = (t: Tripleta, ver: (v: number | null) => string) => t.map((v, i) => <td key={i} className={`${td} ${i === 0 ? 'border-l border-slate-200' : ''}`}>{ver(v)}</td>)
            return (
              <tr key={`${f.nivel}${f.nombre}`} className={claseFila(f.nivel)}>
                <td className={`${td} ${primera} ${f.nivel === 'subtipo' ? 'pl-4 font-normal' : ''}`}>{f.nombre}</td>
                <td className={td}>{n(f.velocidad, 2)}</td><td className={td}>{pct(f.ocupUnidades)}</td>
                <td className={td}>{pct(f.ocupM2)}</td><td className={td}>{pct(f.ocupIngreso)}</td>
                <Fragment>{tres(f.unidades, (v) => n(v))}</Fragment>
                <Fragment>{tres(f.m2, (v) => n(v, 1))}</Fragment>
                <Fragment>{tres(f.m2Prom, (v) => n(v, 1))}</Fragment>
                <Fragment>{tres(f.ufm2, (v) => n(v, 3))}</Fragment>
                <Fragment>{tres(f.ggcc, clp)}</Fragment>
                <Fragment>{tres(f.canon, clp)}</Fragment>
              </tr>
            )
          })}
        </tbody>
      </Cuadro>
      <p className="text-xs text-gris">Vel. renta: unidades con contrato por mes desde el inicio de renta. Disp. incluye pilotos y renta corta. Ocup. x ing.: canon de las arrendadas ÷ canon de todas (con el canon de lista de las disponibles).</p>
    </div>
  )

  return <Tarjeta titulo="Foto actual" subtitulo={subtitulo}>{cuerpo}</Tarjeta>
}
