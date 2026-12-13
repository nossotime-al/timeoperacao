import { useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent as EvP, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CFG } from '../config'
import type { K } from './Coleta'
import { conferenciaDo, ehVisa, type AssinaturaNotif, type Notificacao } from './coleta'
import { Ic, type NomeIcone } from './icones'
import { tocar, type Linha } from './linha'
import { useEsc } from './movimento'
import { clsDa } from './PastaNova'
import { traco, type Ponto } from './Relatorio'
import { roteiroDe } from './roteiros'

/*
 * Pedido do dono (13/12, com a foto do formulário em papel): "Acrescenta isso na vigilância, faça com que o formulário seja
 * clicáveis, com anexo e voz." É a NOTIFICAÇÃO da Vigilância Sanitária, campo por campo como no papel (1 a 3, o texto da
 * fiscalização, o prazo e a ciência), agora tocável:
 *  - os dados do estabelecimento já vêm do local da visita e do termo (e o aparelho lembra o que foi digitado para a próxima);
 *  - dia, mês, ano e hora vêm sozinhos; o prazo e a norma vêm do termo da inspeção;
 *  - voz em todos os campos: o microfone de cada campo ou o grande, embaixo, que dita no campo em que se está.
 *    Comandos falados: "vírgula", "ponto final", "dois pontos", "nova linha" e "próximo campo";
 *  - anexos: fotos (com o carimbo de data, hora e lugar) e PDFs, que vão no fim do documento;
 *  - a ciência: o texto inteiro para o notificado ler, e os dois quadros de assinatura (notificado e técnico).
 *    Cada pessoa assina com o próprio dedo; o app só dá o espaço. Assinada, a notificação trava: para mudar, tira as assinaturas;
 *  - o PDF sai no formato do formulário oficial (pdfNotificacao.ts).
 * As três aparências (Aurora, Cockpit, Marca) usam as mesmas peças; muda só o acabamento (notificacao.css).
 */

type CampoN = { id: string; n: string; rotulo: string; dica?: string; tipo?: 'text' | 'tel' | 'email' | 'date'; teclado?: 'numeric' | 'text'; meia?: boolean; curto?: boolean }
export const CAMPOS_NOTIF: CampoN[] = [
  { id: 'razao', n: '1', rotulo: 'Razão social', dica: 'Como está no CNPJ' },
  { id: 'fantasia', n: '1.1', rotulo: 'Denominação do estabelecimento', dica: 'Nome fantasia' },
  { id: 'ramo', n: '1.2', rotulo: 'Ramo de atividade', dica: 'Ex.: restaurante, farmácia, salão' },
  { id: 'cnpj', n: '1.3', rotulo: 'CNPJ', dica: '00.000.000/0000-00', teclado: 'numeric', meia: true },
  { id: 'alvara', n: '1.4', rotulo: 'Alvará Sanitário nº', meia: true },
  { id: 'alvaraEm', n: '1.4.1', rotulo: 'Alvará expedido em', tipo: 'date', meia: true },
  { id: 'endereco', n: '1.5', rotulo: 'Endereço' },
  { id: 'cidade', n: '1.6', rotulo: 'Cidade', meia: true },
  { id: 'uf', n: '1.7', rotulo: 'Estado', meia: true, curto: true },
  { id: 'tel', n: '1.8', rotulo: 'Telefone', tipo: 'tel', meia: true },
  { id: 'fax', n: '1.9', rotulo: 'Fax', tipo: 'tel', meia: true },
  { id: 'email', n: '1.10', rotulo: 'E-mail', tipo: 'email' },
  { id: 'representante', n: '2', rotulo: 'Representante legal' },
  { id: 'responsavel', n: '3', rotulo: 'Responsável técnico' },
]
/** campos do texto (fora do bloco 1 a 3) */
const TEXTOS = ['legislacao', 'motivo', 'senhoria', 'prazo', 'localCiencia', 'numero'] as const
type Texto = (typeof TEXTOS)[number]
/** ordem do "próximo campo" falado */
const ORDEM = ['numero', ...CAMPOS_NOTIF.filter((c) => c.tipo !== 'date').map((c) => c.id), 'legislacao', 'motivo', 'senhoria', 'prazo', 'localCiencia']
const ROTULO: Record<string, string> = { numero: 'Número', legislacao: 'Legislação infringida', motivo: 'Em virtude de', senhoria: 'Notificado (v. senhoria)', prazo: 'Prazo em dias', localCiencia: 'Local da ciência', ...Object.fromEntries(CAMPOS_NOTIF.map((c) => [c.id, c.rotulo])) }
const PRAZOS = ['5', '10', '15', '30', '60']

const so = (t: string) => (t ?? '').replace(/\D/g, '')
export const formatarCnpj = (t: string) => {
  const d = so(t).slice(0, 14)
  if (d.length !== 14) return t
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}
/** confere os dígitos do CNPJ (o mesmo cálculo da Receita) */
export function cnpjValido(t: string): boolean {
  const d = so(t)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const s = pesos.reduce((a, p, i) => a + Number(d[i]) * p, 0) % 11
    return s < 2 ? 0 : 11 - s
  }
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}
const agora = () => new Date().toISOString()
const fuso = { timeZone: 'America/Sao_Paulo' } as const
/** "2026-12-13" e "14:44" no fuso de Maceió */
const diaDe = (iso: string) => new Intl.DateTimeFormat('sv-SE', fuso).format(new Date(iso))
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { ...fuso, hour: '2-digit', minute: '2-digit' })
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const partesDe = (iso: string) => {
  const [a, m, d] = diaDe(iso).split('-')
  return { dia: String(Number(d)), mes: MESES[Number(m) - 1], ano: a, hora: horaDe(iso), data: `${d}/${m}/${a}` }
}

// ---------------------------------------------------------------- o que o aparelho lembra de cada estabelecimento
const chaveEstab = (orgao: string, cnpj: string, nome: string) => `nv-estab:${orgao}:${so(cnpj).length === 14 ? so(cnpj) : nome.trim().toLowerCase()}`
const LEMBRA = ['razao', 'fantasia', 'ramo', 'cnpj', 'alvara', 'alvaraEm', 'endereco', 'tel', 'fax', 'email', 'representante', 'responsavel']
function lembrado(orgao: string, cnpj: string, nome: string): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(chaveEstab(orgao, cnpj, nome)) || '{}') as Record<string, string> } catch { return {} }
}
function lembrar(orgao: string, campos: Record<string, string>) {
  const guardar = Object.fromEntries(LEMBRA.filter((c) => campos[c]?.trim()).map((c) => [c, campos[c].trim()]))
  if (!Object.keys(guardar).length) return
  try {
    if (campos.cnpj && so(campos.cnpj).length === 14) localStorage.setItem(chaveEstab(orgao, campos.cnpj, ''), JSON.stringify(guardar))
    if (campos.fantasia?.trim()) localStorage.setItem(chaveEstab(orgao, '', campos.fantasia), JSON.stringify(guardar))
  } catch { /* sem espaço: só não lembra */ }
}

