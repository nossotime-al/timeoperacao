import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import iconeNt from '../assets/icone-nt.svg'
import { Ic, type NomeIcone } from './icones'
import { LINHAS, tocar, type Linha } from './linha'
import { haQuanto, type Operacao, type Pasta, type Prioridade, type Rascunho } from './operacao'
import type { Foco } from './Painel'
import { FolhaAgendar } from './Agendar'
import { doLocal, quandoFalado, useAgenda, type Alvo } from './agenda'

/*
 * Início novo (aprovado pelo dono em 11/12, nas três linhas). Cobre tudo o que o Início do escopo tem
 * (Rascunhos com contador, Online, vistorias / conformidade / alertas, rascunho para retomar, as pastas
 * com locais, alertas e última vistoria, entrar na pasta) e vai além: tendência, nota por pasta,
 * tipos de local de cada pasta e o que precisa de você primeiro.
 *   1 Claro · Visão da operação   2 Escuro · Centro de comando   3 Cor do cliente · Precisa de você
 */
type Props = { linha: Linha; mudarLinha: (l: Linha) => void; nome?: string; op: Operacao | null; erro?: string; sair: () => void; entrarNaPasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; abrirPainel?: (f: Foco) => void; abrirAjustes?: () => void; abrirPastas?: () => void }
type Folha = '' | 'rascunhos' | 'mais'

const VERDE = '#12b76a', AMARELO = '#f79009', VERMELHO = '#f04438'
const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
const hojeExtenso = () => new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'long' }).replace('.', '')
const pct = (p: Pasta) => (p.vistorias ? Math.round((p.bom / p.vistorias) * 100) : 0)

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const f = () => setOn(navigator.onLine)
    addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  return on
}

