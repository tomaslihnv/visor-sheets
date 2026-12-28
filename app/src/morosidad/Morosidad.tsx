// Morosidad: por cliente (contrato), lo que sigue impago hoy de cada mes de vencimiento, separado en canon, servicios
// (y su suma) e interés, con el total del cliente a la derecha (más meses adeudados y promedio por mes) y los totales abajo.
import { Fragment, useMemo, useState } from 'react'
import { BotonExcel } from '../ui/BotonExcel'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { Mensaje, Tarjeta } from '../ui/Tarjeta'
import { Bloque } from '../ui/Esqueleto'
import { Desplegable } from '../ui/graficos'
import { SelectorRangoMeses, type Atajo } from '../ui/SelectorMes'
import { clave, sumarMeses, type ClaveMes } from '../datos/fechas'
import { liquidaciones, mesesAdeudados, morosidad, rangoDisponible, terminos, type Desglose } from './datos'

const pesos = (v: number) => (v ? `$ ${Math.round(v).toLocaleString('es-CL')}` : '—')
const fecha = (d: Date | null) => (d ? d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—')
// Canon: arriendo, gasto común y otros cargos. Canon + servicios: todo menos el interés.
const PARTES = [
  ['Canon', (d: Desglose) => d.cupon], ['Servicios', (d: Desglose) => d.servicios],
  ['Canon + servicios', (d: Desglose) => d.cupon + d.servicios], ['Interés', (d: Desglose) => d.interes], ['Total', (d: Desglose) => d.total],
] as const

// Celdas de un mes (o del total). La primera lleva borde a la izquierda para separar los grupos. El total del
// cliente suma dos: cantidad de meses adeudados y total / meses.
function Celdas({ d, fuerte, pie, meses }: { d: Desglose; fuerte?: boolean; pie?: boolean; meses?: number }) {
  return <>{PARTES.map(([nombre, valor], i) => {
    const v = valor(d), total = nombre === 'Total'
    return (
      <td key={nombre} className={`px-2 py-1.5 text-right whitespace-nowrap ${i === 0 ? 'border-l border-slate-200' : ''}
        ${!v ? 'text-slate-300' : pie ? '' : total ? (fuerte ? 'font-bold text-red-700' : 'font-semibold') : nombre === 'Canon + servicios' ? 'font-semibold' : 'text-gris'}`}>{pesos(v)}</td>
    )
  })}
  {meses !== undefined && <>
    <td className={`px-2 py-1.5 text-right ${pie ? '' : 'font-semibold'}`}>{meses || '—'}</td>
    <td className={`px-2 py-1.5 text-right whitespace-nowrap ${pie ? '' : 'text-gris'}`}>{pesos(meses ? d.total / meses : 0)}</td>
  </>}</>
}
const EXTRA = ['Meses adeudados', 'Total / mes']

export function Morosidad({ edificio }: { edificio: Edificio }) {
  const hoja = useHoja(edificio, 'morosidad')
  const con = useHoja(edificio, 'contratos')
  const fin = useMemo(() => terminos('datos' in con ? con.datos : []), [con])
  // Vigentes: lo que se sigue cobrando. Incobrables: lo que PopEstate ya dio por perdido.
  const [mostrar, setMostrar] = useState('')
  const [pagados, setPagados] = useState('') // 'Sí': suma también lo ya pagado (cobrado), no solo lo que se debe hoy
  const liq = useMemo(() => liquidaciones('datos' in hoja ? hoja.datos : [])
    .filter((l) => !mostrar || (mostrar === 'Incobrables') === /incobrable/i.test(l.estado)), [hoja, mostrar])
  // Período: por defecto lo vencido hasta hoy; hacia adelante, los cobros ya generados que aún no vencen.
  const hoy = new Date(), actual = clave(hoy.getFullYear(), hoy.getMonth())
  const disp = useMemo(() => rangoDisponible(liq, hoy, !!pagados), [liq, pagados])
  const min = disp.min, max = [disp.max, sumarMeses(actual, 3)].sort()[1] // al menos 3 meses hacia adelante
  const [elegido, setElegido] = useState<{ desde: ClaveMes; hasta: ClaveMes } | null>(null)
  const rango = elegido ?? { desde: min, hasta: actual }
  const m = useMemo(() => morosidad(liq, new Date(), rango, !!pagados), [liq, rango.desde, rango.hasta, pagados])
  const acotar = (x: ClaveMes) => (x < min ? min : x > max ? max : x)
  const at = (nombre: string, d: ClaveMes, h: ClaveMes, grupo: string): Atajo => ({ nombre, desde: acotar(d), hasta: acotar(h), grupo })
  const atajos = [
    at('Todo lo vencido', min, actual, 'Hacia atrás'),
    at('Este mes', actual, actual, 'Hacia atrás'),
    at('Últimos 3 meses', sumarMeses(actual, -2), actual, 'Hacia atrás'),
    at('Últimos 6 meses', sumarMeses(actual, -5), actual, 'Hacia atrás'),
    at('Próximo mes', sumarMeses(actual, 1), sumarMeses(actual, 1), 'Hacia adelante'),
    at('Próximos 3 meses', sumarMeses(actual, 1), sumarMeses(actual, 3), 'Hacia adelante'),
    at('Todo (pasado y futuro)', min, max, 'Hacia adelante'),
  ]
  // Columna fija: la zona que se desliza empieza en el borde de la tabla (sin margen interno), así nada asoma a su
  // izquierda; la línea gris la separa de lo que se desliza.
  const fija = 'sticky z-10 bg-white group-hover:bg-slate-50 shadow-[inset_-1px_0_0_0_#e2e8f0]'
  const th = 'px-2 py-1.5 font-semibold whitespace-nowrap'
  const grupo = 'border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-bold text-oscuro'
  // Mientras se lee la hoja: la misma tabla (encabezados de dos filas, meses y total) con bloques en vez de cifras.
  const B = (w = 'w-14', alinear = 'ml-auto') => <Bloque className={`h-3 ${w} ${alinear}`} />
  const esqueleto = (
    <div className="overflow-hidden" role="status" aria-label="Cargando morosidad">
      <table className="w-full text-[13px]">
        <thead className="text-[11px] text-gris shadow-[inset_0_-1px_0_0_#e2e8f0]">
          <tr>
            <th /><th colSpan={4} />
            {[0, 1].map((g) => <th key={g} colSpan={PARTES.length} className={grupo}><Bloque className="mx-auto h-3 w-12" /></th>)}
            <th colSpan={PARTES.length + 2} className={`${grupo} bg-slate-100`}>Total</th>
          </tr>
          <tr className="uppercase">
            {['Unidad', 'Titular', 'Folio', 'Término estimado', 'Término real'].map((h, i) => <th key={h} className={`${th} text-left ${i ? '' : 'pl-0'}`}>{h}</th>)}
            {[0, 1, 2].map((g) => <Fragment key={g}>{PARTES.map(([nombre], i) => <th key={nombre} className={`${th} text-right ${i === 0 ? 'border-l border-slate-200' : ''}`}>{nombre}</th>)}</Fragment>)}
            {EXTRA.map((nombre) => <th key={nombre} className={`${th} text-right`}>{nombre}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {Array.from({ length: 10 }, (_, r) => (
            <tr key={r} style={{ opacity: 1 - r * 0.06 }}>
              <td className="py-2 pr-2">{B('w-8', '')}</td><td className="px-2 py-2">{B('w-24', '')}</td><td className="px-2 py-2">{B('w-14', '')}</td>
              <td className="px-2 py-2">{B('w-16', '')}</td><td className="px-2 py-2">{B('w-16', '')}</td>
              {Array.from({ length: PARTES.length * 3 + 2 }, (_, i) => <td key={i} className={`px-2 py-2 ${i % PARTES.length === 0 && i < PARTES.length * 3 ? 'border-l border-slate-200' : ''}`}>{B()}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  return (
    <Tarjeta titulo="Morosidad" cargando={hoja.cargando} controles={<>
      <SelectorRangoMeses etiqueta="Vencimiento" desde={rango.desde} hasta={rango.hasta} min={min} max={max} atajos={atajos}
        onChange={(desde, hasta) => setElegido({ desde, hasta })} />
      <Desplegable etiqueta="Mostrar" todos="Todos" valor={mostrar} opciones={['Vigentes', 'Incobrables']} onChange={setMostrar} />
      <Desplegable etiqueta="Pagados" todos="No" valor={pagados} opciones={['Sí']} onChange={setPagados} />
      <BotonExcel deshabilitado={!m.clientes.length} bajar={async () => {
        const { descargarMorosidad } = await import('./excel')
        await descargarMorosidad(m, { edificio: edificio.nombre, terminos: fin },
          `Morosidad ${edificio.corto} ${rango.desde} a ${rango.hasta}${mostrar ? ` (${mostrar})` : ''}${pagados ? ' (con pagados)' : ''}.xlsx`)
      }} />
    </>}>
      {hoja.cargando ? esqueleto : 'error' in hoja ? <Mensaje>No se pudo leer la morosidad: {hoja.error}</Mensaje>
        : !m.clientes.length ? <Mensaje>{mostrar === 'Incobrables' ? 'No hay deuda incobrable en este período.' : 'Nadie tiene deuda en este período.'}</Mensaje> : (
          <div className="max-h-[calc(100vh-11rem)] overflow-auto">
            <table className="w-full text-[13px] tabular-nums">
              <thead className="sticky top-0 z-20 bg-white text-[11px] text-gris shadow-[inset_0_-1px_0_0_#e2e8f0]">
                <tr>
                  <th className={`${fija} left-0`} /><th colSpan={4} />
                  {m.meses.map((x) => <th key={x.mes} colSpan={PARTES.length} className={`${grupo} capitalize`}>{x.etiqueta}</th>)}
                  <th colSpan={PARTES.length + 2} className={`${grupo} bg-slate-100`}>Total</th>
                </tr>
                <tr className="uppercase">
                  <th className={`${th} ${fija} left-0 pl-0 text-left`}>Unidad</th>
                  <th className={`${th} text-left`}>Titular</th>
                  <th className={`${th} text-left`}>Folio</th>
                  <th className={`${th} text-left`}>Término estimado</th>
                  <th className={`${th} text-left`}>Término real</th>
                  {[...m.meses.map((x) => x.mes), 'total'].map((g) => (
                    <Fragment key={g}>{PARTES.map(([nombre], i) => <th key={nombre} className={`${th} text-right ${i === 0 ? 'border-l border-slate-200' : ''}`}>{nombre}</th>)}</Fragment>
                  ))}
                  {EXTRA.map((nombre) => <th key={nombre} className={`${th} text-right`}>{nombre}</th>)}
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
                    <td className="px-2 py-1.5 whitespace-nowrap text-gris">{con.cargando ? <Bloque className="h-3 w-16" /> : fecha(fin.get(c.folio)?.estimado ?? null)}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-gris">{con.cargando ? <Bloque className="h-3 w-16" /> : fecha(fin.get(c.folio)?.real ?? null)}</td>
                    {c.meses.map((d, i) => <Celdas key={i} d={d} />)}
                    <Celdas d={c.total} fuerte meses={mesesAdeudados(c.meses)} />
                  </tr>
                ))}
              </tbody>
              <tfoot className="font-bold">
                <tr className="border-t-2 border-slate-300">
                  <td className={`${fija} left-0 py-2 pr-2`}>Total</td>
                  <td className="px-2 py-2 font-normal text-gris" colSpan={4}>{m.clientes.length} {m.clientes.length === 1 ? 'cliente' : 'clientes'}</td>
                  {m.totales.map((d, i) => <Celdas key={i} d={d} pie />)}
                  <Celdas d={m.total} pie meses={m.clientes.reduce((s, c) => s + mesesAdeudados(c.meses), 0)} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
    </Tarjeta>
  )
}
