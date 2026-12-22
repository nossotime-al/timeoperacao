import { get, query, orderByChild, equalTo, ref, set, update, serverTimestamp } from 'firebase/database'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import type { Ambiente, Perfil, Unidade, VisitaAntiga, Vistoria } from './modelo'
import type { Convite } from './acesso'
import { CFG } from '../config'
import { esquecerPush } from './push'
import { auth, db, DEMO, limpo, lista, no, ORGAO, usarOrgao, ORGAO_DO_LINK } from './firebase'
import { comTempo, ehFalhaDeRede, guardarNaFila, lerComCache, listarFila, registrarEnvio, semInternet } from './offline'
import { emEspelho, sairDoEspelho, visitaAdm } from './espelho'

/*
 * Dados do Time em Campo no Firebase Realtime Database, sob orgaos/semed-maceio/ (veja firebase/database.rules.json).
 * No modo de demonstração (?demo no endereço) tudo fica neste navegador e as fotos neste aparelho.
 */
export { DEMO }
export const usuarioAtual = (): User | null => auth.currentUser
export const aoMudarSessao = (f: (u: User | null) => void) => onAuthStateChanged(auth, f)
export const sair = async () => { if (emEspelho()) return sairDoEspelho(); const u = auth.currentUser; if (u) await esquecerPush(u.uid); await signOut(auth) }

/* ------------------------------------------------------------------ demonstração (navegador) */
const CHAVE_DEMO = CFG.chave_local

export function lerDemo(): Vistoria[] {
  try { return JSON.parse(localStorage.getItem(CHAVE_DEMO) ?? '[]') as Vistoria[] } catch { return [] }
}
export function gravarDemo(v: Vistoria) {
  const agora = new Date().toISOString()
  v.updated_at = agora
  v.created_at ??= agora
  localStorage.setItem(CHAVE_DEMO, JSON.stringify([v, ...lerDemo().filter((x) => x.id !== v.id)]))
}

