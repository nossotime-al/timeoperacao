import { useEffect, useState } from 'react'
import { DEMO } from '../lib/firebase'
import { pontoDaUnidade, type Situacao, type Unidade } from '../lib/modelo'
import { pontosDaUnidade } from '../lib/referencia'
import type { NomeIcone } from './icones'
import { lerOrgao, notaDa, type Pasta } from './operacao'
import { ROTEIROS, VISA, roteiroDe, type RoteiroId } from './roteiros'

/*
 * Etapa 2 do rascunho (dono 11/12): tipo de visita, local e chegada, para cada secretaria.
 * Os 4 tipos e os blocos de cada um vêm do escopo do dono (ASSUNTOS e getExecutionModeConfig).
 * Tudo é LIDO: unidades e vistorias da pasta. Nada aqui grava no banco.
 * Com ?demo, usa os locais de exemplo do escopo (6 secretarias de Maceió), com um ponto no mapa para cada um.
 */

export type ModoId = 'vistoria' | 'fiscalizacao' | 'auditoria' | 'urgencia' | 'sanitaria' | 'livre' | RoteiroId
export type Modo = { id: ModoId; nome: string; curto: string; sub: string; icone: NomeIcone; blocos: string; cor: string }
export const MODOS: Modo[] = [
  { id: 'vistoria', nome: 'Vistoria de unidade', curto: 'Vistoria', sub: 'Ambiente por ambiente', icone: 'vistoria', blocos: 'ambientes', cor: '#1F4FD1' },
  { id: 'fiscalizacao', nome: 'Fiscalização de obra', curto: 'Obra', sub: 'Placa, frentes e diário de obra', icone: 'obra', blocos: 'frentes da obra', cor: '#D97706' },
  { id: 'auditoria', nome: 'Auditoria de serviço', curto: 'Auditoria', sub: 'Escala, estoque e metas', icone: 'auditoria', blocos: 'blocos de conferência', cor: '#7C3AED' },
  { id: 'urgencia', nome: 'Ocorrência urgente', curto: 'Urgente', sub: 'Risco e contenção imediata', icone: 'urgencia', blocos: 'pontos críticos', cor: '#D92D20' },
  // dono 11/12: inspeção sanitária na Saúde (roteiros objetivos de inspeção da Anvisa: RDC 63/2011, 197/2017, 222/2018, 50/2002)
  { id: 'sanitaria', nome: 'Vigilância Sanitária', curto: 'Sanitária', sub: 'Licença, vacina, medicamentos e resíduos', icone: 'sanitaria', blocos: 'itens de inspeção', cor: '#0E9384' },
  // dono 11/12: em branco, para toda secretaria; o vistoriador monta os assuntos e as ferramentas na hora
  { id: 'livre', nome: 'Vistoria em branco', curto: 'Em branco', sub: 'Você monta na hora o que vai olhar', icone: 'fabrica', blocos: 'assuntos', cor: '#475467' },
  // dono 11/12 ("Todas"): os roteiros novos, cada um conferido numa fonte oficial (roteiros.ts)
  ...ROTEIROS.map(({ id, nome, curto, sub, icone, blocos, cor }) => ({ id, nome, curto, sub, icone, blocos, cor })),
]
export const modoDe = (id: ModoId) => MODOS.find((m) => m.id === id) ?? MODOS[0]
const BASE: ModoId[] = ['vistoria', 'fiscalizacao', 'auditoria', 'urgencia']
const daPasta = (id: ModoId, sigla: string) => {
  if (id === 'sanitaria') return sigla === 'SMS'
  const r = roteiroDe(id)
  return r ? !r.segmento && r.siglas !== 'todas' && r.siglas.includes(sigla) : false
}
const geral = (id: ModoId) => roteiroDe(id)?.siglas === 'todas'
/**
 * Os tipos de visita de cada secretaria, em três grupos:
 *  proprios  os 4 de sempre e os roteiros só desta secretaria (a Sanitária só na Saúde, a merenda só na Educação...)
 *  gerais    os que valem em qualquer secretaria (terceirizado, acessibilidade, incêndio); ficam recolhidos para não poluir
 *  branco    a vistoria em branco, em todas, sempre por último
 */
