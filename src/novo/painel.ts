import { useCallback, useEffect, useMemo, useState } from 'react'
import { impactoDoItem, tipoDoAmbiente } from '../lib/analise'
import { DEMO } from '../lib/firebase'
import { semAcento, type Situacao, type Vistoria } from '../lib/modelo'
import { conferenciaDo, falaExemplo, gravarColeta, lerColeta, notaSimulada, type AmbienteC, type ColetaDados, type NotaIA, type Pergunta } from './coleta'
import { itensDoModo, locaisDemo, locaisDoModo, modoDe, tipoDe, type Local, type ModoId } from './locais'
import { lerOrgao, notaDa, type Pasta } from './operacao'
import { VISA } from './roteiros'
import { numeroDo, veredito, type Extracao, type Usuario } from './relatorio'

/*
 * Etapa 5 do rascunho (dono 11/12): ranking, histórico e consolidado (boletim) de cada pasta.
 * Do escopo (só a função e a ordem): panorama da pasta por região, unidades críticas primeiro, melhores unidades,
 * ocorrências mais frequentes, histórico com busca que abre o documento da visita, e o consolidado com Copiar, PDF e WhatsApp.
 * Do app de hoje (Painel.tsx, analise.ts): a situação vem da ÚLTIMA visita de cada local, a mesma regra de classificação,
 * o índice de 0 a 100, os problemas contados uma vez por local e quem falta vistoriar.
 * Acima dos dois: reincidência, tendência entre as duas últimas visitas, cobertura da pasta, o impacto de cada problema,
 * todas as pastas num lugar só, e o boletim em PDF com a marca d'água de quem baixou.
 * Tudo é LIDO. Nada aqui grava no banco: no aparelho, só o registro de quem baixou.
 */

export type Problema = { item: string; situacao: Situacao; descricao: string; categoria?: string }
export type Origem = 'exemplo' | 'aparelho' | 'banco'
/** Uma visita concluída, como o painel e o histórico a enxergam. */
export type Visto = {
  id: string; orgao: string; sigla: string; local: Local; data: string; modo: ModoId
  nota: Situacao; nivel: 'Boa' | 'Regular' | 'Péssima'; pontos: number
  bons: number; regulares: number; pessimos: number; avaliados: number
  problemas: Problema[]; vistoriador: string; origem: Origem
  /** a visita como o relatório da etapa 4 a monta (para o PDF) */
  coleta: ColetaDados; perguntas: Pergunta[]; chave?: string
}
/** O que a tela mostra para cada local: a última visita, a anterior e a reincidência. */
export type LinhaR = { v: Visto; antes?: Visto; delta: number | null; reincidente: number; visitas: number }
export type Ocorrencia = { item: string; locais: number; pessimo: number; regular: number; categoria?: string; impacto: string; onde: string[] }
export type Panorama = {
  visitas: Visto[]; linhas: LinhaR[]; boas: number; regulares: number; pessimas: number; conformidade: number
  criticas: LinhaR[]; melhores: LinhaR[]; ocorrencias: Ocorrencia[]
  locaisTotal: number; vistoriados: number; faltam: Local[]; regioes: string[]
}

const isoDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10) }
export const diasDesde = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso.slice(0, 10) + 'T12:00:00').getTime()) / 86400000))

// ---------------------------------------------------------------- uma visita, a partir do que foi guardado
function vistoDe(d: ColetaDados, p: Pasta, local: Local, origem: Origem, vistoriador: string, perguntas: Pergunta[], chave?: string): Visto {
  const v = veredito(d, perguntas)
  const ordem: Record<string, number> = { 'Péssimo': 0, Regular: 1 }
  const problemas = d.ambientes
    .filter((a) => a.ia?.situacao === 'Péssimo' || a.ia?.situacao === 'Regular')
    .map((a) => ({ item: a.nome, situacao: a.ia!.situacao, descricao: a.ia!.descricao, categoria: a.ia!.categoria }))
    .sort((a, b) => ordem[a.situacao] - ordem[b.situacao])
  return {
    id: numeroDo(d, p.sigla), orgao: p.orgao, sigla: p.sigla, local, data: (d.concluida ?? d.iniciada), modo: d.modo,
    nota: v.situacao, nivel: v.nome, pontos: v.pontos, bons: v.bons, regulares: v.regulares, pessimos: v.pessimos, avaliados: v.avaliados,
    problemas, vistoriador, origem, coleta: d, perguntas, chave,
  }
}

