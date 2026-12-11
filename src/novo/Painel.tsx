import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { abrirWhatsApp } from '../lib/whatsapp'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { modoDe, type Local } from './locais'
import { useEsc } from './movimento'
import { haQuanto, type Operacao, type Pasta } from './operacao'
import {
  PERIODOS, buscar, codigoBoletim, desdeDe, extracoesBoletim, numeroBoletim, panorama, porMes, registrarBoletim, registrarNaVisita,
  rotuloPeriodo, textoBoletim, usePainel, type LinhaR, type Ocorrencia, type Panorama, type Periodo, type Visto,
} from './painel'
import { codigoDe, dataHora, parecer, resumoTexto, veredito, type Usuario } from './relatorio'

/*
 * Etapa 5 do rascunho (dono 11/12): Painel = ranking, histórico e o consolidado (boletim) de cada pasta.
 * Aberto pela aba Painel do Início (e Vistorias, direto no histórico). As telas aprovadas não mudam: só ganham o destino
 * dos botões que estavam "na próxima etapa".
 * Três disposições diferentes:
 *   1 Claro · panorama editorial: rosca e números, o que pede ação, referência, o que mais aparece e o histórico; boletim na barra fixa
 *   2 Escuro · comando: pastas em blocos, faixa de números, abas Ranking / Problemas / Histórico em tabela, tendência de cada local
 *   3 Cor do cliente · briefing: o que você precisa saber em três cartões, a ordem de prioridade, os bem avaliados e a linha do tempo
 */

export type Foco = { secao?: 'historico'; orgao?: string; local?: string }
type Op = Pick<Operacao, 'pastas' | 'conformidade'>
type Props = {
  linha: Linha; op: Op; usuario: Usuario; foco?: Foco; sair: () => void
  /** dentro da pasta (aba Ranking e histórico): o cabeçalho e as abas vêm da pasta, e o voltar do celular é dela */
  topo?: ReactNode; gancho?: RefObject<(() => boolean) | null>
}
type Folha = null | { t: 'visita'; v: Visto } | { t: 'boletim' } | { t: 'faltam' } | { t: 'pastas' }
const SIT: Record<string, string> = { Boa: 'bom', Regular: 'regular', 'Péssima': 'pessimo' }
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function Painel({ linha, op, usuario, foco, sair, topo, gancho }: Props) {
  const dados = usePainel(op.pastas, usuario)
  const [orgao, setOrgao] = useState(foco?.orgao ?? '')
  const [regiao, setRegiao] = useState('')
  const [busca, setBusca] = useState('')
  const [folha, setFolha] = useState<Folha>(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 2600); return () => clearTimeout(t) }, [aviso])
  const pasta = op.pastas.find((p) => p.orgao === orgao) ?? null
  const b = useMemo(() => panorama(dados.vistos, dados.unidades, { orgao, regiao }), [dados, orgao, regiao])
  const hist = useMemo(() => buscar(b.visitas, busca), [b, busca])
  const escolherPasta = (o: string) => { tocar(); setOrgao(o); setRegiao(''); setBusca('') }
  const escolherRegiao = (r: string) => { tocar(); setRegiao(r) }
  const abrir = (v: Visto) => { tocar(); setFolha({ t: 'visita', v }) }

  // vindo do Início: o histórico, ou o relatório da última visita de um local que pede revisão
  const focou = useRef(false)
  useEffect(() => {
    if (focou.current || dados.carregando) return
    focou.current = true
    if (foco?.local) { const v = dados.vistos.filter((x) => x.local.nome === foco.local && (!foco.orgao || x.orgao === foco.orgao)).sort((a, z) => z.data.localeCompare(a.data))[0]; if (v) setFolha({ t: 'visita', v }) }
    if (foco?.secao === 'historico') requestAnimationFrame(() => document.getElementById('nv-p-hist')?.scrollIntoView({ block: 'start' }))
  }, [dados.carregando])

  // voltar do celular: fecha a folha aberta; sem folha, volta ao Início
  const folhaRef = useRef(folha)
  folhaRef.current = folha
  if (gancho) gancho.current = () => { if (!folhaRef.current) return false; setFolha(null); return true }
  useEffect(() => {
    if (topo) return
    try { history.pushState({ nv: 'painel' }, '') } catch { /* sem histórico */ }
    const f = () => {
      if (folhaRef.current) { setFolha(null); try { history.pushState({ nv: 'painel' }, '') } catch { /* idem */ } }
      else sair()
    }
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [])
  const voltar = () => { tocar(); try { history.back() } catch { sair() } }

  const k: KP = { topo, linha, op, b, pasta, orgao, regiao, busca, hist, carregando: dados.carregando, erro: dados.erro, escolherPasta, escolherRegiao, setBusca, abrir, setFolha, voltar, aviso: setAviso, secao: foco?.secao }
  return (
    <div className={`nv-p nv-p${linha}` + (topo ? ' fixo' : '')}>
      {linha === 2 ? <Painel2 k={k} /> : linha === 3 ? <Painel3 k={k} /> : <Painel1 k={k} />}
      {folha && (
        <FolhaP fechar={() => setFolha(null)} rotulo={folha.t === 'visita' ? `Relatório ${folha.v.id}` : folha.t === 'boletim' ? 'Boletim consolidado' : folha.t === 'faltam' ? 'Faltam vistoriar' : 'Escolher a pasta'}>
          {folha.t === 'visita' ? <DocVisita v={folha.v} op={op} usuario={usuario} aviso={setAviso} />
            : folha.t === 'boletim' ? <DocBoletim k={k} dados={dados} usuario={usuario} />
            : folha.t === 'faltam' ? <Faltam b={b} pasta={pasta} />
            : <EscolherPasta k={k} fechar={() => setFolha(null)} />}
        </FolhaP>
      )}
      {aviso && <div className="nv-aviso" role="status"><span><b>{aviso}</b></span><button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}><Ic n="fechar" /></button></div>}
    </div>
  )
}
type KP = {
  topo?: ReactNode; linha: Linha; op: Op; b: Panorama; pasta: Pasta | null; orgao: string; regiao: string; busca: string; hist: Visto[]; carregando: boolean; erro: string
  escolherPasta: (o: string) => void; escolherRegiao: (r: string) => void; setBusca: (s: string) => void; abrir: (v: Visto) => void
  setFolha: (f: Folha) => void; voltar: () => void; aviso: (t: string) => void; secao?: 'historico'
}

