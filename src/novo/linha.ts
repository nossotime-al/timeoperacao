import { useEffect, useState } from 'react'

/*
 * As três linhas aprovadas pelo dono (10/12 e 11/12): 1 Claro, 2 Escuro, 3 Cor do cliente.
 * Cada linha tem a sua própria disposição de tela, não só a cor. A escolha fica neste aparelho.
 * Para testar uma linha direto pelo endereço: novo.html?linha=2
 */
export type Linha = 1 | 2 | 3
export const LINHAS: { n: Linha; nome: string; desc: string }[] = [
  { n: 1, nome: 'Claro', desc: 'Visão da operação, em lista' },
  { n: 2, nome: 'Escuro', desc: 'Centro de comando, em blocos' },
  { n: 3, nome: 'Cor do cliente', desc: 'O que precisa de você primeiro' },
]
const CHAVE = 'novo-linha'
const FUNDO: Record<Linha, string> = { 1: '#f4f6f9', 2: '#061630', 3: '#103656' }

export function lerLinha(): Linha {
  try {
    const v = Number(new URLSearchParams(location.search).get('linha') || localStorage.getItem(CHAVE))
    return v === 2 || v === 3 ? v : 1
  } catch { return 1 }
}

export function useLinha(): [Linha, (l: Linha) => void] {
  const [linha, setLinha] = useState<Linha>(lerLinha)
  useEffect(() => {
    document.documentElement.dataset.linha = String(linha)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', FUNDO[linha])
    try { localStorage.setItem(CHAVE, String(linha)) } catch { /* sem armazenamento */ }
  }, [linha])
  return [linha, setLinha]
}

/** Resposta ao toque: vibração curta onde o aparelho deixa (Android); no iPhone fica só a animação. */
export function tocar() {
  try { navigator.vibrate?.(8) } catch { /* sem vibração */ }
}
