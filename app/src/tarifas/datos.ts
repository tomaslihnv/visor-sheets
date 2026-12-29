// Tarifas: evolución de precios por unidad y mes, desde la pestaña oculta "_serie" de la Base histórica de arriendo
// de cada edificio (una fila por unidad y mes, incluidos los meses vacantes; la entrega apps-script/Codigo.gs).
// Deptos en UF/m² útil (promedios ponderados por m² útil); estacionamientos y bodegas en UF/mes (sin ponderar).
import type { Fila } from '../datos/hojas'
import { numero } from '../datos/numeros'
import { sumarMeses, type ClaveMes } from '../datos/fechas'

export type Tipo = 'dep' | 'est' | 'bod'

export interface Registro {
  tipo: Tipo; unidad: string; tipologia: string; m2: number | null; mes: ClaveMes
  renta: number | null // null = vacante ese mes
  efectiva: number | null
  inferido: boolean
  // Vacancia (0..1) que calcula la base, repetida en cada fila del mes: en su tipología y en todo su tipo.
  // null si la base aún no trae esas columnas (el visor la calcula como respaldo).
  vacTipologia: number | null
  vacTotal: number | null
  ggcc: number | null // gasto común en la misma unidad que la renta; null si la base aún no trae la columna
  // Hito: ese mes la renta ya refleja un contrato nuevo, una renovación o un cambio de unidades (base del precio spot).
  // null si la base aún no trae la columna.
  hito: boolean | null
}

// La base se lee con getValues(): los números llegan con punto decimal ("0.4321"). numero() espera formato chileno
// (el punto es separador de miles), así que solo se usa si el texto no es un número simple.
export function cifra(texto: string | undefined): number | null {
  const s = (texto ?? '').trim()
  if (s === '') return null
  return /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(s) ? Number(s) : numero(s)
}

export function registros(filas: Fila[]): Registro[] {
  return filas.flatMap((f) => {
    const tipo = (f.tipo ?? '').trim().toLowerCase() as Tipo
    const mes = (f.mes ?? '').trim().slice(0, 7)
    if (!['dep', 'est', 'bod'].includes(tipo) || !/^\d{4}-\d{2}$/.test(mes) || !(f.unidad ?? '').trim()) return []
    const r = cifra(f.renta), renta = r === 0 ? null : r // renta 0 = vacante
    return [{
      tipo, unidad: f.unidad.trim(), tipologia: (f.tipologia ?? '').trim(), m2: cifra(f.m2_util), mes,
      renta, efectiva: renta === null ? null : cifra(f.renta_efectiva) ?? renta,
      inferido: cifra(f.inferido) === 1,
      vacTipologia: cifra(f.vacancia_tipologia), vacTotal: cifra(f.vacancia_total),
      ggcc: renta === null ? null : cifra(f.ggcc),
      hito: f.hito === undefined || f.hito.trim() === '' ? null : cifra(f.hito) === 1,
    }]
  })
}

// Renta + gasto común (sin descuento y efectiva; el GGCC no tiene descuentos). Unidades sin GGCC quedan igual.
export const conGGCC = (regs: Registro[]): Registro[] =>
  regs.map((r) => (r.renta === null || r.ggcc === null ? r : { ...r, renta: r.renta + r.ggcc, efectiva: (r.efectiva ?? r.renta) + r.ggcc }))

// En pesos: renta, efectiva y GGCC por la UF de su mes (la base viene en UF).
export const enPesos = (regs: Registro[], uf: Map<ClaveMes, number>): Registro[] =>
  regs.map((r) => {
    const k = uf.get(r.mes)
    const x = (v: number | null) => (v === null || !k ? v : v * k)
    return { ...r, renta: x(r.renta), efectiva: x(r.efectiva), ggcc: x(r.ggcc) }
  })

// Peso de una unidad en los promedios: m² útil en deptos; 1 en estacionamientos y bodegas.
const peso = (r: Registro) => (r.tipo === 'dep' ? r.m2 ?? 0 : 1)

// Promedio ponderado de pares [valor, peso]; null si no hay peso.
export function ponderado(pares: [number, number][]): number | null {
  let suma = 0, pesos = 0
  for (const [v, w] of pares) { suma += v * w; pesos += w }
  return pesos > 0 ? suma / pesos : null
}

