import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { Ic, type NomeIcone } from './icones'
import { tocar, type Linha } from './linha'
import type { Pasta } from './operacao'

/*
 * Dentro da pasta, antes da vistoria (dono 11/12, como no modelo dele): duas abas, Nova vistoria e Ranking e histórico.
 * Controle segmentado com marcador que desliza, setas do teclado, leitor de tela (tablist) e o alerta das péssimas na aba do ranking.
 * Cada linha tem a sua forma: 1 pílula clara, 2 trilho mono com brilho, 3 cápsula flutuando na borda do cabeçalho.
 */
export type AbaPasta = 'vistoria' | 'ranking'
// a troca de aba remonta a tela; quem trocou pelo teclado continua com o foco na aba nova
let focarAba = false
export function AbasPasta({ linha, pasta, aba, mudar }: { linha: Linha; pasta: Pasta; aba: AbaPasta; mudar: (a: AbaPasta) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const itens: [AbaPasta, string, NomeIcone][] = [['vistoria', 'Nova vistoria', 'mais2'], ['ranking', linha === 2 ? 'Ranking' : 'Ranking e histórico', 'trofeu']]
  useLayoutEffect(() => { if (!focarAba) return; focarAba = false; refs.current[aba === 'vistoria' ? 0 : 1]?.focus({ preventScroll: true }) }, [aba])
  const ir = (a: AbaPasta) => { if (a === aba) return; tocar(); mudar(a) }
  const teclas = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : aba === 'vistoria' ? 1 : 0
    focarAba = itens[i][0] !== aba; ir(itens[i][0]); refs.current[i]?.focus()
  }
  return (
    <div className={`nv-ab nv-ab${linha}`} role="tablist" aria-label={`Pasta ${pasta.sigla}`} onKeyDown={teclas} data-aba={aba}>
      <span className="nv-ab-marca" aria-hidden="true" />
      {itens.map(([id, t, ic], i) => (
        <button key={id} ref={(el) => { refs.current[i] = el }} type="button" role="tab" id={`nv-ab-${id}`} aria-selected={aba === id} tabIndex={aba === id ? 0 : -1}
          className={'nv-ab-b' + (aba === id ? ' on' : '')} onClick={() => ir(id)}>
          {linha === 3 && <Ic n={ic} t={17} w={2.2} />}
          <span>{t}</span>
          {id === 'ranking' && pasta.pessimo > 0 && <em className="nv-ab-alerta" aria-label={`${pasta.pessimo} ${pasta.pessimo === 1 ? 'péssima' : 'péssimas'}`}>{pasta.pessimo}</em>}
        </button>
      ))}
    </div>
  )
}
