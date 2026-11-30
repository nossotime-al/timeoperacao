import { useEffect, useState } from 'react'
import { onValue, set, remove, update } from 'firebase/database'
import { no } from './lib/firebase'

export type Fixado = { id: string; titulo: string; tela: string; secao?: string; em: string; ordem?: number }

let uidAtual = ''

/** Itens fixados no painel pessoal da pessoa logada (gabinete, prefeitura, governo, secretaria e equipe). */
export function usarFixados(uid?: string) {
  uidAtual = uid ?? ''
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
    fixado ? void remove(r) : void set(r, { id, titulo, tela, secao: secao ?? '', em: new Date().toISOString(), ordem: Date.now() })
  }
  return <button type="button" className={'btn-fixar' + (fixado ? ' on' : '')} onClick={alternar} aria-pressed={fixado}>{fixado ? 'Fixado' : 'Fixar no meu painel'}</button>
}

/** Bloco "Meu painel": sempre visível no topo do Painel. Só prefeito, secretário e governo arrastam para reordenar. */
export function MeuPainel({ fixados, abrir, podeArrastar = false }: { fixados: Record<string, Fixado>; abrir: (tela: string, secao?: string) => void; podeArrastar?: boolean }) {
  const [arrastando, setArrastando] = useState('')
  const itens = Object.values(fixados).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || b.em.localeCompare(a.em))
  const soltar = (alvo: string) => {
    if (!arrastando || arrastando === alvo || !uidAtual) return
    const ids = itens.map((i) => i.id)
    const de = ids.indexOf(arrastando), para = ids.indexOf(alvo)
    ids.splice(de, 1); ids.splice(para, 0, arrastando)
    const base = Date.now()
    const mudancas: Record<string, number> = {}
    ids.forEach((id, n) => { mudancas[id] = base + n })
    void update(no('painel_fixados', uidAtual), Object.fromEntries(ids.map((id) => [`${id}/ordem`, mudancas[id]])))
    setArrastando('')
  }
  return (
    <section className="meu-painel" aria-label="Meu painel">
      <div className="meu-painel-topo">
        <b>Meu painel</b>
        <span>{itens.length ? `${itens.length} fixado(s)` : 'vazio'}</span>
      </div>
      {!itens.length && <p className="meu-painel-vazio">Nada fixado ainda. Toque em "Fixar no meu painel" em qualquer seção: ela aparece aqui, com borda laranja tracejada e a marca Fixado.</p>}
      {itens.map((i) => (
        <button key={i.id} type="button" className={'meu-painel-item' + (arrastando === i.id ? ' arrastando' : '')}
          draggable={podeArrastar}
          onDragStart={() => setArrastando(i.id)}
          onDragOver={(e) => { if (podeArrastar) e.preventDefault() }}
          onDrop={(e) => { e.preventDefault(); soltar(i.id) }}
          onDragEnd={() => setArrastando('')}
          onClick={() => abrir(i.tela, i.secao)}>
          {podeArrastar && <span className="meu-painel-alca" aria-hidden="true">⠿</span>}
          <span className="meu-painel-marca">Fixado</span>
          <span className="meu-painel-titulo">{i.titulo}</span>
        </button>
      ))}
    </section>
  )
}
