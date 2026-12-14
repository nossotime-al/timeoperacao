import { useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import { abrirWhatsApp } from '../lib/whatsapp'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { modoDe, type Local } from './locais'
import { useEsc } from './movimento'
import { type Operacao, type Pasta } from './operacao'
import {
  PERIODOS, buscar, codigoBoletim, desdeDe, extracoesBoletim, numeroBoletim, panorama, registrarBoletim, registrarNaVisita,
  rotuloPeriodo, textoBoletim, usePainel, type LinhaR, type Panorama, type Periodo, type Visto,
} from './painel'
import { PainelNovo, cls3, type Vista } from './PainelNovo'
import { codigoDe, dataHora, parecer, resumoTexto, veredito, type Usuario } from './relatorio'
import { DEMO } from '../lib/firebase'
import { ApagarComSenha } from './ApagarComSenha'
import type { Alvo } from './apagar'

// prévia: ?papel=vistoriador mostra o painel como quem não é ADM (sem o apagar da vistoria publicada)
const DEMO_VISTORIADOR = DEMO && typeof location !== 'undefined' && new URLSearchParams(location.search).get('papel') === 'vistoriador'
/** id da visita no banco: lida do sistema, ou feita aqui e já gravada */
const vidDe = (v: Visto) => (v.origem === 'aparelho' ? v.coleta.nuvem?.vid : v.id)
import { Ajuda } from './AjudaNova'

/*
 * Etapa 5 do rascunho (dono 11/12): Painel = ranking, histórico e o consolidado (boletim) de cada pasta.
 * Aberto pela aba Painel do Início (e Vistorias, direto no histórico). As telas aprovadas não mudam: só ganham o destino
 * dos botões que estavam "na próxima etapa".
 * Três disposições diferentes:
 *   1 Claro · panorama editorial: rosca e números, o que pede ação, referência, o que mais aparece e o histórico; boletim na barra fixa
 *   2 Escuro · comando: pastas em blocos, faixa de números, abas Ranking / Problemas / Histórico em tabela, tendência de cada local
 *   3 Cor do cliente · briefing: o que você precisa saber em três cartões, a ordem de prioridade, os bem avaliados e a linha do tempo
 */

/** nota e busca (dono 13/12): o número tocado no Início abre as vistorias já filtradas (Críticas abre as péssimas). */
export type NotaF = '' | 'Péssima' | 'Regular' | 'Boa'
export type Foco = { secao?: 'historico'; orgao?: string; local?: string; nota?: NotaF; busca?: string }
type Op = Pick<Operacao, 'pastas' | 'conformidade'>
type Props = {
  linha: Linha; op: Op; usuario: Usuario; foco?: Foco; sair: (mais?: boolean) => void
  /** botão de atualizar: lê de novo também as pastas e os números do Início */
  recarregarOp?: () => Promise<void>
  /** dentro da pasta (aba Ranking e histórico): o cabeçalho e as abas vêm da pasta, e o voltar do celular é dela */
  topo?: ReactNode; gancho?: RefObject<(() => boolean) | null>
}
export type Folha = null | { t: 'visita'; v: Visto } | { t: 'boletim' } | { t: 'faltam' } | { t: 'pastas' }
export const SIT: Record<string, string> = { Boa: 'bom', Regular: 'regular', 'Péssima': 'pessimo' }
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function Painel({ linha, op, usuario, foco, sair, topo, gancho, recarregarOp }: Props) {
  const lidos = usePainel(op.pastas, usuario)
  // vistorias apagadas agora pelo ADM (com a senha): saem do painel, do histórico e do boletim na hora
  const [fora, setFora] = useState<Set<string>>(() => new Set())
  const dados = useMemo(() => (fora.size ? { ...lidos, vistos: lidos.vistos.filter((v) => !fora.has(`${v.origem}:${v.id}`) && !fora.has(`vid:${vidDe(v) ?? '-'}`)) } : lidos), [lidos, fora])
  const [apagando, setApagando] = useState<{ v: Visto; alvo: Alvo } | null>(null)
  const [orgao, setOrgao] = useState(foco?.orgao ?? '')
  const [regiao, setRegiao] = useState('')
  const [busca, setBusca] = useState(foco?.busca ?? '')
  const [folha, setFolha] = useState<Folha>(null)
  const [aviso, setAviso] = useState('')
  const [vista, setVista] = useState<Vista>(topo ? 'ranking' : foco?.secao === 'historico' || foco?.nota || foco?.busca ? 'vistorias' : 'painel')
  // pedido de filtro vindo de um número tocado (Início ou o próprio painel): n muda a cada toque
  const [pedido, setPedido] = useState<{ nota: NotaF; n: number }>({ nota: foco?.nota ?? '', n: 0 })
  /** Abre as vistorias com a nota e a busca do número tocado; dentro da pasta, desce até a lista. */
  const verHist = (o: { nota?: NotaF; busca?: string } = {}) => {
    setPedido((p) => ({ nota: o.nota ?? '', n: p.n + 1 }))
    setBusca(o.busca ?? '')
    if (topo) requestAnimationFrame(() => document.getElementById('nv-p-hist')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
    else { setVista('vistorias'); scrollTo({ top: 0 }) }
  }
  /** Desce até a lista de quem pede ação. */
  const verAcao = () => requestAnimationFrame(() => document.getElementById('nv-p-acao')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  const querMais = useRef(false)
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 2600); return () => clearTimeout(t) }, [aviso])
  const pasta = op.pastas.find((p) => p.orgao === orgao) ?? null
  const b = useMemo(() => panorama(dados.vistos, dados.unidades, { orgao, regiao }), [dados, orgao, regiao])
  const hist = useMemo(() => buscar(b.visitas, busca), [b, busca])
  const escolherPasta = (o: string) => { tocar(); setOrgao(o); setRegiao(''); setBusca('') }
  const escolherRegiao = (r: string) => { tocar(); setRegiao(r) }
  const abrir = (v: Visto) => { tocar(); setFolha({ t: 'visita', v }) }
  /** Só o ADM da secretaria apaga uma vistoria publicada (o servidor confere de novo, com a senha). */
  const podeApagar = (v: Visto) => (DEMO ? !DEMO_VISTORIADOR : Boolean(op.pastas.find((p) => p.orgao === v.orgao)?.adm))
  const pedirApagar = (v: Visto) => {
    tocar()
    const sigla = op.pastas.find((p) => p.orgao === v.orgao)?.sigla ?? ''
    setApagando({ v, alvo: { vid: vidDe(v), orgao: v.orgao, tipo: 'publicada', titulo: v.local.nome, detalhe: [`Relatório nº ${v.id}`, sigla, dataHora(v.data), v.vistoriador].filter(Boolean).join(' · '), chave: v.chave } })
  }
  const apagou = () => {
    const a = apagando
    setApagando(null)
    if (!a) return
    setFora((s) => { const n = new Set(s); n.add(`${a.v.origem}:${a.v.id}`); const vid = vidDe(a.v); if (vid) n.add(`vid:${vid}`); return n })
    setFolha(null)
    setAviso('Vistoria apagada. Fica 30 dias na lixeira dos Acessos.')
  }

  // vindo do Início: o histórico, ou o relatório da última visita de um local que pede revisão
  const focou = useRef(false)
  useEffect(() => {
    if (focou.current || dados.carregando) return
    focou.current = true
    if (foco?.local) { const v = dados.vistos.filter((x) => x.local.nome === foco.local && (!foco.orgao || x.orgao === foco.orgao)).sort((a, z) => z.data.localeCompare(a.data))[0]; if (v) setFolha({ t: 'visita', v }) }
    // no modelo claro, fora da pasta, a lista já é a tela: não rola, para o topo com o voltar ficar à vista (dono 14/12)
    if (foco?.secao === 'historico' && (topo || linha !== 1)) requestAnimationFrame(() => document.getElementById('nv-p-hist')?.scrollIntoView({ block: 'start' }))
  }, [dados.carregando])

  // voltar do celular: fecha a folha aberta; sem folha, volta ao Início
  const folhaRef = useRef(folha)
  folhaRef.current = folha
  // dentro das vistorias agrupadas, o voltar sobe um nível (unidade, assunto, secretaria) antes de sair
  const subir = useRef<(() => boolean) | null>(null)
  if (gancho) gancho.current = () => { if (folhaRef.current) { setFolha(null); return true } return subir.current?.() ?? false }
  useEffect(() => {
    if (topo) return
    try { history.pushState({ nv: 'painel' }, '') } catch { /* sem histórico */ }
    const f = () => {
      if (folhaRef.current) { setFolha(null); try { history.pushState({ nv: 'painel' }, '') } catch { /* idem */ } }
      else if (!querMais.current && !saindo.current && subir.current?.()) { try { history.pushState({ nv: 'painel' }, '') } catch { /* idem */ } }
      else sair(querMais.current)
    }
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [])
  const saindo = useRef(false)
  const voltar = () => { tocar(); saindo.current = true; try { history.back() } catch { sair() } }

  const atualizar = async () => { await Promise.all([lidos.recarregar(), recarregarOp?.()]) }
  const k: KP = { atualizar, topo, linha, op, b, pasta, orgao, regiao, busca, hist, carregando: dados.carregando, erro: dados.erro, escolherPasta, escolherRegiao, setBusca, abrir, setFolha, voltar, aviso: setAviso, secao: foco?.secao, subir, pedido, verHist, verAcao }
  return (
    <div className={'nv-pn ' + (topo ? 'r' : cls3(linha) + ' nv-pn-solto')}>
      <PainelNovo k={k} vista={vista} mudarVista={(v) => { tocar(); setVista(v) }} irMais={() => { querMais.current = true; voltar() }} />
      {folha && (
        <FolhaP linha={linha} fechar={() => setFolha(null)} pausado={Boolean(apagando)} rotulo={folha.t === 'visita' ? `Relatório ${folha.v.id}` : folha.t === 'boletim' ? 'Boletim consolidado' : folha.t === 'faltam' ? 'Faltam vistoriar' : 'Escolher a pasta'}>
          {folha.t === 'visita' ? <DocVisita v={folha.v} op={op} usuario={usuario} aviso={setAviso} apagar={podeApagar(folha.v) ? () => pedirApagar(folha.v) : undefined} />
            : folha.t === 'boletim' ? <DocBoletim k={k} dados={dados} usuario={usuario} />
            : folha.t === 'faltam' ? <Faltam b={b} pasta={pasta} />
            : <EscolherPasta k={k} fechar={() => setFolha(null)} />}
        </FolhaP>
      )}
      {apagando && <ApagarComSenha linha={linha} alvo={apagando.alvo} fechar={() => setApagando(null)} apagou={apagou} />}
      {aviso && <div className="nv-aviso" role="status"><span><b>{aviso}</b></span><button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}><Ic n="fechar" /></button></div>}
    </div>
  )
}
export type KP = {
  atualizar?: () => Promise<void>
  topo?: ReactNode; linha: Linha; op: Op; b: Panorama; pasta: Pasta | null; orgao: string; regiao: string; busca: string; hist: Visto[]; carregando: boolean; erro: string
  escolherPasta: (o: string) => void; escolherRegiao: (r: string) => void; setBusca: (s: string) => void; abrir: (v: Visto) => void
  setFolha: (f: Folha) => void; voltar: () => void; aviso: (t: string) => void; secao?: 'historico'
  /** o voltar do celular sobe um nível nas vistorias agrupadas */
  subir?: MutableRefObject<(() => boolean) | null>
  /** números tocáveis (dono 13/12): abrir as vistorias filtradas, ou descer até quem pede ação */
  pedido: { nota: NotaF; n: number }; verHist: (o?: { nota?: NotaF; busca?: string }) => void; verAcao: () => void
}

