// Foto actual de arriendo: los tres cuadros de "Evolución de Arriendos" del Rent Roll (BH4:CG42), recalculados con las
// hojas que ya lee el visor. Diferencias deliberadas con la planilla:
// - UF del día (pestaña UF) en vez de 40.000 escrito a mano.
// - Pilotos desde EA (Destino "P"), no escritos a mano.
// - Inicio de renta: primer mes con renta de la base histórica (no una fecha manual).
// - Canon actual desde "Canon Total" de EA (lo mismo que usa el cuadro de velocidad), y p90 calculado.
import type { Fila } from '../datos/hojas'
import { buscarColumna, texto } from '../datos/columnas'
import { numero } from '../datos/numeros'
import { mesActual, sumarMeses, type ClaveMes } from '../datos/fechas'
import type { Registro } from './datos'
import { categoriaUnidad, type Categoria } from '../dominio/categorias'
import type { Bodega, Estacionamiento } from '../dominio/subterraneo'

export interface UnidadFoto {
  unidad: string; tipo: string; sub: string; m2: number | null; categoria: Categoria
  arrendada: boolean // Estatus 1 en EA (contrato vigente)
  canon: number | null; ggcc: number | null // CLP
}

export function unidadesFoto(filas: Fila[]): UnidadFoto[] {
  if (!filas.length) return []
  const h = Object.keys(filas[0])
  const b = (...p: ((k: string) => boolean)[]) => buscarColumna(h, ...p)
  const col = {
    unidad: b((k) => k === 'UNIDAD') ?? 'Unidad',
    tipo: b((k) => k === 'TIPO') ?? 'Tipo',
    sub: b((k) => k.includes('SUB') && k.includes('2')) ?? 'Sub. Tip (2)',
    util: b((k) => k === 'UTIL') ?? 'Útil',
    canon: b((k) => k.includes('CANON') && k.includes('TOTAL')) ?? 'Canon Total',
    ggcc: b((k) => k.includes('GGCC') && k.includes('DEPTO')) ?? 'GGCC Deptos.',
  }
  return filas.filter((f) => texto(f[col.unidad]) && texto(f[col.tipo])).map((f) => ({
    unidad: texto(f[col.unidad]), tipo: texto(f[col.tipo]), sub: texto(f[col.sub]), m2: numero(f[col.util]),
    categoria: categoriaUnidad(f['Destino'], f['Estatus']),
    arrendada: texto(f['Estatus']) === '1',
    canon: numero(f[col.canon]), ggcc: numero(f[col.ggcc]),
  }))
}

// S / Estudio primero, luego por número de dormitorios.
export function ordenTipologia(a: string, b: string) {
  const n = (t: string) => (/^(s\b|s$|est)/i.test(t) ? 0 : parseInt(t) || 99)
  return n(a) - n(b) || a.localeCompare(b)
}
export const tipologiasDe = (us: UnidadFoto[]) => [...new Set(us.map((u) => u.tipo))].sort(ordenTipologia)

const suma = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0)
const div = (a: number, b: number) => (b ? a / b : null)

// Percentil inclusivo con interpolación lineal (como PERCENTILE.INC de Excel / PERCENTIL de Sheets).
export function percentil(valores: number[], p: number): number | null {
  const v = [...valores].sort((a, b) => a - b)
  if (!v.length) return null
  const i = (v.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i)
  return v[lo] + (v[hi] - v[lo]) * (i - lo)
}

// 1) Estatus actual. Otro = renta corta sin contrato. Neta excluye pilotos del denominador; bruta no.
export interface FilaEstatus { nombre: string; total: number; pilotos: number; contratos: number; otro: number; disp: number; neta: number | null; bruta: number | null }

function filaEstatus(nombre: string, us: UnidadFoto[]): FilaEstatus {
  const total = us.length, pilotos = us.filter((u) => u.categoria === 'piloto').length
  const contratos = us.filter((u) => u.arrendada).length
  const otro = us.filter((u) => !u.arrendada && u.categoria === 'rc').length
  return { nombre, total, pilotos, contratos, otro, disp: total - pilotos - contratos - otro, neta: div(contratos, total - pilotos), bruta: div(contratos, total) }
}