/** A notificação nova já vem com o que a visita sabe: o local, o termo, a cidade, o dia e a hora. */
export function novaNotificacao(k: K): Notificacao & { auto: string[] } {
  const { local, c } = k
  const ficha = c.d.ficha
  const cnpj = so(local.codigo).length === 14 ? formatarCnpj(local.codigo) : ''
  const memo = lembrado(c.d.orgao, cnpj, local.nome)
  const base: Record<string, string> = {
    fantasia: local.avulso ? '' : local.nome,
    ramo: local.tipo && !/estabelecimento|avulso/i.test(local.tipo) ? local.tipo : '',
    cnpj,
    endereco: [local.unidade?.address || local.endereco, local.regiao && !/^\s*$/.test(local.regiao) ? local.regiao : ''].filter((x) => x && !/onde você estiver/i.test(x)).join(' · '),
    cidade: CFG.cidade || 'Maceió',
    uf: CFG.uf || 'AL',
    representante: local.responsavel ?? '',
  }
  const campos: Record<string, string> = Object.fromEntries(CAMPOS_NOTIF.map((x) => [x.id, (memo[x.id] || base[x.id] || '').trim()]))
  const prazo = so(String(ficha.prazo ?? ''))
  const n: Notificacao = {
    numero: String(ficha.termo ?? '').trim(),
    campos,
    quando: agora(),
    legislacao: String(ficha.dispositivo ?? '').trim(),
    motivo: '',
    senhoria: campos.representante,
    prazo,
    localCiencia: campos.cidade,
    anexos: [],
    criada: agora(), mudada: agora(),
  }
  const auto = [
    ...CAMPOS_NOTIF.filter((x) => campos[x.id]).map((x) => x.id),
    ...(['numero', 'legislacao', 'senhoria', 'prazo', 'localCiencia'] as const).filter((x) => n[x]),
    'quando',
  ]
  return { ...n, auto }
}

/** O que a visita encontrou (respostas "Não" e itens ruins), para pôr em "em virtude de" com um toque. */
function achados(k: K): string[] {
  const d = k.c.d
  const perg = conferenciaDo(d.modo)
  const nao = perg.filter((p) => d.conferencia[p.id] === 'Não').map((p) => p.t.replace(/\?$/, '').trim())
  const ruins = d.ambientes.filter((a) => a.ia && a.ia.situacao !== 'Bom' && a.ia.descricao).map((a) => `${a.nome}: ${a.ia!.descricao.trim()}`)
  return [...nao.map((t) => `Em desacordo: ${t.charAt(0).toLowerCase() + t.slice(1)}.`), ...ruins]
}

/** Pronta quando tem o essencial e as duas assinaturas (ou a recusa registrada). */
export function situacaoNotif(n?: Notificacao) {
  if (!n) return { feitos: 0, total: 9, falta: [] as string[], pronta: false, assinada: false }
  const itens: [string, boolean][] = [
    ['razão social ou nome', !!(n.campos.razao?.trim() || n.campos.fantasia?.trim())],
    ['CNPJ', !!n.campos.cnpj?.trim()],
    ['endereço', !!n.campos.endereco?.trim()],
    ['legislação', !!n.legislacao.trim()],
    ['o motivo', n.motivo.trim().length >= 10],
    ['o notificado', !!n.senhoria.trim()],
    ['o prazo', Number(n.prazo) > 0],
    ['a assinatura do técnico', !!n.tecnico],
    ['a ciência do notificado', !!(n.notificado || n.recusa)],
  ]
  const falta = itens.filter(([, ok]) => !ok).map(([t]) => t)
  return { feitos: itens.length - falta.length, total: itens.length, falta, pronta: !falta.length, assinada: !!(n.tecnico || n.notificado || n.recusa) }
}

/** O texto da notificação, como sai no documento (o notificado lê antes de assinar). */
export function textoNotificacao(n: Notificacao): { abertura: string; motivo: string; fecho: string } {
  const p = partesDe(n.quando)
  const v = (t: string, vazio = '________') => (t?.trim() ? t.trim() : vazio)
  return {
    abertura: `Ao(s) ${p.dia} dia(s) do mês de ${p.mes} do ano ${p.ano}, às ${p.hora.replace(':', 'h')}, no exercício de FISCALIZAÇÃO E CONTROLE SANITÁRIO, verifiquei(amos) que o estabelecimento acima citado infringiu a legislação em vigor: ${v(n.legislacao)}, em virtude de:`,
    motivo: v(n.motivo, '(descrever as irregularidades)'),
    fecho: `Pelo qual NOTIFICAMOS v. senhoria ${v(n.senhoria)} (proprietário e representante legal da empresa) a tudo presente, a fim de sanar as irregularidades acima citadas, no prazo de ${v(n.prazo, '___')} dias, sob pena de iniciarmos o Processo Administrativo Sanitário competente, para aplicação das sanções legais previstas. Para tanto, extraímos o presente documento em 03 (três) vias, assinadas por mim (nós), inspetor(es) da Vigilância Sanitária, cientificando-o do teor.`,
  }
}

// ---------------------------------------------------------------- ditado (reconhecimento de voz do aparelho, em português)
type SR = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null; start: () => void; stop: () => void; abort: () => void
}
const reconhecedor = (): (new () => SR) | undefined => {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as Record<string, unknown>
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => SR) | undefined
}
type Alvo = { id: string; ler: () => string; por: (v: string) => void; linhas: boolean }

