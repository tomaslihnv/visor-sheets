// Morosidad: por cliente (contrato), la deuda en CLP al cierre de cada mes, con totales abajo.
import { useMemo } from 'react'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { liquidaciones, morosidad } from './datos'

const pesos = (v: number) => (v ? `$ ${Math.round(v).toLocaleString('es-CL')}` : '—')
const fecha = (d: Date | null) => (d ? d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—')

export function Morosidad({ edificio }: { edificio: Edificio }) {
  const hoja = useHoja(edificio, 'morosidad')
  const m = useMemo(() => morosidad(liquidaciones('datos' in hoja ? hoja.datos : [])), [hoja])
  const fija = 'sticky z-10 bg-white group-hover:bg-slate-50'
  const th = 'px-2 py-2 font-semibold whitespace-nowrap'
  return (
    <Tarjeta titulo="Morosidad" subtitulo="Deuda de cada cliente al cierre de cada mes (CLP). El mes actual, a hoy. Incluye intereses por atraso.">
      {hoja.cargando ? <EsqueletoTabla filas={8} columnas={6} /> : 'error' in hoja ? <Mensaje>No se pudo leer la morosidad: {hoja.error}</Mensaje>
        : !m.clientes.length ? <Mensaje>Nadie tiene deuda.</Mensaje> : (
          <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
            <table className="w-full text-[13px] tabular-nums">
              <thead className="text-[11px] text-gris uppercase">
                <tr className="border-b border-slate-200">
                  <th className={`${th} ${fija} left-0 w-16 min-w-16 pl-0 text-left`}>Unidad</th>
                  <th className={`${th} text-left`}>Titular</th>
                  <th className={`${th} text-left`}>Folio</th>
                  <th className={`${th} text-left`}>Inicio contrato</th>
                  {m.meses.map((x) => <th key={x.mes} className={`${th} text-right`}>{x.etiqueta}</th>)}
                  <th className={`${th} pr-0 text-right`} title="Parte de la deuda del último mes que es interés por atraso">De eso, interés</th>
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
                    <td className="px-2 py-1.5 whitespace-nowrap text-gris">{fecha(c.inicio)}</td>
                    {c.deuda.map((v, i) => <td key={i} className={`px-2 py-1.5 text-right whitespace-nowrap ${v ? (i === c.deuda.length - 1 ? 'font-semibold text-red-700' : '') : 'text-slate-300'}`}>{pesos(v)}</td>)}
                    <td className={`py-1.5 pl-2 text-right whitespace-nowrap ${c.interes ? 'text-gris' : 'text-slate-300'}`}>{pesos(c.interes)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 font-bold">
                  <td className={`${fija} left-0 py-2 pr-2`}>Total</td>
                  <td className="px-2 py-2 font-normal text-gris" colSpan={3}>{m.clientes.length} {m.clientes.length === 1 ? 'cliente' : 'clientes'}</td>
                  {m.totales.map((v, i) => <td key={i} className="px-2 py-2 text-right whitespace-nowrap">{pesos(v)}</td>)}
                  <td className="py-2 pl-2 text-right whitespace-nowrap">{pesos(m.interes)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
    </Tarjeta>
  )
}
