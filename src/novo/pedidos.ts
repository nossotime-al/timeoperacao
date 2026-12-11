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
  status?: 'novo' | 'aceito' | 'recusado' | 'cancelado'; respondido_por?: string; respondido_em?: number; resposta?: string
  resolvido?: { em?: number; por?: string }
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
  const ja = await comTempo(get(ref(db, c)), 10000).then((s) => s.exists()).catch(() => false)
  if (ja) return 'ok'
  const pri = NIVEL[a.prioridade ?? 'normal']
  const fotos = (a.fotos ?? []).map((id) => o.fotos[id]).filter(Boolean)
  const linhas = [
    a.texto.trim(),
    `Local: ${o.localNome}${a.onde ? ` · ${a.onde}` : ''}`,
    a.pessoa ? `Pessoa indicada: ${a.pessoa}` : '',
    a.fotos?.length ? `${a.fotos.length === 1 ? '1 foto' : `${a.fotos.length} fotos`} na vistoria${fotos.length < a.fotos.length ? ' (algumas ainda subindo)' : ''}` : '',
    a.ponto ? `No mapa: ${mapa(a.ponto)}` : '',
    'Pedido feito numa vistoria do Time em Campo.',
  ].filter(Boolean)
  try {
    await set(ref(db, c), limpo({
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
    }))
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
      resolvido: v.resolvido?.em ? new Date(v.resolvido.em).toISOString() : undefined, resolvidoPor: v.resolvido?.por,
    })
  }, () => f(null))
}
