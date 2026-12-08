import { Ajuda } from './Ajuda'
import { useEffect, useState, type CSSProperties } from 'react'
import type { Unidade, Vistoria } from './lib/modelo'
import type { ModeloFormulario } from './lib/formulariosCatalogo'
import { entrarNoLocal, type Funcao } from './lib/navegacao'
import { ORGAO } from './lib/firebase'
import './inicio.css'
import './inicio-m23.css'
import './faixa.css'
import './entrada.css'
import { InicioModelo } from './InicioModelos'
import { useModeloEstilo, useVisual } from './Aparencia'

/*
 * Tela inicial do Time em Campo. Três aparências, escolhidas em Aparência:
 *   Institucional (Modelo 1, padrão) · Grafite (Modelo 2) · Papel e tinta (Modelo 3).
 * Mostra só as funções que a pessoa tem; ao tocar numa função, abre só os locais liberados.
 */

type Variante = 'm1' | 'm2' | 'm3'
const IC: Record<Funcao, string> = {
  insp: 'M9 4h6v3H9z M15 5h3v15H6V5h3 M9 13l2 2 4-4',
  abrir: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 8v8 M8 12h8',
  res: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z',
}
const SETA = 'm9 6 6 6-6 6'
const VOLTA = 'm15 6-6 6 6 6'
const PREDIO = 'M4 21V5l8-2v18 M12 8h8v13 M8 8h.01 M8 12h.01 M8 16h.01 M16 12h.01 M16 16h.01'
const PLAY = 'M8 5v14l11-7z'
const OBRA = 'M3 21h18 M5 21V11l7-5 7 5v10 M9 21v-6h6v6 M2 12l10-8 10 8'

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
}

