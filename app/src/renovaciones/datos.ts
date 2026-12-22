// Renovaciones: contratos de la hoja Vencimientos cuya fecha cae en un rango de días, con su evento de término.
import type { Fila } from '../datos/hojas'
import { buscarColumna, normalizar, texto } from '../datos/columnas'
import { contratosDe, type Contrato } from '../dominio/reparaciones'
import { numero } from '../datos/numeros'
import { ordenTipos } from '../caracterizacion/datos'
import { clave, etiquetaMesLarga, type ClaveMes } from '../datos/fechas'
import { leerFecha } from '../dominio/unidades'
import { COLORES } from '../dominio/colores'

// Días como 'aaaa-mm-dd' (hora local): se comparan como texto y van directo a <input type="date">.
export type Dia = string
export const iso = (d: Date): Dia => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dia = (a: number, m0: number, d: number) => iso(new Date(a, m0, d)) // new Date normaliza desbordes (día 0 = último del mes anterior)

export interface AtajoDias { nombre: string; desde: Dia; hasta: Dia; grupo: string }

// "Hasta ..." parte el 1 del mes actual: así se ven también los del mes que vencieron y siguen sin decidir.
export function atajosDias(hoy = new Date()): AtajoDias[] {
  const [a, m, d] = [hoy.getFullYear(), hoy.getMonth(), hoy.getDate()]
  const inicio = dia(a, m, 1), finMes = (k: number) => dia(a, m + k + 1, 0)
  const fut = (nombre: string, desde: Dia, hasta: Dia) => ({ nombre, desde, hasta, grupo: 'Hacia adelante' })
  const pas = (nombre: string, desde: Dia, hasta: Dia) => ({ nombre, desde, hasta, grupo: 'Hacia atrás' })
  return [
    fut('Este mes', inicio, finMes(0)),
    fut('Hasta el próximo mes', inicio, finMes(1)),
    fut('Hasta dos meses más', inicio, finMes(2)),
    fut('Hasta tres meses más', inicio, finMes(3)),
    fut('Hasta seis meses más', inicio, finMes(6)),
    fut('Solo el próximo mes', dia(a, m + 1, 1), finMes(1)),
    fut('Próximos 30 días', iso(hoy), dia(a, m, d + 30)),
    pas('Mes pasado', dia(a, m - 1, 1), dia(a, m, 0)),
    pas('Últimos 30 días', dia(a, m, d - 30), iso(hoy)),
    pas('Últimos 3 meses', dia(a, m - 3, 1), dia(a, m, 0)),
  ]
}

// Dos fuentes: el evento de término de VENC (lo que pasó, lo escribe la sincronización) y, mientras no exista,
// la respuesta del residente que el equipo anota en "Datos manuales" (I. Contratos, columna "Estado de renovación").
// "vencido": ya pasó la fecha y no hay evento ni respuesta: PopEstate lo sigue teniendo activo, sin renovación ni término.
export type EstadoRenovacion = 'vencido' | 'sinRespuesta' | 'noContesta' | 'vaARenovar' | 'noVaARenovar' | 'renueva' | 'noRenueva' | 'salida' | 'otro'
export const ESTADOS: Record<EstadoRenovacion, { nombre: string; color: string }> = {
  vencido: { nombre: 'Vencido sin cierre en PopEstate', color: '#dc2626' },
  sinRespuesta: { nombre: 'No se le ha preguntado', color: COLORES.porDefinir },
  noContesta: { nombre: 'No contesta', color: '#facc15' },
  vaARenovar: { nombre: 'Dice que renueva', color: '#86efac' },
  noVaARenovar: { nombre: 'Dice que no renueva', color: '#fdba74' },
  renueva: { nombre: 'Renovó', color: COLORES.renovacion },
  noRenueva: { nombre: 'No renovó', color: COLORES.noRenovacion },
  salida: { nombre: 'Salida anticipada', color: COLORES.salidaAnticipada },
  otro: { nombre: 'Otro', color: '#94a3b8' },
}

export function estadoDe(evento: string, manual = ''): EstadoRenovacion {
  const e = evento.toUpperCase().replace(/\s/g, '')
  if (e === 'NR') return 'noRenueva'
  if (e === 'SA') return 'salida'
  if (e === 'R' || e.startsWith('R(')) return 'renueva'
  if (e && e !== '-') return 'otro'
  const m = normalizar(manual)
  if (m.startsWith('NO CONTESTA')) return 'noContesta'
  if (m.startsWith('NO RENUEVA')) return 'noVaARenovar'
  if (m.startsWith('RENUEVA')) return 'vaARenovar'
  return 'sinRespuesta'
}