// ---------------------------------------------------------------- peças comuns
/** Rosca das notas dos locais (pela última visita), com a conformidade no meio. */
export function Rosca({ b, t = 132, w = 13, escuro = false }: { b: Panorama; t?: number; w?: number; escuro?: boolean }) {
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
export const Medidor = ({ v }: { v: Visto }) => <span className={'nv-p-med ' + SIT[v.nivel]} aria-hidden="true"><i style={{ width: `${Math.max(4, v.pontos)}%` }} /></span>
/** Melhorou ou piorou desde a visita anterior (o índice baixa quando melhora). */
export function Tendencia({ l, mono = false }: { l: LinhaR; mono?: boolean }) {
  if (l.delta === null || l.delta === 0) return l.delta === 0 ? <span className="nv-p-tend igual">{mono ? '= ' : ''}igual</span> : null
  const melhor = l.delta < 0
  return <span className={'nv-p-tend ' + (melhor ? 'melhor' : 'pior')} title={`Índice ${l.antes?.pontos} na visita anterior`}><Ic n={melhor ? 'descer' : 'subir'} t={13} w={2.4} />{melhor ? 'melhorou' : 'piorou'} {Math.abs(l.delta)}</span>
}
export const Reinc = ({ l }: { l: LinhaR }) => (l.reincidente > 1 ? <em className="nv-p-reinc">reincidente · {l.reincidente}×</em> : null)
export const Nota = ({ v }: { v: Visto }) => <span className={'nv-p-nota ' + SIT[v.nivel]}><i />{v.nivel}</span>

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
export const chipsRegioes = (k: KP): [string, string][] => [['', k.pasta?.sigla === 'SMS' || k.pasta?.sigla === 'SEMED' ? 'Geral Maceió' : 'Todas'], ...k.b.regioes.map((r): [string, string] => [r, r])]

export function Vazio({ k }: { k: KP }) {
  if (k.carregando) return <div className="nv-p-vazio" aria-busy="true"><span className="nv-gira" />Lendo as vistorias</div>
  if (k.erro) return <p className="nv-msg nv-msg-erro" role="alert">Não deu para ler as vistorias agora. {k.erro}</p>
  return null
}
export const nomeEscopo = (k: KP) => (k.pasta ? k.pasta.nome : 'Todas as pastas')
export const descProb = (v: Visto) => (v.problemas[0] ? v.problemas[0].item + (v.problemas.length > 1 ? ` e mais ${v.problemas.length - 1}` : '') : `${v.avaliados} itens bons`)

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
function FolhaP({ linha, rotulo, fechar, children, pausado }: { linha: Linha; rotulo: string; fechar: () => void; children: ReactNode; pausado?: boolean }) {
  useEsc(fechar, !pausado)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div className="nv-folha-fundo" onClick={fechar}>
      <section ref={ref} tabIndex={-1} className="nv-folha nv-p-folha" role="dialog" aria-modal="true" aria-label={rotulo} onClick={(e) => e.stopPropagation()}>
        <span className="nv-folha-alca" aria-hidden="true" />
        {linha === 1
          ? <button type="button" className="nv-p-voltar toque" onClick={() => { tocar(); fechar() }}><Ic n="voltar" t={18} w={2.2} />Voltar</button>
          : <button type="button" className="nv-p-fechar toque" aria-label="Fechar" onClick={() => { tocar(); fechar() }}><Ic n="fechar" t={18} /></button>}
        {children}
      </section>
    </div>
  )
}
function Faltam({ b, pasta }: { b: Panorama; pasta: Pasta | null }) {
  return (
    <>
      <h2>Faltam vistoriar<Ajuda chave="faltam" /></h2>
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

function DocVisita({ v, op, usuario, aviso, apagar }: { v: Visto; op: Op; usuario: Usuario; aviso: (t: string) => void; apagar?: () => void }) {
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
      {apagar && <button type="button" className="ap-tira ap-tira-adm toque" onClick={apagar} aria-label={`Apagar a vistoria de ${v.local.nome}. Só o ADM vê esta opção.`}><Ic n="lixo" t={16} w={2} />Apagar esta vistoria</button>}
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
      <h3 className="nv-p-bol-t">O que vai no PDF<Ajuda chave="boletim" /></h3>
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
