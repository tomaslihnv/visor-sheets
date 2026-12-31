// Caracterización de los residentes: mismos cálculos del visor anterior (anterior/src/render/directorio.js).
// Lógica pura sobre las filas de "Estatus actual" (EA) y de "I. Contratos | Deptos.".
import type { Fila } from '../datos/hojas'
import { texto } from '../datos/columnas'
import { categoriaUnidad } from '../dominio/categorias'
import { claveDeFecha, mesActual } from '../datos/fechas'

// Contrato vigente: Estatus 1 y Destino "-" (no piloto ni renta corta).
const esContrato = (f: Fila) => categoriaUnidad(f['Destino'], f['Estatus']) === 'contrato'
const valor = (f: Fila, ...claves: string[]) => claves.map((k) => f[k]).find((v) => v !== undefined && v !== null) ?? ''
// Clave sin tildes, espacios ni signos: "Actividad Laboral" → "ACTIVIDADLABORAL".
const clave = (k: string) => k.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s.()_-]/g, '').toUpperCase()
const decimal = (v: string) => parseFloat(texto(v).replace(',', '.'))

export interface Barra { nombre: string; n: number; pct: number }
const conPct = (filas: [string, number][]): Barra[] => {
  const total = filas.reduce((s, [, n]) => s + n, 0) || 1
  return filas.map(([nombre, n]) => ({ nombre, n, pct: Math.round((n / total) * 100) }))
}
const contar = (valores: string[]) => {
  const c: Record<string, number> = {}
  for (const v of valores) c[v] = (c[v] ?? 0) + 1
  return Object.entries(c).sort((a, b) => b[1] - a[1])
}

// ── Composición del hogar: columna Descripción (Individual, Pareja, Familia…) ──
export function composicionHogar(ea: Fila[]): Barra[] {
  return conPct(contar(ea.filter(esContrato)
    .map((f) => texto(valor(f, 'Descripción', 'Descripcion')))
    .filter(Boolean)
    .map((d) => d.charAt(0).toUpperCase() + d.slice(1).toLowerCase())))
}

// ── Ocupación de los residentes: "Actividad Laboral" del titular en I. Contratos, agrupada en categorías amplias,
// más el Residente I que figura como estudiante (primera columna "Estatus…" de la hoja). Todas las filas de la hoja,
// como el visor anterior.
const OCUPACIONES: [string, string[]][] = [
  ['Salud', ['MEDIC', 'ENFERM', 'KINESIOLOG', 'ODONTOLOG', 'CIRUJAN', 'PSICOLOG', 'FARMAC', 'DENTIST']],
  ['Legal', ['ABOGAD']],
  ['Ingeniería y Tecnología', ['INGENIER', 'SOFTWARE', 'DEVSEC', 'CIBERSEGURIDAD', 'TECHLEAD', 'DESARROLLADOR', 'DEVELOPER', 'INFORMATIC', 'SISTEMAS', 'PROGRAMADOR']],
  ['Educación', ['PROFESOR', 'DOCENTE', 'ACADEMIC', 'INVESTIGADOR', 'PEDAGOG']],
  ['Comercio y Ventas', ['COMERCIANTE', 'VENDEDOR', 'VENTAS', 'COMERCIAL']],
  ['Empresarios e Independientes', ['EMPRESARI', 'INDEPENDIENTE', 'EMPRENDEDOR', 'DUENO']],
  ['Gerencia y Dirección', ['GERENTE', 'DIRECTOR', 'SUBGERENTE', 'JEFE', 'SUPERVISOR', 'COORDINADOR', 'ENCARGADO', 'PRESIDENTE', 'PDTE', 'LIDER']],
  ['Funcionarios Públicos', ['FUNCIONARI', 'CARABINER', 'MUNICIPAL', 'INVESTIGACIONES', 'FISCALIZADOR']],
  ['Administración y Oficina', ['SECRETARI', 'ASISTENTE', 'ADMINISTRATIV', 'ADMINISTRACION', 'ADMIN']],
  ['Oficios y Técnicos', ['OBRERO', 'OPERARIO', 'OPERADOR', 'MECANIC', 'ELECTRIC', 'ELECTROMECANIC', 'CONDUCTOR', 'CHOFER', 'TRANSPORTISTA', 'PORTUARIO', 'AGRICOLA', 'MINERO', 'CONSTRUCTOR', 'MANTENCION', 'MANTENEDOR', 'TECNIC']],
  ['Arquitectura y Diseño', ['ARQUITECTO', 'GEOMENSOR', 'DISENADOR', 'GEOFISIC', 'GEOSCIENT', 'PAISAJIST']],
  ['Estudiantes', ['ESTUDIANTE', 'TRAINEE']],
  ['Jubilados', ['JUBILAD', 'PENSIONADO']],
]
export const categoriaOcupacion = (o: string) => OCUPACIONES.find(([, kws]) => kws.some((k) => clave(o).includes(k)))?.[0] ?? 'Otros'