function filaSimple(nombre: string, lista: (Estacionamiento | Bodega)[]): FilaEstatus {
  const total = lista.length, contratos = lista.filter((x) => x.categoria === 'contrato').length
  return { nombre, total, pilotos: 0, contratos, otro: 0, disp: total - contratos, neta: div(contratos, total), bruta: div(contratos, total) }
}

export function estatusActual(us: UnidadFoto[], estac: Estacionamiento[], bodegas: Bodega[]): FilaEstatus[] {
  return [
    ...tipologiasDe(us).map((t) => filaEstatus(t, us.filter((u) => u.tipo === t))),
    filaEstatus('Subtotal vivienda', us),
    ...(estac.length ? [filaSimple('Estacionamientos', estac)] : []),
    ...(bodegas.length ? [filaSimple('Bodegas', bodegas)] : []),
  ]
}

// 2) Canon actual (de las unidades con contrato). Canon CLP redondeado a miles, como la planilla.
export interface FilaCanon {
  nombre: string; m2Total: number | null; m2Contratos: number | null; m2Prom: number | null
  canonUF: number | null; canonCLP: number | null; ufm2: number | null; p90: number | null
}

const miles = (v: number | null) => (v === null ? null : Math.round(v / 1000) * 1000)

function filaCanon(nombre: string, us: UnidadFoto[], uf: number | null): FilaCanon {
  const arr = us.filter((u) => u.arrendada)
  const m2Total = suma(us.map((u) => u.m2)), m2Contratos = suma(arr.map((u) => u.m2))
  const canonCLP = miles(div(suma(arr.map((u) => u.canon)), arr.length))
  const canonUF = canonCLP !== null && uf ? canonCLP / uf : null
  const m2PromContrato = div(m2Contratos, arr.length)
  return {
    nombre, m2Total, m2Contratos, m2Prom: div(m2Total, us.length), canonUF, canonCLP,
    ufm2: canonUF !== null && m2PromContrato ? canonUF / m2PromContrato : null,
    p90: percentil(arr.flatMap((u) => (u.canon === null ? [] : [u.canon])), 0.9),
  }
}

function canonSimple(nombre: string, lista: (Estacionamiento | Bodega)[], uf: number | null): FilaCanon {
  const arr = lista.filter((x) => x.categoria === 'contrato' && x.canon !== null).map((x) => x.canon!)
  const canonCLP = miles(div(suma(arr), arr.length))
  return { nombre, m2Total: null, m2Contratos: null, m2Prom: null, canonCLP, canonUF: canonCLP !== null && uf ? canonCLP / uf : null, ufm2: null, p90: percentil(arr, 0.9) }
}

export function canonActual(us: UnidadFoto[], estac: Estacionamiento[], bodegas: Bodega[], uf: number | null): FilaCanon[] {
  return [
    ...tipologiasDe(us).map((t) => filaCanon(t, us.filter((u) => u.tipo === t), uf)),
    filaCanon('Subtotal vivienda', us, uf),
    ...(estac.length ? [canonSimple('Estacionamientos', estac, uf)] : []),
    ...(bodegas.length ? [canonSimple('Bodegas', bodegas, uf)] : []),
  ]
}

// 3) Velocidad de renta y ocupación, por tipología y sus subtipos. Cada medida en total / arrendadas / disponibles.
export type Tripleta = [number | null, number | null, number | null]
export interface FilaVelocidad {
  nombre: string; nivel: 'tipologia' | 'subtipo' | 'total'
  velocidad: number | null // unidades arrendadas por mes desde el inicio de renta
  ocupUnidades: number | null; ocupM2: number | null; ocupIngreso: number | null
  unidades: Tripleta; m2: Tripleta; m2Prom: Tripleta; ufm2: Tripleta; ggcc: Tripleta; canon: Tripleta
}

