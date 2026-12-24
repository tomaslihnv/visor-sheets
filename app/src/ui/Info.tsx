// Ícono "i" que abre una nota (en vez de dejar el texto a la vista). Radix Popover: clic, toque o teclado.
import type { ReactNode } from 'react'
import * as Popover from '@radix-ui/react-popover'

export function Info({ children }: { children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger aria-label="Más información"
        className="grid size-6 shrink-0 place-items-center rounded-full text-gris ring-1 ring-slate-200 transition-colors hover:text-oscuro data-[state=open]:text-acento data-[state=open]:ring-acento">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="M12 11v6M12 7.5v.01" /></svg>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="start" sideOffset={6} collisionPadding={12}
          className="aparecer z-50 max-w-xs rounded-xl bg-white p-3 text-xs leading-relaxed text-gris shadow-2xl ring-1 ring-slate-200 outline-none">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
