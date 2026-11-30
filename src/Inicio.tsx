import { useEffect, useState } from 'react'
import type { Unidade, Vistoria } from './lib/modelo'
import { entrarNoLocal, type Funcao } from './lib/navegacao'
import { ORGAO } from './lib/firebase'
import './inicio.css'
import './inicio-m23.css'

/*
 * Tela inicial da Operação. Três aparências, escolhidas em Aparência:
 *   Institucional (Modelo 1, padrão) · Grafite (Modelo 2) · Papel e tinta (Modelo 3).
 * Mostra só as funções que a pessoa tem; ao tocar numa função, abre só os locais liberados.
 */

type Variante = 'm1' | 'm2' | 'm3'
const NOME: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Resolver chamados' }
const DICA: Record<Funcao, string> = { insp: 'Avaliar o local, ambiente por ambiente', abrir: 'Registrar um problema com foto', res: 'Fila por urgência e prazo' }
const IC: Record<Funcao, string> = {
  insp: 'M9 4h6v3H9z M15 5h3v15H6V5h3 M9 13l2 2 4-4',
  abrir: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 8v8 M8 12h8',
  res: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z',
}
const SETA = 'm9 6 6 6-6 6'
const IC_ORG = 'M3 20.5h18 M4.5 20.5v-11 M19.5 20.5v-11 M2.5 9.5 12 3.5l9.5 6 M9 20.5v-6h6v6'
const IC_LOCAL = 'M3 9.5 12 5l9 4.5-9 4.5z M6.5 11.5V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.5'
const VOLTA = 'm15 6-6 6 6 6'

