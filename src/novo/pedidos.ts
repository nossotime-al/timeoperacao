import { get, onValue, ref, set, update, type Unsubscribe } from 'firebase/database'
import { auth, db, DEMO, limpo } from '../lib/firebase'
import { comTempo, semInternet } from '../lib/offline'
import { PARCEIRAS, type Apoio, type Prioridade } from './coleta'
import { curtoDe, siglaDe } from './operacao'

/*
 * Pedidos entre secretarias ligados ao banco (dono 11/12: "Ligar os pedidos"; melhorias T4, item 7).
 * O Nosso Time já tem a entrada desses pedidos: instituicoes/{inst}/orgaos/{destino}/pedidos_externos/{id},
 * que aparece no cartão "Pedidos de outras secretarias" do painel do secretário de destino (aceitar vira Chamado; recusar pede justificativa).
 * Aqui o Time em Campo grava no mesmo lugar e do mesmo jeito, com a origem marcada, e acompanha a resposta:
 *  - novo = Registrado; aceito = Recebido; resolvido (o Chamado foi fechado no Nosso Time) = Resolvido; recusado, com a justificativa;
 *  - quem pediu pode cancelar enquanto ninguém aceitou;
 *  - a lista de secretarias é a que o Time ADM mantém para a instituição (instituicoes/{inst}/config/orgaos).
 * Na prévia (?demo) nada disso roda: a lista é a de exemplo e a resposta é simulada.
 */
export type Destino = { orgao: string; sigla: string; nome: string; faz: string; tipos: string[] }
type ConfigInst = { orgaos?: Record<string, string>; gabinete_org?: string }
type PedidoBanco = {
  status?: 'novo' | 'aceito' | 'recusado' | 'cancelado' | 'fechado'; respondido_por?: string; respondido_em?: number; resposta?: string
  resolvido?: { em?: number; por?: string }; fechado?: { em?: number; por?: string }
}

const INST_PADRAO = 'prefeitura-maceio'
const ler = <T,>(c: string, ms = 10000) => comTempo(get(ref(db, c)), ms).then((s) => (s.val() ?? null) as T | null)
const chaveCache = (orgao: string) => `nv-destinos:${orgao}`

/** Instituição da secretaria (a mesma regra do banco: sem marcação, é a Prefeitura de Maceió). */
export async function instituicaoDe(orgao: string): Promise<string> {
  const i = await ler<string>(`orgaos/${orgao}/config/instituicao`).catch(() => null)
  return typeof i === 'string' && /^[\w-]{1,80}$/.test(i) ? i : INST_PADRAO
}

/** Liga a secretaria do banco às demandas prontas e ao que ela faz (lista de exemplo), pela sigla. */
function comoDestino(orgao: string, nome: string): Destino {
  const sigla = /defesa\s+civil/i.test(nome) ? 'Defesa Civil' : /ilumina/i.test(nome) ? 'Iluminação' : siglaDe(nome)
  const p = PARCEIRAS.find((x) => x.sigla.toLowerCase() === sigla.toLowerCase())
  return { orgao, sigla: p?.sigla ?? sigla, nome, faz: p?.faz ?? curtoDe(nome), tipos: p?.tipos ?? [] }
}

/** Para quem a secretaria pode pedir apoio. Fica guardado no aparelho para funcionar sem internet. */
export async function destinosDe(orgao: string): Promise<{ inst: string; de: string; lista: Destino[] }> {
  if (DEMO) return { inst: 'demo', de: orgao, lista: PARCEIRAS.map((p) => ({ orgao: p.sigla, sigla: p.sigla, nome: p.sigla, faz: p.faz, tipos: p.tipos })) }
  const guardado = () => { try { return JSON.parse(localStorage.getItem(chaveCache(orgao)) || 'null') as { inst: string; de: string; lista: Destino[] } | null } catch { return null } }
  if (semInternet()) return guardado() ?? { inst: INST_PADRAO, de: orgao, lista: [] }
  try {
    const inst = await instituicaoDe(orgao)
    await anotarVistoriador(inst, orgao)
    const c = await ler<ConfigInst>(`instituicoes/${inst}/config`)
    const todos = Object.entries(c?.orgaos ?? {}).filter(([o, n]) => typeof n === 'string' && /^[\w-]{1,128}$/.test(o))
    const lista = todos.filter(([o]) => o !== orgao && o !== c?.gabinete_org).map(([o, n]) => comoDestino(o, n))
      .sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
    const r = { inst, de: todos.find(([o]) => o === orgao)?.[1] ?? '', lista }
    try { localStorage.setItem(chaveCache(orgao), JSON.stringify(r)) } catch { /* sem espaço: segue sem guardar */ }
    return r
  } catch {
    return guardado() ?? { inst: INST_PADRAO, de: orgao, lista: [] }
  }
}

