import { useState } from 'react'
import type { Unidade, Vistoria } from './lib/modelo'
import { entrarNoLocal, type Funcao } from './lib/navegacao'
import { ORGAO } from './lib/firebase'
import './inicio.css'

/*
 * Tela inicial da Operação, Modelo 1 · Institucional (escolhido pelo dono em 29/11).
 * Mostra só os cartões das funções que a pessoa tem; ao tocar num cartão, abre só os locais liberados.
 * Quem tem um único local entra direto (feito em App.tsx pelo fluxo de tarefa).
 */

const NOME: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Resolver chamados' }
const DICA: Record<Funcao, string> = { insp: 'Avaliar o local, ambiente por ambiente', abrir: 'Registrar um problema com foto', res: 'Fila por urgência e prazo' }

const IC: Record<Funcao, string> = {
  insp: 'M9 4h6v3H9z M15 5h3v15H6V5h3 M9 13l2 2 4-4',
  abrir: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 8v8 M8 12h8',
  res: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z',
}
const SETA = 'm9 6 6 6-6 6'
const VOLTA = 'm15 6-6 6 6 6'

function Ic({ d, t = 20 }: { d: string; t?: number }) {
  return (
    <svg className="inicio-ic" width={t} height={t} viewBox="0 0 24 24" aria-hidden="true">
      {d.split(' M').map((p, i) => <path key={i} d={i === 0 ? p : 'M' + p} />)}
    </svg>
  )
}

function iniciais(nome?: string) {
  const p = (nome || '').trim().split(/\s+/).filter(Boolean)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || 'NT'
}

function saudacao() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function dataHoje() {
  return new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function Inicio({ nome, funcoes, unidades, rascunhos, abrirUnidade, nomeOrgao }: {
  nome?: string; funcoes: Funcao[]; unidades: Unidade[]; rascunhos: Vistoria[]
  abrirUnidade: (u: Unidade, v?: Vistoria) => void; nomeOrgao: string
}) {
  const [tela, setTela] = useState<'inicio' | 'insp'>('inicio')
  const [busca, setBusca] = useState('')
  const ativas = unidades.filter((u) => !u.arquivada)
  const retomar = rascunhos[0]
  const retomarUnidade = retomar && ativas.find((u) => u.id === retomar.unit_id)
  const lista = ativas
    .filter((u) => !busca || (u.name + ' ' + (u.district || '')).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  if (tela === 'insp') {
    return (
      <div className="inicio m1">
        <div className="inicio-hd">
          <button type="button" className="inicio-volta" onClick={() => setTela('inicio')}>
            <Ic d={VOLTA} t={18} /> Início
          </button>
          <h2>Inspeção</h2>
          <p>Escolha o local. Só aparecem os liberados para você.</p>
        </div>
        <div className="inicio-busca">
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar escola ou bairro" aria-label="Buscar escola ou bairro" />
        </div>
        <div className="inicio-sec"><span className="inicio-rot">Escolas liberadas</span><span className="inicio-rot">{lista.length}</span></div>
        <div className="inicio-lista">
          {lista.map((u) => {
            const emCurso = rascunhos.some((v) => v.unit_id === u.id)
            return (
              <button key={u.id} type="button" className="inicio-lr" onClick={() => { entrarNoLocal('insp', ORGAO, u.id); abrirUnidade(u, rascunhos.find((v) => v.unit_id === u.id)) }}>
                <span className="inicio-lr-t"><b>{u.name}</b><small>{u.district || u.kind}</small></span>
                {emCurso && <span className="inicio-tag and">Em andamento</span>}
                <Ic d={SETA} t={16} />
              </button>
            )
          })}
          {lista.length === 0 && <p className="inicio-vazio">Nenhum local encontrado.</p>}
        </div>
      </div>
    )
  }

  return (
    <div className="inicio m1">
      <div className="inicio-ola">
        <h2>{saudacao()}{nome ? `, ${nome.split(' ')[0]}` : ''}</h2>
        <p>{dataHoje()} · {nomeOrgao}</p>
      </div>

      <div className="inicio-cards">
        {funcoes.map((f) => (
          <button key={f} type="button" className="inicio-card" onClick={() => (f === 'insp' ? setTela('insp') : entrarNoLocal(f, ORGAO))}>
            <span className="inicio-card-cab">
              <span className="inicio-ic-box"><Ic d={IC[f]} t={21} /></span>
              <span className="inicio-card-t"><h3>{NOME[f]}</h3><p>{DICA[f]}</p></span>
              <Ic d={SETA} t={18} />
            </span>
            <span className="inicio-met">
              <span><b>{ativas.length}</b><small>locais liberados</small></span>
              {f === 'insp' && <span><b>{rascunhos.length}</b><small>em andamento</small></span>}
            </span>
          </button>
        ))}
      </div>

      {retomar && (
        <div className="inicio-cont">
          <div className="inicio-cont-t">
            <span className="inicio-rot">Continuar de onde parou</span>
            <b>Inspeção · {retomarUnidade?.name ?? 'visita aberta'}</b>
          </div>
          <button type="button" className="inicio-cont-bt" onClick={() => { if (retomarUnidade) { entrarNoLocal('insp', ORGAO, retomarUnidade.id); abrirUnidade(retomarUnidade, retomar) } }}>
            Continuar
          </button>
        </div>
      )}
    </div>
  )
}
