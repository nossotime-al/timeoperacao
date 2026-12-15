import { nivelDe } from '../lib/analise'
import type { Situacao } from '../lib/modelo'
import { contar, fichaDo, type ColetaDados, type Pergunta } from './coleta'
import { modoDe } from './locais'
import { roteiroDe } from './roteiros'
import type { Pasta } from './operacao'
import { comparar, diaBR, fraseComparacao, type Comparacao } from './comparar'

/*
 * Etapa 4 do rascunho (dono 11/12): o relatório da visita, no padrão do Time em Campo de hoje (lib/pdf.ts).
 * Aqui fica só a conta: a nota geral, o parecer, o número do documento, o resumo em texto e o código de conferência.
 * A tela (Relatorio.tsx) e o PDF (pdfNovo.ts) usam as mesmas contas, então o que a tela mostra é o que o PDF imprime.
 */

export type Usuario = { nome: string; email: string }
export type AssinaturaResp = { nome: string; cargo: string; png: string; em: string }
export type Extracao = { por: string; email: string; em: string; codigo: string }

/** Nota da visita inteira, pela mesma regra do app de hoje (um terço péssimo = péssima; nenhum péssimo e até um quarto regular = boa). */
export type Veredito = {
  situacao: Situacao; nome: 'Boa' | 'Regular' | 'Péssima'; pontos: number
  bons: number; regulares: number; pessimos: number; avaliados: number
  fotos: number; audios: number; textos: number; docs: number
  naoConferencia: number; criticos: { nome: string; categoria?: string }[]
}
const PARA_SIT: Record<string, Situacao> = { 'Boa': 'Bom', Regular: 'Regular', 'Péssima': 'Péssimo' }

export function veredito(d: ColetaDados, perguntas: Pergunta[]): Veredito {
  let bons = 0, regulares = 0, pessimos = 0, fotos = 0, audios = 0, textos = 0, docs = 0
  for (const a of d.ambientes) {
    const s = a.ia?.situacao
    if (s === 'Bom') bons++; else if (s === 'Regular') regulares++; else if (s === 'Péssimo') pessimos++
    const c = contar(a); fotos += c.fotos; audios += c.audios; textos += c.textos; docs += c.docs
  }
  const avaliados = bons + regulares + pessimos
  const n = nivelDe(bons, regulares, pessimos)
  const nome = n.nome as Veredito['nome']
  return {
    situacao: PARA_SIT[nome] ?? 'Regular', nome, pontos: avaliados ? Math.round(((regulares + 2 * pessimos) / (2 * avaliados)) * 100) : 0,
    bons, regulares, pessimos, avaliados, fotos, audios, textos, docs,
    naoConferencia: perguntas.filter((p) => d.conferencia[p.id] === 'Não').length,
    criticos: d.ambientes.filter((a) => a.ia?.situacao === 'Péssimo').map((a) => ({ nome: a.nome, categoria: a.ia?.categoria })),
  }
}

const umDe = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
/** O bloco da visita no singular e no plural ("ambiente", "ponto da inspeção"). */
export function blocoDe(blocos: string): [string, string] {
  const b = blocos.trim()
  const um = b.replace(/^(\S+?)s(\b.*)$/u, '$1$2').replace(/ões\b/, 'ão').replace(/ns\b/, 'm')
  return [um, b]
}

/** O parecer em poucas frases, para a tela, o PDF e o WhatsApp. Só diz o que a nota de cada item já disse. */
/** Sugestão 30: a comparação com a visita anterior guardada na visita (a conferência entra pelas respostas dadas). */
export function comparacaoDe(d: ColetaDados): Comparacao | null {
  return d.anterior ? comparar(d, Object.keys(d.conferencia ?? {}).map((id) => ({ id, t: id })), d.anterior) : null
}

export function parecer(d: ColetaDados, v: Veredito, blocos: string): string {
  const [um, varios] = blocoDe(blocos)
  if (!v.avaliados) return `Nenhum ${um} recebeu nota nesta visita.`
  const partes = [`Foram avaliados ${umDe(v.avaliados, um, varios)}: ${v.bons} bom(ns), ${v.regulares} regular(es) e ${v.pessimos} péssimo(s).`]
  if (v.criticos.length) partes.push(`Pede ação imediata: ${v.criticos.map((c) => c.nome + (c.categoria ? ` (${c.categoria.toLowerCase()})` : '')).join(', ')}.`)
  const regulares = d.ambientes.filter((a) => a.ia?.situacao === 'Regular').map((a) => a.nome)
  if (regulares.length) partes.push(`Precisa de manutenção: ${regulares.join(', ')}.`)
  if (v.naoConferencia) partes.push(`Na conferência, ${umDe(v.naoConferencia, 'item ficou', 'itens ficaram')} em desacordo.`)
  if (!v.criticos.length && !regulares.length && !v.naoConferencia) partes.push('Nenhum problema apontado.')
  const cmp = comparacaoDe(d)
  if (cmp) partes.push(`Em relação à visita de ${diaBR(cmp.anterior.dia)}, o índice foi de ${cmp.pontosAntes} para ${cmp.pontosAgora}${cmp.piorou ? `, com ${cmp.piorou} ${cmp.piorou === 1 ? um + ' pior' : varios + ' piores'}` : ''}.`)
  return partes.join(' ')
}

