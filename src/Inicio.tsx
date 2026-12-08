import { Ajuda } from './Ajuda'
import { useEffect, useState, type CSSProperties } from 'react'
import type { Unidade, Vistoria } from './lib/modelo'
import type { ModeloFormulario } from './lib/formulariosCatalogo'
import { entrarNoLocal, irParaResolve, type Funcao } from './lib/navegacao'
import { ORGAO } from './lib/firebase'
import './inicio.css'
import './inicio-m23.css'
import './faixa.css'
import { InicioModelo } from './InicioModelos'
import { useModeloEstilo } from './Aparencia'

/*
 * Tela inicial do Time em Campo. Três aparências, escolhidas em Aparência:
 *   Institucional (Modelo 1, padrão) · Grafite (Modelo 2) · Papel e tinta (Modelo 3).
 * Mostra só as funções que a pessoa tem; ao tocar numa função, abre só os locais liberados.
 */

type Variante = 'm1' | 'm2' | 'm3'
/** Cor de cada função na tela inicial (Modelo A aprovado em 30/11) */
const COR_FUNCAO: Record<Funcao, string> = { insp: '#2f6fd6', abrir: '#e0712b', res: '#0b8fb8' }
const NOME: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Chamados' }
const DICA: Record<Funcao, string> = { insp: 'Avaliar o local, ambiente por ambiente', abrir: 'Registrar um problema com foto', res: 'Abrir e resolver no Time Resolve (timeresolve.site)' }
const IC: Record<Funcao, string> = {
  insp: 'M9 4h6v3H9z M15 5h3v15H6V5h3 M9 13l2 2 4-4',
  abrir: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 8v8 M8 12h8',
  res: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z',
}
const SETA = 'm9 6 6 6-6 6'
const VOLTA = 'm15 6-6 6 6 6'
const PREDIO = 'M4 21V5l8-2v18 M12 8h8v13 M8 8h.01 M8 12h.01 M8 16h.01 M16 12h.01 M16 16h.01'
const PLAY = 'M8 5v14l11-7z'

function Ic({ d, t = 20 }: { d: string; t?: number }) {
  return (
    <svg className="i inicio-ic" width={t} height={t} viewBox="0 0 24 24" aria-hidden="true">
      {d.split(' M').map((p, i) => <path key={i} d={i === 0 ? p : 'M' + p} />)}
    </svg>
  )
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
  /** quantas unidades já têm vistoria concluída (para os números da faixa azul) */
  vistoriadas?: number
  /** B3-04: formulários liberados para a pessoa (um cartão para cada) */
  formularios?: ModeloFormulario[]; abrirFormulario?: (id: string) => void
  /** 07/12: para as telas novas de Início e de vistoria (A a D) */
  vistorias?: Vistoria[]; uid?: string
  /** tinha "Resolver chamados": agora é no Time Resolve (link) */
  resolveFora?: boolean
}

function CartoesFormularios({ p }: { p: Props }) {
  if (!p.formularios?.length) return null
  return (
    <div className="inicio-forms">
      <h4>Formulários<Ajuda chave="formularios" /></h4>
      {p.formularios.map((f) => (
        <button key={f.id} type="button" className="inicio-form" style={{ '--fc': f.cor } as CSSProperties} onClick={() => p.abrirFormulario?.(f.id)}>
          <span><b>{f.nome}</b>{f.descricao && <small>{f.descricao}</small>}</span>
          <Ic d={SETA} t={18} />
        </button>
      ))}
    </div>
  )
}

