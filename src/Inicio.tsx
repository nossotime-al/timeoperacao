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
  const retomar = p.rascunhos[0]
  const retomarUnidade = retomar && ativas.find((u) => u.id === retomar.unit_id)
  const continuar = () => { if (retomarUnidade) { entrarNoLocal('insp', ORGAO, retomarUnidade.id); p.abrirUnidade(retomarUnidade, retomar) } }
  const abrirFuncao = (f: Funcao) => (f === 'insp' ? setTela('insp') : entrarNoLocal(f, ORGAO))

  // ---------- lista de escolas (Inspeção) ----------
  if (tela === 'insp') {
    // Inspeção da SEMED: lista única do local (como no ar desde o PR #50)
    const unico = (
      <button type="button" className={v === 'm1' ? 'inicio-lr' : 'lr'} style={v === 'm1' ? undefined : { width: '100%', textAlign: 'left' }} onClick={() => entrarNoLocal('insp', ORGAO)}>
        <span className={v === 'm1' ? 'inicio-lr-t' : 't'}><b>{p.nomeOrgao}</b><small>{ativas.length} escola(s){p.rascunhos.length ? ` · ${p.rascunhos.length} em andamento` : ''}</small></span>
        {v === 'm1' && <Ic d={SETA} t={16} />}
      </button>
    )
    if (v === 'm1') {
      return (
        <div className="inicio m1">
          <div className="inicio-hd">
            <button type="button" className="inicio-volta" onClick={() => setTela('inicio')}><Ic d={VOLTA} t={18} /> Início</button>
            <h2>Inspeção</h2>
            <p>Escolha o local. Só aparecem os liberados para você.</p>
          </div>
          <div className="inicio-sec"><span className="inicio-rot">Locais liberados</span><span className="inicio-rot">1</span></div>
          <div className="inicio-lista">{unico}</div>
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

  return (
    <div className="inicio m1">
      <div className="inicio-ola">
        <h2>{saudacao()}{p.nome ? `, ${p.nome.split(' ')[0]}` : ''}</h2>
        <p>{dataHoje()} · {p.nomeOrgao}</p>
      </div>
      <div className="inicio-cards">
        {p.funcoes.map((f) => (
          <button key={f} type="button" className="inicio-card" onClick={() => abrirFuncao(f)}>
            <span className="inicio-card-cab">
              <span className="inicio-ic-box"><Ic d={IC[f]} t={21} /></span>
              <span className="inicio-card-t"><h3>{NOME[f]}</h3><p>{DICA[f]}</p></span>
              <Ic d={SETA} t={18} />
            </span>
            <span className="inicio-met">
              <span><b>1</b><small>local liberado</small></span>
              {f === 'insp' && <span><b>{p.rascunhos.length}</b><small>em andamento</small></span>}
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
          <button type="button" className="inicio-cont-bt" onClick={continuar}>Continuar</button>
        </div>
      )}
    </div>
  )
}
