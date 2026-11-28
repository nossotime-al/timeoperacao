/*
 * Bloco 1: o Google Drive do modelo de origem foi retirado.
 * Fotos e PDFs passam a ir para o Firebase Storage no Bloco 6. Até lá, tudo fica no aparelho
 * e o PDF é baixado ou compartilhado pelo celular. Estas funções existem só para o app
 * continuar compilando sem mudar o fluxo; com DRIVE_LIGADO = false nenhuma delas é chamada.
 */
import type { Midia, Unidade, Vistoria } from './modelo'

export const DRIVE_LIGADO = false
export type ArquivosRelatorio = { inspection_id: string; pasta_url: string; pdf_url: string; pdf_id: string; fotos: Record<string, string> }

const semNuvem = () => Promise.reject(new Error('O envio para a nuvem chega com o Firebase Storage.'))
export const enviandoAgora = () => false
export const enviarFoto = (_v: Vistoria, _u: Unidade | undefined, _m: Midia, _b: Blob): Promise<string> => semNuvem()
export const baixarFoto = async (_id: string): Promise<Blob | null> => null
export const enviarAoDrive = (_v: Vistoria, _u: Unidade | undefined, _p: { bytes: Uint8Array; nome: string }, _t: (t: string) => void): Promise<ArquivosRelatorio> => semNuvem()
export const apagarDoDrive = async (_id: string) => undefined
export const urlFotoDrive = (_id: string) => ''
export const salvarArquivosRelatorio = async (_a: ArquivosRelatorio) => undefined
export const arquivosNoDrive = async (_ids: string[]) => new Map<string, Record<string, string>>()
export const jaNoDrive = async (_ids: string[]) => new Set<string>()
export const carregarArquivosRelatorio = async (_id: string): Promise<ArquivosRelatorio | null> => null
