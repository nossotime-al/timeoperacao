import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import type { DadosChegada } from '../Chegada'
import { DEMO } from '../lib/firebase'
import { distanciaM, type Situacao } from '../lib/modelo'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import {
  alvoDo, gruposDa, filtrar, itensDoModo, locaisDoModo, modoSugerido, novoEstabelecimento, ultima, useLocais,
  type Local, type Locais, type ModoId, type Ponto,
} from './locais'
import { haQuanto, type Pasta } from './operacao'
import type { Chegada } from './useChegada'
import { VISA } from './roteiros'
import { comTransicao } from './movimento'
import { Coleta } from './Coleta'
import type { Usuario } from './relatorio'
import { acharColeta } from './useColeta'
import { FluxoNovo, ProntoNovo, TopoPastaNovo, clsDa } from './PastaNova'
import { AbasPasta, type AbaPasta } from './AbasPasta'
import { Painel } from './Painel'

/**
 * Tipos agrupados (dono 11/12, "Todas"): os da secretaria à vista; os que valem em qualquer secretaria ficam recolhidos
 * num botão só, para a tela não poluir; a em branco sempre por último. Abre sozinho se o tipo escolhido estiver lá dentro.
 */
export function useGrupos(sigla: string, modo: ModoId | null, liberadas?: string[]) {
  const g = useMemo(() => gruposDa(sigla, liberadas), [sigla, liberadas])
  const [mais, setMais] = useState(() => g.gerais.some((x) => x.id === modo))
  // Vigilância Sanitária (dono 11/12): o tipo de estabelecimento vem antes do local; abre sozinho se um deles estiver escolhido
  const [visa, setVisa] = useState(() => g.visa.some((x) => x.id === modo))
  const nomes = g.gerais.map((x) => x.curto).join(', ')
  const lista = [...g.proprios, ...(mais ? g.gerais : []), ...(g.branco ? [g.branco] : [])]
  return {
    g, mais, nomes, lista, visa, alternar: () => { tocar(); setMais((v) => !v) }, alternarVisa: () => { tocar(); setVisa((v) => !v) },
    /** a Vigilância fica marcada quando um tipo de estabelecimento está escolhido */
    marcado: (id: ModoId) => modo === id || (id === 'sanitaria' && g.visa.some((x) => x.id === modo)),
  }
}
export type Grupos = ReturnType<typeof useGrupos>
/** O que a lista de locais diz em cada caso: unidades, ponto na rua ou estabelecimentos da cidade. */
export function textosDo(modo: ModoId | null) {
  const alvo = alvoDo(modo)
  if (alvo === 'estabelecimento') return { alvo, coisas: 'estabelecimentos', busca: 'Nome ou CNPJ', avulso: 'Ponto livre pelo GPS', avulsoSub: 'Estabelecimento sem cadastro: vale o GPS de agora' }
  if (alvo === 'ponto') return { alvo, coisas: 'locais', busca: 'Local, código ou bairro', avulso: 'Ponto na rua pelo GPS', avulsoSub: 'Rua, quarteirão ou trecho onde você está agora' }
  return { alvo, coisas: 'locais', busca: 'Local, código ou bairro', avulso: 'Ponto avulso', avulsoSub: 'Registrar onde você está agora, sem local cadastrado' }
}
/** Não achou o estabelecimento? Segue com o nome ou o CNPJ digitado e o GPS de agora (nada vai para o banco). */
export function Cadastrar({ busca, p, classe }: { busca: string; p: FluxoProps; classe: string }) {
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
export const qtos = (id: ModoId, blocos: string, sigla: string) => (id === 'livre' ? 'monta na hora' : id === 'sanitaria' ? `${VISA.length} tipos de estabelecimento` : `${itensDoModo(id, sigla).length} ${blocos}`)

/*
 * Etapa 2 do rascunho (dono 11/12): ao tocar numa pasta do Início, a visita começa aqui.
 * Ordem do escopo do dono: 1) tipo de visita  2) local (região, busca, ficha e histórico)  3) chegada (GPS + foto do local).
 * As três linhas têm disposições diferentes, não só cores:
 *   1 Claro · passo a passo em páginas, ficha numa folha (no tablet, ao lado)
 *   2 Escuro · comando: tipos em blocos, busca grande, dossiê do local, medidor de distância e deslizar para abrir
 *   3 Cor do cliente · uma página guiada: sugeridos para hoje primeiro, o botão de baixo diz o que falta
 * Voltar do celular volta um passo. Nada é gravado no banco: a coleta (o que grava) é a etapa 3.
 */
export type Passo = 'modo' | 'local' | 'chegada' | 'pronto' | 'coleta'
type Props = { linha: Linha; pasta: Pasta; uid?: string; usuario?: Usuario; sair: () => void; /** nome do local de um rascunho do Início: abre direto a coleta dele */ retomar?: string }

export const tomNota = (n?: Situacao) => (n === 'Bom' ? 'bom' : n === 'Regular' ? 'regular' : n === 'Péssimo' ? 'pessimo' : 'nunca')
export const statusDe = (l: Local) => { const u = ultima(l); return u ? `${u.nota} · ${haQuanto(u.data)}` : 'Nunca vistoriado' }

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
      <div className={`nv-vr ${clsDa(linha)}`} style={estilo}>
        <Painel linha={linha} op={{ pastas: [pasta], conformidade: pasta.vistorias ? Math.round((pasta.bom / pasta.vistorias) * 100) : 0 }}
          usuario={usuario ?? { nome: 'Vistoriador', email: '' }} foco={{ orgao: pasta.orgao }} sair={fechar} gancho={ganchoPainel}
          topo={<TopoPastaNovo linha={linha} pasta={pasta} fechar={fechar} abas={abas} usuario={usuario} />} />
      </div>
    )
  }
  const cls = clsDa(linha)
  return (
    <div className={`nv-vn ${cls}`} style={estilo}>
      {esperando.current && dados.carregando
        ? <div className={cls + '-v'}><Esqueleto /></div>
        : passo === 'pronto' && fim && local && modo
        ? <ProntoNovo linha={linha} pasta={pasta} local={local} modo={modo} d={fim} fechar={fechar} usuario={usuario} comecar={() => { tocar(); ir('coleta') }} />
        : <FluxoNovo {...props} linha={linha} usuario={usuario} />}
      {aviso && (
        <div className="nv-aviso" role="status">
          <span><b>{aviso}</b></span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}><Ic n="fechar" /></button>
        </div>
      )}
    </div>
  )
}