// Variación mensual de cada unidad: renta del mes ÷ su última renta conocida (de cualquier mes anterior) − 1.
// Clave `${unidad}|${mes}`. Solo existe si la unidad tiene renta ese mes y alguna antes.
export function variaciones(regs: Registro[]): Map<string, number> {
  const out = new Map<string, number>()
  const porUnidad = new Map<string, Registro[]>()
  for (const r of regs) porUnidad.set(r.unidad, [...(porUnidad.get(r.unidad) ?? []), r])
  for (const [unidad, rs] of porUnidad) {
    let ultima: number | null = null
    for (const r of [...rs].sort((a, b) => a.mes.localeCompare(b.mes))) {
      if (r.renta === null) continue
      if (ultima) out.set(`${unidad}|${r.mes}`, r.renta / ultima - 1)
      ultima = r.renta
    }
  }
  return out
}

export interface PuntoMes {
  mes: ClaveMes
  sinDescuento: number | null // promedio de las unidades arrendadas
  efectiva: number | null
  vacancia: number | null // 0..1: unidades sin renta / unidades
  variacion: number | null // variación mensual ponderada de las unidades que tienen variación ese mes
  contratos?: number // sólo en la serie spot: contratos (hitos) del mes que entran al cálculo
}

// Serie mensual de un grupo de unidades (ya filtrado por tipo y tipología). La vacancia viene de la base:
// vacancia_total si el grupo es todo el tipo ("Todas"), vacancia_tipologia si es una tipología. Si la base no la trae,
// se calcula: unidades sin renta ÷ unidades.
export function serieMensual(regs: Registro[], vacancia: 'tipologia' | 'total' = 'total'): PuntoMes[] {
  const vars = variaciones(regs)
  const porMes = new Map<ClaveMes, Registro[]>()
  for (const r of regs) porMes.set(r.mes, [...(porMes.get(r.mes) ?? []), r])
  return [...porMes].sort(([a], [b]) => a.localeCompare(b)).map(([mes, rs]) => {
    const arrendadas = rs.filter((r) => r.renta !== null)
    const conVar = arrendadas.filter((r) => vars.has(`${r.unidad}|${mes}`))
    return {
      mes,
      sinDescuento: ponderado(arrendadas.map((r) => [r.renta!, peso(r)])),
      efectiva: ponderado(arrendadas.map((r) => [r.efectiva!, peso(r)])),
      vacancia: rs.map((r) => (vacancia === 'total' ? r.vacTotal : r.vacTipologia)).find((v) => v !== null)
        ?? (rs.length ? (rs.length - arrendadas.length) / rs.length : null),
      variacion: ponderado(conVar.map((r) => [vars.get(`${r.unidad}|${mes}`)!, peso(r)])),
    }
  })
}

export interface Indicadores {
  mes: ClaveMes | null // mes del valor "actual" (en spot, el último con contratos)
  contratos: number | null // sólo en spot
  sinDescuento: number | null; efectiva: number | null
  descuento: number | null // 1 − efectivo / sinDescuento
  acumulada: number | null // sinDescuento actual / sinDescuento al inicio del período − 1
  vacancia: number | null
}

// KPI de un grupo: "actual" es el último mes de la serie hasta `hasta`; la variación acumulada se mide desde `desde`.
// En spot, "actual" es el último mes con contratos y la variación compara el primer y el último spot con contratos.
export function indicadores(serie: PuntoMes[], desde: ClaveMes, hasta: ClaveMes, spot = false): Indicadores {
  const hastaHoy = serie.filter((p) => p.mes <= hasta)
  const actual = spot ? hastaHoy.filter((p) => p.sinDescuento !== null).at(-1) : hastaHoy.at(-1)
  const inicio = hastaHoy.find((p) => p.mes >= desde && p.sinDescuento !== null)
  const sinDescuento = actual?.sinDescuento ?? null, efectiva = actual?.efectiva ?? null
  return {
    mes: actual?.mes ?? null, contratos: actual?.contratos ?? null,
    sinDescuento, efectiva,
    descuento: sinDescuento && efectiva !== null ? 1 - efectiva / sinDescuento : null,
    acumulada: sinDescuento && inicio?.sinDescuento ? sinDescuento / inicio.sinDescuento - 1 : null,
    vacancia: actual?.vacancia ?? null,
  }
}

