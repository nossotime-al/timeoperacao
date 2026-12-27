import { get, onValue, push, ref, serverTimestamp, set, update } from 'firebase/database'
import { ref as sref, uploadBytes } from 'firebase/storage'
import { enderecoSemChave } from './anexoSeguro' // dono 27/12: anexo sem chave, aberto só pelo servidor
import { auth, caminho, db, limpo, no, storage, ORGAO } from './firebase'
import { chavePendencia } from './armazenamento'
import { comTempo, ehFalhaDeRede, guardarCache, guardarNaFila, lerCache, registrarEnvio, semInternet } from './offline'
import { modulosDe, type Papel, type EscopoTela, type Modulos } from './modelo'

/*
 * Módulo Chamados (Fase 3 · Manual v17.1 + Diretriz v15).
 * - Nasce de um ambiente Regular ou Péssimo da inspeção (foto "antes" = a foto da inspeção) ou é aberto direto.
 * - Prioridade Urgente / Regular / Normal, com prazo.
 * - Só resolve com relato escrito E foto "depois" (as regras do banco também exigem).
 * - Reincidência por regra exata: unidade_id + ambiente + categoria_problema + status aberto. Sem IA.
 *   Se já existe chamado aberto com a mesma chave, não cria outro: registra a reincidência nele.
 */
export type Prioridade = 'Urgente' | 'Regular' | 'Normal'
export const PRIORIDADES_CHAMADO: { p: Prioridade; dias: number; cor: string }[] = [
  { p: 'Urgente', dias: 1, cor: '#d92d20' }, { p: 'Regular', dias: 3, cor: '#f0a000' }, { p: 'Normal', dias: 7, cor: '#2f80ed' },
]
export type StatusChamado = 'aberto' | 'andamento' | 'resolvido' | 'cancelado'
export type Foto = { url: string; path: string; em: number; lat?: number; lng?: number }
export type Evento = { em: number; uid: string; nome: string; acao: string; texto?: string }
export type Reincidencia = { em: number; uid: string; nome: string; inspecao_id?: string; descricao?: string; foto?: Foto }

export type Chamado = {
  id: string; chave: string
  unidade_id: number; unidade_nome: string; ambiente: string; categoria_problema: string
  situacao_ambiente?: 'Regular' | 'Péssimo'; descricao: string
  prioridade: Prioridade; prazo: number
  status: StatusChamado
  foto_antes?: Foto; foto_depois?: Foto; relato?: string
  inspecao_id?: string
  aberto_por: string; aberto_por_nome: string; aberto_em: number
  responsavel_uid?: string; responsavel_nome?: string
  iniciado_em?: number; resolvido_em?: number; resolvido_por?: string; resolvido_por_nome?: string
  reincidencias?: Record<string, Reincidencia>
  historico?: Record<string, Evento>
}

/** Chave de reincidência: unidade + ambiente + categoria (mesmo formato das pendências da Fase 1). */
export const chaveChamado = (unidade_id: number, ambiente: string, categoria: string) => `${unidade_id}|${chavePendencia(ambiente, categoria)}`
export const emAberto = (c: Pick<Chamado, 'status'>) => c.status === 'aberto' || c.status === 'andamento'
export const vezes = (c: Chamado) => 1 + Object.keys(c.reincidencias ?? {}).length
export const reincidente = (c: Chamado) => vezes(c) > 1
export const atrasado = (c: Chamado, agora = Date.now()) => emAberto(c) && c.prazo < agora

/** Verde = vê e resolve; vermelho = só vê. ADM e operador(a) de chamados resolvem. */
export function podeResolver(p: { role: Papel; escopo_tela: EscopoTela; modulos?: Modulos } | null | undefined) {
  return modulosDe(p).resolver
}

const quem = () => {
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo.')
  return { uid: u.uid, nome: u.displayName || u.email || 'Usuário' }
}
const evento = (acao: string, texto?: string): Evento => {
  const q = quem()
  return limpo({ em: Date.now(), uid: q.uid, nome: q.nome, acao, texto })
}

/** Sobe a foto (antes / depois) para o Storage do órgão. */
export async function enviarFoto(chamadoId: string, tipo: 'antes' | 'depois' | 'reincidencia', arquivo: Blob, geo?: { lat: number; lng: number }): Promise<Foto> {
  const path = `orgaos/${ORGAO}/chamados/${chamadoId}/${tipo}-${Date.now()}.jpg`
  const r = sref(storage, path)
  await uploadBytes(r, arquivo, { contentType: arquivo.type || 'image/jpeg' })
  return limpo({ url: enderecoSemChave(r.fullPath), path, em: Date.now(), lat: geo?.lat, lng: geo?.lng })
}

