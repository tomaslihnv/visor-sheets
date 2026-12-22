// Morosidad: por cliente (contrato), lo que sigue impago hoy de cada mes de vencimiento, separado en cupón, servicios
// e interés, con el total del cliente a la derecha y los totales por columna abajo.
import { Fragment, useMemo, useState } from 'react'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { Desplegable } from '../ui/graficos'
import { liquidaciones, morosidad, terminos, type Desglose } from './datos'

const pesos = (v: number) => (v ? `$ ${Math.round(v).toLocaleString('es-CL')}` : '—')
const fecha = (d: Date | null) => (d ? d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—')
const PARTES = [['cupon', 'Cupón'], ['servicios', 'Servicios'], ['interes', 'Interés'], ['total', 'Total']] as const

// Cuatro celdas de un mes (o del total). La primera lleva borde a la izquierda para separar los grupos.
function Celdas({ d, fuerte, pie }: { d: Desglose; fuerte?: boolean; pie?: boolean }) {
  return PARTES.map(([k], i) => {
    const v = d[k], total = k === 'total'
    return (
      <td key={k} className={`px-2 py-1.5 text-right whitespace-nowrap ${i === 0 ? 'border-l border-slate-200' : ''}
        ${!v ? 'text-slate-300' : pie ? '' : total ? (fuerte ? 'font-bold text-red-700' : 'font-semibold') : 'text-gris'}`}>{pesos(v)}</td>
    )
  })
}

export function Morosidad({ edificio }: { edificio: Edificio }) {
  const hoja = useHoja(edificio, 'morosidad')
  const con = useHoja(edificio, 'contratos')
  const fin = useMemo(() => terminos('datos' in con ? con.datos : []), [con])
  // Vigentes: lo que se sigue cobrando. Incobrables: lo que PopEstate ya dio por perdido.
  const [mostrar, setMostrar] = useState('')
  const m = useMemo(() => morosidad(liquidaciones('datos' in hoja ? hoja.datos : [])
    .filter((l) => !mostrar || (mostrar === 'Incobrables') === /incobrable/i.test(l.estado))), [hoja, mostrar])
  const fija = 'sticky z-10 bg-white group-hover:bg-slate-50'
  const th = 'px-2 py-1.5 font-semibold whitespace-nowrap'
  const grupo = 'border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-bold text-oscuro'
  return (
    <Tarjeta titulo="Morosidad" subtitulo="Lo que cada cliente debe hoy, según el mes en que venció cada cobro (CLP). Cupón: arriendo, gasto común y otros cargos."
      controles={<Desplegable etiqueta="Mostrar" todos="Todos" valor={mostrar} opciones={['Vigentes', 'Incobrables']} onChange={setMostrar} />}>
      {hoja.cargando ? <EsqueletoTabla filas={8} columnas={6} /> : 'error' in hoja ? <Mensaje>No se pudo leer la morosidad: {hoja.error}</Mensaje>
        : !m.clientes.length ? <Mensaje>{mostrar === 'Incobrables' ? 'No hay deuda incobrable.' : 'Nadie tiene deuda.'}</Mensaje> : (
          <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
            <table className="w-full text-[13px] tabular-nums">
              <thead className="text-[11px] text-gris">
                <tr>
                  <th colSpan={5} className={`${fija} left-0`} />
                  {m.meses.map((x) => <th key={x.mes} colSpan={4} className={`${grupo} capitalize`}>{x.etiqueta}</th>)}
                  <th colSpan={4} className={`${grupo} bg-slate-100`}>Total</th>
                </tr>
                <tr className="border-b border-slate-200 uppercase">
                  <th className={`${th} ${fija} left-0 pl-0 text-left`}>Unidad</th>
                  <th className={`${th} text-left`}>Titular</th>
                  <th className={`${th} text-left`}>Folio</th>
                  <th className={`${th} text-left`}>Término estimado</th>
                  <th className={`${th} text-left`}>Término real</th>
                  {[...m.meses.map((x) => x.mes), 'total'].map((g) => (
                    <Fragment key={g}>{PARTES.map(([k, nombre], i) => <th key={k} className={`${th} text-right ${i === 0 ? 'border-l border-slate-200' : ''}`}>{nombre}</th>)}</Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {m.clientes.map((c) => (
                  <tr key={c.folio} className="group hover:bg-slate-50">
                    <td className={`${fija} left-0 py-1.5 pr-2 font-semibold`}>{c.depto || '—'}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {c.titular || '—'}
                      {c.incobrable && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">Incobrable</span>}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-gris">{c.folio}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-gris">{fecha(fin.get(c.folio)?.estimado ?? null)}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-gris">{fecha(fin.get(c.folio)?.real ?? null)}</td>
                    {c.meses.map((d, i) => <Celdas key={i} d={d} />)}
                    <Celdas d={c.total} fuerte />
                  </tr>
                ))}
              </tbody>
              <tfoot className="font-bold">
                <tr className="border-t-2 border-slate-300">
                  <td className={`${fija} left-0 py-2 pr-2`}>Total</td>
                  <td className="px-2 py-2 font-normal text-gris" colSpan={4}>{m.clientes.length} {m.clientes.length === 1 ? 'cliente' : 'clientes'}</td>
                  {m.totales.map((d, i) => <Celdas key={i} d={d} pie />)}
                  <Celdas d={m.total} pie />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
    </Tarjeta>
  )
}