/**
 * Prévia: monta cada visita de exemplo (as mesmas do Início e da ficha do local) com as notas que levam à nota dela.
 * Péssimo: um terço ou mais dos itens péssimos; Regular: alguns regulares; Bom: todos bons. As frases são as do roteiro.
 */
function coletaExemplo(p: Pasta, l: Local, nota: Situacao, data: string, modo: ModoId, seq: number): ColetaDados {
  const itens = itensDoModo(modo, p.sigla)
  const n = itens.length
  const quer: Situacao[] = itens.map(() => 'Bom')
  if (nota === 'Péssimo') { const k = Math.max(1, Math.ceil(n / 3)); for (let i = 0; i < k; i++) quer[(i * 2 + seq) % n] = 'Péssimo'; const r = quer.findIndex((s) => s === 'Bom'); if (r >= 0 && n > 3) quer[r] = 'Regular' }
  else if (nota === 'Regular') { const k = Math.max(1, Math.floor(n / 4) + 1); for (let i = 0; i < k; i++) quer[(i * 3 + seq + 1) % n] = 'Regular' }
  const ambientes: AmbienteC[] = itens.map((nome, i) => {
    let texto = '', ia: NotaIA = { situacao: quer[i], descricao: '', certeza: 0.9 }
    for (let k = 0; k < 24; k++) {
      const t = falaExemplo(modo, nome, i + k * 7 + seq)
      const s = notaSimulada({ id: '', nome, registros: [{ id: '', tipo: 'texto', texto: t, em: '' }], arquivos: [] }, 0)
      if (s.situacao === quer[i]) { texto = t; ia = { ...s, certeza: Math.max(0.82, s.certeza ?? 0.82) }; break }
    }
    if (!texto) ia = { situacao: quer[i], descricao: quer[i] === 'Bom' ? 'Sem problema aparente.' : quer[i] === 'Regular' ? 'Precisa de manutenção.' : 'Risco que pede ação imediata.', certeza: 0.8, categoria: quer[i] === 'Péssimo' ? 'Outros' : undefined }
    return { id: `ex-${i}`, nome, registros: texto ? [{ id: `r${i}`, tipo: 'texto', texto, em: data + 'T09:00:00', quem: undefined }] : [], arquivos: [], feito: true, ia }
  })
  const ini = `${data}T${String(8 + (seq % 6)).padStart(2, '0')}:${String((seq * 17) % 60).padStart(2, '0')}:00-03:00`
  const fim = new Date(new Date(ini).getTime() + (35 + n * 6) * 60000).toISOString()
  return {
    versao: 1, orgao: p.orgao, localId: l.id, localNome: l.nome, modo, iniciada: new Date(ini).toISOString(), salva: fim, concluida: fim,
    ambientes, ativo: 0, conferencia: {}, ficha: {}, apoios: [], iaModelo: 'nota de exemplo da prévia',
  }
}
const VISTORIADORES = ['José Júnior', 'Ana Paula Lins', 'Carlos Menezes', 'Renata Tavares']

/** Locais de uma pasta: as unidades e, na Saúde, os estabelecimentos que a Vigilância Sanitária já visitou. */
function locaisDaPasta(p: Pasta): { unidades: Local[]; outros: Local[] } {
  const base = locaisDemo(p)
  const unidades = base.filter((l) => !l.avulso)
  const dados = { locais: base, regioes: [], carregando: false, erro: '' }
  const outros = new Map<string, Local>()
  if (p.sigla === 'SMS') for (const r of VISA) for (const l of locaisDoModo(r.id, dados, p).locais) if (!l.avulso) outros.set(l.id, l)
  return { unidades, outros: [...outros.values()] }
}