export function gruposDa(sigla: string, liberadas?: string[]): { proprios: Modo[]; gerais: Modo[]; branco: Modo | null; visa: Modo[] } {
  // Acessos (dono 11/12): o convite diz quais tipos de visita a pessoa faz em cada secretaria; sem lista, todos
  if (liberadas) {
    const g = gruposDa(sigla)
    const ok = (m: Modo) => liberadas.includes(m.id)
    return { proprios: g.proprios.filter(ok), gerais: g.gerais.filter(ok), branco: g.branco && ok(g.branco) ? g.branco : null, visa: liberadas.includes('sanitaria') ? g.visa : [] }
  }
  return {
    // Vigilância Sanitária (dono 11/12): ao tocar, escolhe-se o tipo de estabelecimento; cada um vira o tipo da visita
    visa: sigla === 'SMS' ? MODOS.filter((m) => VISA.some((v) => v.id === m.id)) : [],
    proprios: [...MODOS.filter((m) => BASE.includes(m.id)), ...MODOS.filter((m) => daPasta(m.id, sigla))],
    gerais: MODOS.filter((m) => geral(m.id)),
    branco: modoDe('livre'),
  }
}
/** Todos os tipos de uma secretaria, na ordem da tela. */
export const modosDa = (sigla: string, liberadas?: string[]) => { const g = gruposDa(sigla, liberadas); return [...g.proprios, ...g.visa, ...g.gerais, ...(g.branco ? [g.branco] : [])] }
/** Os tipos que o ADM libera no convite: os da secretaria, os gerais e a em branco (a Vigilância Sanitária vale pelos seus tipos de estabelecimento). */
export const tiposDoAcesso = (sigla: string) => { const g = gruposDa(sigla); return [...g.proprios, ...g.gerais, ...(g.branco ? [g.branco] : [])] }
/** Onde a visita acontece: lista de unidades, ponto na rua ou qualquer estabelecimento da cidade. */
export const alvoDo = (modo: ModoId | null) => (modo === 'sanitaria' ? 'estabelecimento' : (modo && roteiroDe(modo)?.alvo) || 'unidade')

/** Ambientes da vistoria por secretaria (escopo do dono); as outras pastas usam os ambientes gerais. */
const AMBIENTES: Record<string, string[]> = {
  SMS: ['Recepção / Triagem', 'Consultório médico', 'Sala de vacina', 'Farmácia / Insumos', 'Sanitários e estrutura'],
  SEMED: ['Salas de aula', 'Refeitório / Merenda', 'Biblioteca / Apoio', 'Sanitários', 'Quadra / Pátio'],
  SEMINFRA: ['Frente principal', 'Drenagem / Galerias', 'Pavimentação', 'Entorno'],
  SEMDES: ['Recepção / CadÚnico', 'Atendimento psicossocial', 'Convivência / Refeitório', 'Acessibilidade'],
  SEMSC: ['Guarda / Recepção', 'Viaturas / Equipamentos', 'Alojamento', 'Monitoramento'],
  ALURB: ['Caçambas / Recebimento', 'Triagem seletiva', 'Acesso e sinalização', 'Entorno'],
}
/** O que a visita vai percorrer na coleta (etapa 3). */
export function itensDoModo(modo: ModoId, sigla: string): string[] {
  if (modo === 'fiscalizacao') return ['Placa e isolamento', 'Fundação / Estrutura', 'Drenagem / Pavimento', 'Acabamento']
  if (modo === 'auditoria') return ['Escala e efetivo', 'Estoque / Insumos', 'Contratos e metas']
  if (modo === 'urgencia') return ['Ponto crítico imediato', 'Contenção e isolamento']
  if (modo === 'sanitaria') return [
    'Licença e responsável técnico', 'Estrutura física e manutenção', 'Água, limpeza e controle de pragas',
    'Sala de vacina e rede de frio', 'Medicamentos e insumos', 'Esterilização de materiais', 'Resíduos de saúde',
  ]
  if (modo === 'livre') return []
  const r = roteiroDe(modo)
  if (r) return r.itens
  return AMBIENTES[sigla] ?? ['Entrada / Recepção', 'Área de atendimento', 'Estrutura e sanitários']
}
/** O tipo de visita que mais acontece em cada pasta (abre marcado). */
export function modoSugerido(sigla: string, hist: { modo?: ModoId }[] = []): ModoId {
  const conta = new Map<ModoId, number>()
  for (const h of hist) if (h.modo) conta.set(h.modo, (conta.get(h.modo) ?? 0) + 1)
  const mais = [...conta.entries()].sort((a, b) => b[1] - a[1])[0]
  if (mais) return mais[0]
  return sigla === 'SEMINFRA' ? 'fiscalizacao' : sigla === 'SEMSC' ? 'auditoria' : 'vistoria'
}