export function ocupacionResidentes(contratos: Fila[]): Barra[] {
  const ks = Object.keys(contratos[0] ?? {})
  const k = (p: (c: string) => boolean) => ks.find((x) => p(clave(x))) ?? null
  const ocup = k((c) => c === 'OCUPACION') ?? k((c) => c === 'PROFESION') ?? k((c) => c.includes('OCUPAC')) ?? k((c) => c.includes('PROFES'))
    ?? k((c) => c === 'CARGO') ?? k((c) => c.includes('ACTIVIDAD'))
  const estatus = k((c) => c.startsWith('ESTATUS'))
  const cats: string[] = []
  for (const f of contratos) {
    const o = ocup ? texto(f[ocup]) : ''
    if (o) cats.push(categoriaOcupacion(o))
    if (estatus && clave(f[estatus] ?? '') === 'ESTUDIANTE') cats.push('Estudiantes')
  }
  return conPct(contar(cats.filter((c) => c !== 'Otros'))) // el 100% excluye 'Otros'
}

// ── Indicadores ──
export interface Indicadores {
  contratos: number
  pctEstac0: number // contratos sin estacionamiento
  pctEstac1: number // contratos con 1 estacionamiento
  pctEstac2: number // contratos con 2 o más
  estacPorDepto: number | null // estacionamientos arrendados / deptos. con contrato
  pctMascota: number | null
  personasPorHogar: number | null
  edadPromedio: number | null
  pctChilenos: number
  salarioArriendo: number | null
}
export function indicadores(ea: Fila[], contratos: Fila[], salarioArriendo: (number | null)[]): Indicadores {
  const c = ea.filter(esContrato)
  const total = c.length || 1
  const pct = (n: number) => Math.round((n / total) * 100)
  const prom = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
  const edades = c.map((f) => parseInt(valor(f, 'Edad'))).filter((v) => v > 10 && v < 100)
  const habCol = Object.keys(contratos[0] ?? {}).find((k) => clave(k).includes('HABITANTES'))
  const habs = habCol ? contratos.map((f) => decimal(f[habCol])).filter((v) => v > 0) : []
  const ratios = salarioArriendo.filter((v): v is number => v !== null && v > 0)
  const conMascota = c.some((f) => valor(f, 'Mascota') !== '')
  const p = prom(edades), h = prom(habs), r = prom(ratios)
  // "Estac." trae cuántos estacionamientos tiene el contrato ("-" = ninguno).
  const estac = c.map((f) => decimal(valor(f, 'Estac.', 'Estac. ', 'Estacionamiento')) || 0)
  return {
    contratos: c.length,
    pctEstac0: pct(estac.filter((n) => n === 0).length),
    pctEstac1: pct(estac.filter((n) => n === 1).length),
    pctEstac2: pct(estac.filter((n) => n >= 2).length),
    estacPorDepto: c.length ? Math.round((estac.reduce((a, b) => a + b, 0) / c.length) * 100) / 100 : null,
    pctMascota: conMascota ? pct(c.filter((f) => texto(valor(f, 'Mascota')) === '1').length) : null,
    personasPorHogar: h === null ? null : Math.round(h * 10) / 10,
    edadPromedio: p === null ? null : Math.round(p),
    pctChilenos: pct(c.filter((f) => valor(f, 'Nacionalidad', 'Nacion', 'Pais').toLowerCase().includes('chile')).length),
    salarioArriendo: r === null ? null : Math.round(r * 10) / 10,
  }
}

