import { useEffect, useState } from 'react'
import Papa from 'papaparse'
import type { Edificio, Hoja } from '../edificios'
import { tokenSesion } from '../auth'

export type Fila = Record<string, string>

// Una descarga por hoja y sesión: varios componentes que piden la misma hoja comparten la promesa.
const cache = new Map<string, Promise<Fila[]>>()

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

export function cargarHoja(edificio: string, hoja: Hoja, leer: (csv: string) => Fila[] = leerCsv): Promise<Fila[]> {
  const clave = `${edificio}/${hoja}`
  if (!cache.has(clave)) {
    const p = tokenSesion()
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
        return leer(Papa.unparse(r.filas)) // mismas filas que el CSV publicado: los lectores no cambian
      })
    p.catch(() => cache.delete(clave)) // un error no queda guardado: se reintenta la próxima vez
    cache.set(clave, p)
  }
  return cache.get(clave)!
}

export type Estado<T> = { cargando: true } | { cargando: false; error: string } | { cargando: false; datos: T }

export function useHoja(edificio: Edificio, hoja: Hoja): Estado<Fila[]> {
  const tiene = edificio.hojas.includes(hoja)
  const [estado, setEstado] = useState<Estado<Fila[]>>({ cargando: true })
  useEffect(() => {
    if (!tiene) return setEstado({ cargando: false, error: `${edificio.nombre} no tiene la hoja "${hoja}" configurada` })
    let vigente = true
    setEstado({ cargando: true })
    cargarHoja(edificio.id, hoja, hoja === 'contratos' ? leerContratos : hoja === 'uf' ? leerUF : undefined).then(
      (datos) => vigente && setEstado({ cargando: false, datos }),
      (e: Error) => vigente && setEstado({ cargando: false, error: e.message }),
    )
    return () => { vigente = false }
  }, [tiene, edificio.id, edificio.nombre, hoja])
  return estado
}