/*
 * Quem vai receber (dono, 11/12): o pedido vai para o secretário de lá e para a pessoa marcada; o secretário de quem pediu
 * também acompanha. O vistoriador se anota na instituição (instituicoes/{inst}/vistoriadores/{uid}) para poder ver a lista
 * de pessoas da secretaria de destino; a lista fica guardada no aparelho para funcionar sem internet.
 */
const anotados = new Set<string>()
async function anotarVistoriador(inst: string, orgao: string) {
  const u = auth.currentUser
  if (!u || anotados.has(`${inst}/${u.uid}`)) return
  try { await comTempo(set(ref(db, `instituicoes/${inst}/vistoriadores/${u.uid}`), { org: orgao }), 10000); anotados.add(`${inst}/${u.uid}`) } catch { /* regra ainda não publicada: a lista de pessoas não abre */ }
}
export type PessoaDestino = { id: string; nome: string; usuario?: string; cargo?: string }
const CARGO: Record<string, string> = { secretario: 'Secretário(a)', gabinete: 'Gabinete', assessoria: 'Assessoria', prefeito: 'Prefeito(a)', vice_prefeito: 'Vice', gabinete_prefeito: 'Gabinete do Prefeito' }
const PESSOAS_DEMO: PessoaDestino[] = [
  { id: 'demo-joao', nome: 'João Pereira', cargo: 'Equipe de campo' }, { id: 'demo-maria', nome: 'Maria Lima', cargo: 'Secretário(a)' },
  { id: 'demo-carlos', nome: 'Carlos Alves', cargo: 'Assessoria', usuario: 'carlos' },
]
const ID_OK = /^[A-Za-z0-9_-]{1,128}$/
/** Pessoas ativas da secretaria de destino. null = a lista não abriu agora (sem internet e sem cópia, ou sem permissão). */
export async function pessoasDe(inst: string, orgao: string): Promise<PessoaDestino[] | null> {
  if (DEMO) return PESSOAS_DEMO
  const chave = `nv-pessoas:${inst}:${orgao}`
  const guardado = () => { try { return JSON.parse(localStorage.getItem(chave) || 'null') as PessoaDestino[] | null } catch { return null } }
  if (!inst || !ID_OK.test(orgao) || semInternet()) return guardado()
  try {
    const v = await ler<Record<string, { nome?: string; tipo?: string; setor_nome?: string; usuario?: string; ativo?: boolean; dono?: boolean }>>(`instituicoes/${inst}/orgaos/${orgao}/membros`)
    const l = Object.entries(v ?? {}).filter(([id, m]) => ID_OK.test(id) && m?.ativo === true && !m.dono && typeof m.nome === 'string' && m.nome.trim())
      .map(([id, m]) => ({ id, nome: m.nome!.trim(), usuario: m.usuario || undefined, cargo: CARGO[m.tipo ?? ''] ?? (m.setor_nome || 'Equipe') }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    try { localStorage.setItem(chave, JSON.stringify(l)) } catch { /* sem espaço */ }
    return l
  } catch {
    return guardado()
  }
}

const DIA = 864e5
/** Prazo e nível do Nosso Time para cada prioridade do pedido. */
const NIVEL: Record<Prioridade, { nivel: 'normal' | 'media' | 'urgente'; dias: number }> = {
  normal: { nivel: 'normal', dias: 15 }, alta: { nivel: 'media', dias: 7 }, urgente: { nivel: 'urgente', dias: 1 },
}
const mapa = (p: { lat: number; lng: number }) => `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`
const caminhoDe = (inst: string, destino: string, id: string) => `instituicoes/${inst}/orgaos/${destino}/pedidos_externos/${id}`

export type Origem = { orgao: string; deNome: string; vistoriador: string; localNome: string; vid?: string; fotos: Record<string, string> }

/**
 * Manda o pedido para a secretaria de destino. Devolve 'ok' (está lá), 'depois' (sem internet ou sem sessão: tenta de novo)
 * ou 'recusado' (o banco não aceitou: regra ainda não publicada ou a pessoa sem acesso).
 */
export async function enviarPedido(a: Apoio, inst: string, o: Origem): Promise<'ok' | 'depois' | 'recusado'> {
  if (DEMO || !a.destino) return 'ok'
  const u = auth.currentUser
  if (!u || semInternet()) return 'depois'
  const c = caminhoDe(inst, a.destino, a.id)
  // já foi (o aparelho caiu antes de anotar): quem pediu pode ler o próprio pedido
  // o pedido também fica na lista do secretário de quem pediu e na lista da pessoa marcada (cada um só nasce uma vez)
  const indices = async () => {
    await set(ref(db, `instituicoes/${inst}/orgaos/${o.orgao}/pedidos_saida/${a.id}`), { dest: a.destino, em: Date.now() }).catch(() => undefined)
    if (a.pessoaId && ID_OK.test(a.pessoaId)) await set(ref(db, `instituicoes/${inst}/pedidos_marcados/${a.pessoaId}/${a.id}`), { org: a.destino }).catch(() => undefined)
  }
  const ja = await comTempo(get(ref(db, c)), 10000).then((s) => s.exists()).catch(() => false)
  if (ja) { await indices(); return 'ok' }
  const pri = NIVEL[a.prioridade ?? 'normal']
  const fotos = (a.fotos ?? []).map((id) => o.fotos[id]).filter(Boolean)
  const linhas = [
    a.texto.trim(),
    `Local: ${o.localNome}${a.onde ? ` · ${a.onde}` : ''}`,
    a.pessoa ? `Aos cuidados de: ${a.pessoa}` : '',
    a.fotos?.length ? `${a.fotos.length === 1 ? '1 foto' : `${a.fotos.length} fotos`} na vistoria${fotos.length < a.fotos.length ? ' (algumas ainda subindo)' : ''}` : '',
    a.ponto ? `No mapa: ${mapa(a.ponto)}` : '',
    'Pedido feito numa vistoria do Time em Campo.',
  ].filter(Boolean)
  const quem = a.pessoaId && ID_OK.test(a.pessoaId) ? a.pessoaId : undefined
  const gravar = (comPessoa: boolean) => set(ref(db, c), limpo({
      titulo: (a.tipo || a.texto.trim().split(/\n/)[0] || 'Pedido de apoio').slice(0, 120),
      descricao: linhas.join('\n'),
      nivel: pri.nivel,
      prazo: new Date(a.em).getTime() + pri.dias * DIA,
      criador: u.uid,
      criador_nome: o.vistoriador,
      criador_assinatura: `${(o.vistoriador.trim().split(/\s+/)[0] || o.vistoriador)} - Vistoriador(a) do Time em Campo`,
      de_org: o.orgao,
      de_nome: o.deNome,
      criado_em: new Date(a.em).getTime(),
      status: 'novo',
      origem: 'timeemcampo',
      vistoria: { org: o.orgao, id: o.vid, local: o.localNome },
      fotos: fotos.length ? fotos : undefined,
      ponto: a.ponto ? { lat: a.ponto.lat, lng: a.ponto.lng } : undefined,
      prioridade: a.prioridade ?? 'normal',
      dest_nome: a.destinoNome,
      para_nome: a.pessoa,
      para: comPessoa ? quem : undefined,
      marcados: comPessoa && quem ? { [quem]: { nome: a.pessoa || 'Pessoa marcada', lado: 'destino', por: o.vistoriador, em: Date.now() } } : undefined,
    }))
  try {
    // se a pessoa marcada saiu da secretaria nesse meio tempo, o banco recusa a marcação: o pedido vai assim mesmo para o secretário de lá
    try { await gravar(true) } catch (e) { if (!quem || !/permission|denied/i.test(String((e as { code?: string })?.code ?? (e as Error)?.message ?? ''))) throw e; await gravar(false) }
    await indices()
    return 'ok'
  } catch (e) {
    const t = String((e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? '')
    return /permission|denied/i.test(t) ? 'recusado' : 'depois'
  }
}

/** Cancela enquanto ninguém aceitou. Devolve false se o banco não deixou (já foi aceito ou recusado). */
export async function cancelarPedido(a: Apoio, inst: string): Promise<boolean> {
  if (DEMO || !a.destino || !a.enviado) return true
  try { await update(ref(db, caminhoDe(inst, a.destino, a.id)), { status: 'cancelado', cancelado_em: Date.now() }); return true } catch { return false }
}

export type Resposta = { status: NonNullable<PedidoBanco['status']>; por?: string; em?: string; motivo?: string; resolvido?: string; resolvidoPor?: string }
/** Acompanha a resposta da secretaria de destino. */
export function ouvirPedido(a: Apoio, inst: string, f: (r: Resposta | null) => void): Unsubscribe {
  if (DEMO || !a.destino) return () => undefined
  return onValue(ref(db, caminhoDe(inst, a.destino, a.id)), (s) => {
    const v = s.val() as PedidoBanco | null
    if (!v?.status) { f(null); return }
    f({
      status: v.status, por: v.respondido_por, em: v.respondido_em ? new Date(v.respondido_em).toISOString() : undefined, motivo: v.resposta,
      // fechado por um dos secretários vale como resolvido aqui
      resolvido: v.resolvido?.em ? new Date(v.resolvido.em).toISOString() : v.status === 'fechado' && v.fechado?.em ? new Date(v.fechado.em).toISOString() : undefined,
      resolvidoPor: v.resolvido?.por ?? (v.status === 'fechado' ? v.fechado?.por : undefined),
    })
  }, () => f(null))
}
