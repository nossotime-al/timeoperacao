import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { DadosChegada } from '../Chegada'
import { DEMO } from '../lib/firebase'
import { enderecoCadastro, textoDistancia } from '../lib/geo'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { acharColeta } from './useColeta'
import { itensDoModo, modoDe, nomeDoLocal, reincidencia, sugeridos, ultima, type Local, type ModoId, type Ponto } from './locais'
import { dataCurta, haQuanto, type Pasta } from './operacao'
import { useChegada, type Chegada } from './useChegada'
import { VISA, roteiroDe } from './roteiros'
import { useEsc } from './movimento'
import type { Usuario } from './relatorio'
import type { ChaveAjuda } from './ajudaNova'
import {
  Avisos, CampoFoto, Cadastrar, Chips, Deslizar, Esqueleto, statusDe, textoGps, textosDo, tomNota, useGrupos, useLista,
  type FluxoProps, type Grupos, type Lista, type Passo,
} from './NovaVistoria'
import { Ajuda } from './AjudaNova'
import { Toque } from './Clicavel'

/*
 * As três propostas aprovadas pelo dono em 11/12, do toque na pasta até a chegada confirmada:
 *   1 Aurora (linha 1) · vidro claro, tipo mais usado em destaque, ficha com mapa numa folha, checklist da chegada
 *   2 Cockpit (linha 2) · lista numerada com atalhos 1 a 9, dossiê do local, radar da chegada e deslizar para abrir
 *   3 Marca (linha 3) · a cor do cliente como cenário, o assistente diz o próximo passo, botão dourado
 * Mesmas funções e a mesma ordem de antes: tipo, local (busca, região, perto de mim, ficha e histórico), chegada (GPS + foto).
 */

export type PropsNovo = FluxoProps & { linha: Linha; usuario?: Usuario }
const CLS = { 1: 'au', 2: 'ck', 3: 'mc' } as const
export const clsDa = (linha: Linha) => CLS[linha as 1 | 2 | 3] ?? 'au'

/** "5 ambientes" em vez de "5 ambientes da unidade": o número e a palavra que importa. */
function qtosCurto(id: ModoId, blocos: string, sigla: string) {
  if (id === 'livre') return 'livre'
  if (id === 'sanitaria') return `${VISA.length} tipos`
  return `${itensDoModo(id, sigla).length} ${blocos.split(' ')[0]}`
}
const hhmm = (d: Date | string | number) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dias = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso.slice(0, 10) + 'T12:00:00').getTime()) / 86400000))
const primeiroNome = (u?: Usuario) => (u?.nome || '').trim().split(/[\s@]/)[0] || ''
const iniciais = (u?: Usuario) => { const p = (u?.nome || '').trim().split(/\s+/).filter(Boolean); return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || 'NT' }

/** O tipo em destaque: o mais usado nesta pasta, se for dela; senão o primeiro da pasta. */
function destaqueDe(gr: Grupos, sugerido: ModoId) {
  return gr.g.proprios.find((m) => m.id === sugerido) ?? gr.g.proprios[0]
}

/** Ditado da busca (reconhecimento de voz do próprio aparelho). Some quando o navegador não tem. */
export function Microfone({ ouvir, cls, rotulo, aria = 'Falar o nome do local' }: { ouvir: (t: string) => void; cls: string; rotulo?: string; aria?: string }) {
  const [on, setOn] = useState(false)
  const rec = useRef<{ stop: () => void } | null>(null)
  useEffect(() => () => rec.current?.stop(), [])
  const w = window as unknown as Record<string, unknown>
  const SR = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => {
    lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
    onend: () => void; onerror: () => void; start: () => void; stop: () => void
  }) | undefined
  if (!SR) return null
  const ligar = () => {
    tocar()
    if (on) { rec.current?.stop(); return }
    try {
      const r = new SR()
      r.lang = 'pt-BR'; r.interimResults = true
      r.onresult = (e) => ouvir(Array.from(e.results).map((x) => x[0].transcript).join(''))
      r.onend = () => setOn(false); r.onerror = () => setOn(false)
      rec.current = r; setOn(true); r.start()
    } catch { setOn(false) }
  }
  return (
    <button type="button" className={cls + ' toque' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? 'Parar de ouvir' : aria} onClick={ligar}>
      <Ic n="microfone" t={18} w={2} />{rotulo && <span>{on ? 'Ouvindo' : rotulo}</span>}
    </button>
  )
}

function Busca({ lista, cls, rotulo, mic, aoFocar }: { lista: Lista; cls: string; rotulo: string; mic?: string; aoFocar?: () => void }) {
  return (
    <label className={cls}>
      <Ic n="busca" t={19} />
      <input type="search" enterKeyHint="search" autoComplete="off" placeholder={rotulo} aria-label={rotulo} value={lista.busca}
        onChange={(e) => lista.setBusca(e.target.value)} onFocus={aoFocar} readOnly={Boolean(aoFocar)} />
      {lista.busca && !aoFocar && <button type="button" className="nv-bx-limpa" aria-label="Limpar busca" onClick={() => lista.setBusca('')}><Ic n="fechar" t={16} /></button>}
      <Microfone ouvir={(t) => { lista.setBusca(t); aoFocar?.() }} cls={cls.split(' ')[0] + '-mic'} rotulo={mic} />
    </label>
  )
}

/** Onde você está em relação ao local: deslocamento em metros (leste, norte) pela posição do GPS. */
function deslocamento(gps: Ponto | null | undefined, ref: Ponto | null | undefined) {
  if (!gps || !ref) return null
  const n = (gps.lat - ref.lat) * 111320
  const l = (gps.lng - ref.lng) * 111320 * Math.cos((ref.lat * Math.PI) / 180)
  return { l, n }
}
/** Mapa esquemático (sem mapa de terceiros): o círculo é o raio de chegada, o ponto azul é você, na escala real. */
function MapaEsquema({ c, avulso }: { c: Chegada; avulso?: boolean }) {
  const R = 58, cx = 170, cy = 76
  const d = deslocamento(c.gps, c.ref)
  let ux = cx, uy = cy
  if (d) {
    const k = R / c.limite
    let x = d.l * k, y = -d.n * k
    const r = Math.hypot(x, y), max = 150
    if (r > max) { x = (x / r) * max; y = (y / r) * max }
    ux = cx + x; uy = cy + Math.max(-66, Math.min(66, y))
  }
  const tom = !c.gps || c.conferindo ? 'busca' : avulso || c.noLocal ? 'ok' : 'fora'
  return (
    <svg className={'nv-mapa ' + tom} viewBox="0 0 340 152" preserveAspectRatio="xMidYMid slice" role="img"
      aria-label={!c.gps ? 'Procurando a sua posição' : avulso ? 'Sua posição pelo GPS' : c.distTxt ? `Você está a ${c.distTxt} do local; o raio de chegada é de ${c.limite} m` : textoGps(c)}>
      <rect width="340" height="152" className="chao" />
      <path d="M-10 104 C80 84,140 124,220 96 S300 62,350 72" className="rua" strokeWidth="14" />
      <path d="M110 -10 L140 170" className="rua" strokeWidth="9" />
      <path d="M262 -10 L236 170" className="rua" strokeWidth="7" />
      <rect x="18" y="16" width="62" height="40" rx="8" className="quadra" /><rect x="282" y="104" width="62" height="40" rx="8" className="quadra" />
      {!avulso && c.ref && <circle cx={cx} cy={cy} r={R} className="raio" />}
      {!avulso && c.ref && <circle cx={cx} cy={cy} r="8" className="local" />}
      {d && !avulso && <path d={`M${cx} ${cy} L${ux} ${uy}`} className="liga" />}
      {c.gps && <><circle cx={avulso ? cx : ux} cy={avulso ? cy : uy} r="17" className="voce-halo" /><circle cx={avulso ? cx : ux} cy={avulso ? cy : uy} r="7" className="voce" /></>}
      {d && !avulso && c.distTxt && <text x={ux + 12} y={uy + 20} className="rot">{c.distTxt}</text>}
    </svg>
  )
}

/** Radar do Cockpit: anéis, varredura e o raio de chegada tracejado. */
function Radar({ c, avulso }: { c: Chegada; avulso?: boolean }) {
  const R = 54, C = 110
  const d = deslocamento(c.gps, c.ref)
  let ux = C, uy = C
  if (d) {
    const k = R / c.limite
    let x = d.l * k, y = -d.n * k
    const r = Math.hypot(x, y)
    if (r > 98) { x = (x / r) * 98; y = (y / r) * 98 }
    ux = C + x; uy = C + y
  }
  return (
    <div className={'ck-radar ' + (!c.gps || c.conferindo ? 'busca' : avulso || c.noLocal ? 'ok' : 'fora')} role="img" aria-label={textoGps(c, avulso)}>
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <defs><linearGradient id="ck-varre" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".45" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        {[100, 78, 32].map((r) => <circle key={r} cx={C} cy={C} r={r} className="anel" />)}
        {!avulso && c.ref && <circle cx={C} cy={C} r={R} className="raio" />}
        <path d="M110 110 L110 10 A100 100 0 0 1 180.7 39.3 Z" className="varre" fill="url(#ck-varre)" />
        <circle cx={C} cy={C} r="6" className="centro" />
        {c.gps && !avulso && d && <><circle cx={ux} cy={uy} r="12" className="voce-halo" /><circle cx={ux} cy={uy} r="6" className="voce" /></>}
        {d && !avulso && c.distTxt && <text x={ux + 12} y={uy - 10} className="rot">{c.distTxt.toUpperCase()}</text>}
      </svg>
      {!avulso && <span className="ck-radar-lim nv-mono">Raio de {c.limite} m</span>}
    </div>
  )
}

