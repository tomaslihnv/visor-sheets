// Tarifas: seguimiento de precios desde la Base histórica de arriendo (pestaña _serie). Deptos en UF/m² útil,
// estacionamientos y bodegas en UF/mes. KPI por tipología, UF/m² sin descuento vs efectiva, vacancia y variación mensual,
// y la tabla por unidad (renta actual vs hace 12 meses).
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Bar, CartesianGrid, ComposedChart, DefaultTooltipContent, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Edificio } from '../edificios'
import { useHoja } from '../datos/hojas'
import { etiquetaMes, mesActual, sumarMeses, type ClaveMes } from '../datos/fechas'
import { Datos, Mensaje, Tarjeta } from '../ui/Tarjeta'
import { Bloque, EsqueletoGrafico } from '../ui/Esqueleto'
import { Desplegable, ejeX, ejeY, leyendaArriba } from '../ui/graficos'
import { SelectorMes, Segmentado } from '../ui/SelectorMes'
import { BotonExcel } from '../ui/BotonExcel'
import { FotoActual } from './FotoActual'
import { urlDrive } from '../drive'
import { fechaAPI, ultimoDiaDelMes, valoresUF } from '../datos/uf'
import { enMoneda, monto, useCLP } from '../ui/Moneda'
import { conGGCC, enPesos, hitosPorUnidad, indicadores, mercadoEnPesos, mercadoPorMes, porUnidad, registros, serieMensual, serieMercado, serieSpot, type FilaHito, type FilaUnidad, type Indicadores, type PuntoMercado, type Registro, type Tipo } from './datos'

const TIPOS: [Tipo, string][] = [['dep', 'Deptos'], ['est', 'Estac.'], ['bod', 'Bodegas']]
// Carpeta de Drive "Bases históricas de arriendo" (solo lectura para el equipo; se pueden descargar).
const CARPETA_BASES = '1GIs5VtPwUoRqgvk4AcZfdmprtnmsBW_1'
const EFECTIVO = '#2d3334', VACANCIA = '#8a949c', MERCADO = '#d97706'