export function Inicio(p0: Props) {
  // resolver: só o atalho para o Time Resolve
  // dono 08/12: Time em Campo é só coleta (chamados no Time Resolve)
  const p: Props = { ...p0, funcoes: p0.funcoes.filter((f) => f === 'insp') }
  const v = useVariante()
  const [tela, setTela] = useState<'inicio' | 'insp'>('inicio')
  const [verVist, setVerVist] = useState(false)
  const visual = useVisual()
  useEffect(() => { const f = () => setTela('inicio'); addEventListener('ir-tela-inicial', f); return () => removeEventListener('ir-tela-inicial', f) }, [])
  const ativas = p.unidades.filter((u) => !u.arquivada)
  const retomar = p.rascunhos[0]
  const retomarUnidade = retomar && ativas.find((u) => u.id === retomar.unit_id)
  const continuar = () => { if (retomarUnidade) { entrarNoLocal('insp', ORGAO, retomarUnidade.id); setTimeout(() => p.abrirUnidade(retomarUnidade, retomar), 60) } }
  const abrirFuncao = (f: Funcao) => (f === 'insp' ? setTela('insp') : entrarNoLocal(f, ORGAO))
  // estilo do app (Aparência): 1 a 4 trazem a lista nova de escolas; a entrada é a mesma para todos
  const modeloVistoria = useModeloEstilo()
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
  // dono 08/12: esta entrada (faixa azul) vale para TODOS, em qualquer estilo. Cartões: Inspeção, Vistorias,
  // Continuar e os Formulários embaixo. Chamados saíram daqui (dono 08/12).
  const vistoriasForms = (p.formularios ?? []).filter(ehVistoria)
  const outrosForms = (p.formularios ?? []).filter((f) => !ehVistoria(f))
  const feitas = Math.min(p.vistoriadas ?? 0, ativas.length)
  const pct = ativas.length ? Math.round((feitas / ativas.length) * 100) : 0
  const temInsp = p.funcoes.includes('insp')
  const abrirVistorias = () => {
    if (vistoriasForms.length === 1) p.abrirFormulario?.(vistoriasForms[0].id)
    else if (vistoriasForms.length > 1) setVerVist((x) => !x)
  }
  const nForms = outrosForms.length
  const Cartao = ({ cls, ic, titulo, ajuda, desc, n, rot, onClick, off }: { cls: string; ic: string; titulo: string; ajuda: string; desc: string; n: number; rot: string; onClick: () => void; off?: boolean }) => (
    <button type="button" className={'ent-card ' + cls + (off ? ' off' : '')} onClick={onClick} disabled={off}>
      <span className="ent-ic"><Ic d={ic} t={22} /></span>
      <span className="ent-t"><b className="ent-tit">{titulo}<Ajuda chave={ajuda} /></b><small>{desc}</small></span>
      <span className="ent-n">{off ? <small>ainda não liberada</small> : <><b>{n}</b><small>{rot}</small></>}</span>
    </button>
  )
  return (
    <div className={'inicio ent ent-' + visual}>
      <div className="ent-hero">
        <p className="ent-data">{dataHoje()} · {p.nomeOrgao}</p>
        <h2>{saudacao()}{p.nome ? <>, <b>{primeiroNome(p.nome)}</b></> : ''}</h2>
        {temInsp && <>
          {/* Estilo 1: barra; Estilo 2: três números; Estilo 3: anel (o CSS mostra o do estilo) */}
          <div className="ent-prog"><span><span><b>{feitas}</b> de {ativas.length} escolas vistoriadas</span><b>{pct}%</b></span><i><i style={{ width: pct + '%' }} /></i></div>
          <div className="ent-nums"><span><b>{feitas}</b>vistoriadas</span><span><b>{p.rascunhos.length}</b>em andamento</span><span><b>{p.formularios?.length ?? 0}</b>{(p.formularios?.length ?? 0) === 1 ? 'formulário' : 'formulários'}</span></div>
          <div className="ent-anel"><span className="ent-r" style={{ '--p': pct + '%' } as CSSProperties}><span>{pct}%</span></span><span><b>{feitas} de {ativas.length} escolas</b><small>vistoriadas · {p.rascunhos.length} em andamento</small></span></div>
        </>}
      </div>
      <div className="ent-cards">
        {temInsp && <Cartao cls="ent-insp" ic={IC.insp} titulo="Inspeção" ajuda="f-insp" desc="Escolas e unidades de saúde" n={ativas.length} rot={ativas.length === 1 ? 'local' : 'locais'} onClick={() => abrirFuncao('insp')} />}
        <Cartao cls="ent-vist" ic={OBRA} titulo="Vistorias" ajuda="f-vist" desc="Obras, serviços e fiscalizações" n={vistoriasForms.length} rot={vistoriasForms.length === 1 ? 'tipo' : 'tipos'} onClick={abrirVistorias} off={!vistoriasForms.length} />
      </div>
      {verVist && vistoriasForms.length > 1 && (
        <div className="ent-lista">
          {vistoriasForms.map((f) => (
            <button key={f.id} type="button" className="ent-item" style={{ '--fc': f.cor } as CSSProperties} onClick={() => p.abrirFormulario?.(f.id)}>
              <i /><span><b>{f.nome}</b>{f.descricao && <small>{f.descricao}</small>}</span><Ic d={SETA} t={16} />
            </button>
          ))}
        </div>
      )}
      {retomar && (
        <div className="ent-cont">
          <span className="ent-play"><Ic d={PLAY} t={16} /></span>
          <span className="ent-t"><b>Continuar inspeção<Ajuda chave="continuar" /></b><small>{nomeBonito(retomarUnidade?.name) || 'visita aberta'}</small></span>
          <button type="button" className="ent-bt" onClick={continuar}>Retomar</button>
        </div>
      )}
      {nForms > 0 && (
        <div className="ent-forms">
          <h4>Formulários<Ajuda chave="formularios" /></h4>
          <div className="ent-lista">
            {outrosForms.map((f) => (
              <button key={f.id} type="button" className="ent-item" style={{ '--fc': f.cor } as CSSProperties} onClick={() => p.abrirFormulario?.(f.id)}>
                <i /><span><b>{f.nome}</b>{f.descricao && <small>{f.descricao}</small>}</span><Ic d={SETA} t={16} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Vistorias = obras e serviços (área Infraestrutura) e as fiscalizações (transporte, contrato terceirizado…) */
const ehVistoria = (f: ModeloFormulario) => f.area === 'infraestrutura' || /^fiscaliza/i.test(f.nome)
const primeiroNome = (n: string) => { const x = n.trim().split(/\s+/)[0]; return x.charAt(0).toUpperCase() + x.slice(1) }
/** nome da unidade cadastrado todo em maiúsculas vira "Centro Esportivo Municipal…" */
function nomeBonito(n?: string) {
  if (!n) return ''
  if (n !== n.toUpperCase()) return n
  const pequenas = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])
  return n.toLowerCase().split(' ').map((w, i) => (i > 0 && pequenas.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}