export interface FilaUnidad {
  unidad: string; tipologia: string; m2: number | null
  actual: number | null; actualInferido: boolean
  anterior: number | null; anteriorInferido: boolean // hace 12 meses
  variacion: number | null
  efectiva: number | null
}

// Seguimiento por unidad al mes `mes`: renta actual, la de 12 meses antes y su variación.
export function porUnidad(regs: Registro[], mes: ClaveMes): FilaUnidad[] {
  const antes = sumarMeses(mes, -12)
  const unidades = new Map<string, { hoy?: Registro; antes?: Registro; base: Registro }>()
  for (const r of regs) {
    const u = unidades.get(r.unidad) ?? { base: r }
    if (r.mes === mes) u.hoy = r
    if (r.mes === antes) u.antes = r
    unidades.set(r.unidad, u)
  }
  return [...unidades.values()].map(({ hoy, antes: a, base }) => {
    const actual = hoy?.renta ?? null, anterior = a?.renta ?? null
    return {
      unidad: base.unidad, tipologia: base.tipologia, m2: base.m2,
      actual, actualInferido: !!hoy?.inferido, anterior, anteriorInferido: !!a?.inferido,
      variacion: actual !== null && anterior ? actual / anterior - 1 : null,
      efectiva: hoy?.efectiva ?? null,
    }
  })
}

// ── Precio spot ──────────────────────────────────────────────────────────────────
// Tarifa de los contratos que se cerraron en el mes (filas con hito y renta), no del stock arrendado: en deptos
// ponderada por m² útil; en estacionamientos y bodegas, promedio simple. Mes sin contratos: sin valor (null).
// Con GGCC, basta pasar los registros por conGGCC antes: suma el ggcc de las mismas filas.
export interface PuntoSpot { sinDescuento: number | null; efectiva: number | null; contratos: number }

export function spotMensual(regs: Registro[]): Map<ClaveMes, PuntoSpot> {
  const out = new Map<ClaveMes, PuntoSpot>()
  for (const r of regs) if (!out.has(r.mes)) out.set(r.mes, { sinDescuento: null, efectiva: null, contratos: 0 })
  const porMes = new Map<ClaveMes, Registro[]>()
  for (const r of regs) if (r.hito && r.renta !== null && peso(r) > 0) porMes.set(r.mes, [...(porMes.get(r.mes) ?? []), r])
  for (const [mes, rs] of porMes) out.set(mes, {
    sinDescuento: ponderado(rs.map((r) => [r.renta!, peso(r)])),
    efectiva: ponderado(rs.map((r) => [r.efectiva ?? r.renta!, peso(r)])),
    contratos: rs.length,
  })
  return out
}

// Serie para el gráfico y las tarjetas con el selector spot: precio = spot del mes (vacancia y variación, del stock).
export function serieSpot(regs: Registro[], vacancia: 'tipologia' | 'total' = 'total'): PuntoMes[] {
  const spot = spotMensual(regs)
  return serieMensual(regs, vacancia).map((p) => {
    const s = spot.get(p.mes)!
    return { ...p, sinDescuento: s.sinDescuento, efectiva: s.efectiva, contratos: s.contratos }
  })
}

export interface FilaHito {
  unidad: string; tipologia: string; m2: number | null; mes: ClaveMes
  sinDescuento: number; efectiva: number | null; inferido: boolean
  anterior: number | null // última renta de la unidad antes del contrato
  variacion: number | null
}

// Contratos (hitos) del período [desde, hasta], uno por fila, con su variación contra la renta anterior de la unidad.
export function hitosPorUnidad(regs: Registro[], desde: ClaveMes, hasta: ClaveMes): FilaHito[] {
  const porUnidad = new Map<string, Registro[]>()
  for (const r of regs) porUnidad.set(r.unidad, [...(porUnidad.get(r.unidad) ?? []), r])
  const out: FilaHito[] = []
  for (const rs of porUnidad.values()) {
    let ultima: number | null = null
    for (const r of [...rs].sort((a, b) => a.mes.localeCompare(b.mes))) {
      if (r.renta === null) continue
      if (r.hito && r.mes >= desde && r.mes <= hasta) out.push({
        unidad: r.unidad, tipologia: r.tipologia, m2: r.m2, mes: r.mes, sinDescuento: r.renta, efectiva: r.efectiva, inferido: r.inferido,
        anterior: ultima, variacion: ultima ? r.renta / ultima - 1 : null,
      })
      ultima = r.renta
    }
  }
  return out
}

