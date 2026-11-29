import { useState } from 'react'
import { Icone } from './Mesa'
import { entrarNoLocal, type Funcao } from './lib/navegacao'
import { ORGAO } from './lib/firebase'

/*
 * Tela exclusiva da tarefa (Modelo 1 · Lista institucional, escolhido pelo dono em 29/11).
 * Faixa azul com a tarefa e o local; "Trocar" abre uma folha com os outros locais e "Sair da conta".
 * Sem abas embaixo: a pessoa fica só naquela inspeção (ou naquele chamado) até trocar.
 */
export const NOME_FUNCAO: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Resolver chamados' }
const CURTO: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Resolver' }
const ICONE: Record<Funcao, string> = { insp: 'insp', abrir: 'abrir', res: 'res' }

export const sigla = (nome: string) => {
  const p = nome.replace(/[·.-]/g, ' ').split(/\s+/).filter(Boolean)
  const caixa = p.find((x) => x.length >= 2 && x === x.toUpperCase())
  return (caixa ?? p.map((x) => x[0]).join('')).slice(0, 3).toUpperCase()
}

export type Local = { orgao: string; nome: string; detalhe?: string }

export function FocoBarra({ funcao, local, escola, voltar, funcoes, locais, sair }: {
  funcao: Funcao; local: string; escola?: string; voltar?: { rotulo: string; ir: () => void }
  funcoes: Funcao[]; locais: Local[]; sair: () => void
}) {
  const [folha, setFolha] = useState(false)
  const opcoes = funcoes.flatMap((f) => locais.map((l) => ({ f, l })))
  return (
    <>
      <div className="foco-barra no-print">
        <div className="foco-l1">
          <div className="foco-onde">
            <span className="foco-mod"><Icone n={ICONE[funcao]} t={15} /> {NOME_FUNCAO[funcao]}</span>
            <h1>{local}{escola && <small> · {escola}</small>}</h1>
          </div>
          <button type="button" className="foco-trocar" onClick={() => setFolha(true)}><Icone n="troca" t={16} /> Trocar</button>
        </div>
        {voltar && <button type="button" className="foco-voltar" onClick={voltar.ir}>‹ {voltar.rotulo}</button>}
      </div>
      {folha && (
        <div className="foco-veu no-print" role="dialog" aria-modal="true" aria-labelledby="foco-folha-t" onClick={(e) => { if (e.target === e.currentTarget) setFolha(false) }}>
          <div className="foco-folha">
            <span className="foco-alca" aria-hidden="true" />
            <h2 id="foco-folha-t">Trocar de local</h2>
            <p>Ao abrir o app de novo, você volta direto para onde parou.</p>
            <div className="foco-ops">
              {opcoes.map(({ f, l }) => {
                const atual = f === funcao && l.orgao === ORGAO
                return (
                  <button key={f + l.orgao} type="button" className={'foco-op' + (atual ? ' atual' : '')}
                    onClick={() => { setFolha(false); if (!atual) entrarNoLocal(f, l.orgao) }}>
                    <span className="foco-sig">{sigla(l.nome)}</span>
                    <span className="foco-op-t">{CURTO[f]} · {l.nome}</span>
                    {atual && <small>atual</small>}
                  </button>
                )
              })}
            </div>
            <button type="button" className="foco-sair" onClick={() => { setFolha(false); sair() }}>Sair da conta</button>
          </div>
        </div>
      )}
    </>
  )
}

/** Escolha da tarefa e do local (só aparecem os liberados). Quem tem uma opção só nem vê esta tela. */
export function EscolherTarefa({ nome, funcoes, locais, rascunho }: {
  nome?: string; funcoes: Funcao[]; locais: Local[]; rascunho?: { orgao: string; escola: string }
}) {
  return (
    <div className="foco-escolha">
      <h1>{nome ? `Olá, ${nome.split(' ')[0]}. Onde você vai trabalhar?` : 'Onde você vai trabalhar?'}</h1>
      <p className="foco-dica">Só aparecem os locais liberados para você.</p>
      {funcoes.map((f) => (
        <section key={f} className="foco-grupo">
          <h2 className="foco-rot"><Icone n={ICONE[f]} t={15} /> {NOME_FUNCAO[f]}</h2>
          <div className="foco-lista">
            {locais.map((l) => (
              <button key={l.orgao} type="button" className="foco-it" onClick={() => entrarNoLocal(f, l.orgao)}>
                <span className="foco-sig">{sigla(l.nome)}</span>
                <span className="foco-it-t"><b>{l.nome}</b>{l.detalhe && f === 'insp' && <small>{l.detalhe}</small>}
                  {f === 'insp' && rascunho?.orgao === l.orgao && <span className="foco-em">Visita aberta: {rascunho.escola}</span>}</span>
                <Icone n="seta" t={18} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
