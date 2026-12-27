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

/*
 * Layouts novos do Nosso Time (dono 27/12 17:31: "Vamos colocar todos os layouts do nosso time e manter os que tem hoje do time em campo";
 * 17:24: "Não se muda configuração nenhuma do que tem lá, só os layouts"). Os nove entram ao lado das três linhas, que não mudam.
 * Cada layout novo usa as telas e as funções da linha 2 (o Cockpit); muda só o desenho: o Início tem a disposição de cada layout
 * (InicioTema.tsx) e as outras telas ganham o tema novo (tema.css). A escolha fica neste aparelho, como a linha.
 * Para testar direto pelo endereço: novo.html?tema=orbita
 */
export type Tema = 'nascente' | 'historia' | 'numeros' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa'
export const TEMAS: { id: Tema; nome: string; desc: string }[] = [
  { id: 'nascente', nome: 'Nascente', desc: 'O principal no centro e o que sai dele' },
  { id: 'historia', nome: 'História', desc: 'Uma secretaria por vez, com o caminho dela' },
  { id: 'numeros', nome: 'Números', desc: 'Tudo grande, lado a lado' },
  { id: 'origem', nome: 'Origem', desc: 'De onde vem cada coisa, tudo ligado' },
  { id: 'mural', nome: 'Mural', desc: 'A parede inteira em painéis cheios' },
  { id: 'orbita', nome: 'Órbita', desc: 'A rede no centro, as secretarias em volta' },
  { id: 'degraus', nome: 'Degraus', desc: 'A que mais precisa no alto, as outras descendo' },
  { id: 'cidade', nome: 'Cidade', desc: 'Um prédio para cada secretaria, com as janelas acesas' },
  { id: 'capa', nome: 'Capa', desc: 'A manchete enorme e as chamadas embaixo' },
]
const CHAVE_TEMA = 'novo-tema'
const ehTema = (v: unknown): v is Tema => TEMAS.some((t) => t.id === v)

export function lerTema(): Tema | null {
  try {
    const v = new URLSearchParams(location.search).get('tema') ?? localStorage.getItem(CHAVE_TEMA)
    return ehTema(v) ? v : null
  } catch { return null }
}

/** O layout novo escolhido (ou nenhum). Fica no html (data-tema) para o tema das outras telas. */
export function useTema(): [Tema | null, (t: Tema | null) => void] {
  const [tema, setTema] = useState<Tema | null>(lerTema)
  useEffect(() => {
    if (tema) document.documentElement.dataset.tema = tema; else delete document.documentElement.dataset.tema
    if (tema) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#040b1c')
    try { if (tema) localStorage.setItem(CHAVE_TEMA, tema); else localStorage.removeItem(CHAVE_TEMA) } catch { /* sem armazenamento */ }
  }, [tema])
  return [tema, setTema]
}

/** Resposta ao toque: vibração curta onde o aparelho deixa (Android); no iPhone fica só a animação. */
export function tocar() {
  try { navigator.vibrate?.(8) } catch { /* sem vibração */ }
}
