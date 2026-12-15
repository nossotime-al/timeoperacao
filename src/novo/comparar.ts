import type { Ambiente, Situacao, Vistoria } from '../lib/modelo'
import type { ColetaDados, Pergunta, Resposta } from './coleta'

/*
 * Sugestão 30 (dono, 15/12): comparar com a vistoria anterior.
 * A visita de agora é comparada, item por item, com a última visita CONCLUÍDA do mesmo local (do mesmo tipo de visita,
 * quando houver; senão, a última de qualquer tipo). O que a anterior disse fica guardado na própria visita (d.anterior),
 * pego uma vez, antes de concluir: o documento sai sempre igual, mesmo que outra visita seja concluída depois.
 * Contas puras (sem banco): a tela, o PDF e o resumo do WhatsApp usam as mesmas.
 */

export type ItemAnterior = { nome: string; situacao: Situacao; descricao?: string }
export type Anterior = {
  /** id da inspeção anterior no banco */
  vid: string
  /** dia da visita anterior (AAAA-MM-DD) */
  dia: string
  por: string
  /** tipo da visita anterior (modo) */
  modo: string
  itens: ItemAnterior[]
  conferencia: Record<string, Resposta>
}
export type Mudanca = 'melhorou' | 'piorou' | 'igual' | 'novo'
export type ItemComparado = { nome: string; agora: Situacao; antes?: Situacao; mudanca: Mudanca; descricaoAntes?: string }
export type ConfComparada = { id: string; t: string; agora?: Resposta; antes?: Resposta; mudanca: Mudanca | null }
export type Comparacao = {
  anterior: Anterior
  itens: ItemComparado[]
  /** itens que estavam na anterior e não foram vistos agora */
  saiu: ItemAnterior[]
  conferencia: ConfComparada[]
  melhorou: number; piorou: number; igual: number; novos: number
  /** índice de 0 a 100 (0 = tudo bom), antes e agora, pela mesma regra do veredito */
  pontosAntes: number; pontosAgora: number
}

const PESO: Record<Situacao, number> = { 'Bom': 0, Regular: 1, 'Péssimo': 2 }
const SIT = new Set<string>(['Bom', 'Regular', 'Péssimo'])
const RESP = new Set<string>(['Sim', 'Não', 'Não se aplica'])
/** Sem acento e em minúsculas (igual a semAcento do modelo; aqui para as travas lerem este arquivo sozinho). */
const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** Mesmo item nas duas visitas: o nome sem acento, sem caixa e sem espaço sobrando. */
export const chaveItem = (nome: string) => semAcento(String(nome ?? '')).replace(/\s+/g, ' ').trim()
const indice = (sits: Situacao[]) => {
  if (!sits.length) return 0
  const r = sits.filter((s) => s === 'Regular').length, p = sits.filter((s) => s === 'Péssimo').length
  return Math.round(((r + 2 * p) / (2 * sits.length)) * 100)
}
/** Situação: piorar é subir de Bom para Regular ou Péssimo; melhorar é descer. */
export function mudancaDe(antes: Situacao | undefined, agora: Situacao): Mudanca {
  if (!antes) return 'novo'
  return PESO[agora] < PESO[antes] ? 'melhorou' : PESO[agora] > PESO[antes] ? 'piorou' : 'igual'
}
/** Conferência: "Não" é o lado ruim. "Não se aplica" ou sem resposta não conta como mudança. */
function mudancaConf(antes?: Resposta, agora?: Resposta): Mudanca | null {
  if (!agora || agora === 'Não se aplica') return null
  if (!antes || antes === 'Não se aplica') return 'novo'
  if (antes === agora) return 'igual'
  return agora === 'Sim' ? 'melhorou' : 'piorou'
}

export function comparar(d: Pick<ColetaDados, 'ambientes' | 'conferencia'>, perguntas: Pergunta[], ant: Anterior): Comparacao {
  const antes = new Map(ant.itens.map((x) => [chaveItem(x.nome), x]))
  const vistos = new Set<string>()
  const itens: ItemComparado[] = []
  for (const a of d.ambientes) {
    const s = a.ia?.situacao
    if (!s) continue
    const k = chaveItem(a.nome)
    vistos.add(k)
    const x = antes.get(k)
    itens.push({ nome: a.nome, agora: s, antes: x?.situacao, descricaoAntes: x?.descricao, mudanca: mudancaDe(x?.situacao, s) })
  }
  const saiu = ant.itens.filter((x) => !vistos.has(chaveItem(x.nome)))
  const conferencia = perguntas.map((p) => ({ id: p.id, t: p.t, agora: d.conferencia[p.id], antes: ant.conferencia[p.id], mudanca: mudancaConf(ant.conferencia[p.id], d.conferencia[p.id]) }))
  const conta = (m: Mudanca) => itens.filter((x) => x.mudanca === m).length
  return {
    anterior: ant, itens, saiu, conferencia,
    melhorou: conta('melhorou'), piorou: conta('piorou'), igual: conta('igual'), novos: conta('novo'),
    pontosAntes: indice(ant.itens.map((x) => x.situacao)), pontosAgora: indice(itens.map((x) => x.agora)),
  }
}