// ── Residentes por grupo etario y tipología ──
export const RANGOS_EDAD = ['20-25', '26-30', '31-35', '36-40', '41-45', '46-50', '51-55', '56+']
const rangoEdad = (e: number) => {
  if (e < 20) return null
  if (e <= 25) return '20-25'
  if (e >= 56) return '56+'
  const lo = Math.floor((e - 26) / 5) * 5 + 26
  return `${lo}-${lo + 4}`
}
// Una fila por rango, con una columna por tipología: [{ rango: '20-25', '1D-1B': 3, ... }].
export function edadPorTipologia(ea: Fila[]): { tipos: string[]; filas: Record<string, string | number>[] } {
  const c = ea.filter(esContrato)
  const tipos = [...new Set(c.map((f) => texto(f['Tipo'])).filter(Boolean))].sort()
  const filas: Record<string, string | number>[] = RANGOS_EDAD.map((rango) => ({ rango, ...Object.fromEntries(tipos.map((t) => [t, 0])) }))
  for (const f of c) {
    const e = parseInt(valor(f, 'Edad')), t = texto(f['Tipo'])
    const r = e && t ? rangoEdad(e) : null
    if (r) (filas[RANGOS_EDAD.indexOf(r)][t] as number)++
  }
  return { tipos, filas }
}

// ── Residentes por sexo ──
export function sexoResidentes(ea: Fila[]): Barra[] {
  let h = 0, m = 0, o = 0
  for (const f of ea.filter(esContrato)) {
    const s = texto(f['Sexo']).toUpperCase()
    if (s === 'M') h++
    else if (s === 'F') m++
    else if (s) o++
  }
  return conPct([['Hombres', h], ['Mujeres', m], ...(o ? [['Otro / s/d', o] as [string, number]] : [])])
}

// ── Arriendos vs. stock por tipología ──
// Firmas = arriendos brutos: contratos vigentes (EA) + los que ya se fueron (SAL, salidas hasta este mes; una salida
// con fecha futura sigue vigente). Cuadra con la suma de "Nuevos arriendos reales" de Evolución.
// Velocidad de renta = firmas brutas / meses desde el inicio de arriendo. Ocupación = vigentes / stock.
export const INICIO_ARRIENDO: Record<string, [number, number]> = { ech: [2023, 12], irr: [2024, 2], tm: [2026, 11] } // TM partió el 31-10-2026: se cuenta desde noviembre
export interface FilaStock { tipo: string; stock: number; firmas: number; vigentes: number; ocupacion: number | null; velocidad: number | null }
export function stockPorTipologia(ea: Fila[], sal: Fila[], edificio: string, hoy = new Date()): { filas: FilaStock[]; total: FilaStock; meses: number } {
  const stock: Record<string, number> = {}, vigentes: Record<string, number> = {}, salidas: Record<string, number> = {}
  const tipoDe = new Map<string, string>()
  for (const f of ea) {
    const t = texto(f['Tipo'])
    if (!t) continue
    tipoDe.set(texto(f['Unidad']).toUpperCase(), t)
    stock[t] = (stock[t] ?? 0) + 1
    if (texto(f['Estatus']) === '1') vigentes[t] = (vigentes[t] ?? 0) + 1
  }
  for (const f of sal) {
    const mes = claveDeFecha(f['Fecha'] ?? '')
    if (!mes || mes > mesActual(hoy)) continue
    const t = tipoDe.get(texto(valor(f, 'Depto.', 'Depto')).toUpperCase()) || texto(f['Tipología'])
    if (t) salidas[t] = (salidas[t] ?? 0) + 1
  }
  const [a, m] = INICIO_ARRIENDO[edificio] ?? [hoy.getFullYear(), hoy.getMonth() + 1]
  const meses = Math.max(1, hoy.getFullYear() * 12 + hoy.getMonth() + 1 - (a * 12 + m) + 1)
  const fila = (tipo: string, s: number, v: number, fi: number): FilaStock =>
    ({ tipo, stock: s, firmas: fi, vigentes: v, ocupacion: s > 0 ? (v / s) * 100 : null, velocidad: fi > 0 ? fi / meses : null })
  const filas = Object.keys(stock).sort(ordenTipos).map((t) => fila(t, stock[t], vigentes[t] ?? 0, (vigentes[t] ?? 0) + (salidas[t] ?? 0)))
  const suma = (k: 'stock' | 'firmas' | 'vigentes') => filas.reduce((s, f) => s + f[k], 0)
  return { filas, total: fila('Total', suma('stock'), suma('vigentes'), suma('firmas')), meses }
}