function filaVelocidad(nombre: string, nivel: FilaVelocidad['nivel'], us: UnidadFoto[], meses: number | null, uf: number | null): FilaVelocidad {
  const arr = us.filter((u) => u.arrendada), disp = us.filter((u) => !u.arrendada)
  const grupos = [us, arr, disp]
  const m2 = grupos.map((g) => suma(g.map((u) => u.m2)))
  const prom = (campo: 'm2' | 'canon' | 'ggcc') => grupos.map((g) => div(suma(g.map((u) => u[campo])), g.length)) as Tripleta
  const m2Prom = prom('m2'), canon = prom('canon')
  return {
    nombre, nivel,
    velocidad: meses ? arr.length / meses : null,
    ocupUnidades: div(arr.length, us.length),
    ocupM2: div(m2[1], m2[0]),
    ocupIngreso: div(suma(arr.map((u) => u.canon)), suma(us.map((u) => u.canon))),
    unidades: [us.length, arr.length, disp.length],
    m2: m2 as Tripleta, m2Prom,
    ufm2: canon.map((c, i) => (c !== null && uf && m2Prom[i] ? c / uf / m2Prom[i]! : null)) as Tripleta,
    ggcc: prom('ggcc'), canon,
  }
}

export function velocidadOcupacion(us: UnidadFoto[], meses: number | null, uf: number | null): FilaVelocidad[] {
  return [
    ...tipologiasDe(us).flatMap((t) => {
      const delTipo = us.filter((u) => u.tipo === t)
      const subs = [...new Set(delTipo.map((u) => u.sub).filter((s) => s && s !== t))].sort()
      return [filaVelocidad(t, 'tipologia', delTipo, meses, uf), ...subs.map((s) => filaVelocidad(s, 'subtipo', delTipo.filter((u) => u.sub === s), meses, uf))]
    }),
    filaVelocidad('Total', 'total', us, meses, uf),
  ]
}

// Meses de renta desde el inicio hasta el mes actual (como la planilla: diferencia de meses calendario).
export function mesesDesde(inicio: ClaveMes | null, hoy = new Date()): number | null {
  if (!inicio) return null
  const [a, m] = inicio.split('-').map(Number)
  const n = (hoy.getFullYear() - a) * 12 + hoy.getMonth() + 1 - m
  return n > 0 ? n : null
}

// UF del día desde la pestaña UF (filas { fecha: 'dd-mm-aaaa', valor }): la última fecha hasta hoy.
export function ufDelDia(filas: Fila[], hoy = new Date()): number | null {
  const clave = (f: string) => f.split('-').reverse().join('-') // aaaa-mm-dd
  const corte = clave(`${String(hoy.getDate()).padStart(2, '0')}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${hoy.getFullYear()}`)
  const ult = filas.filter((f) => f.fecha && clave(f.fecha) <= corte).sort((a, b) => clave(a.fecha).localeCompare(clave(b.fecha))).at(-1)
  return ult ? numero(ult.valor) : null
}

// 4) Cierres netos de los últimos 12 meses cerrados (deptos.). Fuente por mes:
// - foto: la pestaña _Cierres del Rent Roll (estatus de EA guardado por el Apps Script; la última foto del mes = cierre).
// - estimado: la base histórica, unidades con renta / (unidades − pilotos de hoy). No se sabe qué pilotos había antes;
//   los de hoy tampoco cuentan como arrendados aunque la base les traiga renta.
export interface Cierre { mes: ClaveMes; neta: number | null; estimado: boolean }

export function cierresNetos(fotos: Fila[], regs: Registro[], pilotosHoy: string[], hoy = new Date()): Cierre[] {
  const pilotos = new Set(pilotosHoy)
  const porFoto = new Map<string, number | null>()
  for (const f of fotos) {
    const total = numero(f['Total']), pilotos = numero(f['Pilotos']) ?? 0, contratos = numero(f['Contratos'])
    if (total !== null && contratos !== null) porFoto.set(texto(f['Mes']).slice(0, 7), div(contratos, total - pilotos))
  }
  const deps = regs.filter((r) => r.tipo === 'dep')
  const fin = sumarMeses(mesActual(hoy), -1)
  return Array.from({ length: 12 }, (_, k) => {
    const mes = sumarMeses(fin, k - 11)
    if (porFoto.has(mes)) return { mes, neta: porFoto.get(mes)!, estimado: false }
    const delMes = deps.filter((r) => r.mes === mes)
    // Solo se descuentan los pilotos que la base trae ese mes (por nombre): si no calzan, queda bruta, nunca sobre 100%.
    const sinPilotos = delMes.filter((r) => !pilotos.has(r.unidad))
    return { mes, neta: div(sinPilotos.filter((r) => r.renta !== null).length, sinPilotos.length), estimado: true }
  })
}
