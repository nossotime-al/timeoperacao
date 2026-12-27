import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import iconeNt from '../assets/icone-nt.svg'
import { Ic, type NomeIcone } from './icones'
import { LINHAS, TEMAS, tocar, type Linha, type Tema } from './linha'
import { InicioTema } from './InicioTema'
import { curtoDe, type Operacao, type Pasta, type Rascunho } from './operacao'
import type { Foco } from './Painel'
import { DEMO, auth } from '../lib/firebase'
import { FotoOu } from '../lib/fotoPerfil'
import { ApagarComSenha } from './ApagarComSenha'
import { BotaoAtualizar } from './Atualizar'
import { chaveDoRascunhoDemo, type Alvo } from './apagar'
import { Ajuda } from './AjudaNova'
import { Alvo as AlvoToque, Toque } from './Clicavel'

/*
 * Início das propostas aprovadas pelo dono em 11/12 (13:09): 1 Aurora (claro), 2 Cockpit (escuro, cores da linha 2),
 * 3 Marca (cor do cliente). Mesmas funções do Início de antes: rascunhos com contador, online, vistorias /
 * conformidade / alertas, retomar o rascunho, as pastas com nota, entrar na pasta, menu de quatro itens e Mais
 * (aparência deste celular e sair). Cada linha tem a sua disposição, não só a cor.
 */
type Props = { linha: Linha; mudarLinha: (l: Linha) => void; nome?: string; op: Operacao | null; erro?: string; sair: () => void; entrarNaPasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; abrirPainel?: (f: Foco) => void; abrirMais?: boolean; aoAbrirMais?: () => void; abrirAjustes?: () => void; apagouRascunho?: (id: string) => void; atualizar?: () => Promise<void>; tema?: Tema | null; escolherTema?: (t: Tema) => void }
type Folha = '' | 'rascunhos' | 'mais'
export type Aba = { ic: NomeIcone; t: string; ir: () => void }

export const hojeExtenso = () => { const s = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''); return s.charAt(0).toUpperCase() + s.slice(1) }
export const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
export const pct = (p: Pasta) => (p.vistorias ? Math.round((p.bom / p.vistorias) * 100) : 0)
/** Cor da nota de uma pasta: menos da metade conforme é crítico, abaixo de 100 pede atenção. */
export const tomDa = (p: Pasta) => (!p.vistorias ? 'nada' : pct(p) < 50 ? 'bad' : pct(p) < 100 ? 'warn' : 'ok')

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const f = () => setOn(navigator.onLine)
    addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  return on
}