// Deptos: UF/m² con 3 decimales (0,432); estacionamientos y bodegas: UF/mes con 2. En CLP, pesos enteros.
const unidadDe = (tipo: Tipo, clp: boolean) => enMoneda(tipo === 'dep' ? 'UF/m²' : 'UF/mes', clp)
const uf = (v: number | null, tipo: Tipo, clp: boolean) => monto(v, tipo === 'dep' ? 3 : 2, clp)
const pct = (v: number | null, signo = false) =>
  v === null ? '—' : `${signo && v > 0 ? '+' : ''}${(v * 100).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const colorVar = (v: number | null) => (v === null || Math.abs(v) < 0.0005 ? 'text-gris' : v > 0 ? 'text-emerald-700' : 'text-red-700')

export function Tarifas({ edificio }: { edificio: Edificio }) {
  const hoja = useHoja(edificio, 'serie')
  const leidos = useMemo(() => registros('datos' in hoja ? hoja.datos : []), [hoja])
  // "Sumar GGCC": todo (tarjetas, gráficos, tabla y Excel) pasa a renta + gasto común. Aparece cuando la base trae ggcc.
  // Inicio de renta del edificio (velocidad de renta en la foto actual): primer mes con renta de algún depto.
  const inicioRenta = useMemo(() => leidos.filter((r) => r.tipo === 'dep' && r.renta !== null).map((r) => r.mes).sort()[0] ?? null, [leidos])
  const hayGGCC = useMemo(() => leidos.some((r) => r.ggcc !== null), [leidos])
  const [sumarGGCC, setSumarGGCC] = useState(false)
  const gg = sumarGGCC && hayGGCC
  // En CLP, cada mes de la base (en UF) se multiplica por la UF de ese mes; mientras llega, esqueleto.
  const clp = useCLP()
  const ufMes = useUFMensual(leidos, clp)
  const enMonedaVisor = useMemo(() => (clp && ufMes ? enPesos(leidos, ufMes) : leidos), [leidos, clp, ufMes])
  const regs = useMemo(() => (gg ? conGGCC(enMonedaVisor) : enMonedaVisor), [enMonedaVisor, gg])
  // "Precio spot": tarjetas, gráfico de precio, tabla y Excel pasan a los contratos cerrados cada mes (filas con hito).
  // Sin la columna hito en la base, el selector queda deshabilitado.
  const hayHitos = useMemo(() => leidos.some((r) => r.hito !== null), [leidos])
  const [precioSpot, setPrecioSpot] = useState(false)
  const sp = precioSpot && hayHitos
  const serieDe = sp ? serieSpot : serieMensual
  const tipos = TIPOS.filter(([t]) => regs.some((r) => r.tipo === t))
  const [tipoElegido, setTipo] = useState<Tipo>('dep')
  const tipo = tipos.some(([t]) => t === tipoElegido) ? tipoElegido : tipos[0]?.[0] ?? 'dep'
  const [tipologia, setTipologia] = useState('')
  const [vista, setVista] = useState<Vista>(ultimaVista)
  const [animar, setAnimar] = useState(false) // sólo tras un cambio de vista, no al cargar
  // Al cambiar, vuelve arriba para que la pastilla no quede bajo el menú fijo.
  const cambiarVista = (v: Vista) => { setAnimar(true); setVista(ultimaVista = v); scrollTo({ top: 0 }) }

  const delTipo = useMemo(() => regs.filter((r) => r.tipo === tipo), [regs, tipo])
  const tipologias = useMemo(() => (tipo === 'dep' ? [...new Set(delTipo.map((r) => r.tipologia).filter(Boolean))].sort(ordenTipologia) : []), [delTipo, tipo])
  const filtro = tipologias.includes(tipologia) ? tipologia : ''
  const grupo = useMemo(() => delTipo.filter((r) => !filtro || r.tipologia === filtro), [delTipo, filtro])

  // "Actual": último mes de la base hasta hoy. Período por defecto: 12 meses atrás.
  const meses = useMemo(() => [...new Set(regs.map((r) => r.mes))].sort(), [regs])
  const ultimo = meses.filter((m) => m <= mesActual()).at(-1) ?? meses.at(-1) ?? mesActual()
  const primero = meses[0] ?? ultimo
  const [desdeElegido, setDesde] = useState<ClaveMes | null>(null)
  const desde = [desdeElegido ?? sumarMeses(ultimo, -12), primero].sort()[1]

  const serie = useMemo(() => serieDe(grupo, filtro ? 'tipologia' : 'total'), [grupo, filtro, serieDe])
  const visible = serie.filter((p) => p.mes >= desde && p.mes <= ultimo)
  const kpis = useMemo(() => [['', delTipo] as const, ...tipologias.map((t) => [t, delTipo.filter((r) => r.tipologia === t)] as const)]
    .map(([nombre, rs]) => ({ nombre, k: indicadores(serieDe(rs as Registro[], nombre ? 'tipologia' : 'total'), desde, ultimo, sp) })), [delTipo, tipologias, desde, ultimo, serieDe, sp])
  const filas = useMemo(() => porUnidad(grupo, ultimo), [grupo, ultimo])
  const hitos = useMemo(() => (sp ? hitosPorUnidad(grupo, desde, ultimo) : []), [sp, grupo, desde, ultimo])
  // Línea de mercado (solo deptos): si la hoja falla, carga o viene vacía, el gráfico queda sin ella. Con GGCC no se
  // dibuja (el mercado es sin GGCC); en CLP, por la UF de cada mes, igual que la serie.
  const hojaMercado = useHoja(edificio, 'mercado')
  const mercadoUF = useMemo(() => (tipo === 'dep' && 'datos' in hojaMercado ? serieMercado(hojaMercado.datos, edificio.id, filtro) : []),
    [hojaMercado, edificio.id, tipo, filtro])
  const mercado = useMemo(() => (clp && ufMes ? mercadoEnPesos(mercadoUF, ufMes) : mercadoUF), [mercadoUF, clp, ufMes])

  // Interruptores Incluir GGCC y Precio spot: mismo estilo (realce de la tipología elegida).
  const interruptor = (etiqueta: string, activo: boolean, cambiar: (v: boolean) => void, clase: string, aviso?: string) => (
    <button aria-pressed={activo} onClick={() => cambiar(!activo)} disabled={!!aviso} title={aviso}
      className={`rounded-full bg-white px-4 py-1.5 text-sm font-semibold transition-colors max-sm:text-xs disabled:cursor-not-allowed disabled:opacity-50 ${clase} ${activo ? 'text-acento ring-2 ring-acento' : 'text-gris ring-1 ring-slate-200 enabled:hover:bg-slate-50 enabled:hover:text-oscuro'}`}>
      {etiqueta}
    </button>
  )
  const botonGGCC = (clase: string) => interruptor('Incluir GGCC', sumarGGCC, setSumarGGCC, clase)
  const botonSpot = (clase: string) => interruptor('Precio spot', sp, setPrecioSpot, clase, hayHitos ? undefined : 'La base histórica aún no tiene hitos')
  // En el teléfono los filtros van plegados tras un botón (con un punto si alguno no está en su valor por defecto).
  const controles = (
    <FiltrosMovil activo={gg || sp || !!filtro || tipo !== 'dep' || desdeElegido !== null}>
      {hayGGCC && botonGGCC(`py-2 sm:hidden ${hayGGCC ? '' : 'col-span-2'}`)}
      {botonSpot(`py-2 sm:hidden ${hayGGCC ? '' : 'col-span-2'}`)}
      {tipos.length > 1 && <div className="col-span-2 sm:contents [&_button]:flex-1 sm:[&_button]:flex-none">
        <Segmentado etiqueta="Unidades" valor={TIPOS.find(([t]) => t === tipo)![1]} opciones={tipos.map(([, n]) => n)}
          onChange={(n) => setTipo(TIPOS.find(([, x]) => x === n)![0])} /></div>}
      {tipo === 'dep' && <Desplegable etiqueta="Tipología" valor={filtro} opciones={tipologias} onChange={setTipologia} />}
      <SelectorMes etiqueta="Desde" valor={desde} min={primero} max={ultimo}
        atajos={[12, 24, 36].map((n) => ({ nombre: `Hace ${n} meses`, mes: [sumarMeses(ultimo, -n), primero].sort()[1] })).concat({ nombre: 'Desde el inicio', mes: primero })}
        onChange={setDesde} />
    </FiltrosMovil>
  )

  // Pastilla arriba: tarifas históricas (base histórica) o el detalle actual (cuadros de Evolución de Arriendos).
  // Al cambiar, el contenido entra con el mismo fundido corto que las páginas del menú.
  const pastilla = <Pastilla valor={vista} onChange={cambiarVista} />
  const entrar = (hijo: ReactNode) => <div key={vista} className={animar ? 'aparecer' : ''}>{hijo}</div>
  if (vista === 'actuales') return entrar(<FotoActual edificio={edificio} inicio={inicioRenta} cargandoInicio={hoja.cargando} encabezado={pastilla} />)
  // Incluir GGCC y Precio spot: junto a la pastilla (en el teléfono, dentro de los filtros).
  const encabezado = (
    <div className="flex flex-wrap items-center gap-3">
      {pastilla}
      {hayGGCC && botonGGCC('max-sm:hidden')}
      {botonSpot('max-sm:hidden')}
      <a href={urlDrive(CARPETA_BASES)} target="_blank" rel="noreferrer" title="Carpeta de Drive con las bases históricas de todos los edificios"
        className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-gris ring-1 ring-slate-200 transition-colors hover:bg-slate-50 hover:text-oscuro max-sm:text-xs sm:ml-auto">
        Bases históricas ↗
      </a>
    </div>
  )
  if (hoja.cargando || (clp && !ufMes)) return entrar(<EsqueletoHistoricas encabezado={pastilla} />)
  if (clp && !ufMes!.size) return entrar(<Tarjeta titulo="Tarifas" encabezado={pastilla}><Mensaje>No se pudo consultar la UF para pasar a pesos.</Mensaje></Tarjeta>)
  if ('error' in hoja) return entrar(<Tarjeta titulo="Tarifas" encabezado={pastilla}><Mensaje>No se pudo leer la base histórica: {hoja.error}</Mensaje></Tarjeta>)
  if (!regs.length) return entrar(<Tarjeta titulo="Tarifas" encabezado={pastilla}><Mensaje>La base histórica no tiene datos.</Mensaje></Tarjeta>)

  const titulo = (filtro || { dep: 'Todas las tipologías', est: 'Estacionamientos', bod: 'Bodegas' }[tipo]) + (gg ? ' · con GGCC' : '') + (sp ? ' · spot' : '')
  return entrar(
    <div className="space-y-6">
      <Tarjeta titulo="Tarifas" encabezado={encabezado} subtitulo={<Datos pares={[['Unidad', unidadDe(tipo, clp) + (gg ? ' + GGCC' : '')], ['Precio', sp ? 'Spot (contratos del mes)' : 'Unidades arrendadas'], ['Mes actual', etiquetaMes(ultimo)], ...(clp ? [['Conversión', 'UF de cada mes'] as [string, string]] : [])]} />} controles={controles}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-3">
          {kpis.map(({ nombre, k }) => (
            <TarjetaKpi key={nombre || 'todas'} nombre={nombre || 'Todas'} k={k} tipo={tipo} spot={sp} elegida={nombre === filtro}
              onClick={tipo === 'dep' ? () => setTipologia(nombre) : undefined} />
          ))}
        </div>
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta exportable titulo={`${unidadDe(tipo, clp)} ${sp ? (tipo === 'dep' ? 'spot sin descuento vs efectivo' : 'spot promedio') : tipo === 'dep' ? 'sin descuento vs efectiva' : 'promedio'} · ${titulo}`}>
          {visible.length ? <GraficoPrecio datos={visible} tipo={tipo} spot={sp} color={edificio.color.linea}
            mercado={gg ? undefined : { nombre: `Mercado ${edificio.comunaMercado}`, puntos: mercado }}
            aviso={gg && mercadoUF.length ? 'Mercado no disponible con GGCC' : undefined} /> : <Mensaje>Sin datos en este período.</Mensaje>}
        </Tarjeta>
        <Tarjeta exportable titulo={`Vacancia y variación · ${titulo}`}>
          {visible.length ? <GraficoVacancia datos={visible} tipo={tipo} color={edificio.color.linea} /> : <Mensaje>Sin datos en este período.</Mensaje>}
        </Tarjeta>
      </div>

      {sp ? <TablaHitos filas={hitos} tipo={tipo} desde={desde} hasta={ultimo} edificio={edificio} titulo={titulo} />
        : <TablaUnidades filas={filas} tipo={tipo} mes={ultimo} edificio={edificio} titulo={titulo} />}
    </div>
  )
}

// UF del último día de cada mes de la base (o de hoy, en el mes en curso). Un mes sin UF toma la del mes anterior
// (o la primera conocida). null mientras se consulta; mapa vacío si la consulta falló entera.
function useUFMensual(regs: Registro[], activo: boolean): Map<ClaveMes, number> | null {
  const meses = useMemo(() => [...new Set(regs.map((r) => r.mes))].sort(), [regs])
  const [uf, setUF] = useState<Map<ClaveMes, number> | null>(null)
  useEffect(() => {
    if (!activo || !meses.length) return
    let vigente = true
    const hoy = new Date()
    const fechas = meses.map((m) => { const [a, n] = m.split('-').map(Number); const d = ultimoDiaDelMes(n, a); return fechaAPI(d > hoy ? hoy : d) })
    valoresUF(fechas).then((v) => {
      if (!vigente) return
      const out = new Map<ClaveMes, number>()
      let previa: number | null = null
      meses.forEach((m, i) => { previa = v[fechas[i]] ?? previa; if (previa) out.set(m, previa) })
      const primera = meses.map((m) => out.get(m)).find(Boolean)
      if (primera) for (const m of meses) if (!out.has(m)) out.set(m, primera)
      setUF(out)
    })
    return () => { vigente = false }
  }, [meses, activo])
  return activo ? uf : null
}

type Vista = 'historicas' | 'actuales'
// La vista elegida sobrevive al cambio de edificio (la página se vuelve a montar con otra key).
let ultimaVista: Vista = 'actuales'
const VISTAS: [Vista, string, string][] = [['actuales', 'Detalle de tarifas actuales', 'Detalle actual'], ['historicas', 'Tarifas históricas', 'Históricas']]

// Selector de vista tipo interruptor: el fondo blanco marca la opción elegida (sin animación).
function Pastilla({ valor, onChange }: { valor: Vista; onChange: (v: Vista) => void }) {
  const a = valor === 'historicas'
  return (
    <div className="relative grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-semibold max-sm:w-full max-sm:text-xs sm:inline-grid" role="tablist">
      <span aria-hidden className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-sm ring-1 ring-slate-200 ${a ? 'translate-x-full' : ''}`} />
      {VISTAS.map(([v, nombre, corto]) => (
        <button key={v} role="tab" aria-selected={valor === v} onClick={() => valor !== v && onChange(v)}
          className={`relative z-10 rounded-full px-4 py-1.5 whitespace-nowrap transition-colors max-sm:px-2 ${valor === v ? 'text-oscuro' : 'text-gris hover:text-oscuro'}`}><span className="max-sm:hidden">{nombre}</span><span className="sm:hidden">{corto}</span></button>
      ))}
    </div>
  )
}

