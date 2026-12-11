import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import type { DadosChegada } from '../Chegada'
import { DEMO } from '../lib/firebase'
import { enderecoCadastro, textoDistancia } from '../lib/geo'
import { distanciaM, type Situacao } from '../lib/modelo'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import {
  alvoDo, gruposDa, filtrar, itensDoModo, locaisDoModo, modoDe, modoSugerido, nomeDoLocal, novoEstabelecimento, reincidencia, sugeridos, ultima, useLocais,
  type Local, type Locais, type ModoId, type Ponto, type Sugestao,
} from './locais'
import { dataCurta, haQuanto, type Pasta } from './operacao'
import { useChegada, type Chegada } from './useChegada'
import { VISA, roteiroDe } from './roteiros'
import { comTransicao, useEsc } from './movimento'
import { Coleta } from './Coleta'
import type { Usuario } from './relatorio'
import { acharColeta } from './useColeta'
import { AbasPasta, type AbaPasta } from './AbasPasta'
import { Painel } from './Painel'

/**
 * Tipos agrupados (dono 11/12, "Todas"): os da secretaria à vista; os que valem em qualquer secretaria ficam recolhidos
 * num botão só, para a tela não poluir; a em branco sempre por último. Abre sozinho se o tipo escolhido estiver lá dentro.
 */
function useGrupos(sigla: string, modo: ModoId | null) {
  const g = useMemo(() => gruposDa(sigla), [sigla])
  const [mais, setMais] = useState(() => g.gerais.some((x) => x.id === modo))
  // Vigilância Sanitária (dono 11/12): o tipo de estabelecimento vem antes do local; abre sozinho se um deles estiver escolhido
  const [visa, setVisa] = useState(() => g.visa.some((x) => x.id === modo))
  const nomes = g.gerais.map((x) => x.curto).join(', ')
  const lista = [...g.proprios, ...(mais ? g.gerais : []), g.branco]
  return {
    g, mais, nomes, lista, visa, alternar: () => { tocar(); setMais((v) => !v) }, alternarVisa: () => { tocar(); setVisa((v) => !v) },
    /** a Vigilância fica marcada quando um tipo de estabelecimento está escolhido */
    marcado: (id: ModoId) => modo === id || (id === 'sanitaria' && g.visa.some((x) => x.id === modo)),
  }
}
type Grupos = ReturnType<typeof useGrupos>
/** O que a lista de locais diz em cada caso: unidades, ponto na rua ou estabelecimentos da cidade. */
function textosDo(modo: ModoId | null) {
  const alvo = alvoDo(modo)
  if (alvo === 'estabelecimento') return { alvo, coisas: 'estabelecimentos', busca: 'Nome ou CNPJ', avulso: 'Ponto livre pelo GPS', avulsoSub: 'Estabelecimento sem cadastro: vale o GPS de agora' }
  if (alvo === 'ponto') return { alvo, coisas: 'locais', busca: 'Local, código ou bairro', avulso: 'Ponto na rua pelo GPS', avulsoSub: 'Rua, quarteirão ou trecho onde você está agora' }
  return { alvo, coisas: 'locais', busca: 'Local, código ou bairro', avulso: 'Ponto avulso', avulsoSub: 'Registrar onde você está agora, sem local cadastrado' }
}
/** Não achou o estabelecimento? Segue com o nome ou o CNPJ digitado e o GPS de agora (nada vai para o banco). */
function Cadastrar({ busca, p, classe }: { busca: string; p: FluxoProps; classe: string }) {
  const t = busca.trim()
  if (alvoDo(p.modo) !== 'estabelecimento' || t.length < 3) return null
  return (
    <button type="button" className={'nv-v-novo toque ' + classe} onClick={() => p.escolherLocal(novoEstabelecimento(t, p.pasta))}>
      <span className="nv-v-novo-ic" aria-hidden="true"><Ic n="alvo" t={20} /></span>
      <span className="nv-col"><b>Cadastrar “{t}” na hora</b><small>Segue com o que você digitou e o GPS de agora</small></span>
      <Ic n="seta" t={18} />
    </button>
  )
}

/** Quantos blocos o tipo traz; a vistoria em branco não traz nenhum: o vistoriador monta. */
const qtos = (id: ModoId, blocos: string, sigla: string) => (id === 'livre' ? 'monta na hora' : id === 'sanitaria' ? `${VISA.length} tipos de estabelecimento` : `${itensDoModo(id, sigla).length} ${blocos}`)

/*
 * Etapa 2 do rascunho (dono 11/12): ao tocar numa pasta do Início, a visita começa aqui.
 * Ordem do escopo do dono: 1) tipo de visita  2) local (região, busca, ficha e histórico)  3) chegada (GPS + foto do local).
 * As três linhas têm disposições diferentes, não só cores:
 *   1 Claro · passo a passo em páginas, ficha numa folha (no tablet, ao lado)
 *   2 Escuro · comando: tipos em blocos, busca grande, dossiê do local, medidor de distância e deslizar para abrir
 *   3 Cor do cliente · uma página guiada: sugeridos para hoje primeiro, o botão de baixo diz o que falta
 * Voltar do celular volta um passo. Nada é gravado no banco: a coleta (o que grava) é a etapa 3.
 */
type Passo = 'modo' | 'local' | 'chegada' | 'pronto' | 'coleta'
type Props = { linha: Linha; pasta: Pasta; uid?: string; usuario?: Usuario; sair: () => void; /** nome do local de um rascunho do Início: abre direto a coleta dele */ retomar?: string }

const tomNota = (n?: Situacao) => (n === 'Bom' ? 'bom' : n === 'Regular' ? 'regular' : n === 'Péssimo' ? 'pessimo' : 'nunca')
const statusDe = (l: Local) => { const u = ultima(l); return u ? `${u.nota} · ${haQuanto(u.data)}` : 'Nunca vistoriado' }