export function InicioNovo({ linha, mudarLinha, nome, op, erro, sair, entrarNaPasta, retomar, abrirPainel, abrirMais, aoAbrirMais, abrirAjustes, apagouRascunho, atualizar, tema, escolherTema }: Props) {
  // vindo do Mais do painel: o Início abre já com a folha Mais
  const [folha, setFolha] = useState<Folha>(abrirMais ? 'mais' : '')
  useEffect(() => { if (abrirMais) aoAbrirMais?.() }, [])
  const [aviso, setAviso] = useState<{ t: string; d: string } | null>(null)
  const online = useOnline()
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 3200); return () => clearTimeout(t) }, [aviso])
  // folha aberta: Esc fecha (teclado e leitor de tela)
  // apagar um rascunho: a janela da senha abre por cima da folha
  const [apagando, setApagando] = useState<Alvo | null>(null)
  useEffect(() => {
    if (!folha || apagando) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setFolha('') }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [folha, apagando])

  const pasta = (p: Pasta) => { tocar(); entrarNaPasta(p) }
  const abrirRascunho = (r: Rascunho) => { tocar(); setFolha(''); retomar(r) }
  const emBreve = (t: string) => { tocar(); setAviso({ t, d: 'Abre assim que os dados da secretaria carregarem' }) }
  const painel = (f: Foco, t: string) => { if (!abrirPainel || !op) return emBreve(t); tocar(); abrirPainel(f) }
  /** Números tocáveis (dono 13/12): cada um abre o detalhe no painel. */
  const ver: Ver = {
    painel: () => painel({}, 'Painel'),
    todas: () => painel({ secao: 'historico' }, 'Vistorias'),
    nota: (nota) => painel({ nota }, nota === 'Péssima' ? 'Críticas' : nota === 'Regular' ? 'Regulares' : 'Boas'),
    local: (local, orgao) => painel({ local, orgao }, local),
    rede: () => { tocar(); setAviso(online ? { t: 'Tudo sincronizado', d: 'O que foi feito neste celular já está na nuvem' } : { t: 'Sem internet', d: 'O que você fizer fica salvo neste celular e sobe quando a internet voltar' }) },
  }
  const nRasc = op?.rascunhos.length ?? 0
  const pedirApagar = (r: Rascunho) => {
    tocar()
    setApagando({ vid: r.id, orgao: r.orgao, tipo: 'rascunho', titulo: r.local, detalhe: `${r.sigla} · ${r.feitos} de ${r.total} ambientes · salvo às ${r.salvo}`, chave: DEMO ? chaveDoRascunhoDemo(r.orgao, r.local) : undefined })
  }
  const apagou = () => {
    const a = apagando
    setApagando(null)
    if (!a?.vid) return
    apagouRascunho?.(a.vid)
    if ((op?.rascunhos.length ?? 0) <= 1) setFolha('')
    setAviso({ t: 'Rascunho apagado', d: 'Fica 30 dias na lixeira dos Acessos' })
  }
  const abrirFolha = (f: Folha) => { tocar(); setFolha(f) }

  const abas: Aba[] = [
    { ic: 'casa', t: 'Início', ir: () => scrollTo({ top: 0, behavior: 'smooth' }) },
    { ic: 'lista', t: 'Vistorias', ir: () => painel({ secao: 'historico' }, 'Vistorias') },
    { ic: 'grafico', t: 'Painel', ir: () => painel({}, 'Painel') },
    { ic: 'mais', t: 'Mais', ir: () => (abrirAjustes ? (tocar(), abrirAjustes()) : abrirFolha('mais')) },
  ]
  const rasc = (cls: string) => (
    <button type="button" className={cls + ' toque nv-rasc'} aria-label={`Rascunhos salvos: ${nRasc}`} onClick={() => abrirFolha('rascunhos')}>
      <Ic n="doc" t={20} />{nRasc > 0 && <span className="nv-rasc-n">{nRasc}</span>}
    </button>
  )

  // botão de atualizar. Cockpit, e tablet/computador nas três: no topo, ao lado dos rascunhos. Aurora e Marca no celular: na linha
  // da data, à direita, para o topo continuar inteiro (com dois botões lá, o "Sem internet · salva no celular" cortava em 390 px ou menos)
  const atu = (pele: string) => (atualizar ? <BotaoAtualizar pele={pele} recarregar={atualizar} /> : null)
  const ancora = (pele: string) => (atualizar ? <div className="nv-atu-ancora">{atu(pele)}</div> : null)
  const noTopo = (pele: string) => (atualizar ? <span className="nv-atu-largo">{atu(pele)}</span> : null)

  let corpo: ReactNode
  if (!op) corpo = <Carregando erro={erro} />
  else if (tema) corpo = <InicioTema tema={tema} op={op} nome={nome} online={online} rasc={<>{atu('ck-ibt')}{rasc('ck-ibt')}</>} pasta={pasta} retomar={abrirRascunho} ver={ver} />
  else if (linha === 2) corpo = <Cockpit op={op} nome={nome} online={online} rasc={<>{atu('ck-ibt')}{rasc('ck-ibt')}</>} pasta={pasta} retomar={abrirRascunho} ver={ver} />
  else if (linha === 3) corpo = <Marca op={op} nome={nome} rasc={<>{noTopo('mc-ib')}{rasc('mc-ib')}</>} atu={ancora('mc-ib')} pasta={pasta} retomar={abrirRascunho} ver={ver} />
  else corpo = <Aurora op={op} online={online} rasc={<>{noTopo('au-icbt')}{rasc('au-icbt')}</>} atu={ancora('au-icbt')} pasta={pasta} retomar={abrirRascunho} ver={ver} />

  const cls = ['', 'au', 'ck', 'mc'][linha]
  return (
    <div className={`nv-inicio ${cls} ${cls}-inicio`}>
      {corpo}
      <Menu linha={linha} abas={abas} on={0} />
      {aviso && (
        <div className="nv-aviso" role="status">
          <span><b>{aviso.t}</b><small>{aviso.d}</small></span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso(null)}><Ic n="fechar" /></button>
        </div>
      )}
      {folha && op && (
        <div className={`${cls}-veu`} onClick={() => setFolha('')}>
          <section className={`${cls}-folha`} role="dialog" aria-modal="true" aria-label={folha === 'rascunhos' ? 'Rascunhos' : 'Mais opções'} onClick={(e) => e.stopPropagation()}>
            {folha === 'rascunhos'
              ? <FolhaRascunhos linha={linha} op={op} abrir={abrirRascunho} apagar={pedirApagar} fechar={() => setFolha('')} />
              : <FolhaMais linha={linha} tema={tema ?? null} escolherTema={escolherTema ? (t) => { tocar(); escolherTema(t) } : undefined} nome={nome} mudar={(l) => { tocar(); mudarLinha(l) }} sair={() => { tocar(); sair() }} fechar={() => setFolha('')} />}
          </section>
        </div>
      )}
      {apagando && <ApagarComSenha linha={linha} alvo={apagando} fechar={() => setApagando(null)} apagou={apagou} />}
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

