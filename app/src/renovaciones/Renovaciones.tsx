// Renovaciones: residentes cuyo contrato vence en un rango de días (hoja Vencimientos), con el estado de su renovación.
import { useCLP } from '../ui/Moneda'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Edificio } from '../edificios'
import { useHoja, type Fila } from '../datos/hojas'
import { buscarColumna, texto } from '../datos/columnas'
import { numero } from '../datos/numeros'
import { fechaAPI, valorUF, valoresUF } from '../datos/uf'
import { clave } from '../datos/fechas'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { Bloque } from '../ui/Esqueleto'
import { SelectorDias } from '../ui/SelectorMes'
import { Desplegable } from '../ui/graficos'
import { BotonExcel } from '../ui/BotonExcel'
import { tipologiasDe } from '../indicadores/evolucion/datos'
import { ESTADOS, atajosDias, cifras, iso, buscadorContratos, plazo, renovaciones, resumenPorMes, type EstadoRenovacion, type FilaResumen, type Renovacion } from './datos'

export function Renovaciones({ edificio }: { edificio: Edificio }) {
  const venc = useHoja(edificio, 'venc')
  const con = useHoja(edificio, 'contratos')
  const ea = useHoja(edificio, 'estatus')
  const hojaUF = useHoja(edificio, 'uf')
  const atajos = useMemo(() => atajosDias(), [])
  const [rango, setRango] = useState({ desde: atajos[2].desde, hasta: atajos[2].hasta }) // por defecto: este mes y los dos siguientes
  const [tipologia, setTipologia] = useState('')
  const [filtro, setFiltro] = useState<EstadoRenovacion | null>(null)

  const filasVenc = 'datos' in venc ? venc.datos : []
  const buscar = useMemo(() => buscadorContratos('datos' in con ? con.datos : []), [con])
  const todas = useMemo(() => renovaciones(filasVenc, rango.desde, rango.hasta, buscar).filter((r) => !tipologia || r.tipologia === tipologia),
    [filasVenc, rango, buscar, tipologia])
  const resumen = useMemo(() => resumenPorMes(todas), [todas])
  // UF del inicio de cada contrato: de la pestaña UF de la planilla (SII). Solo lo que no esté ahí (o si la pestaña
  // no carga) se pide a mindicador.cl, que puede tardar o no responder: queda "—".
  const ufPlanilla = useMemo(() => new Map('datos' in hojaUF ? hojaUF.datos.map((f) => [f.fecha, numero(f.valor)] as const) : []), [hojaUF])
  const [ufs, setUFs] = useState<Record<string, number | null>>({})
  useEffect(() => {
    if (hojaUF.cargando) return
    let vigente = true
    const fechas = todas.flatMap((r) => [r.inicio, r.inicioNueva]).filter((d): d is Date => !!d).map(fechaAPI).filter((f) => !ufPlanilla.get(f))
    if (fechas.length) valoresUF(fechas).then((v) => vigente && setUFs((a) => ({ ...a, ...v })))
    return () => { vigente = false }
  }, [todas, hojaUF.cargando, ufPlanilla])
  const ufDe = useCallback((d: Date | null) => (d ? ufPlanilla.get(fechaAPI(d)) ?? ufs[fechaAPI(d)] ?? null : null), [ufPlanilla, ufs])
  const m2 = useMemo(() => columnaEA('datos' in ea ? ea.datos : [], 'UTIL', numero), [ea])
  const tipos = useMemo(() => columnaEA('datos' in ea ? ea.datos : [], 'TIPO', texto), [ea])
  // Próximos 6 meses (desde el actual) con cuántos contratos vencen en cada uno; tocar uno lo muestra.
  const proximos = useMemo(() => {
    const hoy = new Date()
    return Array.from({ length: 6 }, (_, k) => {
      const desde = iso(new Date(hoy.getFullYear(), hoy.getMonth() + k, 1)), hasta = iso(new Date(hoy.getFullYear(), hoy.getMonth() + k + 1, 0))
      const n = renovaciones(filasVenc, desde, hasta).filter((r) => !tipologia || r.tipologia === tipologia).length
      return { k, desde, hasta, n, nombre: new Date(hoy.getFullYear(), hoy.getMonth() + k, 1).toLocaleDateString('es-CL', { month: 'long' }) }
    })
  }, [filasVenc, tipologia])
  const bajar = async () => {
    const [{ descargarCierre }, valor] = await Promise.all([import('./excel'), valorUF(fechaAPI(new Date()))])
    await descargarCierre(filas, { proyecto: edificio.corto, superficie: m2, uf: valor },
      `Cierre renovaciones ${edificio.corto} ${rango.desde} a ${rango.hasta}${filtro ? ` (${ESTADOS[filtro].nombre})` : ''}.xlsx`)
  }
  const filas = filtro ? todas.filter((r) => r.estado === filtro) : todas
  const conteo = new Map<EstadoRenovacion, number>()
  for (const r of todas) conteo.set(r.estado, (conteo.get(r.estado) ?? 0) + 1)
  // Filtro por estado: solo los que hay en el rango, con cuántos.
  const presentes = (Object.keys(ESTADOS) as EstadoRenovacion[]).filter((e) => conteo.get(e))
  const etiquetaEstado = (e: EstadoRenovacion) => `${ESTADOS[e].nombre} · ${conteo.get(e) ?? 0}`

  const controles = (
    <>
      <SelectorDias etiqueta="Vencen" desde={rango.desde} hasta={rango.hasta} atajos={atajos} onChange={(desde, hasta) => setRango({ desde, hasta })} />
      <Desplegable etiqueta="Tipología" valor={tipologia} opciones={tipologiasDe(filasVenc)} onChange={setTipologia} />
      <Desplegable etiqueta="Estado" todos={`Todos · ${todas.length}`} valor={filtro ? etiquetaEstado(filtro) : ''}
        opciones={presentes.map(etiquetaEstado)} onChange={(v) => setFiltro(presentes.find((e) => etiquetaEstado(e) === v) ?? null)} />
      <BotonExcel bajar={bajar} deshabilitado={!filas.length || con.cargando || ea.cargando} />
    </>
  )

  return (
    <Tarjeta titulo="Renovaciones" subtitulo="Residentes cuyo contrato vence en el rango elegido" controles={controles} cargando={venc.cargando || con.cargando}>
      {'error' in venc ? <Mensaje>No se pudo leer la hoja Vencimientos: {venc.error}</Mensaje> : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {venc.cargando ? Array.from({ length: 6 }, (_, k) => (
              <div key={k} className="rounded-xl border-l-4 border-slate-200 px-3 py-2 ring-1 ring-slate-200">
                <Bloque className="h-3 w-16" /><Bloque className="mt-1.5 h-5 w-20" />
              </div>
            )) : proximos.map((p) => {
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
          {/* Cuadros y detalle esperan sus hojas (contratos para el estado, EA para m² y tipología, UF para los valores en UF). */}
          {venc.cargando || con.cargando || ea.cargando || hojaUF.cargando ? <EsqueletoDetalle /> : !todas.length ? <Mensaje>Nadie vence en este rango.</Mensaje> : (
            <>
            {/* Cuadros de todos los meses juntos arriba, para compararlos; si no caben, se deslizan de lado. */}
            <div className="mb-6 flex snap-x gap-4 overflow-x-auto pb-2">
              {resumen.meses.map((m) => (
                <div key={m.mes} className="min-w-[20rem] shrink-0 snap-start">
                  <p className="mb-1.5 text-sm font-bold capitalize text-oscuro">{m.etiqueta}</p>
                  <Cuadro tipos={resumen.tipos} filas={m.filas} />
                </div>
              ))}
            </div>
            {/* Debajo, las unidades de cada mes. */}
            <div className="space-y-4">
              {resumen.meses.map((m) => {
                const delMes = filas.filter((r) => clave(r.fecha.getFullYear(), r.fecha.getMonth()) === m.mes)
                const total = m.filas[m.filas.length - 1].total
                return (
                  // Cerrado por defecto: se abre al hacer clic en el mes.
                  <details key={m.mes} className="group">
                    <summary className="flex cursor-pointer list-none items-baseline gap-2 border-b border-slate-200 pb-2 group-open:mb-3 [&::-webkit-details-marker]:hidden">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="self-center text-gris transition-transform group-open:rotate-90" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
                      <span className="text-base font-bold capitalize text-oscuro">{m.etiqueta}</span>
                      <span className="text-xs text-gris">{total} {total === 1 ? 'vence' : 'vencen'}{filtro ? ` · ${delMes.length} ${ESTADOS[filtro].nombre.toLowerCase()}` : ''}</span>
                    </summary>
                    <div>
                      {!delMes.length ? <p className="py-4 text-sm text-gris">Ninguno con este estado en el mes.</p> : (
                        <>
                          <ul className="divide-y divide-slate-100 sm:hidden">{delMes.map((r, i) => <Tarjetita key={`${r.depto}-${i}`} r={r} m2={m2.get(r.depto)} />)}</ul>
                          <Tabla filas={delMes} m2={m2} tipos={tipos} ufDe={ufDe} />
                        </>
                      )}
                    </div>
                  </details>
                )
              })}
            </div>
            </>
          )}
        </>
      )}
    </Tarjeta>
  )
}

// Mientras cargan: un cuadro resumen del mes y, debajo, el título y las filas del detalle, como quedarán.
function EsqueletoDetalle() {
  return (
    <div role="status" aria-label="Cargando renovaciones">
      <div className="mb-6 w-80 max-w-full">
        <Bloque className="mb-2 h-4 w-28" />
        <div className="space-y-2.5 rounded-xl p-3 ring-1 ring-slate-200">
          {Array.from({ length: 7 }, (_, i) => <div key={i} className="flex justify-between gap-4"><Bloque className="h-3 w-32" /><Bloque className="h-3 w-24" /></div>)}
        </div>
      </div>
      <div className="mb-3 flex items-baseline gap-2 border-b border-slate-200 pb-2"><Bloque className="h-4 w-32" /><Bloque className="h-3 w-14" /></div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: 8 }, (_, r) => (
          <div key={r} className="flex gap-4 py-2.5" style={{ opacity: 1 - r * 0.07 }}>{Array.from({ length: 10 }, (_, i) => <Bloque key={i} className="h-3 flex-1" />)}</div>
        ))}
      </div>
    </div>
  )
}

