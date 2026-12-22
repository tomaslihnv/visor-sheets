// Renovaciones: residentes cuyo contrato vence en un rango de días (hoja Vencimientos), con el estado de su renovación.
import { useMemo, useState } from 'react'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { SelectorDias } from '../ui/SelectorMes'
import { Desplegable } from '../ui/graficos'
import { tipologiasDe } from '../indicadores/evolucion/datos'
import { ESTADOS, atajosDias, plazo, renovaciones, respuestasManuales, type EstadoRenovacion } from './datos'

export function Renovaciones({ edificio }: { edificio: Edificio }) {
  const venc = useHoja(edificio, 'venc')
  const con = useHoja(edificio, 'contratos')
  const atajos = useMemo(() => atajosDias(), [])
  const [rango, setRango] = useState({ desde: atajos[0].desde, hasta: atajos[0].hasta })
  const [tipologia, setTipologia] = useState('')
  const [filtro, setFiltro] = useState<EstadoRenovacion | null>(null)

  const filasVenc = 'datos' in venc ? venc.datos : []
  const manuales = useMemo(() => respuestasManuales('datos' in con ? con.datos : []), [con])
  const todas = useMemo(() => renovaciones(filasVenc, rango.desde, rango.hasta, manuales).filter((r) => !tipologia || r.tipologia === tipologia),
    [filasVenc, rango, manuales, tipologia])
  const filas = filtro ? todas.filter((r) => r.estado === filtro) : todas
  const conteo = new Map<EstadoRenovacion, number>()
  for (const r of todas) conteo.set(r.estado, (conteo.get(r.estado) ?? 0) + 1)

  const controles = (
    <>
      <SelectorDias etiqueta="Vencen" desde={rango.desde} hasta={rango.hasta} atajos={atajos} onChange={(desde, hasta) => setRango({ desde, hasta })} />
      <Desplegable etiqueta="Tipología" valor={tipologia} opciones={tipologiasDe(filasVenc)} onChange={setTipologia} />
    </>
  )

  return (
    <Tarjeta titulo="Renovaciones" subtitulo="Residentes cuyo contrato vence en el rango elegido" controles={controles}>
      {venc.cargando ? <EsqueletoTabla filas={8} columnas={5} /> : 'error' in venc ? <Mensaje>No se pudo leer la hoja Vencimientos: {venc.error}</Mensaje> : (
        <>
          {/* Resumen por estado: cada uno filtra la lista (otro toque lo quita). */}
          <div className="mb-4 flex flex-wrap gap-2">
            <Pastilla nombre="Vencen" n={todas.length} activo={filtro === null} onClick={() => setFiltro(null)} />
            {(Object.keys(ESTADOS) as EstadoRenovacion[]).filter((e) => conteo.get(e)).map((e) => (
              <Pastilla key={e} nombre={ESTADOS[e].nombre} color={ESTADOS[e].color} n={conteo.get(e)!} activo={filtro === e} onClick={() => setFiltro(filtro === e ? null : e)} />
            ))}
          </div>
          {!filas.length ? <Mensaje>Nadie vence en este rango.</Mensaje> : (
            <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-gris">
                  <tr className="border-b border-slate-200">
                    <th className="py-2 pr-3 font-semibold">Vence</th><th className="pr-3 font-semibold">Depto.</th>
                    <th className="pr-3 font-semibold max-sm:hidden">Tipología</th><th className="pr-3 font-semibold">Titular</th><th className="font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((r, i) => (
                    <tr key={`${r.depto}-${i}`} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <p className="font-semibold tabular-nums">{r.fecha.toLocaleDateString('es-CL')}</p>
                        <p className={`text-xs ${r.dias < 0 ? 'text-gris' : r.dias <= 7 ? 'font-semibold text-red-700' : 'text-gris'}`}>{plazo(r.dias)}</p>
                      </td>
                      <td className="py-2 pr-3 font-semibold">{r.depto}<p className="text-xs font-normal text-gris sm:hidden">{r.tipologia}</p></td>
                      <td className="py-2 pr-3 max-sm:hidden">{r.tipologia}</td>
                      <td className="py-2 pr-3">{r.titular || '—'}</td>
                      <td className="py-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-oscuro">
                          <span className="h-2 w-2 rounded-full" style={{ background: ESTADOS[r.estado].color }} />
                          {r.estado === 'otro' ? r.evento : ESTADOS[r.estado].nombre}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Tarjeta>
  )
}

function Pastilla({ nombre, n, color, activo, onClick }: { nombre: string; n: number; color?: string; activo: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={activo}
      className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left ring-1 transition-colors ${activo ? 'bg-acento-suave ring-acento' : 'bg-slate-50 ring-slate-100 hover:bg-slate-100'}`}>
      {color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="text-xs font-medium text-gris">{nombre}</span>
      <span className="text-lg leading-none font-bold tabular-nums text-oscuro">{n}</span>
    </button>
  )
}