function exemplos(pastas: Pasta[]): { vistos: Visto[]; unidades: Map<string, Local[]> } {
  const vistos: Visto[] = []
  const unidades = new Map<string, Local[]>()
  let seq = 0
  for (const p of pastas) {
    const { unidades: us, outros } = locaisDaPasta(p)
    unidades.set(p.orgao, us)
    for (const l of [...us, ...outros]) {
      for (const h of l.historico) {
        const modo = h.modo ?? 'vistoria'
        const d = coletaExemplo(p, l, h.nota, h.data, modo, seq++)
        vistos.push(vistoDe(d, p, l, 'exemplo', VISTORIADORES[seq % VISTORIADORES.length], []))
      }
    }
  }
  return { vistos, unidades }
}

/** Visitas concluídas neste aparelho (etapas 3 e 4): entram no painel e no histórico com o relatório completo. */
function doAparelho(pastas: Pasta[], todos: Map<string, Local[]>, usuario: Usuario): Visto[] {
  const out: Visto[] = []
  let chaves: string[] = []
  try { chaves = Object.keys(localStorage).filter((k) => k.startsWith('nv-coleta:')) } catch { return out }
  for (const k of chaves) {
    const d = lerColeta(k)
    if (!d?.concluida) continue
    const p = pastas.find((x) => x.orgao === d.orgao)
    if (!p) continue
    const conhecido = (todos.get(p.orgao) ?? []).find((l) => l.id === d.localId)
      ?? locaisDaPasta(p).outros.find((l) => l.id === d.localId)
    const local: Local = conhecido ?? {
      id: d.localId, nome: d.localNome, tipo: tipoDe(d.localNome), regiao: '', codigo: '', endereco: '', avulso: true,
      unidade: { id: -1, name: d.localNome, district: '', kind: tipoDe(d.localNome), address: '', cnes: '', status: 'ativa' }, referencia: null, historico: [],
    }
    const perguntas = d.montagem?.perguntas ?? conferenciaDo(d.modo)
    out.push(vistoDe(d, p, local, 'aparelho', usuario.nome, perguntas, k))
  }
  return out
}

/** Dados de verdade (só leitura): as vistorias concluídas de cada pasta, com a nota de cada ambiente. */
async function doBanco(pastas: Pasta[], estrito = false): Promise<{ vistos: Visto[]; unidades: Map<string, Local[]> }> {
  const vistos: Visto[] = []
  const unidades = new Map<string, Local[]>()
  await Promise.all(pastas.map(async (p) => {
    const { vistorias, unidades: us } = await lerOrgao(p.orgao, estrito)
    const locais = us.map((u): Local => ({
      id: String(u.id), nome: u.name, tipo: tipoDe(u.name, u.kind), regiao: u.district || '', codigo: u.cnes || '', endereco: u.address || '',
      unidade: u, referencia: null, historico: [],
    }))
    unidades.set(p.orgao, locais)
    for (const v of vistorias) {
      if (v.status !== 'completed' || !notaDa(v)) continue
      const local = locais.find((l) => l.id === String(v.unit_id))
      if (!local) continue
      // visita feita nas telas novas: traz o tipo de visita, a conferência, a ficha e os apoios que ela gravou em "coleta"
      const cx = (v as Vistoria & { coleta?: Partial<ColetaDados> & { concluida?: string } }).coleta
      const d: ColetaDados = {
        versao: 1, orgao: p.orgao, localId: local.id, localNome: local.nome, modo: cx?.modo ?? 'vistoria', iniciada: cx?.iniciada ?? new Date(v.inspected_on + 'T12:00:00').toISOString(),
        salva: v.updated_at ?? v.inspected_on, concluida: cx?.concluida ?? v.updated_at ?? new Date(v.inspected_on + 'T12:00:00').toISOString(),
        ambientes: (v.rooms ?? []).map((r) => ({ id: r.id, nome: r.name, registros: [], arquivos: [], feito: true, ...(r.situacao ? { ia: { situacao: r.situacao, descricao: r.descricao || '', categoria: r.categoria_problema, certeza: 1 } } : {}) })),
        ativo: 0, conferencia: cx?.conferencia ?? {}, ficha: cx?.ficha ?? {}, apoios: Array.isArray(cx?.apoios) ? cx.apoios : [],
      }
      const x = vistoDe(d, p, local, 'banco', v.inspector || 'Vistoriador(a)', cx ? (cx.montagem?.perguntas ?? conferenciaDo(d.modo)) : [])
      vistos.push({ ...x, id: v.id, data: v.inspected_on })
    }
  }))
  return { vistos, unidades }
}

