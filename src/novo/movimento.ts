import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

/** Troca de tela com a transição nativa do navegador, onde houver (e sem ela para quem pede menos movimento). */
export function comTransicao(f: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  const calmo = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (d.startViewTransition && !calmo) d.startViewTransition(() => flushSync(f))
  else f()
}
/** Esc fecha a folha aberta (teclado e leitor de tela). */
export function useEsc(f: () => void, ativo = true) {
  const r = useRef(f)
  r.current = f
  useEffect(() => {
    if (!ativo) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') r.current() }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [ativo])
}