/** Comandos falados viram pontuação; "próximo campo" passa para o campo seguinte. */
export function falado(t: string, linhas: boolean): { texto: string; proximo: boolean } {
  let s = ' ' + t + ' '
  const proximo = /\bpr[oó]ximo campo\b/i.test(s)
  s = s.replace(/\s*\bpr[oó]ximo campo\b\s*/gi, ' ')
  s = s.replace(/\s*\bponto e v[ií]rgula\b/gi, ';')
  s = s.replace(/\s*\bv[ií]rgula\b/gi, ',')
  s = s.replace(/\s*\bponto final\b/gi, '.')
  s = s.replace(/\s*\bdois pontos\b/gi, ':')
  s = s.replace(/\s*\bponto de interroga[cç][aã]o\b/gi, '?')
  s = s.replace(/\s*\b(nova linha|pr[oó]xima linha|novo par[aá]grafo)\b\s*/gi, linhas ? '\n' : ' ')
  s = s.replace(/[ \t]+([,.;:?])/g, '$1').replace(/([,.;:?])(?=[^\s\n\d])/g, '$1 ').replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n')
  s = s.replace(/(^|[.?]\s+|\n)(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase())
  return { texto: s.replace(/^[ \t]+|[ \t]+$/g, ''), proximo }
}
function juntar(base: string, t: string): string {
  if (!t) return base
  if (!base.trim()) return t.charAt(0).toUpperCase() + t.slice(1)
  if (/^[,.;:?\n]/.test(t) || /[\s\n]$/.test(base)) return base + t
  const cap = /[.?]\s*$/.test(base)
  return base + ' ' + (cap ? t.charAt(0).toUpperCase() + t.slice(1) : t)
}

function useDitado(avisar: (t: string) => void, proximoDe: (id: string) => Alvo | null) {
  const Rec = reconhecedor()
  const [ouvindo, setOuvindo] = useState<string | null>(null)
  const [nivel, setNivel] = useState('')
  const rec = useRef<SR | null>(null)
  const alvo = useRef<Alvo | null>(null)
  const quer = useRef(false)
  const base = useRef('')
  useEffect(() => () => { quer.current = false; rec.current?.abort() }, [])

  const comecar = () => {
    if (!Rec || !alvo.current) return
    const r = new Rec()
    r.lang = 'pt-BR'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1
    base.current = alvo.current.ler()
    r.onresult = (e) => {
      const a = alvo.current; if (!a) return
      let fin = '', par = ''
      for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) fin += x[0].transcript + ' '; else par += x[0].transcript }
      const { texto, proximo } = falado(fin + par, a.linhas)
      a.por(juntar(base.current, texto))
      setNivel(par || fin.slice(-40))
      if (proximo && /pr[oó]ximo campo\s*$/i.test(fin.trim())) {
        const prox = proximoDe(a.id)
        r.onend = null; r.abort()
        if (prox) { alvo.current = prox; setOuvindo(prox.id); comecar() } else parar()
      }
    }
    r.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { quer.current = false; avisar('O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador.') }
      else if (ev.error === 'network') { quer.current = false; avisar('O ditado precisa de internet neste aparelho. Digite por enquanto.') }
    }
    r.onend = () => {
      // o aparelho para sozinho depois de um silêncio: continua enquanto a pessoa não tocar para parar
      if (quer.current && alvo.current) { try { comecar() } catch { parar() } } else { setOuvindo(null); setNivel('') }
    }
    rec.current = r
    try { r.start() } catch { parar() }
  }
  const parar = () => {
    quer.current = false
    const r = rec.current; rec.current = null
    if (r) { r.onend = null; try { r.stop() } catch { /* já parou */ } }
    setOuvindo(null); setNivel('')
  }
  const ligar = (a: Alvo) => {
    tocar()
    if (!Rec) { avisar('Este navegador não tem ditado. Use o microfone do teclado.'); return false }
    if (ouvindo === a.id) { parar(); return false }
    if (rec.current) { rec.current.onend = null; rec.current.abort(); rec.current = null }
    alvo.current = a; quer.current = true; setOuvindo(a.id)
    comecar()
    return true
  }
  return { suportado: !!Rec, ouvindo, nivel, ligar, parar }
}

// ---------------------------------------------------------------- cartão na ficha (Aurora, Cockpit e Marca)
export function CartaoNotificacao({ k }: { k: K }) {
  const { c } = k
  if (!ehVisa(c.d.modo)) return null
  const n = c.d.notificacao
  const s = situacaoNotif(n)
  const pede = /notifica|intima|orienta|auto de infra/i.test(String(c.d.ficha.medida ?? ''))
  const r = 15, volta = 2 * Math.PI * r
  return (
    <button type="button" className={'nv-ntc toque' + (n ? ' tem' : '') + (s.pronta ? ' pronta' : '') + (pede && !n ? ' pede' : '')}
      onClick={() => k.abrir({ t: 'notificacao' })} aria-label={n ? `Abrir a notificação${n.numero ? ' nº ' + n.numero : ''}: ${s.feitos} de ${s.total} partes prontas` : 'Fazer a notificação da Vigilância Sanitária'}>
      <span className="nv-ntc-ic" aria-hidden="true">
        {n ? (
          <svg viewBox="0 0 36 36" width="40" height="40"><circle cx="18" cy="18" r={r} className="trilho" /><circle cx="18" cy="18" r={r} className="arco" strokeDasharray={volta} strokeDashoffset={volta * (1 - s.feitos / s.total)} /></svg>
        ) : null}
        <Ic n={s.pronta ? 'ok' : 'doc'} t={20} w={2} />
      </span>
      <span className="nv-ntc-tx">
        <b>Notificação{n?.numero ? <span className="nv-mono"> nº {n.numero}</span> : null}</b>
        <small>{!n ? (pede ? 'A medida escolhida pede notificação. Toque para preencher.' : 'Formulário oficial, com voz e anexos')
          : s.pronta ? `Pronta · prazo de ${n.prazo} dias · ${n.recusa ? 'notificado recusou assinar' : 'assinada pelos dois'}`
          : `${s.feitos} de ${s.total} partes · falta ${s.falta[0]}`}</small>
      </span>
      <span className="nv-ntc-ir" aria-hidden="true"><Ic n="seta" t={18} /></span>
    </button>
  )
}

// ---------------------------------------------------------------- o formulário, em tela cheia
const SECOES = [
  { id: 'nt-dados', t: 'Notificado', ic: 'loja' },
  { id: 'nt-infracao', t: 'Infração', ic: 'alerta' },
  { id: 'nt-prazo', t: 'Prazo', ic: 'calendario' },
  { id: 'nt-anexos', t: 'Anexos', ic: 'clipe' },
  { id: 'nt-ciencia', t: 'Ciência', ic: 'assinar' },
] as const