// ---------------------------------------------------------------- peças comuns
/** Rosca das notas dos locais (pela última visita), com a conformidade no meio. */
function Rosca({ b, t = 132, w = 13, escuro = false }: { b: Panorama; t?: number; w?: number; escuro?: boolean }) {
  const r = (t - w) / 2, c = 2 * Math.PI * r, tot = b.boas + b.regulares + b.pessimas
  const segs: [number, string][] = [[b.boas, escuro ? '#34d399' : '#12b76a'], [b.regulares, escuro ? '#fbbf24' : '#f79009'], [b.pessimas, escuro ? '#fb7185' : '#f04438']]
  let off = 0
  return (
    <svg width={t} height={t} viewBox={`0 0 ${t} ${t}`} className="nv-p-rosca" role="img" aria-label={`${b.conformidade}% conformes: ${b.boas} boas, ${b.regulares} regulares, ${b.pessimas} péssimas`}>
      <circle cx={t / 2} cy={t / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth={w} />
      {tot > 0 && segs.map(([n, cor], i) => {
        if (!n) return null
        const L = Math.max((c * n) / tot - (tot > n ? 4 : 0), 1)
        const el = <circle key={i} cx={t / 2} cy={t / 2} r={r} fill="none" stroke={cor} strokeWidth={w} strokeLinecap={tot > n ? 'round' : 'butt'} strokeDasharray={`${L} ${c}`} strokeDashoffset={-off} transform={`rotate(-90 ${t / 2} ${t / 2})`} className="nv-p-rosca-seg" style={{ animationDelay: `${i * 110}ms` }} />
        off += (c * n) / tot
        return el
      })}
      <text x={t / 2} y={t / 2 + t * 0.06} textAnchor="middle" fontSize={t * 0.22} fontWeight="750" fill="currentColor" letterSpacing="-1">{tot ? `${b.conformidade}%` : '·'}</text>
      <text x={t / 2} y={t / 2 + t * 0.2} textAnchor="middle" fontSize={Math.max(9, t * 0.075)} fill="currentColor" fillOpacity=".6" letterSpacing=".6">conformes</text>
    </svg>
  )
}
/** Índice de 0 a 100 da última visita, em barra. */
const Medidor = ({ v }: { v: Visto }) => <span className={'nv-p-med ' + SIT[v.nivel]} aria-hidden="true"><i style={{ width: `${Math.max(4, v.pontos)}%` }} /></span>
/** Melhorou ou piorou desde a visita anterior (o índice baixa quando melhora). */
function Tendencia({ l, mono = false }: { l: LinhaR; mono?: boolean }) {
  if (l.delta === null || l.delta === 0) return l.delta === 0 ? <span className="nv-p-tend igual">{mono ? '= ' : ''}igual</span> : null
  const melhor = l.delta < 0
  return <span className={'nv-p-tend ' + (melhor ? 'melhor' : 'pior')} title={`Índice ${l.antes?.pontos} na visita anterior`}><Ic n={melhor ? 'descer' : 'subir'} t={13} w={2.4} />{melhor ? 'melhorou' : 'piorou'} {Math.abs(l.delta)}</span>
}
const Reinc = ({ l }: { l: LinhaR }) => (l.reincidente > 1 ? <em className="nv-p-reinc">reincidente · {l.reincidente}×</em> : null)
const Nota = ({ v }: { v: Visto }) => <span className={'nv-p-nota ' + SIT[v.nivel]}><i />{v.nivel}</span>

function Chips<T extends string>({ itens, val, mudar, rotulo, classe = '' }: { itens: [T, string, number?][]; val: T; mudar: (v: T) => void; rotulo: string; classe?: string }) {
  return (
    <div className={'nv-p-chips ' + classe} role="radiogroup" aria-label={rotulo}>
      {itens.map(([v, t, n]) => (
        <button key={v} type="button" role="radio" aria-checked={val === v} className={'nv-p-chip toque' + (val === v ? ' on' : '')} onClick={() => mudar(v)}>
          {t}{n !== undefined && <small>{n}</small>}
        </button>
      ))}
    </div>
  )
}
const chipsPastas = (k: KP): [string, string, number?][] => [['', 'Todas'], ...k.op.pastas.map((p): [string, string, number] => [p.orgao, p.sigla, p.vistorias])]
const chipsRegioes = (k: KP): [string, string][] => [['', k.pasta?.sigla === 'SMS' || k.pasta?.sigla === 'SEMED' ? 'Geral Maceió' : 'Todas'], ...k.b.regioes.map((r): [string, string] => [r, r])]

function Busca({ k, classe = '' }: { k: KP; classe?: string }) {
  return (
    <label className={'nv-p-busca ' + classe}>
      <Ic n="busca" t={18} />
      <input type="search" value={k.busca} onChange={(e) => k.setBusca(e.target.value)} placeholder="Local, número, nota, item ou vistoriador" aria-label="Buscar no histórico" enterKeyHint="search" />
      {k.busca && <button type="button" className="toque" aria-label="Limpar busca" onClick={() => { tocar(); k.setBusca('') }}><Ic n="fechar" t={16} /></button>}
    </label>
  )
}
function Vazio({ k }: { k: KP }) {
  if (k.carregando) return <div className="nv-p-vazio" aria-busy="true"><span className="nv-gira" />Lendo as vistorias</div>
  if (k.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler as vistorias agora. {k.erro}</p>
  return null
}
const nomeEscopo = (k: KP) => (k.pasta ? k.pasta.nome : 'Todas as pastas')
const descProb = (v: Visto) => (v.problemas[0] ? v.problemas[0].item + (v.problemas.length > 1 ? ` e mais ${v.problemas.length - 1}` : '') : `${v.avaliados} itens bons`)

// ---------------------------------------------------------------- Linha 1 · Claro · panorama editorial
function Painel1({ k }: { k: KP }) {
  const { b } = k
  const cob = b.locaisTotal ? Math.round((b.vistoriados / b.locaisTotal) * 100) : 0
  const max = Math.max(1, ...b.ocorrencias.map((o) => o.locais))
  return (
    <>
      {k.topo ?? <>
        <header className="nv-p-topo">
          <button type="button" className="nv-v-redondo toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
          <div className="nv-cresce"><small>Painel · situação pela última visita</small><h1>{nomeEscopo(k)}</h1></div>
        </header>
        <Chips itens={chipsPastas(k)} val={k.orgao} mudar={k.escolherPasta} rotulo="Pasta" />
      </>}
      {k.b.regioes.length > 0 && <Chips itens={chipsRegioes(k)} val={k.regiao} mudar={k.escolherRegiao} rotulo="Região" classe="nv-p-chips-reg" />}
      <Vazio k={k} />
      {!k.carregando && <div className="nv-p1-grid">
        <div className="nv-col nv-p-gap">
          <section className="nv-p1-hero" aria-label="Panorama">
            <Rosca b={b} />
            <div className="nv-p1-kpis">
              {([['Boas', b.boas, 'bom'], ['Regulares', b.regulares, 'regular'], ['Péssimas', b.pessimas, 'pessimo']] as const).map(([t, n, c]) => (
                <div key={t} className={'nv-p1-kpi ' + c}><i /><span>{t}</span><b>{n}</b></div>
              ))}
              <div className="nv-p1-cob">
                <span><b>{b.vistoriados}</b> de {plural(b.locaisTotal, 'local vistoriado', 'locais vistoriados')}</span>
                <span className="nv-p-cobbar" aria-hidden="true"><i style={{ width: `${cob}%` }} /></span>
                {b.faltam.length > 0 && <button type="button" className="nv-p-link toque" onClick={() => { tocar(); k.setFolha({ t: 'faltam' }) }}>Ver {plural(b.faltam.length, 'o que falta', `os ${b.faltam.length} que faltam`).replace(/^\d+ /, '')}</button>}
              </div>
            </div>
          </section>
          <section className="nv-p1-sec" aria-label="Pedem ação">
            <div className="nv-p1-cab"><h2>Pedem ação</h2><small>{b.criticas.length ? 'péssimas primeiro, pelo índice' : ''}</small></div>
            {!b.criticas.length && <p className="nv-p-nada"><Ic n="ok" t={18} />Nenhum local regular ou péssimo neste recorte.</p>}
            <ol className="nv-p1-lista">
              {b.criticas.map((l, i) => (
                <li key={l.v.id}>
                  <button type="button" className={'nv-p1-item toque ' + SIT[l.v.nivel]} onClick={() => k.abrir(l.v)} style={{ animationDelay: `${i * 40}ms` }}>
                    <span className="nv-p1-pos">{i + 1}</span>
                    <span className="nv-cresce">
                      <b>{l.v.local.nome}</b>
                      <small>{[l.v.local.regiao || l.v.sigla, descProb(l.v), haQuanto(l.v.data)].join(' · ')}</small>
                      <span className="nv-p1-meta"><Medidor v={l.v} /><span className="nv-p1-ind">índice {l.v.pontos}</span><Tendencia l={l} /><Reinc l={l} /></span>
                    </span>
                    <Nota v={l.v} />
                  </button>
                </li>
              ))}
            </ol>
          </section>
          <section className="nv-p1-sec" aria-label="Referência">
            <div className="nv-p1-cab"><h2>Referência</h2><small>locais bons</small></div>
            {!b.melhores.length && <p className="nv-p-nada">Nenhum local bom neste recorte ainda.</p>}
            <ul className="nv-p1-ref">
              {b.melhores.map((l) => (
                <li key={l.v.id}><button type="button" className="toque" onClick={() => k.abrir(l.v)}>
                  <span className="nv-cresce"><b>{l.v.local.nome}</b><small>{l.v.local.regiao || l.v.sigla} · {haQuanto(l.v.data)}</small></span>
                  <span className="nv-p1-laudo">Ver relatório<Ic n="seta" t={16} /></span>
                </button></li>
              ))}
            </ul>
          </section>
        </div>
        <div className="nv-col nv-p-gap">
          <section className="nv-p1-sec" aria-label="O que mais aparece">
            <div className="nv-p1-cab"><h2>O que mais aparece</h2><small>cada local conta uma vez</small></div>
            {!b.ocorrencias.length && <p className="nv-p-nada">Nenhum problema nas últimas visitas.</p>}
            <ul className="nv-p1-oc">
              {b.ocorrencias.map((o) => <Ocorr1 key={o.item} o={o} max={max} />)}
            </ul>
          </section>
          <Historico k={k} />
        </div>
      </div>}
      <div className="nv-p1-barra">
        <button type="button" className="nv-p1-bol toque" onClick={() => { tocar(); k.setFolha({ t: 'boletim' }) }} disabled={k.carregando}>
          <Ic n="doc" /><span className="nv-cresce"><b>Boletim da {k.pasta ? 'pasta' : 'rede'}</b><small>PDF, WhatsApp e cópia · {k.regiao || 'Geral Maceió'}</small></span><Ic n="seta" t={18} />
        </button>
      </div>
    </>
  )
}
function Ocorr1({ o, max }: { o: Ocorrencia; max: number }) {
  return (
    <li className="nv-p1-oci">
      <div><b>{o.item}</b><span className="nv-p-tag">{plural(o.locais, 'local', 'locais')}</span></div>
      <span className="nv-p-pilha" aria-label={`${o.pessimo} péssimo, ${o.regular} regular`}>
        <i className="pessimo" style={{ width: `${(o.pessimo / max) * 100}%` }} /><i className="regular" style={{ width: `${(o.regular / max) * 100}%` }} />
      </span>
      {(o.impacto || o.categoria) && <small>{o.categoria ? <b>{o.categoria}. </b> : null}{o.impacto}</small>}
    </li>
  )
}
/** Histórico com busca, agrupado por mês (L1 e L3 mudam só a aparência). */
function Historico({ k, linhaDoTempo = false }: { k: KP; linhaDoTempo?: boolean }) {
  const grupos = porMes(k.hist)
  return (
    <section className={'nv-p-hist' + (linhaDoTempo ? ' tempo' : '')} id="nv-p-hist" aria-label="Histórico de vistorias">
      <div className="nv-p1-cab"><h2>{linhaDoTempo ? 'Linha do tempo' : 'Histórico'}</h2><small>{plural(k.hist.length, 'visita', 'visitas')}</small></div>
      <Busca k={k} />
      {!k.hist.length && <p className="nv-p-nada">{k.busca ? `Nada com “${k.busca}”.` : 'Nenhuma vistoria concluída neste recorte.'}</p>}
      {grupos.map(([mes, vs]) => (
        <div key={mes} className="nv-p-mes">
          <h3>{mes}</h3>
          <ul>
            {vs.map((v) => (
              <li key={v.id}><button type="button" className={'nv-p-hi toque ' + SIT[v.nivel]} onClick={() => k.abrir(v)}>
                <span className="nv-p-hi-dia"><b>{v.data.slice(8, 10)}</b><small>{new Date(v.data.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</small></span>
                <span className="nv-cresce"><b>{v.local.nome}</b><small>{modoDe(v.modo).curto} · {v.id}{v.origem === 'aparelho' ? ' · neste aparelho' : ''}</small></span>
                <Nota v={v} />
              </button></li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

// ---------------------------------------------------------------- Linha 2 · Escuro · comando
type Aba = 'ranking' | 'problemas' | 'historico'
function Painel2({ k }: { k: KP }) {
  const { b } = k
  const [aba, setAba] = useState<Aba>(k.secao === 'historico' ? 'historico' : 'ranking')
  const max = Math.max(1, ...b.ocorrencias.map((o) => o.locais))
  const tot = b.boas + b.regulares + b.pessimas
  const abas: [Aba, string, number][] = [['ranking', 'Ranking', b.linhas.length], ['problemas', 'Problemas', b.ocorrencias.length], ['historico', 'Histórico', k.hist.length]]
  return (
    <>
      <div className="nv-i2-luz" aria-hidden="true" />
      {k.topo ?? <>
      <header className="nv-p-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
        <div className="nv-cresce"><small className="nv-mono">PAINEL · {k.regiao ? k.regiao.toUpperCase() : 'GERAL MACEIÓ'}</small><h1>{k.pasta ? k.pasta.sigla : 'Rede'}</h1></div>
        <button type="button" className="nv-p2-exp toque" onClick={() => { tocar(); k.setFolha({ t: 'boletim' }) }} disabled={k.carregando}><Ic n="baixar" t={18} /><span className="nv-mono">BOLETIM</span></button>
      </header>
      <div className="nv-p2-pastas" role="radiogroup" aria-label="Pasta">
        {[null, ...k.op.pastas].map((p) => {
          const on = (p?.orgao ?? '') === k.orgao
          const pct = p ? (p.vistorias ? Math.round((p.bom / p.vistorias) * 100) : 0) : k.op.conformidade
          return (
            <button key={p?.orgao ?? 'rede'} type="button" role="radio" aria-checked={on} className={'nv-p2-pasta toque' + (on ? ' on' : '')} style={{ '--c': p?.cor ?? '#8fb8ff' } as CSSProperties} onClick={() => k.escolherPasta(p?.orgao ?? '')}>
              <b className="nv-mono">{p?.sigla ?? 'REDE'}</b><span className="nv-mono">{pct}%</span><i style={{ width: `${pct}%` }} />
            </button>
          )
        })}
      </div>
      </>}
      <Vazio k={k} />
      {!k.carregando && <>
        {k.topo && <button type="button" className="nv-p2-exp nv-p2-exp-fixo toque" onClick={() => { tocar(); k.setFolha({ t: 'boletim' }) }}><Ic n="baixar" t={18} /><span className="nv-mono">BOLETIM DA {k.pasta?.sigla}</span></button>}
        <div className="nv-p2-kpis">
          <span><b className="nv-mono">{b.conformidade}%</b><small className="nv-mono">CONFORMES</small></span>
          <span><b className="nv-mono rosa">{b.pessimas}</b><small className="nv-mono">PÉSSIMAS</small></span>
          <span><b className="nv-mono ambar">{b.regulares}</b><small className="nv-mono">REGULARES</small></span>
          <button type="button" className="toque" onClick={() => { if (b.faltam.length) { tocar(); k.setFolha({ t: 'faltam' }) } }} aria-label={`Cobertura: ${b.vistoriados} de ${b.locaisTotal}. Ver quem falta`}>
            <b className="nv-mono">{b.vistoriados}<small>/{b.locaisTotal}</small></b><small className="nv-mono">COBERTURA</small>
          </button>
        </div>
        {tot > 0 && <div className="nv-p2-faixa" aria-hidden="true">
          {b.boas > 0 && <i className="bom" style={{ flex: b.boas }} />}{b.regulares > 0 && <i className="regular" style={{ flex: b.regulares }} />}{b.pessimas > 0 && <i className="pessimo" style={{ flex: b.pessimas }} />}
        </div>}
        {b.regioes.length > 0 && <Chips itens={chipsRegioes(k)} val={k.regiao} mudar={k.escolherRegiao} rotulo="Região" classe="nv-p-chips-reg" />}
        <div className="nv-p2-abas" role="tablist" aria-label="O que ver">
          {abas.map(([id, t, n]) => (
            <button key={id} type="button" role="tab" id={`nv-p2-aba-${id}`} aria-selected={aba === id} aria-controls="nv-p2-painel" className={'toque' + (aba === id ? ' on' : '')} onClick={() => { tocar(); setAba(id) }}>{t}<small className="nv-mono">{n}</small></button>
          ))}
        </div>
        <div id="nv-p2-painel" role="tabpanel" aria-labelledby={`nv-p2-aba-${aba}`} className="nv-p2-painel" key={aba}>
          {aba === 'ranking' && <>
            {!b.linhas.length && <p className="nv-p-nada">Nenhuma vistoria concluída neste recorte.</p>}
            <ol className="nv-p2-rank">
              {b.linhas.map((l, i) => (
                <li key={l.v.id}>
                  {i === b.criticas.length && i > 0 && <span className="nv-p2-div nv-mono">REFERÊNCIA · BOAS</span>}
                  <button type="button" className={'nv-p2-ln toque ' + SIT[l.v.nivel]} onClick={() => k.abrir(l.v)}>
                    <span className="nv-p2-pos nv-mono">{String(i + 1).padStart(2, '0')}</span>
                    <span className="nv-cresce"><b>{l.v.local.nome}</b><small className="nv-mono">{(l.v.local.regiao || l.v.sigla).toUpperCase()} · {l.v.data.slice(8, 10)}/{l.v.data.slice(5, 7)}{l.reincidente > 1 ? ` · REINC ${l.reincidente}×` : ''}</small></span>
                    <span className="nv-p2-ind"><b className="nv-mono">{l.v.pontos}</b><Medidor v={l.v} /><Tendencia l={l} mono /></span>
                  </button>
                </li>
              ))}
            </ol>
          </>}
          {aba === 'problemas' && <>
            {!b.ocorrencias.length && <p className="nv-p-nada">Nenhum problema nas últimas visitas.</p>}
            <ul className="nv-p2-oc">
              {b.ocorrencias.map((o, i) => (
                <li key={o.item}>
                  <span className="nv-p2-pos nv-mono">{String(i + 1).padStart(2, '0')}</span>
                  <div className="nv-cresce">
                    <div className="nv-p2-oc-a"><b>{o.item}</b><span className="nv-mono">{o.locais}×</span></div>
                    <span className="nv-p-pilha"><i className="pessimo" style={{ width: `${(o.pessimo / max) * 100}%` }} /><i className="regular" style={{ width: `${(o.regular / max) * 100}%` }} /></span>
                    <small className="nv-mono">{o.pessimo} PÉSSIMO · {o.regular} REGULAR{o.categoria ? ` · ${o.categoria.toUpperCase()}` : ''}</small>
                    {o.impacto && <small>{o.impacto}</small>}
                  </div>
                </li>
              ))}
            </ul>
          </>}
          {aba === 'historico' && <section id="nv-p-hist" aria-label="Histórico de vistorias">
            <Busca k={k} classe="nv-mono" />
            {!k.hist.length && <p className="nv-p-nada">{k.busca ? `Nada com “${k.busca}”.` : 'Nenhuma vistoria concluída neste recorte.'}</p>}
            <ul className="nv-p2-log">
              {k.hist.map((v) => (
                <li key={v.id}><button type="button" className={'toque ' + SIT[v.nivel]} onClick={() => k.abrir(v)}>
                  <span className="nv-mono nv-p2-data">{v.data.slice(8, 10)}/{v.data.slice(5, 7)}</span>
                  <span className="nv-cresce"><b>{v.local.nome}</b><small className="nv-mono">{v.id} · {modoDe(v.modo).curto.toUpperCase()}</small></span>
                  <i className="nv-p2-ponto" aria-label={v.nivel} />
                </button></li>
              ))}
            </ul>
          </section>}
        </div>
      </>}
    </>
  )
}

// ---------------------------------------------------------------- Linha 3 · Cor do cliente · briefing
function Painel3({ k }: { k: KP }) {
  const { b } = k
  const urg = b.criticas[0]
  const oc = b.ocorrencias[0]
  return (
    <>
      {k.topo}
      <header className={'nv-p3-cab' + (k.topo ? ' fixo' : '')}>
        {!k.topo && <>
          <div className="nv-p3-a">
            <button type="button" className="nv-c3-redondo toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
            <button type="button" className="nv-p3-troca toque" onClick={() => { tocar(); k.setFolha({ t: 'pastas' }) }} aria-haspopup="dialog">{k.pasta?.sigla ?? 'Todas as pastas'}<Ic n="baixo" t={16} /></button>
          </div>
          <small>Painel</small>
          <h1>{nomeEscopo(k)}</h1>
        </>}
        {!k.carregando && <div className="nv-p3-num">
          <Rosca b={b} t={92} w={10} escuro={!k.topo} />
          <span><b>{b.boas}</b>boas</span><span><b>{b.regulares}</b>regulares</span><span><b className="rosa">{b.pessimas}</b>péssimas</span>
        </div>}
        {b.regioes.length > 0 && <Chips itens={chipsRegioes(k)} val={k.regiao} mudar={k.escolherRegiao} rotulo="Região" classe="nv-p3-reg" />}
      </header>
      <div className="nv-p3-corpo">
        <Vazio k={k} />
        {!k.carregando && <>
          <section aria-label="O que você precisa saber">
            <div className="nv-p1-cab"><h2>O que você precisa saber</h2></div>
            <div className="nv-p3-cartoes">
              <button type="button" className={'nv-p3-cartao toque ' + (urg ? SIT[urg.v.nivel] : 'bom')} onClick={() => urg && k.abrir(urg.v)} disabled={!urg}>
                <small>Mais urgente</small>
                {urg ? <><b>{urg.v.local.nome}</b><span>{urg.v.nivel}, índice {urg.v.pontos}{urg.reincidente > 1 ? `, péssima ${urg.reincidente} vezes em 90 dias` : ''}</span><em>Abrir relatório<Ic n="seta" t={15} /></em></> : <><b>Nada urgente</b><span>Nenhum local regular ou péssimo.</span></>}
              </button>
              <div className="nv-p3-cartao rep">
                <small>Mais se repete</small>
                {oc ? <><b>{oc.item}</b><span>{plural(oc.locais, 'local', 'locais')}{oc.pessimo ? `, ${oc.pessimo} péssimo` : ''}</span>{oc.impacto && <span className="nv-p3-imp">{oc.impacto}</span>}</> : <><b>Nenhum</b><span>Sem problema repetido.</span></>}
              </div>
              <button type="button" className="nv-p3-cartao cob toque" onClick={() => { if (b.faltam.length) { tocar(); k.setFolha({ t: 'faltam' }) } }}>
                <small>Cobertura</small>
                <b>{b.vistoriados} de {b.locaisTotal}</b>
                <span>{b.faltam.length ? `${plural(b.faltam.length, 'local nunca vistoriado', 'locais nunca vistoriados')}` : 'Todos já vistoriados'}</span>
                {b.faltam.length > 0 && <em>Ver quais<Ic n="seta" t={15} /></em>}
              </button>
            </div>
          </section>
          <section aria-label="Ordem de prioridade">
            <div className="nv-p1-cab"><h2>Ordem de prioridade</h2><small className="nv-ia"><Ic n="brilho" t={14} />pela nota da IA</small></div>
            {!b.criticas.length && <p className="nv-p-nada"><Ic n="ok" t={18} />Nenhum local pedindo ação.</p>}
            <div className="nv-col nv-gap8">
              {b.criticas.map((l, i) => (
                <article key={l.v.id} className={'nv-p3-prio ' + SIT[l.v.nivel]}>
                  <div className="nv-p3-prio-a"><span className="nv-p3-n">{i + 1}</span><span className="nv-cresce"><b>{l.v.local.nome}</b><small>{l.v.local.regiao || l.v.sigla} · {haQuanto(l.v.data)}</small></span><Nota v={l.v} /></div>
                  {l.v.problemas.length > 0 && <p>{l.v.problemas.slice(0, 2).map((p) => p.item).join(' e ')}: {l.v.problemas[0].descricao}</p>}
                  <div className="nv-p3-prio-b"><span className="nv-p-tag">índice {l.v.pontos}</span><Tendencia l={l} /><Reinc l={l} /><button type="button" className={'nv-p3-abrir toque' + (i === 0 ? ' forte' : '')} onClick={() => k.abrir(l.v)}>Abrir relatório</button></div>
                </article>
              ))}
            </div>
          </section>
          {b.melhores.length > 0 && <section aria-label="Bem avaliados">
            <div className="nv-p1-cab"><h2>Bem avaliados</h2><small>referência</small></div>
            <div className="nv-p3-bons">
              {b.melhores.map((l) => <button key={l.v.id} type="button" className="toque" onClick={() => k.abrir(l.v)}><Ic n="ok" t={15} w={2.4} />{l.v.local.nome}</button>)}
            </div>
          </section>}
          <Historico k={k} linhaDoTempo />
          <section className="nv-p3-bol" aria-label="Boletim">
            <div><small>Consolidado</small><b>Boletim {k.pasta ? `da ${k.pasta.sigla}` : 'da rede'}</b><span>Os números, quem pede ação e todas as visitas, num PDF com a sua marca d'água.</span></div>
            <button type="button" className="toque" onClick={() => { tocar(); k.setFolha({ t: 'boletim' }) }}>Montar o boletim<Ic n="seta" t={18} /></button>
          </section>
        </>}
      </div>
    </>
  )
}
function EscolherPasta({ k, fechar }: { k: KP; fechar: () => void }) {
  return (
    <>
      <h2>Ver qual pasta</h2>
      <p className="nv-folha-sub">Cada pasta vê só os seus locais e visitas.</p>
      <div className="nv-col nv-gap8">
        {[null, ...k.op.pastas].map((p) => (
          <button key={p?.orgao ?? 'rede'} type="button" className={'nv-linha-folha toque' + ((p?.orgao ?? '') === k.orgao ? ' on' : '')} aria-pressed={(p?.orgao ?? '') === k.orgao} onClick={() => { k.escolherPasta(p?.orgao ?? ''); fechar() }}>
            <span className="nv-p-ic" style={{ '--c': p?.cor ?? '#103656' } as CSSProperties}><Ic n={p?.icone ?? 'grade'} t={18} /></span>
            <span className="nv-cresce"><b>{p ? p.sigla : 'Todas as pastas'}</b><small>{p ? `${p.nome} · ${plural(p.vistorias, 'vistoria', 'vistorias')}` : 'A rede inteira'}</small></span>
            {(p?.orgao ?? '') === k.orgao && <Ic n="ok" />}
          </button>
        ))}
      </div>
    </>
  )
}

// ---------------------------------------------------------------- folhas
function FolhaP({ rotulo, fechar, children }: { rotulo: string; fechar: () => void; children: ReactNode }) {
  useEsc(fechar)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div className="nv-folha-fundo" onClick={fechar}>
      <section ref={ref} tabIndex={-1} className="nv-folha nv-p-folha" role="dialog" aria-modal="true" aria-label={rotulo} onClick={(e) => e.stopPropagation()}>
        <span className="nv-folha-alca" aria-hidden="true" />
        <button type="button" className="nv-p-fechar toque" aria-label="Fechar" onClick={() => { tocar(); fechar() }}><Ic n="fechar" t={18} /></button>
        {children}
      </section>
    </div>
  )
}
function Faltam({ b, pasta }: { b: Panorama; pasta: Pasta | null }) {
  return (
    <>
      <h2>Faltam vistoriar</h2>
      <p className="nv-folha-sub">{plural(b.faltam.length, 'local', 'locais')} {pasta ? `da ${pasta.sigla}` : 'da rede'} ainda sem nenhuma visita concluída.</p>
      <ul className="nv-p-faltam">
        {b.faltam.map((l: Local) => <li key={l.id}><b>{l.nome}</b><small>{[l.regiao, l.tipo, l.codigo].filter(Boolean).join(' · ')}</small></li>)}
      </ul>
    </>
  )
}

type Baixa = { t: 'pronto' } | { t: 'gerando'; passo: string } | { t: 'feito'; paginas: number; codigo: string; em: string } | { t: 'erro' }
/** Entrega o PDF: compartilhar no celular (WhatsApp, Drive, e-mail) ou baixar no computador. */
async function entregar(bytes: Uint8Array, nome: string) {
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
  const arq = new File([blob], nome, { type: 'application/pdf' })
  try { if (navigator.canShare?.({ files: [arq] })) { await navigator.share({ files: [arq], title: nome }); return } } catch (e) { if ((e as Error)?.name === 'AbortError') return }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = nome; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function Acoes({ estado, baixar, copiar, whats, rotulo }: { estado: Baixa; baixar: () => void; copiar: () => void; whats: () => void; rotulo: string }) {
  return (
    <div className="nv-p-acoes">
      <button type="button" className="nv-p-baixar toque" onClick={baixar} disabled={estado.t === 'gerando'} aria-busy={estado.t === 'gerando'}>
        {estado.t === 'gerando' ? <><span className="nv-gira" />{estado.passo}</> : <><Ic n="baixar" />{rotulo}</>}
      </button>
      <div className="nv-p-acoes2">
        <button type="button" className="toque" onClick={whats}><Ic n="whatsapp" />WhatsApp</button>
        <button type="button" className="toque" onClick={copiar}><Ic n="copiar" />Copiar resumo</button>
      </div>
      <p className="nv-p-estado" role="status" aria-live="polite">
        {estado.t === 'feito' ? <><Ic n="ok" t={16} />PDF de {plural(estado.paginas, 'página', 'páginas')}, com o seu nome na borda de todas. Código {estado.codigo}.</>
          : estado.t === 'erro' ? 'Não deu para montar o PDF neste aparelho. Tente de novo.' : ''}
      </p>
    </div>
  )
}

function DocVisita({ v, op, usuario, aviso }: { v: Visto; op: Op; usuario: Usuario; aviso: (t: string) => void }) {
  const pasta = op.pastas.find((p) => p.orgao === v.orgao)!
  const ver = useMemo(() => veredito(v.coleta, v.perguntas), [v])
  const m = modoDe(v.modo)
  const resumo = useMemo(() => resumoTexto(v.coleta, pasta, v.local.nome, ver, v.id), [v, pasta, ver])
  const [estado, setEstado] = useState<Baixa>({ t: 'pronto' })
  const bons = v.coleta.ambientes.filter((a) => a.ia?.situacao === 'Bom')
  async function baixar() {
    if (estado.t === 'gerando') return
    tocar()
    const em = new Date().toISOString()
    try {
      setEstado({ t: 'gerando', passo: 'Conferindo a visita' })
      const codigo = await codigoDe(v.coleta, v.id)
      setEstado({ t: 'gerando', passo: ver.fotos ? `Juntando as ${ver.fotos} fotos` : 'Montando as páginas' })
      const { gerarDocumento } = await import('./pdfNovo')
      const vistoriador = v.origem === 'aparelho' ? usuario : { nome: v.vistoriador, email: '' }
      const r = await gerarDocumento({ d: v.coleta, pasta, local: v.local, perguntas: v.perguntas, v: ver, numero: v.id, codigo, vistoriador, extraidoPor: usuario, agora: em })
      registrarNaVisita(v, { por: usuario.nome, email: usuario.email, em, codigo })
      setEstado({ t: 'feito', paginas: r.paginas, codigo, em })
      await entregar(r.bytes, r.nome)
    } catch (e) { console.error(e); setEstado({ t: 'erro' }) }
  }
  const copiar = async () => { tocar(); try { await navigator.clipboard.writeText(resumo); aviso('Resumo copiado') } catch { aviso('Este aparelho não deixou copiar.') } }
  return (
    <div className={'nv-p-doc ' + SIT[v.nivel]}>
      <p className="nv-p-doc-k nv-mono">Relatório nº {v.id}</p>
      <h2>{v.local.nome}</h2>
      <p className="nv-folha-sub">{[m.nome, dataHora(v.data), v.local.regiao, v.vistoriador].filter(Boolean).join(' · ')}</p>
      <div className="nv-p-doc-ver">
        <span className="nv-p-doc-sit"><small>Classificação</small><b>{v.nivel}</b></span>
        <span className="nv-p-doc-ind"><small>Índice</small><b>{v.pontos}<small> de 100</small></b><Medidor v={v} /></span>
        <span className="nv-p-doc-n"><b>{v.pessimos}</b>péssimo{v.pessimos === 1 ? '' : 's'}<b>{v.regulares}</b>regular{v.regulares === 1 ? '' : 'es'}<b>{v.bons}</b>bo{v.bons === 1 ? 'm' : 'ns'}</span>
      </div>
      <p className="nv-p-doc-par">{parecer(v.coleta, ver, m.blocos)}</p>
      {v.problemas.length > 0 && <ul className="nv-p-doc-itens">
        {v.problemas.map((p) => (
          <li key={p.item} className={p.situacao === 'Péssimo' ? 'pessimo' : 'regular'}><i /><span><b>{p.item}{p.categoria ? <small> · {p.categoria}</small> : null}</b><span>{p.descricao}</span></span></li>
        ))}
      </ul>}
      {bons.length > 0 && <p className="nv-p-doc-bons"><Ic n="ok" t={16} />Bom: {bons.map((a) => a.nome).join(', ')}</p>}
      <p className="nv-p-doc-orig">{v.origem === 'aparelho' ? 'Feita neste aparelho: o PDF leva todas as fotos no Anexo I e os documentos no Anexo II.' : v.origem === 'exemplo' ? 'Visita de exemplo da prévia, sem fotos.' : 'Visita lida do sistema: as fotos ficam no relatório original.'}</p>
      <Acoes estado={estado} baixar={() => void baixar()} copiar={() => void copiar()} whats={() => { tocar(); abrirWhatsApp(resumo) }} rotulo="Baixar o relatório em PDF" />
    </div>
  )
}

function DocBoletim({ k, dados, usuario }: { k: KP; dados: ReturnType<typeof usePainel>; usuario: Usuario }) {
  const [periodo, setPeriodo] = useState<Periodo>(0)
  const b = useMemo(() => panorama(dados.vistos, dados.unidades, { orgao: k.orgao, regiao: k.regiao, desde: desdeDe(periodo) }), [dados, k.orgao, k.regiao, periodo])
  const numero = useMemo(() => numeroBoletim(k.pasta, k.regiao, periodo, b), [k.pasta, k.regiao, periodo, b])
  const texto = useMemo(() => textoBoletim(k.pasta, k.regiao, periodo, b, numero), [k.pasta, k.regiao, periodo, b, numero])
  const [estado, setEstado] = useState<Baixa>({ t: 'pronto' })
  const [ext, setExt] = useState(extracoesBoletim)
  useEffect(() => { setEstado((e) => (e.t === 'feito' ? { t: 'pronto' } : e)) }, [numero])
  const pess = b.criticas.filter((x) => x.v.nivel === 'Péssima').length
  const conteudo: [string, string][] = [
    ['Panorama', `${b.conformidade}% conformes · ${b.vistoriados} de ${b.locaisTotal} locais vistoriados`],
    ['Ação imediata', pess ? plural(pess, 'local péssimo', 'locais péssimos') : 'nenhum local péssimo'],
    ['Manutenção e referência', `${b.regulares} regulares · ${b.boas} boas`],
    ['Problemas mais frequentes', b.ocorrencias.length ? `${b.ocorrencias[0].item} em ${plural(b.ocorrencias[0].locais, 'local', 'locais')}${b.ocorrencias.length > 1 ? ` e mais ${b.ocorrencias.length - 1}` : ''}` : 'nenhum'],
    ...(k.pasta && !k.regiao && b.regioes.length > 1 ? [['Por região', `${b.regioes.length} regiões, a pior primeiro`] as [string, string]] : []),
    ...(b.faltam.length ? [['Faltam vistoriar', plural(b.faltam.length, 'local', 'locais')] as [string, string]] : []),
    ['Visitas do período', `${plural(b.visitas.length, 'visita', 'visitas')}, cada uma com o número do relatório`],
  ]
  async function baixar() {
    if (estado.t === 'gerando') return
    tocar()
    const em = new Date().toISOString()
    try {
      setEstado({ t: 'gerando', passo: 'Somando as visitas' })
      const codigo = await codigoBoletim(numero, b)
      setEstado({ t: 'gerando', passo: 'Marcando a borda com o seu nome' })
      const { gerarBoletim } = await import('./pdfBoletim')
      const r = await gerarBoletim({ pasta: k.pasta, regiao: k.regiao, periodo, b, numero, codigo, extraidoPor: usuario, agora: em })
      registrarBoletim({ numero, por: usuario.nome, email: usuario.email, em, codigo })
      setExt(extracoesBoletim())
      setEstado({ t: 'feito', paginas: r.paginas, codigo, em })
      await entregar(r.bytes, r.nome)
    } catch (e) { console.error(e); setEstado({ t: 'erro' }) }
  }
  const copiar = async () => { tocar(); try { await navigator.clipboard.writeText(texto); k.aviso('Boletim copiado') } catch { k.aviso('Este aparelho não deixou copiar.') } }
  return (
    <div className="nv-p-bol">
      <p className="nv-p-doc-k nv-mono">Boletim nº {numero}</p>
      <h2>{k.pasta ? `${k.pasta.nome} (${k.pasta.sigla})` : 'Todas as pastas'}</h2>
      <p className="nv-folha-sub">{k.regiao || 'Geral Maceió'} · {rotuloPeriodo(periodo)}</p>
      <Chips itens={PERIODOS.map((p): [string, string] => [String(p.n), p.t])} val={String(periodo)} mudar={(v) => { tocar(); setPeriodo(Number(v) as Periodo) }} rotulo="Período" />
      <div className="nv-p-bol-a">
        <Rosca b={b} t={104} w={11} />
        <div className="nv-p-bol-kpis">
          <span className="bom"><b>{b.boas}</b>Boas</span><span className="regular"><b>{b.regulares}</b>Regulares</span><span className="pessimo"><b>{b.pessimas}</b>Péssimas</span>
        </div>
      </div>
      <h3 className="nv-p-bol-t">O que vai no PDF</h3>
      <ol className="nv-p-bol-lista">{conteudo.map(([t, s]) => <li key={t}><b>{t}</b><small>{s}</small></li>)}</ol>
      <p className="nv-p-bol-marca"><Ic n="cadeado" t={16} />Cada download leva na borda de todas as páginas o seu nome, e-mail, data e hora com segundos e o código de conferência.</p>
      <Acoes estado={estado} baixar={() => void baixar()} copiar={() => void copiar()} whats={() => { tocar(); abrirWhatsApp(texto) }} rotulo="Baixar o boletim em PDF" />
      {ext.length > 0 && <div className="nv-p-bol-ext">
        <h3 className="nv-p-bol-t">Boletins baixados neste aparelho</h3>
        <ol>{ext.slice(0, 4).map((x) => <li key={x.em + x.numero}><span><b>{x.por}</b><small className="nv-mono">{x.numero}</small></span><small>{dataHora(x.em)}</small></li>)}</ol>
      </div>}
    </div>
  )
}