export function NovaVistoria({ linha, pasta, uid, usuario, sair, retomar }: Props) {
  const dados = useLocais(pasta, uid)
  const sugerido = useMemo(() => modoSugerido(pasta.sigla, dados.locais.flatMap((l) => l.historico)), [dados.locais, pasta.sigla])
  const [passo, setPasso] = useState<Passo>('modo')
  const [modo, setModo] = useState<ModoId | null>(null)
  const [local, setLocal] = useState<Local | null>(null)
  const [fim, setFim] = useState<DadosChegada | null>(null)
  const [aviso, setAviso] = useState('')
  // antes da vistoria, como no modelo do dono: a pasta tem duas abas, Nova vistoria e Ranking e histórico
  const [aba, setAba] = useState<AbaPasta>('vistoria')
  const ganchoPainel = useRef<(() => boolean) | null>(null)
  const mudarAba = (a: AbaPasta) => comTransicao(() => { setAba(a); scrollTo({ top: 0 }) })
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 3200); return () => clearTimeout(t) }, [aviso])

  const ir = (p: Passo) => comTransicao(() => { setPasso(p); if (linha !== 3) scrollTo({ top: 0 }) })
  // trocou para um tipo que visita outro tipo de lugar (unidade, rua ou estabelecimento): o local é escolhido de novo
  const escolherModo = (m: ModoId) => {
    tocar(); setModo(m)
    const vale = local && locaisDoModo(m, dados, pasta).locais.some((x) => x.id === local.id)
    if (local && !vale) setLocal(null)
    ir(vale ? 'chegada' : 'local')
  }
  const dadosDoModo = useMemo(() => locaisDoModo(modo, dados, pasta), [modo, dados, pasta])
  const escolherLocal = (l: Local) => { tocar(); setLocal(l); ir('chegada') }
  const abrir = (d: DadosChegada | null) => { if (!d) return; tocar(); setFim(d); ir('pronto') }
  const emBreve = (t: string) => { tocar(); setAviso(t) }
  // etapa 3: a coleta guarda o rascunho no aparelho; retomar abre no tipo de visita que estava salvo
  const gancho = useRef<(() => boolean) | null>(null)
  const abrirColeta = (l: Local, m?: ModoId) => {
    const salvo = acharColeta(pasta.orgao, l.id)
    setLocal(l); setModo(m ?? salvo?.modo ?? sugerido); setFim(null); ir('coleta')
  }
  const retomarLocal = (l: Local) => { tocar(); abrirColeta(l) }
  const esperando = useRef(retomar)
  useEffect(() => {
    if (!esperando.current || dados.carregando) return
    const l = dados.locais.find((x) => x.nome === esperando.current)
      ?? VISA.flatMap((v) => locaisDoModo(v.id, dados, pasta).locais).find((x) => x.nome === esperando.current)
    esperando.current = undefined
    if (l) abrirColeta(l); else setAviso('Esse rascunho não está mais na lista de locais')
  }, [dados.carregando, dados.locais])

  // voltar um passo; false = sai da nova vistoria
  const voltarUm = (): boolean => {
    if (aba === 'ranking') { if (!ganchoPainel.current?.()) mudarAba('vistoria'); return true }
    if (passo === 'coleta') return gancho.current?.() ?? false
    if (passo === 'chegada') { ir('local'); return true }
    if (passo === 'local') { ir('modo'); return true }
    return false
  }
  // botão voltar do celular = um passo atrás (uma entrada no histórico enquanto a visita está aberta)
  const voltarRef = useRef(voltarUm)
  voltarRef.current = voltarUm
  const saindo = useRef(false)
  useEffect(() => {
    try { history.pushState({ nv: 'visita' }, '') } catch { /* sem histórico */ }
    const f = () => {
      if (!saindo.current && voltarRef.current()) { try { history.pushState({ nv: 'visita' }, '') } catch { /* idem */ } }
      else sair()
    }
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [])
  const fechar = () => { tocar(); saindo.current = true; try { history.back() } catch { sair() } }
  const voltar = () => { tocar(); if (!voltarUm()) fechar() }

  const abas = <AbasPasta linha={linha} pasta={pasta} aba={aba} mudar={mudarAba} />
  const props: FluxoProps = { pasta, dados: dadosDoModo, sugerido, passo, modo, local, escolherModo, escolherLocal, abrir, voltar, fechar, emBreve, ir, retomarLocal, abas }
  const estilo = { '--c': pasta.cor } as CSSProperties
  if (passo === 'coleta' && local && modo) {
    return <Coleta key={local.id + modo} linha={linha} pasta={pasta} local={local} modo={modo} chegada={fim} sair={fechar} gancho={gancho} usuario={usuario} />
  }
  if (aba === 'ranking' && passo === 'modo') {
    return (
      <div className={`nv-vr nv-vr${linha}`} style={estilo}>
        <Painel linha={linha} op={{ pastas: [pasta], conformidade: pasta.vistorias ? Math.round((pasta.bom / pasta.vistorias) * 100) : 0 }}
          usuario={usuario ?? { nome: 'Vistoriador', email: '' }} foco={{ orgao: pasta.orgao }} sair={fechar} gancho={ganchoPainel}
          topo={<TopoPasta linha={linha} pasta={pasta} fechar={fechar} abas={abas} />} />
      </div>
    )
  }
  return (
    <div className={`nv-v nv-v${linha}`} style={estilo}>
      {esperando.current && dados.carregando
        ? <Esqueleto />
        : passo === 'pronto' && fim && local && modo
        ? <Pronto linha={linha} pasta={pasta} local={local} modo={modo} d={fim} fechar={fechar} comecar={() => { tocar(); ir('coleta') }} />
        : linha === 2 ? <Fluxo2 {...props} /> : linha === 3 ? <Fluxo3 {...props} /> : <Fluxo1 {...props} />}
      {aviso && (
        <div className="nv-aviso" role="status">
          <span><b>{aviso}</b></span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}><Ic n="fechar" /></button>
        </div>
      )}
    </div>
  )
}

type FluxoProps = {
  pasta: Pasta; dados: Locais; sugerido: ModoId; passo: Passo; modo: ModoId | null; local: Local | null
  escolherModo: (m: ModoId) => void; escolherLocal: (l: Local) => void; abrir: (d: DadosChegada | null) => void
  voltar: () => void; fechar: () => void; emBreve: (t: string) => void; ir: (p: Passo) => void; retomarLocal: (l: Local) => void
  /** abas da pasta (Nova vistoria · Ranking e histórico), só no primeiro passo, antes da vistoria */ abas: ReactNode
}