export function FolhaNotificacao({ k, linha, fechar }: { k: K; linha: Linha; fechar: () => void }) {
  const { c } = k
  const cls = clsDa(linha)
  // abriu pela primeira vez: já vem preenchida com o que a visita sabe
  useEffect(() => { if (!c.d.notificacao) c.notificar(() => novaNotificacao(k)) }, [])
  const n = c.d.notificacao
  const s = situacaoNotif(n)
  const travada = !!(n && (n.tecnico || n.notificado || n.recusa))
  const [secao, setSecao] = useState<string>(SECOES[0].id)
  const [foco, setFoco] = useState('')
  const [visor, setVisor] = useState<string | null>(null)
  const [gerando, setGerando] = useState('')
  const rolagem = useRef<HTMLDivElement>(null)
  const alvos = useRef(new Map<string, Alvo>())
  const nRef = useRef(n); nRef.current = n

  const ler = (id: string): string => {
    const x = nRef.current; if (!x) return ''
    return (TEXTOS as readonly string[]).includes(id) ? String(x[id as Texto] ?? '') : (x.campos[id] ?? '')
  }
  const por = (id: string, v: string) => c.notificar((x) => {
    if (!x) return x
    const auto = ((x as Notificacao & { auto?: string[] }).auto ?? []).filter((a) => a !== id)
    const y = (TEXTOS as readonly string[]).includes(id) ? { ...x, [id]: v } : { ...x, campos: { ...x.campos, [id]: v } }
    return { ...y, auto } as Notificacao
  })
  const alvoDe = (id: string): Alvo => alvos.current.get(id) ?? { id, ler: () => ler(id), por: (v) => por(id, v), linhas: id === 'motivo' }
  const proximoDe = (id: string): Alvo | null => {
    const i = ORDEM.indexOf(id)
    const prox = ORDEM[i + 1]
    if (!prox) return null
    document.querySelector<HTMLElement>(`[data-nt="${prox}"]`)?.focus({ preventScroll: false })
    return alvoDe(prox)
  }
  const dit = useDitado((t) => k.aviso(t), proximoDe)
  const sairDaFolha = () => { dit.parar(); if (nRef.current) lembrar(c.d.orgao, nRef.current.campos); fechar() }
  useEsc(() => { if (visor) setVisor(null); else sairDaFolha() })
  // saiu por qualquer caminho (o voltar do aparelho também): o aparelho lembra o estabelecimento para a próxima
  useEffect(() => () => { if (nRef.current) lembrar(c.d.orgao, nRef.current.campos) }, [])

  // a seção que está na tela acende no índice
  useEffect(() => {
    const raiz = rolagem.current; if (!raiz || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (vis[0]) setSecao(vis[0].target.id)
    }, { root: raiz, rootMargin: '-20% 0px -60% 0px' })
    SECOES.forEach((x) => { const el = document.getElementById(x.id); if (el) io.observe(el) })
    return () => io.disconnect()
  }, [!!n])
  const irPara = (id: string) => { tocar(); document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }

  const sugestoes = useMemo(() => achados(k), [c.d.conferencia, c.d.ambientes])
  const fonte = roteiroDe(c.d.modo)?.fonte

  async function pdf() {
    if (!n || gerando) return
    tocar(); dit.parar()
    try {
      setGerando('Montando o documento')
      const { gerarNotificacao } = await import('./pdfNotificacao')
      const r = await gerarNotificacao({ n, d: c.d, pasta: k.pasta, local: k.local, quem: k.usuario ?? { nome: c.vistoriador, email: '' }, agora: agora(), passo: setGerando })
      c.notificar((x) => (x ? { ...x, baixados: [...(x.baixados ?? []), { por: k.usuario?.nome ?? c.vistoriador, em: agora() }].slice(-30) } : x))
      lembrar(c.d.orgao, n.campos)
      const blob = new Blob([r.bytes as BlobPart], { type: 'application/pdf' })
      const arq = new File([blob], r.nome, { type: 'application/pdf' })
      setGerando('')
      try { if (navigator.canShare?.({ files: [arq] })) { await navigator.share({ files: [arq], title: r.nome }); return } } catch (e) { if ((e as Error)?.name === 'AbortError') return }
      const u = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = u; a.download = r.nome; a.rel = 'noopener'
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(u), 60_000)
      k.aviso(`PDF pronto · ${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'}`)
    } catch (e) { console.error(e); setGerando(''); k.aviso('Não deu para montar o PDF neste aparelho. Tente de novo.') }
  }
  const reabrir = () => {
    if (!n) return
    tocar()
    const antes = { tecnico: n.tecnico, notificado: n.notificado, recusa: n.recusa }
    c.notificar((x) => (x ? { ...x, tecnico: undefined, notificado: undefined, recusa: undefined } : x))
    k.aviso('Assinaturas tiradas: a notificação está aberta para mudar', () => { tocar(); c.notificar((x) => (x ? { ...x, ...antes } : x)) })
  }
  const ditarAqui = () => {
    const id = foco || ORDEM.find((x) => !ler(x).trim()) || 'motivo'
    if (travada) { k.aviso('A notificação está assinada. Para mudar, tire as assinaturas.'); return }
    if (dit.ligar(alvoDe(id))) document.querySelector<HTMLElement>(`[data-nt="${id}"]`)?.focus()
  }

  if (!n) return null
  const props = { n, ler, por, dit, alvos, setFoco, travada }
  const pe = partesDe(n.quando)
  const anelR = 16, anelV = 2 * Math.PI * anelR

  return createPortal(
    <div className={`nv-nt ${cls}`} role="dialog" aria-modal="true" aria-labelledby="nv-nt-t">
      <header className="nv-nt-topo">
        <button type="button" className="nv-nt-volta toque" onClick={sairDaFolha} aria-label="Voltar para a visita"><Ic n="voltar" t={20} w={2} /></button>
        <div className="nv-nt-tit">
          <small>Vigilância Sanitária</small>
          <h2 id="nv-nt-t">Notificação{n.numero ? <span className="nv-mono"> nº {n.numero}</span> : null}</h2>
        </div>
        <span className="nv-nt-anel" role="img" aria-label={`${s.feitos} de ${s.total} partes prontas`}>
          <svg viewBox="0 0 40 40" width="44" height="44"><circle cx="20" cy="20" r={anelR} className="trilho" /><circle cx="20" cy="20" r={anelR} className="arco" strokeDasharray={anelV} strokeDashoffset={anelV * (1 - s.feitos / s.total)} /></svg>
          <b className="nv-mono">{s.feitos}/{s.total}</b>
        </span>
      </header>
      <nav className="nv-nt-indice" aria-label="Partes da notificação">
        {SECOES.map((x) => (
          <button type="button" key={x.id} className={'toque' + (secao === x.id ? ' on' : '')} aria-current={secao === x.id ? 'step' : undefined} onClick={() => irPara(x.id)}>
            <Ic n={x.ic as NomeIcone} t={16} />{x.t}{x.id === 'nt-anexos' && n.anexos.length ? <i className="nv-mono">{n.anexos.length}</i> : null}
          </button>
        ))}
      </nav>

      <div className="nv-nt-rola" ref={rolagem}>
        {travada && (
          <div className="nv-nt-trava" role="status">
            <Ic n="cadeado" t={18} />
            <span><b>Assinada</b><small>Para mudar algum campo, tire as assinaturas. Elas precisam ser feitas de novo.</small></span>
            <button type="button" className="toque" onClick={reabrir}>Tirar assinaturas</button>
          </div>
        )}

        <Bloco id="nt-dados" titulo="Dados do notificado" sub={(n as Notificacao & { auto?: string[] }).auto?.length ? 'Já vieram do local da visita. Toque para corrigir.' : undefined}>
          <div className="nv-nt-grade">
            <Campo {...props} id="numero" num="Nº" rotulo="Número da notificação" dica="Ex.: 0123/2026" meia />
            {CAMPOS_NOTIF.map((x) => <Campo key={x.id} {...props} id={x.id} num={x.n} rotulo={x.rotulo} dica={x.dica} tipo={x.tipo} teclado={x.teclado} meia={x.meia} curto={x.curto} />)}
          </div>
          {n.campos.cnpj && so(n.campos.cnpj).length === 14 && !cnpjValido(n.campos.cnpj) && <p className="nv-nt-alerta" role="alert"><Ic n="alerta" t={16} />Os dígitos deste CNPJ não conferem. Confira o número.</p>}
        </Bloco>

        <Bloco id="nt-infracao" titulo="Fiscalização e infração">
          <div className="nv-nt-quando">
            <label className="nv-nt-c meia">
              <span className="nv-nt-rot"><i className="nv-mono">Dia</i>Data da fiscalização</span>
              <input type="date" value={diaDe(n.quando)} disabled={travada} data-nt="data"
                onChange={(e) => { if (!e.target.value) return; const h = horaDe(n.quando); c.notificar((x) => (x ? { ...x, quando: new Date(`${e.target.value}T${h}:00-03:00`).toISOString() } : x)) }} />
            </label>
            <label className="nv-nt-c meia">
              <span className="nv-nt-rot"><i className="nv-mono">Hora</i>Às</span>
              <input type="time" value={horaDe(n.quando)} disabled={travada} data-nt="hora"
                onChange={(e) => { if (!e.target.value) return; c.notificar((x) => (x ? { ...x, quando: new Date(`${diaDe(x.quando)}T${e.target.value}:00-03:00`).toISOString() } : x)) }} />
            </label>
            <p className="nv-nt-frase">Ao(s) <b>{pe.dia}</b> dia(s) do mês de <b>{pe.mes}</b> do ano <b>{pe.ano}</b>, às <b>{pe.hora.replace(':', 'h')}</b>, no exercício de fiscalização e controle sanitário.</p>
          </div>
          <Campo {...props} id="legislacao" num="Lei" rotulo="Infringiu a legislação em vigor" dica="Ex.: RDC 216/2004, item 4.3.1" grande />
          {fonte && !n.legislacao.includes(fonte.split(' (')[0]) && !travada && (
            <div className="nv-nt-sug" role="group" aria-label="Sugestão de legislação">
              <button type="button" className="toque" onClick={() => { tocar(); por('legislacao', n.legislacao.trim() ? `${n.legislacao.trim()}; ${fonte}` : fonte) }}><Ic n="brilho" t={15} />{fonte.length > 64 ? fonte.slice(0, 62) + '…' : fonte}</button>
            </div>
          )}
          <Campo {...props} id="motivo" num="Motivo" rotulo="Em virtude de" dica="Descreva as irregularidades. Fale: vírgula, ponto final, nova linha." area />
          {sugestoes.length > 0 && !travada && (
            <div className="nv-nt-achados">
              <p className="nv-nt-mini"><Ic n="brilho" t={15} />O que a visita encontrou · toque para pôr no texto</p>
              {sugestoes.slice(0, 6).map((t) => {
                const ja = n.motivo.includes(t)
                return (
                  <button type="button" key={t} className={'toque' + (ja ? ' ja' : '')} aria-pressed={ja} disabled={ja}
                    onClick={() => { tocar(); por('motivo', n.motivo.trim() ? `${n.motivo.trim()}\n${t}` : t) }}>
                    <Ic n={ja ? 'ok' : 'somar'} t={15} w={2} /><span>{t}</span>
                  </button>
                )
              })}
            </div>
          )}
        </Bloco>

        <Bloco id="nt-prazo" titulo="Notificado e prazo">
          <Campo {...props} id="senhoria" num="V. Sª" rotulo="Notificamos v. senhoria" dica="Proprietário ou representante legal" />
          {!travada && n.campos.representante?.trim() && n.senhoria.trim() !== n.campos.representante.trim() && (
            <div className="nv-nt-sug"><button type="button" className="toque" onClick={() => { tocar(); por('senhoria', n.campos.representante.trim()) }}><Ic n="pessoa" t={15} />{n.campos.representante.trim()} · representante legal</button></div>
          )}
          <fieldset className="nv-nt-prazo" disabled={travada}>
            <legend className="nv-nt-rot"><i className="nv-mono">Prazo</i>Para sanar as irregularidades</legend>
            <div className="nv-nt-chips" role="radiogroup" aria-label="Prazo em dias">
              {PRAZOS.map((p) => (
                <button type="button" key={p} role="radio" aria-checked={n.prazo === p} className="toque" onClick={() => { tocar(); por('prazo', n.prazo === p ? '' : p) }}>
                  <b className="nv-mono">{p}</b><small>dias</small>
                </button>
              ))}
              <label className="nv-nt-outro">
                <input inputMode="numeric" pattern="[0-9]*" maxLength={3} aria-label="Outro prazo, em dias" placeholder="Outro" value={PRAZOS.includes(n.prazo) ? '' : n.prazo}
                  data-nt="prazo" onFocus={() => setFoco('prazo')} onChange={(e) => por('prazo', so(e.target.value).slice(0, 3))} />
                <small>dias</small>
              </label>
            </div>
            {Number(n.prazo) > 0 && <p className="nv-nt-mini"><Ic n="calendario" t={15} />Vence em <b>{vence(n.quando, Number(n.prazo))}</b></p>}
          </fieldset>
        </Bloco>

        <Bloco id="nt-anexos" titulo="Anexos" sub="Fotos com o carimbo de data, hora e lugar, e PDFs. Vão no fim do documento.">
          <div className="nv-nt-anexos">
            <ArqBotao k={k} camera rotulo="Tirar foto" ic="camera" travada={travada} />
            <ArqBotao k={k} rotulo="Foto ou PDF" ic="clipe" travada={travada} />
            {n.anexos.map((a, i) => {
              const u = c.url(a.id)
              return (
                <figure key={a.id} className={'nv-nt-anx' + (a.doc ? ' doc' : '')}>
                  <button type="button" className="toque" aria-label={a.doc ? `Abrir o PDF ${a.nome}` : `Ver a foto ${i + 1}`}
                    onClick={() => { tocar(); if (a.doc) { if (u) window.open(u, '_blank', 'noopener') } else setVisor(a.id) }}>
                    {a.doc ? <><Ic n="docpdf" t={26} /><span>{a.nome}</span></> : u ? <img src={u} alt="" loading="lazy" decoding="async" /> : <Ic n="camera" t={22} />}
                  </button>
                  {!travada && <button type="button" className="nv-nt-anx-x toque" aria-label={`Tirar ${a.doc ? a.nome : 'a foto ' + (i + 1)}`}
                    onClick={() => { tocar(); c.apagarAnexoNotif(a.id); k.aviso(a.doc ? 'PDF tirado' : 'Foto tirada') }}><Ic n="fechar" t={14} w={2.4} /></button>}
                </figure>
              )
            })}
          </div>
          {c.preparando > 0 && <p className="nv-nt-mini" role="status"><span className="nv-gira" />Preparando {c.preparando === 1 ? 'o arquivo' : `${c.preparando} arquivos`}…</p>}
        </Bloco>

        <Bloco id="nt-ciencia" titulo="Ciência">
          <Leitura n={n} />
          <div className="nv-nt-grade">
            <Campo {...props} id="localCiencia" num="Local" rotulo="Local" meia />
            <div className="nv-nt-c meia fixo">
              <span className="nv-nt-rot"><i className="nv-mono">Em</i>Data da ciência</span>
              <output>{n.notificado ? partesDe(n.notificado.em).data : n.recusa ? partesDe(n.recusa).data : 'Na hora da assinatura'}</output>
            </div>
          </div>
          <div className="nv-nt-ass-wrap">
          <Quadro linha={linha} rotulo="Notificado" papel="Assina quem recebe a notificação" valor={n.notificado} nomePadrao={n.senhoria}
            recusa={n.recusa} aoRecusar={(r) => c.notificar((x) => (x ? { ...x, recusa: r ? agora() : undefined, notificado: undefined } : x))}
            salvar={(a) => c.notificar((x) => (x ? { ...x, notificado: a ?? undefined, recusa: undefined } : x))} />
          <Quadro linha={linha} rotulo="Técnico" papel="Assina o inspetor da Vigilância Sanitária" valor={n.tecnico} nomePadrao={k.usuario?.nome ?? c.vistoriador} docRotulo="Matrícula"
            salvar={(a) => c.notificar((x) => (x ? { ...x, tecnico: a ?? undefined } : x))} />
          </div>
          {!s.pronta && <p className="nv-nt-falta"><Ic n="alerta" t={16} />Falta {s.falta.slice(0, 3).join(', ')}{s.falta.length > 3 ? ` e mais ${s.falta.length - 3}` : ''}.</p>}
          <button type="button" className="nv-nt-pdf toque" onClick={pdf} disabled={!!gerando}>
            {gerando ? <><span className="nv-gira" />{gerando}…</> : <><Ic n="docpdf" t={20} />{s.pronta ? 'Baixar a notificação em PDF' : 'Baixar o rascunho em PDF'}</>}
          </button>
          {(n.baixados?.length ?? 0) > 0 && <p className="nv-nt-mini">Baixada {n.baixados!.length} {n.baixados!.length === 1 ? 'vez' : 'vezes'} · a última às {horaDe(n.baixados![n.baixados!.length - 1].em)}</p>}
        </Bloco>
        <div className="nv-nt-fim" aria-hidden="true" />
      </div>

      <div className={'nv-nt-doca' + (dit.ouvindo ? ' ouvindo' : '')}>
        {dit.ouvindo ? (
          <p className="nv-nt-ouve" aria-live="polite"><span className="nv-nt-onda" aria-hidden="true"><i /><i /><i /><i /></span><span><b>Ouvindo · {ROTULO[dit.ouvindo] ?? 'campo'}</b><small>{dit.nivel || 'Fale. Diga "próximo campo" para seguir.'}</small></span></p>
        ) : (
          <ArqBotao k={k} rotulo="Anexar" ic="clipe" travada={travada} classe="nv-nt-doca-bt" />
        )}
        <button type="button" className={'nv-nt-mic toque' + (dit.ouvindo ? ' on' : '')} aria-pressed={!!dit.ouvindo} onClick={() => (dit.ouvindo ? dit.parar() : ditarAqui())}
          aria-label={dit.ouvindo ? 'Parar o ditado' : `Ditar${foco ? ' em ' + (ROTULO[foco] ?? 'campo') : ''}`}>
          <Ic n={dit.ouvindo ? 'parar' : 'microfone'} t={26} w={2} />
        </button>
        {!dit.ouvindo && (
          <button type="button" className="nv-nt-doca-bt toque" onClick={pdf} disabled={!!gerando} aria-label="Baixar a notificação em PDF">
            {gerando ? <span className="nv-gira" /> : <Ic n="docpdf" t={22} />}<span>PDF</span>
          </button>
        )}
      </div>
      {visor && <Visor k={k} id={visor} fechar={() => setVisor(null)} />}
    </div>,
    document.body,
  )
}