function Ic({ d, t = 20 }: { d: string; t?: number }) {
  return (
    <svg className="i inicio-ic" width={t} height={t} viewBox="0 0 24 24" aria-hidden="true">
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
const dataHoje = () => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

/** Qual aparência da tela inicial usar, conforme a escolha em Aparência (segue a troca na hora). */
export function varianteInicio(): Variante {
  const t = typeof document !== 'undefined' ? document.documentElement.dataset.tema : ''
  return t === 'grafite' ? 'm2' : t === 'papel' ? 'm3' : 'm1'
}
function useVariante(): Variante {
  const [v, setV] = useState<Variante>(varianteInicio)
  useEffect(() => { const f = () => setV(varianteInicio()); addEventListener('tema-mudou', f); return () => removeEventListener('tema-mudou', f) }, [])
  return v
}

type Props = {
  nome?: string; funcoes: Funcao[]; unidades: Unidade[]; rascunhos: Vistoria[]
  abrirUnidade: (u: Unidade, v?: Vistoria) => void; nomeOrgao: string
}

export function Inicio(p: Props) {
  const v = useVariante()
  const [tela, setTela] = useState<'inicio' | 'insp'>('inicio')
  const ativas = p.unidades.filter((u) => !u.arquivada)
  const rotLocais = /semed|educa/i.test(p.nomeOrgao) ? (ativas.length === 1 ? 'escola' : 'escolas') : (ativas.length === 1 ? 'unidade' : 'unidades')
  const retomar = p.rascunhos[0]
  const retomarUnidade = retomar && ativas.find((u) => u.id === retomar.unit_id)
  const continuar = () => { if (retomarUnidade) { entrarNoLocal('insp', ORGAO, retomarUnidade.id); p.abrirUnidade(retomarUnidade, retomar) } }
  const abrirFuncao = (f: Funcao) => (f === 'insp' ? setTela('insp') : entrarNoLocal(f, ORGAO))

  // ---------- lista de escolas (Inspeção) ----------
  if (tela === 'insp') {
    // Inspeção da SEMED: lista única do local (como no ar desde o PR #50)
    const unico = (
      v === 'm1' ? (
        <button type="button" className="inicio-local" onClick={() => entrarNoLocal('insp', ORGAO)}>
          <span className="inicio-local-av">{iniciais(p.nomeOrgao)}</span>
          <span className="inicio-local-t">
            <b>{p.nomeOrgao}</b>
            <span className="inicio-pills">
              <span className="inicio-pill"><Ic d={IC_LOCAL} t={14} />{ativas.length} {rotLocais}</span>
              {p.rascunhos.length > 0 && <span className="inicio-pill am">{p.rascunhos.length} em andamento</span>}
            </span>
          </span>
          <span className="inicio-entrar">Entrar<Ic d={SETA} t={16} /></span>
        </button>
      ) : (
      <button type="button" className="lr" style={{ width: '100%', textAlign: 'left' }} onClick={() => entrarNoLocal('insp', ORGAO)}>
        <span className="t"><b>{p.nomeOrgao}</b><small>{ativas.length} escola(s){p.rascunhos.length ? ` · ${p.rascunhos.length} em andamento` : ''}</small></span>
      </button>
      )
    )
    if (v === 'm1') {
      return (
        <div className="inicio m1">
          <div className="inicio-heroi baixo">
            <button type="button" className="inicio-volta" onClick={() => setTela('inicio')}><Ic d={VOLTA} t={18} /> Início</button>
            <span className="inicio-heroi-ic"><Ic d={IC.insp} t={22} /></span>
            <h2>Inspeção</h2>
            <p>Escolha o local. Só aparecem os liberados para você.</p>
          </div>
          <div className="inicio-sec"><span className="inicio-rot">Locais liberados</span><span className="inicio-cont-n">1</span></div>
          <div className="inicio-locais">{unico}</div>
        </div>
      )
    }
    return (
      <div className={`inicio ${v}`}>
        <div className="hd">
          <button type="button" className="vol" onClick={() => setTela('inicio')}><Ic d={VOLTA} t={17} /> Início</button>
          <div className="rot">01 · Inspeção</div>
          <h2>{v === 'm3' ? 'Onde será a inspeção?' : 'Inspeção'}</h2>
        </div>
        <div className="corpo">
          <div className="grupo">
            <div className="gl"><b>Locais liberados</b><span className="rot">1</span></div>
            {unico}
          </div>
        </div>
      </div>
    )
  }

  // ---------- tela inicial ----------
  const numero = (_f: Funcao) => ({ n: 1, rotulo: 'local liberado' })

  if (v === 'm2') {
    return (
      <div className="inicio m2">
        <div className="ola">
          <div><h2>{saudacao()}{p.nome ? `, ${p.nome.split(' ')[0]}` : ''}</h2><p>{dataHoje()} · {p.nomeOrgao}</p></div>
        </div>
        <div className="grid">
          {p.funcoes.map((f) => (
            <button key={f} type="button" className={'tile' + (p.funcoes.length % 2 === 1 && f === p.funcoes[0] ? ' big' : '')} onClick={() => abrirFuncao(f)}>
              <span className="ic"><Ic d={IC[f]} t={19} /></span>
              <h3>{NOME[f]}</h3>
              <p>{DICA[f]}</p>
              <span className="num">{numero(f).n}<small>{numero(f).rotulo}</small></span>
              {f === 'insp' && <span className="mini"><b>{p.rascunhos.length} em andamento</b></span>}
            </button>
          ))}
        </div>
        {retomar && (
          <button type="button" className="acc" style={{ margin: '12px 14px 0', display: 'flex', width: 'calc(100% - 28px)', padding: 14, textAlign: 'left' }} onClick={continuar}>
            <span><b>Continuar inspeção</b><br /><small>{retomarUnidade?.name ?? 'visita aberta'}</small></span>
          </button>
        )}
      </div>
    )
  }

  if (v === 'm3') {
    return (
      <div className="inicio m3">
        <div className="ola">
          <span className="rot">{dataHoje()}</span>
          <h2>{saudacao()}{p.nome ? `, ${p.nome.split(' ')[0]}` : ''}.<br /><em>O que vamos fazer hoje?</em></h2>
        </div>
        <div className="idx">
          {p.funcoes.map((f, i) => (
            <button key={f} type="button" className="it" onClick={() => abrirFuncao(f)}>
              <span className="n">0{i + 1}</span>
              <span><h3>{NOME[f]}</h3><p>{DICA[f]}</p></span>
              <span className="k"><b>{numero(f).n}</b><span>{f === 'insp' ? 'locais' : 'na fila'}</span></span>
            </button>
          ))}
        </div>
        {retomar && (
          <div className="nota">
            <div className="t"><i>Pela metade:</i> {retomarUnidade?.name ?? 'visita aberta'}.</div>
            <button type="button" className="bt" onClick={continuar}>Continuar</button>
          </div>
        )}
      </div>
    )
  }

  const primeiro = p.nome ? p.nome.split(' ')[0] : ''
  const metricas = (f: Funcao) => f === 'insp'
    ? [{ n: ativas.length, t: rotLocais }, { n: p.rascunhos.length, t: 'em andamento', am: p.rascunhos.length > 0 }]
    : [{ n: 1, t: 'local liberado' }]
  return (
    <div className="inicio m1">
      <div className="inicio-heroi">
        <span className="inicio-data">{dataHoje()}</span>
        <h2>{saudacao()}{primeiro ? <>, <b>{primeiro}</b></> : ''}</h2>
        <p className="inicio-org"><Ic d={IC_ORG} t={15} />{p.nomeOrgao}</p>
        <div className="inicio-resumo">
          <span><b>{p.funcoes.length}</b>{p.funcoes.length === 1 ? 'função liberada' : 'funções liberadas'}</span>
          {p.funcoes.includes('insp') && <span><b>{ativas.length}</b>{rotLocais}</span>}
          {p.funcoes.includes('insp') && <span><b>{p.rascunhos.length}</b>em andamento</span>}
        </div>
      </div>
      {retomar && (
        <button type="button" className="inicio-cont" onClick={continuar}>
          <span className="inicio-cont-ic"><Ic d={IC.insp} t={20} /></span>
          <span className="inicio-cont-t">
            <span className="inicio-rot">Continuar de onde parou</span>
            <b>Inspeção · {retomarUnidade?.name ?? 'visita aberta'}</b>
          </span>
          <span className="inicio-cont-bt">Continuar</span>
        </button>
      )}
      <div className="inicio-sec"><span className="inicio-rot">O que você pode fazer</span></div>
      <div className="inicio-cards">
        {p.funcoes.map((f) => (
          <button key={f} type="button" className={'inicio-card f-' + f} onClick={() => abrirFuncao(f)}>
            <span className="inicio-card-cab">
              <span className="inicio-ic-box"><Ic d={IC[f]} t={24} /></span>
              <span className="inicio-card-t"><h3>{NOME[f]}</h3><p>{DICA[f]}</p></span>
              <span className="inicio-seta"><Ic d={SETA} t={18} /></span>
            </span>
            <span className="inicio-met">
              {metricas(f).map((m) => <span key={m.t} className={m.am ? 'am' : ''}><b>{m.n}</b><small>{m.t}</small></span>)}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