export type Visita = { data: string; nota: Situacao; modo?: ModoId }
export type Ponto = { lat: number; lng: number }
export type Local = {
  id: string; nome: string; tipo: string; regiao: string; codigo: string; endereco: string
  horario?: string; responsavel?: string; avulso?: boolean
  /** a unidade como o app de hoje a conhece (carimbo da foto, endereço do cadastro, ponto pelo endereço) */
  unidade: Unidade
  /** ponto das vistorias anteriores, só para a lista "Perto de mim" (a chegada confere pelo endereço do cadastro) */
  referencia: Ponto | null
  /** chegadas anteriores dentro do raio (e fotos com GPS das vistorias antigas): refinam o endereço, se estão perto dele */
  anteriores?: Ponto[]
  historico: Visita[]
  rascunho?: { feitos: number; total: number }
}
export type Locais = { locais: Local[]; regioes: string[]; carregando: boolean; erro: string }

/** Tipo de local pelo nome ou pelo cadastro ("UBS", "Escola", "Obra"…). */
export function tipoDe(nome: string, kind = ''): string {
  const n = nome.toLowerCase()
  const regras: [RegExp, string][] = [
    [/^ponto gps/, 'Ponto avulso'], [/\bupa\b/, 'UPA'], [/\bpam\b/, 'PAM'], [/\bubs\b|unidade b[aá]sica/, 'UBS'], [/\bcmei\b|creche/, 'CMEI'],
    [/quadra/, 'Quadra'], [/(?:^e\.?\s?m\.?)|escola/, 'Escola'], [/\bcras\b/, 'CRAS'], [/\bcreas\b/, 'CREAS'], [/centro pop/, 'Centro POP'],
    [/guarda|base comunit/, 'Base GM'], [/posto integrado/, 'Posto'], [/ecoponto/, 'Ecoponto'], [/corredor/, 'Corredor'],
    [/conten[cç][aã]o|paviment|drenagem|obra/, 'Obra'],
  ]
  for (const [r, t] of regras) if (r.test(n)) return t
  return kind || 'Local'
}

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const digitos = (s: string) => s.replace(/\D/g, '')
/** Busca sem acento por nome, endereço, código, região ou tipo; um CNPJ acha com ou sem pontos e barra. */
export function filtrar(locais: Local[], busca: string, regiao: string) {
  const q = sem(busca.trim()), d = digitos(busca)
  const acha = (l: Local) => sem(`${l.nome} ${l.endereco} ${l.codigo} ${l.regiao} ${l.tipo}`).includes(q) || (d.length >= 4 && digitos(l.codigo).includes(d))
  return locais.filter((l) => (!regiao || l.regiao === regiao || l.avulso) && (!q || acha(l)))
}
/** O nome do local como aparece nas telas: o ponto pelo GPS leva a sigla da pasta. */
export const nomeDoLocal = (l: Local, sigla: string) => (l.avulso && l.nome === 'Ponto avulso' ? `Ponto avulso · ${sigla}` : l.nome)

