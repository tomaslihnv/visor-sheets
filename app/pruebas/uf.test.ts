import { afterEach, describe, expect, it, vi } from 'vitest'
import { valoresUF } from '../src/datos/uf'

describe('valoresUF', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('con varias fechas pide el año completo una vez y saca cada día de la serie', async () => {
    const fetch = vi.fn(async (url: string) => {
      expect(url).toBe('https://mindicador.cl/api/uf/2025')
      return new Response(JSON.stringify({ serie: [
        { fecha: '2025-10-30T03:00:00.000Z', valor: 39500.1 },
        { fecha: '2025-11-01T03:00:00.000Z', valor: 39520.5 },
        { fecha: '2025-07-31T04:00:00.000Z', valor: 39200 },
      ] }))
    })
    vi.stubGlobal('fetch', fetch)
    const v = await valoresUF(['30-10-2025', '01-11-2025', '31-07-2025', '30-10-2025'])
    expect(v).toEqual({ '30-10-2025': 39500.1, '01-11-2025': 39520.5, '31-07-2025': 39200 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
