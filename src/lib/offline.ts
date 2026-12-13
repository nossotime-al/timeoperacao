/*
 * Modo offline do Time em Campo.
 * Sem internet, a inspeção e o chamado ficam guardados NESTE celular (fila no IndexedDB, com as fotos)
 * e são enviados sozinhos quando a internet volta. As últimas listas (escolas, inspeções, chamados)
 * também ficam guardadas para o app abrir sem internet.
 */
import { useEffect, useState } from 'react'
import { ORGAO } from './firebase'
import { ABA_ESPELHO } from './espelhoAba'

export const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** Falha por falta de internet (ou servidor que não respondeu a tempo). */
export function ehFalhaDeRede(e: unknown) {
  if (semInternet()) return true
  const t = String((e as { code?: string; message?: string })?.code ?? '') + ' ' + String((e as { message?: string })?.message ?? e)
  return /sem-internet|network|offline|unavailable|timeout|retry-limit|Failed to fetch/i.test(t)
}

/** Promessa com prazo: sem resposta do servidor a tempo, conta como sem internet. */
export function comTempo<T>(p: Promise<T>, ms = 15000): Promise<T> {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('sem-internet')), ms)
    p.then((v) => { clearTimeout(t); ok(v) }, (e) => { clearTimeout(t); falha(e) })
  })
}

/* ------------------------------------------------------------------ últimas listas guardadas */
const chaveCache = (c: string) => `op-cache:${ORGAO}:${c}`
export function guardarCache(c: string, dados: unknown) {
  try { localStorage.setItem(chaveCache(c), JSON.stringify(dados)) } catch { /* sem espaço: segue sem guardar */ }
}
export function lerCache<T>(c: string): T | null {
  try { const s = localStorage.getItem(chaveCache(c)); return s ? (JSON.parse(s) as T) : null } catch { return null }
}
/** Lê do servidor; sem internet, devolve a última cópia guardada neste celular. */
export async function lerComCache<T>(c: string, ler: () => Promise<T>, ms = 12000): Promise<T> {
  if (semInternet()) { const x = lerCache<T>(c); if (x) return x }
  try { const v = await comTempo(ler(), ms); guardarCache(c, v); return v } catch (e) {
    const x = lerCache<T>(c)
    if (x && ehFalhaDeRede(e)) return x
    throw e
  }
}

/* ------------------------------------------------------------------ fila do que espera a internet */
export type TipoFila = 'vistoria' | 'chamado' | 'resolver' | 'iniciar'
export type ItemFila = { id: string; tipo: TipoFila; dados: unknown; blob?: Blob; em: number; rotulo: string; orgao: string; erro?: string }

const memoria = new Map<string, ItemFila>()
function abrir(): Promise<IDBDatabase | null> {
  // entrada do dono como outra pessoa (13/12): a fila fica só na memória desta aba, nunca se mistura com a do aparelho
  if (ABA_ESPELHO) return Promise.resolve(null)
  if (typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(null)
  return new Promise((ok) => {
    try {
      const r = indexedDB.open('op-fila', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('itens', { keyPath: 'id' })
      r.onsuccess = () => ok(r.result)
      r.onerror = r.onblocked = () => ok(null)
    } catch { ok(null) }
  })
}
async function mexer<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void): Promise<T | undefined> {
  const db = await abrir()
  if (!db) return undefined
  return new Promise((ok) => {
    try {
      const t = db.transaction('itens', modo)
      const r = f(t.objectStore('itens'))
      t.oncomplete = () => { db.close(); ok(r ? (r.result as T) : undefined) }
      t.onerror = t.onabort = () => { db.close(); ok(undefined) }
    } catch { db.close(); ok(undefined) }
  })
}
const avisar = () => dispatchEvent(new Event('op-fila'))

/** Guarda na fila (o mesmo id substitui: o rascunho mais novo vale). */
export async function guardarNaFila(it: Omit<ItemFila, 'em' | 'orgao'>) {
  const x: ItemFila = { ...it, em: Date.now(), orgao: ORGAO }
  memoria.set(x.id, x)
  await mexer('readwrite', (s) => { s.put(x) })
  avisar()
}
export async function listarFila(): Promise<ItemFila[]> {
  const l = (await mexer<ItemFila[]>('readonly', (s) => s.getAll())) ?? [...memoria.values()]
  return l.filter((x) => x.orgao === ORGAO).sort((a, b) => a.em - b.em)
}
async function tirarDaFila(id: string) {
  memoria.delete(id)
  await mexer('readwrite', (s) => { s.delete(id) })
  avisar()
}

type Executores = Partial<Record<TipoFila, (it: ItemFila) => Promise<void>>>
let executores: Executores = {}
let enviando = false
/** Cada parte do app diz como enviar o seu tipo de item. */
export function registrarEnvio(e: Executores) { executores = { ...executores, ...e } }

/** Envia o que está na fila, na ordem em que foi guardado. Para no primeiro sinal de internet ruim. */
export async function enviarFila(): Promise<number> {
  if (enviando || semInternet()) return 0
  enviando = true
  let n = 0
  try {
    for (const it of await listarFila()) {
      const f = executores[it.tipo]
      if (!f) continue
      try { await comTempo(f(it), 60000); await tirarDaFila(it.id); n++ } catch (e) {
        if (ehFalhaDeRede(e)) break
        // erro de verdade (ex.: sem permissão): fica guardado com o motivo, para não se perder
        await guardarNaFila({ ...it, erro: e instanceof Error ? e.message : String(e) })
      }
    }
  } finally { enviando = false; avisar() }
  return n
}

/** Liga o envio automático: ao abrir, quando a internet volta e a cada minuto. */
export function ligarEnvioAutomatico() {
  const f = () => { void enviarFila() }
  addEventListener('online', f)
  const t = setInterval(f, 60000)
  f()
  return () => { removeEventListener('online', f); clearInterval(t) }
}

/** Situação para a tela: está sem internet? quantos itens esperando? */
export function useFila() {
  const [online, setOnline] = useState(!semInternet())
  const [itens, setItens] = useState<ItemFila[]>([])
  useEffect(() => {
    const ler = () => { setOnline(!semInternet()); void listarFila().then(setItens) }
    ler()
    addEventListener('online', ler); addEventListener('offline', ler); addEventListener('op-fila', ler)
    return () => { removeEventListener('online', ler); removeEventListener('offline', ler); removeEventListener('op-fila', ler) }
  }, [])
  return { online, itens }
}