// ---------------------------------------------------------------- peças comuns
export function Anel({ p, cor, t = 40, w = 4, trilho = 'rgba(127,127,127,.18)', children }: { p: number; cor: string; t?: number; w?: number; trilho?: string; children?: ReactNode }) {
  const r = (t - w) / 2, c = 2 * Math.PI * r
  return (
    <span className="nv-anelbox" style={{ width: t, height: t }}>
      <svg width={t} height={t} viewBox={`0 0 ${t} ${t}`} aria-hidden="true" className="nv-anel">
        <circle cx={t / 2} cy={t / 2} r={r} fill="none" stroke={trilho} strokeWidth={w} />
        <circle cx={t / 2} cy={t / 2} r={r} fill="none" stroke={cor} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} transform={`rotate(-90 ${t / 2} ${t / 2})`} className="nv-anel-arco" />
      </svg>
      {children && <span className="nv-anelbox-tx">{children}</span>}
    </span>
  )
}
/** Barra de notas (Bom, Regular, Péssimo) de uma pasta. */
export function Notas({ b, r, p, cls = '' }: { b: number; r: number; p: number; cls?: string }) {
  return (
    <span className={'nv-notas ' + cls} role="img" aria-label={`${b} Bom, ${r} Regular, ${p} Péssimo`}>
      {b > 0 && <i className="ok" style={{ flex: b }} />}{r > 0 && <i className="warn" style={{ flex: r }} />}{p > 0 && <i className="bad" style={{ flex: p }} />}
    </span>
  )
}
function Spark({ v, cor, W = 150, H = 78 }: { v: number[]; cor: string; W?: number; H?: number }) {
  if (v.length < 2) return null
  const mn = Math.min(...v) - 4, mx = Math.max(...v) + 2
  const pts = v.map((y, i) => [(i * W) / (v.length - 1), H - ((y - mn) / (mx - mn || 1)) * H])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  const [lx, ly] = pts[pts.length - 1]
  return (
    <svg width={W} height={H + 6} viewBox={`0 -3 ${W} ${H + 6}`} aria-hidden="true" style={{ overflow: 'visible' }} className="au-spark">
      <defs><linearGradient id="au-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cor} stopOpacity=".28" /><stop offset="1" stopColor={cor} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${W} ${H} L0 ${H}Z`} fill="url(#au-sp)" />
      <path d={d} fill="none" stroke={cor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="nv-spark-linha" />
      <circle cx={lx} cy={ly} r="9" fill={cor} opacity=".18" /><circle cx={lx} cy={ly} r="4" fill={cor} />
    </svg>
  )
}
export type Ver = { painel: () => void; todas: () => void; nota: (n: 'Péssima' | 'Regular' | 'Boa') => void; local: (local: string, orgao: string) => void; rede: () => void }
export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const atraso = (i: number) => ({ animationDelay: `${80 + i * 45}ms` }) as CSSProperties

/** Menu de baixo de cada linha: barra flutuante de vidro (1), barra de comando (2), barra com encaixe (3). */
export function Menu({ linha, abas, on }: { linha: Linha; abas: Aba[]; on: number }) {
  if (linha === 3) return (
    <nav className="mc-tab" aria-label="Menu" style={{ '--on': on } as CSSProperties}>
      <span className="mc-tab-fundo" aria-hidden="true"><svg viewBox="0 0 400 72" preserveAspectRatio="none"><path d={encaixe(on)} /></svg></span>
      {abas.map((a, i) => (
        <button key={a.t} type="button" className="toque nv-aba" aria-current={i === on ? 'page' : undefined} onClick={() => { tocar(); a.ir() }}>
          <span className="mc-tab-ic"><Ic n={a.ic} t={i === on ? 24 : 22} w={i === on ? 2.2 : 1.9} /></span>{a.t}
        </button>
      ))}
    </nav>
  )
  return (
    <nav className={linha === 2 ? "ck-cmd" : "au-dock"} aria-label="Menu">
      {abas.map((a, i) => (
        <button key={a.t} type="button" className="toque nv-aba" aria-current={i === on ? 'page' : undefined} onClick={() => { tocar(); a.ir() }}>
          <Ic n={a.ic} t={linha === 2 ? 22 : 23} w={i === on ? 2.2 : 1.8} /><span className="nv-aba-t">{a.t}</span>
        </button>
      ))}
    </nav>
  )
}
/** Caminho da barra com o encaixe no item ativo (viewBox 400 x 72, quatro itens). */
function encaixe(on: number) {
  const x = 50 + on * 100
  // os cantos de cima encolhem quando o encaixe chega perto deles, para o contorno não se cruzar
  const re = Math.max(0, Math.min(24, x - 48)), rd = Math.max(0, Math.min(24, 352 - x))
  return `M0 ${re} A${re} ${re} 0 0 1 ${re} 0 H${x - 48} C${x - 33} 0 ${x - 35} 32 ${x} 32 C${x + 35} 32 ${x + 33} 0 ${x + 48} 0 H${400 - rd} A${rd} ${rd} 0 0 1 400 ${rd} V48 A24 24 0 0 1 376 72 H24 A24 24 0 0 1 0 48 Z`
}

// ---------------------------------------------------------------- 1 · Aurora (claro): vidro, blocos e barra flutuante
function Aurora({ op, online, rasc, atu, pasta, retomar, ver }: { op: Operacao; online: boolean; rasc: ReactNode; atu?: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; ver: Ver }) {
  const t = op.tendencia
  const delta = t.length >= 2 ? t[t.length - 1] - t[0] : 0
  const r = op.rascunhos[0]
  return (
    <div className="nv-tela au-tela">
      <div className="au-aurora" aria-hidden="true" />
      <header className="au-topo">
        <img src={iconeNt} alt="" width={40} height={40} className="au-logo" />
        <span className="nv-cresce"><b>Time em Campo</b><Toque rotulo={online ? 'Online, tudo sincronizado. Ver detalhe' : 'Sem internet, salva no celular. Ver detalhe'} ir={ver.rede}><small><i className={'au-vivo' + (online ? '' : ' fora')} />{online ? 'Online · tudo sincronizado' : 'Sem internet · salva no celular'}</small></Toque></span>
        {rasc}
      </header>
      <div className="au-titulo">{atu}<span className="au-eyebrow">{hojeExtenso()}</span><h1>Visão da operação<Ajuda chave="inicio" /></h1></div>
      <div className="au-grid">
        <div className="au-col">
          <div className="au-bento">
            <section className="au-glass au-kpi nv-clica" aria-label="Conformidade da rede">
              <AlvoToque rotulo={`Conformidade da rede: ${op.conformidade}%. Abrir o painel`} ir={ver.painel} />
              <span className="nv-cresce">
                <small>Conformidade da rede</small>
                <span className="au-kpi-n">{op.conformidade}<small>%</small><Ajuda chave="conformidade" /></span>
                {delta !== 0 && <span className={'au-chip ' + (delta > 0 ? 'ok' : 'bad')}><Ic n={delta > 0 ? 'subir' : 'descer'} t={14} w={2.4} />{delta > 0 ? '+' : ''}{delta} pts em 7 dias</span>}
              </span>
              <Spark v={t} cor="#3D6BFF" />
            </section>
            <div className="au-card au-mini nv-clica"><AlvoToque rotulo={`Ver as ${contar(op.total, 'vistoria', 'vistorias')}`} ir={ver.todas} /><b>{op.total}</b><small>vistorias</small></div>
            <div className="au-card au-mini bad nv-clica"><AlvoToque rotulo={`Ver as ${contar(op.pessimo, 'crítica', 'críticas')}`} ir={() => ver.nota('Péssima')} /><b>{op.pessimo}</b><small>{op.pessimo === 1 ? 'crítica' : 'críticas'}</small></div>
            <div className="au-card au-mini warn nv-clica"><AlvoToque rotulo={`Ver as ${contar(op.regular, 'regular', 'regulares')}`} ir={() => ver.nota('Regular')} /><b>{op.regular}</b><small>{op.regular === 1 ? 'regular' : 'regulares'}</small></div>
          </div>
          {r && (
            <button type="button" className="au-cont toque" onClick={() => retomar(r)}>
              <Anel p={r.total ? (r.feitos / r.total) * 100 : 0} cor="#5EE4A8" t={48} w={5} trilho="rgba(255,255,255,.14)"><b className="nv-mono">{r.feitos}/{r.total}</b></Anel>
              <span className="nv-cresce"><small>Continuar rascunho · {r.sigla} · {r.salvo}</small><b>{r.local}</b></span>
              <span className="au-seta"><Ic n="seta" t={20} w={2.2} /></span>
            </button>
          )}
        </div>
        <section className="au-col" aria-label="Secretarias">
          <div className="au-sec"><h2>Secretarias<Ajuda chave="secretarias" /></h2><small>{op.pastas.length} {op.pastas.length === 1 ? 'pasta' : 'pastas'}</small></div>
          <div className="au-carr">
            {op.pastas.map((p, i) => (
              <button key={p.orgao} type="button" className="au-pcard toque nv-pasta" style={{ ...atraso(i), '--c': p.cor } as CSSProperties} onClick={() => pasta(p)} aria-label={`Entrar em ${p.sigla}, ${p.nome}`}>
                <span className="au-pcard-a"><span className="au-pic"><Ic n={p.icone} t={20} w={2} /></span><Anel p={pct(p)} cor={`var(--${tomDa(p)})`} t={34} w={4} trilho="#EEF1F6" /></span>
                <b>{p.sigla}{p.pessimo > 0 && <em className="au-chip bad">{p.pessimo} {p.pessimo === 1 ? 'alerta' : 'alertas'}</em>}</b>
                <small>{p.nome}</small>
                <span className={'au-pct ' + tomDa(p)}>{p.vistorias ? pct(p) + '%' : '·'}</span>
                <Notas b={p.bom} r={p.regular} p={p.pessimo} />
                <small>{p.locais} {p.locais === 1 ? 'local' : 'locais'} · {p.vistorias} {p.vistorias === 1 ? 'vistoria' : 'vistorias'}</small>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 2 · Cockpit (escuro, cores da linha 2): painel de comando
/** Medidor com marcas, de 0 a 100. */
export function Medidor({ p, t = 176 }: { p: number; t?: number }) {
  const r = t / 2 - 16, c = t / 2
  const marcas = Array.from({ length: 41 }, (_, i) => {
    const a = Math.PI * (0.75 + (i * 1.5) / 40), on = i / 40 <= p / 100, l = i % 5 ? 6 : 11
    return <line key={i} x1={c + Math.cos(a) * (r + 10)} y1={c + Math.sin(a) * (r + 10)} x2={c + Math.cos(a) * (r + 10 - l)} y2={c + Math.sin(a) * (r + 10 - l)} stroke={on ? '#8fb8ff' : 'rgba(140,170,255,.22)'} strokeWidth={i % 5 ? 1.4 : 2} strokeLinecap="round" />
  })
  const arco = (q: number) => { const a0 = Math.PI * 0.75, a1 = a0 + (Math.PI * 1.5 * Math.max(q, 0.5)) / 100, rr = r - 10; return `M${c + Math.cos(a0) * rr} ${c + Math.sin(a0) * rr} A${rr} ${rr} 0 ${q > 66.6 ? 1 : 0} 1 ${c + Math.cos(a1) * rr} ${c + Math.sin(a1) * rr}` }
  return (
    <svg width={t} height={t} viewBox={`0 0 ${t} ${t}`} aria-hidden="true" className="ck-medidor">
      <defs><linearGradient id="ck-g" x1="0" x2="1"><stop offset="0" stopColor="#6b9bff" /><stop offset="1" stopColor="#8fb8ff" /></linearGradient><filter id="ck-gl"><feGaussianBlur stdDeviation="4" /></filter></defs>
      {marcas}
      <path d={arco(100)} stroke="rgba(140,170,255,.10)" strokeWidth="10" fill="none" strokeLinecap="round" />
      <path d={arco(p)} stroke="url(#ck-g)" strokeWidth="10" fill="none" strokeLinecap="round" filter="url(#ck-gl)" opacity=".7" />
      <path d={arco(p)} stroke="url(#ck-g)" strokeWidth="10" fill="none" strokeLinecap="round" className="ck-arco" />
    </svg>
  )
}
/** Barra em segmentos, como um medidor de painel. */
export function Segmentos({ p, n = 30, cor = 'var(--cy)' }: { p: number; n?: number; cor?: string }) {
  const on = Math.round((p / 100) * n)
  return <span className="ck-med" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={i < on ? { background: cor, boxShadow: `0 0 6px ${cor}` } : undefined} />)}</span>
}
/*
 * Cockpit refeito como Mesa Executiva (escolhida pelo dono em 13/12): blocos calmos em azul-marinho, anel de conformidade,
 * números sem zeros à esquerda e sem caixa alta, cartões das secretarias em duas colunas (três no tablet) e o menu em
 * cápsula flutuante. Mesmas funções e os mesmos dados de antes.
 */
function Cockpit({ op, nome, online, rasc, pasta, retomar, ver }: { op: Operacao; nome?: string; online: boolean; rasc: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; ver: Ver }) {
  const t = op.tendencia
  const delta = t.length >= 2 ? t[t.length - 1] - t[0] : 0
  const r = op.rascunhos[0]
  const primeiro = (nome || '').split(' ').filter(Boolean)[0]
  const mov = delta > 0 ? 'Subiu esta semana' : delta < 0 ? 'Caiu esta semana' : 'Estável esta semana'
  const alertas: [string, number, string, 'Péssima' | 'Regular'][] = [[op.pessimo === 1 ? 'Crítica' : 'Críticas', op.pessimo, 'bad', 'Péssima'], [op.regular === 1 ? 'Regular' : 'Regulares', op.regular, 'warn', 'Regular']]
  return (
    <div className="nv-tela ck-tela mx-tela">
      <header className="mx-topo">
        <span className="nv-cresce">
          <span className="mx-sobre">{hojeExtenso()}</span>
          <b className="mx-titulo">{saudacao()}{primeiro ? `, ${primeiro}` : ''}<Ajuda chave="inicio" /></b>
          <Toque className={'mx-rede ' + (online ? 'ok' : 'warn')} rotulo={online ? 'Sincronizado. Ver detalhe' : 'Sem internet, salva no celular. Ver detalhe'} ir={ver.rede}><i aria-hidden="true" />{online ? 'Sincronizado' : 'Sem internet · salva no celular'}</Toque>
        </span>
        <span className="mx-topo-acoes">{rasc}</span>
      </header>
      <div className="mx-grade">
        <section className="mx-bloco destaque mx-conf nv-clica" aria-label={`Conformidade da rede: ${op.conformidade}%`}>
          <AlvoToque rotulo={`Conformidade da rede: ${op.conformidade}%. Abrir o painel`} ir={ver.painel} />
          <Anel p={op.conformidade} cor="var(--cy)" t={124} w={11} trilho="rgba(140,170,255,.13)"><b className="mx-num">{op.conformidade}<small>%</small></b></Anel>
          <span className="mx-conf-tx">
            <span className="mx-rot">Conformidade da rede<Ajuda chave="conformidade" /></span>
            <b className="mx-frase">{mov}</b>
            {delta !== 0 && <span className={'mx-chip ' + (delta > 0 ? 'ok' : 'bad')}>{delta > 0 ? '↗ +' : '↘ '}{delta} {Math.abs(delta) === 1 ? 'ponto' : 'pontos'} em 7 dias</span>}
          </span>
        </section>
        <section className="mx-bloco mx-vist nv-clica" aria-label={`${op.total} vistorias`}>
          <AlvoToque rotulo={`Ver as ${contar(op.total, 'vistoria', 'vistorias')}`} ir={ver.todas} />
          <span className="mx-rot">Vistorias</span>
          <b className="mx-num grande">{op.total}</b>
          <Notas b={op.bom} r={op.regular} p={op.pessimo} cls="mx-notas" />
        </section>
        <div className="mx-alertas">
          {alertas.map(([k, n, c, f]) => (
            <section key={k} className={'mx-bloco mx-alerta nv-clica ' + c} aria-label={`${n} ${k}`}>
              <AlvoToque rotulo={`Ver as ${n} ${k.toLowerCase()}`} ir={() => ver.nota(f)} />
              <span className="mx-ponto" aria-hidden="true"><i /></span>
              <span className="nv-cresce"><span className="mx-rot">{k}</span><b className="mx-num">{n}</b></span>
            </section>
          ))}
        </div>
        {r && (
          <section className="mx-bloco mx-rasc nv-clica" aria-label="Rascunho salvo">
            <AlvoToque extra rotulo="Retomar o rascunho" ir={() => retomar(r)} />
            <Anel p={r.total ? (r.feitos / r.total) * 100 : 0} cor="var(--cy)" t={44} w={4} trilho="rgba(140,170,255,.14)"><small className="mx-rasc-n">{r.feitos}/{r.total}</small></Anel>
            <span className="nv-cresce"><span className="mx-rot">Continue de onde parou</span><b className="mx-rasc-local">{r.local}</b><small className="mx-sub">{r.sigla} · salvo às {r.salvo}</small></span>
            <button type="button" className="ck-bt mx-bt toque nv-sobre" onClick={() => retomar(r)}>Retomar<Ic n="seta" t={18} w={2.4} /></button>
          </section>
        )}
        {op.referencias.length > 0 && (
          <section className="mx-bloco mx-refs" aria-label="Referências da semana">
            <span className="mx-rot">Referências da semana<Ajuda chave="referencias" /></span>
            {op.referencias.map((x, i) => (
              <div key={x.local + i} className="mx-ref nv-clica"><AlvoToque rotulo={`Abrir o relatório de ${x.local}, nota boa, ${x.quando}`} ir={() => ver.local(x.local, x.orgao)} /><span className="mx-chip ok"><i aria-hidden="true" />Boa</span><b>{x.local}</b><small className="mx-sub">{x.sigla} · {x.quando}</small></div>
            ))}
          </section>
        )}
        <div className="mx-sec"><b>Secretarias<Ajuda chave="secretarias" /></b><span className="mx-sub">{op.pastas.length} {op.pastas.length === 1 ? 'pasta' : 'pastas'}</span></div>
        <div className="mx-pastas">
          {op.pastas.map((p, i) => (
            <button key={p.orgao} type="button" className={'mx-bloco mx-pasta toque nv-pasta ' + tomDa(p)} style={{ ...atraso(i), '--c': p.cor } as CSSProperties} onClick={() => pasta(p)} aria-label={`Entrar em ${p.sigla}, ${p.nome}`}>
              <span className="mx-pasta-ic" aria-hidden="true"><Ic n={p.icone} t={20} w={1.9} /></span>
              <span className="mx-pasta-tx"><b>{p.sigla}{p.pessimo > 0 && <span className="mx-pasta-alerta">{p.pessimo} {p.pessimo === 1 ? 'crítica' : 'críticas'}</span>}</b><small>{curtoDe(p.nome)}</small></span>
              <b className="mx-pasta-p">{p.vistorias ? <>{pct(p)}<small>%</small></> : '–'}</b>
              <small className="mx-pasta-q">{p.vistorias} de {p.locais}</small>
              <span className="mx-barra" aria-hidden="true"><i style={{ width: `${p.vistorias ? pct(p) : 0}%` }} /></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 3 · Marca (cor do cliente): cenário na cor da prefeitura, cartões por cima
export const iniciaisDe = (nome?: string) => (nome || '').split(' ').filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase()
function Marca({ op, nome, rasc, atu, pasta, retomar, ver }: { op: Operacao; nome?: string; rasc: ReactNode; atu?: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; ver: Ver }) {
  const t = op.tendencia
  const delta = t.length >= 2 ? t[t.length - 1] - t[0] : 0
  const r = op.rascunhos[0]
  const primeiro = (nome || '').split(' ')[0]
  const iniciais = iniciaisDe(nome)
  return (
    <div className="mc-tudo">
      <div className="mc-hero mc-hero-inicio" aria-hidden="true" />
      <div className="nv-tela mc-tela">
        <div className="mc-cena">
          <header className="mc-topo">
            <img src={iconeNt} alt="" width={40} height={40} className="mc-logo" />
            <span className="nv-cresce"><b>Time em Campo<Ajuda chave="inicio" /></b><small>Prefeitura de Maceió</small></span>
            {rasc}
            {iniciais && <span className="mc-av" aria-hidden="true"><FotoOu uid={auth.currentUser?.uid}>{iniciais}</FotoOu></span>}
          </header>
          {atu}<span className="mc-olho">{hojeExtenso()}</span>
          <h1 className="mc-h1">{saudacao()}{primeiro ? `, ${primeiro}.` : '.'}<br /><span className="mc-fraco">A rede está em</span> <Toque className="mc-ouro" rotulo={`A rede está em ${op.conformidade}% de conformidade. Abrir o painel`} ir={ver.painel}>{op.conformidade}%</Toque><Ajuda chave="conformidade" /></h1>
          <div className="mc-pills">{delta !== 0 && <Toque className="mc-pill vid" rotulo={`${delta > 0 ? 'Subiu' : 'Caiu'} ${Math.abs(delta)} pontos em 7 dias. Abrir o painel`} ir={ver.painel}><Ic n={delta > 0 ? 'subir' : 'descer'} t={14} w={2.4} />{delta > 0 ? '+' : ''}{delta} pts em 7 dias</Toque>}<Toque className="mc-pill vid" rotulo={`Ver as ${contar(op.total, 'vistoria', 'vistorias')}`} ir={ver.todas}>{op.total} vistorias</Toque></div>
        </div>
        <div className="mc-grid">
          <div className="mc-card mc-quadro">
            <div className="mc-tile bad nv-clica"><AlvoToque rotulo={`Ver as ${contar(op.pessimo, 'crítica', 'críticas')}`} ir={() => ver.nota('Péssima')} /><span className="mc-tile-ic"><Ic n="alerta" t={18} w={2.2} /></span><b>{op.pessimo}</b><small>{op.pessimo === 1 ? 'crítica pede ação' : 'críticas pedem ação'}</small></div>
            <div className="mc-tile warn nv-clica"><AlvoToque rotulo={`Ver as ${contar(op.regular, 'regular', 'regulares')}`} ir={() => ver.nota('Regular')} /><span className="mc-tile-ic"><Ic n="relogio" t={18} w={2.2} /></span><b>{op.regular}</b><small>{op.regular === 1 ? 'regular' : 'regulares'}</small></div>
            {r && (
              <button type="button" className="mc-cont toque" onClick={() => retomar(r)}>
                <Anel p={r.total ? (r.feitos / r.total) * 100 : 0} cor="#FFC857" t={46} w={5} trilho="rgba(255,255,255,.16)"><b>{r.feitos}/{r.total}</b></Anel>
                <span className="nv-cresce"><small>Continue de onde parou · {r.salvo}</small><b>{r.local}</b></span>
                <span className="mc-ib ouro"><Ic n="seta" t={20} w={2.4} /></span>
              </button>
            )}
          </div>
          <section aria-label="Secretarias">
            <div className="mc-sec"><h2>Suas secretarias<Ajuda chave="secretarias" /></h2><span className="mc-pill br">{op.pastas.length} {op.pastas.length === 1 ? 'pasta' : 'pastas'}</span></div>
            <div className="mc-card mc-lista">
              {op.pastas.map((p, i) => (
                <button key={p.orgao} type="button" className="mc-li toque nv-pasta" style={{ ...atraso(i), '--c': p.cor } as CSSProperties} onClick={() => pasta(p)} aria-label={`Entrar em ${p.sigla}, ${p.nome}`}>
                  <span className="mc-ico"><Ic n={p.icone} t={20} w={2} /></span>
                  <span className="nv-cresce"><b>{p.sigla} <small>· {p.nome}</small></b><Notas b={p.bom} r={p.regular} p={p.pessimo} cls="mc-notas" /></span>
                  <b className={'mc-pct ' + tomDa(p)}>{p.vistorias ? pct(p) + '%' : '·'}</b>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- folhas: rascunhos e mais
function FolhaRascunhos({ linha, op, abrir, apagar, fechar }: { linha: Linha; op: Operacao; abrir: (r: Rascunho) => void; apagar: (r: Rascunho) => void; fechar: () => void }) {
  const tira = (r: Rascunho) => <button type="button" className="ap-tira toque" aria-label={`Apagar o rascunho de ${r.local}`} onClick={() => apagar(r)}><Ic n="lixo" t={16} w={2} />Apagar rascunho</button>
  const n = op.rascunhos.length
  if (linha === 2) return (
    <>
      <div className="ck-gav-cab"><span className="nv-cresce"><span className="ck-lbl">Rascunhos<Ajuda chave="rascunhos" /></span><b>{n === 0 ? 'Nenhum em aberto' : n === 1 ? '1 em aberto' : `${n} em aberto`}</b></span><button type="button" className="ck-volta toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} w={2} /></button></div>
      <p className="ck-aviso"><Ic n="nuvem" t={18} />Salvos no celular e na nuvem.</p>
      {op.rascunhos.map((r) => (
        <div key={r.id} className="ck-pn glow ck-rasc-card">
          <span className="ck-hud"><i className="ck-led warn" />{r.sigla} · {r.salvo}</span>
          <b>{r.local}</b>
          <span className="ck-rasc-n nv-mono">{r.feitos} de {r.total} ambientes</span>
          <Segmentos p={r.total ? (r.feitos / r.total) * 100 : 0} n={25} />
          <button type="button" className="ck-bt toque" onClick={() => abrir(r)}>Retomar do ambiente {Math.min(r.feitos + 1, r.total)}<span className="ck-k">↵</span></button>
          {tira(r)}
        </div>
      ))}
    </>
  )
  if (linha === 3) return (
    <>
      <span className="mc-alca" aria-hidden="true" />
      <div className="mc-fala"><span className="mc-av azul"><Ic n="brilho" t={20} w={2} /></span><p>{n === 0 ? <>Nenhum rascunho agora.</> : <>Você tem <b>{n} {n === 1 ? 'rascunho' : 'rascunhos'}</b> salvo{n === 1 ? '' : 's'}. Ficam no celular e na nuvem.</>}</p></div>
      {op.rascunhos.map((r, i) => (
        <div key={r.id} className="mc-pilha">
          {i === 0 && <><span className="mc-pilha-a" /><span className="mc-pilha-b" /></>}
          <div className="mc-card mc-rasc">
            <div className="mc-rasc-a"><span className="mc-pill ouro">{r.sigla} · {r.salvo}</span><b className="mc-ouro">{r.feitos} de {r.total}</b></div>
            <b className="mc-rasc-t">{r.local}</b>
            <span className="mc-pista">{Array.from({ length: r.total }, (_, k) => <i key={k} className={k < r.feitos ? 'on' : ''} />)}</span>
          </div>
          <button type="button" className="mc-bt br toque" onClick={() => abrir(r)}>Retomar agora<span className="mc-cir"><Ic n="seta" t={20} w={2.4} /></span></button>
          {tira(r)}
        </div>
      ))}
    </>
  )
  return (
    <>
      <span className="au-alca" aria-hidden="true" />
      <div className="au-folha-cab"><button type="button" className="au-icbt toque" aria-label="Voltar ao Início" onClick={fechar}><Ic n="voltar" t={20} w={2} /></button><h2>Rascunhos<Ajuda chave="rascunhos" /></h2><span className="au-chip">{n === 1 ? '1 salvo' : `${n} salvos`}</span></div>
      <p className="au-nuvem"><Ic n="nuvem" t={22} />Salvos neste celular e na nuvem.</p>
      {n === 0 && <p className="nv-vazio">Nenhum rascunho agora.</p>}
      {op.rascunhos.map((r) => (
        <div key={r.id} className="au-card au-rasc">
          <div className="au-rasc-a"><Anel p={r.total ? (r.feitos / r.total) * 100 : 0} cor="#3D6BFF" t={56} w={6} trilho="#EDF0F6"><b className="nv-mono">{r.feitos}/{r.total}</b></Anel><span className="nv-cresce"><b>{r.local}</b><small>{r.sigla} · salvo às {r.salvo} · {r.feitos} de {r.total} ambientes</small></span></div>
          <span className="au-steps">{Array.from({ length: r.total }, (_, k) => <i key={k} className={k < r.feitos ? 'on' : ''} />)}</span>
          <button type="button" className="au-btn toque" onClick={() => abrir(r)}>Retomar de onde parou<span className="au-bola"><Ic n="seta" t={20} w={2.2} /></span></button>
          {tira(r)}
        </div>
      ))}
    </>
  )
}

export const AMOSTRA: Record<Linha, { bg: string; fg: string; ac: string; sub: string }> = {
  1: { bg: '#F3F5FA', fg: '#0A1530', ac: 'linear-gradient(135deg,#3D6BFF,#1FC2EC)', sub: 'Vidro e blocos' },
  2: { bg: '#061630', fg: '#f5f8ff', ac: '#8fb8ff', sub: 'Painel de comando' },
  3: { bg: '#103656', fg: '#fff', ac: '#FFC857', sub: 'Marca em tela cheia' },
}
/** Miniatura de cada proposta: a disposição em pequeno, com a cor dela. Usada no Mais e nos Ajustes. */
export function miniLinha(l: Linha, cls: string) {
  const a = AMOSTRA[l]
  return (
    <span className={cls} style={{ background: a.bg }} aria-hidden="true">
      <i style={{ background: a.fg, opacity: .9 }} /><i style={{ background: a.ac }} /><i style={{ background: a.fg, opacity: .12 }} /><i style={{ background: a.fg, opacity: .12 }} />
    </span>
  )
}
function FolhaMais({ linha, tema, escolherTema, nome, mudar, sair, fechar }: { linha: Linha; tema: Tema | null; escolherTema?: (t: Tema) => void; nome?: string; mudar: (l: Linha) => void; sair: () => void; fechar: () => void }) {
  const iniciais = iniciaisDe(nome)
  const mini = miniLinha
  if (linha === 2) return (
    <>
      <div className="ck-gav-cab"><img src={iconeNt} alt="" width={46} height={46} className="ck-logo" /><span className="nv-cresce"><b>{nome || 'Sua conta'}</b><span className="ck-hud">Acesso por convite</span></span><button type="button" className="ck-volta toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} w={2} /></button></div>
      <div className="ck-lbl ck-mais-t">Aparência deste celular<Ajuda chave="aparencia" /></div>
      <div className="ck-linhas" role="radiogroup" aria-label="Aparência deste celular">
        {LINHAS.map((l) => (
          <button key={l.n} type="button" role="radio" aria-checked={(linha === l.n && !tema)} className={'ck-pn ck-linha toque' + ((linha === l.n && !tema) ? ' glow' : '')} onClick={() => mudar(l.n)}>
            {mini(l.n, 'ck-mini')}
            <span className="nv-cresce"><b>{l.nome}</b><small className="nv-mono">{AMOSTRA[l.n].sub}</small></span>
            <span className="ck-radio" aria-hidden="true" />
          </button>
        ))}
        {escolherTema && <TemasNovos tema={tema} escolher={escolherTema} estilo="ck" />}
      </div>
      <div className="ck-gav-pe"><button type="button" className="ck-bt bad toque" onClick={sair}><Ic n="sair" t={18} w={2} />Sair da conta</button><p className="ck-hud">Os rascunhos ficam salvos na nuvem</p></div>
    </>
  )
  if (linha === 3) return (
    <>
      <span className="mc-alca" aria-hidden="true" />
      <div className="mc-conta"><span className="mc-av grande"><FotoOu uid={auth.currentUser?.uid}>{iniciais || <Ic n="perfil" t={22} />}</FotoOu></span><span className="nv-cresce"><b>{nome || 'Sua conta'}</b><small>Acesso por convite</small></span></div>
      <b className="mc-mais-t">Aparência deste celular<Ajuda chave="aparencia" /></b>
      <div className="mc-linhas" role="radiogroup" aria-label="Aparência deste celular">
        {LINHAS.map((l) => (
          <button key={l.n} type="button" role="radio" aria-checked={(linha === l.n && !tema)} className={'mc-linha toque' + ((linha === l.n && !tema) ? ' on' : '')} onClick={() => mudar(l.n)}>
            {mini(l.n, 'mc-mini')}
            <b>{(linha === l.n && !tema) && <span className="mc-ok"><Ic n="ok" t={11} w={3} /></span>}{l.nome}</b>
          </button>
        ))}
        {escolherTema && <TemasNovos tema={tema} escolher={escolherTema} estilo="mc" />}
      </div>
      <button type="button" className="mc-bt cl mc-sair toque" onClick={sair}><Ic n="sair" t={19} w={2.2} />Sair da conta</button>
      <p className="mc-nota">Seus rascunhos continuam salvos na nuvem</p>
    </>
  )
  return (
    <>
      <span className="au-alca" aria-hidden="true" />
      <div className="au-folha-cab au-folha-volta"><button type="button" className="au-icbt toque" aria-label="Voltar ao Início" onClick={fechar}><Ic n="voltar" t={20} w={2} /></button><h2>Mais</h2></div>
      <div className="au-conta"><img src={iconeNt} alt="" width={48} height={48} className="au-logo" /><span className="nv-cresce"><b>{nome || 'Sua conta'}</b><small>Acesso por convite</small></span></div>
      <span className="au-eyebrow">Aparência deste celular<Ajuda chave="aparencia" /></span>
      <div className="au-linhas" role="radiogroup" aria-label="Aparência deste celular">
        {LINHAS.map((l) => (
          <button key={l.n} type="button" role="radio" aria-checked={(linha === l.n && !tema)} className={'au-linha toque' + ((linha === l.n && !tema) ? ' on' : '')} onClick={() => mudar(l.n)}>
            <span className="au-mini-box">{mini(l.n, 'au-tel')}{(linha === l.n && !tema) && <span className="au-mini-ok"><Ic n="ok" t={14} w={3} /></span>}</span>
            <b>{l.nome}</b><small>{AMOSTRA[l.n].sub}</small>
          </button>
        ))}
        {escolherTema && <TemasNovos tema={tema} escolher={escolherTema} estilo="au" />}
      </div>
      <button type="button" className="au-item au-sair toque" onClick={sair}><span className="au-sair-ic"><Ic n="sair" t={20} w={2} /></span><span className="nv-cresce"><b>Sair da conta</b><small>Rascunhos ficam salvos na nuvem</small></span><Ic n="direita" t={18} /></button>
    </>
  )
}

/** Miniatura de um layout novo do Nosso Time: o fundo da cena e a forma do layout em pequeno. */
export function miniTema(t: Tema, cls: string) {
  return (
    <span className={cls + ' tm-mini tm-mini-' + t} style={{ background: 'radial-gradient(90% 80% at 50% 20%, #17428f, #040b1c)' }} aria-hidden="true">
      <i style={{ background: '#eaf1fb', opacity: .9 }} /><i style={{ background: '#4FB3F2' }} /><i style={{ background: '#4fe3a1', opacity: .7 }} /><i style={{ background: '#D9A637', opacity: .6 }} />
    </span>
  )
}
/** Os nove layouts novos, no mesmo jeito de escolher de cada linha (Mais e Ajustes). */
export function TemasNovos({ tema, escolher, estilo }: { tema: Tema | null; escolher: (t: Tema) => void; estilo: 'au' | 'ck' | 'mc' }) {
  return <>{TEMAS.map((t) => {
    const on = tema === t.id
    if (estilo === 'ck') return (
      <button key={t.id} type="button" role="radio" aria-checked={on} className={'ck-pn ck-linha toque' + (on ? ' glow' : '')} onClick={() => escolher(t.id)}>
        {miniTema(t.id, 'ck-mini')}<span className="nv-cresce"><b>{t.nome}</b><small className="nv-mono">{t.desc}</small></span><span className="ck-radio" aria-hidden="true" />
      </button>
    )
    if (estilo === 'mc') return (
      <button key={t.id} type="button" role="radio" aria-checked={on} className={'mc-linha toque' + (on ? ' on' : '')} onClick={() => escolher(t.id)}>
        {miniTema(t.id, 'mc-mini')}<b>{on && <span className="mc-ok"><Ic n="ok" t={11} w={3} /></span>}{t.nome}</b>
      </button>
    )
    return (
      <button key={t.id} type="button" role="radio" aria-checked={on} className={'au-linha toque' + (on ? ' on' : '')} onClick={() => escolher(t.id)}>
        <span className="au-mini-box">{miniTema(t.id, 'au-tel')}{on && <span className="au-mini-ok"><Ic n="ok" t={14} w={3} /></span>}</span>
        <b>{t.nome}</b><small>{t.desc}</small>
      </button>
    )
  })}</>
}
