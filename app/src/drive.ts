// Carpeta de Drive con los contratos de cada unidad, estacionamiento y bodega (número → id de carpeta).
// Se leen del sitio publicado (data/drive-folders-<edificio>.csv), que mantiene el repo insitu-contratos (privado):
// una carpeta nueva no requiere recompilar la app.
import Papa from 'papaparse'
import { useEffect, useState } from 'react'

export interface CarpetasDrive { depto: Record<string, string>; estac: Record<string, string>; bod: Record<string, string> }

export const urlDrive = (id: string) => `https://drive.google.com/drive/folders/${id}`

// Link a la carpeta de una unidad. Nombre exacto, sin espacios ("106 B" → "106B"); "05" → "5" solo si son puros
// dígitos: "1-A" es otra bodega que la 1, y abrir la de la 1 mostraría contratos de otro arrendatario.
export function enlaceDrive(mapa: Record<string, string> | undefined, n: string): string | undefined {
  const k = n.replace(/\s+/g, '')
  const id = mapa?.[k] ?? (/^\d+$/.test(k) ? mapa?.[String(parseInt(k, 10))] : undefined)
  return id ? urlDrive(id) : undefined
}

// En desarrollo la carpeta data/ queda fuera del servidor de Vite: se usa la publicada.
const BASE = import.meta.env.DEV ? 'https://tomaslihnv.github.io/visor-sheets/' : './'

// Ya cargadas; el PDF del stacking las lee de aquí (el plano las cargó antes).
export const DRIVE: Record<string, CarpetasDrive> = {}
const cargas: Record<string, Promise<void>> = {}

function cargar(id: string): Promise<void> {
  return (cargas[id] ??= fetch(`${BASE}data/drive-folders-${id}.csv`, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((t) => { DRIVE[id] = leerCarpetas(t) })
    .catch(() => {})) // sin carpetas: las celdas muestran la ficha en vez de abrir Drive
}

// CSV con columnas tipo (depto|estac|bod), numero, folder_id
export function leerCarpetas(csv: string): CarpetasDrive {
  const m: CarpetasDrive = { depto: {}, estac: {}, bod: {} }
  for (const f of Papa.parse<Record<string, string>>(csv.trim(), { header: true, skipEmptyLines: true }).data) {
    const mapa = m[f.tipo as keyof CarpetasDrive]
    if (mapa && f.numero && f.folder_id) mapa[f.numero] = f.folder_id
  }
  return m
}

export function useDrive(id: string): CarpetasDrive | undefined {
  const [, refrescar] = useState(0)
  useEffect(() => { cargar(id).then(() => refrescar((x) => x + 1)) }, [id])
  return DRIVE[id]
}
