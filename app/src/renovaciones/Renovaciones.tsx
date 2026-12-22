// Renovaciones: residentes cuyo contrato vence en un rango de días (hoja Vencimientos), con el estado de su renovación.
import { useMemo, useState } from 'react'
import type { Edificio } from '../edificios'
import { useHoja, type Fila } from '../datos/hojas'
import { buscarColumna, texto } from '../datos/columnas'
import { numero } from '../datos/numeros'
import { fechaAPI, valorUF } from '../datos/uf'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { SelectorDias } from '../ui/SelectorMes'
import { Desplegable } from '../ui/graficos'
import { tipologiasDe } from '../indicadores/evolucion/datos'
import { ESTADOS, atajosDias, buscadorContratos, plazo, renovaciones, resumenPorMes, type EstadoRenovacion, type Renovacion } from './datos'

export function Renovaciones({ edificio }: { edificio: Edificio }) {
  const venc = useHoja(edificio, 'venc')
  const con = useHoja(edificio, 'contratos')
  const ea = useHoja(edificio, 'estatus')
  const atajos = useMemo(() => atajosDias(), [])
  const [rango, setRango] = useState({ desde: atajos[0].desde, hasta: atajos[0].hasta })
  const [tipologia, setTipologia] = useState('')
  const [filtro, setFiltro] = useState<EstadoRenovacion | null>(null)

  const filasVenc = 'datos' in venc ? venc.datos : []
  const buscar = useMemo(() => buscadorContratos('datos' in con ? con.datos : []), [con])
  const todas = useMemo(() => renovaciones(filasVenc, rango.desde, rango.hasta, buscar).filter((r) => !tipologia || r.tipologia === tipologia),
    [filasVenc, rango, buscar, tipologia])
  const resumen = useMemo(() => resumenPorMes(todas), [todas])
  const [bajando, setBajando] = useState(false)
  const bajar = async () => {
    setBajando(true)
    try {
      const [{ descargarCierre }, uf] = await Promise.all([import('./excel'), valorUF(fechaAPI(new Date()))])
      await descargarCierre(filas, { proyecto: edificio.corto, superficie: superficies('datos' in ea ? ea.datos : []), uf },
        `Cierre renovaciones ${edificio.corto} ${rango.desde} a ${rango.hasta}${filtro ? ` (${ESTADOS[filtro].nombre})` : ''}.xlsx`)
    } finally { setBajando(false) }
  }
  const filas = filtro ? todas.filter((r) => r.estado === filtro) : todas
  const conteo = new Map<EstadoRenovacion, number>()
  for (const r of todas) conteo.set(r.estado, (conteo.get(r.estado) ?? 0) + 1)

  const controles = (
    <>
      <SelectorDias etiqueta="Vencen" desde={rango.desde} hasta={rango.hasta} atajos={atajos} onChange={(desde, hasta) => setRango({ desde, hasta })} />
      <Desplegable etiqueta="Tipología" valor={tipologia} opciones={tipologiasDe(filasVenc)} onChange={setTipologia} />
      <button onClick={bajar} disabled={!filas.length || bajando || con.cargando || ea.cargando}
        className="flex items-center gap-1.5 rounded-lg bg-oscuro px-3 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-40">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" /></svg>
        {bajando ? 'Preparando…' : 'Descargar Excel'}
      </button>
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
          {resumen.meses.length > 0 && (
            <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {resumen.meses.map((m) => (
                <div key={m.mes} className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
                  <table className="w-full text-xs tabular-nums">
                    <thead>
                      <tr><th colSpan={resumen.tipos.length + 2} className="bg-slate-50 px-3 py-2 text-left text-sm font-bold capitalize text-oscuro">{m.etiqueta}</th></tr>
                      <tr className="border-y border-slate-200 text-gris">
                        <th />{resumen.tipos.map((t) => <th key={t} className="px-2 py-1.5 text-center font-semibold">{t}</th>)}<th className="px-2 py-1.5 text-center font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.filas.map((f) => {
                        const total = f.nombre === 'Total'
                        return (
                          <tr key={f.nombre} className={total ? 'border-t border-slate-200 bg-slate-50 font-bold' : ''}>
                            <td className="px-3 py-1.5 whitespace-nowrap">{f.nombre}</td>
                            {f.n.map((v, i) => <td key={i} className={`px-2 py-1.5 text-center ${v ? '' : 'text-slate-300'}`}>{v}</td>)}
                            <td className="px-2 py-1.5 text-center font-bold">{f.total}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
          {!filas.length ? <Mensaje>Nadie vence en este rango.</Mensaje> : (
            <>
              {/* Teléfono: una tarjeta por contrato (depto. y estado, titular, vencimiento y canon). */}
              <ul className="divide-y divide-slate-100 border-t border-slate-200 sm:hidden">
                {filas.map((r, i) => (
                  <li key={`${r.depto}-${i}`} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{r.depto} <span className="text-xs font-normal text-gris">· {r.tipologia}</span></p>
                      <Estado r={r} />
                    </div>
                    <p className="truncate text-sm">{r.titular || '—'}</p>
                    <div className="flex justify-between text-xs text-gris tabular-nums">
                      <span>{r.fecha.toLocaleDateString('es-CL')} · <Plazo dias={r.dias} /></span>
                      <span>{pesos(r.renta)}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <table className="w-full text-sm max-sm:hidden">
                <thead className="text-left text-xs text-gris">
                  <tr className="border-b border-slate-200">
                    <th className="py-2 pr-3 font-semibold">Vence</th><th className="pr-3 font-semibold">Depto.</th><th className="pr-3 font-semibold">Tipología</th>
                    <th className="pr-3 font-semibold">Titular</th><th className="pr-3 text-right font-semibold">Canon</th><th className="font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((r, i) => (
                    <tr key={`${r.depto}-${i}`} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <p className="font-semibold tabular-nums">{r.fecha.toLocaleDateString('es-CL')}</p>
                        <p className="text-xs"><Plazo dias={r.dias} /></p>
                      </td>
                      <td className="py-2 pr-3 font-semibold">{r.depto}</td>
                      <td className="py-2 pr-3">{r.tipologia}</td>
                      <td className="py-2 pr-3">{r.titular || '—'}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{pesos(r.renta)}</td>
                      <td className="py-2"><Estado r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </Tarjeta>
  )
}

// Superficie útil (m²) de cada unidad, de EA.
function superficies(ea: Fila[]): Map<string, number> {
  const h = Object.keys(ea[0] ?? {})
  const u = buscarColumna(h, (k) => k === 'UNIDAD'), m2 = buscarColumna(h, (k) => k === 'UTIL')
  const out = new Map<string, number>()
  if (u && m2) for (const f of ea) { const v = numero(f[m2]); if (v) out.set(texto(f[u]), v) }
  return out
}

const pesos = (v: number | null) => (v === null ? '—' : `$ ${v.toLocaleString('es-CL')}`)

function Estado({ r }: { r: Renovacion }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-oscuro">
      <span className="h-2 w-2 rounded-full" style={{ background: ESTADOS[r.estado].color }} />
      {r.estado === 'otro' ? r.evento : ESTADOS[r.estado].nombre}
    </span>
  )
}

// Rojo si vence en 7 días o menos (y aún no vence).
const Plazo = ({ dias }: { dias: number }) => <span className={dias >= 0 && dias <= 7 ? 'font-semibold text-red-700' : 'text-gris'}>{plazo(dias)}</span>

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
