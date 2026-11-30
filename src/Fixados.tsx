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

/** Lista do "Meu painel": cada item leva de volta à tela de origem. */
export function MeuPainel({ fixados, abrir }: { fixados: Record<string, Fixado>; abrir: (tela: string, secao?: string) => void }) {
  const itens = Object.values(fixados).sort((a, b) => b.em.localeCompare(a.em))
  if (!itens.length) return <div className="panel"><p>Nenhum item fixado ainda. Use "Fixar no meu painel" em qualquer cartão ou seção.</p></div>
  return (
    <div className="panel">
      <h2>Meu painel</h2>
      <ul className="meu-painel-lista">
        {itens.map((i) => <li key={i.id}><button type="button" onClick={() => abrir(i.tela, i.secao)}>{i.titulo}</button></li>)}
      </ul>
    </div>
  )
}
