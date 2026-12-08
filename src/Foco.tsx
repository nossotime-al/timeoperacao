import { Ajuda } from './Ajuda'
import { useState } from 'react'
import { Icone } from './Mesa'
import { entrarNoLocal, sairDaTarefa, type Funcao } from './lib/navegacao'
import { ORGAO, usarOrgao } from './lib/firebase'
import type { Unidade, Vistoria } from './lib/modelo'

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
  return (caixa ?? p.map((x) => x[0]).join('')).slice(0, 5).toUpperCase()
}

export type Local = { orgao: string; nome: string; detalhe?: string }

export function FocoBarra({ funcao, local, escola, regiao, voltar, funcoes, locais, sair }: {
  funcao: Funcao; local: string; escola?: string; regiao?: string; voltar?: { rotulo: string; ir: () => void }
  funcoes: Funcao[]; locais: Local[]; sair: () => void
}) {
  const [folha, setFolha] = useState(false)
  const opcoes = funcoes.flatMap((f) => locais.map((l) => ({ f, l })))
  return (
    <>
      <div className="foco-barra no-print">
        <div className="foco-l1">
          <div className="foco-onde">
            <span className="foco-mod"><Icone n={ICONE[funcao]} t={15} /> {NOME_FUNCAO[funcao]}{(escola || regiao) && <> · {escola ? (regiao || local) : local}</>}</span>
            <h1>{escola || regiao || local}</h1>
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
            <button type="button" className="foco-sair foco-cartoes" onClick={() => { setFolha(false); sairDaTarefa() }}>Voltar para a tela inicial</button>
            <button type="button" className="foco-sair" onClick={() => { setFolha(false); sair() }}>Sair da conta</button>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * Troca de secretaria na tela inicial (acessos extras dados no Time ADM > Acessos).
 * Só aparece para quem trabalha em mais de uma. O que a pessoa preencher vai para a secretaria escolhida.
 */
export function TrocarSecretaria({ locais }: { locais: Local[] }) {
  if (locais.length < 2) return null
  return (
    <div className="sec-troca no-print" role="group" aria-label="Secretaria">
      <span className="sec-rot">Você está em</span>
      <div className="sec-ops">
        {locais.map((l) => (
          <button key={l.orgao} type="button" className={'sec-op' + (l.orgao === ORGAO ? ' on' : '')} aria-pressed={l.orgao === ORGAO}
            onClick={() => { if (l.orgao === ORGAO) return; usarOrgao(l.orgao); sairDaTarefa(); location.hash = ''; location.reload() }}>
            <span className="foco-sig">{sigla(l.nome)}</span><span className="sec-t">{l.nome}</span>
          </button>
        ))}
      </div>
      <small className="sec-dica">O que você preencher vai para a secretaria marcada.</small>
    </div>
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

/* Bairros de cada Região de Articulação, como na relação oficial de unidades da SEMED Maceió. */
const BAIRROS: Record<string, string> = {
  'RA 1': 'Mangabeiras, Jatiúca, Poço, Ponta Verde, Ponta da Terra, Jaraguá e Pajuçara',
  'RA 2': 'Vergel do Lago, Levada, Centro, Prado, Ponta Grossa, Trapiche e Pontal da Barra',
  'RA 3': 'Petrópolis, Canaã, Pitanguinha, Farol, Gruta de Lourdes, Santo Amaro, Ouro Preto e Pinheiro',
  'RA 5': 'Serraria, Feitosa, Barro Duro, São Jorge e Jacintinho',
  'RA 6': 'Antares e Benedito Bentes',
  'RA 7': 'Cidade Universitária, Santos Dumont, Tabuleiro, Clima Bom e Santa Lúcia',
  'Rede parceira': 'Gigantinhos',
}

/** Inspeção por região: primeiro a RA (ou o distrito, na Saúde), depois a escola. As escolas de uma região ficam perto. */
export function EscolherRegiao({ unidades, vistorias, meus, escolher }: {
  unidades: Unidade[]; vistorias: Vistoria[]; meus: Vistoria[]; escolher: (regiao: string) => void
}) {
  const regioes = [...new Set(unidades.map((u) => u.district).filter(Boolean))]
    .sort((a, b) => (a === 'Rede parceira' ? 1 : b === 'Rede parceira' ? -1 : a.localeCompare(b, 'pt-BR', { numeric: true })))
  const feitas = new Set(vistorias.filter((v) => v.status === 'completed').map((v) => v.unit_id))
  return (
    <section className="foco-regioes" id="lista-unidades">
      <h2>Qual região você vai visitar?<Ajuda chave="regiao" /></h2>
      <p className="foco-dica">As escolas de cada região ficam perto umas das outras.</p>
      <div className="foco-lista">
        {regioes.map((d) => {
          const dela = unidades.filter((u) => u.district === d)
          const faltam = dela.filter((u) => !feitas.has(u.id)).length
          const abertas = meus.filter((v) => dela.some((u) => u.id === v.unit_id)).length
          return (
            <button key={d} type="button" className="foco-it" onClick={() => escolher(d)}>
              <span className="foco-it-t"><b>{d}</b>{BAIRROS[d] && <small>{BAIRROS[d]}</small>}
                {abertas > 0 && <span className="foco-em">{abertas === 1 ? '1 visita aberta' : `${abertas} visitas abertas`}</span>}</span>
              <span className="foco-num"><b>{dela.length} escola(s)</b><small>{faltam ? `${faltam} sem visita` : 'todas visitadas'}</small></span>
              <Icone n="seta" t={18} />
            </button>
          )
        })}
      </div>
    </section>
  )
}