const vence = (iso: string, dias: number) => {
  const d = new Date(new Date(iso).getTime() + dias * 86400000)
  return d.toLocaleDateString('pt-BR', { ...fuso, weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' })
}

function Bloco({ id, titulo, sub, children }: { id: string; titulo: string; sub?: string; children: ReactNode }) {
  return (
    <section id={id} className="nv-nt-bloco" aria-labelledby={id + '-t'}>
      <header><h3 id={id + '-t'}>{titulo}</h3>{sub && <p>{sub}</p>}</header>
      {children}
    </section>
  )
}

type PropsCampo = {
  n: Notificacao; ler: (id: string) => string; por: (id: string, v: string) => void
  dit: ReturnType<typeof useDitado>; alvos: MutableRefObject<Map<string, Alvo>>; setFoco: (id: string) => void; travada: boolean
  /** o número do campo no papel (1, 1.1, ...) */
  num?: string
  id: string; rotulo: string; dica?: string; tipo?: CampoN['tipo']; teclado?: CampoN['teclado']; meia?: boolean; curto?: boolean; area?: boolean; grande?: boolean
}

/** Um campo do formulário: número do papel, rótulo, o valor e o microfone. Ouvindo, o campo acende e o texto entra enquanto se fala. */
function Campo(p: PropsCampo) {
  const { id, num, rotulo, dica, tipo = 'text', teclado, meia, curto, area, grande, dit, travada, ler, por, setFoco, alvos } = p
  const v = ler(id)
  const ouvindo = dit.ouvindo === id
  const auto = ((p.n as Notificacao & { auto?: string[] }).auto ?? []).includes(id) && !!v
  const ref = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null)
  alvos.current.set(id, { id, ler: () => ler(id), por: (x) => por(id, x), linhas: !!area })
  // texto longo cresce com o que foi escrito ou ditado
  useEffect(() => { const el = ref.current; if (area && el) { el.style.height = 'auto'; el.style.height = Math.min(520, el.scrollHeight + 2) + 'px' } }, [v, area])
  const mudar = (x: string) => por(id, id === 'cnpj' ? formatarCnpj(x) : id === 'uf' ? x.toUpperCase().slice(0, 2) : x)
  const comum = {
    id: 'nt-' + id, 'data-nt': id, value: v, placeholder: dica, disabled: travada, onFocus: () => setFoco(id),
    'aria-describedby': auto ? `nt-${id}-auto` : undefined,
  }
  return (
    <div className={'nv-nt-c' + (meia ? ' meia' : '') + (curto ? ' curto' : '') + (area ? ' area' : '') + (grande ? ' grande' : '') + (ouvindo ? ' ouvindo' : '') + (v ? ' cheio' : '')}>
      <label className="nv-nt-rot" htmlFor={'nt-' + id}>{num ? <i className="nv-mono">{num}</i> : null}{rotulo}</label>
      <div className="nv-nt-caixa">
        {area
          ? <textarea ref={(el) => { ref.current = el }} rows={4} {...comum} onChange={(e) => mudar(e.target.value)} />
          : <input ref={(el) => { ref.current = el }} type={tipo} inputMode={teclado} autoComplete="off" {...comum} onChange={(e) => mudar(e.target.value)} />}
        {tipo !== 'date' && !travada && (
          <button type="button" className={'nv-nt-cmic toque' + (ouvindo ? ' on' : '')} aria-pressed={ouvindo} aria-label={ouvindo ? 'Parar o ditado' : `Ditar ${rotulo}`}
            onClick={() => { if (dit.ligar({ id, ler: () => ler(id), por: (x) => por(id, x), linhas: !!area })) ref.current?.focus() }}>
            <Ic n={ouvindo ? 'parar' : 'microfone'} t={18} w={2} />
          </button>
        )}
      </div>
      {auto && <small id={`nt-${id}-auto`} className="nv-nt-auto"><Ic n="brilho" t={12} />Veio da visita</small>}
    </div>
  )
}

/** O texto inteiro que vai no documento, para o notificado ler antes de assinar. */
function Leitura({ n }: { n: Notificacao }) {
  const t = textoNotificacao(n)
  const [aberto, setAberto] = useState(false)
  return (
    <div className={'nv-nt-leitura' + (aberto ? ' aberto' : '')}>
      <p className="nv-nt-mini"><Ic n="doc" t={15} />O texto da notificação, como sai no documento</p>
      <div className="nv-nt-papel" id="nt-texto">
        <p>{t.abertura}</p>
        <p className="motivo">{t.motivo}</p>
        <p>{t.fecho}</p>
      </div>
      <button type="button" className="toque" aria-expanded={aberto} aria-controls="nt-texto" onClick={() => { tocar(); setAberto(!aberto) }}>{aberto ? 'Mostrar menos' : 'Ler o texto inteiro'}</button>
    </div>
  )
}

/** Botão de anexo: câmera de trás ou foto e PDF da galeria. */
function ArqBotao({ k, camera, rotulo, ic, travada, classe = 'nv-nt-anx-bt' }: { k: K; camera?: boolean; rotulo: string; ic: NomeIcone; travada: boolean; classe?: string }) {
  if (travada) return classe === 'nv-nt-anx-bt' ? null : <span className={classe + ' off'} aria-hidden="true"><Ic n="cadeado" t={20} /><span>Assinada</span></span>
  return (
    <label className={classe + ' toque'}>
      <Ic n={ic} t={22} /><span>{rotulo}</span>
      <input type="file" className="nv-c-arq" multiple={!camera} accept={camera ? 'image/*' : 'image/*,application/pdf'} {...(camera ? { capture: 'environment' } : {})} aria-label={rotulo}
        onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; tocar(); void k.c.anexarNotif(l).then((q) => { if (q) k.aviso(q === 1 ? 'Anexo na notificação' : `${q} anexos na notificação`) }) }} />
    </label>
  )
}

