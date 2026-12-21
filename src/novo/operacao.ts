import { useCallback, useEffect, useState } from 'react'
import { tendenciaDe } from './tendencia'
import { get, ref } from 'firebase/database'
import { db, DEMO, ORGAO, lista } from '../lib/firebase'
import { visitaAdm } from '../lib/espelho'
import { minhasSecretarias } from '../lib/armazenamento'
import { comTempo } from '../lib/offline'
import { CFG } from '../config'
import type { Situacao, Unidade, Vistoria } from '../lib/modelo'
import type { NomeIcone } from './icones'

/*
 * Números do Início (dono aprovou o Início em 11/12). Tudo é LIDO: nada aqui grava no banco.
 * Cada secretaria (pasta) é um órgão do Time em Campo: orgaos/{orgao}/inspecoes e orgaos/{orgao}/unidades.
 * Nota de uma vistoria = a pior nota entre os ambientes (Péssimo > Regular > Bom). Conformidade = vistorias Bom / total.
 * Com ?demo, usa os dados de exemplo do escopo do dono (6 secretarias de Maceió).
 */

export type Pasta = {
  orgao: string; sigla: string; nome: string; cor: string; icone: NomeIcone
  locais: number; tipos: string; vistorias: number; bom: number; regular: number; pessimo: number; ultima: string
  /** tipos de visita liberados para a pessoa nesta secretaria (Acessos); sem lista, todos */
  liberadas?: string[]
  /** a pessoa é ADM nesta secretaria (Acessos) */
  adm?: boolean
  /** dono 21/12: pode pedir (cobrar) apoio de outra secretaria. Só quem tem a autoridade dada no Time ADM (Acessos > Cobrar apoio), o ADM da secretaria e o Time ADM */
  apoio?: boolean
}
export type Rascunho = { id: string; orgao: string; sigla: string; local: string; feitos: number; total: number; salvo: string }
export type Prioridade = { tom: 'critico' | 'rascunho' | 'atencao'; titulo: string; detalhe: string; acao: string; orgao: string }
/** Locais que tiraram Bom mais recentemente: as referências da semana (Cockpit, linha 2). */
export type Referencia = { local: string; sigla: string; quando: string; orgao: string }
export type Operacao = {
  pastas: Pasta[]; total: number; bom: number; regular: number; pessimo: number
  conformidade: number; tendencia: number[]; rascunhos: Rascunho[]; prioridades: Prioridade[]; referencias: Referencia[]
}
type Feita = { orgao: string; local: string; nota: Situacao; data: string; modo?: string }

// ---------------------------------------------------------------- aparência de cada pasta
const POR_SIGLA: Record<string, { cor: string; icone: NomeIcone }> = {
  SMS: { cor: '#0284C7', icone: 'saude' }, SEMED: { cor: '#059669', icone: 'escola' }, SEMINFRA: { cor: '#D97706', icone: 'obra' },
  SEMDES: { cor: '#7C3AED', icone: 'social' }, SEMSC: { cor: '#475569', icone: 'escudo' }, ALURB: { cor: '#0D9488', icone: 'limpeza' },
}
const PALETA = ['#0284C7', '#059669', '#D97706', '#7C3AED', '#475569', '#0D9488', '#DB2777', '#2563EB']

/** Tira o nome da cidade do fim ("Secretaria Municipal de Saúde de Maceió" fica "Secretaria Municipal de Saúde"). */
const escapar = (t: string) => t.replace(/[.*+?^$|()[\]{}\\]/g, '\\$&')
const CIDADE_NO_FIM = CFG.cidade ? new RegExp('(\\s+(de|do|da|em))?\\s+' + escapar(CFG.cidade) + '(\\s*[-–/]\\s*' + escapar(CFG.uf ?? '') + ')?\\s*$', 'i') : null
/** "Secretaria Municipal de Educação (SEMED)" vira SEMED; sem sigla, as iniciais, sem a cidade
 *  (dono 13/12: a da Saúde é SMS, não SMSM). */