/** Os locais que pedem visita primeiro, com o motivo. */
export type Sugestao = { local: Local; motivo: string; tom: 'critico' | 'rascunho' | 'atencao' | 'novo' }
export function sugeridos(locais: Local[], hoje = new Date()): Sugestao[] {
  const dias = (iso: string) => Math.round((hoje.getTime() - new Date(iso.slice(0, 10) + 'T12:00:00').getTime()) / 86400000)
  const s: (Sugestao & { peso: number })[] = []
  for (const l of locais) {
    if (l.avulso) continue
    const ult = ultima(l)
    if (l.rascunho) s.push({ local: l, motivo: `Rascunho aberto, ${l.rascunho.feitos} de ${l.rascunho.total}`, tom: 'rascunho', peso: 400 })
    else if (ult?.nota === 'Péssimo') s.push({ local: l, motivo: `Péssimo ${dias(ult.data) <= 1 ? 'ontem' : `há ${dias(ult.data)} dias`}${reincidencia(l) > 1 ? ', reincidente' : ''}`, tom: 'critico', peso: 300 + reincidencia(l) })
    else if (!ult) s.push({ local: l, motivo: 'Nunca vistoriado', tom: 'novo', peso: 200 })
    else if (ult.nota === 'Regular') s.push({ local: l, motivo: `Regular há ${dias(ult.data)} dias`, tom: 'atencao', peso: 100 + dias(ult.data) })
    else if (dias(ult.data) > 30) s.push({ local: l, motivo: `Sem vistoria há ${dias(ult.data)} dias`, tom: 'atencao', peso: dias(ult.data) })
  }
  return s.sort((a, b) => b.peso - a.peso).map(({ peso: _p, ...x }) => x)
}
export const ultima = (l: Local): Visita | undefined => [...l.historico].sort((a, b) => b.data.localeCompare(a.data))[0]
/** Quantas vezes o local saiu Péssimo nos últimos 90 dias. */
export function reincidencia(l: Local, hoje = new Date()) {
  const limite = new Date(hoje.getTime() - 90 * 86400000).toISOString().slice(0, 10)
  return l.historico.filter((h) => h.nota === 'Péssimo' && h.data >= limite).length
}

