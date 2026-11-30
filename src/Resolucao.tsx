import { useEffect, useState, type ReactNode } from 'react'
import { atrasado, emAberto, iniciar, ordenarFila, type Chamado } from './lib/chamados'
import { traduzirErro } from './lib/firebase'
import { Icone } from './Mesa'

/*
 * Painel de Resolução de Chamados (quem RESOLVE). O dono aprovou os 3 modelos (29/11):
 *  A · Três faixas (fila por urgência, foto e botão grande) — padrão
 *  B · Central noturna (quadro A fazer › Fazendo › Feito)
 *  C · Próximo chamado (abre direto no próximo, com foto, prazo e botão gigante)
 * A escolha fica em ☰ › Aparência › Painel de Resolução (guardada neste aparelho).
 */
export type ModeloResolucao = 'A' | 'B' | 'C'
export const MODELOS_RESOLUCAO: { id: ModeloResolucao; nome: string; desc: string }[] = [
  { id: 'A', nome: 'A · Três faixas', desc: 'Fila por urgência, com foto e botão grande (padrão)' },
  { id: 'B', nome: 'B · Central noturna', desc: 'Quadro A fazer › Fazendo › Feito, visual escuro' },
  { id: 'C', nome: 'C · Próximo chamado', desc: 'Abre direto no próximo chamado, botão gigante' },
]
const CHAVE = 'op-modelo-resolucao'
export function lerModeloResolucao(): ModeloResolucao {
  try { const v = localStorage.getItem(CHAVE); return v === 'B' || v === 'C' ? v : 'A' } catch { return 'A' }
}
export function guardarModeloResolucao(m: ModeloResolucao) {
  try { localStorage.setItem(CHAVE, m) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event('op-modelo-resolucao'))
}
function useModelo() {
  const [m, setM] = useState(lerModeloResolucao)
  useEffect(() => { const f = () => setM(lerModeloResolucao()); addEventListener('op-modelo-resolucao', f); return () => removeEventListener('op-modelo-resolucao', f) }, [])
  return m
}

const DIA = 86400e3
function prazoCurto(c: Chamado, agora = Date.now()) {
  const d = c.prazo - agora
  if (d < 0) return `atrasado ${Math.ceil(-d / DIA)}d`
  if (d < DIA) return `${Math.max(1, Math.round(d / 3600e3))}h`
  return `${Math.ceil(d / DIA)} dia${Math.ceil(d / DIA) > 1 ? 's' : ''}`
}
function contagem(ms: number) {
  if (ms <= 0) return 'vencido'
  const h = Math.floor(ms / 3600e3), m = Math.floor(ms / 6e4) % 60
  return h >= 48 ? `${Math.ceil(ms / DIA)} dias` : `${h}h ${String(m).padStart(2, '0')}m`
}
const pillCls = (c: Chamado) => (atrasado(c) || c.prioridade === 'Urgente' ? 'r' : c.prioridade === 'Regular' ? 'y' : 'g')

/** Lista dos chamados que esta pessoa resolve: os dela primeiro, depois os sem responsável. */
function fila(lista: Chamado[], uid?: string) {
  const abertos = lista.filter(emAberto)
  const meus = abertos.filter((c) => !c.responsavel_uid || c.responsavel_uid === uid)
  return ordenarFila(meus.length ? meus : abertos)
}

type P = { lista: Chamado[]; uid?: string; abrir: (c: Chamado) => void; aviso: (m: string) => void; extra?: ReactNode
  /** Modelo B · Faixa azul (30/11): faixa azul com título e números no topo */
  faixa?: { local: string } }

export function Resolucao(p: P) {
  const m = useModelo()
  return p.faixa ? <ModeloA {...p} /> : m === 'B' ? <ModeloB {...p} /> : m === 'C' ? <ModeloC {...p} /> : <ModeloA {...p} />
}

