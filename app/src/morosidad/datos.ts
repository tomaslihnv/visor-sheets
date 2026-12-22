// Morosidad: deuda de cada cliente al cierre de cada mes, desde la pestaña oculta "_Morosidad" del Rent Roll
// (una fila por liquidación de PopEstate; la escribe la sincronización, ver Morosidad.gs del Rent Roll).
import type { Fila } from '../datos/hojas'
import { texto } from '../datos/columnas'
import { numero } from '../datos/numeros'
import { clave, etiquetaMes, mesesEntre, type ClaveMes } from '../datos/fechas'
import { leerFecha } from '../dominio/unidades'

export interface Liquidacion {
  folio: string; depto: string; titular: string; inicio: Date | null
  estado: string; vence: Date; pago: Date | null; monto: number; interes: number
}

export function liquidaciones(filas: Fila[]): Liquidacion[] {
  return filas.flatMap((f) => {
    const vence = leerFecha(f['Vencimiento'])
    if (!vence || !texto(f['Folio contrato'])) return []
    return [{
      folio: texto(f['Folio contrato']), depto: texto(f['Depto.']), titular: texto(f['Titular']), inicio: leerFecha(f['F. Inicio']),
      estado: texto(f['Estado']), vence, pago: leerFecha(f['Fecha pago']), monto: numero(f['Monto']) ?? 0, interes: numero(f['Interés']) ?? 0,
    }]
  })
}

// Debía al cierre: vencida a esa fecha y sin pagar en ella (sin fecha de pago, o pagada después).
const debe = (l: Liquidacion, cierre: Date) => l.vence <= cierre && (!l.pago || l.pago > cierre)

export interface Cliente {
  folio: string; depto: string; titular: string; inicio: Date | null
  deuda: number[] // por mes, en el orden de "meses"
  interes: number // de la deuda del último mes, cuánto es interés por atraso
  incobrable: boolean // parte de la deuda del último mes está marcada Incobrable en PopEstate
}
export interface Morosidad { meses: { mes: ClaveMes; etiqueta: string }[]; clientes: Cliente[]; totales: number[]; interes: number }

// Meses desde el primer vencimiento hasta el actual; el cierre del mes actual es hoy. Solo clientes que deben algo.
export function morosidad(liq: Liquidacion[], hoy = new Date()): Morosidad {
  if (!liq.length) return { meses: [], clientes: [], totales: [], interes: 0 }
  const primero = liq.reduce((a, l) => (l.vence < a ? l.vence : a), liq[0].vence)
  const meses = mesesEntre({ desde: clave(primero.getFullYear(), primero.getMonth()), hasta: clave(hoy.getFullYear(), hoy.getMonth()) })
  const cierres = meses.map((m) => {
    const [a, mm] = m.split('-').map(Number), fin = new Date(a, mm, 0)
    return fin < hoy ? fin : new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  })
  const ultimo = cierres[cierres.length - 1]
  const porContrato = new Map<string, Liquidacion[]>()
  for (const l of liq) porContrato.set(l.folio, [...(porContrato.get(l.folio) ?? []), l])
  const clientes: Cliente[] = []
  for (const [folio, ls] of porContrato) {
    const deuda = cierres.map((c) => ls.filter((l) => debe(l, c)).reduce((s, l) => s + l.monto, 0))
    if (!deuda.some(Boolean)) continue
    const actuales = ls.filter((l) => debe(l, ultimo))
    clientes.push({ folio, depto: ls[0].depto, titular: ls[0].titular, inicio: ls[0].inicio, deuda,
      interes: actuales.reduce((s, l) => s + l.interes, 0), incobrable: actuales.some((l) => /incobrable/i.test(l.estado)) })
  }
  clientes.sort((a, b) => b.deuda[b.deuda.length - 1] - a.deuda[a.deuda.length - 1] || a.depto.localeCompare(b.depto, 'es', { numeric: true }))
  return {
    meses: meses.map((mes) => ({ mes, etiqueta: etiquetaMes(mes) })),
    clientes,
    totales: meses.map((_, i) => clientes.reduce((s, c) => s + c.deuda[i], 0)),
    interes: clientes.reduce((s, c) => s + c.interes, 0),
  }
}
