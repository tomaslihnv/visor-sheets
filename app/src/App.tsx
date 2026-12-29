import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { User } from 'firebase/auth'
import { saludo, nombreDe } from './ui/saludo'
import { EDIFICIOS } from './edificios'
import { Pildora } from './ui/Pildora'
import { InterruptorMoneda } from './ui/Moneda'
import { salir } from './auth'
import { borrarCopiaLocal } from './datos/hojas'
import { Renovaciones } from './renovaciones/Renovaciones'
import { EvolucionArriendos } from './indicadores/evolucionArriendos/Grafico'
import { StackingPlan } from './stacking/StackingPlan'
import { GraficoAntiguedad, GraficoDesglose, GraficoEntrada, GraficoFlujo, GraficoMotivo, GraficoNetos, GraficoRenewal, GraficoSalidas, GraficoVencimientos } from './indicadores/evolucion/Graficos'
import { PestanaLaminas } from './laminas/PestanaLaminas'
import { TablaEstatus, TablaHoja } from './tablas/Tablas'
import { Reparaciones } from './reparaciones/Reparaciones'
import { Morosidad } from './morosidad/Morosidad'
import { Tarifas } from './tarifas/Tarifas'
import { Caracterizacion } from './caracterizacion/Caracterizacion'


// Páginas a nivel de edificio. Cada una vive en su #hash (no cambian al agruparlas en el menú).
const PESTANAS = [
  { id: 'stacking', nombre: 'Stacking Plan' },
  { id: 'evolucion', nombre: 'Evolución' },
  { id: 'estatus', nombre: 'Estatus Actual' },
  { id: 'arriendos', nombre: 'Evolución de Arriendos' },
  { id: 'estac', nombre: 'Estacionamientos' },
  { id: 'bodegas', nombre: 'Bodegas' },
  { id: 'venc', nombre: 'Vencimientos' },
  { id: 'renovaciones', nombre: 'Renovaciones' },
  { id: 'sal', nombre: 'Salidas' },
  { id: 'reparaciones', nombre: 'Reparaciones' },
  { id: 'morosidad', nombre: 'Morosidad' },
  { id: 'tarifas', nombre: 'Tarifas' },
  { id: 'caracterizacion', nombre: 'Caracterización' },
  { id: 'laminas', nombre: 'Láminas' },
] as const
type IdPestana = (typeof PESTANAS)[number]['id']
const nombreDe_ = (id: IdPestana) => PESTANAS.find((p) => p.id === id)!.nombre

// Menú: páginas sueltas o grupos que se despliegan hacia abajo (hover en computador, toque en teléfono).
const MENU: (IdPestana | { nombre: string; paginas: IdPestana[] })[] = [
  'stacking',
  'evolucion',
  { nombre: 'Gestión', paginas: ['renovaciones', 'tarifas', 'morosidad', 'reparaciones'] },
  'caracterizacion',
  { nombre: 'Planillas', paginas: ['estatus', 'arriendos', 'estac', 'bodegas', 'venc', 'sal'] },
  'laminas',
]

// La pestaña vive en el #hash: sobrevive a recargar y se puede compartir el link.
const pestanaDelHash = (): IdPestana => PESTANAS.find((p) => '#' + p.id === location.hash)?.id ?? 'stacking'