// ---------------------------------------------------------------- as contas do painel
export type Recorte = { orgao: string; regiao: string; desde?: string }

/**
 * Dono 11/12: nas vistorias só entram as unidades da área de cada secretaria (na Saúde, unidades de saúde; na Educação,
 * escolas; na Assistência, CRAS, Centro POP, abrigos e afins). Ficam de fora o ponto avulso, o local cadastrado na hora
 * e os estabelecimentos da Vigilância Sanitária, que não são unidades da secretaria.
 */
export function daArea(v: Visto, unidades: Map<string, Local[]>): boolean {
  return !v.local.avulso && (unidades.get(v.orgao) ?? []).some((l) => l.id === v.local.id)
}

export function panorama(todos: Visto[], unidades: Map<string, Local[]>, r: Recorte): Panorama {
  const daPasta = todos.filter((v) => (!r.orgao || v.orgao === r.orgao) && daArea(v, unidades))
  const locaisPasta = r.orgao ? (unidades.get(r.orgao) ?? []) : [...unidades.values()].flat()
  const regioes = r.orgao ? [...new Set(locaisPasta.map((l) => l.regiao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })) : []
  const naRegiao = (l: Local) => !r.regiao || l.regiao === r.regiao
  const visitas = daPasta.filter((v) => naRegiao(v.local) && (!r.desde || v.data.slice(0, 10) >= r.desde)).sort((a, b) => b.data.localeCompare(a.data))

  // a situação de cada local é a da última visita; a anterior dá a tendência
  const porLocal = new Map<string, Visto[]>()
  for (const v of visitas) { const k = v.orgao + '|' + v.local.id; porLocal.set(k, [...(porLocal.get(k) ?? []), v]) }
  const limite = isoDias(90)
  const ordem = { 'Péssima': 0, Regular: 1, Boa: 2 }
  const linhas: LinhaR[] = [...porLocal.values()].map((vs) => ({
    v: vs[0], antes: vs[1], delta: vs[1] ? vs[0].pontos - vs[1].pontos : null, visitas: vs.length,
    reincidente: vs.filter((x) => x.nota === 'Péssimo' && x.data.slice(0, 10) >= limite).length,
  })).sort((a, b) => ordem[a.v.nivel] - ordem[b.v.nivel] || b.v.pontos - a.v.pontos || b.reincidente - a.reincidente || b.v.data.localeCompare(a.v.data))

  const boas = linhas.filter((l) => l.v.nivel === 'Boa').length
  const regulares = linhas.filter((l) => l.v.nivel === 'Regular').length
  const pessimas = linhas.filter((l) => l.v.nivel === 'Péssima').length

  // problemas: cada local conta uma vez por tipo de item, pela última visita (a situação de hoje)
  const mapa = new Map<string, Ocorrencia & { cats: Map<string, number> }>()
  for (const l of linhas) {
    const vistos = new Set<string>()
    for (const pr of l.v.problemas) {
      const tipo = tipoDoAmbiente(pr.item), k = semAcento(tipo)
      if (vistos.has(k)) continue
      vistos.add(k)
      const o = mapa.get(k) ?? { item: tipo, locais: 0, pessimo: 0, regular: 0, impacto: impactoDoItem(tipo), onde: [] as string[], cats: new Map<string, number>() }
      o.locais++; if (pr.situacao === 'Péssimo') o.pessimo++; else o.regular++
      o.onde.push(l.v.local.nome)
      if (pr.categoria) o.cats.set(pr.categoria, (o.cats.get(pr.categoria) ?? 0) + 1)
      mapa.set(k, o)
    }
  }
  const ocorrencias = [...mapa.values()].map(({ cats, ...o }) => ({ ...o, categoria: [...cats.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] }))
    .sort((a, b) => b.locais - a.locais || b.pessimo - a.pessimo).slice(0, 8)

  const locaisRec = locaisPasta.filter(naRegiao)
  const vistos = new Set(linhas.map((l) => l.v.orgao + '|' + l.v.local.id))
  const faltam = locaisRec.filter((l) => !vistos.has((r.orgao || orgaoDoLocal(l, unidades)) + '|' + l.id))
  return {
    visitas, linhas, boas, regulares, pessimas, conformidade: linhas.length ? Math.round((boas / linhas.length) * 100) : 0,
    criticas: linhas.filter((l) => l.v.nivel !== 'Boa'), melhores: linhas.filter((l) => l.v.nivel === 'Boa').sort((a, b) => a.v.pontos - b.v.pontos || b.v.data.localeCompare(a.v.data)),
    ocorrencias, locaisTotal: locaisRec.length, vistoriados: locaisRec.length - faltam.length, faltam, regioes,
  }
}
function orgaoDoLocal(l: Local, unidades: Map<string, Local[]>) {
  for (const [o, ls] of unidades) if (ls.includes(l)) return o
  return ''
}

