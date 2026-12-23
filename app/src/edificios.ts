// Todo lo propio de cada edificio vive aquí. Ningún componente pregunta "¿es Tomás Moro?":
// lee esta configuración. Agregar un edificio = agregar su entrada (hojas, layout, colores) y su logo.
import type { Layout } from './dominio/layout'
import { LAYOUT_ECH, LAYOUT_IRR, LAYOUT_TM } from './layouts'
import logoTM from './assets/logos/tm.svg'
import logoIRR from './assets/logos/irr.svg'
import logoECH from './assets/logos/ech.svg'

export type Hoja = 'estatus' | 'evolucion' | 'est' | 'bod' | 'venc' | 'sal' | 'contratos' | 'reparacion' | 'uf' | 'morosidad' | 'serie'

export interface Edificio {
  id: string
  nombre: string // "INSITU Tomás Moro"
  corto: string // "Tomás Moro": va en la píldora de la barra
  logo: string // SVG recreado del logo de su sitio web (assets/logos)
  // Color del edificio en gráficos y láminas (linea), y acento de la interfaz: texto/botones (base),
  // fondos de selección (suave) y hover (fuerte). La base tiene contraste suficiente sobre blanco.
  color: { linea: string; base: string; suave: string; fuerte: string }
  // Colores del logo: "IN" a la izquierda y el nombre a la derecha, como la píldora INSITU.
  pildora: { izq: string; textoIzq: string; der: string; textoDer: string }
  hojas: Hoja[] // pestañas de su Rent Roll automático y de su base histórica ('serie'), que entrega apps-script/Codigo.gs
  layout: Layout
}

const OSCURO = '#24282d'

export const EDIFICIOS: Edificio[] = [
  {
    id: 'irr',
    nombre: 'INSITU Irarrázaval',
    corto: 'Irarrázaval',
    logo: logoIRR,
    color: { linea: '#27cd7a', base: '#1a8f55', suave: '#e2f6ea', fuerte: '#147346' },
    pildora: { izq: OSCURO, textoIzq: '#27cd7a', der: '#27cd7a', textoDer: OSCURO },
    hojas: ['estatus', 'evolucion', 'est', 'bod', 'venc', 'sal', 'contratos', 'reparacion', 'uf', 'morosidad', 'serie'],
    layout: LAYOUT_IRR,
  },
  {
    id: 'ech',
    nombre: 'INSITU Echaurren',
    corto: 'Echaurren',
    logo: logoECH,
    color: { linea: '#34c1d6', base: '#1d8798', suave: '#dff3f7', fuerte: '#176d7b' },
    pildora: { izq: '#34c1d6', textoIzq: OSCURO, der: OSCURO, textoDer: '#34c1d6' },
    hojas: ['estatus', 'evolucion', 'est', 'bod', 'venc', 'sal', 'contratos', 'uf', 'morosidad', 'serie'],
    layout: LAYOUT_ECH,
  },
  {
    id: 'tm',
    nombre: 'INSITU Tomás Moro',
    corto: 'Tomás Moro',
    logo: logoTM,
    // El crema del logo (#ede0ce) casi no se ve sobre blanco: la línea usa un beige más profundo.
    color: { linea: '#c9ac80', base: '#956e37', suave: '#f3ebde', fuerte: '#7a5a2d' },
    pildora: { izq: '#ede0ce', textoIzq: OSCURO, der: OSCURO, textoDer: '#ede0ce' },
    hojas: ['estatus', 'evolucion', 'est', 'bod', 'venc', 'sal', 'contratos', 'uf', 'morosidad', 'serie'],
    layout: LAYOUT_TM,
  },
]

// Visor anterior, publicado en /visor-sheets/anterior/: ahí siguen las pestañas aún no migradas.