// ---------------------------------------------------------------- demonstração (locais do escopo do dono)
type D = [codigo: string, regiao: string, cod: string, nome: string, endereco: string, horario: string, resp: string, lat: number, lng: number]
const DEMO_LOCAIS: Record<string, D[]> = {
  sms: [
    ['D01', 'Distrito I', 'CNES 2004518', 'PAM Salgadinho (Centro / Poço)', 'Av. da Paz, s/n, Poço', '07h às 19h', 'Direção Técnica PAM', -9.6618, -35.7253],
    ['D01B', 'Distrito I', 'CNES 2004593', 'UBS Dr. Roland Simon (Vergel)', 'Rua Cabo Reis, s/n, Vergel do Lago', '07h às 17h', 'Gerência UBS', -9.6745, -35.747],
    ['D02', 'Distrito II', 'CNES 2004623', 'UBS Osvaldo Brandão Vilela', 'Ponta da Terra', '07h às 17h', 'Gerência UBS', -9.66, -35.7125],
    ['D03', 'Distrito III', 'CNES 2004682', 'UBS Dr. José Araújo Silva (Jacintinho)', 'Rua Cleto Campelo, Jacintinho', '07h às 19h', 'Gerência UBS', -9.633, -35.72],
    ['D04', 'Distrito IV', 'CNES 2004712', 'UBS Durval Cortez (Prado)', 'Av. Siqueira Campos, Prado', '07h às 17h', 'Gerência UBS', -9.676, -35.739],
    ['D05', 'Distrito V', 'CNES 2004755', 'UBS Pitanguinha / Farol', 'Rua Cônego Machado, Farol', '07h às 17h', 'Gerência UBS', -9.64, -35.733],
    ['D06', 'Distrito VI', 'CNES 7519230', 'UPA Benedito Bentes (24h)', 'Av. Pratagy, s/n, Benedito Bentes', '24 horas', 'Coordenação UPA', -9.553, -35.727],
    ['D07', 'Distrito VII', 'CNES 2004836', 'UBS Ib Gatto Falcão (Tabuleiro)', 'Av. Durval de Góes Monteiro', '07h às 19h', 'Gerência UBS', -9.585, -35.752],
    ['D08', 'Distrito VIII', 'CNES 2004895', 'UBS Dr. Hamilton Falcão (Ipioca)', 'Rodovia AL-101 Norte, Ipioca', '07h às 17h', 'Gerência UBS', -9.53, -35.612],
  ],
  semed: [
    ['ED01', 'RA 7', 'INEP 2704511', 'E.M. Cícera Lucimar de Sena Santos', 'Clima Bom', '07h às 21h', 'Direção escolar', -9.588, -35.77],
    ['ED02', 'RA 1', 'INEP 2704120', 'E.M. Nosso Lar I (Ponta Grossa)', 'Ponta Grossa', '07h às 17h', 'Direção escolar', -9.669, -35.744],
    ['ED03', 'RA 3', 'INEP 2704236', 'E.M. Padre Pinho (Cruz das Almas)', 'Cruz das Almas', '07h às 17h', 'Direção escolar', -9.628, -35.703],
    ['ED04', 'RA 6', 'INEP 2704680', 'Gigantinho / CMEI Benedito Bentes I', 'Benedito Bentes', '07h às 17h', 'Coordenação CMEI', -9.556, -35.724],
    ['ED05', 'RA 8', 'INEP 2704795', 'E.M. Tradutor João Sampaio (Ipioca)', 'Ipioca', '07h às 17h', 'Direção escolar', -9.532, -35.615],
    ['ED06', 'RA 2', 'INEP 2704198', 'Quadra Escolar Vergel do Lago', 'Vergel do Lago', '07h às 18h', 'Coordenação de esporte', -9.673, -35.748],
  ],
  seminfra: [
    ['OB01', 'RA 3', 'OS-104', 'Contenção de Encosta, Grota do Cigano', 'Jacintinho', '07h às 17h', 'Eng. fiscal SEMINFRA', -9.635, -35.716],
    ['OB02', 'RA 6', 'OS-118', 'Pavimentação, Complexo Benedito Bentes', 'Benedito Bentes', '07h às 17h', 'Eng. fiscal SEMINFRA', -9.55, -35.73],
    ['OB03', 'RA 1', 'OS-122', 'Drenagem, Jaraguá / Pajuçara', 'Jaraguá', '07h às 17h', 'Eng. fiscal SEMINFRA', -9.668, -35.718],
    ['OB04', 'RA 7', 'OS-131', 'Drenagem Pluvial, Av. Durval de Góes', 'Tabuleiro', '07h às 17h', 'Eng. fiscal SEMINFRA', -9.59, -35.748],
  ],
  semdes: [
    ['AS01', 'RA 2', 'SUAS-01', 'CRAS Área Lagunar (Vergel / Prado)', 'Prado / Vergel', '08h às 16h', 'Coordenação CRAS', -9.674, -35.742],
    ['AS02', 'RA 6', 'SUAS-02', 'CRAS Benedito Bentes / PETI', 'Benedito Bentes', '08h às 16h', 'Coordenação CRAS', -9.554, -35.726],
    ['AS03', 'RA 1', 'SUAS-03', 'Centro POP Maceió (Jaraguá)', 'Jaraguá', '07h às 18h', 'Coordenação Centro POP', -9.669, -35.722],
    ['AS04', 'RA 5', 'SUAS-04', 'CREAS Regional Farol / Abrigo', 'Farol', '08h às 17h', 'Coordenação CREAS', -9.642, -35.734],
  ],
  semsc: [
    ['SG01', 'RA 1', 'GM-01', 'Base Guarda Municipal, Praça Deodoro', 'Centro', '24 horas', 'Inspetoria GM', -9.666, -35.736],
    ['SG02', 'RA 1', 'GM-02', 'Posto Integrado Orla Pajuçara', 'Av. Dr. Antônio Gouveia, Pajuçara', '24 horas', 'Inspetoria Orla', -9.667, -35.713],
    ['SG03', 'RA 6', 'GM-03', 'Base Comunitária Benedito Bentes', 'Benedito Bentes', '24 horas', 'Inspetoria Parte Alta', -9.552, -35.729],
  ],
  alurb: [
    ['AL01', 'RA 1', 'ECO-01', 'Ecoponto Pajuçara / Jaraguá', 'Pajuçara', '07h às 17h', 'Fiscalização ALURB', -9.665, -35.715],
    ['AL02', 'RA 7', 'ECO-02', 'Ecoponto Tabuleiro do Martins', 'Tabuleiro', '07h às 17h', 'Fiscalização ALURB', -9.587, -35.75],
    ['AL03', 'RA 3', 'COR-03', 'Corredor de Varrição, Jacintinho', 'Jacintinho', '06h às 18h', 'Fiscalização ALURB', -9.632, -35.719],
  ],
}
/** Visitas de exemplo, iguais às do Início (dias atrás), e uma reincidência na UBS do Vergel. */
const DEMO_HIST: Record<string, [Situacao, number, ModoId][]> = {
  D06: [['Bom', 6, 'vistoria']], D01: [['Regular', 3, 'vistoria']], D01B: [['Péssimo', 6, 'urgencia'], ['Péssimo', 41, 'vistoria']],
  D04: [['Bom', 52, 'vistoria']], ED03: [['Bom', 6, 'vistoria']], ED06: [['Regular', 5, 'vistoria']], ED02: [['Bom', 38, 'vistoria']],
  OB01: [['Bom', 4, 'fiscalizacao']], OB04: [['Regular', 6, 'fiscalizacao']], OB02: [['Bom', 33, 'fiscalizacao']],
  AS02: [['Bom', 3, 'vistoria']], SG02: [['Bom', 2, 'auditoria']], AL01: [['Bom', 1, 'vistoria']],
}
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function avulsoDa(p: Pasta): Local {
  return {
    id: `avulso-${p.orgao}`, nome: 'Ponto avulso', tipo: 'Ponto avulso', regiao: '', codigo: 'GPS', endereco: 'Onde você estiver agora', avulso: true,
    unidade: { id: -1, name: `Ponto avulso · ${p.sigla}`, district: '', kind: 'Ponto avulso', address: '', cnes: '', status: 'ativa' },
    referencia: null, historico: [],
  }
}

