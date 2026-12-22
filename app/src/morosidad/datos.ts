// Morosidad: lo que cada cliente debe hoy, separado por el mes en que venció cada liquidación (antigüedad de la deuda).
// Fuente: pestaña oculta "_Morosidad" del Rent Roll, una fila por liquidación de PopEstate (Morosidad.gs del Rent Roll).
import type { Fila } from '../datos/hojas'
import { texto } from '../datos/columnas'
import { numero } from '../datos/numeros'
import { clave, etiquetaMes, mesesEntre, type ClaveMes } from '../datos/fechas'
import { leerFecha } from '../dominio/unidades'

export interface Liquidacion {
  folio: string; depto: string; titular: string; inicio: Date | null
  estado: string; vence: Date; pago: Date | null; monto: number; interes: number; servicios: number
}

export function liquidaciones(filas: Fila[]): Liquidacion[] {
  return filas.flatMap((f) => {
    const vence = leerFecha(f['Vencimiento'])
    if (!vence || !texto(f['Folio contrato'])) return []
    return [{
      folio: texto(f['Folio contrato']), depto: texto(f['Depto.']), titular: texto(f['Titular']), inicio: leerFecha(f['F. Inicio']),
      estado: texto(f['Estado']), vence, pago: leerFecha(f['Fecha pago']),
      monto: numero(f['Monto']) ?? 0, interes: numero(f['Interés']) ?? 0, servicios: numero(f['Servicios']) ?? 0,
    }]
  })
}

// Cupón: arriendo, gasto común y otros cargos (el monto sin servicios ni interés).
export interface Desglose { cupon: number; servicios: number; interes: number; total: number }
const cero = (): Desglose => ({ cupon: 0, servicios: 0, interes: 0, total: 0 })
const sumar = (a: Desglose, b: Desglose) => { a.cupon += b.cupon; a.servicios += b.servicios; a.interes += b.interes; a.total += b.total }
const desglose = (l: Liquidacion): Desglose => ({ cupon: l.monto - l.servicios - l.interes, servicios: l.servicios, interes: l.interes, total: l.monto })

export interface Cliente {
  folio: string; depto: string; titular: string; inicio: Date | null
  meses: Desglose[] // impago hoy de lo que venció cada mes, en el orden de "meses"
  total: Desglose
  incobrable: boolean // parte de la deuda está marcada Incobrable en PopEstate
}
export interface Morosidad { meses: { mes: ClaveMes; etiqueta: string }[]; clientes: Cliente[]; totales: Desglose[]; total: Desglose }

// Impaga hoy: vencida y sin fecha de pago (o pagada después de hoy, si la fecha viene adelantada).
export function morosidad(liq: Liquidacion[], hoy = new Date()): Morosidad {
  const corte = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const impagas = liq.filter((l) => l.vence <= corte && (!l.pago || l.pago > corte))
  if (!impagas.length) return { meses: [], clientes: [], totales: [], total: cero() }
  const primero = impagas.reduce((a, l) => (l.vence < a ? l.vence : a), impagas[0].vence)
  const meses = mesesEntre({ desde: clave(primero.getFullYear(), primero.getMonth()), hasta: clave(hoy.getFullYear(), hoy.getMonth()) })
  const porContrato = new Map<string, Liquidacion[]>()
  for (const l of impagas) porContrato.set(l.folio, [...(porContrato.get(l.folio) ?? []), l])
  const clientes: Cliente[] = [...porContrato].map(([folio, ls]) => {
    const porMes = meses.map(cero), total = cero()
    for (const l of ls) { const d = desglose(l); sumar(porMes[meses.indexOf(clave(l.vence.getFullYear(), l.vence.getMonth()))], d); sumar(total, d) }
    return { folio, depto: ls[0].depto, titular: ls[0].titular, inicio: ls[0].inicio, meses: porMes, total, incobrable: ls.some((l) => /incobrable/i.test(l.estado)) }
  })
  clientes.sort((a, b) => b.total.total - a.total.total || a.depto.localeCompare(b.depto, 'es', { numeric: true }))
  const totales = meses.map(cero), total = cero()
  for (const c of clientes) { c.meses.forEach((d, i) => sumar(totales[i], d)); sumar(total, c.total) }
  return { meses: meses.map((mes) => ({ mes, etiqueta: etiquetaMes(mes) })), clientes, totales, total }
}

// Término de cada contrato según I. Contratos: el período más reciente (las renovaciones "FOLIO / Anexo n" van después
// en la hoja). Estimado = F. Venc.; real = F. Termino (vacía si sigue vigente).
export function terminos(contratos: Fila[]): Map<string, { estimado: Date | null; real: Date | null }> {
  const out = new Map<string, { estimado: Date | null; real: Date | null }>()
  const col = (f: Fila, ...ks: string[]) => { const k = Object.keys(f).find((x) => ks.includes(x.trim())); return k ? f[k] : '' }
  for (const f of contratos) {
    const folio = texto(col(f, 'Folio PopEstate')).split('/')[0].trim()
    if (folio) out.set(folio, { estimado: leerFecha(col(f, 'F. Venc.')), real: leerFecha(col(f, 'F. Termino', 'F. Término')) })
  }
  return out
}