export const ordenTipos = (a: string, b: string) => Number(b === 'S') - Number(a === 'S') || a.localeCompare(b)

// Personas por hogar por tipología: "Habitantes (n°)" de I. Contratos (todas las filas, como el indicador general),
// con la tipología que tiene su "Depto." en Estatus actual.
export function personasPorTipo(contratos: Fila[], ea: Fila[]): PorTipo[] {
  const tipoDe = new Map(ea.map((f) => [texto(f['Unidad']).toUpperCase(), texto(f['Tipo'])]))
  const ks = Object.keys(contratos[0] ?? {})
  const hab = ks.find((k) => clave(k).includes('HABITANTES')), depto = ks.find((k) => clave(k) === 'DEPTO')
  if (!hab) return []
  return porTipoConTotal(contratos.map((f) => ({ tipo: (depto && tipoDe.get(texto(f[depto]).toUpperCase())) || '', v: decimal(f[hab]) })))
}

// Salario (CLP) por tipología (contratos vigentes).
export const salarioPorTipo = (unidades: { tipo: string; salario: number | null }[]) =>
  porTipoConTotal(unidades.map((u) => ({ tipo: u.tipo, v: u.salario ?? 0 })))

// Salario/arriendo por tipología (contratos vigentes).
export const salarioArriendoPorTipo = (unidades: { tipo: string; salarioArriendo: number | null }[]) =>
  porTipoConTotal(unidades.map((u) => ({ tipo: u.tipo, v: u.salarioArriendo ?? 0 })))

// Promedio y mediana por tipología de los valores > 0: estudios (S) primero, el resto en orden, y al final el total
// del edificio (que incluye los que no tienen tipología).
export interface PorTipo { tipo: string; promedio: number; mediana: number }
function porTipoConTotal(valores: { tipo: string; v: number }[]): PorTipo[] {
  const por: Record<string, number[]> = {}, todos: number[] = []
  for (const { tipo, v } of valores) {
    if (!(v > 0)) continue
    todos.push(v)
    if (tipo) (por[tipo] ??= []).push(v)
  }
  const r1 = (v: number) => Math.round(v * 10) / 10
  const fila = (tipo: string, v: number[]) => {
    const o = [...v].sort((a, b) => a - b), m = o.length >> 1
    return { tipo, promedio: r1(v.reduce((a, b) => a + b, 0) / v.length), mediana: r1(o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2) }
  }
  if (!todos.length) return []
  return [...Object.keys(por).sort(ordenTipos).map((t) => fila(t, por[t])), fila('Total edificio', todos)]
}