export function App({ usuario }: { usuario: User }) {
  const [id, setId] = useState(() => {
    const pedido = new URLSearchParams(location.search).get('b')
    return EDIFICIOS.find((e) => e.id === pedido)?.id ?? EDIFICIOS[0].id
  })
  const edificio = EDIFICIOS.find((e) => e.id === id)!

  // El edificio queda en la URL (?b=) para recargar o compartir, y su color pasa a ser el acento de toda la
  // interfaz. Se fija en <html> y no en un div: los paneles flotantes se dibujan fuera del árbol de la app.
  useEffect(() => {
    const url = new URL(location.href)
    url.searchParams.set('b', id)
    history.replaceState(null, '', url)
    const raiz = document.documentElement.style
    raiz.setProperty('--color-acento', edificio.color.base)
    raiz.setProperty('--color-acento-suave', edificio.color.suave)
    raiz.setProperty('--color-acento-fuerte', edificio.color.fuerte)
  }, [id, edificio])

  // Un saludo por sesión (no cambia al navegar).
  const [bienvenida] = useState(() => saludo(nombreDe(usuario)))
  const [pestana, setPestana] = useState<IdPestana>(pestanaDelHash)
  useEffect(() => {
    const alCambiar = () => setPestana(pestanaDelHash())
    addEventListener('hashchange', alCambiar)
    return () => removeEventListener('hashchange', alCambiar)
  }, [])

  // En el teléfono las barras de edificios y pestañas se desplazan de lado: la elegida queda siempre a la vista.
  const edificiosNav = useRef<HTMLElement>(null)
  const pestanasNav = useRef<HTMLElement>(null)
  useEffect(() => {
    for (const [nav, sel] of [[edificiosNav, '[aria-pressed=true]'], [pestanasNav, '[aria-current=page]']] as const)
      nav.current?.querySelector(sel)?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [id, pestana])

  return (
    <div className="min-h-screen">
      <header className="encabezado-visor sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex items-center gap-3 px-3 py-2.5 sm:gap-4 sm:px-6">
          <span className="hidden text-sm font-bold tracking-widest text-burdeo sm:inline">INSITU</span>
          <nav ref={edificiosNav} className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,black_85%,transparent)]">
            {EDIFICIOS.map((e) => (
              <button key={e.id} onClick={() => setId(e.id)} aria-pressed={e.id === id} className="shrink-0 rounded-full">
                <Pildora e={e} activa={e.id === id} />
              </button>
            ))}
          </nav>
          <h1 className="sr-only">{edificio.nombre}</h1>
          <InterruptorMoneda />
          <span className="hidden shrink-0 text-sm text-gris md:inline" title={usuario.email ?? undefined}>{bienvenida}</span>
          <button onClick={() => borrarCopiaLocal().then(salir)} className="shrink-0 text-xs font-medium text-gris hover:text-oscuro">Salir</button>
        </div>
        <nav ref={pestanasNav} className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 [scrollbar-width:none] sm:px-6 max-sm:[mask-image:linear-gradient(to_right,black_85%,transparent)]">
          {MENU.map((m) => typeof m === 'string'
            ? <a key={m} href={'#' + m} aria-current={pestana === m ? 'page' : undefined} className={claseTab(pestana === m)}>{nombreDe_(m)}</a>
            : <Grupo key={m.nombre} nombre={m.nombre} paginas={m.paginas} actual={pestana} />)}
        </nav>
      </header>

      <main className="px-3 py-4 sm:px-6 sm:py-6">
        {pestana === 'stacking' && <StackingPlan key={edificio.id} edificio={edificio} />}
        {pestana === 'evolucion' && (
          // Mismo orden del visor anterior; en pantallas anchas, de a dos.
          <div key={edificio.id} className="grid gap-6 2xl:grid-cols-2">
            <EvolucionArriendos edificio={edificio} />
            <GraficoNetos edificio={edificio} />
            <GraficoVencimientos edificio={edificio} />
            <GraficoRenewal edificio={edificio} />
            <GraficoEntrada edificio={edificio} />
            <GraficoFlujo edificio={edificio} />
            <GraficoSalidas edificio={edificio} />
            <GraficoDesglose edificio={edificio} />
            <GraficoMotivo edificio={edificio} />
            <GraficoAntiguedad edificio={edificio} />
          </div>
        )}
        {pestana === 'estatus' && <TablaEstatus key={edificio.id} edificio={edificio} />}
        {pestana === 'arriendos' && <TablaHoja key={edificio.id} edificio={edificio} hoja="evolucion" />}
        {pestana === 'estac' && <TablaHoja key={edificio.id} edificio={edificio} hoja="est" />}
        {pestana === 'bodegas' && <TablaHoja key={edificio.id} edificio={edificio} hoja="bod" />}
        {pestana === 'venc' && <TablaHoja key={edificio.id} edificio={edificio} hoja="venc" />}
        {pestana === 'renovaciones' && (
          <div key={edificio.id} className="space-y-6">
            <Renovaciones edificio={edificio} />
            <GraficoVencimientos edificio={edificio} />
          </div>
        )}
        {pestana === 'sal' && <TablaHoja key={edificio.id} edificio={edificio} hoja="sal" />}
        {pestana === 'morosidad' && <Morosidad key={edificio.id} edificio={edificio} />}
        {pestana === 'tarifas' && <Tarifas key={edificio.id} edificio={edificio} />}
        {pestana === 'reparaciones' && <Reparaciones key={edificio.id} edificio={edificio} />}
        {pestana === 'caracterizacion' && <Caracterizacion key={edificio.id} edificio={edificio} />}
        {pestana === 'laminas' && <PestanaLaminas key={edificio.id} edificio={edificio} />}
      </main>
    </div>
  )
}