/** Número do documento: sigla, data e 4 letras tiradas da própria visita (o mesmo número toda vez que se baixa). */
export function numeroDo(d: ColetaDados, sigla: string): string {
  let h = 2166136261
  for (const ch of `${d.orgao}|${d.localId}|${d.modo}|${d.iniciada}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  const dia = d.iniciada.slice(0, 10).replace(/-/g, '')
  return `${sigla}-${dia}-${h.toString(36).toUpperCase().padStart(4, '0').slice(-4)}`
}

/** Código de conferência: SHA-256 do que o documento afirma (notas, respostas, ficha, assinatura). Mudou algo, muda o código. */
export async function codigoDe(d: ColetaDados, numero: string): Promise<string> {
  const base = JSON.stringify({
    numero, local: d.localId, modo: d.modo, concluida: d.concluida ?? '',
    notas: d.ambientes.map((a) => [a.nome, a.ia?.situacao ?? '', a.ia?.descricao ?? '', a.arquivos.map((x) => x.id)]),
    conferencia: d.conferencia, ficha: d.ficha, assinatura: d.assinatura ? [d.assinatura.nome, d.assinatura.cargo, d.assinatura.em] : null,
    // sugestão 30: a visita comparada entra no código só quando existe (os códigos dos documentos de antes não mudam)
    ...(d.anterior ? { anterior: d.anterior.vid } : {}),
  })
  try {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(base)))
    const hex = [...h.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
    return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`
  } catch {
    let x = 0; for (const ch of base) x = (Math.imul(x, 31) + ch.charCodeAt(0)) >>> 0
    const s = x.toString(16).toUpperCase().padStart(12, '0')
    return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
  }
}

const fuso = { timeZone: 'America/Maceio' }
/** Vistorias antigas guardam só o dia (AAAA-MM-DD): aí mostra só a data, sem hora inventada. */
export const dataHora = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { ...fuso, day: '2-digit', month: '2-digit', year: 'numeric' }) : new Date(iso).toLocaleString('pt-BR', { ...fuso, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const dataHoraSeg = (iso: string) => new Date(iso).toLocaleString('pt-BR', { ...fuso, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** O texto da marca d'água: quem baixou, quando, e o que é o documento. Vai na borda de todas as páginas. */
export function textoMarca(u: Usuario, quando: string, numero: string, codigo: string): string {
  const quem = u.email ? `${u.nome} (${u.email})` : u.nome
  return `Documento extraído por ${quem} em ${dataHoraSeg(quando)} · Relatório nº ${numero} · Código de conferência ${codigo} · Time em Campo`
}

/** O resumo em texto, para copiar ou mandar pelo WhatsApp (o mesmo jeito do app de hoje: o péssimo vem primeiro). */
export function resumoTexto(d: ColetaDados, p: Pasta, localNome: string, v: Veredito, numero: string): string {
  const m = modoDe(d.modo)
  const titulo = d.montagem?.titulo || m.nome
  const ruins = d.ambientes.filter((a) => a.ia?.situacao === 'Péssimo')
  const regs = d.ambientes.filter((a) => a.ia?.situacao === 'Regular')
  const bons = d.ambientes.filter((a) => a.ia?.situacao === 'Bom')
  const linhas = [
    `*Time em Campo · ${p.nome} (${p.sigla})*`,
    `*${localNome}*`,
    `${titulo} · ${dataHora(d.iniciada)}`,
    `Relatório nº ${numero}`,
    `Classificação: *${v.nome}* (${v.bons} bons, ${v.regulares} regulares, ${v.pessimos} péssimos)`,
  ]
  if (ruins.length) {
    linhas.push('', '*Péssimo · ação imediata*')
    for (const a of ruins) linhas.push(`• *${a.nome}*${a.ia?.categoria ? ` · ${a.ia.categoria}` : ''}: ${a.ia?.descricao ?? ''}`)
  }
  if (regs.length) {
    linhas.push('', '*Regular*')
    for (const a of regs) linhas.push(`• ${a.nome}: ${a.ia?.descricao ?? ''}`)
  }
  if (bons.length) linhas.push('', `Bom: ${bons.map((a) => a.nome).join(', ')}`)
  const ficha = fichaDo(d.modo)
  const medida = ficha?.campos.find((c) => c.id === 'medida')
  if (medida && d.ficha.medida) linhas.push('', `${medida.rotulo}: ${d.ficha.medida}`)
  if (d.apoios.length) linhas.push('', `Apoio pedido: ${d.apoios.map((a) => a.para).join(', ')}`)
  const cmp = comparacaoDe(d)
  if (cmp) linhas.push('', fraseComparacao(cmp))
  return linhas.join('\n')
}

/** De onde vem o código do local, para a ficha de identificação. */
export function rotuloCodigo(modo: string, pasta: Pasta): string {
  const r = roteiroDe(modo)
  if (r?.alvo === 'estabelecimento' || modo === 'sanitaria') return 'CNPJ'
  if (r?.alvo === 'ponto') return 'Referência'
  return pasta.sigla === 'SMS' ? 'CNES' : pasta.sigla === 'SEMED' ? 'INEP' : 'Código'
}