// Nacionalidades de los contratos vigentes, de mayor a menor (% sobre todos los contratos). La columna trae el país
// en español ("CHILE", "Venezuela", "Perú"): se reconoce con los nombres de Intl y unos pocos alias.
export interface Nacionalidad { pais: string; codigo: string | null; n: number; pct: number }
const ALIAS: Record<string, string> = { INGLATERRA: 'GB', ESCOCIA: 'GB', GALES: 'GB', EEUU: 'US', USA: 'US', HOLANDA: 'NL' }
// Códigos antiguos que Intl todavía nombra igual que el actual ("Rusia" = SU y RU, "Alemania" = DD y DE…).
const OBSOLETOS = new Set(['AN', 'BU', 'CS', 'DD', 'DY', 'FX', 'HV', 'NH', 'RH', 'SU', 'TP', 'UK', 'VD', 'YD', 'YU', 'ZR'])
const GENTILICIOS: Record<string, string> = {
  CHILENO: 'CL', VENEZOLANO: 'VE', PERUANO: 'PE', COLOMBIANO: 'CO', ARGENTINO: 'AR', BOLIVIANO: 'BO', ECUATORIANO: 'EC',
  HAITIANO: 'HT', BRASILENO: 'BR', URUGUAYO: 'UY', PARAGUAYO: 'PY', MEXICANO: 'MX', CUBANO: 'CU', DOMINICANO: 'DO',
  RUSO: 'RU', ALEMAN: 'DE', ESPANOL: 'ES', ITALIANO: 'IT', FRANCES: 'FR', INGLES: 'GB', BRITANICO: 'GB',
  ESTADOUNIDENSE: 'US', NORTEAMERICANO: 'US', CHINO: 'CN', CANADIENSE: 'CA', UCRANIANO: 'UA', PORTUGUES: 'PT',
}
let paises: Map<string, string> | null = null
export function codigoPais(nombre: string): string | null {
  if (!paises) {
    paises = new Map()
    const dn = new Intl.DisplayNames(['es'], { type: 'region' })
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    for (const a of L) for (const b of L) {
      const n = dn.of(a + b)
      if (n && n !== a + b && !OBSOLETOS.has(a + b)) paises.set(clave(n), a + b)
    }
  }
  const k = clave(nombre)
  // También el gentilicio ("Ruso/a", "Chilena", "peruano"): se lleva a masculino y se busca en GENTILICIOS.
  const g = k.replace(/\/[AO]$/, '').replace(/A$/, 'O').replace(/ESO$/, 'ES')
  return ALIAS[k] ?? paises.get(k) ?? GENTILICIOS[g] ?? GENTILICIOS[g.replace(/O$/, '')] ?? null // "Alemana" → ALEMAN
}
export function nacionalidades(ea: Fila[]): Nacionalidad[] {
  const c = ea.filter(esContrato)
  const dn = new Intl.DisplayNames(['es'], { type: 'region' })
  const por = new Map<string, Nacionalidad>()
  for (const f of c) {
    const v = texto(valor(f, 'Nacionalidad', 'Nacion', 'Pais'))
    if (!v || v === '-' || v.toUpperCase() === 'X') continue
    const codigo = codigoPais(v)
    const pais = codigo ? dn.of(codigo)! : v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()
    const e = por.get(pais) ?? { pais, codigo, n: 0, pct: 0 }
    e.n++
    por.set(pais, e)
  }
  return [...por.values()].map((e) => ({ ...e, pct: Math.round((e.n / (c.length || 1)) * 100) })).sort((a, b) => b.n - a.n)
}

// % de los contratos vigentes de cada tipología que tiene al menos un estacionamiento (o bodega), y el total del edificio.
export interface EstacTipo { tipo: string; con: number; contratos: number; pct: number }
export const estacPorTipo = (ea: Fila[]) => conPorTipo(ea, 'Estac.', 'Estac. ', 'Estacionamiento')
export const bodegaPorTipo = (ea: Fila[]) => conPorTipo(ea, 'Bod.', 'Bod. ', 'Bodega')
function conPorTipo(ea: Fila[], ...columnas: string[]): EstacTipo[] {
  const por: Record<string, [number, number]> = {}
  let con = 0, total = 0
  for (const f of ea.filter(esContrato)) {
    const tiene = (decimal(valor(f, ...columnas)) || 0) > 0 ? 1 : 0
    con += tiene; total++
    const t = texto(f['Tipo'])
    if (!t) continue
    const e = (por[t] ??= [0, 0])
    e[0] += tiene; e[1]++
  }
  if (!total) return []
  const fila = (tipo: string, c: number, n: number) => ({ tipo, con: c, contratos: n, pct: Math.round((c / n) * 100) })
  return [...Object.keys(por).sort(ordenTipos).map((t) => fila(t, ...por[t])), fila('Total edificio', con, total)]
}