export function siglaDe(nome: string) {
  const entre = nome.match(/\(([A-ZÀ-Ú]{2,10})\)/)
  if (entre) return entre[1]
  const p = (CIDADE_NO_FIM ? nome.replace(CIDADE_NO_FIM, '') : nome).replace(/[·.()-]/g, ' ').split(/\s+/).filter(Boolean)
  const caixa = p.find((x) => x.length >= 2 && x === x.toUpperCase())
  return (caixa ?? p.filter((x) => x.length > 2).map((x) => x[0]).join('')).slice(0, 8).toUpperCase()
}
/** Nome curto para a tela: tira "Secretaria Municipal de" e a sigla entre parênteses. */
export function curtoDe(nome: string) {
  return nome.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/^(secretaria( municipal)?|autarquia)( de| do| da)?\s+/i, '').trim() || nome
}
const plural = (k: string, n: number) => (n > 1 && k !== k.toUpperCase() && /[aeiou]$/i.test(k) ? k + 's' : k)
const juntar = (l: string[]) => (l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1])

export function notaDa(v: Vistoria): Situacao | null {
  const s = (v.rooms ?? []).map((r) => r.situacao).filter(Boolean)
  if (!s.length) return null
  return s.includes('Péssimo') ? 'Péssimo' : s.includes('Regular') ? 'Regular' : 'Bom'
}

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return isoLocal(d) }
export const dataCurta = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : ''
export function haQuanto(iso: string) {
  if (!iso) return 'sem vistoria'
  const d = Math.round((new Date(isoLocal(new Date()) + 'T12:00:00').getTime() - new Date(iso.slice(0, 10) + 'T12:00:00').getTime()) / 86400000)
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`
}

/** Junta tudo nos números do Início. */
function montar(base: Omit<Pasta, 'vistorias' | 'bom' | 'regular' | 'pessimo' | 'ultima'>[], feitas: Feita[], rascunhos: Rascunho[]): Operacao {
  const pastas: Pasta[] = base.map((p) => {
    const f = feitas.filter((x) => x.orgao === p.orgao)
    return {
      ...p, vistorias: f.length, bom: f.filter((x) => x.nota === 'Bom').length, regular: f.filter((x) => x.nota === 'Regular').length,
      pessimo: f.filter((x) => x.nota === 'Péssimo').length, ultima: f.map((x) => x.data).sort().pop() ?? '',
    }
  })
  const total = feitas.length
  const bom = feitas.filter((x) => x.nota === 'Bom').length
  const regular = feitas.filter((x) => x.nota === 'Regular').length
  const pessimo = feitas.filter((x) => x.nota === 'Péssimo').length
  const tendencia = tendenciaDe(feitas)
  const sig = (o: string) => base.find((p) => p.orgao === o)?.sigla ?? ''
  const recentes = [...feitas].sort((a, b) => b.data.localeCompare(a.data))
  const prioridades: Prioridade[] = []
  const critico = recentes.find((x) => x.nota === 'Péssimo')
  if (critico) prioridades.push({ tom: 'critico', titulo: critico.local, detalhe: `${sig(critico.orgao)} · Péssimo em ${dataCurta(critico.data)}`, acao: 'Revisar', orgao: critico.orgao })
  const r = rascunhos[0]
  if (r) prioridades.push({ tom: 'rascunho', titulo: r.local, detalhe: `${r.sigla} · rascunho, ${r.feitos} de ${r.total} ambientes`, acao: 'Retomar', orgao: r.orgao })
  const atencao = recentes.find((x) => x.nota === 'Regular')
  if (atencao) prioridades.push({ tom: 'atencao', titulo: atencao.local, detalhe: `${sig(atencao.orgao)} · Regular em ${dataCurta(atencao.data)}`, acao: 'Agendar', orgao: atencao.orgao })
  const referencias = recentes.filter((x) => x.nota === 'Bom').slice(0, 2).map((x) => ({ local: x.local, sigla: sig(x.orgao), quando: haQuanto(x.data), orgao: x.orgao }))
  return { pastas, total, bom, regular, pessimo, conformidade: total ? Math.round((bom / total) * 100) : 0, tendencia, rascunhos, prioridades, referencias }
}

// ---------------------------------------------------------------- demonstração (dados do escopo do dono)
const DEMO_PASTAS: [string, string, string, number][] = [
  ['sms', 'Secretaria Municipal de Saúde (SMS)', 'UBS, UPA e PAM', 10],
  ['semed', 'Secretaria Municipal de Educação (SEMED)', 'Escolas, CMEI e quadra', 7],
  ['seminfra', 'Secretaria Municipal de Infraestrutura (SEMINFRA)', 'Obras e frentes', 5],
  ['semdes', 'Secretaria Municipal de Desenvolvimento Social (SEMDES)', 'CRAS, CREAS e Centro POP', 5],
  ['semsc', 'Secretaria Municipal de Segurança Cidadã (SEMSC)', 'Bases da Guarda', 4],
  ['alurb', 'Autarquia de Limpeza Urbana (ALURB)', 'Ecopontos e corredores', 4],
]
const DEMO_FEITAS: [string, string, Situacao, number, string][] = [
  ['sms', 'UPA Benedito Bentes (24h)', 'Bom', 6, 'vistoria'],
  ['sms', 'PAM Salgadinho', 'Regular', 3, 'vistoria'],
  ['sms', 'UBS Dr. Roland Simon (Vergel)', 'Péssimo', 6, 'urgencia'],
  ['semed', 'E.M. Padre Pinho', 'Bom', 6, 'vistoria'],
  ['semed', 'Quadra Escolar Vergel do Lago', 'Regular', 5, 'vistoria'],
  ['seminfra', 'Contenção de Encosta Grota do Cigano', 'Bom', 4, 'fiscalizacao'],
  ['seminfra', 'Drenagem Pluvial Av. Durval de Góes', 'Regular', 6, 'fiscalizacao'],
  ['semdes', 'CRAS Benedito Bentes / PETI', 'Bom', 3, 'vistoria'],
  ['semsc', 'Posto Integrado Orla Pajuçara', 'Bom', 2, 'auditoria'],
  ['alurb', 'Ecoponto Pajuçara / Jaraguá', 'Bom', 1, 'vistoria'],
]
export function operacaoDemo(): Operacao {
  const base = DEMO_PASTAS.map(([orgao, nome, tipos, locais]) => {
    const sigla = siglaDe(nome)
    return { orgao, sigla, nome: curtoDe(nome), tipos, locais, ...(POR_SIGLA[sigla] ?? { cor: PALETA[0], icone: 'pasta' as NomeIcone }), apoio: true }
  })
  const feitas = DEMO_FEITAS.map(([orgao, local, nota, d, modo]) => ({ orgao, local, nota, data: diasAtras(d), modo }))
  const rasc: Rascunho[] = [{ id: 'demo-rascunho', orgao: 'semed', sigla: 'SEMED', local: 'E.M. Cícera Lucimar de Sena Santos', feitos: 1, total: 5, salvo: '08:45' }]
  return montar(base, feitas, rasc)
}

// ---------------------------------------------------------------- dados de verdade (só leitura)
/** estrito: uma falha de leitura vira erro (o botão de atualizar mantém o que já está na tela), em vez de lista vazia. */
export async function lerOrgao(orgao: string, estrito = false) {
  const ler = <T,>(no: string) => {
    const p = comTempo(get(ref(db, `orgaos/${orgao}/${no}`)), 15000).then((s) => lista<T>(s.val()))
    return estrito ? p : p.catch(() => [] as T[])
  }
  const [vistorias, unidades] = await Promise.all([ler<Vistoria>('inspecoes'), ler<Unidade>('unidades')])
  return { vistorias: vistorias.map((v) => ({ ...v, rooms: lista<Vistoria['rooms'][number]>(v.rooms) })), unidades: unidades.filter((u) => !u.arquivada) }
}

/** O cadastro da pessoa numa secretaria: papel e os tipos de visita liberados (cada um lê o seu). */
type Cadastro = { role?: string; vistorias?: Record<string, boolean>; cobra_apoio?: boolean }
async function meuCadastro(orgao: string, uid: string, estrito = false): Promise<Cadastro | null> {
  const p = comTempo(get(ref(db, `orgaos/${orgao}/usuarios/${uid}`)), 10000).then((x) => (x.val() as Cadastro | null))
  return estrito ? p : p.catch(() => null)
}

async function operacaoReal(uid: string, estrito = false): Promise<Operacao> {
  const secs = minhasSecretarias()
  const lista_ = secs.length ? secs : [{ orgao: ORGAO, nome: CFG.secretaria }]
  const lidos = await Promise.all(lista_.map(async (s, i) => ({ s, i, ...(await lerOrgao(s.orgao, estrito)), eu: await meuCadastro(s.orgao, uid, estrito) })))
  // pacotão 21/12: só a entrada do Time ADM (marca) tem a visão de ADM; o e-mail do dono sozinho não
  const dono = await visitaAdm(ORGAO)
  const base = lidos.map(({ s, i, unidades, eu }) => {
    const sigla = siglaDe(s.nome || s.orgao)
    const kinds = new Map<string, number>()
    for (const u of unidades) kinds.set(u.kind || 'Local', (kinds.get(u.kind || 'Local') ?? 0) + 1)
    const tipos = juntar([...kinds.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => plural(k, n)))
    const liberadas = eu?.vistorias ? Object.keys(eu.vistorias).filter((k) => eu.vistorias![k]) : undefined
    return { orgao: s.orgao, sigla, nome: curtoDe(s.nome || s.orgao), tipos, locais: unidades.length, ...(POR_SIGLA[sigla] ?? { cor: PALETA[i % PALETA.length], icone: 'pasta' as NomeIcone }), liberadas, adm: eu?.role === 'adm_operacao',
      // dono 21/12: só quem tem autoridade (Time ADM > Acessos > Cobrar apoio) pede apoio de outra secretaria
      apoio: dono || eu?.role === 'adm_operacao' || eu?.cobra_apoio === true }
  })
  const feitas: Feita[] = []
  const rascunhos: Rascunho[] = []
  for (const { s, vistorias, unidades } of lidos) {
    const nomeDe = (id: number) => unidades.find((u) => u.id === id)?.name ?? `Local ${id}`
    for (const v of vistorias) {
      // dono 11/12: na contagem só entram as unidades da área da secretaria (as do cadastro dela)
      if (v.status === 'completed') { const u = unidades.find((x) => x.id === v.unit_id), n = notaDa(v); if (u && n) feitas.push({ orgao: s.orgao, local: u.name, nota: n, data: v.inspected_on }) }
      else if (v.owner === uid) {
        const feitos = v.rooms.filter((r) => r.situacao || (r.falas ?? []).length).length
        const em = v.updated_at ? new Date(v.updated_at) : null
        rascunhos.push({ id: v.id, orgao: s.orgao, sigla: siglaDe(s.nome || s.orgao), local: nomeDe(v.unit_id), feitos, total: v.rooms.length, salvo: em ? em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : dataCurta(v.inspected_on) })
      }
    }
  }
  return montar(base, feitas, rascunhos)
}

/** Números do Início, lidos uma vez ao abrir. */
/** A operação sem os rascunhos que a pessoa acabou de apagar (some da lista, do contador e das prioridades). */
export function semRascunhos(op: Operacao, ids: Set<string>): Operacao {
  if (!ids.size) return op
  const fora = op.rascunhos.filter((r) => ids.has(r.id))
  if (!fora.length) return op
  const rascunhos = op.rascunhos.filter((r) => !ids.has(r.id))
  const prioridades = op.prioridades.filter((p) => p.tom !== 'rascunho' || !fora.some((r) => r.local === p.titulo && r.orgao === p.orgao))
  const r = rascunhos[0]
  if (r && !prioridades.some((p) => p.tom === 'rascunho')) {
    const i = prioridades[0]?.tom === 'critico' ? 1 : 0
    prioridades.splice(i, 0, { tom: 'rascunho', titulo: r.local, detalhe: `${r.sigla} · rascunho, ${r.feitos} de ${r.total} ambientes`, acao: 'Retomar', orgao: r.orgao })
  }
  return { ...op, rascunhos, prioridades }
}

export function useOperacao(uid: string | undefined) {
  const [op, setOp] = useState<Operacao | null>(DEMO ? operacaoDemo() : null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (DEMO || !uid) return
    let vivo = true
    operacaoReal(uid).then((o) => { if (vivo) setOp(o) }).catch((e: unknown) => { if (vivo) setErro(String((e as Error)?.message ?? e)) })
    return () => { vivo = false }
  }, [uid])
  /** Botão de atualizar: lê tudo de novo. Se a leitura falhar, a tela fica como estava e o erro sobe para o botão. */
  const recarregar = useCallback(async () => {
    if (DEMO) { setOp(operacaoDemo()); return }
    if (!uid) return
    const o = await operacaoReal(uid, true)
    setOp(o); setErro('')
  }, [uid])
  return { op, erro, recarregar }
}
