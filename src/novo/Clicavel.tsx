import type { ReactNode } from 'react'
import { tocar } from './linha'

/*
 * Dono 13/12: "tudo que tiver informações tem que ser clicáveis em todo o Time em Campo".
 * Alvo: um toque que cobre o bloco inteiro por cima, sem mudar nada do desenho. O bloco leva a classe nv-clica;
 * o "?" da ajuda e os botões que já existiam no bloco continuam por cima (nv-sobre) e abrem o que já abriam.
 * extra: o bloco já tem um botão que faz a mesma coisa; o alvo só aumenta a área do toque e não entra no Tab nem no leitor.
 */
export function Alvo({ rotulo, ir, extra = false }: { rotulo: string; ir: () => void; extra?: boolean }) {
  return (
    <button type="button" className="nv-alvo" aria-label={extra ? undefined : rotulo} aria-hidden={extra || undefined} tabIndex={extra ? -1 : undefined}
      onClick={() => { tocar(); ir() }} />
  )
}

/** Número ou palavra que abre o detalhe, no meio de um texto: herda a letra e a cor de onde está. */
export function Toque({ rotulo, ir, children, className = '' }: { rotulo: string; ir: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" className={'nv-tbt ' + className} aria-label={rotulo} onClick={(e) => { e.stopPropagation(); tocar(); ir() }}>
      {children}
    </button>
  )
}