function Visor({ k, id, fechar }: { k: K; id: string; fechar: () => void }) {
  const fotos = (k.c.d.notificacao?.anexos ?? []).filter((x) => !x.doc)
  const [i, setI] = useState(Math.max(0, fotos.findIndex((x) => x.id === id)))
  const f = fotos[i]
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI((x) => Math.min(fotos.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1)) }
    addEventListener('keydown', t); return () => removeEventListener('keydown', t)
  }, [fotos.length])
  const toque = useRef(0)
  if (!f) return null
  return (
    <div className="nv-nt-visor" role="dialog" aria-modal="true" aria-label={`Foto ${i + 1} de ${fotos.length}`} onClick={fechar}
      onTouchStart={(e) => { toque.current = e.touches[0].clientX }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - toque.current; if (Math.abs(dx) > 50) setI((x) => Math.max(0, Math.min(fotos.length - 1, x + (dx < 0 ? 1 : -1)))) }}>
      <img src={k.c.url(f.id)} alt={`Foto ${i + 1} da notificação`} onClick={(e) => e.stopPropagation()} />
      <p className="nv-mono">{i + 1}/{fotos.length}{f.endereco ? ` · ${f.endereco}` : ''}</p>
      <button type="button" className="toque" aria-label="Fechar a foto" onClick={fechar}><Ic n="fechar" t={22} w={2} /></button>
    </div>
  )
}