/** Tipos de estabelecimento da Vigilância, logo abaixo dela. */
function VisaNova({ gr, modo, escolher, cls }: { gr: Grupos; modo: ModoId | null; escolher: (m: ModoId) => void; cls: string }) {
  return (
    <div className={cls + '-visas'} role="radiogroup" aria-label="Tipo de estabelecimento">
      <p>Que tipo de estabelecimento?</p>
      {gr.g.visa.map((v, i) => (
        <button key={v.id} type="button" role="radio" aria-checked={modo === v.id} className={cls + '-visa toque' + (modo === v.id ? ' on' : '')}
          style={{ '--m': v.cor, animationDelay: `${i * 35}ms` } as CSSProperties} onClick={() => escolher(v.id)}>
          <span className={cls + '-visa-ic'}><Ic n={v.icone} t={19} w={2} /></span>
          <span className="nv-col nv-cresce"><b>{v.curto}</b><small>{v.sub}</small></span>
          <Ic n="direita" t={16} />
        </button>
      ))}
    </div>
  )
}

/** Barra de etapas com rótulos (Aurora e Marca). */
function Etapas({ cls, passo, modo, local }: { cls: string; passo: Passo; modo: ModoId | null; local: Local | null; sigla: string }) {
  const n = passo === 'modo' ? 0 : passo === 'local' ? 1 : 2
  const itens = [
    n > 0 && modo ? (cls === 'mc' ? modoDe(modo).curto : `Tipo · ${modoDe(modo).curto}`) : 'Tipo',
    n > 1 && local ? (cls === 'mc' ? (local.avulso ? 'Ponto avulso' : local.nome.split(' (')[0]) : `Local · ${local.avulso ? 'Ponto avulso' : local.nome.split(' (')[0]}`) : cls === 'mc' && n === 1 ? 'Onde?' : 'Local',
    'Chegada',
  ]
  return (
    <ol className={cls + '-etapas'} aria-label={`Etapa ${n + 1} de 3`}>
      {itens.map((t, i) => (
        <li key={i} className={i < n ? 'feito' : i === n ? 'agora' : ''} aria-current={i === n ? 'step' : undefined}>
          <i aria-hidden="true" /><span>{i < n && <Ic n="ok" t={12} w={3} />}{t}</span>
        </li>
      ))}
    </ol>
  )
}

const tituloLocal = (tx: ReturnType<typeof textosDo>) => (tx.alvo === 'estabelecimento' ? 'Qual estabelecimento?' : 'Onde vai ser?')
const vazioTxt = (tx: ReturnType<typeof textosDo>, lista: Lista) => (tx.alvo === 'estabelecimento' && !lista.busca
  ? 'Nenhum estabelecimento cadastrado ainda. Busque pelo nome ou CNPJ para cadastrar na hora, ou use o ponto pelo GPS.'
  : `Nada com "${lista.busca}"${lista.regiao ? ` em ${lista.regiao}` : ''}.`)

// =====================================================================================================
export function FluxoNovo(p: PropsNovo) {
  if (p.linha === 2) return <FluxoCk {...p} />
  if (p.linha === 3) return <FluxoMc {...p} />
  return <FluxoAu {...p} />
}

// ===================================================================== 1 · Aurora
function TopoAu({ p, titulo, x, ajuda }: { p: { pasta: Pasta; voltar: () => void }; titulo: string; x: 'fechar' | 'voltar'; ajuda?: ChaveAjuda }) {
  return (
    <header className="au-vtopo">
      <button type="button" className="au-icbt toque" aria-label={x === 'fechar' ? 'Voltar ao Início' : 'Voltar'} onClick={p.voltar}><Ic n="voltar" t={20} w={2} /></button>
      <span className="nv-col nv-cresce"><small><i aria-hidden="true" style={{ background: p.pasta.cor }} />{p.pasta.sigla} · {p.pasta.nome}</small><b>{titulo}{ajuda && <Ajuda chave={ajuda} />}</b></span>
    </header>
  )
}

function FluxoAu(p: PropsNovo) {
  const { pasta, passo, modo, local } = p
  const gr = useGrupos(pasta.sigla, modo, pasta.liberadas)
  const hero = destaqueDe(gr, p.sugerido)
  const outros = gr.g.proprios.filter((m) => m !== hero)
  const card = (m: typeof hero, i: number) => {
    const visa = m.id === 'sanitaria'
    return (
      <Fragment key={m.id}>
        <button type="button" role={visa ? undefined : 'radio'} aria-checked={visa ? undefined : modo === m.id} aria-expanded={visa ? gr.visa : undefined}
          className={'au-tipo toque' + (gr.marcado(m.id) ? ' on' : '') + (visa && gr.visa ? ' aberto' : '')}
          style={{ '--m': m.cor, animationDelay: `${60 + i * 40}ms` } as CSSProperties} onClick={() => (visa ? gr.alternarVisa() : p.escolherModo(m.id))}>
          <span className="au-tipo-ic"><Ic n={m.icone} t={19} w={2} /></span>
          <b>{m.nome}</b>
          <small>{qtosCurto(m.id, m.blocos, pasta.sigla)}{visa && <Ic n="baixo" t={14} w={2.2} />}</small>
        </button>
        {visa && gr.visa && <VisaNova gr={gr} modo={modo} escolher={p.escolherModo} cls="au" />}
      </Fragment>
    )
  }
  return (
    <div className="au-v">
      <div className="au-aurora au-aurora-v" aria-hidden="true" />
      <TopoAu p={p} titulo={passo === 'local' ? tituloLocal(textosDo(modo)) : 'Nova vistoria'} x={passo === 'modo' ? 'fechar' : 'voltar'} ajuda={passo === 'local' ? 'locais' : undefined} />
      {passo === 'modo' ? p.abas : <Etapas cls="au" passo={passo} modo={modo} local={local} sigla={pasta.sigla} />}
      <main className="au-vcorpo" key={passo}>
        {passo === 'modo' && <>
          <h1 className="au-vh1">Que tipo de visita?<Ajuda chave="tipo-visita" /></h1>
          <div className="au-tipos" role="radiogroup" aria-label="Tipo de visita">
            {hero && (
              <button type="button" role="radio" aria-checked={modo === hero.id} className={'au-hero toque' + (modo === hero.id ? ' on' : '')} onClick={() => p.escolherModo(hero.id)}>
                <span className="au-hero-in">
                  <span className="au-hero-ic"><Ic n={hero.icone} t={25} w={2} /></span>
                  <span className="nv-col nv-cresce">
                    <b>{hero.nome}</b>
                    <small>{hero.sub} · {qtosCurto(hero.id, hero.blocos, pasta.sigla)}</small>
                    {p.sugerido === hero.id && <em><Ic n="estrela" t={12} w={2.4} />Mais usado aqui</em>}
                  </span>
                  <span className="au-bolag" aria-hidden="true"><Ic n="seta" t={20} w={2.2} /></span>
                </span>
              </button>
            )}
            <div className="au-tipos-grade">{outros.map(card)}</div>
            <div className="au-tipos-pe">
              {gr.g.gerais.length > 0 && <button type="button" className={'au-tracej toque' + (gr.mais ? ' aberto' : '')} aria-expanded={gr.mais} onClick={gr.alternar}>
                <Ic n="fabrica" t={18} /><span className="nv-cresce">Qualquer secretaria</span><em>{gr.mais ? <Ic n="baixo" t={14} w={2.4} /> : `+${gr.g.gerais.length}`}</em>
              </button>}
              {gr.g.branco && <button type="button" role="radio" aria-checked={modo === gr.g.branco!.id} className={'au-tracej toque' + (modo === gr.g.branco!.id ? ' on' : '')} onClick={() => p.escolherModo(gr.g.branco!.id)}>
                <Ic n="lapis" t={18} />Em branco
              </button>}
            </div>
            {gr.mais && <div className="au-tipos-grade au-gerais" aria-label={`Em qualquer secretaria: ${gr.nomes}`}>{gr.g.gerais.map(card)}</div>}
          </div>
        </>}
        {passo === 'local' && <ListaAu p={p} />}
        {passo === 'chegada' && local && modo && <ChegadaAu key={local.id} l={local} p={p} />}
      </main>
    </div>
  )
}

