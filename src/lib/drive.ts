/*
 * Nuvem do Time em Campo: fotos e PDFs no Firebase Storage, links no Realtime Database (relatorios/{id}).
 * Mesmo fluxo do modelo de origem (que usava o Google Drive): cada foto sobe assim que é anexada; ao concluir,
 * o PDF sobe e o app guarda os links. Se o Storage ainda não estiver ligado (plano Blaze), tudo continua
 * funcionando só no aparelho e o app tenta de novo depois.
 */
import { get, set } from 'firebase/database'
import { ref as refArq, uploadBytes } from 'firebase/storage'
import { enderecoSemChave } from './anexoSeguro' // dono 27/12: anexo sem chave, aberto só pelo servidor
import { DEMO, caminho, limpo, no, storage } from './firebase'
import type { Midia, Unidade, Vistoria } from './modelo'
import { midiaDemo } from './armazenamento'

export const DRIVE_LIGADO = !DEMO
export type ArquivosRelatorio = { inspection_id: string; pasta_url: string; pdf_url: string; pdf_id: string; fotos: Record<string, string> }

let enviando = 0
export const enviandoAgora = () => enviando > 0
async function comContagem<T>(f: () => Promise<T>): Promise<T> {
  enviando++
  try { return await f() } finally { enviando-- }
}

/** Envia uma foto e devolve o endereço dela na nuvem. */
export async function enviarFoto(v: Vistoria, _u: Unidade | undefined, m: Midia, blob: Blob): Promise<string> {
  return comContagem(async () => {
    const r = refArq(storage, caminho('inspecoes', v.id, m.room ?? 'geral', m.id + '.jpg'))
    await uploadBytes(r, blob, { contentType: blob.type || 'image/jpeg' })
    return enderecoSemChave(r.fullPath)
  })
}

/** Foto que não está neste aparelho: tenta baixar da nuvem (pode falhar sem CORS no bucket; o PDF segue sem ela). */
export async function baixarFoto(url: string): Promise<Blob | null> {
  try { const r = await fetch(url); return r.ok ? await r.blob() : null } catch { return null }
}

/** Sobe o PDF (e as fotos que ainda estão só neste aparelho) e devolve os links. */
export async function enviarAoDrive(v: Vistoria, u: Unidade | undefined, pdf: { bytes: Uint8Array; nome: string }, progresso: (t: string) => void): Promise<ArquivosRelatorio> {
  return comContagem(async () => {
    const fotos: Record<string, string> = {}
    const lista = v.photos ?? []
    for (const [i, m] of lista.entries()) {
      if (m.drive) { fotos[m.id] = m.drive; continue }
      const blob = await midiaDemo(m.id)
      if (!blob) continue
      progresso(`enviando foto ${i + 1} de ${lista.length}…`)
      fotos[m.id] = await enviarFoto(v, u, m, blob)
    }
    progresso('enviando o PDF…')
    const r = refArq(storage, caminho('relatorios', v.id + '.pdf'))
    await uploadBytes(r, new Blob([pdf.bytes as BlobPart], { type: 'application/pdf' }), { contentType: 'application/pdf', contentDisposition: `inline; filename="${pdf.nome}"` })
    const pdf_url = enderecoSemChave(r.fullPath)
    return { inspection_id: v.id, pasta_url: '', pdf_url, pdf_id: r.fullPath, fotos }
  })
}

export async function apagarDoDrive(_id: string) { /* o que está na nuvem fica guardado (a administração apaga pelo console) */ }
export const urlFotoDrive = (url: string) => url
export async function salvarArquivosRelatorio(a: ArquivosRelatorio) { await set(no('relatorios', a.inspection_id), limpo(a)) }
export async function carregarArquivosRelatorio(id: string): Promise<ArquivosRelatorio | null> {
  if (DEMO || !id) return null
  try { const s = await get(no('relatorios', id)); return s.exists() ? (s.val() as ArquivosRelatorio) : null } catch { return null }
}
export async function arquivosNoDrive(ids: string[]): Promise<Map<string, Record<string, string>>> {
  const m = new Map<string, Record<string, string>>()
  for (const id of ids) { const a = await carregarArquivosRelatorio(id); if (a) m.set(id, a.fotos ?? {}) }
  return m
}
export async function jaNoDrive(ids: string[]): Promise<Set<string>> { return new Set((await arquivosNoDrive(ids)).keys()) }