export function InicioNovo({ linha, mudarLinha, nome, op, erro, sair, entrarNaPasta, retomar, abrirPainel, abrirAjustes, abrirPastas }: Props) {
  const [folha, setFolha] = useState<Folha>('')
  const [agendando, setAgendando] = useState<Alvo | null>(null)
  const [aviso, setAviso] = useState<{ t: string; d: string } | null>(null)
  const online = useOnline()
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 3200); return () => clearTimeout(t) }, [aviso])

  const pasta = (p: Pasta) => { tocar(); entrarNaPasta(p) }
  const abrirRascunho = (r: Rascunho) => { tocar(); setFolha(''); retomar(r) }
  const emBreve = (t: string) => { tocar(); setAviso({ t, d: 'Esta tela entra na próxima etapa do rascunho' }) }
  // etapa 5: Painel abre o ranking; Vistorias abre o histórico; Revisar abre o relatório do local crítico
  const painel = (f: Foco, t: string) => { if (!abrirPainel || !op) return emBreve(t); tocar(); abrirPainel(f) }
  const nRasc = op?.rascunhos.length ?? 0
  // etapa 6: Mais abre os Ajustes; Pastas (linha 3) abre o diretório das pastas; Agendar abre a folha da revisita
  const mais = () => { tocar(); if (abrirAjustes) abrirAjustes(); else setFolha('mais') }
  const pastas = (t: string) => { if (!abrirPastas || !op) return emBreve(t); tocar(); abrirPastas() }
  const agendar = (p: Prioridade) => {
    const pa = op?.pastas.find((x) => x.orgao === p.orgao)
    tocar(); setAgendando({ orgao: p.orgao, sigla: pa?.sigla ?? p.detalhe.split(' · ')[0], local: p.titulo, motivo: p.detalhe.split(' · ').slice(1).join(' · ') || 'revisita' })
  }

  const botaoRascunhos = (
    <button type="button" className="nv-rasc toque" aria-label={`Rascunhos salvos: ${nRasc}`} onClick={() => { tocar(); setFolha('rascunhos') }}>
      <Ic n="doc" />{nRasc > 0 && <span className="nv-rasc-n">{nRasc}</span>}
    </button>
  )
  const status = <span className={'nv-status' + (online ? '' : ' fora')}><i aria-hidden="true" />{online ? 'Online' : 'Sem internet · salva no celular'}</span>

  let corpo: ReactNode
  if (!op) corpo = <Carregando erro={erro} />
  else if (linha === 2) corpo = <Comando op={op} online={online} botao={botaoRascunhos} pasta={pasta} retomar={abrirRascunho} />
  else if (linha === 3) corpo = <Prioridades op={op} nome={nome} botao={botaoRascunhos} pasta={pasta} retomar={abrirRascunho} acao={(t, p) => (p?.tom === 'critico' ? painel({ orgao: p.orgao, local: p.titulo }, t) : p?.tom === 'atencao' ? agendar(p) : emBreve(t))} />
  else corpo = <Operacao1 op={op} status={status} botao={botaoRascunhos} pasta={pasta} retomar={abrirRascunho} />

  const abas: [NomeIcone, string][] = linha === 3 ? [['casa', 'Hoje'], ['grade', 'Pastas'], ['grafico', 'Painel'], ['mais', 'Mais']] : [['casa', 'Início'], ['lista', 'Vistorias'], ['grafico', 'Painel'], ['mais', 'Mais']]
  return (
    <div className={`nv-inicio nv-i${linha}`}>
      {corpo}
      <nav className="nv-abas" aria-label="Menu">
        {abas.map(([ic, t], i) => (
          <button key={t} type="button" className="nv-aba" aria-current={i === 0 ? 'page' : undefined}
            onClick={() => (i === 0 ? scrollTo({ top: 0, behavior: 'smooth' }) : i === 3 ? mais() : i === 2 ? painel({}, t) : linha !== 3 ? painel({ secao: 'historico' }, t) : pastas(t))}>
            <span className="nv-aba-pill"><Ic n={ic} t={22} /></span>{t}
          </button>
        ))}
      </nav>
      {agendando && <FolhaAgendar linha={linha} alvo={agendando} fechar={() => setAgendando(null)} aviso={(t) => setAviso({ t, d: '' })} />}
      {aviso && (
        <div className="nv-aviso" role="status">
          <span><b>{aviso.t}</b>{aviso.d && <small>{aviso.d}</small>}</span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso(null)}><Ic n="fechar" /></button>
        </div>
      )}
      {folha && (
        <div className="nv-folha-fundo" onClick={() => setFolha('')}>
          <section className="nv-folha" role="dialog" aria-modal="true" aria-label={folha === 'rascunhos' ? 'Rascunhos' : 'Mais opções'} onClick={(e) => e.stopPropagation()}>
            <span className="nv-folha-alca" aria-hidden="true" />
            {folha === 'rascunhos' ? <>
              <h2>Rascunhos</h2>
              <p className="nv-folha-sub">Salvos neste celular e na nuvem. Não gastam crédito da IA.</p>
              {nRasc === 0 && <p className="nv-vazio">Nenhum rascunho agora.</p>}
              {op?.rascunhos.map((r) => (
                <button key={r.id} type="button" className="nv-linha-folha toque" onClick={() => abrirRascunho(r)}>
                  <Anel pct={r.total ? (r.feitos / r.total) * 100 : 0} cor={VERDE} t={40} texto={`${r.feitos}/${r.total}`} />
                  <span className="nv-cresce"><b>{r.local}</b><small>{r.sigla} · salvo às {r.salvo}</small></span>
                  <span className="nv-acao">Retomar</span>
                </button>
              ))}
            </> : <>
              <h2>Mais</h2>
              <p className="nv-folha-sub">Aparência deste celular</p>
              <div className="nv-linhas" role="radiogroup" aria-label="Linha do app">
                {LINHAS.map((l) => (
                  <button key={l.n} type="button" role="radio" aria-checked={linha === l.n} className={'nv-linha-op toque' + (linha === l.n ? ' on' : '')} onClick={() => { tocar(); mudarLinha(l.n) }}>
                    <span className={`nv-amostra nv-amostra-${l.n}`} aria-hidden="true" />
                    <span className="nv-cresce"><b>Linha {l.n} · {l.nome}</b><small>{l.desc}</small></span>
                    {linha === l.n && <Ic n="ok" />}
                  </button>
                ))}
              </div>
              <button type="button" className="nv-linha-folha nv-sair toque" onClick={() => { tocar(); sair() }}><Ic n="sair" /><span className="nv-cresce"><b>Sair da conta</b></span></button>
            </>}
          </section>
        </div>
      )}
    </div>
  )
}

function Carregando({ erro }: { erro?: string }) {
  return (
    <div className="nv-tela" aria-busy={!erro}>
      {erro ? <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler os números agora. {erro}</p> : <>
        <div className="nv-esq" style={{ height: 34, width: 180 }} />
        <div className="nv-esq" style={{ height: 190, marginTop: 24 }} />
        <div className="nv-esq" style={{ height: 64, marginTop: 12 }} />
        <div className="nv-esq" style={{ height: 300, marginTop: 24 }} />
      </>}
    </div>
  )
}