// Teléfono: botón con ícono que despliega los filtros en un panel a todo el ancho. Desde sm, los filtros van en línea.
function FiltrosMovil({ activo, children }: { activo: boolean; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-label="Filtros"
        className={`relative grid size-9 place-items-center rounded-lg bg-white ring-1 transition-colors sm:hidden ${abierto ? 'text-acento ring-acento' : 'text-oscuro ring-slate-200'}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
        </svg>
        {activo && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-acento ring-2 ring-white" />}
      </button>
      <div className={`${abierto ? 'aparecer grid' : 'hidden'} basis-full grid-cols-2 items-end gap-3 rounded-xl bg-slate-50 p-3 sm:contents`}>{children}</div>
    </>
  )
}

// Mientras se lee la base histórica: la misma estructura de la vista (datos, filtros, KPI, dos gráficos y la tabla).
function EsqueletoHistoricas({ encabezado }: { encabezado: ReactNode }) {
  const dato = (e: string) => [e, <Bloque className="mt-0.5 h-3.5 w-14" />] as [string, ReactNode]
  const control = <Bloque className="h-9 w-36 rounded-lg max-sm:hidden" />
  return (
    <div className="space-y-6" role="status" aria-label="Cargando tarifas">
      <Tarjeta titulo="Tarifas" encabezado={<div className="flex flex-wrap items-center gap-3">{encabezado}<Bloque className="h-8 w-28 rounded-full max-sm:hidden" /><Bloque className="h-8 w-28 rounded-full max-sm:hidden" /></div>} subtitulo={<Datos pares={[dato('Unidad'), dato('Mes actual')]} />}
        controles={<>{control}{control}{control}<Bloque className="size-9 rounded-lg sm:hidden" /></>}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200 sm:px-3.5">
              <Bloque className="h-3 w-16" />
              <Bloque className="mt-2 h-7 w-28" />
              <div className="mt-3 space-y-2">{Array.from({ length: 4 }, (_, j) => <div key={j} className="flex justify-between"><Bloque className="h-2.5 w-20" /><Bloque className="h-2.5 w-10" /></div>)}</div>
            </div>
          ))}
        </div>
      </Tarjeta>
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((i) => <Tarjeta key={i} titulo="" encabezado={<Bloque className="h-5 w-64 max-w-full" />}><EsqueletoGrafico tipo="lineas" /></Tarjeta>)}
      </div>
      <Tarjeta titulo="" encabezado={<Bloque className="h-5 w-72 max-w-full" />} subtitulo={<Datos pares={[dato('Actual'), dato('Comparado con')]} />}>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 10 }, (_, r) => (
            <div key={r} className="flex gap-4 py-2.5">{Array.from({ length: 7 }, (_, i) => <Bloque key={i} className="h-3 flex-1" style={{ opacity: 1 - r * 0.07 }} />)}</div>
          ))}
        </div>
      </Tarjeta>
    </div>
  )
}

// ESTUDIO, 1D…, 2D…, 3D… (por número de dormitorios); lo demás al final, alfabético.
function ordenTipologia(a: string, b: string) {
  const n = (t: string) => (/^est/i.test(t) ? 0 : parseInt(t) || 99)
  return n(a) - n(b) || a.localeCompare(b)
}

function TarjetaKpi({ nombre, k, tipo, spot, elegida, onClick }: { nombre: string; k: Indicadores; tipo: Tipo; spot: boolean; elegida: boolean; onClick?: () => void }) {
  const clp = useCLP()
  const fila = (etiqueta: string, valor: string, clase = 'text-oscuro') => (
    <div className="flex items-baseline justify-between gap-2"><span className="text-gris">{etiqueta}</span><span className={`font-semibold tabular-nums ${clase}`}>{valor}</span></div>
  )
  return (
    <button onClick={onClick} disabled={!onClick}
      className={`rounded-xl bg-white px-3 py-2.5 sm:px-3.5 text-left ring-1 transition-colors ${elegida ? 'ring-2 ring-acento' : 'ring-slate-200'} ${onClick ? 'hover:bg-slate-50' : 'cursor-default'}`}>
      <p className="text-xs font-semibold text-oscuro">{nombre}</p>
      <p className="text-xl leading-tight font-bold tabular-nums sm:text-2xl">{uf(k.sinDescuento, tipo, clp)} <span className="block text-xs font-medium text-gris">{unidadDe(tipo, clp)}{spot && ' spot'}{tipo === 'dep' && ' sin descuento'}</span></p>
      <div className="mt-2 space-y-0.5 text-[11px]">
        {tipo === 'dep' && fila(spot ? 'Spot efectivo' : 'Efectiva', uf(k.efectiva, tipo, clp))}
        {tipo === 'dep' && fila('Descuento implícito', pct(k.descuento))}
        {fila('Var. acumulada', pct(k.acumulada, true), colorVar(k.acumulada))}
        {spot ? fila('Contratos', k.mes ? `${k.contratos ?? 0} · ${etiquetaMes(k.mes)}` : '—') : fila('Vacancia', pct(k.vacancia))}
      </div>
    </button>
  )
}

type Punto = ReturnType<typeof serieMensual>[number]

// Con spot: las líneas son el spot del mes (meses sin contratos quedan unidos por la línea) y barras suaves con los
// contratos de cada mes en el eje derecho, para ver cuándo un spot sale de pocos contratos.
// Mercado: línea continua en los meses con lectura (con punto, para que se vea aunque sea un solo mes) y punteada en
// los estimados, unidas en el último mes real. Una sola entrada en la leyenda; el tooltip no repite el mes de unión.
function GraficoPrecio({ datos, tipo, spot, color, mercado, aviso }: { datos: Punto[]; tipo: Tipo; spot: boolean; color: string; mercado?: { nombre: string; puntos: PuntoMercado[] }; aviso?: string }) {
  const m = mercado ? mercadoPorMes(datos.map((p) => p.mes), mercado.puntos) : []
  const filas = datos.map((p, i) => ({ etiqueta: etiquetaMes(p.mes), sinDescuento: p.sinDescuento, efectiva: p.efectiva, contratos: p.contratos ?? null,
    mercado: m[i]?.real ?? null, mercadoEst: m[i]?.estimado ?? null, union: m[i]?.union ?? false }))
  const clp = useCLP()
  const formato = (v: number) => uf(v, tipo, clp)
  const dep = tipo === 'dep'
  const hayReal = m.some((x) => x.real !== null), hayMercado = hayReal || m.some((x) => x.estimado !== null)
  const ultimoReal = mercado?.puntos.filter((p) => !p.estimado).at(-1)
  const nota = hayMercado && ['Mercado: precios publicados sin GGCC',
    ultimoReal?.fechaDato && `último dato ${etiquetaMes(ultimoReal.fechaDato).split('-')[0]} ${ultimoReal.fechaDato.slice(0, 4)}`,
    ultimoReal?.nEdificios && `${ultimoReal.nEdificios} edificios`].filter(Boolean).join(' · ')
  return (
    <div className="aparecer">
    <div className="h-80">
      <ResponsiveContainer>
        <ComposedChart data={filas} margin={{ top: 8, right: spot ? 0 : 12, bottom: 4, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#eef0f2" />
          <XAxis dataKey="etiqueta" {...ejeX} interval="preserveStartEnd" />
          <YAxis yAxisId="uf" {...ejeY(unidadDe(tipo, clp))} allowDecimals domain={['auto', 'auto']} tickFormatter={formato} width={64} />
          {spot && <YAxis yAxisId="n" orientation="right" {...ejeY('')} allowDecimals={false} width={32} domain={[0, (max: number) => Math.max(4, max * 3)]} />}
          <Tooltip formatter={(v, nombre, e) => (nombre === 'Contratos' ? String(v) : formato(Number(v)) + (e.dataKey === 'mercadoEst' ? ' (estimado)' : ''))}
            content={(p) => <DefaultTooltipContent {...p} payload={p.payload?.filter((e) => !(e.dataKey === 'mercadoEst' && e.payload?.union))} />} />
          <Legend {...leyendaArriba} />
          {spot && <Bar yAxisId="n" dataKey="contratos" name="Contratos" fill="#e2e7ec" maxBarSize={18} radius={[3, 3, 0, 0]} />}
          <Line yAxisId="uf" dataKey="sinDescuento" name={spot ? (dep ? 'Spot sin descuento' : 'Spot promedio') : dep ? 'Sin descuento' : 'Promedio'}
            stroke={color} strokeWidth={2.5} dot={spot ? { r: 2, fill: color } : false} type="monotone" connectNulls />
          {dep && <Line yAxisId="uf" dataKey="efectiva" name={spot ? 'Spot efectivo' : 'Efectiva'} stroke={EFECTIVO} strokeWidth={2.5}
            dot={spot ? { r: 2, fill: EFECTIVO } : false} type="monotone" connectNulls />}
          {hayMercado && <Line yAxisId="uf" dataKey="mercado" name={mercado!.nombre} stroke={MERCADO} strokeWidth={2} dot={{ r: 3, fill: MERCADO, strokeWidth: 0 }}
            type="linear" connectNulls={false} legendType={hayReal ? 'line' : 'none'} />}
          {hayMercado && <Line yAxisId="uf" dataKey="mercadoEst" name={mercado!.nombre} stroke={MERCADO} strokeWidth={2} strokeDasharray="5 4" dot={false}
            type="linear" connectNulls={false} legendType={hayReal ? 'none' : 'line'} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    {(nota || aviso) && <p className="mt-1 text-xs text-gris">{nota || aviso}</p>}
    </div>
  )
}

// Vacancia (eje izquierdo 0–100 %) y variación mensual del precio (eje derecho ±3 %; lo que pase de ahí se corta).
function GraficoVacancia({ datos, tipo, color }: { datos: Punto[]; tipo: Tipo; color: string }) {
  const filas = datos.map((p) => ({
    etiqueta: etiquetaMes(p.mes),
    vacancia: p.vacancia === null ? null : p.vacancia * 100,
    variacion: p.variacion === null ? null : p.variacion * 100,
  }))
  const clp = useCLP()
  const num = (v: number, d = 1) => v.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d })
  return (
    <div className="h-80 aparecer">
      <ResponsiveContainer>
        <ComposedChart data={filas} margin={{ top: 8, right: 4, bottom: 4, left: 0 }}>
          <XAxis dataKey="etiqueta" {...ejeX} interval="preserveStartEnd" />
          <YAxis yAxisId="vac" {...ejeY('Vacancia')} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} />
          <YAxis yAxisId="var" orientation="right" {...ejeY(`Variación ${unidadDe(tipo, clp)}`)} domain={[-3, 3]} ticks={[-3, -2, -1, 0, 1, 2, 3]} allowDataOverflow
            tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}%`} label={{ ...ejeY('').label, value: `Variación ${unidadDe(tipo, clp)}`, angle: 90, position: 'insideRight' }} />
          <ReferenceLine yAxisId="var" y={0} stroke="#cbd2d9" />
          <Tooltip formatter={(v, nombre) => (nombre === 'Vacancia' ? `${num(Number(v))}%` : `${Number(v) > 0 ? '+' : ''}${num(Number(v), 2)}%`)} />
          <Legend {...leyendaArriba} />
          <Line yAxisId="vac" dataKey="vacancia" name="Vacancia" stroke={VACANCIA} strokeWidth={2} strokeDasharray="5 4" dot={false} type="monotone" />
          <Line yAxisId="var" dataKey="variacion" name="Variación mensual" stroke={color} strokeWidth={2.5} dot={false} type="monotone" connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

// Con spot: un renglón por contrato (hito) del período, con su mes, renta sin descuento, efectiva y la variación
// contra la renta anterior de la unidad.
type ColumnaHito = { k: string; nombre: string; valor: (f: FilaHito) => number | string | null; ver: (f: FilaHito) => string; cursiva?: (f: FilaHito) => boolean; clase?: (f: FilaHito) => string; solo?: Tipo }

function TablaHitos({ filas, tipo, desde, hasta, edificio, titulo }: { filas: FilaHito[]; tipo: Tipo; desde: ClaveMes; hasta: ClaveMes; edificio: Edificio; titulo: string }) {
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: 'mes', asc: false })
  const clp = useCLP()
  const columnas = ([
    { k: 'unidad', nombre: 'Unidad', valor: (f) => (/^\d+$/.test(f.unidad) ? Number(f.unidad) : f.unidad), ver: (f) => f.unidad },
    { k: 'tipologia', nombre: 'Tipología', valor: (f) => f.tipologia, ver: (f) => f.tipologia || '—', solo: 'dep' },
    { k: 'm2', nombre: 'm² útil', valor: (f) => f.m2, ver: (f) => (f.m2 === null ? '—' : f.m2.toLocaleString('es-CL', { maximumFractionDigits: 1 })), solo: 'dep' },
    { k: 'mes', nombre: 'Mes del contrato', valor: (f) => f.mes, ver: (f) => etiquetaMes(f.mes) },
    { k: 'sinDescuento', nombre: `${tipo === 'dep' ? 'Sin descuento' : 'Renta'} (${unidadDe(tipo, clp)})`, valor: (f) => f.sinDescuento, ver: (f) => uf(f.sinDescuento, tipo, clp), cursiva: (f) => f.inferido },
    { k: 'efectiva', nombre: `Efectivo (${unidadDe(tipo, clp)})`, valor: (f) => f.efectiva, ver: (f) => uf(f.efectiva, tipo, clp), cursiva: (f) => f.inferido, solo: 'dep' },
    { k: 'anterior', nombre: 'Renta anterior', valor: (f) => f.anterior, ver: (f) => uf(f.anterior, tipo, clp) },
    { k: 'variacion', nombre: 'Variación', valor: (f) => f.variacion, ver: (f) => pct(f.variacion, true), clase: (f) => colorVar(f.variacion) },
  ] as ColumnaHito[]).filter((c) => !c.solo || c.solo === tipo)
  const col = columnas.find((c) => c.k === orden.k) ?? columnas[0]
  const ordenadas = [...filas].sort((a, b) => {
    const x = col.valor(a), y = col.valor(b)
    if (x === null || x === '') return 1
    if (y === null || y === '') return -1
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })
    return orden.asc ? r : -r
  })
  const ordenar = (k: string) => setOrden((o) => ({ k, asc: o.k === k ? !o.asc : true }))
  return (
    <Tarjeta titulo={`Contratos del período · ${titulo}`} subtitulo={<Datos pares={[['Desde', etiquetaMes(desde)], ['Hasta', etiquetaMes(hasta)], ['Contratos', filas.length], ['Inferido (antes de PopEstate)', <i className="font-normal">0,000</i>]]} />}
      controles={<BotonExcel deshabilitado={!filas.length} bajar={async () => {
        const { descargarHitos } = await import('./excel')
        await descargarHitos(ordenadas, { edificio: edificio.nombre, tipo, titulo, clp }, `Tarifas spot ${edificio.corto} ${titulo} ${desde} a ${hasta}.xlsx`)
      }} />}>
      {!filas.length ? <Mensaje>Sin contratos en este período.</Mensaje> : (
        <div className="max-h-[calc(100vh-11rem)] overflow-auto">
          <table className="w-full text-[13px] tabular-nums">
            <thead className="sticky top-0 z-10 bg-white text-[11px] text-gris uppercase shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr>
                {columnas.map((c, i) => (
                  <th key={c.k} className={`px-2 py-1.5 font-semibold whitespace-nowrap ${i === 0 ? 'pl-0 text-left' : i < 2 && tipo === 'dep' ? 'text-left' : 'text-right'}`}>
                    <button onClick={() => ordenar(c.k)} className="inline-flex items-center gap-1 uppercase hover:text-oscuro">
                      {c.nombre}<span className={orden.k === c.k ? 'text-acento' : 'invisible'}>{orden.asc ? '▲' : '▼'}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordenadas.map((f) => (
                <tr key={`${f.unidad}|${f.mes}`} className="hover:bg-slate-50">
                  {columnas.map((c, i) => (
                    <td key={c.k} className={`px-2 py-1.5 whitespace-nowrap ${i === 0 ? 'pl-0 font-semibold' : i < 2 && tipo === 'dep' ? 'text-gris' : 'text-right'} ${c.cursiva?.(f) ? 'italic' : ''} ${c.clase?.(f) ?? ''}`}>{c.ver(f)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  )
}

type Columna = { k: string; nombre: string; valor: (f: FilaUnidad) => number | string | null; ver: (f: FilaUnidad) => string; cursiva?: (f: FilaUnidad) => boolean; clase?: (f: FilaUnidad) => string; solo?: Tipo }

function TablaUnidades({ filas, tipo, mes, edificio, titulo }: { filas: FilaUnidad[]; tipo: Tipo; mes: ClaveMes; edificio: Edificio; titulo: string }) {
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: 'unidad', asc: true })
  const clp = useCLP()
  const columnas = ([
    { k: 'unidad', nombre: 'Unidad', valor: (f) => (/^\d+$/.test(f.unidad) ? Number(f.unidad) : f.unidad), ver: (f) => f.unidad },
    { k: 'tipologia', nombre: 'Tipología', valor: (f) => f.tipologia, ver: (f) => f.tipologia || '—', solo: 'dep' },
    { k: 'm2', nombre: 'm² útil', valor: (f) => f.m2, ver: (f) => (f.m2 === null ? '—' : f.m2.toLocaleString('es-CL', { maximumFractionDigits: 1 })), solo: 'dep' },
    { k: 'actual', nombre: `${tipo === 'dep' ? 'Sin descuento' : 'Renta'} actual (${unidadDe(tipo, clp)})`, valor: (f) => f.actual, ver: (f) => (f.actual === null ? 'Vacante' : uf(f.actual, tipo, clp)), cursiva: (f) => f.actualInferido },
    { k: 'anterior', nombre: 'Hace 12 meses', valor: (f) => f.anterior, ver: (f) => (f.anterior === null ? 'Vacante' : uf(f.anterior, tipo, clp)), cursiva: (f) => f.anteriorInferido },
    { k: 'variacion', nombre: 'Variación', valor: (f) => f.variacion, ver: (f) => pct(f.variacion, true), clase: (f) => colorVar(f.variacion) },
    { k: 'efectiva', nombre: 'Efectiva actual', valor: (f) => f.efectiva, ver: (f) => uf(f.efectiva, tipo, clp), cursiva: (f) => f.actualInferido, solo: 'dep' },
  ] as Columna[]).filter((c) => !c.solo || c.solo === tipo)
  const col = columnas.find((c) => c.k === orden.k) ?? columnas[0]
  // Vacíos siempre al final, en cualquier sentido.
  const ordenadas = [...filas].sort((a, b) => {
    const x = col.valor(a), y = col.valor(b)
    if (x === null || x === '') return 1
    if (y === null || y === '') return -1
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })
    return orden.asc ? r : -r
  })
  const ordenar = (k: string) => setOrden((o) => ({ k, asc: o.k === k ? !o.asc : true }))

  return (
    <Tarjeta titulo={`Seguimiento de tarifas por unidad · ${titulo}`} subtitulo={<Datos pares={[['Actual', etiquetaMes(mes)], ['Comparado con', etiquetaMes(sumarMeses(mes, -12))], ['Inferido (antes de PopEstate)', <i className="font-normal">0,000</i>]]} />}
      controles={<BotonExcel deshabilitado={!filas.length} bajar={async () => {
        const { descargarTarifas } = await import('./excel')
        await descargarTarifas(ordenadas, { edificio: edificio.nombre, tipo, mes, titulo, clp }, `Tarifas ${edificio.corto} ${titulo} ${mes}.xlsx`)
      }} />}>
      {!filas.length ? <Mensaje>Sin unidades.</Mensaje> : (
        <div className="max-h-[calc(100vh-11rem)] overflow-auto">
          <table className="w-full text-[13px] tabular-nums">
            <thead className="sticky top-0 z-10 bg-white text-[11px] text-gris uppercase shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr>
                {columnas.map((c, i) => (
                  <th key={c.k} className={`px-2 py-1.5 font-semibold whitespace-nowrap ${i === 0 ? 'pl-0 text-left' : i < 2 && tipo === 'dep' ? 'text-left' : 'text-right'}`}>
                    <button onClick={() => ordenar(c.k)} className="inline-flex items-center gap-1 uppercase hover:text-oscuro">
                      {c.nombre}<span className={orden.k === c.k ? 'text-acento' : 'invisible'}>{orden.asc ? '▲' : '▼'}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordenadas.map((f) => (
                <tr key={f.unidad} className="hover:bg-slate-50">
                  {columnas.map((c, i) => (
                    <td key={c.k} className={`px-2 py-1.5 whitespace-nowrap ${i === 0 ? 'pl-0 font-semibold' : i < 2 && tipo === 'dep' ? 'text-gris' : 'text-right'}
                      ${c.cursiva?.(f) ? 'italic' : ''} ${c.clase?.(f) ?? ''} ${c.k === 'actual' && f.actual === null ? 'text-slate-400' : ''}`}>{c.ver(f)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  )
}