/** Busca sem acento por local, número, nota, região, tipo de visita, vistoriador ou item com problema. */
export function buscar(vs: Visto[], q: string): Visto[] {
  const t = semAcento(q.trim().toLowerCase())
  if (!t) return vs
  return vs.filter((v) => semAcento(`${v.local.nome} ${v.id} ${v.nota} ${v.nivel} ${v.local.regiao} ${v.sigla} ${modoDe(v.modo).nome} ${v.vistoriador} ${v.problemas.map((p) => p.item + ' ' + (p.categoria ?? '')).join(' ')}`.toLowerCase()).includes(t))
}
/** Histórico agrupado por mês ("dezembro de 2026"). */
export function porMes(vs: Visto[]): [string, Visto[]][] {
  const g = new Map<string, Visto[]>()
  for (const v of vs) {
    const m = new Date(v.data.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    g.set(m, [...(g.get(m) ?? []), v])
  }
  return [...g.entries()]
}

// ---------------------------------------------------------------- o boletim (consolidado)
export type Periodo = 30 | 90 | 0
export const PERIODOS: { n: Periodo; t: string }[] = [{ n: 30, t: '30 dias' }, { n: 90, t: '90 dias' }, { n: 0, t: 'Tudo' }]
export const desdeDe = (n: Periodo) => (n ? isoDias(n) : undefined)
export const escopoDe = (pasta: Pasta | null, regiao: string) => (pasta ? `${pasta.sigla}${regiao ? ` · ${regiao}` : ' · Geral Maceió'}` : 'Todas as pastas · Geral Maceió')

/** Número do boletim: sigla, data de hoje e 4 letras tiradas do recorte (o mesmo boletim no mesmo dia tem o mesmo número). */
export function numeroBoletim(pasta: Pasta | null, regiao: string, periodo: Periodo, base: Panorama): string {
  let h = 2166136261
  for (const ch of `${pasta?.orgao ?? 'rede'}|${regiao}|${periodo}|${base.linhas.map((l) => l.v.id).join(',')}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  const hoje = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return `BOL-${pasta?.sigla ?? 'REDE'}-${hoje}-${h.toString(36).toUpperCase().padStart(4, '0').slice(-4)}`
}
/** Código de conferência do boletim: muda se qualquer número dele mudar. */
export async function codigoBoletim(numero: string, base: Panorama): Promise<string> {
  const txt = JSON.stringify([numero, base.boas, base.regulares, base.pessimas, base.vistoriados, base.locaisTotal, base.linhas.map((l) => [l.v.id, l.v.pontos])])
  try {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)))
    const hex = [...h.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
    return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`
  } catch {
    let x = 0; for (const c of txt) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0
    const s = x.toString(16).toUpperCase().padStart(12, '0')
    return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
  }
}
export const rotuloPeriodo = (n: Periodo) => (n ? `últimos ${n} dias` : 'todas as visitas')

/** O texto do boletim para copiar e mandar pelo WhatsApp (o do escopo, com o que importa para decidir). */
export function textoBoletim(pasta: Pasta | null, regiao: string, periodo: Periodo, b: Panorama, numero: string): string {
  const nome = pasta ? `${pasta.nome} (${pasta.sigla})` : 'Todas as pastas'
  const l = [
    `*CONSOLIDADO · ${nome}*`,
    `${regiao || 'Geral Maceió'} · ${rotuloPeriodo(periodo)} · até ${new Date().toLocaleDateString('pt-BR')}`,
    `Boletim nº ${numero}`,
    '',
    `Boas: ${b.boas} | Regulares: ${b.regulares} | Péssimas: ${b.pessimas}`,
    `Conformidade: *${b.conformidade}%* · ${b.vistoriados} de ${b.locaisTotal} locais vistoriados`,
  ]
  const urg = b.criticas.filter((x) => x.v.nivel === 'Péssima')
  if (urg.length) { l.push('', '*Ação imediata*'); for (const x of urg.slice(0, 5)) l.push(`• ${x.v.local.nome} · índice ${x.v.pontos}${x.reincidente > 1 ? ' · reincidente' : ''}${x.v.problemas[0] ? ` · ${x.v.problemas[0].item}` : ''}`) }
  const reg = b.criticas.filter((x) => x.v.nivel === 'Regular')
  if (reg.length) { l.push('', '*Manutenção*'); for (const x of reg.slice(0, 5)) l.push(`• ${x.v.local.nome} · índice ${x.v.pontos}`) }
  if (b.ocorrencias.length) { l.push('', '*Mais frequentes*'); for (const o of b.ocorrencias.slice(0, 3)) l.push(`• ${o.item}: ${o.locais} ${o.locais === 1 ? 'local' : 'locais'}${o.pessimo ? ` (${o.pessimo} péssimo)` : ''}`) }
  if (b.faltam.length) l.push('', `Faltam vistoriar: ${b.faltam.length}`)
  return l.join('\n')
}

// ---------------------------------------------------------------- quem baixou (neste aparelho)
const CH_BOL = 'nv-boletins'
export type ExtBoletim = Extracao & { numero: string }
export function extracoesBoletim(): ExtBoletim[] {
  try { const j = JSON.parse(localStorage.getItem(CH_BOL) || '[]'); return Array.isArray(j) ? j : [] } catch { return [] }
}
export function registrarBoletim(e: ExtBoletim) {
  try { localStorage.setItem(CH_BOL, JSON.stringify([e, ...extracoesBoletim()].slice(0, 50))) } catch { /* sem armazenamento */ }
}
/** Download do relatório de uma visita feita neste aparelho: fica no mesmo registro da etapa 4 ("Quem já baixou"). */
export function registrarNaVisita(v: Visto, e: Extracao) {
  if (!v.chave) return
  const d = lerColeta(v.chave)
  if (!d) return
  gravarColeta(v.chave, { ...d, extracoes: [e, ...(d.extracoes ?? [])].slice(0, 50) })
}

// ---------------------------------------------------------------- leitura
export type DadosPainel = { vistos: Visto[]; unidades: Map<string, Local[]>; carregando: boolean; erro: string }

/** Tudo o que o painel precisa, lido uma vez ao abrir (e de novo pelo botão de atualizar). */
export function usePainel(pastas: Pasta[], usuario: Usuario): DadosPainel & { recarregar: () => Promise<void> } {
  const chave = pastas.map((p) => p.orgao).join(',')
  const inicial = useMemo((): DadosPainel => {
    if (!DEMO) return { vistos: [], unidades: new Map(), carregando: true, erro: '' }
    const ex = exemplos(pastas)
    return { vistos: [...doAparelho(pastas, ex.unidades, usuario), ...ex.vistos], unidades: ex.unidades, carregando: false, erro: '' }
  }, [chave])
  const [st, setSt] = useState<DadosPainel>(inicial)
  useEffect(() => {
    if (DEMO) { setSt(inicial); return }
    let vivo = true
    doBanco(pastas)
      .then((r) => { if (vivo) setSt({ vistos: [...doAparelho(pastas, r.unidades, usuario), ...r.vistos], unidades: r.unidades, carregando: false, erro: '' }) })
      .catch((e: unknown) => { if (vivo) setSt((s) => ({ ...s, carregando: false, erro: String((e as Error)?.message ?? e) })) })
    return () => { vivo = false }
  }, [chave])
  // botão de atualizar: se a leitura falhar, o painel fica como estava e o erro sobe para o botão
  const recarregar = useCallback(async () => {
    if (DEMO) { setSt(inicial); return }
    const r = await doBanco(pastas, true)
    setSt({ vistos: [...doAparelho(pastas, r.unidades, usuario), ...r.vistos], unidades: r.unidades, carregando: false, erro: '' })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, inicial])
  return useMemo(() => ({ ...st, recarregar }), [st, recarregar])
}
