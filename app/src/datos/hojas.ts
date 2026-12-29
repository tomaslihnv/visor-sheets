import { useEffect, useState } from 'react'
import Papa from 'papaparse'
import type { Edificio, Hoja } from '../edificios'
import { correoSesion, tokenSesion } from '../auth'

export type Fila = Record<string, string>

// "I. Contratos" trae títulos arriba: los encabezados están en la fila 5. Además repite nombres de columna
// (Nombre, Sexo, Edad, Estatus del titular y de cada residente): se numeran ("Nombre (2)") para no perder datos.
export function leerContratos(csv: string): Fila[] {
  const filas = Papa.parse<string[]>(csv.trim(), { header: false, skipEmptyLines: false }).data
  const vistos: Record<string, number> = {}
  const encabezados = (filas[4] ?? []).map((h) => {
    const nombre = h.trim()
    vistos[nombre] = (vistos[nombre] ?? 0) + 1
    return vistos[nombre] > 1 ? `${nombre} (${vistos[nombre]})` : nombre
  })
  return filas.slice(5)
    .filter((f) => f.some((c) => c && c.trim()))
    .map((f) => Object.fromEntries(encabezados.map((h, i) => [h, f[i] ?? ''])))
}

// Apps Script que entrega las pestañas de los Rent Roll automáticos a usuarios con sesión (apps-script/Codigo.gs).
// Las planillas ya no se publican en la web: el script las lee como la cuenta que lo publicó.
// Implementación "Visor: hojas de Rent Roll" (clasp create-deployment). Un clasp push no la cambia: para publicar
// código nuevo, clasp update-deployment con este id (mantiene la URL).
export const URL_HOJAS = 'https://script.google.com/macros/s/AKfycbzyWaXeoSrPFvf8tBN_3AI4a3l9e-Q2NeTr-kPhDMpP2FWtNPFzzMrxXMyMPBNuxog/exec'

// Pestaña "UF" (la llena la sincronización desde el SII): sin encabezado, A = fecha d/m/aaaa, B = valor.
// Queda como filas { fecha: 'dd-mm-aaaa' (formato de mindicador), valor }.
export function leerUF(csv: string): Fila[] {
  return Papa.parse<string[]>(csv.trim(), { header: false, skipEmptyLines: true }).data.flatMap(([f, valor]) => {
    const [d, m, a] = (f ?? '').trim().split('/')
    return a && valor ? [{ fecha: `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${a}`, valor }] : []
  })
}

const leerCsv = (csv: string) => Papa.parse<Fila>(csv.trim(), { header: true, skipEmptyLines: true }).data

// ── Copia local (IndexedDB) ─────────────────────────────────────────────────────
// Las planillas se actualizan una vez al día: al entrar se muestra lo guardado en este navegador y en paralelo se
// pide la versión nueva, que reemplaza a la guardada si cambió. Contienen datos personales: la copia es por correo
// (otra cuenta en el mismo equipo no la ve), vence a las 48 h y "Salir" la borra entera (borrarCopiaLocal).
const VENCE = 48 * 3600_000
let db: Promise<IDBDatabase> | undefined
function almacen(modo: IDBTransactionMode) {
  db ??= new Promise((res, rej) => {
    const rq = indexedDB.open('visor-hojas', 1)
    rq.onupgradeneeded = () => rq.result.createObjectStore('hojas')
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  return db.then((d) => d.transaction('hojas', modo).objectStore('hojas'))
}
const pedido = <T,>(rq: IDBRequest<T>) => new Promise<T>((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error) })
type Copia = { t: number; filas: string[][] }
const leerCopia = (k: string) => almacen('readonly').then((s) => pedido<Copia | undefined>(s.get(k))).catch(() => undefined)
const guardarCopia = (k: string, filas: string[][]) => almacen('readwrite').then((s) => pedido(s.put({ t: Date.now(), filas } satisfies Copia, k))).catch(() => {})
// Al salir: la copia local y lo que haya en memoria (otra cuenta que entre después no lo ve).
export const borrarCopiaLocal = () => { entradas.clear(); return almacen('readwrite').then((s) => pedido(s.clear())).catch(() => {}) }

// Pide la hoja al Apps Script (filas crudas).
function pedirHoja(edificio: string, hoja: Hoja): Promise<string[][]> {
  return tokenSesion()
    // text/plain: el navegador no pide permiso CORS previo, que Apps Script no sabe responder.
    .then((token) => fetch(URL_HOJAS, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ token, edificio, hoja }),
      signal: AbortSignal.timeout(60_000) })) // sin esto, una planilla que no responde deja la vista cargando para siempre
    .catch((e: Error) => { throw e.name === 'TimeoutError' ? new Error(`La planilla no respondió en 60 s (pestaña ${hoja}). Recarga para reintentar.`) : e })
    .then((r) => {
      if (!r.ok) throw new Error(`El servidor de hojas respondió ${r.status}`)
      return r.json() as Promise<{ filas?: string[][]; error?: string }>
    })
    .then((r) => {
      if (!r.filas) throw new Error(r.error ?? 'Respuesta inválida del servidor de hojas')
      return r.filas
    })
}