export interface Renovacion {
  fecha: Date; dias: number; depto: string; tipologia: string; titular: string; evento: string; manual: string; estado: EstadoRenovacion
  renta: number | null; ggcc: number | null // del contrato que vence
  rentaNueva: number | null; ggccNueva: number | null // del contrato siguiente, solo si ya se renovó (evento R en VENC)
  inicio: Date | null; inicioNueva: Date | null // F. Inicio de cada contrato: su UF convierte los montos
  deptoNuevo: string | null // depto. del contrato siguiente (otro si fue renovación con cambio de unidad, R (CU))
}

// Datos del contrato (I. Contratos) que vence ese mes en ese depto.; si no calza ninguno, el último del depto.
// Así el canon y la respuesta son los del contrato que vence, aunque ya exista la fila de la renovación.
// La respuesta queda vacía si la columna "Estado de renovación" aún no existe.
// "siguiente": la renovación. Como en la planilla (CP/CQ), el contrato del mismo RUT que parte después y a lo más 31 días
// antes del vencimiento, aunque sea en otro depto. (cambio de unidad); sin RUT, el que sigue en la hoja para ese depto.
interface Montos { depto: string; renta: number | null; ggcc: number | null; inicio: Date | null }
export type BuscarContrato = (depto: string, fecha: Date) => (Montos & { manual: string; siguiente: Montos | null }) | undefined
export function buscadorContratos(contratos: Fila[]): BuscarContrato {
  const h = Object.keys(contratos[0] ?? {})
  const col = buscarColumna(h, (k) => k.includes('ESTADO DE RENOVACION'))
  const colGGCC = buscarColumna(h, (k) => k.includes('GGCC') && k.includes('DEPTO'), (k) => k.includes('GGCC'))
  const colInicio = buscarColumna(h, (k) => k.replace(/[\s.]/g, '') === 'FINICIO', (k) => k.includes('INICIO'))
  const colRut = buscarColumna(h, (k) => k === 'RUT')
  const ini = (c: Contrato) => (colInicio ? leerFecha(c.fila[colInicio]) : null), rut = (c: Contrato) => (colRut ? texto(c.fila[colRut]) : '')
  const montos = (c: Contrato): Montos => ({ depto: c.unidad, renta: numero(c.renta), ggcc: colGGCC ? numero(c.fila[colGGCC]) : null, inicio: ini(c) })
  const todos = contratosDe(contratos)
  const siguienteDe = (c: Contrato, l: Contrato[], fin: Date) => {
    const r = rut(c), desde = ini(c)
    if (r) {
      const otros = todos.filter((x) => { const i = ini(x); return x !== c && rut(x) === r && i && (!desde || i > desde) && +i >= +fin - 31 * 864e5 })
      if (otros.length) return otros.reduce((a, b) => (ini(b)! < ini(a)! ? b : a))
    }
    return l[l.indexOf(c) + 1]
  }
  const por = new Map<string, Contrato[]>()
  for (const c of todos) por.set(c.unidad, [...(por.get(c.unidad) ?? []), c])
  const mes = (d: Date) => d.getFullYear() * 12 + d.getMonth()
  return (depto, fecha) => {
    const l = por.get(depto)
    if (!l) return undefined
    const c = [...l].reverse().find((x) => x.termino && mes(x.termino) === mes(fecha)) ?? l[l.length - 1]
    const sig = siguienteDe(c, l, fecha)
    return { ...montos(c), manual: col ? texto(c.fila[col]) : '', siguiente: sig ? montos(sig) : null }
  }
}

export function renovaciones(venc: Fila[], desde: Dia, hasta: Dia, buscar: BuscarContrato = () => undefined, hoy = new Date()): Renovacion[] {
  const h = Object.keys(venc[0] ?? {})
  const col = {
    fecha: buscarColumna(h, (k) => k === 'FECHA') ?? h[0],
    depto: buscarColumna(h, (k) => k.startsWith('DEPTO'), (k) => k === 'UNIDAD'),
    tipologia: buscarColumna(h, (k) => k.includes('TIPOLOG')),
    titular: buscarColumna(h, (k) => k.includes('TITULAR'), (k) => k.includes('NOMBRE')),
    evento: buscarColumna(h, (k) => k.includes('EVENTO')),
  }
  const v = (f: Fila, c: string | null | undefined) => (c ? texto(f[c]) : '')
  const cero = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const filas: Renovacion[] = []
  for (const f of venc) {
    const fecha = leerFecha(f[col.fecha!])
    if (!fecha || iso(fecha) < desde || iso(fecha) > hasta) continue
    const evento = v(f, col.evento), depto = v(f, col.depto), c = buscar(depto, fecha), manual = c?.manual ?? ''
    const dias = Math.round((+fecha - +cero) / 864e5), e = estadoDe(evento, manual), estado = e === 'sinRespuesta' && dias < 0 ? 'vencido' : e
    const nuevo = estado === 'renueva' ? c?.siguiente : null
    filas.push({ fecha, dias, depto, tipologia: v(f, col.tipologia), titular: v(f, col.titular), evento, manual, estado,
      renta: c?.renta ?? null, ggcc: c?.ggcc ?? null, rentaNueva: nuevo?.renta ?? null, ggccNueva: nuevo?.ggcc ?? null,
      inicio: c?.inicio ?? null, inicioNueva: nuevo?.inicio ?? null, deptoNuevo: nuevo?.depto ?? null })
  }
  return filas.sort((x, y) => +x.fecha - +y.fecha || x.depto.localeCompare(y.depto, 'es', { numeric: true }))
}