// ---------------------------------------------------------------- peças
function Spark({ v, cor }: { v: number[]; cor: string }) {
  const W = 132, H = 72
  if (v.length < 2) return null
  const mn = Math.min(...v) - 4, mx = Math.max(...v) + 4
  const pts = v.map((y, i) => [2 + (i * (W - 4)) / (v.length - 1), H - 4 - ((y - mn) / (mx - mn || 1)) * (H - 8)])
  const d = 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join(' L')
  const [lx, ly] = pts[pts.length - 1]
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="nv-spark">
      <defs><linearGradient id="nv-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cor} stopOpacity=".28" /><stop offset="1" stopColor={cor} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${pts[pts.length - 1][0]} ${H} L${pts[0][0]} ${H} Z`} fill="url(#nv-sp)" />
      <path d={d} fill="none" stroke={cor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="nv-spark-linha" />
      <circle cx={lx} cy={ly} r="4" fill={cor} stroke="#fff" strokeWidth="2" />
    </svg>
  )
}
function Anel({ pct: p, cor, t = 40, w = 4, texto, trilho = 'rgba(127,127,127,.18)' }: { pct: number; cor: string; t?: number; w?: number; texto?: string; trilho?: string }) {
  const r = (t - w) / 2, c = 2 * Math.PI * r
  return (
    <svg width={t} height={t} viewBox={`0 0 ${t} ${t}`} aria-hidden="true" className="nv-anel">
      <circle cx={t / 2} cy={t / 2} r={r} fill="none" stroke={trilho} strokeWidth={w} />
      <circle cx={t / 2} cy={t / 2} r={r} fill="none" stroke={cor} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} transform={`rotate(-90 ${t / 2} ${t / 2})`} className="nv-anel-arco" style={{ '--c': c } as CSSProperties} />
      {texto && <text x={t / 2} y={t / 2 + 3.6} textAnchor="middle" fontSize={t < 44 ? 10 : 11} fontWeight="600" fill="currentColor">{texto}</text>}
    </svg>
  )
}
function Barra({ p }: { p: Pasta }) {
  return (
    <span className="nv-barra" aria-label={`${p.bom} Bom, ${p.regular} Regular, ${p.pessimo} Péssimo`}>
      {p.bom > 0 && <i style={{ flex: p.bom, background: VERDE }} />}{p.regular > 0 && <i style={{ flex: p.regular, background: AMARELO }} />}{p.pessimo > 0 && <i style={{ flex: p.pessimo, background: VERMELHO }} />}
    </span>
  )
}
const corPasta = (p: Pasta, i: number) => ({ '--c': p.cor, animationDelay: `${120 + i * 45}ms` }) as CSSProperties