export function locaisDemo(p: Pasta): Local[] {
  const lista = (DEMO_LOCAIS[p.orgao] ?? []).map(([codigo, regiao, cod, nome, endereco, horario, responsavel, lat, lng], i): Local => ({
    id: codigo, nome, tipo: tipoDe(nome), regiao, codigo: cod, endereco, horario, responsavel,
    unidade: { id: 9000 + i, name: nome, district: regiao, kind: tipoDe(nome), address: `${endereco}, Maceió – AL`, cnes: cod, status: 'ativa' },
    referencia: { lat, lng },
    historico: (DEMO_HIST[codigo] ?? []).map(([nota, d, modo]) => ({ nota, data: diasAtras(d), modo })),
    ...(codigo === 'ED01' ? { rascunho: { feitos: 1, total: 5 } } : {}),
  }))
  return [avulsoDa(p), ...lista]
}

// ---------------------------------------------------------------- estabelecimentos da cidade (Vigilância Sanitária)
/*
 * Dono 11/12: a Vigilância fiscaliza qualquer estabelecimento da cidade, não só as unidades de saúde.
 * Na prévia, uma lista de exemplo (nomes e CNPJ inventados). Sem cadastro de estabelecimentos no banco, o app real
 * oferece o ponto pelo GPS e o cadastro na hora, pelo nome ou pelo CNPJ digitado na busca. Nada é gravado no banco.
 */
