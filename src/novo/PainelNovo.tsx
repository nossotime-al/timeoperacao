import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Ic } from './icones'
import { BotaoAtualizar } from './Atualizar'
import { tocar, type Linha } from './linha'
import { modoDe } from './locais'
import { haQuanto } from './operacao'
import { porMes, type LinhaR, type Ocorrencia, type Visto } from './painel'
import { Menu, type Aba } from './InicioNovo'
import { Microfone } from './PastaNova'
import { Nota, Rosca, SIT, Tendencia, Vazio, chipsRegioes, descProb, nomeEscopo, plural, type KP } from './Painel'
import { Ajuda, ComAjuda } from './AjudaNova'
import { Agrupado, TrocaVer, useVer } from './Agrupar'
import { Alvo, Toque } from './Clicavel'

/*
 * Ranking, painel, histórico (Vistorias) e boletim nas três propostas aprovadas em 11/12.
 * Mesmos dados e funções do painel da etapa 5: panorama, quem pede ação, referência, o que mais aparece, histórico com busca,
 * boletim, relatório de cada visita e quem falta vistoriar. Muda só o desenho.
 *   Aurora (1): cartões de vidro, rosca, cartões de ação com etiquetas, boletim em azul
 *   Cockpit (2): números mono em painéis, mapa de calor dos locais, leaderboard com índice segmentado, registro de visitas
 *   Marca (3): cabeçalho na cor do cliente, rosca grande, cartões brancos, linha do tempo por semana, boletim dourado
 */

export type Vista = 'ranking' | 'painel' | 'vistorias'
type Filtro = '' | 'Péssima' | 'Regular' | 'Boa'
type P = { k: KP; vista: Vista }
const cls3 = (l: Linha) => (l === 2 ? 'ck' : l === 3 ? 'mc' : 'au')
const semanaCk = (iso: string) => { const d = new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''); return d.charAt(0).toUpperCase() + d.slice(1) }
const semana = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').toUpperCase()
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Corpo do painel em cada linha e, fora da pasta, o menu de baixo (Início, Vistorias, Painel, Mais). */
export function PainelNovo({ k, vista, mudarVista, irMais }: { k: KP; vista: Vista; mudarVista: (v: Vista) => void; irMais: () => void }) {
  const corpo = k.linha === 2 ? <Ck k={k} vista={vista} /> : k.linha === 3 ? <Mc k={k} vista={vista} /> : <Au k={k} vista={vista} />
  if (vista === 'ranking') return corpo
  const abas: Aba[] = [
    { ic: 'casa', t: 'Início', ir: k.voltar },
    { ic: 'lista', t: 'Vistorias', ir: () => { mudarVista('vistorias'); scrollTo({ top: 0 }) } },
    { ic: 'grafico', t: 'Painel', ir: () => { mudarVista('painel'); scrollTo({ top: 0 }) } },
    { ic: 'mais', t: 'Mais', ir: irMais },
  ]
  return <>{corpo}<Menu linha={k.linha} abas={abas} on={vista === 'vistorias' ? 1 : 2} /></>
}

// ---------------------------------------------------------------- peças comuns
function useHist(k: KP) {
  const [nota, setNota] = useState<Filtro>(k.pedido.nota)
  // um número tocado pede outra nota (dono 13/12)
  useEffect(() => { if (k.pedido.n) setNota(k.pedido.nota) }, [k.pedido.n])
  const vs = useMemo(() => (nota ? k.hist.filter((v) => v.nivel === nota) : k.hist), [k.hist, nota])
  const { ver, mudar } = useVer()
  return { nota, setNota: (n: Filtro) => { tocar(); setNota(n) }, vs, ver, mudarVer: mudar }
}
type Hist = ReturnType<typeof useHist>
/** Dentro da pasta, ou com uma secretaria só, o agrupamento começa no assunto. */
const soAssunto = (k: KP) => Boolean(k.orgao) || k.op.pastas.length <= 1
const Troca = ({ k, h, cls }: { k: KP; h: Hist; cls: string }) => <TrocaVer ver={h.ver} mudar={h.mudarVer} soAssunto={soAssunto(k)} cls={cls} />
/** Vistorias prontas: agrupadas (secretaria, assunto, unidade) ou por data, como a pessoa escolheu. */
function Prontas({ k, h, cls, lista, vazioCls }: { k: KP; h: Hist; cls: string; lista: (vs: Visto[]) => ReactNode; vazioCls: string }) {
  const vazio = <p className={vazioCls}>{h.nota && !k.busca ? 'Nenhuma visita com essa nota.' : nada(k)}</p>
  if (h.ver === 'data') return <>{!h.vs.length && vazio}{h.vs.length > 0 && lista(h.vs)}</>
  return <Agrupado vs={h.vs} pastas={k.op.pastas} cls={cls} soAssunto={soAssunto(k)} lista={lista} subir={k.subir} vazio={vazio} />
}
const FILTRO_DE = { Bom: 'Boa', Regular: 'Regular', 'Péssimo': 'Péssima' } as const
const FILTROS: [Filtro, string, string][] = [['', 'Todas', ''], ['Péssima', 'Péssimas', 'pessimo'], ['Regular', 'Regulares', 'regular'], ['Boa', 'Boas', 'bom']]

