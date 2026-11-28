import type { Perfil, Unidade, VisitaAntiga, Vistoria } from './modelo'
import { CFG } from '../config'

/*
 * Bloco 1: o Supabase do modelo de origem foi retirado e o app roda só em modo de demonstração
 * (vistorias no navegador, fotos no aparelho). O Bloco 2 liga o Firebase (Auth, Realtime Database
 * e Storage) e troca as funções "do servidor" abaixo. `sb` fica nulo até lá: as telas que dependem
 * de conta (entrada, acessos, avisos) só aparecem quando DEMO é falso.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const sb: any = null
export const DEMO = true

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

/* ------------------------------------------------------------------ servidor (Firebase no Bloco 2) */
const semServidor = (): never => { throw new Error('O servidor (Firebase) chega no Bloco 2.') }

export async function carregarPerfil(): Promise<Perfil | null> { return null }
export async function carregarUnidades(): Promise<Unidade[]> { return semServidor() }
export async function carregarVistorias(): Promise<Vistoria[]> { return semServidor() }
/** Visitas antigas já compactadas (só o resumo). */
export async function carregarHistorico(_desde?: string): Promise<VisitaAntiga[]> { return [] }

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
export async function lerRascunhoNoServidor(_id: string): Promise<Pick<Vistoria, 'rooms' | 'photos' | 'observacoes' | 'status'> | null> { return null }

/** Salva no servidor (Bloco 2). No modo de demonstração o app usa gravarDemo. */
export async function salvarVistoria(_v: Vistoria): Promise<Vistoria> { return semServidor() }

/* Acessos (administração) */
export type Atribuicao = { user_id: string; unit_id: number }
export async function carregarAcessos(): Promise<{ perfis: Perfil[]; atribuicoes: Atribuicao[] }> { return semServidor() }
export async function salvarAcesso(_perfil: Perfil, _unidades: number[]) { semServidor() }
/** Administração: remove a conta (os relatórios concluídos dela ficam). */
export async function removerUsuario(_id: string) { semServidor() }
export async function pedirCodigoAdmin() { semServidor() }
export async function confirmarCodigoAdmin(_codigo: string): Promise<boolean> { return semServidor() }

/** Exclui um rascunho (e tenta apagar as fotos dele). */
export async function excluirVistoria(v: Vistoria) {
  await apagarFotosLocais(v).catch(() => undefined)
  localStorage.setItem(CHAVE_DEMO, JSON.stringify(lerDemo().filter((x) => x.id !== v.id)))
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
    for (const v of vistorias) if (v.status === 'completed' && v.updated_at && Date.parse(v.updated_at) < limite) await apagarFotosLocais(v)
  } catch { /* limpeza nunca atrapalha o uso */ }
}