/** Os tipos de estabelecimento da Vigilância, logo abaixo dela; cada linha usa o desenho dos tipos da sua linha. */
function Visa({ gr, modo, escolher, classe, linha }: { gr: Grupos; modo: ModoId | null; escolher: (m: ModoId) => void; classe: string; linha: 1 | 2 | 3 }) {
  return (
    <div className={`nv-v-visas nv-v-visas${linha}`} role="radiogroup" aria-label="Tipo de estabelecimento">
      <p className="nv-v-visas-tit">Que tipo de estabelecimento?</p>
      {gr.g.visa.map((v, i) => (
        <button key={v.id} type="button" role="radio" aria-checked={modo === v.id} className={classe + ' toque geral nv-v-visa-item' + (modo === v.id ? ' on' : '')}
          style={{ '--m': v.cor, animationDelay: `${i * 35}ms` } as CSSProperties} onClick={() => escolher(v.id)}>
          <span className={linha === 3 ? undefined : `nv-v${linha}-modo-ic`}><Ic n={v.icone} t={linha === 3 ? 20 : 22} /></span>
          <span className="nv-col nv-cresce"><b>{v.curto}</b><small>{v.sub}</small></span>
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- peças comuns
/** Busca, região e "perto de mim" da lista de locais. */
function useLista(dados: Locais) {
  const [busca, setBusca] = useState('')
  const [regiao, setRegiao] = useState('')
  const [perto, setPerto] = useState<Ponto | null>(null)
  const [buscandoPerto, setBuscandoPerto] = useState(false)
  const [erroPerto, setErroPerto] = useState('')
  const pedirPerto = () => {
    tocar()
    if (perto) { setPerto(null); return }
    setBuscandoPerto(true); setErroPerto('')
    const falhou = () => { setBuscandoPerto(false); if (DEMO) setPerto({ lat: -9.6498, lng: -35.7089 }); else setErroPerto('Não deu para achar a sua localização agora.') }
    if (!('geolocation' in navigator)) { falhou(); return }
    navigator.geolocation.getCurrentPosition((p) => { setPerto({ lat: p.coords.latitude, lng: p.coords.longitude }); setBuscandoPerto(false) }, falhou, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 })
  }
  const distDe = (l: Local) => (perto && l.referencia ? distanciaM(perto, l.referencia) : null)
  const visiveis = useMemo(() => {
    const f = filtrar(dados.locais, busca, regiao)
    const avulso = f.filter((l) => l.avulso), resto = f.filter((l) => !l.avulso)
    if (perto) resto.sort((a, b) => (distDe(a) ?? 1e9) - (distDe(b) ?? 1e9))
    return { avulso: avulso[0], resto }
  }, [dados.locais, busca, regiao, perto])
  const total = dados.locais.filter((l) => !l.avulso).length
  return { busca, setBusca, regiao, setRegiao, perto, pedirPerto, buscandoPerto, erroPerto, distDe, ...visiveis, total }
}
type Lista = ReturnType<typeof useLista>

function Chips({ lista, regioes, classe }: { lista: Lista; regioes: string[]; classe: string }) {
  return (
    <div className={classe} role="toolbar" aria-label="Filtrar locais">
      <button type="button" className={'toque' + (lista.perto ? ' on' : '')} aria-pressed={Boolean(lista.perto)} onClick={lista.pedirPerto}>
        {lista.buscandoPerto ? <span className="nv-gira nv-gira-p" aria-hidden="true" /> : <Ic n="alvo" t={16} />}Perto de mim
      </button>
      <button type="button" className={'toque' + (!lista.regiao ? ' on' : '')} aria-pressed={!lista.regiao} onClick={() => { tocar(); lista.setRegiao('') }}>Todas</button>
      {regioes.map((r) => (
        <button key={r} type="button" className={'toque' + (lista.regiao === r ? ' on' : '')} aria-pressed={lista.regiao === r} onClick={() => { tocar(); lista.setRegiao(lista.regiao === r ? '' : r) }}>{r}</button>
      ))}
    </div>
  )
}

function CampoBusca({ lista, classe, rotulo }: { lista: Lista; classe: string; rotulo: string }) {
  return (
    <label className={classe}>
      <Ic n="busca" t={18} />
      <input type="search" enterKeyHint="search" autoComplete="off" placeholder={rotulo} aria-label={rotulo} value={lista.busca} onChange={(e) => lista.setBusca(e.target.value)} />
      {lista.busca && <button type="button" aria-label="Limpar busca" onClick={() => lista.setBusca('')}><Ic n="fechar" t={16} /></button>}
    </label>
  )
}

function Ficha({ l }: { l: Local }) {
  const r = reincidencia(l)
  const hist = [...l.historico].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 4)
  return (
    <div className="nv-ficha">
      {r >= 2 && <p className="nv-ficha-alerta"><Ic n="alerta" t={18} />Reincidente: saiu Péssimo {r} vezes em 90 dias</p>}
      {l.rascunho && <p className="nv-ficha-rasc"><Ic n="doc" t={18} />Você tem um rascunho aqui: {l.rascunho.feitos} de {l.rascunho.total} ambientes</p>}
      <dl className="nv-ficha-dados">
        {l.codigo && <div><dt>Código</dt><dd className="nv-mono">{l.codigo}</dd></div>}
        {l.regiao && <div><dt>Região</dt><dd>{l.regiao}</dd></div>}
        {l.horario && <div><dt>Funciona</dt><dd>{l.horario}</dd></div>}
        {l.responsavel && <div><dt>Responsável</dt><dd>{l.responsavel}</dd></div>}
        <div className="nv-ficha-largo"><dt>Endereço</dt><dd>{enderecoCadastro(l.unidade)}</dd></div>
      </dl>
      <h3 className="nv-ficha-tit"><Ic n="historico" t={16} />Histórico</h3>
      {hist.length
        ? <ol className="nv-ficha-hist">{hist.map((v, i) => (
          <li key={i}><i className={'nv-nota ' + tomNota(v.nota)} aria-hidden="true" /><b>{v.nota}</b><small>{dataCurta(v.data)}{v.modo ? ` · ${modoDe(v.modo).curto}` : ''}</small></li>
        ))}</ol>
        : <p className="nv-ficha-vazio">Primeira visita a este local.</p>}
    </div>
  )
}

/** O que a câmera precisa: o campo de foto do app de hoje (câmera de trás) e, na prévia, a foto de exemplo. */
function CampoFoto({ c, entrada }: { c: Chegada; entrada: RefObject<HTMLInputElement | null> }) {
  return <input ref={entrada} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void c.usarFoto(f) }} />
}
function textoGps(c: Chegada, avulso?: boolean) {
  if (!c.gps) return c.buscando ? 'Procurando o GPS…' : 'GPS desligado'
  const prec = `precisão ${Math.round(c.gps.precisao)} m`
  if (avulso) return `GPS ok · ${prec}`
  if (c.fora) return `Fora do local · ${c.distTxt}`
  return c.distTxt ? `No local · ${c.distTxt} · ${prec}` : `GPS ok · ${prec}`
}
function Avisos({ c, avulso, classe }: { c: Chegada; avulso?: boolean; classe: string }) {
  return <>
    {c.erroGps && <p className={classe + ' nv-v-erro'} role="alert">{c.erroGps} <button type="button" className="toque" onClick={c.tentarDeNovo}>Tentar de novo</button></p>}
    {c.fora && !avulso && <p className={classe + ' nv-v-fora'}>Você está a {c.distTxt} {c.referenciaDe}. A vistoria pode ser aberta, mas o relatório vai mostrar "foto tirada fora da unidade".</p>}
    {c.previa && (
      <p className="nv-v-previa">
        <span>Só na prévia</span>
        <button type="button" className="toque" onClick={() => c.simular(true)}>Posição no local</button>
        {!avulso && <button type="button" className="toque" onClick={() => c.simular(false)}>Posição fora</button>}
        <button type="button" className="toque" disabled={!c.gps || c.preparando} onClick={() => void c.fotoExemplo()}>Foto de exemplo</button>
      </p>
    )}
  </>
}
function Enderecos({ c, l, classe }: { c: Chegada; l: Local; classe: string }) {
  return (
    <dl className={classe}>
      <div><dt>Você está em</dt><dd>{c.endAqui ?? (c.gps ? `${c.gps.lat.toFixed(5)}, ${c.gps.lng.toFixed(5)}` : '…')}</dd></div>
      {!l.avulso && <div><dt>Endereço do local</dt><dd>{enderecoCadastro(l.unidade)}</dd></div>}
    </dl>
  )
}

/** Deslizar para abrir (linha 2): evita abrir sem querer com o celular na mão; no teclado, Enter abre. */
function Deslizar({ rotulo, ativo, ok }: { rotulo: string; ativo: boolean; ok: () => void }) {
  const trilho = useRef<HTMLDivElement>(null)
  const ini = useRef<number | null>(null)
  const [x, setX] = useState(0)
  const max = () => Math.max(1, (trilho.current?.clientWidth ?? 320) - 64)
  const soltar = () => {
    if (ini.current == null) return
    ini.current = null
    if (x >= max() * 0.88) { setX(max()); ok() } else setX(0)
  }
  useEffect(() => { if (!ativo) setX(0) }, [ativo])
  return (
    <div ref={trilho} className={'nv-desliza' + (ativo ? ' ativo' : '')} style={{ '--x': `${x}px`, '--p': x / max() } as CSSProperties}>
      <span className="nv-desliza-txt" aria-hidden="true">{rotulo}</span>
      <button type="button" className="nv-desliza-bola" disabled={!ativo} aria-label={`${rotulo}. Deslize para a direita ou aperte Enter`}
        onPointerDown={(e) => { if (!ativo) return; e.currentTarget.setPointerCapture(e.pointerId); ini.current = e.clientX - x; tocar() }}
        onPointerMove={(e) => { if (ini.current != null) setX(Math.min(max(), Math.max(0, e.clientX - ini.current))) }}
        onPointerUp={soltar} onPointerCancel={() => { ini.current = null; setX(0) }}
        onClick={(e) => { if (e.detail === 0 && ativo) ok() }}>
        <Ic n="seta" t={22} w={2.2} />
      </button>
    </div>
  )
}

// ================================================================ Linha 1 · Claro: passo a passo em páginas
function Fluxo1(p: FluxoProps) {
  const { pasta, passo, modo, local } = p
  const [ficha, setFicha] = useState<Local | null>(null)
  const gr = useGrupos(p.pasta.sigla, p.modo)
  useEsc(() => setFicha(null), Boolean(ficha))
  const etapas: [Passo, string, string][] = [
    ['modo', 'Tipo', modo ? modoDe(modo).curto : ''],
    ['local', 'Local', local ? local.nome : ''],
    ['chegada', 'Chegada', ''],
  ]
  const idx = etapas.findIndex((e) => e[0] === passo)
  return (
    <>
      <header className="nv-v1-topo">
        <button type="button" className="nv-v-redondo toque" aria-label={passo === 'modo' ? 'Fechar' : 'Voltar'} onClick={p.voltar}><Ic n={passo === 'modo' ? 'fechar' : 'voltar'} /></button>
        <span className="nv-cresce"><small><i className="nv-v-ponto" aria-hidden="true" />{pasta.sigla} · {pasta.nome}</small><b>Nova vistoria</b></span>
      </header>
      {passo === 'modo' && p.abas}
      <ol className="nv-v1-passos" aria-label="Etapas">
        {etapas.map(([id, t, v], i) => (
          <li key={id} className={i < idx ? 'feito' : i === idx ? 'agora' : ''} aria-current={i === idx ? 'step' : undefined}>
            <span className="nv-v1-passo-n">{i < idx ? <Ic n="ok" t={14} w={2.6} /> : i + 1}</span>
            <span className="nv-col"><b>{t}</b>{v && <small>{v}</small>}</span>
          </li>
        ))}
      </ol>
      <main className="nv-v1-corpo" key={passo}>
        {passo === 'modo' && <>
          <h1 className="nv-v1-h1">Que tipo de visita?</h1>
          <div className="nv-v1-modos" role="radiogroup" aria-label="Tipo de visita">
            {gr.lista.map((m, i) => {
              const geral = gr.g.gerais.includes(m), visa = m.id === 'sanitaria'
              return (<Fragment key={m.id}>
                {m === gr.g.branco && (
                  <button type="button" className={'nv-v1-mais toque' + (gr.mais ? ' aberto' : '')} aria-expanded={gr.mais} onClick={gr.alternar}>
                    <span className="nv-v1-mais-ic"><Ic n="grade" t={20} /></span>
                    <span className="nv-cresce"><b>Em qualquer secretaria</b><small>{gr.nomes}</small></span>
                    <span className="nv-v1-mais-n">{gr.mais ? 'Recolher' : `+${gr.g.gerais.length}`}<Ic n="baixo" t={16} /></span>
                  </button>
                )}
                <button type="button" role={visa ? undefined : 'radio'} aria-checked={visa ? undefined : modo === m.id} aria-expanded={visa ? gr.visa : undefined}
                  className={'nv-v1-modo toque' + (gr.marcado(m.id) ? ' on' : '') + (geral ? ' geral' : '') + (visa ? ' nv-v-visa' + (gr.visa ? ' aberto' : '') : '')}
                  style={{ '--m': m.cor, animationDelay: `${(geral ? 0 : i) * 40}ms` } as CSSProperties} onClick={() => (visa ? gr.alternarVisa() : p.escolherModo(m.id))}>
                  <span className="nv-v1-modo-ic"><Ic n={m.icone} t={22} /></span>
                  <span className="nv-cresce"><b>{m.nome}</b><small>{visa ? 'Qualquer estabelecimento da cidade' : m.sub}</small></span>
                  <span className="nv-v1-modo-fim">
                    {p.sugerido === m.id && <em>Mais usado aqui</em>}
                    <small className="nv-mono">{qtos(m.id, m.blocos, pasta.sigla)}</small>
                    {visa && <Ic n="baixo" t={16} />}
                  </span>
                </button>
                {visa && gr.visa && <Visa gr={gr} modo={modo} escolher={p.escolherModo} classe="nv-v1-modo" linha={1} />}
              </Fragment>)
            })}
          </div>
        </>}
        {passo === 'local' && <Lista1 {...p} abrirFicha={(l) => { tocar(); if (l.avulso) p.escolherLocal(l); else setFicha(l) }} fichaAberta={ficha} />}
        {passo === 'chegada' && local && modo && <Chegada1 key={local.id} l={local} p={p} />}
      </main>
      {ficha && passo === 'local' && (
        <div className="nv-folha-fundo nv-v1-ficha-fundo" onClick={() => setFicha(null)}>
          <section className="nv-folha nv-v1-ficha" role="dialog" aria-modal="true" aria-label={`Ficha de ${ficha.nome}`} onClick={(e) => e.stopPropagation()}>
            <span className="nv-folha-alca" aria-hidden="true" />
            <button type="button" className="nv-v-redondo nv-v1-ficha-fechar toque" aria-label="Fechar a ficha" onClick={() => setFicha(null)}><Ic n="fechar" t={18} /></button>
            <span className="nv-v-tipo">{ficha.tipo}</span>
            <h2>{ficha.nome}</h2>
            <p className="nv-folha-sub">{statusDe(ficha)}</p>
            <Ficha l={ficha} />
            <div className="nv-v1-ficha-botoes">
              <button type="button" className="nv-v-prim toque" onClick={() => { const l = ficha; setFicha(null); p.escolherLocal(l) }}>Cheguei aqui<Ic n="seta" /></button>
              {(ficha.rascunho || acharColeta(p.pasta.orgao, ficha.id)) && <button type="button" className="nv-v-sec toque" onClick={() => p.retomarLocal(ficha)}>Retomar o rascunho</button>}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function Lista1(p: FluxoProps & { abrirFicha: (l: Local) => void; fichaAberta: Local | null }) {
  const lista = useLista(p.dados)
  const tx = textosDo(p.modo)
  if (p.dados.carregando) return <Esqueleto />
  if (p.dados.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler os locais agora. {p.dados.erro}</p>
  return (
    <>
      <div className="nv-v1-busca-fixa">
        <CampoBusca lista={lista} classe="nv-v1-busca" rotulo={tx.alvo === 'estabelecimento' ? `${tx.busca} entre ${lista.total} ${tx.coisas}` : `Buscar entre ${lista.total} ${tx.coisas}`} />
        <Chips lista={lista} regioes={p.dados.regioes} classe="nv-v1-chips" />
      </div>
      {lista.erroPerto && <p className="nv-v-nota">{lista.erroPerto}</p>}
      {lista.avulso && !lista.busca && (
        <button type="button" className="nv-v1-avulso toque" onClick={() => p.abrirFicha(lista.avulso!)}>
          <span className="nv-v1-avulso-ic"><Ic n="alvo" t={22} /></span>
          <span className="nv-cresce"><b>{tx.avulso}</b><small>{tx.avulsoSub}</small></span>
          <Ic n="direita" t={18} />
        </button>
      )}
      <Cadastrar busca={lista.busca} p={p} classe="nv-v1-novo" />
      <p className="nv-v1-conta" aria-live="polite">{tx.alvo === 'ponto' ? 'Ou um local cadastrado · ' : ''}{lista.resto.length === lista.total ? `${lista.total} ${tx.coisas}` : `${lista.resto.length} de ${lista.total} ${tx.coisas}`}{lista.perto ? ' · mais perto primeiro' : ''}</p>
      <ul className="nv-v1-lista">
        {lista.resto.map((l, i) => {
          const u = ultima(l), d = lista.distDe(l)
          return (
            <li key={l.id} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
              <button type="button" className={'nv-v1-local toque' + (p.fichaAberta?.id === l.id ? ' on' : '')} onClick={() => p.abrirFicha(l)}>
                <span className="nv-cresce">
                  <span className="nv-v1-local-tit"><span className="nv-v-tipo">{l.tipo}</span>{l.rascunho && <span className="nv-v-rasc">Rascunho</span>}{reincidencia(l) >= 2 && <span className="nv-v-reinc">Reincidente</span>}</span>
                  <b>{l.nome}</b>
                  <small>{[l.regiao, l.codigo].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="nv-v1-local-fim">
                  <span className={'nv-v-status ' + tomNota(u?.nota)}><i aria-hidden="true" />{u ? u.nota : 'Nunca'}</span>
                  <small>{d != null ? textoDistancia(d) : u ? haQuanto(u.data) : 'vistoriado'}</small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {!lista.resto.length && <p className="nv-v-vazio">{tx.alvo === 'estabelecimento' && !lista.busca ? 'Nenhum estabelecimento cadastrado ainda. Busque pelo nome ou CNPJ para cadastrar na hora, ou use o ponto pelo GPS.' : `Nada com "${lista.busca}"${lista.regiao ? ` em ${lista.regiao}` : ''}.`}</p>}
    </>
  )
}

function Chegada1({ l, p }: { l: Local; p: FluxoProps }) {
  const c = useChegada(l)
  const entrada = useRef<HTMLInputElement>(null)
  const falta = !c.gps ? 'Esperando o GPS' : !c.foto ? 'Falta a foto do local' : c.fora ? 'Abre com o aviso de fora do local' : 'Tudo certo'
  return (
    <>
      <h1 className="nv-v1-h1">{l.avulso && l.nome === 'Ponto avulso' ? 'Registrar o ponto' : 'Confirme a chegada'}</h1>
      <p className="nv-v1-lead">{nomeDoLocal(l, p.pasta.sigla)}</p>
      <section className={'nv-v1-check' + (c.gps ? (c.fora && !l.avulso ? ' aviso' : ' ok') : '')}>
        <header><span className="nv-v1-check-n">{c.gps ? <Ic n={c.fora && !l.avulso ? 'alerta' : 'ok'} t={16} w={2.4} /> : 1}</span><b>Localização</b><span className="nv-v1-check-st">{textoGps(c, l.avulso)}</span></header>
        {!l.avulso && <Medidor1 c={c} />}
        <Enderecos c={c} l={l} classe="nv-v1-end" />
      </section>
      <section className={'nv-v1-check' + (c.foto ? ' ok' : '')}>
        <header><span className="nv-v1-check-n">{c.foto ? <Ic n="ok" t={16} w={2.4} /> : 2}</span><b>Foto do local</b><span className="nv-v1-check-st">{c.foto ? `Carimbada às ${c.foto.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Fachada ou entrada'}</span></header>
        {c.foto
          ? <figure className="nv-v1-foto"><img src={c.foto.url} alt="Foto do local com o carimbo de data, hora e GPS" /><button type="button" className="nv-v-sec toque" onClick={() => entrada.current?.click()}><Ic n="camera" t={18} />Tirar outra</button></figure>
          : <button type="button" className="nv-v1-tirar toque" disabled={!c.gps || c.preparando} onClick={() => entrada.current?.click()}>
            {c.preparando ? <><span className="nv-gira" aria-hidden="true" />Carimbando a foto…</> : <><Ic n="camera" t={26} /><b>Tirar foto da fachada</b><small>Câmera de trás: quem vistoria não aparece</small></>}
          </button>}
        <CampoFoto c={c} entrada={entrada} />
      </section>
      <Avisos c={c} avulso={l.avulso} classe="nv-v1-aviso" />
      <div className="nv-v1-rodape">
        <small aria-live="polite">{falta}</small>
        <button type="button" className="nv-v-prim toque" disabled={!c.pronto} onClick={() => p.abrir(c.dados())}>Abrir a vistoria<Ic n="seta" /></button>
      </div>
    </>
  )
}

/** Régua de 0 a 600 m com a marca dos 300 m. */
function Medidor1({ c }: { c: Chegada }) {
  const fr = c.dist == null ? 0 : Math.min(1, c.dist / (c.limite * 2))
  return (
    <div className={'nv-v1-regua' + (c.dist == null ? ' vazio' : c.fora ? ' fora' : '')} role="img" aria-label={c.dist == null ? 'Distância ainda desconhecida' : `${c.distTxt} do local, limite ${c.limite} m`}>
      <span className="nv-v1-regua-barra" style={{ '--f': fr } as CSSProperties} />
      <span className="nv-v1-regua-marca"><i />{c.limite} m</span>
      <span className="nv-v1-regua-txt"><b className="nv-mono">{c.dist == null ? '—' : c.distTxt}</b>{c.dist == null ? 'medindo a distância' : c.ref ? 'até o local' : ''}</span>
    </div>
  )
}

// ================================================================ Linha 2 · Escuro: centro de comando
function Fluxo2(p: FluxoProps) {
  const { pasta, passo, modo, local } = p
  const [dossie, setDossie] = useState<Local | null>(null)
  const gr = useGrupos(p.pasta.sigla, p.modo)
  useEsc(() => setDossie(null), Boolean(dossie))
  const n = passo === 'modo' ? 1 : passo === 'local' ? 2 : 3
  return (
    <>
      <header className="nv-v2-topo">
        <button type="button" className="nv-v-redondo toque" aria-label={passo === 'modo' ? 'Fechar' : 'Voltar'} onClick={p.voltar}><Ic n={passo === 'modo' ? 'fechar' : 'voltar'} /></button>
        <span className="nv-v2-sigla"><i className="nv-v-ponto" aria-hidden="true" />{pasta.sigla}</span>
        <span className="nv-v2-passo nv-mono" aria-label={`Etapa ${n} de 3`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}0{n}/03</span>
      </header>
      {passo === 'modo' && p.abas}
      <main className="nv-v2-corpo" key={passo}>
        {passo === 'modo' && <>
          <p className="nv-v2-rotulo nv-mono">Nova vistoria · {pasta.nome}</p>
          <h1 className="nv-v2-h1">O que você<br />vai fazer?</h1>
          <div className="nv-v2-modos" role="radiogroup" aria-label="Tipo de visita">
            {gr.lista.map((m, i) => {
              const geral = gr.g.gerais.includes(m), visa = m.id === 'sanitaria'
              return (<Fragment key={m.id}>
                {m === gr.g.branco && (
                  <button type="button" className={'nv-v2-mais toque' + (gr.mais ? ' aberto' : '')} aria-expanded={gr.mais} onClick={gr.alternar}>
                    <span className="nv-mono">Em qualquer secretaria · {gr.g.gerais.length}</span>
                    <b>{gr.nomes}</b>
                    <Ic n="baixo" t={18} />
                  </button>
                )}
                <button type="button" role={visa ? undefined : 'radio'} aria-checked={visa ? undefined : modo === m.id} aria-expanded={visa ? gr.visa : undefined}
                  className={'nv-v2-modo toque' + (p.sugerido === m.id ? ' sug' : '') + (gr.marcado(m.id) ? ' on' : '') + (geral ? ' geral' : '') + (visa ? ' nv-v-visa' + (gr.visa ? ' aberto' : '') : '')}
                  style={{ '--m': m.cor, animationDelay: `${geral ? 0 : 60 + i * 50}ms` } as CSSProperties} onClick={() => (visa ? gr.alternarVisa() : p.escolherModo(m.id))}>
                  <span className="nv-v2-modo-ic"><Ic n={m.icone} t={24} /></span>
                  <b>{m.nome}</b>
                  <small>{visa ? 'Qualquer estabelecimento da cidade' : m.sub}</small>
                  <span className="nv-v2-modo-fim nv-mono">{qtos(m.id, m.blocos, pasta.sigla)}{p.sugerido === m.id ? ' · sugerido' : ''}</span>
                  {visa && <Ic n="baixo" t={18} />}
                </button>
                {visa && gr.visa && <Visa gr={gr} modo={modo} escolher={p.escolherModo} classe="nv-v2-modo" linha={2} />}
              </Fragment>)
            })}
          </div>
        </>}
        {passo === 'local' && <Lista2 {...p} abrirLocal={(l) => { tocar(); if (l.avulso) p.escolherLocal(l); else setDossie(l) }} />}
        {passo === 'chegada' && local && modo && <Chegada2 key={local.id} l={local} p={p} />}
      </main>
      {dossie && passo === 'local' && (
        <div className="nv-v2-dossie-fundo" onClick={() => setDossie(null)}>
          <section className="nv-v2-dossie" role="dialog" aria-modal="true" aria-label={`Dossiê de ${dossie.nome}`} onClick={(e) => e.stopPropagation()}>
            <header>
              <button type="button" className="nv-v-redondo toque" aria-label="Fechar o dossiê" onClick={() => setDossie(null)}><Ic n="voltar" /></button>
              <span className="nv-v2-rotulo nv-mono">Dossiê do local</span>
            </header>
            <span className="nv-v-tipo">{dossie.tipo}</span>
            <h2>{dossie.nome}</h2>
            <div className="nv-v2-numeros">
              <span><b className="nv-mono">{dossie.historico.length}</b><small>visitas</small></span>
              <span><b className={'nv-v2-nota ' + tomNota(ultima(dossie)?.nota)}>{ultima(dossie)?.nota ?? '—'}</b><small>{ultima(dossie) ? haQuanto(ultima(dossie)!.data) : 'nunca vistoriado'}</small></span>
              <span><b className="nv-mono">{reincidencia(dossie)}</b><small>Péssimo em 90 dias</small></span>
            </div>
            <Ficha l={dossie} />
            <div className="nv-v2-dossie-botoes">
              {(dossie.rascunho || acharColeta(p.pasta.orgao, dossie.id)) && <button type="button" className="nv-v-sec toque" onClick={() => p.retomarLocal(dossie)}>Retomar o rascunho</button>}
              <button type="button" className="nv-v-prim toque" onClick={() => { const l = dossie; setDossie(null); p.escolherLocal(l) }}>Iniciar a chegada<Ic n="seta" /></button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function Lista2(p: FluxoProps & { abrirLocal: (l: Local) => void }) {
  const lista = useLista(p.dados)
  const tx = textosDo(p.modo)
  const m = p.modo ? modoDe(p.modo) : null
  if (p.dados.carregando) return <Esqueleto />
  if (p.dados.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler os locais agora. {p.dados.erro}</p>
  return (
    <>
      <p className="nv-v2-rotulo nv-mono">{m?.nome}</p>
      <h1 className="nv-v2-h1">Onde?</h1>
      <div className="nv-v2-comando">
        <CampoBusca lista={lista} classe="nv-v2-busca" rotulo={tx.alvo === 'estabelecimento' ? 'Nome, CNPJ ou bairro' : tx.busca} />
        <span className="nv-v2-conta nv-mono" aria-live="polite">{lista.resto.length}/{lista.total}</span>
      </div>
      <Chips lista={lista} regioes={p.dados.regioes} classe="nv-v2-chips" />
      {lista.erroPerto && <p className="nv-v-nota">{lista.erroPerto}</p>}
      <div className="nv-v2-grade">
        {lista.avulso && !lista.busca && (
          <button type="button" className="nv-v2-avulso toque" onClick={() => p.abrirLocal(lista.avulso!)}>
            <span className="nv-v2-mira" aria-hidden="true"><Ic n="alvo" t={28} w={1.6} /></span>
            <span className="nv-col"><b>{tx.avulso}</b><small>{tx.alvo === 'unidade' ? 'Sem local cadastrado: vale o GPS de agora' : tx.avulsoSub}</small></span>
          </button>
        )}
        <Cadastrar busca={lista.busca} p={p} classe="nv-v2-novo" />
        {lista.resto.map((l, i) => {
          const u = ultima(l), d = lista.distDe(l)
          return (
            <button key={l.id} type="button" className="nv-v2-card toque" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }} onClick={() => p.abrirLocal(l)}>
              <span className="nv-v2-card-tipo nv-mono">{l.tipo}{l.regiao ? ` · ${l.regiao}` : ''}</span>
              <b>{l.nome}</b>
              <span className="nv-v2-card-fim">
                <span className={'nv-v-status ' + tomNota(u?.nota)}><i aria-hidden="true" />{u ? `${u.nota} · ${haQuanto(u.data)}` : 'Nunca vistoriado'}</span>
                {d != null && <span className="nv-mono nv-v2-dist">{textoDistancia(d)}</span>}
              </span>
              {(l.rascunho || reincidencia(l) >= 2) && <span className={'nv-v2-selo ' + (l.rascunho ? 'rasc' : 'reinc')}>{l.rascunho ? 'Rascunho' : 'Reincidente'}</span>}
            </button>
          )
        })}
      </div>
      {!lista.resto.length && <p className="nv-v-vazio">{tx.alvo === 'estabelecimento' && !lista.busca ? 'Nenhum estabelecimento cadastrado ainda. Busque pelo nome ou CNPJ para cadastrar na hora, ou use o ponto pelo GPS.' : `Nada com "${lista.busca}"${lista.regiao ? ` em ${lista.regiao}` : ''}.`}</p>}
    </>
  )
}

function Chegada2({ l, p }: { l: Local; p: FluxoProps }) {
  const c = useChegada(l)
  const entrada = useRef<HTMLInputElement>(null)
  return (
    <>
      <p className="nv-v2-rotulo nv-mono">{l.avulso ? nomeDoLocal(l, p.pasta.sigla) : l.tipo}</p>
      <h1 className="nv-v2-h1 nv-v2-h1-p">{l.avulso && l.nome === 'Ponto avulso' ? 'Onde você está' : l.nome}</h1>
      <Medidor2 c={c} avulso={l.avulso} />
      <Enderecos c={c} l={l} classe="nv-v2-end" />
      <button type="button" className={'nv-v2-foto toque' + (c.foto ? ' tem' : '')} disabled={!c.gps || c.preparando} onClick={() => entrada.current?.click()}
        aria-label={c.foto ? 'Tirar outra foto do local' : 'Tirar foto da fachada'}>
        {c.foto
          ? <><img src={c.foto.url} alt="" /><span className="nv-v2-foto-rot"><Ic n="camera" t={16} />Tirar outra</span></>
          : c.preparando ? <><span className="nv-gira" aria-hidden="true" /><small>Carimbando data, hora e GPS…</small></>
            : <><span className="nv-v2-foto-ic"><Ic n="camera" t={28} /></span><b>Foto da fachada</b><small>{c.gps ? 'Câmera de trás · sai com carimbo de data, hora e GPS' : 'Libera quando o GPS achar você'}</small></>}
      </button>
      <CampoFoto c={c} entrada={entrada} />
      <Avisos c={c} avulso={l.avulso} classe="nv-v2-aviso" />
      <div className="nv-v2-rodape">
        <Deslizar rotulo={c.pronto ? (c.fora && !l.avulso ? 'Deslize para abrir com aviso' : 'Deslize para abrir a vistoria') : !c.gps ? 'Esperando o GPS' : 'Falta a foto do local'} ativo={c.pronto} ok={() => p.abrir(c.dados())} />
      </div>
    </>
  )
}

/** Medidor circular: o arco enche até o limite de 300 m; passou, fica âmbar. */
function Medidor2({ c, avulso }: { c: Chegada; avulso?: boolean }) {
  const R = 92, C = 2 * Math.PI * R, arco = 0.75
  const fr = c.dist == null ? 0 : Math.min(1, c.dist / (c.limite * 2))
  const estado = !c.gps ? 'busca' : avulso ? 'ok' : c.fora ? 'fora' : c.dist == null ? 'busca' : 'ok'
  return (
    <div className={'nv-v2-medidor ' + estado} role="img" aria-label={textoGps(c, avulso)}>
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <circle cx="110" cy="110" r={R} className="trilho" strokeDasharray={`${C * arco} ${C}`} transform="rotate(135 110 110)" />
        {!avulso && <circle cx="110" cy="110" r={R} className="limite" strokeDasharray={`2 ${C}`} strokeDashoffset={-C * arco * 0.5 + 1} transform="rotate(135 110 110)" />}
        {!avulso && c.dist != null && <circle cx="110" cy="110" r={R} className="valor" strokeDasharray={`${Math.max(2, C * arco * fr)} ${C}`} transform="rotate(135 110 110)" />}
        {(avulso || c.dist == null) && c.gps && <circle cx="110" cy="110" r="22" className="pulso" />}
      </svg>
      <span className="nv-v2-medidor-meio">
        {!c.gps
          ? <><span className="nv-gira" aria-hidden="true" /><small>{c.buscando ? 'Procurando o GPS' : 'GPS desligado'}</small></>
          : avulso || c.dist == null
            ? <><b className="nv-mono">±{Math.round(c.gps.precisao)} m</b><small>precisão do GPS</small></>
            : <><b className="nv-mono">{c.distTxt}</b><small>{c.fora ? 'fora do limite' : 'do local'} · ±{Math.round(c.gps.precisao)} m</small></>}
      </span>
      {!avulso && <span className="nv-v2-medidor-lim nv-mono">limite {c.limite} m</span>}
    </div>
  )
}

// ================================================================ Linha 3 · Cor do cliente: uma página guiada
function Fluxo3(p: FluxoProps) {
  const { pasta, passo, modo, local } = p
  const [todos, setTodos] = useState(false)
  const gr = useGrupos(p.pasta.sigla, p.modo)
  const sug = useMemo(() => sugeridos(p.dados.locais).slice(0, 3), [p.dados.locais])
  const m = modo ? modoDe(modo) : null
  const avulso = p.dados.locais.find((l) => l.avulso)
  const tx = textosDo(modo)
  const [chegada, setChegada] = useState<Chegada | null>(null)
  const botao = passo === 'modo' ? 'Escolha o tipo de visita' : passo === 'local' ? 'Escolha o local'
    : !chegada?.gps ? 'Esperando o GPS' : !chegada.foto ? 'Tire a foto do local' : 'Abrir a vistoria'
  const pronto = passo === 'chegada' && Boolean(chegada?.pronto)
  const estado = (s: Passo) => (s === passo ? 'agora' : (s === 'modo' && modo) || (s === 'local' && local && passo !== 'local') ? 'feito' : '')
  return (
    <>
      <header className="nv-v3-topo">
        <button type="button" className="nv-v-redondo toque" aria-label={passo === 'modo' ? 'Fechar' : 'Voltar'} onClick={p.voltar}><Ic n={passo === 'modo' ? 'fechar' : 'voltar'} /></button>
        <span className="nv-cresce"><small>Nova vistoria</small><b>{pasta.nome}</b></span>
        <span className="nv-v3-pasta" aria-hidden="true"><Ic n={pasta.icone} t={20} /></span>
      </header>
      {passo === 'modo' && p.abas}
      <ol className="nv-v3-linha">
        <li className={estado('modo')}>
          <span className="nv-v3-bola">{modo && passo !== 'modo' ? <Ic n="ok" t={14} w={2.6} /> : 1}</span>
          <h2>Tipo de visita</h2>
          {passo === 'modo'
            ? <div className="nv-v3-modos" role="radiogroup" aria-label="Tipo de visita">
              {gr.lista.map((x) => (
                <Fragment key={x.id}>
                  {x === gr.g.branco && (
                    <button type="button" className={'nv-v3-mais toque' + (gr.mais ? ' aberto' : '')} aria-expanded={gr.mais} onClick={gr.alternar}>
                      <span className="nv-col"><b>{gr.mais ? 'Menos tipos' : `Mais ${gr.g.gerais.length} tipos para qualquer secretaria`}</b><small>{gr.nomes}</small></span>
                      <Ic n="baixo" t={18} />
                    </button>
                  )}
                  {x.id === 'sanitaria'
                    ? <button type="button" aria-expanded={gr.visa} className={'nv-v3-modo toque nv-v-visa' + (gr.marcado(x.id) ? ' on' : '') + (gr.visa ? ' aberto' : '')} style={{ '--m': x.cor } as CSSProperties} onClick={gr.alternarVisa}>
                      <Ic n={x.icone} t={20} />
                      <span className="nv-col"><b>{x.curto}</b><small>Qualquer estabelecimento da cidade</small></span>
                      <Ic n="baixo" t={16} />
                    </button>
                    : <button type="button" role="radio" aria-checked={modo === x.id} className={'nv-v3-modo toque' + (modo === x.id ? ' on' : '') + (gr.g.gerais.includes(x) ? ' geral' : '')} style={{ '--m': x.cor } as CSSProperties} onClick={() => p.escolherModo(x.id)}>
                      <Ic n={x.icone} t={20} />
                      <span className="nv-col"><b>{x.curto}</b><small>{x.sub}</small></span>
                      {p.sugerido === x.id && <em>Sugerido</em>}
                    </button>}
                  {x.id === 'sanitaria' && gr.visa && <Visa gr={gr} modo={modo} escolher={p.escolherModo} classe="nv-v3-modo" linha={3} />}
                </Fragment>
              ))}
            </div>
            : m && <button type="button" className="nv-v3-resumo toque" onClick={() => { tocar(); p.ir('modo') }}>
              <span className="nv-col"><b>{m.nome}</b><small>{m.id === 'livre' ? 'Você monta na hora' : `${qtos(m.id, m.blocos, pasta.sigla)} na coleta`}</small></span><span className="nv-v3-trocar">Trocar</span>
            </button>}
        </li>
        <li className={estado('local')}>
          <span className="nv-v3-bola">{local && passo === 'chegada' ? <Ic n="ok" t={14} w={2.6} /> : 2}</span>
          <h2>Local</h2>
          {passo === 'local' && (p.dados.carregando ? <Esqueleto /> : <>
            {sug.length > 0 && <p className="nv-v3-sub">Sugeridos para hoje</p>}
            <div className="nv-v3-sugs">
              {sug.map((s) => <Sugerido3 key={s.local.id} s={s} escolher={p.escolherLocal} />)}
            </div>
            <div className="nv-v3-mais">
              {tx.alvo === 'unidade'
                ? <button type="button" className="nv-v-sec toque" onClick={() => { tocar(); setTodos(true) }}><Ic n="busca" t={18} />Todos os {p.dados.locais.filter((l) => !l.avulso).length} locais</button>
                : <button type="button" className="nv-v-sec toque" onClick={() => { tocar(); setTodos(true) }}><Ic n="busca" t={18} />{tx.alvo === 'estabelecimento' ? 'Buscar por nome ou CNPJ' : `Todos os ${p.dados.locais.filter((l) => !l.avulso).length} locais`}</button>}
              {avulso && <button type="button" className={(tx.alvo === 'unidade' ? 'nv-v-sec' : 'nv-v-prim') + ' toque'} onClick={() => p.escolherLocal(avulso)}><Ic n="alvo" t={18} />{tx.avulso}</button>}
            </div>
          </>)}
          {passo === 'chegada' && local && (
            <button type="button" className="nv-v3-resumo toque" onClick={() => { tocar(); p.ir('local') }}>
              <span className="nv-col"><b>{local.avulso && local.nome === 'Ponto avulso' ? tx.avulso : local.nome}</b><small>{local.avulso ? 'Vale o GPS de agora' : [local.horario, tx.alvo === 'estabelecimento' ? local.codigo : '', statusDe(local)].filter(Boolean).join(' · ')}</small></span><span className="nv-v3-trocar">Trocar</span>
            </button>
          )}
        </li>
        <li className={estado('chegada')}>
          <span className="nv-v3-bola">3</span>
          <h2>Chegada</h2>
          {passo === 'chegada' && local && <Chegada3 key={local.id} l={local} aoMudar={setChegada} />}
        </li>
      </ol>
      <div className="nv-v3-rodape">
        <button type="button" className="nv-v-prim toque" disabled={!pronto} onClick={() => p.abrir(chegada?.dados() ?? null)}>
          {botao}{pronto && <Ic n="seta" />}
        </button>
      </div>
      {todos && <Todos3 p={p} fechar={() => setTodos(false)} />}
    </>
  )
}

function Sugerido3({ s, escolher }: { s: Sugestao; escolher: (l: Local) => void }) {
  return (
    <button type="button" className={'nv-v3-sug toque ' + s.tom} onClick={() => escolher(s.local)}>
      <span className="nv-v-tipo">{s.local.tipo}</span>
      <b>{s.local.nome}</b>
      <small>{s.motivo}</small>
      <span className="nv-v3-sug-fim">{[s.local.regiao, s.local.horario].filter(Boolean).join(' · ')}<Ic n="seta" t={16} /></span>
    </button>
  )
}

function Chegada3({ l, aoMudar }: { l: Local; aoMudar: (c: Chegada) => void }) {
  const c = useChegada(l)
  const entrada = useRef<HTMLInputElement>(null)
  useEffect(() => { aoMudar(c) }, [c.gps, c.foto, c.fora, c.dist, c.preparando])
  return (
    <div className="nv-v3-chegada">
      <button type="button" className={'nv-v3-visor toque' + (c.foto ? ' tem' : '')} disabled={!c.gps || c.preparando} onClick={() => entrada.current?.click()} aria-label={c.foto ? 'Tirar outra foto do local' : 'Fotografar a fachada'}>
        <i className="nv-v3-canto a" /><i className="nv-v3-canto b" /><i className="nv-v3-canto c" /><i className="nv-v3-canto d" />
        {c.foto ? <img src={c.foto.url} alt="" />
          : c.preparando ? <span className="nv-gira" aria-hidden="true" />
            : <span className="nv-col"><Ic n="camera" t={30} /><b>Fotografe a fachada</b><small>{c.gps ? 'Câmera de trás, com carimbo de data, hora e GPS' : 'Libera quando o GPS achar você'}</small></span>}
      </button>
      {c.foto && <button type="button" className="nv-v3-trocar nv-v3-outra" onClick={() => entrada.current?.click()}>Tirar outra</button>}
      <CampoFoto c={c} entrada={entrada} />
      <p className={'nv-v3-gps ' + (!c.gps ? 'busca' : c.fora && !l.avulso ? 'fora' : 'ok')}><i aria-hidden="true" />{textoGps(c, l.avulso)}</p>
      <Enderecos c={c} l={l} classe="nv-v3-end" />
      <Avisos c={c} avulso={l.avulso} classe="nv-v3-aviso" />
    </div>
  )
}

function Todos3({ p, fechar }: { p: FluxoProps; fechar: () => void }) {
  const lista = useLista(p.dados)
  const tx = textosDo(p.modo)
  const campo = useRef<HTMLDivElement>(null)
  useEsc(fechar)
  useEffect(() => { campo.current?.querySelector('input')?.focus() }, [])
  return (
    <div className="nv-folha-fundo" onClick={fechar}>
      <section className="nv-folha nv-v3-todos" role="dialog" aria-modal="true" aria-label={tx.alvo === 'estabelecimento' ? 'Estabelecimentos' : 'Todos os locais'} onClick={(e) => e.stopPropagation()}>
        <header><h2>{tx.alvo === 'estabelecimento' ? 'Estabelecimentos' : 'Todos os locais'}</h2><button type="button" className="nv-v-redondo toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" /></button></header>
        <div ref={campo}><CampoBusca lista={lista} classe="nv-v3-busca" rotulo={tx.alvo === 'estabelecimento' ? 'Nome, CNPJ ou bairro' : 'Nome, código ou bairro'} /></div>
        <Cadastrar busca={lista.busca} p={{ ...p, escolherLocal: (l) => { fechar(); p.escolherLocal(l) } }} classe="nv-v3-novo" />
        <Chips lista={lista} regioes={p.dados.regioes} classe="nv-v3-chips" />
        <ul className="nv-v3-lista">
          {lista.resto.map((l) => {
            const d = lista.distDe(l)
            return (
              <li key={l.id}>
                <button type="button" className="toque" onClick={() => { fechar(); p.escolherLocal(l) }}>
                  <i className={'nv-nota ' + tomNota(ultima(l)?.nota)} aria-hidden="true" />
                  <span className="nv-cresce"><b>{l.nome}</b><small>{[l.tipo, l.regiao, d != null ? textoDistancia(d) : statusDe(l)].filter(Boolean).join(' · ')}</small></span>
                </button>
              </li>
            )
          })}
        </ul>
        {!lista.resto.length && <p className="nv-v-vazio">{lista.busca ? `Nada com "${lista.busca}".` : 'Nenhum estabelecimento cadastrado ainda. Busque pelo nome ou CNPJ para cadastrar na hora.'}</p>}
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- depois da chegada
function Pronto({ linha, pasta, local, modo, d, fechar, comecar }: { linha: Linha; pasta: Pasta; local: Local; modo: ModoId; d: DadosChegada; fechar: () => void; comecar: () => void }) {
  const url = useMemo(() => URL.createObjectURL(d.arquivo), [d.arquivo])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const m = modoDe(modo)
  const itens = itensDoModo(modo, pasta.sigla)
  const hora = new Date(d.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const fatos: [string, ReactNode][] = [
    ['Hora', hora],
    ['GPS', `${d.lat.toFixed(5)}, ${d.lng.toFixed(5)} · ±${d.precisao ?? '?'} m`],
    ...(d.distancia_m != null ? [['Distância', `${textoDistancia(d.distancia_m)} ${d.referencia === 'vistorias' ? 'do local das vistorias anteriores' : 'do endereço do local'}`] as [string, ReactNode]] : []),
    ...(d.endereco ? [['Endereço', d.endereco] as [string, ReactNode]] : []),
  ]
  return (
    <main className={`nv-v-pronto nv-v-pronto${linha}`}>
      <span className={'nv-v-pronto-ic' + (d.fora ? ' fora' : '')} aria-hidden="true"><Ic n={d.fora ? 'alerta' : 'ok'} t={30} w={2.4} /></span>
      <h1>{d.fora ? 'Chegada registrada fora do local' : 'Chegada confirmada'}</h1>
      <p className="nv-v-pronto-sub">{m.nome} · {nomeDoLocal(local, pasta.sigla)}</p>
      <img className="nv-v-pronto-foto" src={url} alt="Foto do local com o carimbo" />
      <dl className="nv-v-pronto-fatos">{fatos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {modo === 'livre'
        ? <><h2>Na coleta: você monta</h2><p className="nv-v-nota">No próximo passo você dá o nome, cria os assuntos e liga as ferramentas que vai usar. No fim vira relatório com a nota da IA, como as outras.</p></>
        : <>
          <h2>Na coleta: {itens.length} {m.blocos}</h2>
          <ol className="nv-v-pronto-itens">{itens.map((t, i) => <li key={t}><span className="nv-mono">{String(i + 1).padStart(2, '0')}</span>{t}</li>)}</ol>
          {roteiroDe(modo) && <p className="nv-v-nota nv-v-fonte">Roteiro conferido em: {roteiroDe(modo)!.fonte}.</p>}
        </>}
      <p className="nv-v-nota">Tudo da coleta fica guardado neste aparelho enquanto você trabalha. {DEMO ? 'Prévia com dados de exemplo.' : 'Nada vai para o servidor neste rascunho.'}</p>
      <button type="button" className="nv-v-prim toque" onClick={comecar}>{modo === 'livre' ? 'Montar a vistoria' : 'Começar a coleta'}<Ic n="seta" /></button>
      <button type="button" className="nv-v-sec nv-v-pronto-sair toque" onClick={fechar}>Voltar ao início</button>
    </main>
  )
}

function Esqueleto() {
  return <div aria-busy="true" aria-label="Carregando os locais">{[0, 1, 2, 3].map((i) => <div key={i} className="nv-esq" style={{ height: 68, marginTop: 10 }} />)}</div>
}

/** Cabeçalho da aba Ranking e histórico: o mesmo da nova vistoria de cada linha, com as abas da pasta logo abaixo. */
function TopoPasta({ linha, pasta, fechar, abas }: { linha: Linha; pasta: Pasta; fechar: () => void; abas: ReactNode }) {
  const sair = <button type="button" className="nv-v-redondo toque" aria-label="Fechar a pasta" onClick={fechar}><Ic n="fechar" /></button>
  if (linha === 2) return <div className="nv-v2"><header className="nv-v2-topo">{sair}<span className="nv-v2-sigla"><i className="nv-v-ponto" aria-hidden="true" />{pasta.sigla}</span><span className="nv-cresce" /><span className="nv-v2-passo nv-mono">RANKING · HISTÓRICO</span></header>{abas}</div>
  if (linha === 3) return <div className="nv-v3"><header className="nv-v3-topo">{sair}<span className="nv-cresce"><small>Ranking e histórico</small><b>{pasta.nome}</b></span><span className="nv-v3-pasta" aria-hidden="true"><Ic n={pasta.icone} t={20} /></span></header>{abas}</div>
  return <div className="nv-v1"><header className="nv-v1-topo">{sair}<span className="nv-cresce"><small><i className="nv-v-ponto" aria-hidden="true" />{pasta.sigla} · {pasta.nome}</small><b>Ranking e histórico</b></span></header>{abas}</div>
}