export const plazo = (dias: number) => (dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : dias === -1 ? 'ayer' : dias > 0 ? `en ${dias} días` : `hace ${-dias} días`)

// Cuadro por mes: estado (agrupado como lo pide el equipo) × tipología. "No renueva" junta lo que dijo el residente,
// lo que ya pasó y las salidas anticipadas; "No se le ha preguntado" son los que aún no tienen respuesta ni evento.
export const GRUPOS = ['No contesta', 'No renueva', 'Renueva', 'No se le ha preguntado', 'Vencido sin cierre'] as const
const GRUPO: Record<EstadoRenovacion, (typeof GRUPOS)[number]> = {
  noContesta: 'No contesta', noVaARenovar: 'No renueva', noRenueva: 'No renueva', salida: 'No renueva',
  vaARenovar: 'Renueva', renueva: 'Renueva', sinRespuesta: 'No se le ha preguntado', otro: 'No se le ha preguntado', vencido: 'Vencido sin cierre',
}
export interface FilaResumen { nombre: string; n: number[]; total: number }
export interface ResumenMes { mes: ClaveMes; etiqueta: string; filas: FilaResumen[] } // la última fila es el total

// Las columnas (tipologías) son las mismas en todos los meses del rango, para comparar cuadro con cuadro.
export function resumenPorMes(filas: Renovacion[]): { tipos: string[]; meses: ResumenMes[] } {
  const tipos = [...new Set(filas.map((r) => r.tipologia || 'Sin tipología'))].sort(ordenTipos)
  const meses = [...new Set(filas.map((r) => clave(r.fecha.getFullYear(), r.fecha.getMonth())))].sort()
  return {
    tipos,
    meses: meses.map((mes) => {
      const delMes = filas.filter((r) => clave(r.fecha.getFullYear(), r.fecha.getMonth()) === mes)
      const fila = (nombre: string, cuenta: (r: Renovacion) => boolean): FilaResumen => {
        const n = tipos.map((t) => delMes.filter((r) => (r.tipologia || 'Sin tipología') === t && cuenta(r)).length)
        return { nombre, n, total: n.reduce((a, b) => a + b, 0) }
      }
      return { mes, etiqueta: etiquetaMesLarga(mes), filas: [...GRUPOS.map((g) => fila(g, (r) => GRUPO[r.estado] === g)), fila('Total', () => true)] }
    }),
  }
}

// Cifras de cierre de una renovación (las mismas fórmulas de la planilla "Cierres Semanales Renovaciones").
// Lo "nuevo" solo existe si PopEstate ya tiene el contrato renovado. null = no se puede calcular.
// UF: la del inicio de cada contrato (uf = contrato que vence, ufNueva = renovación).
export interface Cifras {
  canonUF: number | null; canonNuevoUFm2: number | null; aumentoCanon: number | null
  ggccUF: number | null; ggccNuevoUF: number | null; ggccUFm2: number | null; aumentoGGCC: number | null; aumentoTotal: number | null
}
export function cifras(r: Renovacion, m2: number | null, uf: number | null, ufNueva = uf): Cifras {
  const div = (a: number | null, b: number | null) => (a !== null && b ? a / b : null)
  const sube = (nuevo: number | null, antes: number | null) => (nuevo !== null && antes ? nuevo / antes - 1 : null)
  const ggccNuevoUF = div(r.ggccNueva, ufNueva)
  return {
    canonUF: div(r.renta, uf),
    canonNuevoUFm2: div(div(r.rentaNueva, ufNueva), m2),
    aumentoCanon: sube(r.rentaNueva, r.renta),
    ggccUF: div(r.ggcc, uf),
    ggccNuevoUF,
    ggccUFm2: div(ggccNuevoUF, m2),
    aumentoGGCC: sube(r.ggccNueva, r.ggcc),
    aumentoTotal: r.ggcc !== null && r.ggccNueva !== null && r.renta !== null && r.rentaNueva !== null
      ? sube(r.rentaNueva + r.ggccNueva, r.renta + r.ggcc) : sube(r.rentaNueva, r.renta),
  }
}