function Numeros({ lista, uid }: { lista: Chamado[]; uid?: string }) {
  const agora = Date.now()
  const f = fila(lista, uid)
  const feitos = lista.filter((c) => c.status === 'resolvido' && (c.resolvido_em ?? 0) > agora - 7 * DIA)
  const hoje = f.filter((c) => !atrasado(c, agora) && c.prazo - agora < DIA)
  return (
    <div className="rz-numeros">
      <button onClick={() => document.getElementById('rz-fila')?.scrollIntoView({ behavior: 'smooth' })}><b className="r">{f.filter((c) => atrasado(c, agora)).length}</b><span>atrasados</span></button>
      <button onClick={() => document.getElementById('rz-fila')?.scrollIntoView({ behavior: 'smooth' })}><b className="y">{hoje.length}</b><span>vencem hoje</span></button>
      <button onClick={() => document.getElementById('rz-feitos')?.scrollIntoView({ behavior: 'smooth' })}><b className="g">{feitos.length}</b><span>feitos em 7 dias</span></button>
    </div>
  )
}

async function comecar(c: Chamado, aviso: (m: string) => void) {
  try { await iniciar(c.id); aviso('Você começou este chamado. Ele foi para "Fazendo".') } catch (e) { aviso(traduzirErro(e)) }
}

function Feitos({ lista, abrir }: { lista: Chamado[]; abrir: (c: Chamado) => void }) {
  const feitos = lista.filter((c) => c.status === 'resolvido').sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).slice(0, 8)
  if (!feitos.length) return null
  return (
    <section id="rz-feitos" className="rz-feitos">
      <h3><Icone n="check" t={16} /> Resolvidos por último</h3>
      {feitos.map((c) => <button key={c.id} className="rz-linha" onClick={() => abrir(c)}><b>{c.unidade_nome}</b><span>{c.ambiente} · {c.resolvido_por_nome}</span><Icone n="seta" t={16} /></button>)}
    </section>
  )
}

/* ---------------------------------------------------------------- A · Três faixas */
function ModeloA({ lista, uid, abrir, aviso, extra, faixa }: P) {
  const f = fila(lista, uid)
  return (
    <div className={'rz rz-a' + (faixa ? ' fb' : '')}>
      {faixa ? (
        <div className="fb-hero rz-fb-hero">
          <p className="fb-data">{faixa.local}</p>
          <h2>Resolver <b>chamados</b></h2>
          <p>Sua fila, por urgência e prazo.</p>
          <Numeros lista={lista} uid={uid} />
        </div>
      ) : <><div className="rz-cab"><h1>Minha fila</h1>{extra}</div><Numeros lista={lista} uid={uid} /></>}
      <div id="rz-fila" className="rz-fila">
        {!f.length && <p className="panel dica">Nenhum chamado para resolver agora.</p>}
        {f.map((c, i) => (
          <div key={c.id}>
            <button className="rz-item" onClick={() => abrir(c)}>
              <span className="rz-foto" style={c.foto_antes?.url ? { backgroundImage: `url("${c.foto_antes.url}")` } : undefined}>{c.foto_antes?.url ? '' : <Icone n="camera" t={22} />}</span>
              <span className="rz-txt"><span className={'rz-pill ' + pillCls(c)}>{c.prioridade} · {prazoCurto(c)}</span><b>{c.unidade_nome}</b><small>{c.ambiente} · {c.categoria_problema}{c.status === 'andamento' ? ' · em andamento' : ''}</small></span>
              <Icone n="seta" t={16} />
            </button>
            {i === 0 && (c.status === 'aberto'
              ? <button className="primary grande rz-acao" onClick={() => void comecar(c, aviso)}><Icone n="play" t={18} /> Começar agora</button>
              : <button className="primary ok grande rz-acao" onClick={() => abrir(c)}><Icone n="camera" t={18} /> Resolver (foto + relato)</button>)}
          </div>
        ))}
      </div>
      {faixa && extra && <div className="rz-extra">{extra}</div>}
      <Feitos lista={lista} abrir={abrir} />
    </div>
  )
}

