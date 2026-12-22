// Renovaciones: contratos de la hoja Vencimientos cuya fecha cae en un rango de días, con su evento de término.
import type { Fila } from '../datos/hojas'
import { buscarColumna, normalizar, texto } from '../datos/columnas'
import { ultimosContratos } from '../dominio/reparaciones'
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
export type EstadoRenovacion = 'sinRespuesta' | 'noContesta' | 'vaARenovar' | 'noVaARenovar' | 'renueva' | 'noRenueva' | 'salida' | 'otro'
export const ESTADOS: Record<EstadoRenovacion, { nombre: string; color: string }> = {
  sinRespuesta: { nombre: 'Sin gestión', color: COLORES.porDefinir },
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

export interface Renovacion { fecha: Date; dias: number; depto: string; tipologia: string; titular: string; evento: string; manual: string; estado: EstadoRenovacion }

// Respuesta anotada en el último contrato de cada depto. (I. Contratos). Vacío si la columna aún no existe.
export function respuestasManuales(contratos: Fila[]): Map<string, string> {
  const col = buscarColumna(Object.keys(contratos[0] ?? {}), (k) => k.includes('ESTADO DE RENOVACION'))
  const out = new Map<string, string>()
  if (col) for (const c of ultimosContratos(contratos).values()) out.set(c.unidad, texto(c.fila[col]))
  return out
}

export function renovaciones(venc: Fila[], desde: Dia, hasta: Dia, manuales = new Map<string, string>(), hoy = new Date()): Renovacion[] {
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
    const evento = v(f, col.evento), depto = v(f, col.depto), manual = manuales.get(depto) ?? ''
    filas.push({ fecha, dias: Math.round((+fecha - +cero) / 864e5), depto, tipologia: v(f, col.tipologia), titular: v(f, col.titular), evento, manual, estado: estadoDe(evento, manual) })
  }
  return filas.sort((x, y) => +x.fecha - +y.fecha || x.depto.localeCompare(y.depto, 'es', { numeric: true }))
}

export const plazo = (dias: number) => (dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : dias === -1 ? 'ayer' : dias > 0 ? `en ${dias} días` : `hace ${-dias} días`)
