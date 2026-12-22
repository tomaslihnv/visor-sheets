// Valor de la UF por fecha (mindicador.cl). Es lenta (4–20 s por consulta) y a veces no responde:
// timeout y caché en IndexedDB, que nunca se invalida porque la UF de una fecha pasada no cambia.

// 'dd-mm-aaaa', el formato de la API.
export const fechaAPI = (d: Date) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`

// UF de referencia: último día del mes anterior.
export const fechaReferencia = (hoy = new Date()) => new Date(hoy.getFullYear(), hoy.getMonth(), 0)

export const ultimoDiaDelMes = (mes: number, año: number) => new Date(año, mes, 0)

let db: Promise<IDBDatabase> | undefined
function almacen(modo: IDBTransactionMode) {
  db ??= new Promise((res, rej) => {
    const rq = indexedDB.open('visor-uf', 1) // misma base que el visor anterior: comparten caché
    rq.onupgradeneeded = () => rq.result.createObjectStore('uf')
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  return db.then((d) => d.transaction('uf', modo).objectStore('uf'))
}
const pedido = <T,>(rq: IDBRequest<T>) => new Promise<T>((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error) })
const leer = (k: string) => almacen('readonly').then((s) => pedido<number | undefined>(s.get(k))).catch(() => undefined)
const guardar = (k: string, v: number) => almacen('readwrite').then((s) => pedido(s.put(v, k))).catch(() => {})

export async function valorUF(fecha: string): Promise<number | null> {
  const guardado = await leer(fecha)
  if (guardado) return guardado
  try {
    const r = await fetch(`https://mindicador.cl/api/uf/${fecha}`, { signal: AbortSignal.timeout(15000) })
    const v: number | null = (await r.json())?.serie?.[0]?.valor ?? null
    if (v) guardar(fecha, v)
    return v
  } catch {
    return null
  }
}

// Todo un año en una consulta (/api/uf/aaaa): con muchas fechas, cientos de consultas sueltas se caen por timeout.
// Cada día queda en caché. Las fechas que el año no trae (o si falla) se piden de a una.
async function anio(a: string): Promise<Map<string, number>> {
  const dias = new Map<string, number>()
  try {
    const r = await fetch(`https://mindicador.cl/api/uf/${a}`, { signal: AbortSignal.timeout(30000) })
    // "fecha" es la medianoche de Chile en UTC (T03:00Z o T04:00Z): los 10 primeros caracteres son el día chileno.
    for (const { fecha, valor } of ((await r.json())?.serie ?? []) as { fecha: string; valor: number }[]) {
      const [y, m, d] = fecha.slice(0, 10).split('-')
      if (valor) dias.set(`${d}-${m}-${y}`, valor)
    }
    await Promise.all([...dias].map(([k, v]) => guardar(k, v)))
  } catch { /* se piden de a una */ }
  return dias
}

export async function valoresUF(fechas: string[]): Promise<Record<string, number | null>> {
  const unicas = [...new Set(fechas)]
  const out: Record<string, number | null> = Object.fromEntries(await Promise.all(unicas.map(async (f) => [f, (await leer(f)) ?? null] as const)))
  const faltan = unicas.filter((f) => !out[f])
  if (faltan.length > 2) {
    const anios = await Promise.all([...new Set(faltan.map((f) => f.slice(6)))].map(anio))
    for (const f of faltan) out[f] = anios.find((m) => m.has(f))?.get(f) ?? null
  }
  await Promise.all(unicas.filter((f) => !out[f]).map(async (f) => { out[f] = await valorUF(f) }))
  return out
}