type E = [id: string, segmento: string, nome: string, cnpj: string, endereco: string, bairro: string, lat: number, lng: number, hist?: [Situacao, number, ModoId][]]
const SEGMENTO: Record<string, string> = { alimentos: 'Alimentação', farmacia: 'Drogaria', beleza: 'Beleza', saude: 'Serviço de saúde', outro: 'Estabelecimento' }
const ESTAB_DEMO: E[] = [
  ['VS01', 'alimentos', 'Restaurante Sabor da Pajuçara', '00.101.201/0001-01', 'Av. Dr. Antônio Gouveia, Pajuçara', 'Pajuçara', -9.6672, -35.7148, [['Regular', 20, 'visa-alimentos']]],
  ['VS02', 'alimentos', 'Lanchonete Ponto do Pastel', '00.101.202/0001-02', 'Rua do Comércio, Centro', 'Centro', -9.6655, -35.7362, [['Péssimo', 9, 'visa-alimentos'], ['Péssimo', 60, 'visa-alimentos']]],
  ['VS03', 'alimentos', 'Padaria Pão Nosso', '00.101.203/0001-03', 'Rua Cleto Campelo, Jacintinho', 'Jacintinho', -9.6322, -35.7195],
  ['VS04', 'alimentos', 'Quiosque Orla Ponta Verde', '00.101.204/0001-04', 'Av. Silvio Carlos Viana, Ponta Verde', 'Ponta Verde', -9.6638, -35.7012],
  ['VS05', 'farmacia', 'Drogaria Saúde Mais', '00.101.205/0001-05', 'Av. Durval de Góes Monteiro, Tabuleiro', 'Tabuleiro', -9.5861, -35.7505, [['Bom', 30, 'visa-farmacia']]],
  ['VS06', 'farmacia', 'Farmácia Bem Viver', '00.101.206/0001-06', 'Av. Fernandes Lima, Farol', 'Farol', -9.6402, -35.7321],
  ['VS07', 'beleza', 'Salão Bela Arte', '00.101.207/0001-07', 'Rua Eng. Mário de Gusmão, Jatiúca', 'Jatiúca', -9.6511, -35.7088],
  ['VS08', 'beleza', 'Barbearia Navalha de Ouro', '00.101.208/0001-08', 'Av. Pratagy, Benedito Bentes', 'Benedito Bentes', -9.5541, -35.7268, [['Regular', 12, 'visa-beleza']]],
  ['VS09', 'beleza', 'Studio de Unhas Lírio', '00.101.209/0001-09', 'Rua Jangadeiros Alagoanos, Pajuçara', 'Pajuçara', -9.6681, -35.7171],
  ['VS10', 'saude', 'Clínica Odontológica Sorriso', '00.101.210/0001-10', 'Av. Comendador Gustavo Paiva, Gruta', 'Gruta', -9.6266, -35.7329],
  ['VS11', 'saude', 'Laboratório Análise Certa', '00.101.211/0001-11', 'Av. Menino Marcelo, Serraria', 'Serraria', -9.5952, -35.7311],
  ['VS12', 'outro', 'Academia Força Total', '00.101.212/0001-12', 'Av. Álvaro Otacílio, Jatiúca', 'Jatiúca', -9.6458, -35.7033],
  ['VS13', 'outro', 'Pousada Mar Azul', '00.101.213/0001-13', 'Rua Prof. Sandoval Arroxelas, Ponta Verde', 'Ponta Verde', -9.6614, -35.7051],
  ['VS14', 'outro', 'Creche particular Pequeno Mundo', '00.101.214/0001-14', 'Rua São Domingos, Serraria', 'Serraria', -9.5978, -35.7282],
  ['VS15', 'outro', 'Mercadinho Família', '00.101.215/0001-15', 'Rua Cabo Reis, Vergel do Lago', 'Vergel do Lago', -9.6741, -35.7466],
]

function pontoLivre(p: Pasta, alvo: 'ponto' | 'estabelecimento'): Local {
  const a = avulsoDa(p)
  return alvo === 'ponto'
    ? { ...a, nome: 'Ponto avulso', endereco: 'Rua, quarteirão ou trecho onde você está' }
    : { ...a, nome: 'Ponto avulso', endereco: 'Estabelecimento sem cadastro: vale o GPS de agora' }
}

