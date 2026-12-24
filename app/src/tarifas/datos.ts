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
    }]
  })
}

// Renta + gasto común (sin descuento y efectiva; el GGCC no tiene descuentos). Unidades sin GGCC quedan igual.
export const conGGCC = (regs: Registro[]): Registro[] =>
  regs.map((r) => (r.renta === null || r.ggcc === null ? r : { ...r, renta: r.renta + r.ggcc, efectiva: (r.efectiva ?? r.renta) + r.ggcc }))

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
  nominal: number | null // promedio de las unidades arrendadas
  efectiva: number | null
  vacancia: number | null // 0..1: unidades sin renta / unidades
  variacion: number | null // variación mensual ponderada de las unidades que tienen variación ese mes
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
      nominal: ponderado(arrendadas.map((r) => [r.renta!, peso(r)])),
      efectiva: ponderado(arrendadas.map((r) => [r.efectiva!, peso(r)])),
      vacancia: rs.map((r) => (vacancia === 'total' ? r.vacTotal : r.vacTipologia)).find((v) => v !== null)
        ?? (rs.length ? (rs.length - arrendadas.length) / rs.length : null),
      variacion: ponderado(conVar.map((r) => [vars.get(`${r.unidad}|${mes}`)!, peso(r)])),
    }
  })
}

export interface Indicadores {
  nominal: number | null; efectiva: number | null
  descuento: number | null // 1 − efectivo / nominal
  acumulada: number | null // nominal actual / nominal al inicio del período − 1
  vacancia: number | null
}

// KPI de un grupo: "actual" es el último mes de la serie hasta `hasta`; la variación acumulada se mide desde `desde`.
export function indicadores(serie: PuntoMes[], desde: ClaveMes, hasta: ClaveMes): Indicadores {
  const hastaHoy = serie.filter((p) => p.mes <= hasta)
  const actual = hastaHoy.at(-1)
  const inicio = hastaHoy.find((p) => p.mes >= desde && p.nominal !== null)
  const nominal = actual?.nominal ?? null, efectiva = actual?.efectiva ?? null
  return {
    nominal, efectiva,
    descuento: nominal && efectiva !== null ? 1 - efectiva / nominal : null,
    acumulada: nominal && inicio?.nominal ? nominal / inicio.nominal - 1 : null,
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
