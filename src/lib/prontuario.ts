import type { Chamado } from './chamados'
import type { Vistoria } from './modelo'

/** Um fato na história da unidade: inspeção concluída ou chamado (abertura, resolução, reincidência). */
export type FatoUnidade = { em: number; tipo: 'inspecao' | 'chamado_aberto' | 'chamado_resolvido' | 'reincidencia'; texto: string; ref: string }

/**
 * Prontuário da unidade (Bloco 3): linha do tempo só leitura, montada a partir das inspeções e dos chamados
 * que já existem. Não grava nada e não duplica dados: lê o que já está no banco e no cache deste celular.
 */
export function prontuarioDaUnidade(unidadeId: number, vistorias: Vistoria[], chamados: Chamado[]): FatoUnidade[] {
  const fatos: FatoUnidade[] = []
  for (const v of vistorias) {
    if (v.unit_id !== unidadeId || v.status !== 'completed') continue
    const ruins = (v.rooms ?? []).filter((r) => r.situacao === 'Péssimo').length
    const em = Date.parse(v.inspected_on) || Date.parse(v.updated_at ?? '') || 0
    fatos.push({ em, tipo: 'inspecao', texto: `Inspeção por ${v.inspector || 'vistoriador(a)'}${ruins ? ` · ${ruins} ambiente(s) péssimo(s)` : ''}`, ref: v.id })
  }
  for (const c of chamados) {
    if (c.unidade_id !== unidadeId) continue
    fatos.push({ em: c.aberto_em, tipo: 'chamado_aberto', texto: `Chamado ${c.prioridade}: ${c.ambiente}, ${c.categoria_problema}`, ref: c.id })
    if (c.resolvido_em) fatos.push({ em: c.resolvido_em, tipo: 'chamado_resolvido', texto: `Resolvido por ${c.resolvido_por_nome ?? 'responsável'}${c.relato ? `: ${c.relato}` : ''}`, ref: c.id })
    for (const r of Object.values(c.reincidencias ?? {})) fatos.push({ em: r.em, tipo: 'reincidencia', texto: `Reincidência em ${c.ambiente}`, ref: c.id })
  }
  return fatos.sort((a, b) => b.em - a.em)
}

/** Tempo médio de resposta (dias) entre abertura e resolução, dos chamados já resolvidos da unidade. */
export function tempoMedioResposta(unidadeId: number, chamados: Chamado[]): number | null {
  const dias = chamados
    .filter((c) => c.unidade_id === unidadeId && c.resolvido_em)
    .map((c) => (c.resolvido_em! - c.aberto_em) / 864e5)
  return dias.length ? Math.round((dias.reduce((a, b) => a + b, 0) / dias.length) * 10) / 10 : null
}

/** Reincidências: quantos chamados da unidade já tiveram mais de uma ocorrência. */
export function reincidenciasDaUnidade(unidadeId: number, chamados: Chamado[]): number {
  return chamados.filter((c) => c.unidade_id === unidadeId && Object.keys(c.reincidencias ?? {}).length > 0).length
}