function FiltroNota({ h, cls }: { h: Hist; cls: string }) {
  return (
    <div className={cls + '-pchips'} role="radiogroup" aria-label="Nota">
      {FILTROS.map(([v, t, c]) => (
        <button key={t} type="button" role="radio" aria-checked={h.nota === v} className={'toque' + (h.nota === v ? ' on' : '')} onClick={() => h.setNota(v)}>
          {c && <i className={'nv-pn-ponto ' + c} aria-hidden="true" />}{t}
        </button>
      ))}
    </div>
  )
}
function Regioes({ k, cls }: { k: KP; cls: string }) {
  if (!k.b.regioes.length) return null
  return (
    <div className={cls + '-pchips'} role="radiogroup" aria-label="Região">
      {chipsRegioes(k).map(([v, t]) => (
        <button key={v || 'todas'} type="button" role="radio" aria-checked={k.regiao === v} className={'toque' + (k.regiao === v ? ' on' : '')} onClick={() => k.escolherRegiao(v)}>{t}</button>
      ))}
    </div>
  )
}
function BuscaP({ k, cls, ph = 'Local, nº, nota ou vistoriador' }: { k: KP; cls: string; ph?: string }) {
  return (
    <label className={cls + '-pbusca'}>
      <Ic n="busca" t={19} />
      <input type="search" value={k.busca} onChange={(e) => k.setBusca(e.target.value)} placeholder={ph} aria-label="Buscar nas vistorias" enterKeyHint="search" />
      {k.busca && <button type="button" className="nv-bx-limpa" aria-label="Limpar busca" onClick={() => { tocar(); k.setBusca('') }}><Ic n="fechar" t={16} /></button>}
      <Microfone ouvir={k.setBusca} cls={cls + '-pmic'} aria="Falar o que procura" />
    </label>
  )
}
/** Pasta: só aparece fora da pasta e com mais de uma. */
const BotaoPasta = ({ k, cls, rot = 'Pasta' }: { k: KP; cls: string; rot?: string }) =>
  !k.topo && k.op.pastas.length > 1
    ? <button type="button" className={cls + '-ppasta toque'} aria-haspopup="dialog" onClick={() => { tocar(); k.setFolha({ t: 'pastas' }) }}><Ic n="filtro" t={16} w={2.2} />{k.pasta ? k.pasta.sigla : rot}</button>
    : null
const abrirBoletim = (k: KP) => { tocar(); k.setFolha({ t: 'boletim' }) }
const abrirFaltam = (k: KP) => { if (!k.b.faltam.length) return; tocar(); k.setFolha({ t: 'faltam' }) }
const escopoNome = (k: KP) => k.regiao || 'Geral Maceió'
const escopoCurto = (k: KP) => escopoNome(k).toUpperCase()
const pctVist = (k: KP) => (k.b.locaisTotal ? Math.round((k.b.vistoriados / k.b.locaisTotal) * 100) : 0)
/** Quem aparece: em "pedem ação" só os regulares e péssimos; com "ver todos", o ranking inteiro. */
function useRank(k: KP) {
  const [todos, setTodos] = useState(false)
  const lista = todos ? k.b.linhas : k.b.criticas
  const resto = k.b.linhas.length - k.b.criticas.length
  return { todos, lista, resto, alternar: () => { tocar(); setTodos((t) => !t) } }
}
/** Rodapé da aba da pasta: quem ainda não teve visita. */
function Rodape({ k, cls, children }: { k: KP; cls: string; children: ReactNode }) {
  if (!k.b.faltam.length || k.carregando) return null
  return <div className={cls + '-prodape'}><button type="button" className="toque" onClick={() => abrirFaltam(k)}>{children}</button></div>
}
function Pilha({ o, max }: { o: Ocorrencia; max: number }) {
  return (
    <span className="nv-p-pilha" aria-label={`${o.pessimo} péssimo, ${o.regular} regular`}>
      <i className="pessimo" style={{ width: `${(o.pessimo / max) * 100}%` }} /><i className="regular" style={{ width: `${(o.regular / max) * 100}%` }} />
    </span>
  )
}
/** Toques dos números (dono 13/12). */
const NOTA_ROT: Record<Exclude<Filtro, ''>, [string, string]> = { 'Péssima': ['péssima', 'péssimas'], Regular: ['regular', 'regulares'], Boa: ['boa', 'boas'] }
const rotNota = (n: number, f: Exclude<Filtro, ''>) => `Ver as ${n} ${n === 1 ? 'vistoria ' + NOTA_ROT[f][0] : 'vistorias ' + NOTA_ROT[f][1]}`
const rotProb = (o: Ocorrencia) => `Ver as vistorias com ${o.item}`
const rotTodas = (n: number) => `Ver todas as ${n} vistorias, sem filtro`
const nada = (k: KP) => (k.busca ? `Nada com “${k.busca}”.` : 'Nenhuma vistoria concluída neste recorte.')