// Alguns celulares (iPhone em certos modos, navegação privada) não têm IndexedDB:
// aí as fotos ficam só na memória enquanto o app está aberto. Nunca pode travar o app.
const memoria = new Map<string, Blob>()
let idbFalhou = false
/** Fotos guardadas só na memória (celular sem IndexedDB): o app não pode recarregar enquanto houver alguma. */
export const fotosSoNaMemoria = () => (idbFalhou || typeof indexedDB === 'undefined' || !indexedDB) && memoria.size > 0
function abrirIdb(): Promise<IDBDatabase | null> {
  if (idbFalhou || typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(null)
  return new Promise((ok) => {
    try {
      const r = indexedDB.open(CHAVE_DEMO, 1)
      r.onupgradeneeded = () => r.result.createObjectStore('media')
      r.onsuccess = () => ok(r.result)
      r.onerror = r.onblocked = () => { idbFalhou = true; ok(null) }
    } catch { idbFalhou = true; ok(null) }
  })
}
/** Fotos ficam só neste aparelho (IndexedDB ou memória), enquanto a vistoria não vira PDF. Nada vai para servidor. */
export async function midiaDemo(id: string, arquivo?: Blob): Promise<Blob | undefined> {
  if (arquivo) memoria.set(id, arquivo)
  const db = await abrirIdb()
  if (!db) return arquivo ? undefined : memoria.get(id)
  return new Promise((ok) => {
    try {
      const t = db.transaction('media', arquivo ? 'readwrite' : 'readonly')
      const req = arquivo ? t.objectStore('media').put(arquivo, id) : t.objectStore('media').get(id)
      t.oncomplete = () => { db.close(); ok(arquivo ? undefined : ((req.result as Blob | undefined) ?? memoria.get(id))) }
      t.onerror = t.onabort = () => { db.close(); ok(arquivo ? undefined : memoria.get(id)) }
    } catch { db.close(); ok(arquivo ? undefined : memoria.get(id)) }
  })
}

/* ------------------------------------------------------------------ servidor (Firebase) */
const exigirUsuario = () => { const u = auth.currentUser; if (!u) throw new Error('Entre de novo: a sessão terminou.'); return u }

type UsuarioDb = Omit<Perfil, 'id' | 'approved' | 'name'> & { nome?: string }
const paraPerfil = (id: string, u: UsuarioDb): Perfil => ({ ...u, id, name: u.nome, approved: u.ativo === true, escopo_tela: u.escopo_tela ?? 'inspecao' })

/** Secretarias em que a pessoa trabalha no Time em Campo (a principal primeiro). Guardadas neste aparelho para abrir sem internet. */
export type Secretaria = { orgao: string; nome: string }
const chaveSec = (uid: string) => 'op-secretarias:' + uid
function guardarSecretarias(uid: string, l: Secretaria[]) { try { localStorage.setItem(chaveSec(uid), JSON.stringify(l)) } catch { /* sem armazenamento */ } }
export function minhasSecretarias(): Secretaria[] {
  const u = auth.currentUser
  if (!u) return []
  try { const l = JSON.parse(localStorage.getItem(chaveSec(u.uid)) || '[]') as Secretaria[]; return Array.isArray(l) ? l : [] } catch { return [] }
}

export async function carregarPerfil(): Promise<Perfil | null> {
  const u = auth.currentUser
  if (!u) return null
  // de qual órgão (cliente) a pessoa é: gravado quando ela aceitou o convite
  // Pacotão (dono 21/12): a visão de ADM só vem do clique no Time ADM (marca na entrada); o e-mail do dono sozinho não dá nada
  const dono = await visitaAdm(ORGAO_DO_LINK || ORGAO)
  // o Time ADM (dono) abre o cliente pedido no link e fica nele
  const o = semInternet() || (dono && ORGAO_DO_LINK) ? null : await comTempo(get(ref(db, `usuarios_orgao/${u.uid}`)), 10000).catch(() => null)
  if (o?.exists()) {
    // Acessos extras (Time ADM > Acessos, dono 08/12): a pessoa pode usar formulários e vistorias de outras secretarias.
    // A lista fica no cadastro da secretaria principal; o que ela preencher vai para a secretaria em que ela está.
    const principal = String(o.val())
    const outros = await comTempo(get(ref(db, `orgaos/${principal}/usuarios/${u.uid}/outros_orgaos`)), 10000)
      .then((s) => (s.val() ?? {}) as Record<string, string>).catch(() => ({} as Record<string, string>))
    const nomeP = await comTempo(get(ref(db, `orgaos/${principal}/config/nome`)), 8000).then((s) => String(s.val() ?? '')).catch(() => '')
    const extras = Object.entries(outros).filter(([k, n]) => k !== principal && typeof n === 'string').map(([orgao, nome]) => ({ orgao, nome }))
    // A principal pode ter sido apagada ou desativada no Time ADM (dono 10/12: o acesso marcado não chegava).
    // Aí vale a primeira das outras secretarias em que a pessoa está ativa. Nada no banco muda aqui.
    const ativaEm = (org: string) => comTempo(get(ref(db, `orgaos/${org}/usuarios/${u.uid}/ativo`)), 8000).then((s) => s.val() === true).catch(() => null)
    let base = principal
    let lista: Secretaria[] = [{ orgao: principal, nome: nomeP }, ...extras]
    if (extras.length && (await ativaEm(principal)) === false) {
      for (const x of extras) if (await ativaEm(x.orgao)) { base = x.orgao; break }
      if (base !== principal) lista = extras
    }
    // Ativa numa secretaria que não está anotada na lista (ex.: SEMED, quando outra secretaria virou a principal sem querer):
    // ela continua valendo. Vale para a deste aparelho e para as que já estavam na lista guardada aqui.
    const guardadas = minhasSecretarias()
    for (const org of [ORGAO, ...guardadas.map((x) => x.orgao)]) {
      if (lista.some((x) => x.orgao === org) || (await ativaEm(org)) !== true) continue
      const nomeA = guardadas.find((x) => x.orgao === org)?.nome || await comTempo(get(ref(db, `orgaos/${org}/config/nome`)), 8000).then((s) => String(s.val() ?? '')).catch(() => '')
      lista = org === ORGAO ? [{ orgao: org, nome: nomeA }, ...lista] : [...lista, { orgao: org, nome: nomeA }]
    }
    guardarSecretarias(u.uid, lista)
    if (!lista.some((x) => x.orgao === ORGAO)) usarOrgao(base)
  }
  // Dono 22/12: "tentei entrar pela secretaria do estado não consegui". Causa: na entrada pelo Time ADM a lista de secretarias
  // ficava a guardada neste aparelho (a do dono, ex.: SE Executiva). Agora a lista é só a secretaria escolhida no Time ADM
  // (gravada só nesta aba, pela camada da aba da entrada), e o app fica nela.
  if (dono && ORGAO_DO_LINK) {
    const nomeV = await comTempo(get(ref(db, `orgaos/${ORGAO_DO_LINK}/config/nome`)), 8000).then((s) => String(s.val() ?? '')).catch(() => '')
    guardarSecretarias(u.uid, [{ orgao: ORGAO_DO_LINK, nome: nomeV }])
    if (ORGAO !== ORGAO_DO_LINK) usarOrgao(ORGAO_DO_LINK)
  }
  // sem internet: usa o perfil guardado neste celular
  return lerComCache('perfil:' + u.uid, async () => {
    const s = await get(no('usuarios', u.uid))
    if (s.exists()) return paraPerfil(u.uid, s.val() as UsuarioDb)
    // Time ADM: vê e mexe em todas as telas de qualquer cliente, como ADM
    return dono ? { id: u.uid, email: u.email!, name: 'Time ADM', approved: true, ativo: true, role: 'adm_operacao', escopo_tela: 'ambos', modulos: { inspecao: true, abrir: true, resolver: true } } as Perfil : null
  })
}
export async function salvarMeuNome(nome: string) { await set(no('usuarios', exigirUsuario().uid, 'nome'), nome) }

const normalUnidade = (x: Unidade): Unidade => ({ ...x, cnes: x.cnes ?? '', status: x.status ?? '', address: x.address ?? '', kind: x.kind ?? 'Escola', district: x.district ?? '' })
/** Escolas ativas (as arquivadas ficam de fora, menos para quem pede todas). */
export async function carregarUnidades(todas = false): Promise<Unidade[]> {
  const val = await lerComCache('unidades', async () => (await get(no('unidades'))).val() as unknown)
  return lista<Unidade>(val).map(normalUnidade).filter((u) => todas || !u.arquivada).sort((a, b) => a.id - b.id)
}
export async function salvarUnidades(us: Unidade[]) {
  const mudancas: Record<string, unknown> = {}
  for (const u of us) mudancas[String(u.id)] = limpo(u)
  await update(no('unidades'), mudancas)
}
/** Excluir unidade: vai para a lixeira (30 dias, o ADM pode restaurar). As inspeções feitas nela continuam. */
export async function excluirUnidade(u: Unidade) {
  const su = auth.currentUser
  await update(ref(db), JSON.parse(JSON.stringify({
    [`orgaos/${ORGAO}/lixeira/unidade_${u.id}`]: { tipo: 'unidade', titulo: `Unidade · ${u.name}`, dados: u, excluido_por: su?.uid, excluido_nome: su?.displayName || su?.email || '', excluido_em: Date.now() },
    [`orgaos/${ORGAO}/unidades/${u.id}`]: null,
  })))
}

const normalVistoria = (v: Vistoria): Vistoria => ({
  ...v, rooms: lista<Ambiente>(v.rooms), photos: lista(v.photos), observacoes: lista(v.observacoes),
  general_reason: v.general_reason ?? '', general_by: v.general_by ?? '', inspector: v.inspector ?? '',
})
export async function carregarVistorias(): Promise<Vistoria[]> {
  const val = await lerComCache('inspecoes', async () => (await get(no('inspecoes'))).val() as unknown, 20000)
  const doServidor = lista<Vistoria>(val).map(normalVistoria)
  // o que está na fila deste celular (salvo sem internet) vale por cima da cópia do servidor
  const naFila = (await listarFila()).filter((x) => x.tipo === 'vistoria').map((x) => ({ ...(x.dados as Vistoria), _na_fila: true }) as Vistoria)
  const ids = new Set(naFila.map((v) => v.id))
  return [...naFila, ...doServidor.filter((v) => !ids.has(v.id))].sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
}
/** Visitas antigas compactadas: ainda não há no Time em Campo. */
/** Visitas antigas trazidas de outro sistema (só o resumo), em relatorios/_antigas. Nunca impede o app de abrir. */
export async function carregarHistorico(desde?: string): Promise<VisitaAntiga[]> {
  if (DEMO) return []
  try {
    const s = await get(no('relatorios', '_antigas'))
    return lista<VisitaAntiga>(s.val())
      .filter((h) => !desde || h.inspected_on >= desde)
      .sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
  } catch { return [] }
}

/* ---- trabalho em dupla no mesmo rascunho: ninguém apaga o que o outro fez ---- */
const removidos = new Map<string, Set<string>>()
/** Guarda o que ESTE celular tirou de propósito (para não voltar na junção). */
export function marcarRemovidos(vid: string, ids: string[]) {
  if (!ids.length) return
  const s = removidos.get(vid) ?? new Set<string>()
  ids.forEach((i) => s.add(i)); removidos.set(vid, s)
}
type ComId = { id: string }
function juntarLista<T extends ComId>(local: T[] = [], remoto: T[] = [], fora: Set<string>, preencher?: (l: T, r: T) => T): T[] {
  const doRemoto = new Map(remoto.map((x) => [x.id, x]))
  const out = local.map((l) => (preencher && doRemoto.has(l.id) ? preencher(l, doRemoto.get(l.id)!) : l))
  const tem = new Set(local.map((x) => x.id))
  for (const r of remoto) if (!tem.has(r.id) && !fora.has(r.id)) out.push(r)
  return out
}
/** Junta o rascunho deste celular com o que está no servidor (outra pessoa pode ter anexado fotos ou criado ambientes). */
export function juntarRascunho(local: Vistoria, remoto: Pick<Vistoria, 'rooms' | 'photos' | 'observacoes'>): Vistoria {
  const fora = removidos.get(local.id) ?? new Set<string>()
  return {
    ...local,
    rooms: juntarLista(local.rooms, remoto.rooms ?? [], fora, (l, r) => ({ ...r, ...l, situacao: l.situacao ?? r.situacao, descricao: l.descricao || r.descricao })),
    photos: juntarLista(local.photos ?? [], remoto.photos ?? [], fora, (l, r) => ({ ...l, drive: l.drive ?? r.drive, caption: l.caption || r.caption })),
    observacoes: juntarLista(local.observacoes ?? [], remoto.observacoes ?? [], fora, (l, r) => ({ ...l, texto: l.texto || r.texto, quem: l.quem || r.quem })),
  }
}
export async function lerRascunhoNoServidor(id: string): Promise<Pick<Vistoria, 'rooms' | 'photos' | 'observacoes' | 'status'> | null> {
  if (DEMO) return null
  const s = await get(no('inspecoes', id))
  return s.exists() ? normalVistoria(s.val() as Vistoria) : null
}

/** Chave de reincidência da Fase 3: ambiente + categoria (sem caracteres que o banco não aceita). */
export const chavePendencia = (ambiente: string, categoria: string) =>
  `${ambiente}|${categoria}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[.#$\[\]/]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()

/** Salva. Sem internet, guarda neste celular e envia sozinho quando a internet voltar. */
export async function salvarVistoria(v: Vistoria): Promise<Vistoria> {
  const naFila = () => guardarNaFila({ id: 'vistoria:' + v.id, tipo: 'vistoria', dados: { ...v, _na_fila: undefined }, rotulo: v.status === 'completed' ? 'Inspeção concluída' : 'Rascunho de inspeção' }).then(() => ({ ...v, _na_fila: true }))
  if (semInternet()) return naFila()
  try { return await comTempo(salvarVistoriaNoServidor(v), 20000) } catch (e) {
    if (ehFalhaDeRede(e)) return naFila()
    throw e
  }
}
registrarEnvio({ vistoria: async (it) => { await salvarVistoriaNoServidor(it.dados as Vistoria) } })

/** Salva no servidor; num rascunho, antes junta com o que está no servidor. Devolve a versão salva. */
async function salvarVistoriaNoServidor(v: Vistoria): Promise<Vistoria> {
  v = { ...v }; delete v._na_fila
  const u = exigirUsuario()
  let final = v
  try {
    const remoto = await lerRascunhoNoServidor(v.id)
    if (remoto && remoto.status === 'draft') final = juntarRascunho(v, remoto)
  } catch { /* sem leitura: salva o que tem */ }
  // Péssimo grava a marca de reincidência (Fase 3); os outros não
  final = { ...final, rooms: final.rooms.map((r) => (r.situacao === 'Péssimo'
    ? { ...r, reincidencia_pendente: true }
    : { ...r, reincidencia_pendente: undefined, categoria_problema: undefined })) }
  const agora = new Date().toISOString()
  await set(no('inspecoes', v.id), limpo({ ...final, owner: final.owner ?? u.uid, created_at: final.created_at ?? agora, updated_at: agora }))
  if (final.status === 'completed') {
    // pendências abertas para o cruzamento exato da Fase 3 (unidade_id + ambiente + categoria_problema + status == aberto)
    const p: Record<string, unknown> = {}
    for (const r of final.rooms.filter((x) => x.situacao === 'Péssimo' && x.categoria_problema)) {
      p[`${final.unit_id}/${chavePendencia(r.name, r.categoria_problema!)}`] = {
        unidade_id: final.unit_id, ambiente: r.name, categoria_problema: r.categoria_problema, status: 'aberto', inspecao_id: final.id, desde: serverTimestamp(),
      }
    }
    if (Object.keys(p).length) await update(no('pendencias'), p).catch(() => undefined)
  }
  return { ...final, owner: final.owner ?? u.uid }
}

/* Acessos (administração) */
export type Atribuicao = { user_id: string; unit_id: number }
export async function carregarUsuarios(): Promise<Perfil[]> {
  const s = await get(no('usuarios'))
  return Object.entries((s.val() ?? {}) as Record<string, UsuarioDb>).map(([id, u]) => paraPerfil(id, u))
    .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email))
}
export async function mudarUsuario(id: string, campos: Partial<Pick<UsuarioDb, 'role' | 'escopo_tela' | 'ativo' | 'unidade_id' | 'modulos' | 'tela_inspecao'>>) {
  await update(no('usuarios', id), limpo(campos))
}
export async function contarUsuarios(): Promise<number> {
  const s = await get(query(no('usuarios'), orderByChild('ativo'), equalTo(true)))
  return s.size
}

/** Exclui um rascunho: vai para a lixeira (30 dias, o ADM pode restaurar). As fotos ficam guardadas na nuvem. */
export async function excluirVistoria(v: Vistoria, unidade = '') {
  if (DEMO) { await apagarFotosLocais(v).catch(() => undefined); localStorage.setItem(CHAVE_DEMO, JSON.stringify(lerDemo().filter((x) => x.id !== v.id))); return }
  const u = auth.currentUser
  await update(ref(db), JSON.parse(JSON.stringify({
    [`orgaos/${ORGAO}/lixeira/inspecao_${v.id}`]: { tipo: 'inspecao', titulo: `${unidade || 'Inspeção'} · ${v.inspected_on.split('-').reverse().join('/')} · ${v.inspector}`, dados: v, excluido_por: u?.uid, excluido_nome: u?.displayName || u?.email || '', excluido_em: Date.now() },
    [`orgaos/${ORGAO}/inspecoes/${v.id}`]: null,
  })))
  await apagarFotosLocais(v).catch(() => undefined)
}

export type NaLixeira = { id: string; tipo: string; titulo: string; dados: Vistoria; excluido_nome?: string; excluido_em: number }
export async function carregarLixeira(): Promise<NaLixeira[]> {
  const s = await get(no('lixeira'))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<NaLixeira, 'id'>>).map(([id, x]) => ({ ...x, id }))
    .filter((x) => x.excluido_em > Date.now() - 30 * 864e5).sort((a, b) => b.excluido_em - a.excluido_em)
}
export async function restaurarDaLixeira(x: NaLixeira) {
  if (x.tipo === 'convite') {
    const d = x.dados as unknown as Convite
    await update(ref(db), { [`orgaos/${ORGAO}/convites/${d.hash}`]: d, [`orgaos/${ORGAO}/lixeira/${x.id}`]: null })
    return
  }
  if (x.tipo === 'unidade') {
    const d = x.dados as unknown as Unidade
    await update(ref(db), { [`orgaos/${ORGAO}/unidades/${d.id}`]: d, [`orgaos/${ORGAO}/lixeira/${x.id}`]: null })
    return
  }
  const id = x.id.replace(/^inspecao_/, '')
  await update(ref(db), { [`orgaos/${ORGAO}/inspecoes/${id}`]: x.dados, [`orgaos/${ORGAO}/lixeira/${x.id}`]: null })
}

/** Ids de todas as fotos de uma vistoria (galeria + problemas). */
export const fotosDa = (v: Vistoria) => [...(v.photos ?? []), ...v.rooms.flatMap((r) => (r.findings ?? []).flatMap((f) => f.media))]

/** Apaga deste aparelho as fotos de uma vistoria. Nunca dá erro. */
export async function apagarFotosLocais(v: Vistoria) {
  const ids = fotosDa(v).map((m) => m.id)
  if (!ids.length) return
  ids.forEach((id) => memoria.delete(id))
  const db = await abrirIdb()
  if (!db) return
  await new Promise<void>((ok) => {
    try {
      const t = db.transaction('media', 'readwrite')
      ids.forEach((id) => t.objectStore('media').delete(id))
      t.oncomplete = t.onerror = t.onabort = () => { db.close(); ok() }
    } catch { db.close(); ok() }
  })
}

/** Há fotos desta vistoria ainda guardadas neste aparelho? */
export async function temFotosLocais(v: Vistoria): Promise<boolean> {
  for (const m of fotosDa(v)) if (await midiaDemo(m.id).catch(() => undefined)) return true
  return false
}

/** Limpeza: vistorias concluídas há mais de 24 h não deixam fotos no aparelho. */
export async function limparFotosAntigas(vistorias: Vistoria[]) {
  const limite = Date.now() - 24 * 3600e3
  try {
    for (const v of vistorias) {
      if (v.status !== 'completed' || !v.updated_at || Date.parse(v.updated_at) >= limite) continue
      // só apaga a cópia do aparelho se TODAS as fotos já estão na nuvem (marca drive); uma foto sem envio fica guardada
      if (fotosDa(v).every((m) => Boolean(m.drive))) await apagarFotosLocais(v)
    }
  } catch { /* limpeza nunca atrapalha o uso */ }
}