/** Ordem de leitura: o que piorou primeiro, depois o que melhorou, o novo e o igual (cada grupo na ordem da visita). */
export function emOrdem(c: Comparacao): ItemComparado[] {
  const o: Record<Mudanca, number> = { piorou: 0, melhorou: 1, novo: 2, igual: 3 }
  return c.itens.map((x, i) => [x, i] as const).sort((a, b) => o[a[0].mudanca] - o[b[0].mudanca] || a[1] - b[1]).map(([x]) => x)
}

/** As salas da inspeção: no banco podem vir como lista ou como objeto. */
const salas = (v: Vistoria): Ambiente[] => (Array.isArray(v.rooms) ? v.rooms : Object.values((v.rooms ?? {}) as Record<string, Ambiente>)).filter(Boolean)

/** A visita anterior, tirada das inspeções do banco: a última concluída do local, antes desta (do mesmo tipo, se houver). */
export function anteriorDe(vistorias: Vistoria[], unitId: number, modo: string, vidAtual: string | undefined, iniciada: string): Anterior | null {
  const dia = (iniciada || '').slice(0, 10)
  const ok = vistorias.filter((v) => v && v.id !== vidAtual && v.status === 'completed' && Number(v.unit_id) === Number(unitId)
    && typeof v.inspected_on === 'string' && (!dia || v.inspected_on <= dia)
    && salas(v).some((r) => r && SIT.has(String(r.situacao))))
  const modoDe = (v: Vistoria) => String((v as Vistoria & { coleta?: { modo?: string } }).coleta?.modo || 'vistoria')
  const quando = (v: Vistoria) => `${v.inspected_on}|${(v as Vistoria & { coleta?: { concluida?: string } }).coleta?.concluida || v.updated_at || ''}`
  const mesmo = ok.filter((v) => modoDe(v) === modo)
  const v = (mesmo.length ? mesmo : ok).sort((a, b) => quando(b).localeCompare(quando(a)))[0]
  if (!v) return null
  const rooms = salas(v)
  const conf = ((v as Vistoria & { coleta?: { conferencia?: Record<string, unknown> } }).coleta?.conferencia ?? {}) as Record<string, unknown>
  return {
    vid: v.id, dia: v.inspected_on, por: v.inspector || 'Vistoriador(a)', modo: modoDe(v),
    itens: rooms.filter((r) => r && SIT.has(String(r.situacao)) && String(r.name ?? '').trim())
      .map((r) => ({ nome: String(r.name).trim(), situacao: r.situacao as Situacao, ...(r.descricao ? { descricao: String(r.descricao).slice(0, 400) } : {}) })),
    conferencia: Object.fromEntries(Object.entries(conf).filter(([, x]) => RESP.has(String(x)))) as Record<string, Resposta>,
  }
}

/** O que a anterior guardada na visita traz, conferido (o aparelho pode ter uma cópia antiga ou mexida). */
export function anteriorValida(x: unknown): Anterior | null {
  const a = x as Anterior
  if (!a || typeof a !== 'object' || typeof a.vid !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(String(a.dia)) || !Array.isArray(a.itens)) return null
  const itens = a.itens.filter((i) => i && typeof i.nome === 'string' && SIT.has(String(i.situacao)))
  if (!itens.length) return null
  return { ...a, por: String(a.por || 'Vistoriador(a)'), modo: String(a.modo || 'vistoria'), itens, conferencia: a.conferencia && typeof a.conferencia === 'object' ? a.conferencia : {} }
}

export const diaBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const um = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`

/** Uma frase só, para o parecer, o relatório e o WhatsApp. */
export function fraseComparacao(c: Comparacao): string {
  const partes: string[] = []
  if (c.piorou) partes.push(`${um(c.piorou, 'item piorou', 'itens pioraram')} (${c.itens.filter((x) => x.mudanca === 'piorou').map((x) => x.nome).join(', ')})`)
  if (c.melhorou) partes.push(um(c.melhorou, 'item melhorou', 'itens melhoraram'))
  if (c.igual) partes.push(um(c.igual, 'ficou igual', 'ficaram iguais'))
  if (c.novos) partes.push(um(c.novos, 'item novo', 'itens novos'))
  const base = `Desde a visita de ${diaBR(c.anterior.dia)}: ${partes.length ? partes.join(', ') : 'nenhum item em comum'}.`
  const confP = c.conferencia.filter((x) => x.mudanca === 'piorou').length
  return confP ? `${base} Na conferência, ${um(confP, 'resposta passou', 'respostas passaram')} para "Não".` : base
}