/* ---------------------------------------------------------------- B · Central noturna (quadro) */
function ModeloB({ lista, uid, abrir, extra }: P) {
  const f = fila(lista, uid)
  const cols: { t: string; l: Chamado[] }[] = [
    { t: 'A FAZER', l: f.filter((c) => c.status === 'aberto') },
    { t: 'FAZENDO', l: f.filter((c) => c.status === 'andamento') },
    { t: 'FEITO', l: lista.filter((c) => c.status === 'resolvido').sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).slice(0, 12) },
  ]
  const agora = Date.now()
  return (
    <div className="rz rz-b">
      <div className="rz-cab"><h1>Resolução</h1>{extra}</div>
      <Numeros lista={lista} uid={uid} />
      <div id="rz-fila" className="rz-quadro">
        {cols.map((col) => (
          <section key={col.t} className="rz-col">
            <h4>{col.t} · {col.l.length}</h4>
            {col.l.map((c) => (
              <button key={c.id} className={'rz-k ' + (c.status === 'resolvido' ? 'g' : pillCls(c))} onClick={() => abrir(c)}>
                <b>{c.unidade_nome}</b><span>{c.ambiente}</span>
                <small>{c.status === 'resolvido' ? (c.resolvido_por_nome ?? 'feito') : c.status === 'andamento' && c.iniciado_em ? `em andamento ${contagem(agora - c.iniciado_em).replace('vencido', '0m')}` : prazoCurto(c)}</small>
              </button>
            ))}
            {!col.l.length && <p className="rz-vazio">—</p>}
          </section>
        ))}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- C · Próximo chamado */
function ModeloC({ lista, uid, abrir, aviso, extra }: P) {
  const f = fila(lista, uid)
  const [i, setI] = useState(0)
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(t) }, [])
  const c = f[Math.min(i, Math.max(0, f.length - 1))]
  return (
    <div className="rz rz-c">
      <div className="rz-cab"><h1>Próximo chamado</h1><span className="rz-conta">{f.length ? `${Math.min(i, f.length - 1) + 1} de ${f.length}` : ''}</span>{extra}</div>
      {!c && <p className="panel dica">Nenhum chamado para resolver agora.</p>}
      {c && (
        <>
          <button className="rz-hero" onClick={() => abrir(c)}>
            <span className={'rz-pill ' + pillCls(c)}>{c.prioridade}{atrasado(c, agora) ? ' · ATRASADO' : ''}</span>
            <b className="rz-escola">{c.unidade_nome}</b>
            <span className="rz-fotogrande" style={c.foto_antes?.url ? { backgroundImage: `url("${c.foto_antes.url}")` } : undefined}><small>{c.foto_antes?.url ? 'foto da inspeção (antes)' : 'sem foto de antes'}</small></span>
            <span>{c.ambiente} · {c.categoria_problema}</span>
            {c.descricao && <span className="rz-desc">{c.descricao}</span>}
            <span className="rz-tempos"><span><small>vence em</small><b>{contagem(c.prazo - agora)}</b></span><span><small>aberto há</small><b>{contagem(agora - c.aberto_em).replace('vencido', '0m')}</b></span></span>
          </button>
          {c.status === 'aberto'
            ? <button className="primary grande rz-gigante" onClick={() => void comecar(c, aviso)}><Icone n="play" t={20} /> Começar</button>
            : <button className="primary ok grande rz-gigante" onClick={() => abrir(c)}><Icone n="camera" t={18} /> Resolver (foto + relato)</button>}
          <div className="rz-tres">
            <button onClick={() => setI((i + 1) % Math.max(1, f.length))}><Icone n="proximo" t={16} /> Pular</button>
            <button onClick={() => setI((i - 1 + f.length) % Math.max(1, f.length))}><Icone n="anterior" t={16} /> Anterior</button>
            <button onClick={() => abrir(c)}><Icone n="relogio" t={16} /> Detalhes</button>
          </div>
        </>
      )}
      <Feitos lista={lista} abrir={abrir} />
    </div>
  )
}