// Una entrada por hoja y sesión: varios componentes que piden la misma hoja comparten la descarga y las filas ya
// leídas. Primero puede llegar la copia local y después la de la red (solo se avisa si cambió).
interface Entrada { firma?: number; filas?: Fila[]; error?: string; oyentes: Set<() => void> }
const entradas = new Map<string, Entrada>()

// Huella de las filas para saber si la versión de la red cambió, sin guardar una segunda copia en memoria.
function firma(filas: string[][]): number {
  let h = 2166136261
  for (const f of filas) for (const c of f) { for (let i = 0; i < c.length; i++) h = Math.imul(h ^ c.charCodeAt(i), 16777619); h = Math.imul(h ^ 31, 16777619) }
  return h >>> 0
}

function entrada(edificio: string, hoja: Hoja, leer: (csv: string) => Fila[]): Entrada {
  const clave = `${edificio}/${hoja}`
  let e = entradas.get(clave)
  if (e) return e
  const nueva: Entrada = { oyentes: new Set() }
  entradas.set(clave, nueva)
  const avisar = () => nueva.oyentes.forEach((f) => f())
  const poner = (filas: string[][]) => {
    const f = firma(filas)
    if (f === nueva.firma) return
    nueva.firma = f; nueva.filas = leer(Papa.unparse(filas)); nueva.error = undefined // mismas filas que el CSV publicado
    avisar()
  }
  let red = false
  const k = `${correoSesion()}|${clave}`
  leerCopia(k).then((c) => { if (!red && c && Date.now() - c.t < VENCE) poner(c.filas) })
  pedirHoja(edificio, hoja).then(
    (filas) => { red = true; poner(filas); guardarCopia(k, filas) },
    (err: Error) => {
      red = true
      if (nueva.filas) return // queda la copia local
      nueva.error = err.message; avisar()
      entradas.delete(clave) // un error no queda guardado: se reintenta la próxima vez
    },
  )
  return nueva
}

const lectorDe = (hoja: Hoja) => (hoja === 'contratos' ? leerContratos : hoja === 'uf' ? leerUF : leerCsv)

export type Estado<T> = { cargando: true } | { cargando: false; error: string } | { cargando: false; datos: T }

export function useHoja(edificio: Edificio, hoja: Hoja): Estado<Fila[]> {
  const tiene = edificio.hojas.includes(hoja)
  const [estado, setEstado] = useState<Estado<Fila[]>>({ cargando: true })
  useEffect(() => {
    if (!tiene) return setEstado({ cargando: false, error: `${edificio.nombre} no tiene la hoja "${hoja}" configurada` })
    const e = entrada(edificio.id, hoja, lectorDe(hoja))
    const ver = () => setEstado(e.filas ? { cargando: false, datos: e.filas } : e.error ? { cargando: false, error: e.error } : { cargando: true })
    ver()
    e.oyentes.add(ver)
    return () => { e.oyentes.delete(ver) }
  }, [tiene, edificio.id, edificio.nombre, hoja])
  return estado
}