/** Um estabelecimento que não está na lista, cadastrado na hora pelo nome ou pelo CNPJ digitado na busca. */
export function novoEstabelecimento(texto: string, _p: Pasta): Local {
  const t = texto.trim(), cnpj = /^[\d./-]{11,}$/.test(t)
  const nome = cnpj ? `Estabelecimento CNPJ ${t}` : t
  return {
    id: `novo-${Date.now().toString(36)}`, nome, tipo: 'Cadastrado na hora', regiao: '', codigo: cnpj ? t : '', endereco: 'Onde você estiver agora', avulso: true,
    unidade: { id: -2, name: nome, district: '', kind: 'Estabelecimento', address: '', cnes: cnpj ? t : '', status: 'ativa' },
    referencia: null, historico: [],
  }
}

/** Os locais que a lista mostra para o tipo escolhido: unidades, ponto na rua primeiro, ou estabelecimentos do tipo. */
export function locaisDoModo(modo: ModoId | null, base: Locais, p: Pasta): Locais {
  const alvo = alvoDo(modo)
  if (alvo === 'unidade' || base.carregando) return base
  if (alvo === 'ponto') return { ...base, locais: base.locais.map((l) => (l.avulso ? pontoLivre(p, 'ponto') : l)) }
  const seg = modo ? roteiroDe(modo)?.segmento : undefined
  const lista = DEMO ? ESTAB_DEMO.filter((e) => !seg || e[1] === seg).map(([id, sg, nome, cnpj, endereco, bairro, lat, lng, hist], i): Local => ({
    id, nome, tipo: SEGMENTO[sg], regiao: bairro, codigo: cnpj, endereco,
    unidade: { id: 9500 + i, name: nome, district: bairro, kind: SEGMENTO[sg], address: `${endereco}, Maceió – AL`, cnes: cnpj, status: 'ativa' },
    referencia: { lat, lng },
    historico: (hist ?? []).map(([nota, d, m]) => ({ nota, data: diasAtras(d), modo: m })),
  })) : []
  return { locais: [pontoLivre(p, 'estabelecimento'), ...lista], regioes: regioesDe(lista), carregando: false, erro: '' }
}

// ---------------------------------------------------------------- dados de verdade (só leitura)
async function locaisReais(p: Pasta, uid?: string): Promise<Local[]> {
  const { vistorias, unidades } = await lerOrgao(p.orgao)
  const lista = unidades.map((u): Local => {
    const minhas = vistorias.filter((v) => v.unit_id === u.id)
    const rasc = minhas.find((v) => v.status !== 'completed' && v.owner === uid)
    return {
      id: String(u.id), nome: u.name, tipo: tipoDe(u.name, u.kind), regiao: u.district || '', codigo: u.cnes ? u.cnes : '', endereco: u.address || '',
      unidade: u, referencia: pontoDaUnidade(vistorias, u.id), anteriores: pontosDaUnidade(vistorias, u.id),
      historico: minhas.filter((v) => v.status === 'completed').flatMap((v) => { const n = notaDa(v); return n ? [{ data: v.inspected_on, nota: n }] : [] }),
      ...(rasc ? { rascunho: { feitos: rasc.rooms.filter((r) => r.situacao || (r.falas ?? []).length).length, total: rasc.rooms.length } } : {}),
    }
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return [avulsoDa(p), ...lista]
}

const regioesDe = (l: Local[]) => [...new Set(l.filter((x) => x.regiao).map((x) => x.regiao))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))

/** Locais da pasta, lidos uma vez ao entrar nela. */
export function useLocais(p: Pasta, uid?: string): Locais {
  const [st, setSt] = useState<Locais>(() => {
    if (!DEMO) return { locais: [], regioes: [], carregando: true, erro: '' }
    const l = locaisDemo(p)
    return { locais: l, regioes: regioesDe(l), carregando: false, erro: '' }
  })
  useEffect(() => {
    if (DEMO) return
    let vivo = true
    locaisReais(p, uid)
      .then((l) => { if (vivo) setSt({ locais: l, regioes: regioesDe(l), carregando: false, erro: '' }) })
      .catch((e: unknown) => { if (vivo) setSt((s) => ({ ...s, carregando: false, erro: String((e as Error)?.message ?? e) })) })
    return () => { vivo = false }
  }, [p.orgao, uid])
  return st
}
