// Renovaciones: residentes cuyo contrato vence en un rango de días (hoja Vencimientos), con el estado de su renovación.
import { useMemo, useState } from 'react'
import type { Edificio } from '../edificios'
import { useHoja, type Fila } from '../datos/hojas'
import { buscarColumna, texto } from '../datos/columnas'
import { numero } from '../datos/numeros'
import { fechaAPI, valorUF } from '../datos/uf'
import { clave } from '../datos/fechas'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { EsqueletoTabla } from '../ui/Esqueleto'
import { SelectorDias } from '../ui/SelectorMes'
import { Desplegable } from '../ui/graficos'
import { tipologiasDe } from '../indicadores/evolucion/datos'
import { ESTADOS, atajosDias, iso, buscadorContratos, plazo, renovaciones, resumenPorMes, type EstadoRenovacion, type FilaResumen, type Renovacion } from './datos'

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
  const m2 = useMemo(() => superficies('datos' in ea ? ea.datos : []), [ea])
  // Próximos 6 meses (desde el actual) con cuántos contratos vencen en cada uno; tocar uno lo muestra.
  const proximos = useMemo(() => {
    const hoy = new Date()
    return Array.from({ length: 6 }, (_, k) => {
      const desde = iso(new Date(hoy.getFullYear(), hoy.getMonth() + k, 1)), hasta = iso(new Date(hoy.getFullYear(), hoy.getMonth() + k + 1, 0))
      const n = renovaciones(filasVenc, desde, hasta).filter((r) => !tipologia || r.tipologia === tipologia).length
      return { k, desde, hasta, n, nombre: new Date(hoy.getFullYear(), hoy.getMonth() + k, 1).toLocaleDateString('es-CL', { month: 'long' }) }
    })
  }, [filasVenc, tipologia])
  const [bajando, setBajando] = useState(false)
  const bajar = async () => {
    setBajando(true)
    try {
      const [{ descargarCierre }, uf] = await Promise.all([import('./excel'), valorUF(fechaAPI(new Date()))])
      await descargarCierre(filas, { proyecto: edificio.corto, superficie: m2, uf },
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
          <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {proximos.map((p) => {
              const c = COLOR_MES[Math.min(p.k, 3)], activo = rango.desde === p.desde && rango.hasta === p.hasta
              return (
                <button key={p.desde} onClick={() => setRango({ desde: p.desde, hasta: p.hasta })} aria-pressed={activo}
                  className={`rounded-xl border-l-4 px-3 py-2 text-left transition ${activo ? 'ring-2' : 'ring-1 ring-slate-200 hover:brightness-95'}`}
                  style={{ borderLeftColor: c.fuerte, background: c.suave, ...(activo ? { ['--tw-ring-color' as string]: c.fuerte } : {}) }}>
                  <p className="text-xs font-semibold capitalize" style={{ color: c.texto }}>{p.nombre}{p.k === 0 ? ' (actual)' : ''}</p>
                  <p className="text-xl leading-tight font-bold tabular-nums text-oscuro">{p.n} <span className="text-xs font-medium text-gris">{p.n === 1 ? 'contrato' : 'contratos'}</span></p>
                </button>
              )
            })}
          </div>
          {/* Resumen por estado: cada uno filtra la lista (otro toque lo quita). */}
          <div className="mb-4 flex flex-wrap gap-2">
            <Pastilla nombre="Vencen" n={todas.length} activo={filtro === null} onClick={() => setFiltro(null)} />
            {(Object.keys(ESTADOS) as EstadoRenovacion[]).filter((e) => conteo.get(e)).map((e) => (
              <Pastilla key={e} nombre={ESTADOS[e].nombre} color={ESTADOS[e].color} n={conteo.get(e)!} activo={filtro === e} onClick={() => setFiltro(filtro === e ? null : e)} />
            ))}
          </div>
          {!todas.length ? <Mensaje>Nadie vence en este rango.</Mensaje> : (
            // Un bloque por mes: su cuadro (estado × tipología) al lado de sus unidades, para leerlos juntos.
            <div className="space-y-8">
              {resumen.meses.map((m) => {
                const delMes = filas.filter((r) => clave(r.fecha.getFullYear(), r.fecha.getMonth()) === m.mes)
                const total = m.filas[m.filas.length - 1].total
                return (
                  <section key={m.mes}>
                    <h3 className="mb-3 flex items-baseline gap-2 border-b border-slate-200 pb-2">
                      <span className="text-base font-bold capitalize text-oscuro">{m.etiqueta}</span>
                      <span className="text-xs text-gris">{total} {total === 1 ? 'vence' : 'vencen'}{filtro ? ` · ${delMes.length} ${ESTADOS[filtro].nombre.toLowerCase()}` : ''}</span>
                    </h3>
                    <div className="grid items-start gap-4 xl:grid-cols-[17rem_1fr] xl:gap-6">
                      <Cuadro tipos={resumen.tipos} filas={m.filas} />
                      {!delMes.length ? <p className="py-4 text-sm text-gris">Ninguno con este estado en el mes.</p> : (
                        <>
                          <ul className="divide-y divide-slate-100 sm:hidden">{delMes.map((r, i) => <Tarjetita key={`${r.depto}-${i}`} r={r} m2={m2.get(r.depto)} />)}</ul>
                          <Tabla filas={delMes} m2={m2} />
                        </>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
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

// Urgencia por mes: el actual en rojo, luego naranja, amarillo y desde el cuarto en verde.
const COLOR_MES = [
  { fuerte: '#dc2626', suave: '#fef2f2', texto: '#991b1b' },
  { fuerte: '#f97316', suave: '#fff7ed', texto: '#9a3412' },
  { fuerte: '#eab308', suave: '#fefce8', texto: '#854d0e' },
  { fuerte: '#16a34a', suave: '#f0fdf4', texto: '#166534' },
]

const pesos = (v: number | null) => (v === null ? '—' : `$ ${v.toLocaleString('es-CL')}`)
const dia = (d: Date) => d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '')
const aumento = (r: Renovacion) => (r.renta && r.rentaNueva ? r.rentaNueva / r.renta - 1 : null)
const pct = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1).replace('.', ',')}%`

// Cuadro del mes: estado × tipología, con totales.
function Cuadro({ tipos, filas }: { tipos: string[]; filas: FilaResumen[] }) {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200 xl:sticky xl:top-28">
      <table className="w-full text-xs tabular-nums">
        <thead className="bg-slate-50 text-gris">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Estado</th>
            {tipos.map((t) => <th key={t} className="px-1.5 py-2 text-center font-semibold">{t}</th>)}
            <th className="px-2 py-2 text-center font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const total = f.nombre === 'Total'
            return (
              <tr key={f.nombre} className={total ? 'border-t border-slate-200 bg-slate-50 font-bold' : 'border-t border-slate-100'}>
                <td className="px-3 py-1.5 whitespace-nowrap">{f.nombre}</td>
                {f.n.map((v, i) => <td key={i} className={`px-1.5 py-1.5 text-center ${v ? '' : 'text-slate-300'}`}>{v}</td>)}
                <td className="px-2 py-1.5 text-center font-bold">{f.total}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Computador: tabla compacta. Montos a la derecha; canon nuevo y aumento solo si ya renovó.
function Tabla({ filas, m2 }: { filas: Renovacion[]; m2: Map<string, number> }) {
  const th = 'px-2 py-2 font-semibold whitespace-nowrap'
  return (
    <div className="overflow-x-auto max-sm:hidden">
      <table className="w-full text-[13px] tabular-nums">
        <thead className="border-b border-slate-200 text-[11px] text-gris uppercase">
          <tr>
            <th className={`${th} pl-0 text-left`}>Depto.</th><th className={`${th} text-left`}>Titular</th><th className={`${th} text-left`}>Vence</th>
            <th className={`${th} text-right`}>m²</th><th className={`${th} text-right`}>Canon</th><th className={`${th} text-right`}>GGCC</th>
            <th className={`${th} text-right`}>Canon nuevo</th><th className={`${th} text-right`}>Aumento</th><th className={`${th} text-left`}>Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filas.map((r, i) => {
            const a = aumento(r)
            return (
              <tr key={`${r.depto}-${i}`} className="hover:bg-slate-50">
                <td className="py-1.5 pr-2 whitespace-nowrap"><span className="font-semibold">{r.depto}</span> <span className="text-xs text-gris">{r.tipologia}</span></td>
                <td className="max-w-56 truncate px-2 py-1.5" title={r.titular}>{r.titular || '—'}</td>
                <td className="px-2 py-1.5 whitespace-nowrap">{dia(r.fecha)} <span className="text-xs"><Plazo dias={r.dias} /></span></td>
                <td className="px-2 py-1.5 text-right text-gris">{m2.get(r.depto)?.toLocaleString('es-CL') ?? '—'}</td>
                <td className="px-2 py-1.5 text-right">{pesos(r.renta)}</td>
                <td className="px-2 py-1.5 text-right text-gris">{pesos(r.ggcc)}</td>
                <td className={`px-2 py-1.5 text-right ${r.rentaNueva === null ? 'text-slate-300' : ''}`}>{pesos(r.rentaNueva)}</td>
                <td className={`px-2 py-1.5 text-right font-semibold ${a === null ? 'text-slate-300' : a > 0 ? 'text-emerald-700' : a < 0 ? 'text-red-700' : 'text-gris'}`}>{a === null ? '—' : pct(a)}</td>
                <td className="py-1.5 pl-2"><Estado r={r} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Teléfono: depto. y estado; titular; vencimiento y montos.
function Tarjetita({ r, m2 }: { r: Renovacion; m2?: number }) {
  const a = aumento(r)
  return (
    <li className="py-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{r.depto} <span className="text-xs font-normal text-gris">· {r.tipologia}{m2 ? ` · ${m2.toLocaleString('es-CL')} m²` : ''}</span></p>
        <Estado r={r} />
      </div>
      <p className="truncate text-sm">{r.titular || '—'}</p>
      <div className="flex justify-between gap-2 text-xs text-gris tabular-nums">
        <span>{dia(r.fecha)} · <Plazo dias={r.dias} /></span>
        <span>{pesos(r.renta)}{r.rentaNueva !== null && <> → <span className="font-semibold text-oscuro">{pesos(r.rentaNueva)}</span>{a !== null && ` (${pct(a)})`}</>}</span>
      </div>
    </li>
  )
}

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