/** Procura chamado em aberto com a mesma chave (regra exata). */
export async function chamadoAbertoDaChave(chave: string): Promise<Chamado | null> {
  const s = await get(no('chamados_chave', chave.replace(/[.#$\[\]/]/g, '-')))
  const id = s.val() as string | null
  if (!id) return null
  const c = (await get(no('chamados', id))).val() as Chamado | null
  return c && emAberto(c) ? c : null
}

export type NovoChamado = {
  unidade_id: number; unidade_nome: string; ambiente: string; categoria_problema: string
  situacao_ambiente?: 'Regular' | 'Péssimo'; descricao: string; prioridade: Prioridade
  inspecao_id?: string; foto_antes?: Foto | Blob; geo?: { lat: number; lng: number }
}

/**
 * Abre o chamado. Se já houver um aberto com a mesma chave, não duplica:
 * registra a reincidência nele e devolve { reincidente: true }.
 */
export async function abrirChamado(n: NovoChamado): Promise<{ id: string; reincidente: boolean; naFila?: boolean }> {
  // sem internet: guarda o chamado (com a foto) neste celular; ele é aberto sozinho quando a internet voltar
  const naFila = async () => {
    const { foto_antes, ...resto } = n
    await guardarNaFila({ id: 'chamado:' + Date.now(), tipo: 'chamado', dados: { ...resto, foto_antes: foto_antes instanceof Blob ? undefined : foto_antes, quem: quem() }, blob: foto_antes instanceof Blob ? foto_antes : undefined, rotulo: `Chamado: ${n.unidade_nome} · ${n.ambiente}` })
    return { id: '', reincidente: false, naFila: true }
  }
  if (semInternet()) return naFila()
  try { return await comTempo(abrirChamadoNoServidor(n), 30000) } catch (e) { if (ehFalhaDeRede(e)) return naFila(); throw e }
}
async function abrirChamadoNoServidor(n: NovoChamado): Promise<{ id: string; reincidente: boolean }> {
  const q = quem()
  const chave = chaveChamado(n.unidade_id, n.ambiente, n.categoria_problema)
  const existente = await chamadoAbertoDaChave(chave)
  if (existente) {
    const rid = push(no('chamados', existente.id, 'reincidencias')).key!
    const foto = n.foto_antes instanceof Blob ? await enviarFoto(existente.id, 'reincidencia', n.foto_antes, n.geo) : n.foto_antes
    await set(no('chamados', existente.id, 'reincidencias', rid), limpo({
      em: Date.now(), uid: q.uid, nome: q.nome, inspecao_id: n.inspecao_id, descricao: n.descricao, foto,
    }))
    return { id: existente.id, reincidente: true }
  }
  const id = push(no('chamados')).key!
  const foto = n.foto_antes instanceof Blob ? await enviarFoto(id, 'antes', n.foto_antes, n.geo) : n.foto_antes
  const dias = PRIORIDADES_CHAMADO.find((x) => x.p === n.prioridade)?.dias ?? 7
  const agora = Date.now()
  const c: Chamado = limpo({
    id, chave, unidade_id: n.unidade_id, unidade_nome: n.unidade_nome, ambiente: n.ambiente, categoria_problema: n.categoria_problema,
    situacao_ambiente: n.situacao_ambiente, descricao: n.descricao.trim(), prioridade: n.prioridade, prazo: agora + dias * 86400e3,
    status: 'aberto', foto_antes: foto, inspecao_id: n.inspecao_id, aberto_por: q.uid, aberto_por_nome: q.nome, aberto_em: agora,
    historico: { h0: { em: agora, uid: q.uid, nome: q.nome, acao: 'Abriu o chamado' } },
  })
  await update(ref(db), {
    [caminho('chamados', id)]: c,
    [caminho('chamados_chave', chave.replace(/[.#$\[\]/]/g, '-'))]: id,
  })
  return { id, reincidente: false }
}

/** Distribui para quem vai resolver e/ou muda prazo e prioridade (ADM ou operador). */
export async function distribuir(id: string, campos: { responsavel_uid?: string; responsavel_nome?: string; prazo?: number; prioridade?: Prioridade }) {
  const h = push(no('chamados', id, 'historico')).key!
  const partes = [campos.responsavel_nome && `para ${campos.responsavel_nome}`, campos.prioridade, campos.prazo && `prazo ${new Date(campos.prazo).toLocaleDateString('pt-BR')}`].filter(Boolean).join(' · ')
  await update(no('chamados', id), limpo({ ...campos, [`historico/${h}`]: evento('Distribuiu', partes) }))
}

export async function iniciar(id: string) {
  if (semInternet()) return guardarNaFila({ id: 'iniciar:' + id, tipo: 'iniciar', dados: { id, quem: quem(), em: Date.now() }, rotulo: 'Começar chamado' })
  return iniciarNoServidor(id)
}
async function iniciarNoServidor(id: string, q0?: { uid: string; nome: string }, em = Date.now()) {
  const q = q0 ?? quem()
  const h = push(no('chamados', id, 'historico')).key!
  await update(no('chamados', id), { status: 'andamento', iniciado_em: em, responsavel_uid: q.uid, responsavel_nome: q.nome, [`historico/${h}`]: evento('Iniciou') })
}

/** Resolver: relato escrito obrigatório (mín. 10 letras) + foto "depois" obrigatória. Foto sozinha não basta. */
export async function resolver(id: string, relato: string, fotoDepois: Blob, geo?: { lat: number; lng: number }): Promise<{ naFila?: boolean }> {
  const texto = relato.trim()
  if (texto.length < 10) throw new Error('Escreva o que foi feito (pelo menos uma frase curta).')
  if (!fotoDepois) throw new Error('Tire a foto "depois" para concluir.')
  const naFila = async () => { await guardarNaFila({ id: 'resolver:' + id, tipo: 'resolver', dados: { id, relato: texto, geo }, blob: fotoDepois, rotulo: 'Chamado resolvido' }); return { naFila: true } }
  if (semInternet()) return naFila()
  try { await comTempo(resolverNoServidor(id, texto, fotoDepois, geo), 45000); return {} } catch (e) { if (ehFalhaDeRede(e)) return naFila(); throw e }
}
async function resolverNoServidor(id: string, texto: string, fotoDepois: Blob, geo?: { lat: number; lng: number }) {
  const q = quem()
  const foto = await enviarFoto(id, 'depois', fotoDepois, geo)
  const c = (await get(no('chamados', id))).val() as Chamado
  const h = push(no('chamados', id, 'historico')).key!
  const agora = Date.now()
  const pend = `${c.unidade_id}/${chavePendencia(c.ambiente, c.categoria_problema)}`
  await update(ref(db), {
    [caminho('chamados', id, 'status')]: 'resolvido',
    [caminho('chamados', id, 'relato')]: texto,
    [caminho('chamados', id, 'foto_depois')]: foto,
    [caminho('chamados', id, 'resolvido_em')]: agora,
    [caminho('chamados', id, 'resolvido_por')]: q.uid,
    [caminho('chamados', id, 'resolvido_por_nome')]: q.nome,
    [caminho('chamados', id, 'historico', h)]: evento('Resolveu', texto),
    [caminho('chamados_chave', c.chave.replace(/[.#$\[\]/]/g, '-'))]: null,
  })
  // a pendência da inspeção (Fase 1) também fecha
  await update(no('pendencias', pend), { status: 'resolvido', resolvido_em: serverTimestamp(), chamado_id: id }).catch(() => undefined)
}

/** Cancelar: só ADM, sempre com motivo escrito. */
export async function cancelar(id: string, motivo: string) {
  if (motivo.trim().length < 5) throw new Error('Escreva o motivo do cancelamento.')
  const c = (await get(no('chamados', id))).val() as Chamado
  const h = push(no('chamados', id, 'historico')).key!
  await update(ref(db), {
    [caminho('chamados', id, 'status')]: 'cancelado',
    [caminho('chamados', id, 'historico', h)]: evento('Cancelou', motivo.trim()),
    [caminho('chamados_chave', c.chave.replace(/[.#$\[\]/]/g, '-'))]: null,
  })
}

/** ADM do Time em Campo: corrige qualquer campo do chamado, sem depender do Time ADM. Fica no histórico. */
export async function editarChamado(id: string, campos: { descricao?: string; ambiente?: string; categoria_problema?: string; prioridade?: Prioridade; prazo?: number }) {
  const c = (await get(no('chamados', id))).val() as Chamado
  const novo = { ...c, ...limpo(campos) }
  const mudou = (Object.keys(campos) as (keyof typeof campos)[]).filter((k) => campos[k] !== undefined && campos[k] !== c[k])
  if (!mudou.length) return
  const nomes: Record<string, string> = { descricao: 'descrição', ambiente: 'ambiente', categoria_problema: 'problema', prioridade: 'prioridade', prazo: 'prazo' }
  const h = push(no('chamados', id, 'historico')).key!
  const chave = chaveChamado(novo.unidade_id, novo.ambiente, novo.categoria_problema)
  const k = (x: string) => x.replace(/[.#$\[\]/]/g, '-')
  const upd: Record<string, unknown> = {
    [caminho('chamados', id, 'historico', h)]: evento('Editou', mudou.map((m) => nomes[m]).join(', ')),
  }
  for (const m of mudou) upd[caminho('chamados', id, m)] = campos[m]
  if (chave !== c.chave) {
    upd[caminho('chamados', id, 'chave')] = chave
    if (emAberto(c)) { upd[caminho('chamados_chave', k(c.chave))] = null; upd[caminho('chamados_chave', k(chave))] = id }
  }
  await update(ref(db), upd)
}

/** ADM: reabre um chamado resolvido ou cancelado (com motivo). Volta para "Abertos". */
export async function reabrir(id: string, motivo: string) {
  if (motivo.trim().length < 5) throw new Error('Escreva o motivo para reabrir.')
  const c = (await get(no('chamados', id))).val() as Chamado
  const h = push(no('chamados', id, 'historico')).key!
  const k = c.chave.replace(/[.#$\[\]/]/g, '-')
  const livre = !(await get(no('chamados_chave', k))).exists()
  await update(ref(db), {
    [caminho('chamados', id, 'status')]: 'aberto',
    [caminho('chamados', id, 'resolvido_em')]: null,
    [caminho('chamados', id, 'resolvido_por')]: null,
    [caminho('chamados', id, 'resolvido_por_nome')]: null,
    [caminho('chamados', id, 'historico', h)]: evento('Reabriu', motivo.trim()),
    ...(livre ? { [caminho('chamados_chave', k)]: id } : {}),
  })
}

/** Lista ao vivo. */
export function ouvirChamados(cb: (cs: Chamado[]) => void) {
  // abre na hora com a última lista guardada neste celular (funciona sem internet)
  const guardada = lerCache<Chamado[]>('chamados')
  if (guardada) cb(guardada)
  return onValue(no('chamados'), (s) => { const l = Object.values((s.val() ?? {}) as Record<string, Chamado>); guardarCache('chamados', l); cb(l) })
}

registrarEnvio({
  chamado: async (it) => {
    const d = it.dados as NovoChamado
    await abrirChamadoNoServidor({ ...d, foto_antes: it.blob ?? d.foto_antes })
  },
  resolver: async (it) => {
    const d = it.dados as { id: string; relato: string; geo?: { lat: number; lng: number } }
    if (!it.blob) throw new Error('A foto "depois" se perdeu neste celular. Resolva de novo.')
    await resolverNoServidor(d.id, d.relato, it.blob, d.geo)
  },
  iniciar: async (it) => { const d = it.dados as { id: string; quem: { uid: string; nome: string }; em: number }; await iniciarNoServidor(d.id, d.quem, d.em) },
})

/** Ordem da fila: atrasados e urgentes primeiro, depois prazo. */
export function ordenarFila(cs: Chamado[], agora = Date.now()) {
  const peso = (c: Chamado) => (atrasado(c, agora) ? 0 : 1) * 10 + PRIORIDADES_CHAMADO.findIndex((x) => x.p === c.prioridade)
  return [...cs].sort((a, b) => peso(a) - peso(b) || a.prazo - b.prazo)
}

/** Números para o painel (e para o Painel do Chefe Maior no Nosso Time). */
export function resumoChamados(cs: Chamado[], agora = Date.now()) {
  const abertos = cs.filter(emAberto)
  const resolvidos = cs.filter((c) => c.status === 'resolvido')
  const noPrazo = resolvidos.filter((c) => (c.resolvido_em ?? 0) <= c.prazo).length
  const porEscola = new Map<string, { abertos: number; resolvidos: number; atrasados: number }>()
  for (const c of cs) {
    const e = porEscola.get(c.unidade_nome) ?? { abertos: 0, resolvidos: 0, atrasados: 0 }
    if (emAberto(c)) e.abertos++
    if (c.status === 'resolvido') e.resolvidos++
    if (atrasado(c, agora)) e.atrasados++
    porEscola.set(c.unidade_nome, e)
  }
  return {
    urgentes: abertos.filter((c) => c.prioridade === 'Urgente').length,
    abertos: abertos.filter((c) => c.status === 'aberto').length,
    andamento: abertos.filter((c) => c.status === 'andamento').length,
    resolvidos: resolvidos.length,
    atrasados: abertos.filter((c) => atrasado(c, agora)).length,
    reincidentes: abertos.filter(reincidente).length,
    taxaNoPrazo: resolvidos.length ? Math.round((noPrazo / resolvidos.length) * 100) : 0,
    porEscola,
  }
}