const claseTab = (activa: boolean) =>
  `-mb-px flex items-center gap-1 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${activa ? 'border-acento text-acento' : 'border-transparent text-gris hover:text-oscuro'}`

// Grupo del menú. La lista va en <body> con posición fija tomada del botón: dentro del encabezado (desenfoque de
// fondo y barra que se desliza de lado) quedaba recortada. Con mouse abre al pasar; con toque o teclado, al hacer clic.
function Grupo({ nombre, paginas, actual }: { nombre: string; paginas: IdPestana[]; actual: IdPestana }) {
  const boton = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number } | null>(null)
  // Si no cabe hacia la derecha (teléfono), se alinea al borde derecho del botón.
  const abrir = () => { const r = boton.current!.getBoundingClientRect(); setPos(r.left + 240 > innerWidth ? { top: r.bottom, right: Math.max(8, innerWidth - r.right) } : { top: r.bottom, left: r.left }) }
  const cerrar = () => setPos(null)
  const hover = useRef(false) // abierto por mouse: el clic en el título no lo cierra
  const conMouse = (dentro: boolean) => (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; hover.current = dentro; if (dentro) abrir(); else cerrar() }
  useEffect(() => {
    if (!pos) return
    const fuera = (e: Event) => { const t = e.target as Element; if (!boton.current?.parentElement?.contains(t) && !t.closest?.('[role=menu]')) cerrar() }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    addEventListener('pointerdown', fuera); addEventListener('keydown', tecla); addEventListener('scroll', abrir, true); addEventListener('hashchange', cerrar)
    return () => { removeEventListener('pointerdown', fuera); removeEventListener('keydown', tecla); removeEventListener('scroll', abrir, true); removeEventListener('hashchange', cerrar) }
  }, [!!pos]) // solo al abrir y cerrar; al desplazar se reubica
  const activa = paginas.includes(actual)
  return (
    <div onPointerEnter={conMouse(true)} onPointerLeave={conMouse(false)} className="flex">
      <button ref={boton} onClick={() => (hover.current ? abrir() : pos ? cerrar() : abrir())} aria-expanded={!!pos} aria-haspopup="menu"
        aria-current={activa ? 'page' : undefined} className={claseTab(activa)}>
        {nombre}
        <svg viewBox="0 0 20 20" className={`size-3.5 transition-transform ${pos ? 'rotate-180' : ''}`} fill="currentColor" aria-hidden><path d="M5.2 7.5a.75.75 0 0 1 1.06 0L10 11.2l3.74-3.7a.75.75 0 1 1 1.06 1.06l-4.27 4.24a.75.75 0 0 1-1.06 0L5.2 8.56a.75.75 0 0 1 0-1.06Z" /></svg>
      </button>
      {pos && createPortal(
        <div role="menu" style={pos} onPointerEnter={conMouse(true)} onPointerLeave={conMouse(false)} className="fixed z-40 min-w-52 rounded-b-xl border border-slate-200 bg-white py-1.5 shadow-lg">
          {paginas.map((p) => (
            <a key={p} role="menuitem" href={'#' + p} onClick={cerrar} aria-current={actual === p ? 'page' : undefined}
              className={`block px-4 py-2 text-sm whitespace-nowrap ${actual === p ? 'bg-acento-suave font-semibold text-acento' : 'text-oscuro hover:bg-slate-50'}`}>
              {nombreDe_(p)}
            </a>
          ))}
        </div>, document.body)}
    </div>
  )
}