/**
 * Quadro de assinatura da notificação: a própria pessoa assina com o dedo ou a caneta, no aparelho.
 * Nítido em qualquer tela, traço suavizado, desfaz traço por traço. Sem traço não guarda: a assinatura é o desenho de quem assina.
 */
function Quadro({ linha, rotulo, papel, valor, nomePadrao, docRotulo, salvar, recusa, aoRecusar }: {
  linha: Linha; rotulo: string; papel: string; valor?: AssinaturaNotif; nomePadrao: string; docRotulo?: string
  salvar: (a: AssinaturaNotif | null) => void; recusa?: string; aoRecusar?: (r: boolean) => void
}) {
  const tela = useRef<HTMLCanvasElement>(null)
  const tracos = useRef<Ponto[][]>([])
  const atual = useRef<Ponto[] | null>(null)
  const [nTr, setNTr] = useState(0)
  const [nome, setNome] = useState(valor?.nome ?? nomePadrao ?? '')
  const [doc, setDoc] = useState(valor?.doc ?? '')
  const cor = linha === 2 ? '#e8f0ff' : '#0b1f3a'
  useEffect(() => { if (!valor && !nome && nomePadrao) setNome(nomePadrao) }, [nomePadrao])

  const desenhar = () => {
    const cv = tela.current; if (!cv) return
    const g = cv.getContext('2d'); if (!g) return
    const dpr = cv.width / cv.clientWidth || 1
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = cor; g.fillStyle = cor
    for (const t of [...tracos.current, ...(atual.current ? [atual.current] : [])]) traco(g, t)
  }
  useEffect(() => {
    const cv = tela.current; if (!cv) return
    const ajustar = () => { const dpr = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr); desenhar() }
    ajustar()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ajustar) : null
    ro?.observe(cv)
    return () => ro?.disconnect()
  }, [!!valor, !!recusa])
  const ponto = (e: EvP<HTMLCanvasElement>): Ponto => { const b = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5 } }
  const apertou = (e: EvP<HTMLCanvasElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); atual.current = [ponto(e)]; desenhar() }
  const moveu = (e: EvP<HTMLCanvasElement>) => {
    if (!atual.current) return
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? []
    if (evs.length) { const b = e.currentTarget.getBoundingClientRect(); for (const x of evs) atual.current.push({ x: x.clientX - b.left, y: x.clientY - b.top, p: x.pointerType === 'pen' && x.pressure > 0 ? x.pressure : 0.5 }) }
    else atual.current.push(ponto(e))
    desenhar()
  }
  const soltou = () => { if (atual.current?.length) { tracos.current.push(atual.current); setNTr(tracos.current.length) } atual.current = null; desenhar() }
  const desfazer = () => { tocar(); tracos.current.pop(); setNTr(tracos.current.length); desenhar() }
  const limpar = () => { tocar(); tracos.current = []; setNTr(0); desenhar() }
  const png = (): string => {
    if (!tracos.current.length) return ''
    const pts = tracos.current.flat()
    const x0 = Math.min(...pts.map((p) => p.x)) - 6, y0 = Math.min(...pts.map((p) => p.y)) - 6
    const w = Math.max(...pts.map((p) => p.x)) - x0 + 6, h = Math.max(...pts.map((p) => p.y)) - y0 + 6
    const esc = 3, cv = document.createElement('canvas')
    cv.width = Math.ceil(w * esc); cv.height = Math.ceil(h * esc)
    const g = cv.getContext('2d'); if (!g) return ''
    g.setTransform(esc, 0, 0, esc, -x0 * esc, -y0 * esc)
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0b1f3a'; g.fillStyle = '#0b1f3a'
    for (const t of tracos.current) traco(g, t)
    try { return cv.toDataURL('image/png') } catch { return '' }
  }
  const pode = nTr > 0 && nome.trim().length >= 3
  const guardar = () => { if (!pode) return; tocar(); salvar({ nome: nome.trim(), png: png(), em: agora(), doc: doc.trim() || undefined }); tracos.current = []; setNTr(0) }

  if (valor) return (
    <div className="nv-nt-ass feita">
      <span className="nv-nt-ass-rot">{rotulo}</span>
      <img src={valor.png} alt={`Assinatura de ${valor.nome}`} />
      <div><b>{valor.nome}</b><small>{[valor.doc && `${docRotulo ?? 'Documento'} ${valor.doc}`, `assinou em ${partesDe(valor.em).data} às ${horaDe(valor.em)}`].filter(Boolean).join(' · ')}</small></div>
      <button type="button" className="nv-nt-ass-x toque" aria-label={`Tirar a assinatura de ${valor.nome}`} onClick={() => { tocar(); salvar(null) }}><Ic n="lixo" t={16} /></button>
    </div>
  )
  if (recusa) return (
    <div className="nv-nt-ass recusa">
      <span className="nv-nt-ass-rot">{rotulo}</span>
      <p><Ic n="alerta" t={18} /><span><b>Recusou-se a assinar</b><small>Registrado em {partesDe(recusa).data} às {horaDe(recusa)}. A notificação vale com a assinatura do técnico.</small></span></p>
      <button type="button" className="toque" onClick={() => { tocar(); aoRecusar?.(false) }}>Desfazer</button>
    </div>
  )
  return (
    <div className="nv-nt-ass">
      <span className="nv-nt-ass-rot">{rotulo}<small>{papel}</small></span>
      <div className="nv-nt-quadro">
        <canvas ref={tela} role="img" aria-label={`Quadro para ${rotulo.toLowerCase()} assinar com o dedo ou a caneta`}
          onPointerDown={apertou} onPointerMove={moveu} onPointerUp={soltou} onPointerCancel={soltou} onPointerLeave={(e) => { if (e.buttons === 0) soltou() }} />
        {!nTr && <span className="nv-nt-quadro-dica" aria-hidden="true"><Ic n="assinar" t={22} />Assine aqui</span>}
        <span className="nv-nt-quadro-linha" aria-hidden="true" />
        <div className="nv-nt-quadro-bts">
          <button type="button" className="toque" onClick={desfazer} disabled={!nTr} aria-label="Desfazer o último traço"><Ic n="desfazer" t={18} /></button>
          <button type="button" className="toque" onClick={limpar} disabled={!nTr}>Limpar</button>
        </div>
      </div>
      <div className="nv-nt-ass-campos">
        <label><span>Nome de quem assina</span><input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} autoComplete="off" /></label>
        {docRotulo && <label className="curto"><span>{docRotulo}</span><input value={doc} onChange={(e) => setDoc(e.target.value)} maxLength={24} inputMode="numeric" /></label>}
      </div>
      <div className="nv-nt-ass-bts">
        {aoRecusar && <button type="button" className="nv-nt-recusa toque" onClick={() => { tocar(); aoRecusar(true) }}>Não quis assinar</button>}
        <button type="button" className="nv-nt-guardar toque" onClick={guardar} disabled={!pode}><Ic n="ok" t={18} w={2.2} />{nTr ? 'Guardar assinatura' : 'Assine no quadro'}</button>
      </div>
    </div>
  )
}