function ListaAu({ p }: { p: PropsNovo }) {
  const lista = useLista(p.dados)
  const tx = textosDo(p.modo)
  const [ficha, setFicha] = useState<Local | null>(null)
  useEsc(() => setFicha(null), Boolean(ficha))
  const abrir = (l: Local) => { tocar(); if (l.avulso) p.escolherLocal(l); else setFicha(l) }
  if (p.dados.carregando) return <Esqueleto />
  if (p.dados.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler os locais agora. {p.dados.erro}</p>
  return (
    <>
      <Busca lista={lista} cls="au-busca" rotulo={tx.alvo === 'estabelecimento' ? 'Nome ou CNPJ' : tx.busca} />
      <Chips lista={lista} regioes={p.dados.regioes} classe="au-fchips" />
      {lista.erroPerto && <p className="au-nota">{lista.erroPerto}</p>}
      {lista.avulso && !lista.busca && (
        <button type="button" className="au-avulso toque" onClick={() => abrir(lista.avulso!)}>
          <span className="au-avulso-ic"><Ic n="pin" t={20} w={2} /></span>
          <span className="nv-col nv-cresce"><b>{tx.avulso}</b><small>{tx.avulsoSub}</small></span>
          <Ic n="direita" t={18} />
        </button>
      )}
      <Cadastrar busca={lista.busca} p={p} classe="au-novo" />
      <p className="au-conta" aria-live="polite">
        {tx.alvo === 'ponto' ? 'Ou um local cadastrado · ' : ''}{lista.resto.length === lista.total ? `${lista.total} ${tx.coisas}` : `${lista.resto.length} de ${lista.total} ${tx.coisas}`}{lista.perto ? ' · mais perto primeiro' : ''}
      </p>
      <ul className="au-locais">
        {lista.resto.map((l, i) => {
          const u = ultima(l), d = lista.distDe(l), r = reincidencia(l) >= 2
          return (
            <li key={l.id} style={{ animationDelay: `${Math.min(i, 10) * 28}ms` }}>
              <button type="button" className={'au-local toque' + (ficha?.id === l.id ? ' on' : '')} onClick={() => abrir(l)}>
                <span className="au-local-tipo"><b>{l.tipo.slice(0, 4)}</b>{d != null && <small>{textoDistancia(d)}</small>}</span>
                <span className="nv-col nv-cresce"><b>{l.nome}</b><small>{[l.regiao, l.codigo].filter(Boolean).join(' · ')}</small></span>
                <span className="au-local-fim">
                  <span className={'au-st ' + tomNota(u?.nota)}><i aria-hidden="true" />{u ? u.nota : 'Nunca'}</span>
                  {l.rascunho ? <em className="au-tag ok">Rascunho</em> : r ? <em className="au-tag bad">Reincidente</em> : u && <small>{haQuanto(u.data)}</small>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {!lista.resto.length && <p className="nv-v-vazio">{vazioTxt(tx, lista)}</p>}
      {ficha && <FichaAu l={ficha} dist={lista.distDe(ficha)} p={p} fechar={() => setFicha(null)} />}
    </>
  )
}

function Historico({ l, cls }: { l: Local; cls: string }) {
  const hist = [...l.historico].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 4)
  if (!hist.length) return <p className={cls + '-vazio'}>Primeira visita a este local.</p>
  return (
    <ol className={cls + '-hist'} aria-label="Últimas visitas">
      {hist.map((v, i) => (
        <li key={i}><i className={tomNota(v.nota)} aria-hidden="true" /><b className="nv-mono">{dataCurta(v.data)}</b><span className="nv-cresce">{v.modo ? modoDe(v.modo).curto : 'Vistoria'}</span><em className={tomNota(v.nota)}>{v.nota}</em></li>
      ))}
    </ol>
  )
}

function FichaAu({ l, dist, p, fechar }: { l: Local; dist: number | null; p: PropsNovo; fechar: () => void }) {
  const u = ultima(l), r = reincidencia(l)
  const rasc = l.rascunho || acharColeta(p.pasta.orgao, l.id)
  return (
    <div className="au-veu au-veu-ficha" onClick={fechar}>
      <section className="au-folha au-ficha" role="dialog" aria-modal="true" aria-label={`Ficha de ${l.nome}`} onClick={(e) => e.stopPropagation()}>
        <div className="au-ficha-mapa" aria-hidden="true">
          <svg viewBox="0 0 374 150" preserveAspectRatio="xMidYMid slice"><rect width="374" height="150" className="chao" /><path d="M-10 110 C80 90,120 130,200 100 S330 60,390 80" className="rua" strokeWidth="16" /><path d="M120 -10 L160 160" className="rua" strokeWidth="10" /><path d="M260 -10 L230 160" className="rua" strokeWidth="8" /><rect x="20" y="20" width="70" height="50" rx="8" className="quadra" /><rect x="290" y="96" width="70" height="44" rx="8" className="quadra" /><circle cx="187" cy="74" r="46" className="raio" /></svg>
          <span className="au-pino"><span><Ic n="casa" t={18} w={2.2} /></span></span>
          <i className="au-alca" />
        </div>
        <button type="button" className="au-icbt au-ficha-x toque" aria-label="Voltar para a lista" onClick={fechar}><Ic n="voltar" t={18} w={2} /></button>
        <div className="au-ficha-corpo">
          <p className="au-ficha-tags"><span className="au-tag cinza">{l.tipo}</span><span className={'au-chip ' + tomNota(u?.nota)}>{statusDe(l)}</span></p>
          <h2>{l.nome}<Ajuda chave="ficha-local" /></h2>
          {r >= 2 && <p className="au-alerta bad"><Ic n="alerta" t={18} />Reincidente: saiu Péssimo {r} vezes em 90 dias</p>}
          {l.rascunho && <p className="au-alerta ok"><Ic n="doc" t={18} />Você tem um rascunho aqui: {l.rascunho.feitos} de {l.rascunho.total} ambientes</p>}
          <dl className="au-info">
            {l.codigo && <div><dt>Código</dt><dd className="nv-mono">{l.codigo}</dd></div>}
            {l.regiao && <div><dt>Região</dt><dd>{l.regiao}</dd></div>}
            {l.horario && <div><dt>Funciona</dt><dd>{l.horario}</dd></div>}
            {l.responsavel && <div><dt>Responsável</dt><dd>{l.responsavel}</dd></div>}
          </dl>
          <p className="au-end"><Ic n="pin" t={18} /><span className="nv-cresce">{enderecoCadastro(l.unidade)}</span>{dist != null && <span className="au-chip">{textoDistancia(dist)}</span>}</p>
          <Historico l={l} cls="au" />
          <div className="au-ficha-botoes">
            <button type="button" className="au-btn g toque" onClick={() => { fechar(); p.escolherLocal(l) }}><Ic n="alvo" t={20} w={2.2} /><span>Cheguei aqui</span><span className="au-bola"><Ic n="seta" t={20} w={2.2} /></span></button>
            {rasc && <button type="button" className="au-btn sec toque" onClick={() => p.retomarLocal(l)}>Retomar o rascunho</button>}
          </div>
        </div>
      </section>
    </div>
  )
}

function FotoBloco({ c, cls, entrada, children }: { c: Chegada; cls: string; entrada: React.RefObject<HTMLInputElement | null>; children?: ReactNode }) {
  return (
    <div className={cls + '-foto' + (c.foto ? ' tem' : '')}>
      {c.foto
        ? <>
          <img src={c.foto.url} alt="Foto do local com o carimbo de data, hora e GPS" />
          <span className={cls + '-foto-selo'}><Ic n="camera" t={14} w={2.2} />Carimbada às {hhmm(c.foto.em)}</span>
          <button type="button" className={cls + '-foto-troca toque'} aria-label="Tirar outra foto" onClick={() => entrada.current?.click()}><Ic n="trocar" t={18} w={2} /></button>
          {children}
        </>
        : <button type="button" className={cls + '-foto-tirar toque'} disabled={!c.gps || c.preparando} onClick={() => entrada.current?.click()}>
          {c.preparando ? <><span className="nv-gira" aria-hidden="true" /><small>Carimbando data, hora e GPS…</small></>
            : <><span className={cls + '-foto-ic'}><Ic n="camera" t={26} w={1.9} /></span><b>Tirar foto da fachada</b><small>{c.gps ? 'Câmera de trás: sai com o carimbo de data, hora e GPS' : 'Libera quando o GPS achar você'}</small></>}
        </button>}
      <CampoFoto c={c} entrada={entrada} />
    </div>
  )
}

function ChegadaAu({ l, p }: { l: Local; p: PropsNovo }) {
  const c = useChegada(l)
  const entrada = useRef<HTMLInputElement>(null)
  const gpsOk = Boolean(c.gps) && (l.avulso || c.noLocal)
  const chip = !c.gps ? (c.buscando ? 'Procurando o GPS' : 'GPS desligado') : l.avulso ? `Precisão de ${Math.round(c.gps.precisao)} m` : c.conferindo ? 'Conferindo o endereço' : c.noLocal ? `Dentro do raio de ${c.limite} m` : c.fora ? `Fora do raio de ${c.limite} m` : 'Local sem conferência'
  return (
    <>
      <h1 className="au-vh2">{l.avulso && l.nome === 'Ponto avulso' ? 'Registrar o ponto' : 'Confirme a chegada'}<Ajuda chave="chegada" /></h1>
      <p className="au-lead">{nomeDoLocal(l, p.pasta.sigla)}</p>
      <section className="au-card au-gps">
        <div className="au-mapa-box">
          <MapaEsquema c={c} avulso={l.avulso} />
          <span className={'au-chip au-mapa-chip ' + (!c.gps || c.conferindo ? 'cinza' : gpsOk ? 'ok' : 'warn')}>{c.gps && !c.conferindo ? <Ic n={gpsOk ? 'ok' : 'alerta'} t={14} w={2.6} /> : <span className="nv-gira nv-gira-p" aria-hidden="true" />}{chip}</span>
        </div>
        <div className="au-gps-linha">
          <span className={'au-ok3 ' + (!c.gps ? 'cinza' : gpsOk ? '' : 'warn')}><Ic n={gpsOk ? 'ok' : 'alerta'} t={13} w={3} /></span>
          <span className="nv-col nv-cresce">
            <b>{c.gps ? `Você está em ${c.endAqui ?? `${c.gps.lat.toFixed(5)}, ${c.gps.lng.toFixed(5)}`}` : 'Procurando a sua posição'}</b>
            <small>{textoGps(c, l.avulso)}{!l.avulso && <> · local: {enderecoCadastro(l.unidade)}</>}</small>
          </span>
        </div>
      </section>
      <FotoBloco c={c} cls="au" entrada={entrada} />
      <Avisos c={c} avulso={l.avulso} classe="au-aviso" />
      <div className="au-rodape">
        <p className="au-checks" aria-live="polite">
          <span className={gpsOk ? 'ok' : ''}><Ic n={gpsOk ? 'ok' : 'relogio'} t={15} w={2.6} />{l.avulso ? 'GPS' : 'GPS no local'}</span>
          <span className={c.foto ? 'ok' : ''}><Ic n={c.foto ? 'ok' : 'relogio'} t={15} w={2.6} />Foto da fachada</span>
        </p>
        <button type="button" className="au-btn g toque" disabled={!c.pronto} onClick={() => p.abrir(c.dados())}>
          <span>{!c.gps ? 'Esperando o GPS' : c.conferindo ? 'Conferindo o local' : !c.foto ? 'Falta a foto do local' : c.fora && !l.avulso ? 'Abrir com o aviso' : 'Abrir a vistoria'}</span>
          <span className="au-bola"><Ic n="seta" t={20} w={2.2} /></span>
        </button>
      </div>
    </>
  )
}

// ===================================================================== 2 · Cockpit
function TopoCk({ p, titulo, x, gps, ajuda }: { p: { pasta: Pasta; voltar: () => void }; titulo: string; x: 'fechar' | 'voltar'; gps?: number; ajuda?: ChaveAjuda }) {
  return (
    <header className="ck-vtopo">
      <button type="button" className="ck-icbt toque" aria-label={x === 'fechar' ? 'Fechar' : 'Voltar'} onClick={p.voltar}><Ic n={x} t={20} w={2} /></button>
      <span className="nv-col nv-cresce"><small className="nv-mono"><i aria-hidden="true" />{p.pasta.sigla} · {p.pasta.nome}</small><b>{titulo}{ajuda && <Ajuda chave={ajuda} />}</b></span>
      {gps != null && <span className="ck-hud nv-mono" aria-label={`GPS com precisão de ${gps} metros`}><i className="on" />GPS <b>{gps}M</b></span>}
    </header>
  )
}
function PassosCk({ n }: { n: number }) {
  return (
    <ol className="ck-passos nv-mono" aria-label={`Etapa ${n} de 3`}>
      {['Tipo', 'Local', 'Chegada'].map((t, i) => (
        <Fragment key={t}>
          {i > 0 && <Ic n="direita" t={13} />}
          <li className={i + 1 < n ? 'feito' : i + 1 === n ? 'agora' : ''} aria-current={i + 1 === n ? 'step' : undefined}>{i + 1 < n ? <><Ic n="ok" t={12} w={2.8} />{t}</> : `0${i + 1} ${t}`}</li>
        </Fragment>
      ))}
    </ol>
  )
}

function FluxoCk(p: PropsNovo) {
  const { pasta, passo, modo, local } = p
  const gr = useGrupos(pasta.sigla, modo, pasta.liberadas)
  const hero = destaqueDe(gr, p.sugerido)
  const resto = gr.g.proprios.filter((m) => m !== hero)
  // a ordem que aparece na tela é a dos atalhos 1 a 9
  const ordem = useMemo(() => [hero, ...resto, ...(gr.mais ? gr.g.gerais : [])].filter(Boolean), [hero, resto.length, gr.mais])
  const total = ordem.length + 2
  const n = passo === 'modo' ? 1 : passo === 'local' ? 2 : 3
  const [gps, setGps] = useState<number | undefined>()
  useEffect(() => {
    if (passo !== 'modo') return
    const f = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === 'INPUT') return
      const k = Number(e.key)
      if (!k) return
      const m = k <= ordem.length ? ordem[k - 1] : k === ordem.length + 1 ? 'mais' : k === ordem.length + 2 ? gr.g.branco : null
      if (!m) return
      e.preventDefault()
      if (m === 'mais') gr.alternar()
      else if (m.id === 'sanitaria') gr.alternarVisa()
      else p.escolherModo(m.id)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [passo, ordem, gr.mais])
  const linha = (m: typeof hero, i: number) => {
    const visa = m.id === 'sanitaria', destaque = i === 0
    return (
      <Fragment key={m.id}>
        <button type="button" role={visa ? undefined : 'radio'} aria-checked={visa ? undefined : modo === m.id} aria-expanded={visa ? gr.visa : undefined} aria-keyshortcuts={String(i + 1)}
          className={(destaque ? 'ck-pn glow cant ck-tipo-hero' : 'ck-tipo') + ' toque' + (gr.marcado(m.id) ? ' on' : '') + (gr.g.gerais.includes(m) ? ' geral' : '')}
          style={{ '--m': m.cor, animationDelay: `${i * 35}ms` } as CSSProperties} onClick={() => (visa ? gr.alternarVisa() : p.escolherModo(m.id))}>
          <span className="ck-num nv-mono">{i + 1}</span>
          {!destaque && <span className="ck-tipo-ic"><Ic n={m.icone} t={20} w={1.9} /></span>}
          <span className="nv-col nv-cresce"><b>{m.nome}</b>{destaque && <small className="nv-mono">{qtosCurto(m.id, m.blocos, pasta.sigla)}{p.sugerido === m.id ? ' · mais usado' : ''}</small>}</span>
          {!destaque && <small className="nv-mono ck-tipo-q">{qtosCurto(m.id, m.blocos, pasta.sigla)}</small>}
          {destaque ? <span className="ck-seta" aria-hidden="true"><Ic n="seta" t={22} w={2.2} /></span> : <Ic n={visa ? 'baixo' : 'direita'} t={18} />}
        </button>
        {visa && gr.visa && <VisaNova gr={gr} modo={modo} escolher={p.escolherModo} cls="ck" />}
      </Fragment>
    )
  }
  return (
    <div className="ck-v">
      <div className="ck-grade" aria-hidden="true" />
      <TopoCk p={p} titulo={passo === 'modo' ? 'Nova vistoria' : passo === 'local' ? tituloLocal(textosDo(modo)) : 'Chegada'} x={passo === 'modo' ? 'fechar' : 'voltar'} gps={passo === 'chegada' ? gps : undefined} ajuda={passo === 'local' ? 'locais' : passo === 'chegada' ? 'chegada' : undefined} />
      {passo === 'modo' ? p.abas : <PassosCk n={n} />}
      <main className="ck-vcorpo" key={passo}>
        {passo === 'modo' && <>
          <p className="ck-sec nv-mono"><span>Escolha o tipo · {total}<Ajuda chave="tipo-visita" /></span><span>Atalho 1–{Math.min(9, total)}</span></p>
          <div className="ck-tipos" role="radiogroup" aria-label="Tipo de visita">
            {ordem.slice(0, 1 + resto.length).map(linha)}
            {gr.g.gerais.length > 0 && <button type="button" className={'ck-tipo toque' + (gr.mais ? ' aberto' : '')} aria-expanded={gr.mais} onClick={gr.alternar} aria-keyshortcuts={String(ordem.length + 1)}>
              <span className="ck-num nv-mono">{ordem.length + 1}</span>
              <span className="ck-tipo-ic"><Ic n="fabrica" t={20} w={1.9} /></span>
              <span className="nv-col nv-cresce"><b>Qualquer secretaria</b>{gr.mais && <small>{gr.nomes}</small>}</span>
              <small className="nv-mono ck-tipo-q">{gr.mais ? 'recolher' : `+${gr.g.gerais.length}`}</small>
              <Ic n="baixo" t={18} />
            </button>}
            {gr.mais && ordem.slice(1 + resto.length).map((m, i) => linha(m, 1 + resto.length + i))}
            {gr.g.branco && <button type="button" role="radio" aria-checked={modo === gr.g.branco!.id} className={'ck-tipo toque' + (modo === gr.g.branco!.id ? ' on' : '')} onClick={() => p.escolherModo(gr.g.branco!.id)} aria-keyshortcuts={String(ordem.length + 2)}>
              <span className="ck-num nv-mono">{ordem.length + 2}</span>
              <span className="ck-tipo-ic"><Ic n="lapis" t={20} w={1.9} /></span>
              <span className="nv-col nv-cresce"><b>Em branco</b></span>
              <small className="nv-mono ck-tipo-q">livre</small><Ic n="direita" t={18} />
            </button>}
          </div>
        </>}
        {passo === 'local' && <ListaCk p={p} />}
        {passo === 'chegada' && local && modo && <ChegadaCk key={local.id} l={local} p={p} gps={setGps} />}
      </main>
    </div>
  )
}

function ListaCk({ p }: { p: PropsNovo }) {
  const lista = useLista(p.dados)
  const tx = textosDo(p.modo)
  const [dossie, setDossie] = useState<Local | null>(null)
  useEsc(() => setDossie(null), Boolean(dossie))
  const abrir = (l: Local) => { tocar(); if (l.avulso) p.escolherLocal(l); else setDossie(l) }
  if (p.dados.carregando) return <Esqueleto />
  if (p.dados.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler os locais agora. {p.dados.erro}</p>
  return (
    <>
      <Busca lista={lista} cls="ck-busca" rotulo={tx.alvo === 'estabelecimento' ? 'Nome, CNPJ ou bairro' : tx.busca} mic="Falar" />
      <Chips lista={lista} regioes={p.dados.regioes} classe="ck-fchips" />
      {lista.erroPerto && <p className="ck-nota">{lista.erroPerto}</p>}
      {lista.avulso && !lista.busca && (
        <button type="button" className="ck-avulso toque" onClick={() => abrir(lista.avulso!)}>
          <span className="ck-avulso-ic"><Ic n="pin" t={19} w={1.9} /></span>
          <span className="nv-col nv-cresce"><b>{tx.avulso}</b><small className="nv-mono">{tx.avulsoSub}</small></span><Ic n="direita" t={18} />
        </button>
      )}
      <Cadastrar busca={lista.busca} p={p} classe="ck-novo" />
      <p className="ck-sec nv-mono" aria-live="polite"><span>{lista.resto.length === lista.total ? lista.total : `${lista.resto.length}/${lista.total}`} {tx.coisas} · {lista.perto ? 'por distância' : 'por nome'}</span><span>{lista.perto ? 'Dist · estado' : 'Estado'}</span></p>
      <ul className="ck-locais">
        {lista.resto.map((l, i) => {
          const u = ultima(l), d = lista.distDe(l), r = reincidencia(l) >= 2
          const [num, un] = d != null ? textoDistancia(d).split(' ') : ['', '']
          return (
            <li key={l.id} style={{ animationDelay: `${Math.min(i, 12) * 26}ms` }}>
              <button type="button" className={'ck-local toque' + (dossie?.id === l.id ? ' on' : '')} onClick={() => abrir(l)}>
                <span className="ck-local-d nv-mono">{d != null ? <><b>{num}</b>{un}</> : <b className="ck-local-tp">{l.tipo.slice(0, 4)}</b>}</span>
                <span className="nv-col nv-cresce"><b>{l.nome}</b><small className="nv-mono">{[l.tipo, l.regiao, l.codigo].filter(Boolean).join(' · ')}</small></span>
                <span className="ck-local-fim nv-mono">
                  <span className={'ck-st ' + tomNota(u?.nota)}><i aria-hidden="true" />{u ? u.nota : 'Nunca'}</span>
                  {l.rascunho ? <em className="ck-tag ok">Rascunho</em> : r && <em className="ck-tag bad">Reincidente</em>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {!lista.resto.length && <p className="nv-v-vazio">{vazioTxt(tx, lista)}</p>}
      {dossie && <DossieCk l={dossie} dist={lista.distDe(dossie)} p={p} fechar={() => setDossie(null)} />}
    </>
  )
}

function DossieCk({ l, dist, p, fechar }: { l: Local; dist: number | null; p: PropsNovo; fechar: () => void }) {
  const u = ultima(l), r = reincidencia(l)
  const verHist = () => { const h = document.getElementById('nv-dossie-hist'); h?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); h?.focus({ preventScroll: true }) }
  const rasc = l.rascunho || acharColeta(p.pasta.orgao, l.id)
  const iniciar = () => { fechar(); p.escolherLocal(l) }
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); iniciar() } }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [l.id])
  return (
    <div className="ck-dossie" role="dialog" aria-modal="true" aria-label={`Dossiê de ${l.nome}`}>
      <div className="ck-grade" aria-hidden="true" />
      <header className="ck-vtopo">
        <button type="button" className="ck-icbt toque" aria-label="Fechar o dossiê" onClick={fechar}><Ic n="voltar" t={20} w={2} /></button>
        <span className="nv-col nv-cresce"><small className="nv-mono"><i aria-hidden="true" />{p.pasta.sigla} · {p.pasta.nome}</small><b>Dossiê do local<Ajuda chave="ficha-local" /></b></span>
      </header>
      <section className="ck-pn glow cant ck-dossie-pn">
        <div className="ck-dossie-mapa" aria-hidden="true">
          <svg viewBox="0 0 340 130" preserveAspectRatio="xMidYMid slice"><path d="M-10 92 C80 70,150 110,230 80 S310 50,350 60" className="rua" /><path d="M120 -10 L150 140" className="rua fina" /><path d="M250 -10 L228 140" className="rua fina" /><circle cx="170" cy="68" r="34" className="raio" /><circle cx="170" cy="68" r="18" className="raio2" /><circle cx="170" cy="68" r="7" className="ponto" /></svg>
          {l.referencia && <small className="nv-mono">{l.referencia.lat.toFixed(4)} · {l.referencia.lng.toFixed(4)}</small>}
          <em className={'ck-tag ' + tomNota(u?.nota)}>{u ? `${u.nota} · há ${dias(u.data)} ${dias(u.data) === 1 ? 'dia' : 'dias'}` : 'Nunca'}</em>
        </div>
        <div className="ck-dossie-corpo">
          <small className="nv-mono ck-lbl">{[l.tipo, l.regiao].filter(Boolean).join(' · ')}</small>
          <h2>{l.nome}</h2>
          <dl className="ck-info">
            {l.codigo && <div><dt className="nv-mono">Código</dt><dd className="nv-mono">{l.codigo}</dd></div>}
            <div><dt className="nv-mono">Distância</dt><dd className="nv-mono">{dist != null ? textoDistancia(dist) : '—'}</dd></div>
            {l.horario && <div><dt className="nv-mono">Funciona</dt><dd className="nv-mono">{l.horario}</dd></div>}
            {l.responsavel && <div><dt className="nv-mono">Responsável</dt><dd>{l.responsavel}</dd></div>}
          </dl>
          <p className="ck-end"><Ic n="pin" t={16} />{enderecoCadastro(l.unidade)}</p>
        </div>
      </section>
      <div className="ck-dossie-num nv-mono">
        <Toque rotulo={`${l.historico.length} ${l.historico.length === 1 ? 'visita' : 'visitas'}. Ver as últimas`} ir={verHist}><b>{l.historico.length}</b>visitas</Toque>
        <Toque rotulo={`${r} ${r === 1 ? 'vez' : 'vezes'} péssimo em 90 dias. Ver as últimas visitas`} ir={verHist}><b className={r >= 2 ? 'bad' : ''}>{r}</b>péssimo em 90 dias</Toque>
        {l.rascunho && <Toque rotulo={`Rascunho com ${l.rascunho.feitos} de ${l.rascunho.total}. Retomar`} ir={() => p.retomarLocal(l)}><b className="ok">{l.rascunho.feitos}/{l.rascunho.total}</b>rascunho</Toque>}
      </div>
      <p className="ck-sec nv-mono" id="nv-dossie-hist" tabIndex={-1}><span>Últimas visitas</span></p>
      <Historico l={l} cls="ck" />
      <div className="ck-rodape">
        {rasc && <button type="button" className="ck-bt ghost toque" onClick={() => p.retomarLocal(l)}>Retomar o rascunho</button>}
        <button type="button" className="ck-bt lime grande toque" onClick={iniciar}><Ic n="alvo" t={20} w={2} />Iniciar a chegada<kbd aria-hidden="true">↵</kbd></button>
      </div>
    </div>
  )
}

function ChegadaCk({ l, p, gps }: { l: Local; p: PropsNovo; gps: (n: number | undefined) => void }) {
  const c = useChegada(l)
  const entrada = useRef<HTMLInputElement>(null)
  useEffect(() => { gps(c.gps ? Math.round(c.gps.precisao) : undefined) }, [c.gps])
  const dentro = c.gps && (l.avulso || c.noLocal)
  return (
    <>
      <Radar c={c} avulso={l.avulso} />
      <div className="ck-kpis3">
        <span className="ck-pn"><small className="nv-mono">Dist</small><b className="nv-mono">{l.avulso ? '—' : c.distTxt || '—'}</b></span>
        <span className="ck-pn"><small className="nv-mono">Precisão</small><b className="nv-mono">{c.gps ? `±${Math.round(c.gps.precisao)} m` : '—'}</b></span>
        <span className="ck-pn"><small className="nv-mono">Raio</small><b className={'nv-mono ' + (!c.gps ? '' : dentro ? 'ok' : 'warn')}>{!c.gps ? (c.buscando ? 'Buscando' : 'Sem GPS') : l.avulso ? 'Livre' : c.conferindo ? 'Buscando' : dentro ? 'Dentro' : c.fora ? 'Fora' : '—'}</b></span>
      </div>
      <p className="ck-aqui nv-mono">{c.endAqui ?? textoGps(c, l.avulso)}</p>
      <FotoBloco c={c} cls="ck" entrada={entrada} />
      <Avisos c={c} avulso={l.avulso} classe="ck-aviso" />
      <div className="ck-rodape">
        <Deslizar rotulo={c.pronto ? (c.fora && !l.avulso ? 'Deslize para abrir com aviso' : 'Deslize para abrir') : !c.gps ? 'Esperando o GPS' : c.conferindo ? 'Conferindo o local' : 'Falta a foto do local'} ativo={c.pronto} ok={() => p.abrir(c.dados())} />
      </div>
    </>
  )
}

// ===================================================================== 3 · Marca
function TopoMc({ p, titulo, x, ajuda }: { p: PropsNovo; titulo: string; x: 'fechar' | 'voltar'; ajuda?: ChaveAjuda }) {
  return (
    <header className="mc-vtopo">
      <button type="button" className="mc-ib toque" aria-label={x === 'fechar' ? 'Fechar' : 'Voltar'} onClick={p.voltar}><Ic n={x} t={20} w={2} /></button>
      <span className="nv-col nv-cresce"><small>{p.pasta.sigla} · {p.pasta.nome}</small><b>{titulo}{ajuda && <Ajuda chave={ajuda} />}</b></span>
      <span className="mc-av" aria-hidden="true">{iniciais(p.usuario)}</span>
    </header>
  )
}
function Assistente({ children }: { children: ReactNode }) {
  return <div className="mc-assist"><span className="mc-assist-ic" aria-hidden="true"><Ic n="brilho" t={20} w={1.9} /></span><p aria-live="polite">{children}</p></div>
}

function FluxoMc(p: PropsNovo) {
  const { pasta, passo, modo, local } = p
  const gr = useGrupos(pasta.sigla, modo, pasta.liberadas)
  const hero = destaqueDe(gr, p.sugerido)
  const outros = gr.g.proprios.filter((m) => m !== hero)
  const tile = (m: typeof hero, i: number) => {
    const visa = m.id === 'sanitaria'
    return (
      <button key={m.id} type="button" role={visa ? undefined : 'radio'} aria-checked={visa ? undefined : modo === m.id} aria-expanded={visa ? gr.visa : undefined}
        className={'mc-tipo toque' + (gr.marcado(m.id) ? ' on' : '') + (visa && gr.visa ? ' aberto' : '')}
        style={{ '--m': m.cor, animationDelay: `${80 + i * 40}ms` } as CSSProperties} onClick={() => (visa ? gr.alternarVisa() : p.escolherModo(m.id))}>
        <span className="mc-tipo-ic"><Ic n={m.icone} t={19} w={2} /></span>
        <b>{m.curto}</b><small>{qtosCurto(m.id, m.blocos, pasta.sigla)}</small>
      </button>
    )
  }
  return (
    <div className={'mc-v mc-v-' + passo}>
      <div className="mc-vcab">
        <TopoMc p={p} titulo={passo === 'chegada' ? 'Chegada' : 'Nova vistoria'} x={passo === 'modo' ? 'fechar' : 'voltar'} ajuda={passo === 'modo' ? 'tipo-visita' : passo === 'local' ? 'locais' : 'chegada'} />
        {passo === 'modo' ? p.abas : <Etapas cls="mc" passo={passo} modo={modo} local={local} sigla={pasta.sigla} />}
        {passo === 'modo' && <Assistente>Que visita você vai fazer na <b>{pasta.sigla}</b> hoje?</Assistente>}
      </div>
      <main className="mc-vcorpo" key={passo}>
        {passo === 'modo' && <div role="radiogroup" aria-label="Tipo de visita">
          {hero && (
            <button type="button" role="radio" aria-checked={modo === hero.id} className={'mc-hero-tipo toque' + (modo === hero.id ? ' on' : '')} onClick={() => p.escolherModo(hero.id)}>
              <span className="mc-hero-ic"><Ic n={hero.icone} t={24} w={2} /></span>
              <span className="nv-col nv-cresce"><b>{hero.curto}</b><small>{hero.sub} · {qtosCurto(hero.id, hero.blocos, pasta.sigla)}</small></span>
              {p.sugerido === hero.id && <em><Ic n="estrela" t={13} w={2.4} />Mais usada</em>}
            </button>
          )}
          <div className="mc-tipos">{outros.map(tile)}</div>
          {gr.visa && <VisaNova gr={gr} modo={modo} escolher={p.escolherModo} cls="mc" />}
          <div className="mc-tipos-pe">
            {gr.g.gerais.length > 0 && <button type="button" className={'mc-pilula toque' + (gr.mais ? ' aberto' : '')} aria-expanded={gr.mais} onClick={gr.alternar}><Ic n="fabrica" t={17} />Outra secretaria · {gr.mais ? 'recolher' : `+${gr.g.gerais.length}`}</button>}
            {gr.g.branco && <button type="button" role="radio" aria-checked={modo === gr.g.branco!.id} className={'mc-pilula toque' + (modo === gr.g.branco!.id ? ' on' : '')} onClick={() => p.escolherModo(gr.g.branco!.id)}><Ic n="lapis" t={17} />Em branco</button>}
          </div>
          {gr.mais && <div className="mc-tipos">{gr.g.gerais.map(tile)}</div>}
        </div>}
        {passo === 'local' && <ListaMc p={p} />}
        {passo === 'chegada' && local && modo && <ChegadaMc key={local.id} l={local} p={p} />}
      </main>
    </div>
  )
}

function ListaMc({ p }: { p: PropsNovo }) {
  const lista = useLista(p.dados)
  const tx = textosDo(p.modo)
  const [todos, setTodos] = useState(false)
  const sug = useMemo(() => sugeridos(p.dados.locais), [p.dados.locais])
  // sem "perto de mim" nem filtro, vale a ordem dos sugeridos para hoje; com eles, a ordem da lista
  const ordem = useMemo(() => {
    if (lista.perto) return lista.resto
    const peso = new Map(sug.map((s, i) => [s.local.id, i]))
    return [...lista.resto].sort((a, b) => (peso.get(a.id) ?? 999) - (peso.get(b.id) ?? 999))
  }, [lista.resto, lista.perto, sug])
  if (p.dados.carregando) return <Esqueleto />
  if (p.dados.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler os locais agora. {p.dados.erro}</p>
  const [prim, ...resto] = ordem
  const dPrim = prim ? lista.distDe(prim) : null
  const motivo = prim && sug.find((s) => s.local.id === prim.id)?.motivo
  return (
    <>
      <div className="mc-vcab-mais">
        <Assistente>
          {!prim ? <>Não achei {tx.coisas} com esse filtro.</>
            : lista.perto && dPrim != null ? <>{tituloLocal(tx)} O mais perto de você é o <b>{prim.nome.split(' (')[0]}</b>, a {textoDistancia(dPrim)}.</>
              : <>{tituloLocal(tx)} Sugiro o <b>{prim.nome.split(' (')[0]}</b>{motivo ? `: ${motivo.toLowerCase()}` : ''}.</>}
        </Assistente>
        <Busca lista={lista} cls="mc-busca" rotulo={tx.alvo === 'estabelecimento' ? 'Diga ou digite o nome ou CNPJ' : 'Diga ou digite o local'} aoFocar={() => setTodos(true)} />
      </div>
      <Chips lista={lista} regioes={p.dados.regioes} classe="mc-fchips" />
      {lista.erroPerto && <p className="mc-nota">{lista.erroPerto}</p>}
      {prim && (
        <button type="button" className="mc-perto toque" onClick={() => p.escolherLocal(prim)}>
          <em><Ic n={lista.perto ? 'alvo' : 'brilho'} t={13} w={2.4} />{lista.perto && dPrim != null ? `Mais perto · ${textoDistancia(dPrim)}` : 'Sugerido para hoje'}</em>
          <b>{prim.nome}</b>
          <small>{[prim.regiao, prim.codigo, statusDe(prim)].filter(Boolean).join(' · ')}</small>
          <span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} w={2.4} /></span>
        </button>
      )}
      {resto.length > 0 && (
        <ul className="mc-card mc-locais">
          {resto.slice(0, 4).map((l) => <LinhaLocalMc key={l.id} l={l} d={lista.distDe(l)} escolher={p.escolherLocal} />)}
        </ul>
      )}
      <div className="mc-links">
        {lista.total > 5 && <button type="button" className="mc-link toque" onClick={() => { tocar(); setTodos(true) }}><Ic n="lista" t={17} />Ver todos os {lista.total} {tx.coisas}</button>}
        {lista.avulso && <button type="button" className="mc-link toque" onClick={() => p.escolherLocal(lista.avulso!)}><Ic n="pin" t={17} />{tx.alvo === 'unidade' ? 'Registrar ponto avulso' : tx.avulso}</button>}
      </div>
      {todos && <TodosMc p={p} lista={lista} fechar={() => setTodos(false)} />}
    </>
  )
}

function LinhaLocalMc({ l, d, escolher, pilula }: { l: Local; d: number | null; escolher: (l: Local) => void; pilula?: boolean }) {
  const u = ultima(l), r = reincidencia(l) >= 2
  const [num, un] = d != null ? textoDistancia(d).split(' ') : ['', '']
  return (
    <li>
      <button type="button" className="mc-local toque" onClick={() => escolher(l)}>
        {pilula
          ? <span className={'mc-local-tp ' + tomNota(u?.nota)}><b>{l.tipo.slice(0, 4)}</b>{d != null && <small>{textoDistancia(d)}</small>}</span>
          : <span className="mc-local-d">{d != null ? <><b>{num}</b><small>{un}</small></> : <b className="tp">{l.tipo.slice(0, 4)}</b>}</span>}
        <span className="nv-col nv-cresce"><b>{l.nome}</b><small>{[l.regiao, pilula ? l.codigo : u ? u.nota : 'Nunca vistoriado'].filter(Boolean).join(' · ')}</small></span>
        {pilula
          ? <span className="mc-local-fim"><em className={'mc-st ' + tomNota(u?.nota)}>{u ? u.nota : 'Nunca'}</em>{u && <small>{haQuanto(u.data)}</small>}</span>
          : l.rascunho ? <em className="mc-st bom">Rascunho</em> : r ? <em className="mc-st pessimo">Reincidente</em> : <i className={'mc-ponto ' + tomNota(u?.nota)} aria-label={u ? u.nota : 'Nunca vistoriado'} />}
      </button>
    </li>
  )
}

function TodosMc({ p, lista, fechar }: { p: PropsNovo; lista: Lista; fechar: () => void }) {
  const tx = textosDo(p.modo)
  const [tom, setTom] = useState('')
  const campo = useRef<HTMLDivElement>(null)
  useEsc(fechar)
  useEffect(() => { campo.current?.querySelector('input')?.focus() }, [])
  const contar = (t: string) => lista.resto.filter((l) => tomNota(ultima(l)?.nota) === t).length
  const filtros: [string, string][] = [['', `Todas · ${lista.resto.length}`], ['pessimo', `Péssimos · ${contar('pessimo')}`], ['nunca', `Nunca · ${contar('nunca')}`], ['regular', `Regulares · ${contar('regular')}`], ['bom', `Bons · ${contar('bom')}`]]
  const vis = tom ? lista.resto.filter((l) => tomNota(ultima(l)?.nota) === tom) : lista.resto
  const escolher = (l: Local) => { fechar(); p.escolherLocal(l) }
  return (
    <div className="mc-veu" onClick={fechar}>
      <section className="mc-folha mc-todos" role="dialog" aria-modal="true" aria-label={tx.alvo === 'estabelecimento' ? 'Estabelecimentos' : 'Todos os locais'} onClick={(e) => e.stopPropagation()}>
        <i className="mc-alca" aria-hidden="true" />
        <header><h2>{tx.alvo === 'estabelecimento' ? 'Estabelecimentos' : `Todos os ${lista.total} locais`}</h2><button type="button" className="mc-ib cl toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} w={2} /></button></header>
        <div ref={campo}><Busca lista={lista} cls="mc-busca cl" rotulo={tx.alvo === 'estabelecimento' ? 'Nome, CNPJ ou bairro' : 'Local, código ou bairro'} /></div>
        <Cadastrar busca={lista.busca} p={{ ...p, escolherLocal: escolher }} classe="mc-novo" />
        <div className="mc-fchips" role="toolbar" aria-label="Filtrar pela última nota">
          {filtros.filter(([t], i) => i === 0 || contar(t) > 0).map(([t, r]) => <button key={t} type="button" className={'toque' + (tom === t ? ' on' : '')} aria-pressed={tom === t} onClick={() => { tocar(); setTom(t) }}>{r}</button>)}
        </div>
        <ul className="mc-locais mc-locais-todos">{vis.map((l) => <LinhaLocalMc key={l.id} l={l} d={lista.distDe(l)} escolher={escolher} pilula />)}</ul>
        {!vis.length && <p className="nv-v-vazio">{vazioTxt(tx, lista)}</p>}
      </section>
    </div>
  )
}

function ChegadaMc({ l, p }: { l: Local; p: PropsNovo }) {
  const c = useChegada(l)
  const entrada = useRef<HTMLInputElement>(null)
  const dentro = Boolean(c.gps) && (l.avulso || c.noLocal)
  const R = 26, C = 2 * Math.PI * R
  const fr = !c.gps ? 0.25 : l.avulso ? 1 : c.dist == null ? 0.25 : Math.max(0.08, 1 - Math.min(1, c.dist / c.limite))
  return (
    <>
      <FotoBloco c={c} cls="mc" entrada={entrada}>
        <span className="mc-foto-tx"><b>{l.avulso && l.nome === 'Ponto avulso' ? 'Ponto avulso' : l.nome.split(' (')[0]}</b><small>{c.foto?.endereco ?? enderecoCadastro(l.unidade)}{c.foto ? ` · ${new Date(c.foto.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hhmm(c.foto.em)}` : ''}</small></span>
      </FotoBloco>
      <section className={'mc-card mc-gps ' + (!c.gps || c.conferindo ? 'busca' : dentro ? 'ok' : 'fora')}>
        <span className="mc-gps-anel" aria-hidden="true">
          <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r={R} className="tri" /><circle cx="32" cy="32" r={R} className="val" strokeDasharray={`${C * fr} ${C}`} transform="rotate(-90 32 32)" /></svg>
          {c.gps ? <Ic n="alvo" t={22} w={2} /> : <span className="nv-gira" />}
        </span>
        <span className="nv-col nv-cresce">
          <b>{!c.gps ? (c.buscando ? 'Procurando o GPS…' : 'GPS desligado') : l.avulso ? 'Posição registrada' : c.conferindo ? 'Conferindo o endereço do local…' : dentro ? 'Você está no local' : c.fora ? 'Você está fora do local' : 'Não deu para conferir o local'}</b>
          <small>{!c.gps ? 'Fique ao ar livre por alguns segundos' : l.avulso ? `Precisão de ${Math.round(c.gps.precisao)} m` : `${c.distTxt || '—'} do ponto · raio de ${c.limite} m · precisão de ${Math.round(c.gps.precisao)} m`}</small>
          <span className="mc-gps-chips"><em className={dentro ? 'ok' : ''}><Ic n={dentro ? 'ok' : 'relogio'} t={12} w={3} />GPS</em><em className={c.foto ? 'ok' : ''}><Ic n={c.foto ? 'ok' : 'relogio'} t={12} w={3} />Fachada</em></span>
        </span>
      </section>
      {c.gps && c.endAqui && <p className="mc-aqui"><Ic n="pin" t={15} />Você está em {c.endAqui}</p>}
      <Avisos c={c} avulso={l.avulso} classe="mc-aviso" />
      <div className="mc-rodape">
        <button type="button" className="mc-bt ouro toque" disabled={!c.pronto} onClick={() => p.abrir(c.dados())}>
          <span>{!c.gps ? 'Esperando o GPS' : c.conferindo ? 'Conferindo o local' : !c.foto ? 'Tire a foto da fachada' : c.fora && !l.avulso ? 'Abrir com o aviso' : 'Abrir a vistoria'}</span>
          <span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} w={2.4} /></span>
        </button>
      </div>
    </>
  )
}

// ===================================================================== depois da chegada
export function ProntoNovo({ linha, pasta, local, modo, d, fechar, comecar, usuario }: {
  linha: Linha; pasta: Pasta; local: Local; modo: ModoId; d: DadosChegada; fechar: () => void; comecar: () => void; usuario?: Usuario
}) {
  const url = useMemo(() => URL.createObjectURL(d.arquivo), [d.arquivo])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const m = modoDe(modo)
  const itens = itensDoModo(modo, pasta.sigla)
  const hora = hhmm(d.em)
  const nome = nomeDoLocal(local, pasta.sigla)
  const curto = nome.split(' (')[0]
  const cls = clsDa(linha)
  const titulo = d.fora ? 'Chegada registrada fora do local' : 'Chegada confirmada'
  const gpsTx = `${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}`
  const distTx = d.distancia_m != null ? `${textoDistancia(d.distancia_m)} do local` : null
  const fonte = roteiroDe(modo) ? <p className={cls + '-fonte'}>Roteiro conferido em: {roteiroDe(modo)!.fonte}.</p> : null
  const guarda = <p className={cls + '-guarda'}>Tudo da coleta fica guardado neste aparelho enquanto você trabalha. {DEMO ? 'Prévia com dados de exemplo.' : 'E vai também para a nuvem da secretaria.'}</p>
  const rotuloIr = modo === 'livre' ? 'Montar a vistoria' : 'Começar a coleta'
  const naColeta = modo === 'livre' ? 'Na coleta: você monta' : `Na coleta · ${itens.length} ${m.blocos.split(' ')[0]}`
  useEffect(() => {
    if (linha !== 2) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); comecar() } }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [linha])

  if (cls === 'ck') {
    const t = new Date(d.em)
    const s = (n: number) => new Date(t.getTime() + n * 1000).toLocaleTimeString('pt-BR')
    return (
      <main className="ck-v ck-pronto">
        <div className="ck-grade" aria-hidden="true" />
        <span className={'ck-hex' + (d.fora ? ' fora' : '')} aria-hidden="true"><svg viewBox="0 0 100 110"><path d="M50 4 94 29v52L50 106 6 81V29z" /></svg><Ic n={d.fora ? 'alerta' : 'ok'} t={38} w={2.4} /></span>
        <p className="ck-lbl nv-mono">{titulo}<Ajuda chave="pronto" /></p>
        <h1>{curto}</h1>
        <p className="ck-pronto-sub nv-mono">{m.nome} · {dataCurta(t.toISOString())} {hora}</p>
        <ol className="ck-pn ck-log nv-mono">
          <li><time>{s(0)}</time><Ic n={d.fora ? 'alerta' : 'ok'} t={13} w={2.6} /><span>{d.fora ? 'GPS fora do raio' : 'GPS no raio'}{distTx ? ` · ${textoDistancia(d.distancia_m!)}` : ''} · ±{d.precisao ?? '?'} m</span></li>
          <li><time>{s(3)}</time><Ic n="ok" t={13} w={2.6} /><span>Fachada carimbada · data, hora, coordenadas</span></li>
          <li><time>{s(3)}</time><Ic n="ok" t={13} w={2.6} /><span>{gpsTx}{d.endereco ? ` · ${d.endereco}` : ''}</span></li>
          <li className="prox"><time>{s(4)}</time><Ic n="direita" t={13} w={2.6} /><span>{modo === 'livre' ? 'Você monta os assuntos na coleta' : `${itens.length} ${m.blocos.split(' ')[0]} prontos para a coleta`}</span></li>
        </ol>
        <img className="ck-pronto-foto" src={url} alt="Foto do local com o carimbo" />
        {modo !== 'livre' && <>
          <p className="ck-sec nv-mono"><span>Fila da coleta</span></p>
          <ol className="ck-fila nv-mono">{itens.map((x, i) => <li key={x}><b>{i + 1}</b><small>{x.split(/[ /]/)[0]}</small></li>)}</ol>
        </>}
        {fonte}{guarda}
        <div className="ck-rodape ck-rodape-2">
          <button type="button" className="ck-icbt grande toque" aria-label="Voltar ao início" onClick={fechar}><Ic n="casa" t={20} w={2} /></button>
          <button type="button" className="ck-bt lime grande toque" onClick={comecar}>{rotuloIr}<kbd aria-hidden="true">↵</kbd></button>
        </div>
      </main>
    )
  }
  if (cls === 'mc') {
    const nomeU = primeiroNome(usuario)
    return (
      <main className="mc-v mc-pronto">
        <span className={'mc-pronto-ic' + (d.fora ? ' fora' : '')} aria-hidden="true"><i /><i /><span><Ic n={d.fora ? 'alerta' : 'ok'} t={32} w={2.6} /></span></span>
        <p className="mc-olho">{titulo}<Ajuda chave="pronto" /></p>
        <h1>{d.fora ? 'Chegada com aviso.' : `Tudo certo${nomeU ? `, ${nomeU}` : ''}.`}<br />Vamos começar?</h1>
        <p className="mc-pronto-sub">{[curto, hora, distTx, `precisão ${d.precisao ?? '?'} m`].filter(Boolean).join(' · ')}</p>
        <p className="mc-pronto-gps">{gpsTx}{d.endereco ? ` · ${d.endereco}` : ''}</p>
        <img className="mc-pronto-foto" src={url} alt="Foto do local com o carimbo" />
        {modo === 'livre'
          ? <p className="mc-pronto-livre">Na coleta você dá o nome, cria os assuntos e liga as ferramentas que vai usar. No fim vira relatório com a nota do time, como as outras.</p>
          : <>
            <p className="mc-pronto-cab"><b>{itens.length} {m.blocos.split(' ')[0]} na coleta</b><span>{m.nome}</span></p>
            <ol className="mc-pronto-itens">{itens.map((x, i) => <li key={x}><b>{i + 1}</b><span className="nv-cresce">{x}</span>{i === 0 && <em>Primeiro</em>}</li>)}</ol>
          </>}
        {fonte}{guarda}
        <div className="mc-pronto-pe">
          <button type="button" className="mc-bt ouro toque" onClick={comecar}><span>{rotuloIr}</span><span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} w={2.4} /></span></button>
          <button type="button" className="mc-bt linha toque" onClick={fechar}>Voltar ao início</button>
        </div>
      </main>
    )
  }
  return (
    <main className="au-v au-pronto">
      <div className="au-aurora" aria-hidden="true" />
      <span className={'au-pronto-ic' + (d.fora ? ' fora' : '')} aria-hidden="true"><span><span><Ic n={d.fora ? 'alerta' : 'ok'} t={30} w={3} /></span></span></span>
      <h1>{titulo}<Ajuda chave="pronto" /></h1>
      <p className="au-pronto-sub">{m.nome} · {nome}</p>
      <p className="au-pronto-chips">
        <span><Ic n="relogio" t={15} w={2} />{hora}</span>
        <span><Ic n="alvo" t={15} w={2} />±{d.precisao ?? '?'} m</span>
        {distTx && <span><Ic n="pin" t={15} w={2} />{distTx}</span>}
      </p>
      <figure className="au-card au-pronto-foto"><img src={url} alt="Foto do local com o carimbo" /><figcaption className="nv-mono">{gpsTx}{d.endereco ? ` · ${d.endereco}` : ''}</figcaption></figure>
      <p className="au-eyebrow2">{naColeta}</p>
      {modo === 'livre'
        ? <p className="au-pronto-livre">No próximo passo você dá o nome, cria os assuntos e liga as ferramentas que vai usar. No fim vira relatório com a nota do time, como as outras.</p>
        : <ol className="au-pronto-itens">{itens.map((x, i) => <li key={x}><b className="nv-mono">{String(i + 1).padStart(2, '0')}</b>{x}</li>)}</ol>}
      {fonte}{guarda}
      <div className="au-pronto-pe">
        <button type="button" className="au-btn escuro toque" onClick={comecar}><span>{rotuloIr}</span><span className="au-bola"><Ic n="seta" t={20} w={2.2} /></span></button>
        <button type="button" className="au-btn sec toque" onClick={fechar}>Voltar ao início</button>
      </div>
    </main>
  )
}

/** Cabeçalho da aba Ranking e histórico, no desenho de cada proposta. */
export function TopoPastaNovo({ linha, pasta, fechar, abas, usuario }: { linha: Linha; pasta: Pasta; fechar: () => void; abas: ReactNode; usuario?: Usuario }) {
  const p = { pasta, voltar: fechar }
  if (linha === 2) return <div className="ck ck-solto ck-vtopo-r"><TopoCk p={p} titulo="Ranking e histórico" x="fechar" />{abas}</div>
  if (linha === 3) return <div className="mc mc-solto"><div className="mc-vcab mc-vcab-r"><TopoMc p={{ pasta, voltar: fechar, usuario } as PropsNovo} titulo="Ranking e histórico" x="fechar" />{abas}</div></div>
  return <div className="au au-solto au-vtopo-r"><TopoAu p={p} titulo="Ranking e histórico" x="fechar" />{abas}</div>
}