export function Inicio(p0: Props) {
  // resolver: só o atalho para o Time Resolve
  const p: Props = { ...p0, funcoes: [...p0.funcoes.filter((f) => f === 'insp'), ...(p0.resolveFora ? ['res' as Funcao] : [])] }
  const v = useVariante()
  const [tela, setTela] = useState<'inicio' | 'insp'>('inicio')
  useEffect(() => { const f = () => setTela('inicio'); addEventListener('ir-tela-inicial', f); return () => removeEventListener('ir-tela-inicial', f) }, [])
  const ativas = p.unidades.filter((u) => !u.arquivada)
  const retomar = p.rascunhos[0]
  const retomarUnidade = retomar && ativas.find((u) => u.id === retomar.unit_id)
  const continuar = () => { if (retomarUnidade) { entrarNoLocal('insp', ORGAO, retomarUnidade.id); setTimeout(() => p.abrirUnidade(retomarUnidade, retomar), 60) } }
  const abrirFuncao = (f: Funcao) => (f === 'insp' ? setTela('insp') : f === 'res' ? irParaResolve() : entrarNoLocal(f, ORGAO))
  // estilo do app (Aparência): 1 a 4 trazem as telas novas; 5 a 8, as de antes
  const modeloInicio = useModeloEstilo()
  const modeloVistoria = modeloInicio
  const base = { nome: p.nome, funcoes: p.funcoes, unidades: p.unidades, rascunhos: p.rascunhos, vistorias: p.vistorias ?? p.rascunhos, nomeOrgao: p.nomeOrgao, uid: p.uid, abrirUnidade: p.abrirUnidade, formularios: p.formularios, abrirFormulario: p.abrirFormulario }

  // ---------- lista de escolas (Inspeção) ----------
  if (tela === 'insp') {
    if (modeloVistoria) return <InicioModelo {...base} modelo={modeloVistoria} soInsp voltar={() => setTela('inicio')} irInspecao={() => entrarNoLocal('insp', ORGAO)} />
    // Inspeção da SEMED: lista única do local (como no ar desde o PR #50)
    const unico = (
      <button type="button" className={v === 'm1' ? 'inicio-lr' : 'lr'} style={v === 'm1' ? undefined : { width: '100%', textAlign: 'left' }} onClick={() => entrarNoLocal('insp', ORGAO)}>
        <span className={v === 'm1' ? 'inicio-lr-t' : 't'}><b>{p.nomeOrgao}</b><small>{ativas.length} escola(s){p.rascunhos.length ? ` · ${p.rascunhos.length} em andamento` : ''}</small></span>
        {v === 'm1' && <Ic d={SETA} t={16} />}
      </button>
    )
    if (v === 'm1') {
      // Modelo B · Faixa azul (escolhido em 30/11)
      const feitas = Math.min(p.vistoriadas ?? 0, ativas.length)
      const pct = ativas.length ? Math.round((feitas / ativas.length) * 100) : 0
      return (
        <div className="inicio fb">
          <div className="fb-hero">
            <button type="button" className="fb-volta" onClick={() => setTela('inicio')}><Ic d={VOLTA} t={18} /> Início</button>
            <h2>Onde será a <b>inspeção</b>?</h2>
            <p>Só aparecem os locais liberados para você.</p>
          </div>
          <div className="fb-sobe">
            <button type="button" className="fb-card fb-local" onClick={() => entrarNoLocal('insp', ORGAO)}>
              <span className="fb-h">
                <span className="fb-ic"><Ic d={PREDIO} t={24} /></span>
                <span className="fb-t"><h3>{p.nomeOrgao}</h3><small>{ativas.length} escola(s)</small></span>
              </span>
              {p.vistoriadas !== undefined && <>
                <span className="fb-lin"><span><b>{feitas}</b> de {ativas.length} vistoriadas</span><b>{pct}%</b></span>
                <span className="fb-barra"><i style={{ width: pct + '%' }} /></span>
              </>}
              {p.rascunhos.length > 0 && <span className="fb-lin"><span><i className="fb-ponto" /> {p.rascunhos.length} em andamento</span></span>}
              <span className="fb-go">Entrar <Ic d={SETA} t={18} /></span>
            </button>
          </div>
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
  if (modeloInicio) return <InicioModelo {...base} modelo={modeloInicio} irInspecao={() => setTela('insp')} />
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
              <h3>{NOME[f]}<Ajuda chave={'f-' + f} /></h3>
              <p>{DICA[f]}</p>
              <span className="num">{numero(f).n}<small>{numero(f).rotulo}</small></span>
              {f === 'insp' && <span className="mini"><b>{p.rascunhos.length} em andamento</b></span>}
            </button>
          ))}
        </div>
        {retomar && (
          <button type="button" className="acc" style={{ margin: '12px 14px 0', display: 'flex', width: 'calc(100% - 28px)', padding: 14, textAlign: 'left' }} onClick={continuar}>
            <span><b>Continuar inspeção<Ajuda chave="continuar" /></b><br /><small>{retomarUnidade?.name ?? 'visita aberta'}</small></span>
          </button>
        )}
        <CartoesFormularios p={p} />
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
              <span><h3>{NOME[f]}<Ajuda chave={'f-' + f} /></h3><p>{DICA[f]}</p></span>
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
        <CartoesFormularios p={p} />
      </div>
    )
  }

  // Modelo B · Faixa azul (escolhido em 30/11): faixa azul com saudação e números, cartões das funções logo abaixo
  return (
    <div className="inicio fb">
      <div className="fb-hero">
        <p className="fb-data">{dataHoje()} · {p.nomeOrgao}</p>
        <h2>{saudacao()}{p.nome ? <>, <b>{p.nome.split(' ')[0]}</b></> : ''}</h2>
        {p.funcoes.length > 0 && <div className="fb-resumo">
          {p.vistoriadas !== undefined && <span><b>{p.vistoriadas}</b><small>de {ativas.length} vistoriadas</small></span>}
          <span><b>{ativas.length}</b><small>escolas liberadas</small></span>
          <span><b>{p.rascunhos.length}</b><small>em andamento</small></span>
        </div>}
      </div>
      <div className="fb-sobe fb-funcoes">
        {p.funcoes.map((f) => (
          <button key={f} type="button" className="fb-card fb-fn" style={{ '--c': COR_FUNCAO[f] } as CSSProperties} onClick={() => abrirFuncao(f)}>
            <span className="fb-h">
              <span className="fb-ic"><Ic d={IC[f]} t={22} /></span>
              <span className="fb-t"><h3>{NOME[f]}<Ajuda chave={'f-' + f} /></h3><p>{DICA[f]}</p></span>
              <Ic d={SETA} t={18} />
            </span>
            <span className="fb-ft">
              <span><b>1</b> local liberado</span>
              {f === 'insp' && <span><b>{p.rascunhos.length}</b> em andamento</span>}
            </span>
          </button>
        ))}
      </div>
      {retomar && (
        <div className="fb-card fb-cont">
          <span className="fb-ic2"><Ic d={PLAY} t={18} /></span>
          <span className="fb-t"><b>Continuar inspeção<Ajuda chave="continuar" /></b><small>{retomarUnidade?.name ?? 'visita aberta'}</small></span>
          <button type="button" className="fb-bt" onClick={continuar}>Retomar</button>
        </div>
      )}
      <div style={{ marginTop: 14 }}><CartoesFormularios p={p} /></div>
    </div>
  )
}