export type FluxoProps = {
  pasta: Pasta; dados: Locais; sugerido: ModoId; passo: Passo; modo: ModoId | null; local: Local | null
  escolherModo: (m: ModoId) => void; escolherLocal: (l: Local) => void; abrir: (d: DadosChegada | null) => void
  voltar: () => void; fechar: () => void; emBreve: (t: string) => void; ir: (p: Passo) => void; retomarLocal: (l: Local) => void
  /** abas da pasta (Nova vistoria · Ranking e histórico), só no primeiro passo, antes da vistoria */ abas: ReactNode
}

// ---------------------------------------------------------------- peças comuns
/** Busca, região e "perto de mim" da lista de locais. */
export function useLista(dados: Locais) {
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
export type Lista = ReturnType<typeof useLista>

export function Chips({ lista, regioes, classe }: { lista: Lista; regioes: string[]; classe: string }) {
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

export function CampoBusca({ lista, classe, rotulo }: { lista: Lista; classe: string; rotulo: string }) {
  return (
    <label className={classe}>
      <Ic n="busca" t={18} />
      <input type="search" enterKeyHint="search" autoComplete="off" placeholder={rotulo} aria-label={rotulo} value={lista.busca} onChange={(e) => lista.setBusca(e.target.value)} />
      {lista.busca && <button type="button" aria-label="Limpar busca" onClick={() => lista.setBusca('')}><Ic n="fechar" t={16} /></button>}
    </label>
  )
}

export function CampoFoto({ c, entrada }: { c: Chegada; entrada: RefObject<HTMLInputElement | null> }) {
  return <input ref={entrada} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void c.usarFoto(f) }} />
}
export function textoGps(c: Chegada, avulso?: boolean) {
  if (!c.gps) return c.buscando ? 'Procurando o GPS…' : 'GPS desligado'
  const prec = `precisão ${Math.round(c.gps.precisao)} m`
  if (avulso) return `GPS ok · ${prec}`
  if (c.conferindo) return `Conferindo o endereço do local… · ${prec}`
  if (c.fora) return `Fora do local · ${c.distTxt}`
  if (c.noLocal) return `No local · ${c.distTxt} · ${prec}`
  return `Não deu para conferir o local · ${prec}`
}
export function Avisos({ c, avulso, classe }: { c: Chegada; avulso?: boolean; classe: string }) {
  return <>
    {c.erroGps && <p className={classe + ' nv-v-erro'} role="alert">{c.erroGps} <button type="button" className="toque" onClick={c.tentarDeNovo}>Tentar de novo</button></p>}
    {c.fora && !avulso && <p className={classe + ' nv-v-fora'}>Você está a {c.distTxt} {c.referenciaDe}. A vistoria pode ser aberta, mas o relatório vai mostrar "foto tirada fora da unidade".</p>}
    {c.semConferir && c.gps && !avulso && <p className={classe + ' nv-v-fora'}>Não deu para achar o endereço do local no mapa, então o app não tem como dizer se você está nele. Confira o endereço do cadastro.</p>}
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
/** Deslizar para abrir (linha 2): evita abrir sem querer com o celular na mão; no teclado, Enter abre. */
export function Deslizar({ rotulo, ativo, ok }: { rotulo: string; ativo: boolean; ok: () => void }) {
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
export function Esqueleto() {
  return <div aria-busy="true" aria-label="Carregando os locais">{[0, 1, 2, 3].map((i) => <div key={i} className="nv-esq" style={{ height: 68, marginTop: 10 }} />)}</div>
}

/** Cabeçalho da aba Ranking e histórico: o mesmo da nova vistoria de cada linha, com as abas da pasta logo abaixo. */