// ---------------------------------------------------------------- Linha 1 · Claro · Visão da operação
function Operacao1({ op, status, botao, pasta, retomar }: { op: Operacao; status: ReactNode; botao: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void }) {
  const t = op.tendencia
  const delta = t.length >= 2 ? t[t.length - 1] - t[0] : 0
  const r = op.rascunhos[0]
  return (
    <div className="nv-tela">
      <header className="nv-topo">
        <img src={iconeNt} alt="" width={34} height={34} className="nv-topo-ic" />
        <span className="nv-cresce"><b>Time em Campo</b>{status}</span>
        {botao}
      </header>
      <div className="nv-titulo"><small>{hojeExtenso()}</small><h1>Visão da operação</h1></div>
      <div className="nv-grid1">
        <div className="nv-col">
          <section className="nv-kpi" aria-label="Conformidade da rede">
            <div className="nv-kpi-a">
              <div className="nv-col">
                <span className="nv-kpi-r">Conformidade da rede</span>
                <span className="nv-kpi-n">{op.conformidade}<small>%</small></span>
                {delta !== 0 && <span className={'nv-delta' + (delta < 0 ? ' baixa' : '')}>{delta > 0 ? '+' : ''}{delta} pts em 7 dias</span>}
              </div>
              <Spark v={t} cor="#1F4FD1" />
            </div>
            <div className="nv-kpi-b">
              <span><b>{op.total}</b>vistorias</span>
              <span><b className="vermelho">{op.pessimo}</b>{op.pessimo === 1 ? 'crítica' : 'críticas'}</span>
              <span><b>{op.regular}</b>{op.regular === 1 ? 'regular' : 'regulares'}</span>
            </div>
          </section>
          {r && (
            <button type="button" className="nv-retomar toque" onClick={() => retomar(r)}>
              <Anel pct={r.total ? (r.feitos / r.total) * 100 : 0} cor="#34d399" t={38} texto={`${r.feitos}/${r.total}`} trilho="rgba(255,255,255,.16)" />
              <span className="nv-cresce"><small>Rascunho · {r.sigla} · salvo às {r.salvo}</small><b>{r.local}</b></span>
              <span className="nv-acao">Retomar<Ic n="seta" t={18} /></span>
            </button>
          )}
        </div>
        <section className="nv-col" aria-label="Secretarias">
          <div className="nv-sec-cab"><h2>Secretarias</h2><small>cada uma vê só os seus dados</small></div>
          <div className="nv-lista">
            {op.pastas.map((p, i) => (
              <button key={p.orgao} type="button" className="nv-pasta1 toque nv-pasta" style={corPasta(p, i)} onClick={() => pasta(p)} aria-label={`Entrar em ${p.sigla}, ${p.nome}`}>
                <span className="nv-pasta-ic"><Ic n={p.icone} t={18} w={2} /></span>
                <span className="nv-cresce"><span className="nv-pasta1-t"><b>{p.sigla}</b>{p.pessimo > 0 && <em>{p.pessimo} alerta</em>}</span><small>{p.nome} · {p.locais} locais</small></span>
                <span className="nv-pasta1-n"><b>{p.vistorias ? pct(p) + '%' : '·'}</b><Barra p={p} /></span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Linha 2 · Escuro · Centro de comando
function Rosca({ op }: { op: Operacao }) {
  const t = 148, w = 14, r = (t - w) / 2, c = 2 * Math.PI * r
  const segs = [[op.bom, '#34d399'], [op.regular, '#fbbf24'], [op.pessimo, '#fb7185']] as const
  let off = 0
  return (
    <svg width={t} height={t} viewBox={`0 0 ${t} ${t}`} className="nv-rosca" role="img" aria-label={`${op.conformidade}% conformes: ${op.bom} Bom, ${op.regular} Regular, ${op.pessimo} Péssimo`}>
      <circle cx={t / 2} cy={t / 2} r={r} fill="none" stroke="rgba(143,184,255,.08)" strokeWidth={w} />
      {op.total > 0 && segs.map(([n, cor], i) => {
        if (!n) return null
        const L = Math.max((c * n) / op.total - 4, 1)
        const el = <circle key={i} cx={t / 2} cy={t / 2} r={r} fill="none" stroke={cor} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${L} ${c}`} strokeDashoffset={-off} transform={`rotate(-90 ${t / 2} ${t / 2})`} className="nv-rosca-seg" style={{ animationDelay: `${i * 120}ms` }} />
        off += (c * n) / op.total
        return el
      })}
      <text x={t / 2} y={t / 2 + 6} textAnchor="middle" fontSize="34" fontWeight="700" fill="#f5f8ff" letterSpacing="-1">{op.conformidade}%</text>
      <text x={t / 2} y={t / 2 + 26} textAnchor="middle" fontSize="10" fill="#8ea3c4" className="nv-mono" letterSpacing="1">CONFORMES</text>
    </svg>
  )
}
function Comando({ op, online, botao, pasta, retomar }: { op: Operacao; online: boolean; botao: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void }) {
  const r = op.rascunhos[0]
  const leg = (cor: string, t: string, n: number) => <span className="nv-leg"><i style={{ background: cor }} /><span className="nv-cresce">{t}</span><b className="nv-mono">{n}</b></span>
  return (
    <div className="nv-tela">
      <div className="nv-i2-luz" aria-hidden="true" />
      <header className="nv-topo">
        <img src={iconeNt} alt="" width={32} height={32} className="nv-topo-ic" />
        <span className="nv-cresce"><b>Time em Campo</b><small className="nv-mono">SYNC <i className={online ? 'ok' : 'off'}>●</i> GPS <i className="ok">●</i></small></span>
        {botao}
      </header>
      <div className="nv-grid2">
        <section className="nv-hero2" aria-label="Notas das vistorias">
          <Rosca op={op} />
          <div className="nv-col nv-cresce">
            <span className="nv-hero2-n">{op.total}</span><span className="nv-mono nv-mut">VISTORIAS</span>
            <span className="nv-sep" />
            {leg('#34d399', 'Bom', op.bom)}{leg('#fbbf24', 'Regular', op.regular)}{leg('#fb7185', 'Péssimo', op.pessimo)}
          </div>
        </section>
        <section aria-label="Secretarias">
          <div className="nv-sec-cab"><h2>Secretarias</h2><small className="nv-mono">{op.pastas.length} PASTAS · ISOLADAS</small></div>
          <div className="nv-blocos">
            {op.pastas.map((p, i) => (
              <button key={p.orgao} type="button" className="nv-bloco toque nv-pasta" style={corPasta(p, i)} onClick={() => pasta(p)} aria-label={`Entrar em ${p.sigla}, ${p.nome}`}>
                <span className="nv-bloco-a">
                  <Anel pct={pct(p)} cor={p.cor} t={40} texto={p.vistorias ? String(pct(p)) : '·'} trilho="rgba(255,255,255,.08)" />
                  {p.pessimo > 0 ? <em className="nv-mono">● {p.pessimo}</em> : <small className="nv-mono">{haQuanto(p.ultima)}</small>}
                </span>
                <span className="nv-col"><b>{p.sigla}</b><small>{p.tipos || p.nome}</small></span>
              </button>
            ))}
          </div>
        </section>
      </div>
      {r && (
        <button type="button" className="nv-flutua toque" onClick={() => retomar(r)}>
          <i aria-hidden="true" />
          <span className="nv-cresce"><b>{r.local}</b><small className="nv-mono">RASCUNHO · {r.sigla} · {r.feitos}/{r.total} AMBIENTES</small></span>
          <span className="nv-flutua-b">Retomar</span>
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Linha 3 · Cor do cliente · Precisa de você
function Prioridades({ op, nome, botao, pasta, retomar, acao }: { op: Operacao; nome?: string; botao: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; acao: (t: string, p?: Prioridade) => void }) {
  const primeiro = (nome || '').split(' ')[0]
  const cor = { critico: VERMELHO, rascunho: AMARELO, atencao: '#1F4FD1' }
  const agenda = useAgenda()
  return (
    <div className="nv-i3-tudo">
      <header className="nv-cli">
        <div className="nv-cli-a"><small>{hojeExtenso()}</small>{botao}</div>
        <h1>{saudacao()}{primeiro ? `, ${primeiro}` : ''}</h1>
        <div className="nv-cli-kpis">
          <span><b>{op.total}</b>vistorias</span><span><b>{op.conformidade}%</b>conformes</span><span><b className="rosa">{op.pessimo}</b>{op.pessimo === 1 ? 'crítica' : 'críticas'}</span>
        </div>
      </header>
      <div className="nv-tela nv-grid3">
        <section aria-label="Precisa de você">
          <div className="nv-sec-cab"><h2>Precisa de você</h2><small className="nv-ia"><Ic n="brilho" t={14} />ordem da IA</small></div>
          {op.prioridades.length === 0 && <p className="nv-vazio">Nada pendente agora.</p>}
          <div className="nv-col nv-gap8">
            {op.prioridades.map((p, i) => (
              <div key={i} className="nv-prio" style={{ '--c': cor[p.tom] } as CSSProperties}>
                {(() => {
                  const ag = p.tom === 'atencao' ? doLocal(agenda, p.orgao, p.titulo) : null
                  return <>
                    <span className="nv-cresce"><b>{p.titulo}</b><small>{p.detalhe}</small>{ag && <small className="nv-prio-ag"><Ic n="relogio" t={13} />Agendado {quandoFalado(ag)}</small>}</span>
                    <button type="button" className={'nv-prio-b toque' + (i === 0 ? ' forte' : '') + (ag ? ' feito' : '')}
                      onClick={() => { if (p.tom === 'rascunho' && op.rascunhos[0]) retomar(op.rascunhos[0]); else acao(p.acao, p) }}>{ag ? 'Remarcar' : p.acao}</button>
                  </>
                })()}
              </div>
            ))}
          </div>
        </section>
        <section aria-label="Secretarias">
          <div className="nv-sec-cab"><h2>Secretarias</h2><small>conformidade</small></div>
          <div className="nv-tiles">
            {op.pastas.map((p, i) => (
              <button key={p.orgao} type="button" className="nv-tile toque nv-pasta" style={corPasta(p, i)} onClick={() => pasta(p)} aria-label={`Entrar em ${p.sigla}, ${p.nome}`}>
                {p.pessimo > 0 && <i className="nv-tile-alerta" aria-hidden="true" />}
                <b className="nv-tile-s">{p.sigla}</b>
                <span className="nv-tile-n">{p.vistorias ? pct(p) : '·'}<small>%</small></span>
                <small>{p.locais} locais · {p.vistorias} vist.</small>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
