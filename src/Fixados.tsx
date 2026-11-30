import { useEffect, useState } from 'react'
import { onValue, set, remove } from 'firebase/database'
import { no } from './lib/firebase'

export type Fixado = { id: string; titulo: string; tela: string; secao?: string; em: string }

/** Itens fixados no painel pessoal da pessoa logada (gabinete, prefeitura, governo, secretaria e equipe). */
export function usarFixados(uid?: string) {
  const [itens, setItens] = useState<Record<string, Fixado>>({})
  useEffect(() => {
    if (!uid) return
    return onValue(no('painel_fixados', uid), (s) => setItens((s.val() as Record<string, Fixado>) || {}), () => setItens({}))
  }, [uid])
  return itens
}

/** Botão para fixar ou desfazer um item no painel pessoal. */
export function BotaoFixar({ uid, id, titulo, tela, secao, fixados }: { uid?: string; id: string; titulo: string; tela: string; secao?: string; fixados: Record<string, Fixado> }) {
  if (!uid) return null
  const fixado = Boolean(fixados[id])
  const alternar = (e: React.MouseEvent) => {
    e.stopPropagation()
    const r = no('painel_fixados', uid, id)
    fixado ? void remove(r) : void set(r, { id, titulo, tela, secao: secao ?? '', em: new Date().toISOString() })
  }
  return <button type="button" className={'btn-fixar' + (fixado ? ' on' : '')} onClick={alternar} aria-pressed={fixado}>{fixado ? 'Fixado' : 'Fixar no meu painel'}</button>
}

/** Bloco "Meu painel": sempre visível no topo do Painel, com os itens fixados ou arrastados pela pessoa. */
export function MeuPainel({ fixados, abrir }: { fixados: Record<string, Fixado>; abrir: (tela: string, secao?: string) => void }) {
  const itens = Object.values(fixados).sort((a, b) => b.em.localeCompare(a.em))
  return (
    <section className="meu-painel" aria-label="Meu painel">
      <div className="meu-painel-topo">
        <b>Meu painel</b>
        <span>{itens.length ? `${itens.length} fixado(s)` : 'vazio'}</span>
      </div>
      {!itens.length && <p className="meu-painel-vazio">Nada fixado ainda. Toque em "Fixar no meu painel" em qualquer seção: ela aparece aqui, com borda laranja tracejada e a marca Fixado.</p>}
      {itens.map((i) => (
        <button key={i.id} type="button" className="meu-painel-item" onClick={() => abrir(i.tela, i.secao)}>
          <span className="meu-painel-marca">Fixado</span>
          <span className="meu-painel-titulo">{i.titulo}</span>
        </button>
      ))}
    </section>
  )
}