// Unidad -> valor de una columna de Estatus Actual (UTIL = m² útiles, TIPO = tipología).
function columnaEA<T>(ea: Fila[], nombre: string, leer: (v: string | undefined) => T | null): Map<string, T> {
  const h = Object.keys(ea[0] ?? {})
  const u = buscarColumna(h, (k) => k === 'UNIDAD'), c = buscarColumna(h, (k) => k === nombre)
  const out = new Map<string, T>()
  if (u && c) for (const f of ea) { const v = leer(f[c]); if (v) out.set(texto(f[u]), v) }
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
const ddmmaa = (d: Date) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getFullYear()).slice(2)}`
const pct = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1).replace('.', ',')}%`

// Cuadro del mes: estado × tipología, con totales.
function Cuadro({ tipos, filas }: { tipos: string[]; filas: FilaResumen[] }) {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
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

// Computador: las columnas de la planilla de cierre. Vence y Unidad quedan fijas al deslizar de lado; lo "nuevo"
// solo aparece si PopEstate ya tiene el contrato renovado.
function Tabla({ filas, m2, tipos, ufDe }: { filas: Renovacion[]; m2: Map<string, number>; tipos: Map<string, string>; ufDe: (d: Date | null) => number | null }) {
  const base = 'px-1.5 py-1.5 font-semibold whitespace-nowrap', th = `${base} text-right`, thIzq = `${base} text-left`
  const ancho1 = 'w-[9.5rem] min-w-[9.5rem] max-w-[9.5rem]' // ancho exacto: la columna Unidad queda fija justo después
  const grupo = 'border-x border-slate-200 bg-slate-100 px-2 py-1 text-center font-bold text-oscuro'
  const n = (v: number | null, d = 2) => (v === null ? '—' : v.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }))
  const celda = (v: string, extra = '') => <td className={`px-1.5 py-1.5 text-right whitespace-nowrap ${v === '—' ? 'text-slate-300' : ''} ${extra}`}>{v}</td>
  const porc = (v: number | null, negrita = false) => (
    <td className={`px-1.5 py-1.5 text-right whitespace-nowrap ${negrita ? 'font-bold' : 'font-semibold'} ${v === null ? 'text-slate-300' : v > 0 ? 'text-emerald-700' : v < 0 ? 'text-red-700' : 'text-gris'}`}>{v === null ? '—' : pct(v)}</td>
  )
  // Columnas fijas: la zona que se desliza empieza en el borde de la tabla (sin margen interno), así nada asoma a su
  // izquierda; la segunda lleva la línea que las separa de lo que se desliza.
  const fija = 'sticky z-10 bg-white group-hover:bg-slate-50', divide = 'shadow-[inset_-1px_0_0_0_#e2e8f0]'
  // En CLP no van las columnas en UF (repetirían las de pesos) y el canon por m² queda en pesos.
  const pm2 = (v: number | null) => pesos(v === null ? null : Math.round(v))
  const clp = useCLP(), ufm2 = clp ? 'CLP/m²' : 'UF/m²', nota = clp ? null : <span className="font-normal text-gris">· UF al inicio de cada contrato</span>
  return (
    <div className="overflow-x-auto max-sm:hidden">
      <table className="w-full text-[13px] tabular-nums">
        <thead className="text-[11px] text-gris">
          <tr>
            <th colSpan={2} className={`${fija} left-0`} /><th colSpan={4} />
            <th colSpan={clp ? 4 : 5} className={grupo}>Canon {nota}</th>
            <th />
            <th colSpan={clp ? 4 : 6} className={grupo}>GGCC {nota}</th>
            <th />
          </tr>
          <tr className="border-b border-slate-200 uppercase">
            <th className={`${thIzq} ${fija} ${ancho1} left-0 pl-0`}>Vence</th>
            <th className={`${thIzq} ${fija} ${divide} left-[9.5rem]`}>Un. anterior</th><th className={thIzq}>Un. nueva</th>
            <th className={thIzq}>Tipología anterior</th><th className={thIzq}>Tipología nueva</th><th className={thIzq}>Renueva</th>
            <th className={th}>Anterior CLP</th>{!clp && <th className={th}>Anterior UF</th>}<th className={th}>Nuevo CLP</th><th className={th}>{ufm2}</th><th className={th}>Aumento</th>
            <th className={th}>Superficie m²</th>
            <th className={th}>Anterior CLP</th>{!clp && <th className={th}>Anterior UF</th>}<th className={th}>Nuevo CLP</th>{!clp && <th className={th}>Nuevo UF</th>}<th className={th}>{ufm2}</th><th className={th}>Aumento</th>
            <th className={`${th} pr-0`}>Aumento total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filas.map((r, i) => {
            // Lo nuevo (UF/m²) se mide con la superficie de la unidad nueva; distinto de la anterior se marca en ámbar.
            const nueva = r.deptoNuevo ?? r.depto, sup = m2.get(r.depto) ?? null, supNueva = m2.get(nueva) ?? null
            const tipoNuevo = r.deptoNuevo ? (r.deptoNuevo === r.depto ? r.tipologia : tipos.get(r.deptoNuevo) ?? '—') : null
            const c = clp ? cifras(r, supNueva, 1) : cifras(r, supNueva, ufDe(r.inicio), ufDe(r.inicioNueva)), cambia = 'font-semibold text-amber-700'
            return (
              <tr key={`${r.depto}-${i}`} className="group hover:bg-slate-50">
                <td className={`${fija} ${ancho1} left-0 py-1.5 pr-2 whitespace-nowrap`}><Plazo dias={r.dias} mayuscula /> <span className="text-xs text-gris">| {ddmmaa(r.fecha)}</span></td>
                <td className={`${fija} ${divide} left-[9.5rem] px-2 py-1.5 font-semibold`}>{r.depto}</td>
                <td className={`px-2 py-1.5 ${r.deptoNuevo && r.deptoNuevo !== r.depto ? cambia : r.deptoNuevo ? '' : 'text-slate-300'}`}>{r.deptoNuevo ?? '—'}</td>
                <td className="px-2 py-1.5">{r.tipologia}</td>
                <td className={`px-2 py-1.5 ${tipoNuevo && tipoNuevo !== r.tipologia ? cambia : tipoNuevo ? '' : 'text-slate-300'}`}>{tipoNuevo ?? '—'}</td>
                <td className="px-2 py-1.5"><Estado r={r} /></td>
                {celda(pesos(r.renta))}{!clp && celda(n(c.canonUF))}{celda(pesos(r.rentaNueva), 'font-semibold')}{celda(clp ? pm2(c.canonNuevoUFm2) : n(c.canonNuevoUFm2, 3))}{porc(c.aumentoCanon)}
                {celda(supNueva !== null && sup !== null && supNueva !== sup ? `${n(sup, 1)} → ${n(supNueva, 1)}` : n(sup ?? supNueva, 1), 'text-gris')}
                {celda(pesos(r.ggcc))}{!clp && celda(n(c.ggccUF))}{celda(pesos(r.ggccNueva), 'font-semibold')}{!clp && celda(n(c.ggccNuevoUF))}{celda(clp ? pm2(c.ggccUFm2) : n(c.ggccUFm2, 3))}{porc(c.aumentoGGCC)}
                {porc(c.aumentoTotal, true)}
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
        <p className="font-semibold">{r.depto}{r.deptoNuevo && r.deptoNuevo !== r.depto && <span className="text-amber-700"> → {r.deptoNuevo}</span>} <span className="text-xs font-normal text-gris">· {r.tipologia}{m2 ? ` · ${m2.toLocaleString('es-CL')} m²` : ''}</span></p>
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
const Plazo = ({ dias, mayuscula }: { dias: number; mayuscula?: boolean }) => {
  const t = plazo(dias)
  return <span className={dias >= 0 && dias <= 7 ? 'font-semibold text-red-700' : 'text-gris'}>{mayuscula ? t[0].toUpperCase() + t.slice(1) : t}</span>
}