// ================================================================ 1 · Aurora
function Au({ k, vista }: P) {
  const { b } = k
  const h = useHist(k)
  const r = useRank(k)
  const max = Math.max(1, ...b.ocorrencias.map((o) => o.locais))
  const vist = vista === 'vistorias'
  return (
    <div className={'au-p' + (k.topo ? ' r' : '')}>
      {!k.topo && <div className="au-aurora" aria-hidden="true" />}
      {k.topo ?? (
        <header className="au-ptopo">
          <button type="button" className="au-icbt toque" aria-label="Voltar ao Início" onClick={k.voltar}><Ic n="voltar" t={20} w={2} /></button>
          <div className="nv-cresce">
            {!vist && <span className="au-eyebrow">Painel · {escopoCurto(k)}</span>}
            <h1>{vist ? <>Vistorias<Ajuda chave="historico" /></> : <ComAjuda texto={nomeEscopo(k)} chave="panorama" />}</h1>
          </div>
          {vist ? <Toque className="au-pconta" rotulo={rotTodas(k.hist.length)} ir={() => k.verHist()}>{plural(k.hist.length, 'visita', 'visitas')}</Toque> : <BotaoPasta k={k} cls="au" />}
          {k.atualizar && <BotaoAtualizar pele="au-icbt" recarregar={k.atualizar} />}
        </header>
      )}
      <Vazio k={k} />
      {!k.carregando && (vist ? <HistAu k={k} h={h} /> : <>
        {k.topo
          ? <section className="au-card au-phero" aria-label="Panorama">
            <Rosca b={b} t={132} w={14} />
            <div className="nv-cresce">
              {([['Bom', b.boas, 'bom'], ['Regular', b.regulares, 'regular'], ['Péssimo', b.pessimas, 'pessimo']] as const).map(([t, n, c]) => (
                <p key={t} className="au-plinha nv-clica"><Alvo rotulo={rotNota(n, FILTRO_DE[t])} ir={() => k.verHist({ nota: FILTRO_DE[t] })} /><i className={'nv-pn-ponto ' + c} />{t}<b>{n}</b></p>
              ))}
              <Toque rotulo={`${b.vistoriados} de ${b.locaisTotal} locais vistoriados. Ver os que faltam`} ir={() => abrirFaltam(k)}><small>{b.vistoriados} de {plural(b.locaisTotal, 'local vistoriado', 'locais vistoriados')}</small></Toque>
            </div>
          </section>
          : <section className="au-pbento" aria-label="Panorama">
            <div className="au-card au-pgrande nv-clica">
              <Alvo rotulo={rotTodas(b.visitas.length)} ir={() => k.verHist()} />
              <Rosca b={b} t={150} w={15} />
              <p><Toque rotulo={rotNota(b.boas, 'Boa')} ir={() => k.verHist({ nota: 'Boa' })}><b>{b.boas} boas</b></Toque><Toque className="regular" rotulo={rotNota(b.regulares, 'Regular')} ir={() => k.verHist({ nota: 'Regular' })}><span className="regular">{b.regulares} reg.</span></Toque><Toque className="pessimo" rotulo={rotNota(b.pessimas, 'Péssima')} ir={() => k.verHist({ nota: 'Péssima' })}><span className="pessimo">{b.pessimas} péss.</span></Toque></p>
            </div>
            <button type="button" className="au-card au-pcob toque" onClick={() => abrirFaltam(k)} aria-label={`${b.vistoriados} de ${b.locaisTotal} locais vistoriados. Ver os que faltam`}>
              <b>{b.vistoriados}<small>/{b.locaisTotal}</small></b><span>locais vistoriados</span>
              <i className="au-pbarra"><i style={{ width: `${pctVist(k)}%` }} /></i>
            </button>
            <a href="#au-pacao" className={'au-card au-pacaoc toque' + (b.criticas.length ? '' : ' ok')}>
              <b>{b.criticas.length}</b><span>{b.criticas.length ? 'pedem ação agora' : 'nada pede ação'}</span>
            </a>
          </section>}
        <Regioes k={k} cls="au" />
        <section className="au-psec" id="au-pacao" aria-label="Pedem ação">
          <span id="nv-p-acao" />
          <div className="au-pcab"><h2>{r.todos ? 'Ranking' : 'Pedem ação'}<Ajuda chave="pedem-acao" /></h2>{r.resto > 0 || r.todos ? <button type="button" className="au-plink toque" onClick={r.alternar}>{r.todos ? 'Só quem pede ação' : 'Ver todos'}</button> : <small>Péssimos primeiro</small>}</div>
          {!r.lista.length && <p className="au-pnada"><Ic n="ok" t={18} />Nenhum local regular ou péssimo neste recorte.</p>}
          <ol className="au-plista">
            {r.lista.map((l, i) => <AcaoAu key={l.v.id} l={l} i={i} k={k} />)}
          </ol>
        </section>
        {b.ocorrencias.length > 0 && <section className="au-psec" aria-label="O que mais aparece">
          <div className="au-pcab"><h2>O que mais aparece<Ajuda chave="ocorrencias" /></h2><small>cada local conta uma vez</small></div>
          <ul className="au-card au-poc">
            {b.ocorrencias.map((o) => (
              <li key={o.item} className="nv-clica">
                <Alvo rotulo={rotProb(o)} ir={() => k.verHist({ busca: o.item })} />
                <div><b>{o.item}</b><span>{plural(o.locais, 'local', 'locais')}</span></div>
                <Pilha o={o} max={max} />
                {(o.impacto || o.categoria) && <small>{o.categoria ? <b>{o.categoria}. </b> : null}{o.impacto}</small>}
              </li>
            ))}
          </ul>
        </section>}
        {!r.todos && b.melhores.length > 0 && <section className="au-psec" aria-label="Referência">
          <div className="au-pcab"><h2>Referência<Ajuda chave="referencia-painel" /></h2><small>locais bons</small></div>
          <ul className="au-pref">
            {b.melhores.map((l) => (
              <li key={l.v.id}><button type="button" className="au-card toque" onClick={() => k.abrir(l.v)}>
                <span className="au-pref-ic"><Ic n="ok" t={16} w={2.6} /></span>
                <span className="nv-cresce"><b>{l.v.local.nome}</b><small>{l.v.local.regiao || l.v.sigla} · {haQuanto(l.v.data)}</small></span>
                <Ic n="seta" t={17} />
              </button></li>
            ))}
          </ul>
        </section>}
        <button type="button" className="au-pbol toque" onClick={() => abrirBoletim(k)}>
          <span className="au-pbol-ic"><Ic n="doc" t={22} /></span>
          <span className="nv-cresce"><b>Boletim da {k.pasta ? 'pasta' : 'rede'}</b><small>PDF, WhatsApp e cópia{k.regiao ? ` · ${k.regiao}` : ''}</small></span>
          <span className="au-bola"><Ic n="seta" t={20} w={2.4} /></span>
        </button>
        {k.topo && <HistAu k={k} h={h} titulo />}
      </>)}
      {k.topo && <Rodape k={k} cls="au">Ver {b.faltam.length === 1 ? 'o local' : `os ${b.faltam.length}`} que {b.faltam.length === 1 ? 'falta' : 'faltam'} vistoriar</Rodape>}
    </div>
  )
}
function AcaoAu({ l, i, k }: { l: LinhaR; i: number; k: KP }) {
  const s = SIT[l.v.nivel]
  return (
    <li style={{ animationDelay: `${i * 40}ms` }}>
      <button type="button" className={'au-card au-pacao toque ' + s} onClick={() => k.abrir(l.v)}>
        <span className="au-ppos">{i + 1}</span>
        <span className="nv-cresce">
          <b>{l.v.local.nome}</b>
          <small>{[l.v.local.regiao || l.v.sigla, descProb(l.v)].join(' · ')}</small>
          <span className="au-ptags"><Nota v={l.v} /><span className="au-ptag">índice {l.v.pontos}</span>{l.reincidente > 1 && <span className="au-ptag bad"><Ic n="historico" t={12} w={2.4} />reincidente {l.reincidente}×</span>}<Tendencia l={l} /></span>
        </span>
        <Ic n="direita" t={18} />
      </button>
    </li>
  )
}
function HistAu({ k, h, titulo = false }: { k: KP; h: Hist; titulo?: boolean }) {
  return (
    <section className="au-psec au-phist" id="nv-p-hist" aria-label="Histórico de vistorias">
      {titulo && <div className="au-pcab"><h2>Histórico<Ajuda chave="historico" /></h2><small>{plural(k.hist.length, 'visita', 'visitas')}</small></div>}
      <BuscaP k={k} cls="au" />
      <Troca k={k} h={h} cls="au" />
      <FiltroNota h={h} cls="au" />
      <Prontas k={k} h={h} cls="au" vazioCls="au-pnada" lista={(vs) => <ListaAu k={k} vs={vs} />} />
    </section>
  )
}
function ListaAu({ k, vs: todas }: { k: KP; vs: Visto[] }) {
  return <>
      {porMes(todas).map(([mes, vs]) => (
        <div key={mes} className="au-pmes">
          <h3>{mes}</h3>
          <ul>
            {vs.map((v, i) => {
              const novoDia = i === 0 || vs[i - 1].data.slice(0, 10) !== v.data.slice(0, 10)
              return (
                <li key={v.id}>
                  <span className={'au-pdia' + (novoDia ? '' : ' mesmo')} aria-hidden={!novoDia}><b>{v.data.slice(8, 10)}</b><small>{semana(v.data)}</small></span>
                  <button type="button" className={'au-card au-phi toque ' + SIT[v.nivel]} onClick={() => k.abrir(v)}>
                    <span className="nv-cresce"><b>{v.local.nome}</b><small>{v.sigla} · {modoDe(v.modo).curto}{v.origem === 'aparelho' ? ' · neste aparelho' : ''}</small></span>
                    <Nota v={v} />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
  </>
}

// ================================================================ 2 · Cockpit
function Ck({ k, vista }: P) {
  const { b } = k
  const h = useHist(k)
  const r = useRank(k)
  const vist = vista === 'vistorias'
  const tot = b.boas + b.regulares + b.pessimas
  const max = Math.max(1, ...b.ocorrencias.map((o) => o.locais))
  return (
    <div className={'ck-p' + (k.topo ? ' r' : '')}>
      {!k.topo && <><div className="ck-grade" aria-hidden="true" /><div className="ck-brilho" aria-hidden="true" /></>}
      {k.topo ?? (
        <header className="ck-ptopo">
          <div className="nv-cresce">
            <span className="ck-hud"><i className="ck-led" />{vist ? 'Registro de visitas' : `Painel · ${escopoNome(k)}`}{!vist && <Ajuda chave="panorama" />}</span>
            <h1>{vist ? <>Vistorias<Ajuda chave="historico" /></> : nomeEscopo(k)}</h1>
          </div>
          {vist ? <Toque className="ck-pconta nv-mono" rotulo={rotTodas(k.hist.length)} ir={() => k.verHist()}>{k.hist.length}</Toque> : <BotaoPasta k={k} cls="ck" rot="Pasta" />}
          {k.atualizar && <BotaoAtualizar pele="ck-ibt" recarregar={k.atualizar} />}
        </header>
      )}
      <Vazio k={k} />
      {!k.carregando && (vist ? <HistCk k={k} h={h} /> : <>
        <div className="ck-pkpis">
          <div className="ck-pn nv-clica"><Alvo rotulo={`${b.conformidade}% conformes. ${rotNota(b.boas, 'Boa')}`} ir={() => k.verHist({ nota: 'Boa' })} /><span className="ck-lbl">Conformes</span><b className="nv-mono">{b.conformidade}<small>%</small></b></div>
          <button type="button" className="ck-pn toque" onClick={() => abrirFaltam(k)} aria-label={`${b.vistoriados} de ${b.locaisTotal} locais vistoriados. Ver os que faltam`}>
            <span className="ck-lbl">Vistoriados</span><b className="nv-mono">{b.vistoriados}<small>/{b.locaisTotal}</small></b>
          </button>
          <div className="ck-pn nv-clica"><Alvo rotulo={k.topo ? rotNota(b.pessimas, 'Péssima') : `${b.criticas.length} pedem ação agora. Ver a lista`} ir={() => (k.topo ? k.verHist({ nota: 'Péssima' }) : k.verAcao())} /><span className="ck-lbl">{k.topo ? 'Péssimos' : 'Ação agora'}</span><b className="nv-mono bad">{k.topo ? b.pessimas : b.criticas.length}</b></div>
        </div>
        {k.topo && tot > 0 && <div className="ck-pfaixa" aria-hidden="true">
          {b.boas > 0 && <i className="bom" style={{ flex: b.boas }} />}{b.regulares > 0 && <i className="regular" style={{ flex: b.regulares }} />}{b.pessimas > 0 && <i className="pessimo" style={{ flex: b.pessimas }} />}
        </div>}
        {!k.topo && <Calor k={k} />}
        <Regioes k={k} cls="ck" />
        <section aria-label="Leaderboard" id="nv-p-acao">
          <div className="ck-pcab"><span className="ck-lbl">{r.todos || k.topo ? 'Leaderboard · pior primeiro' : 'Pedem ação'}<Ajuda chave="pedem-acao" /></span>
            {k.topo ? <span className="ck-lbl">Índice</span> : r.resto > 0 || r.todos ? <button type="button" className="ck-plink toque" onClick={r.alternar}>{r.todos ? 'Só ação' : 'Ver todos ›'}</button> : null}</div>
          {!(k.topo ? b.linhas : r.lista).length && <p className="ck-pnada">Nenhuma vistoria concluída neste recorte.</p>}
          <ol className="ck-prank">
            {(k.topo ? b.linhas : r.lista).map((l, i) => (
              <li key={l.v.id}>
                {i === b.criticas.length && i > 0 && <span className="ck-pdiv ck-lbl">Referência · boas</span>}
                <button type="button" className={'ck-prow toque ' + SIT[l.v.nivel]} onClick={() => k.abrir(l.v)}>
                  <span className="ck-ppos nv-mono">{i + 1}</span>
                  <span className="nv-cresce">
                    <b>{l.v.local.nome}</b>
                    <small className="nv-mono">{l.v.local.regiao || l.v.sigla} · {descProb(l.v)}</small>
                    <span className="ck-ptags"><em className={'ck-pnota ' + SIT[l.v.nivel]}>{l.v.nivel}</em>{l.reincidente > 1 && <em className="ck-pnota pessimo">↻ {l.reincidente}×</em>}<Tendencia l={l} mono /></span>
                  </span>
                  <span className="ck-pind"><b className="nv-mono">{l.v.pontos}</b><Seg p={l.v.pontos} s={SIT[l.v.nivel]} /></span>
                </button>
              </li>
            ))}
          </ol>
        </section>
        {b.ocorrencias.length > 0 && <section aria-label="Problemas">
          <div className="ck-pcab"><span className="ck-lbl">Problemas · o que mais aparece<Ajuda chave="ocorrencias" /></span><span className="ck-lbl">Locais</span></div>
          <ul className="ck-poc">
            {b.ocorrencias.map((o, i) => (
              <li key={o.item} className="nv-clica">
                <Alvo rotulo={rotProb(o)} ir={() => k.verHist({ busca: o.item })} />
                <span className="ck-ppos nv-mono">{i + 1}</span>
                <div className="nv-cresce">
                  <div className="ck-poc-a"><b>{o.item}</b><span className="nv-mono">{o.locais}×</span></div>
                  <Pilha o={o} max={max} />
                  <small className="nv-mono">{o.pessimo} péssimo · {o.regular} regular{o.categoria ? ` · ${o.categoria}` : ''}</small>
                  {o.impacto && <small>{o.impacto}</small>}
                </div>
              </li>
            ))}
          </ul>
        </section>}
        <div className="ck-pn ck-pbol nv-clica">
          <Alvo extra rotulo="Abrir o boletim" ir={() => abrirBoletim(k)} />
          <span className="ck-pbol-ic"><Ic n="doc" t={20} /></span>
          <span className="nv-cresce"><b>Boletim da {k.pasta ? 'pasta' : 'rede'}</b><small className="nv-mono">PDF · WhatsApp · cópia{k.regiao ? ` · ${k.regiao}` : ''}</small></span>
          <button type="button" className="ck-pbol-bt toque nv-sobre" aria-label="Abrir o boletim" onClick={() => abrirBoletim(k)}><Ic n="seta" t={20} w={2.4} /></button>
        </div>
        {k.topo && <HistCk k={k} h={h} titulo />}
      </>)}
      {k.topo && <Rodape k={k} cls="ck">{plural(b.faltam.length, 'local ainda sem vistoria', 'locais ainda sem vistoria')}<Ic n="seta" t={18} w={2.2} /></Rodape>}
    </div>
  )
}
const Seg = ({ p, s }: { p: number; s: string }) => {
  const on = Math.max(1, Math.round(p / 10))
  return <span className={'ck-pseg ' + s} aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < on ? 'on' : ''} />)}</span>
}
/** Mapa de calor: um quadrado por local, na cor da última visita; vazio quem nunca teve visita. */
function Calor({ k }: { k: KP }) {
  const { b } = k
  const cel: (LinhaR | null)[] = [...b.linhas.slice().sort((a, z) => a.v.local.nome.localeCompare(z.v.local.nome, 'pt-BR')), ...b.faltam.map(() => null)]
  if (!cel.length) return null
  return (
    <section className="ck-pn ck-pcalor" aria-label="Mapa de calor dos locais">
      <div className="ck-pcab"><span className="ck-lbl">Mapa de calor · {plural(b.locaisTotal, 'local', 'locais')}<Ajuda chave="calor" /></span>
        <span className="ck-pleg nv-mono"><Toque rotulo={rotNota(b.boas, 'Boa')} ir={() => k.verHist({ nota: 'Boa' })}><i className="bom" />{b.boas}</Toque><Toque rotulo={rotNota(b.regulares, 'Regular')} ir={() => k.verHist({ nota: 'Regular' })}><i className="regular" />{b.regulares}</Toque><Toque rotulo={rotNota(b.pessimas, 'Péssima')} ir={() => k.verHist({ nota: 'Péssima' })}><i className="pessimo" />{b.pessimas}</Toque></span></div>
      <div className="ck-pcels">
        {cel.map((l, i) => l
          ? <button key={l.v.id} type="button" className={'toque ' + SIT[l.v.nivel]} title={`${l.v.local.nome}: ${l.v.nivel}`} aria-label={`${l.v.local.nome}: ${l.v.nivel}, índice ${l.v.pontos}`} onClick={() => k.abrir(l.v)} style={{ animationDelay: `${i * 12}ms` } as CSSProperties} />
          : <span key={'f' + i} aria-hidden="true" />)}
      </div>
    </section>
  )
}
function HistCk({ k, h, titulo = false }: { k: KP; h: Hist; titulo?: boolean }) {
  return (
    <section className="ck-phist" id="nv-p-hist" aria-label="Histórico de vistorias">
      {titulo && <div className="ck-pcab"><span className="ck-lbl">Registro de visitas<Ajuda chave="historico" /></span><span className="ck-lbl">{k.hist.length}</span></div>}
      <BuscaP k={k} cls="ck" />
      <Troca k={k} h={h} cls="ck" />
      <FiltroNota h={h} cls="ck" />
      <Prontas k={k} h={h} cls="ck" vazioCls="ck-pnada" lista={(vs) => <ListaCk k={k} vs={vs} />} />
    </section>
  )
}
function ListaCk({ k, vs }: { k: KP; vs: Visto[] }) {
  return (
    <ol className="ck-pn ck-plog">
      {vs.map((v, i) => (
        <li key={v.id}>
          {(i === 0 || vs[i - 1].data.slice(0, 10) !== v.data.slice(0, 10)) && <span className="ck-pdata nv-mono">— {diaMes(v.data)} · {semanaCk(v.data)}</span>}
          <button type="button" className={'toque ' + SIT[v.nivel]} onClick={() => k.abrir(v)}>
            <i className={'nv-pn-ponto ' + SIT[v.nivel]} aria-hidden="true" />
            <span className="nv-cresce"><b>{v.local.nome}</b><small className="nv-mono">{v.sigla} · {modoDe(v.modo).curto}{v.origem === 'aparelho' ? ' · neste aparelho' : ''}</small></span>
            <em className="nv-mono">{v.nivel}</em>
          </button>
        </li>
      ))}
    </ol>
  )
}

// ================================================================ 3 · Marca
function Mc({ k, vista }: P) {
  const { b } = k
  const h = useHist(k)
  const r = useRank(k)
  const vist = vista === 'vistorias'
  const max = Math.max(1, ...b.ocorrencias.map((o) => o.locais))
  const sigla = k.pasta?.sigla
  return (
    <div className={'mc-p' + (k.topo ? ' r' : '')}>
      <div className="mc-pcab">
        {k.topo ?? (
          <header className="mc-ptopo">
            <div className="nv-cresce">
              {!vist && <small>Painel · {escopoCurto(k)}</small>}
              <h1>{vist ? <>Vistorias<Ajuda chave="historico" /></> : <ComAjuda texto={nomeEscopo(k)} chave="panorama" />}</h1>
            </div>
            {vist ? <Toque className="mc-pill vid" rotulo={rotTodas(k.hist.length)} ir={() => k.verHist()}>{plural(k.hist.length, 'visita', 'visitas')}</Toque> : <BotaoPasta k={k} cls="mc" />}
            {k.atualizar && <BotaoAtualizar pele="mc-ib" recarregar={k.atualizar} />}
          </header>
        )}
        {!k.carregando && (vist
          ? <><BuscaP k={k} cls="mc" /><Troca k={k} h={h} cls="mc" /><FiltroNota h={h} cls="mc" /></>
          : k.topo
          ? <div className="mc-phoje nv-clica">
            <Alvo rotulo={`${b.conformidade}% conformes. ${rotNota(b.boas, 'Boa')}`} ir={() => k.verHist({ nota: 'Boa' })} />
            <div className="nv-cresce"><small>Na {sigla ?? 'rede'} hoje</small><b>{b.conformidade}%</b><span>conformes · <Toque rotulo={`${b.vistoriados} de ${b.locaisTotal} locais vistoriados. Ver os que faltam`} ir={() => abrirFaltam(k)}>{b.vistoriados} de {plural(b.locaisTotal, 'local', 'locais')}</Toque></span></div>
            <Rosca b={b} t={104} w={13} escuro />
          </div>
          : <div className="mc-pgrande nv-clica">
            <Alvo rotulo={rotTodas(b.visitas.length)} ir={() => k.verHist()} />
            <Rosca b={b} t={164} w={17} escuro />
            <ul>
              <li className="bom nv-clica"><Alvo rotulo={rotNota(b.boas, 'Boa')} ir={() => k.verHist({ nota: 'Boa' })} /><b>{b.boas}</b>boas</li><li className="regular nv-clica"><Alvo rotulo={rotNota(b.regulares, 'Regular')} ir={() => k.verHist({ nota: 'Regular' })} /><b>{b.regulares}</b>regulares</li><li className="pessimo nv-clica"><Alvo rotulo={rotNota(b.pessimas, 'Péssima')} ir={() => k.verHist({ nota: 'Péssima' })} /><b>{b.pessimas}</b>péssimas</li>
            </ul>
          </div>)}
        {!vist && !k.carregando && <Regioes k={k} cls="mc" />}
      </div>
      <div className="mc-pcorpo">
        <Vazio k={k} />
        {!k.carregando && (vist ? <HistMc k={k} h={h} /> : <>
          {!k.topo && <button type="button" className="mc-card mc-pcob toque" onClick={() => abrirFaltam(k)} aria-label={`${b.vistoriados} de ${b.locaisTotal} locais vistoriados. Ver os que faltam`}>
            <span><small>Locais vistoriados</small><b>{b.vistoriados}<em> de {b.locaisTotal}</em></b></span>
            <i className="mc-pbarra"><i style={{ width: `${pctVist(k)}%` }} /></i>
          </button>}
          <section aria-label="Pedem ação" id="nv-p-acao">
            <div className="mc-pt"><h2>{r.todos ? 'Ranking da pasta' : 'Pedem ação primeiro'}<Ajuda chave="pedem-acao" /></h2>{(r.resto > 0 || r.todos) && <button type="button" className="mc-plink toque" onClick={r.alternar}>{r.todos ? 'Só quem pede ação' : 'Ver todos'}</button>}</div>
            {!r.lista.length && <p className="mc-pnada"><Ic n="ok" t={18} />Nenhum local pedindo ação.</p>}
            <ol className="mc-plista">
              {r.lista.map((l, i) => (
                <li key={l.v.id} style={{ animationDelay: `${i * 40}ms` }}>
                  <button type="button" className={'mc-card mc-prow toque ' + SIT[l.v.nivel]} onClick={() => k.abrir(l.v)}>
                    <span className="mc-ppos">{i + 1}º</span>
                    <span className="nv-cresce"><b>{l.v.local.nome}</b><small>{l.v.local.regiao || l.v.sigla} · {descProb(l.v)}</small><Tendencia l={l} /></span>
                    <span className="mc-pdir"><Nota v={l.v} /><small>{l.reincidente > 1 ? `${l.reincidente}× seguidas` : `índice ${l.v.pontos}`}</small></span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
          {b.ocorrencias.length > 0 && <section aria-label="O que mais se repete">
            <div className="mc-pt"><h2>O que mais se repete<Ajuda chave="ocorrencias" /></h2></div>
            <ul className="mc-card mc-poc">
              {b.ocorrencias.map((o) => (
                <li key={o.item} className="nv-clica">
                  <Alvo rotulo={rotProb(o)} ir={() => k.verHist({ busca: o.item })} />
                  <div><b>{o.item}</b><span className="mc-pill br">{plural(o.locais, 'local', 'locais')}</span></div>
                  <Pilha o={o} max={max} />
                  {(o.impacto || o.categoria) && <small>{o.categoria ? <b>{o.categoria}. </b> : null}{o.impacto}</small>}
                </li>
              ))}
            </ul>
          </section>}
          {!r.todos && b.melhores.length > 0 && <section aria-label="Bem avaliados">
            <div className="mc-pt"><h2>Bem avaliados<Ajuda chave="referencia-painel" /></h2><small>referência</small></div>
            <div className="mc-pbons">{b.melhores.map((l) => <button key={l.v.id} type="button" className="toque" onClick={() => k.abrir(l.v)}><Ic n="ok" t={15} w={2.6} />{l.v.local.nome}</button>)}</div>
          </section>}
          <button type="button" className="mc-pbol toque" onClick={() => abrirBoletim(k)}>
            <span className="mc-pbol-ic"><Ic n="doc" t={20} /></span>
            <span className="nv-cresce"><b>Boletim {k.pasta ? `da ${k.pasta.sigla}` : 'da rede'}</b><small>PDF, WhatsApp e cópia{k.regiao ? ` · ${k.regiao}` : ''}</small></span>
            <Ic n="seta" t={22} w={2.4} />
          </button>
          {k.topo && <><div className="mc-pt"><h2>Linha do tempo<Ajuda chave="historico" /></h2><small>{plural(k.hist.length, 'visita', 'visitas')}</small></div><BuscaP k={k} cls="mc" /><Troca k={k} h={h} cls="mc" /><FiltroNota h={h} cls="mc" /><HistMc k={k} h={h} /></>}
        </>)}
      </div>
      {k.topo && <Rodape k={k} cls="mc">Ver {b.faltam.length === 1 ? 'o local' : `os ${b.faltam.length} locais`} que {b.faltam.length === 1 ? 'falta' : 'faltam'}</Rodape>}
    </div>
  )
}
/** Esta semana, semana passada e depois por mês. */
function porSemana(vs: Visto[]): [string, Visto[]][] {
  const hoje = new Date(); hoje.setHours(12, 0, 0, 0)
  const ini = new Date(hoje); ini.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7))
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const esta = iso(ini); ini.setDate(ini.getDate() - 7); const passada = iso(ini)
  const g = new Map<string, Visto[]>()
  for (const v of vs) {
    const d = v.data.slice(0, 10)
    const t = d >= esta ? 'Esta semana' : d >= passada ? 'Semana passada' : new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    g.set(t, [...(g.get(t) ?? []), v])
  }
  return [...g.entries()]
}
function HistMc({ k, h }: { k: KP; h: Hist }) {
  return (
    <section className="mc-phist" id="nv-p-hist" aria-label="Histórico de vistorias">
      <Prontas k={k} h={h} cls="mc" vazioCls="mc-pnada" lista={(vs) => <ListaMc k={k} vs={vs} />} />
    </section>
  )
}
function ListaMc({ k, vs: todas }: { k: KP; vs: Visto[] }) {
  return <>
      {porSemana(todas).map(([t, vs]) => (
        <div key={t} className="mc-psem">
          <h3>{t}</h3>
          <ul className="mc-card">
            {vs.map((v) => (
              <li key={v.id}><button type="button" className={'toque ' + SIT[v.nivel]} onClick={() => k.abrir(v)}>
                <span className="mc-pdia"><b>{v.data.slice(8, 10)}</b><small>{semana(v.data)}</small></span>
                <span className="nv-cresce"><b>{v.local.nome}</b><small>{v.sigla} · {modoDe(v.modo).curto}{v.origem === 'aparelho' ? ' · neste aparelho' : ''}</small></span>
                <Nota v={v} />
              </button></li>
            ))}
          </ul>
        </div>
      ))}
  </>
}

export { cls3 }