// ── Línea de mercado ─────────────────────────────────────────────────────────────
// Pestaña "_mercado" de la planilla única de mercado (la misma para los tres edificios; la entrega apps-script/Codigo.gs):
// arriendo publicado por m² útil, sin GGCC, en la comuna del edificio. estimado = 1: ese mes no hubo lectura y se
// repite la última.
export interface PuntoMercado { mes: ClaveMes; valor: number; estimado: boolean; fechaDato: ClaveMes | null; nEdificios: number | null }

// Tipología del visor → la de la planilla de mercado. Sin filtro: TODAS. ESTUDIO → EST; "1D+1B", "1D-1B A" → 1D1B;
// "2D-2B M" → 2D2B. Sin equivalente: null (no se dibuja la línea; nunca se reemplaza por TODAS).
export function tipologiaMercado(t: string): string | null {
  const s = t.trim()
  if (!s) return 'TODAS'
  if (/^est/i.test(s)) return 'EST'
  const m = /^(\d)\s*D\s*[-+ ]?\s*(\d)\s*B/i.exec(s)
  return m ? `${m[1]}D${m[2]}B` : null
}

// "aaaa-mm" (crudo() de una celda fecha) o "dd-mm-aaaa" (texto) → clave de mes.
const mesDe = (s: string | undefined): ClaveMes | null => {
  const t = (s ?? '').trim()
  const a = /^(\d{4})-(\d{2})/.exec(t), b = /^\d{1,2}[-/](\d{1,2})[-/](\d{4})$/.exec(t)
  return a ? `${a[1]}-${a[2]}` : b ? `${b[2]}-${b[1].padStart(2, '0')}` : null
}

// Serie de mercado de un edificio y tipología del visor, ordenada por mes. Vacía si la tipología no tiene equivalente.
export function serieMercado(filas: Fila[], edificio: string, tipologia: string): PuntoMercado[] {
  const tip = tipologiaMercado(tipologia)
  if (!tip) return []
  return filas.flatMap((f) => {
    const mes = mesDe(f.mes), valor = cifra(f.uf_m2)
    if ((f.edificio ?? '').trim() !== edificio || (f.tipologia ?? '').trim().toUpperCase() !== tip || !mes || valor === null) return []
    return [{ mes, valor, estimado: cifra(f.estimado) === 1, fechaDato: mesDe(f.fecha_dato), nEdificios: cifra(f.n_edificios) }]
  }).sort((a, b) => a.mes.localeCompare(b.mes))
}

// En pesos: cada mes por la UF de ese mes (la misma de la serie). Un mes sin UF queda fuera.
export const mercadoEnPesos = (puntos: PuntoMercado[], uf: Map<ClaveMes, number>): PuntoMercado[] =>
  puntos.flatMap((p) => { const k = uf.get(p.mes); return k ? [{ ...p, valor: p.valor * k }] : [] })

// Valores para el gráfico, uno por mes pedido (solo los meses ya visibles: no agrega meses ni rellena hacia atrás).
// real: meses con lectura. estimado: meses estimados, más el último real justo antes, para que el punteado parta
// donde termina la línea continua. union: ese mes de unión (el tooltip no repite el valor).
export interface MercadoMes { real: number | null; estimado: number | null; union: boolean }
export function mercadoPorMes(meses: ClaveMes[], puntos: PuntoMercado[]): MercadoMes[] {
  const de = new Map(puntos.map((p) => [p.mes, p]))
  return meses.map((mes, i) => {
    const p = de.get(mes)
    if (!p) return { real: null, estimado: null, union: false }
    if (p.estimado) return { real: null, estimado: p.valor, union: false }
    const sig = de.get(meses[i + 1])
    const union = !!sig?.estimado
    return { real: p.valor, estimado: union ? p.valor : null, union }
  })
}
