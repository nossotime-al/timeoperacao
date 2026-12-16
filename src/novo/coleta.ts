import { CATEGORIAS_PROBLEMA, type Situacao } from '../lib/modelo'
import type { Anterior } from './comparar'
import type { ModoId } from './locais'
import { roteiroDe, type CampoFicha } from './roteiros'
export type { CampoFicha } from './roteiros'

/*
 * Etapa 3 do rascunho (dono 11/12): a coleta por ambiente, em cada tipo de visita.
 * Mesmas regras do app de hoje (Conversa.tsx e Formulario.tsx, B3-02 do dono 07/12):
 *  - cada ambiente recebe fala (só grava; a IA escreve o texto), fotos com carimbo e textos;
 *  - para fechar um ambiente basta 1 áudio ou 1 foto;
 *  - quem dá Bom, Regular ou Péssimo é a IA, e a nota dela é a que vale;
 *  - Péssimo leva a categoria do problema (para cruzar reincidência).
 * Do escopo do dono (só a função e a ordem): conferência Sim / Não / Não se aplica por tipo de visita,
 * a ficha técnica de obra, auditoria e urgência, e o pedido de apoio a outra secretaria.
 * Fica neste aparelho (localStorage + fotos e áudios no IndexedDB, como as fotos de hoje) e, fora da prévia,
 * vai também para o banco como inspeção, do mesmo jeito do app de hoje (veja nuvem.ts).
 */
export type Resposta = 'Sim' | 'Não' | 'Não se aplica'
export const RESPOSTAS: Resposta[] = ['Sim', 'Não', 'Não se aplica']

export type Registro = {
  id: string; tipo: 'audio' | 'texto'; texto: string; em: string; dur?: number; quem?: string
  /** só na prévia: o que a IA "ouviu" no áudio de exemplo (aparece depois da nota) */
  ouvido?: string; exemplo?: boolean
}
export type Arquivo = {
  id: string; nome: string; tipo: string; em: string; lat?: number; lng?: number
  galeria?: boolean; endereco?: string | null; doc?: boolean
  /** endereço na nuvem, quando a foto ou o PDF já subiu */
  url?: string
}
/** certeza: só a nota simulada da prévia tem; a IA do servidor não dá esse número. */
export type NotaIA = { situacao: Situacao; descricao: string; categoria?: string; certeza?: number }
/** qualquer: na vistoria em branco sem foto e sem fala, o assunto fecha com qualquer registro (texto ou anexo) */
export type AmbienteC = { id: string; nome: string; registros: Registro[]; arquivos: Arquivo[]; feito?: boolean; ia?: NotaIA; extra?: boolean; qualquer?: boolean }
/** As ferramentas que a vistoria em branco liga: câmera com carimbo, fala, texto e anexos. */
export type Ferramenta = 'foto' | 'fala' | 'texto' | 'anexo'
export const FERRAMENTAS: { id: Ferramenta; nome: string; desc: string }[] = [
  { id: 'foto', nome: 'Câmera', desc: 'Foto com data, hora, endereço e GPS' },
  { id: 'fala', nome: 'Fala', desc: 'Grava a voz; vira texto e entra na avaliação' },
  { id: 'texto', nome: 'Texto', desc: 'Escreve e diz quem relatou' },
  { id: 'anexo', nome: 'Anexos', desc: 'Foto da galeria ou PDF' },
]
export const TODAS: Ferramenta[] = ['foto', 'fala', 'texto', 'anexo']
/** O que o vistoriador montou na hora (vistoria em branco). */
export type Montagem = { titulo: string; ferramentas: Ferramenta[]; perguntas: Pergunta[]; pronta: boolean }
/** Prioridade do pedido de apoio: urgente sobe para o topo do painel de quem recebe. */
export type Prioridade = 'normal' | 'alta' | 'urgente'
export const PRIORIDADES: { id: Prioridade; nome: string; desc: string }[] = [
  { id: 'normal', nome: 'Normal', desc: 'Entra na fila da secretaria' },
  { id: 'alta', nome: 'Alta', desc: 'Atender nesta semana' },
  { id: 'urgente', nome: 'Urgente', desc: 'Risco agora; vai ao topo do painel' },
]
/**
 * Pedido de apoio a outra secretaria (escopo: "Acionar Parceira"; melhorias T4 e T6).
 * Acima do escopo: tipo de demanda pronto, prioridade, prova junto (fotos com carimbo, áudio e ponto no mapa),
 * pessoa marcada e o acompanhamento (registrado, recebido, resolvido) dentro da própria vistoria e no relatório.
 */
export type Apoio = {
  id: string; para: string; texto: string; em: string; onde?: string
  tipo?: string; prioridade?: Prioridade; pessoa?: string
  /** quem vai receber, escolhida na lista da secretaria de destino (id da pessoa no Nosso Time), e o nome da secretaria */
  pessoaId?: string; destinoNome?: string
  fotos?: string[]; audio?: { id: string; dur: number }; ponto?: { lat: number; lng: number; origem: 'aparelho' | 'chegada' | 'cadastro' }
  recebido?: string; resolvido?: string; resolvidoPor?: string
  /** a secretaria de destino no banco (id do órgão) e quando o pedido chegou lá (pedidos.ts) */
  destino?: string; enviado?: string
  /** resposta de lá: quem recebeu, recusa com a justificativa e o Chamado fechado no Nosso Time */
  recebidoPor?: string; recusado?: string; motivo?: string; resolvidoLa?: string
}
export type NovoApoio = Omit<Apoio, 'id' | 'em' | 'recebido' | 'resolvido' | 'resolvidoPor' | 'enviado' | 'recebidoPor' | 'recusado' | 'motivo' | 'resolvidoLa'>
export type EstadoApoio = 'Registrado' | 'Recebido' | 'Resolvido' | 'Recusado'
export const estadoApoio = (a: Apoio): EstadoApoio => (a.resolvido ? 'Resolvido' : a.recusado ? 'Recusado' : a.recebido ? 'Recebido' : 'Registrado')
export type ChegadaResumo = { em: string; lat: number; lng: number; fora?: boolean; distancia_m?: number }
export type ColetaDados = {
  versao: 1; orgao: string; localId: string; localNome: string; modo: ModoId; iniciada: string; salva: string
  ambientes: AmbienteC[]; ativo: number; conferencia: Record<string, Resposta>; ficha: Record<string, string | number>
  apoios: Apoio[]; chegada?: ChegadaResumo; iaEm?: string; iaModelo?: string; montagem?: Montagem
  /** etapa 4: assinatura do responsável (opcional), quando a visita foi concluída e cada vez que o documento foi baixado */
  assinatura?: { nome: string; cargo: string; png: string; em: string }; concluida?: string
  extracoes?: { por: string; email: string; em: string; codigo: string }[]
  /** a visita no banco: o id da inspeção e se já foi gravada concluída */
  nuvem?: { vid: string; estado: 'rascunho' | 'concluida'; em: string }
  /** Vigilância Sanitária: a notificação do formulário oficial, feita na visita (Notificacao.tsx) */
  notificacao?: Notificacao
  /** Sugestão 30: a última visita concluída do local, guardada uma vez (null = procurou e não há). */
  anterior?: Anterior | null
}

// ---------------------------------------------------------------- notificação da Vigilância Sanitária (formulário oficial)
/** Assinatura feita no aparelho pela própria pessoa (o app só dá o espaço; ninguém assina por outro). */
export type AssinaturaNotif = { nome: string; png: string; em: string; doc?: string }
export type Notificacao = {
  numero: string
  /** dados do notificado (1 a 3 do formulário) */
  campos: Record<string, string>
  /** dia e hora da fiscalização (ISO, no fuso de Maceió na tela) */
  quando: string
  legislacao: string; motivo: string; senhoria: string; prazo: string; localCiencia: string
  anexos: Arquivo[]
  notificado?: AssinaturaNotif; tecnico?: AssinaturaNotif
  /** o notificado se recusou a assinar: o técnico registra, com a hora */
  recusa?: string
  criada: string; mudada: string
  /** cada PDF baixado: quem e quando */
  baixados?: { por: string; em: string }[]
}
export const ehVisa = (modo: ModoId) => modo === 'sanitaria' || String(modo).startsWith('visa-')

// ---------------------------------------------------------------- conferência e ficha de cada tipo de visita
export type Pergunta = { id: string; t: string }
export function conferenciaDo(modo: ModoId): Pergunta[] {
  if (modo === 'fiscalizacao') return [
    { id: 'placa', t: 'A placa oficial da obra está visível e legível?' },
    { id: 'isolamento', t: 'O canteiro está isolado e sinalizado?' },
    { id: 'diario', t: 'O diário de obra está atualizado no local?' },
  ]
  if (modo === 'auditoria') return [
    { id: 'escala', t: 'A escala confere com a equipe presente?' },
    { id: 'estoque', t: 'O estoque bate com o controle, sem divergência?' },
    { id: 'protocolos', t: 'Os protocolos de atendimento estão afixados?' },
  ]
  if (modo === 'urgencia') return [
    { id: 'isolada', t: 'A área está isolada para proteger servidores e cidadãos?' },
  ]
  // itens que os roteiros da Anvisa tratam como críticos numa unidade de saúde
  if (modo === 'sanitaria') return [
    { id: 'licenca', t: 'A licença sanitária está válida e à vista?' },
    { id: 'rt', t: 'Há responsável técnico identificado, com substituto?' },
    { id: 'frio', t: 'A temperatura da geladeira de vacinas está registrada e entre 2 °C e 8 °C?' },
    { id: 'validade', t: 'Medicamentos e insumos estão na validade, longe de calor e umidade?' },
    { id: 'pgrss', t: 'Os resíduos são separados por tipo, com plano (PGRSS) e coleta contratada?' },
    { id: 'agua', t: 'Limpeza do reservatório de água e controle de pragas têm comprovante em dia?' },
  ]
  if (modo === 'livre') return []
  const r = roteiroDe(modo)
  if (r) return r.conferencia
  return [
    { id: 'equipe', t: 'Equipe e atendimento funcionando normalmente?' },
    { id: 'ambiente', t: 'Climatização, iluminação e limpeza adequadas?' },
    { id: 'estrutura', t: 'Acessibilidade e estrutura sem risco?' },
  ]
}

export function fichaDo(modo: ModoId): { titulo: string; campos: CampoFicha[] } | null {
  if (modo === 'fiscalizacao') return {
    titulo: 'Medição da obra',
    campos: [
      { id: 'avanco', rotulo: 'Avanço físico executado', tipo: 'escala', sufixo: '%' },
      { id: 'contrato', rotulo: 'Contrato, ordem de serviço ou empresa', tipo: 'texto', dica: 'Ex.: OS 114/2026 · Construtora Litoral' },
      { id: 'placa', rotulo: 'Placa da obra', tipo: 'opcoes', opcoes: ['Instalada', 'Ausente'], ruim: ['Ausente'] },
      { id: 'art', rotulo: 'ART / RRT', tipo: 'opcoes', opcoes: ['Ativa', 'Pendente'], ruim: ['Pendente'] },
    ],
  }
  if (modo === 'auditoria') return {
    titulo: 'Matriz da auditoria',
    campos: [
      { id: 'processo', rotulo: 'Processo, lote ou livro de ponto conferido', tipo: 'texto', dica: 'Ex.: livro de ponto de novembro' },
      { id: 'resultado', rotulo: 'Saldo entre o papel e o físico', tipo: 'opcoes', opcoes: ['Conforme', 'Divergência leve', 'Inconsistência grave'], ruim: ['Divergência leve', 'Inconsistência grave'] },
    ],
  }
  if (modo === 'sanitaria') return {
    titulo: 'Termo da inspeção',
    campos: [
      { id: 'resultado', rotulo: 'Resultado da inspeção', tipo: 'opcoes', opcoes: ['Satisfatória', 'Com exigências', 'Insatisfatória'], ruim: ['Com exigências', 'Insatisfatória'] },
      { id: 'medida', rotulo: 'Medida aplicada', tipo: 'opcoes', opcoes: ['Nenhuma', 'Orientação', 'Notificação com prazo', 'Auto de infração', 'Interdição'], ruim: ['Auto de infração', 'Interdição'] },
      { id: 'prazo', rotulo: 'Prazo para corrigir', tipo: 'texto', dica: 'Ex.: 30 dias para a sala de vacina' },
      { id: 'termo', rotulo: 'Número do termo ou auto', tipo: 'texto', dica: 'Ex.: Termo 052/2026' },
    ],
  }
  if (modo === 'urgencia') return {
    titulo: 'Gravidade e contenção',
    campos: [
      { id: 'risco', rotulo: 'Tipo de risco', tipo: 'opcoes', opcoes: ['Elétrico ou hidráulico', 'Estrutural', 'Desabastecimento', 'Interdição'] },
      { id: 'impacto', rotulo: 'Impacto no atendimento ao cidadão', tipo: 'opcoes', opcoes: ['Sem parada', 'Parcial', 'Total'], ruim: ['Parcial', 'Total'] },
    ],
  }
  return roteiroDe(modo)?.ficha ?? null
}

/** Quem relatou (o app de hoje tem a lista da escola; aqui ela muda com o tipo de visita e a secretaria). */
export function quemDo(modo: ModoId, sigla: string): string[] {
  if (modo === 'fiscalizacao') return ['Fiscal da obra', 'Engenheiro(a) da empresa', 'Encarregado(a)', 'Morador(a)']
  if (modo === 'auditoria') return ['Gestor(a) do local', 'Almoxarife', 'Servidor(a)', 'Usuário(a)']
  if (modo === 'urgencia') return ['Responsável do local', 'Defesa Civil', 'Cidadão(ã)', 'Servidor(a)']
  if (modo === 'sanitaria') return ['Responsável técnico', 'Coordenação', 'Enfermagem', 'Farmácia']
  const r = roteiroDe(modo)
  if (r) return r.quem
  if (sigla === 'SEMED') return ['Diretor(a)', 'Professor(a)', 'Merendeira', 'Vigilante']
  if (sigla === 'SMS') return ['Coordenação', 'Enfermagem', 'Recepção', 'Paciente']
  return ['Responsável do local', 'Servidor(a)', 'Cidadão(ã)', 'Vigilante']
}

/** Para quem pedir apoio e as demandas prontas de cada uma (o vistoriador também escreve a sua). */
export const PARCEIRAS: { sigla: string; faz: string; tipos: string[] }[] = [
  { sigla: 'SEMINFRA', faz: 'Obras, drenagem e tapa-buraco', tipos: ['Tapa-buraco', 'Bueiro ou drenagem entupida', 'Calçada quebrada', 'Reparo no prédio'] },
  { sigla: 'ALURB', faz: 'Limpeza, poda e entulho', tipos: ['Poda de árvore', 'Retirada de entulho', 'Limpeza de terreno', 'Coleta de lixo atrasada'] },
  { sigla: 'SEMSC', faz: 'Segurança e guarda municipal', tipos: ['Ronda da guarda', 'Vandalismo ou furto', 'Ocupação irregular'] },
  { sigla: 'Defesa Civil', faz: 'Risco estrutural e interdição', tipos: ['Rachadura na estrutura', 'Risco de desabamento', 'Área alagada'] },
  { sigla: 'Iluminação', faz: 'Postes e iluminação pública', tipos: ['Poste apagado', 'Fiação exposta', 'Luminária quebrada'] },
  { sigla: 'SMS', faz: 'Saúde e vigilância sanitária', tipos: ['Foco do mosquito', 'Animal peçonhento', 'Vigilância sanitária'] },
  { sigla: 'SEMDES', faz: 'Assistência social', tipos: ['Pessoa em situação de rua', 'Criança ou idoso em risco', 'Família sem atendimento'] },
]

// ---------------------------------------------------------------- regras
/** Regra de hoje: o ambiente fecha com 1 áudio ou 1 foto. */
export const prontoAmb = (a: AmbienteC) => a.qualquer ? a.registros.length + a.arquivos.length > 0 : a.registros.some((r) => r.tipo === 'audio') || a.arquivos.some((x) => !x.doc)
export const contar = (a: AmbienteC) => ({
  fotos: a.arquivos.filter((x) => !x.doc).length,
  docs: a.arquivos.filter((x) => x.doc).length,
  audios: a.registros.filter((r) => r.tipo === 'audio').length,
  textos: a.registros.filter((r) => r.tipo === 'texto').length,
})
/** Nome repetido vira "Sala 02", "Sala 03" (igual ao app de hoje). */
export function nomeLivre(nome: string, existentes: string[]): string {
  const final = nome.trim().replace(/\s+/g, ' ')
  if (!existentes.includes(final)) return final
  const base = final.replace(/\s*\d+$/, '')
  const n = existentes.filter((r) => r.replace(/\s*\d+$/, '') === base).length + 1
  return `${base} ${String(n).padStart(2, '0')}`
}
export const chaveDe = (orgao: string, localId: string) => `nv-coleta:${orgao}:${localId}`

// ---------------------------------------------------------------- guardar no aparelho
export function lerColeta(chave: string): ColetaDados | null {
  try {
    const j = JSON.parse(localStorage.getItem(chave) || 'null') as ColetaDados | null
    return j?.versao === 1 && Array.isArray(j.ambientes) ? j : null
  } catch { return null }
}
export function gravarColeta(chave: string, d: ColetaDados) {
  try { localStorage.setItem(chave, JSON.stringify(d)); return true } catch { return false }
}
export function apagarColeta(chave: string) { try { localStorage.removeItem(chave) } catch { /* sem armazenamento */ } }

// ---------------------------------------------------------------- nota do time, só na prévia
/*
 * Na prévia nada chama a IA de verdade (nem o Gemini do app de hoje): a nota é simulada a partir do que foi
 * dito e escrito, das respostas da conferência e da ficha. No app ligado, este passo chama avaliarComIA (lib/iaVistoria),
 * que hoje dá a nota de todos os ambientes numa vez só, quando a pessoa pede (rascunho não gasta crédito).
 */
const PESSIMO = /infiltra|desab|risco|expost|fissur|vazament|alag|rachad|interdi|inconsist|não isolad|nao isolad|queda|curto|sem isolamento|larvas|foco confirmad|trancad|chorume|não entra|sozinho|rejeitar|negado|queimando|céu aberto/i
const REGULAR = /desgast|queimad|parad|quebrad|falt|diverg|sujo|sujeira|atras|pend[eê]n|manuten|razo[aá]vel|vencid|mofo|rasgad|apagad|sem tela|acaband|ajuste|vazio|glosa|sem o |sem luva|água parada|sem caçamba|não mostrou/i
const CATEGORIA: [RegExp, string][] = [
  [/infiltra|telhado|forro|rachad|fissur|desab|estrutur|viga/i, 'Estrutura / Telhado'],
  [/vazament|água|agua|esgoto|alag|hidr/i, 'Hidráulica'],
  [/fia[çc][aã]o|tomada|el[eé]tric|curto|l[aâ]mpada|quadro/i, 'Elétrica'],
  [/ar-condicionado|ventilador|calor|climatiza/i, 'Climatização'],
  [/cadeira|mesa|porta|arm[aá]rio|carteira|mobili/i, 'Mobiliário'],
]
const primeira = (t: string) => (t.split(/(?<=[.!?])\s/)[0] ?? t).trim()

export function notaSimulada(a: AmbienteC, ruins: number): NotaIA {
  const texto = a.registros.map((r) => r.ouvido || r.texto).filter(Boolean).join(' ')
  const { fotos } = contar(a)
  if (!texto.trim()) {
    return {
      situacao: ruins >= 2 ? 'Regular' : 'Bom',
      descricao: fotos ? `Pelas ${fotos === 1 ? 'foto' : `${fotos} fotos`}, sem problema aparente.` : 'Sem relato neste ambiente.',
      certeza: fotos ? 0.71 : 0.5,
    }
  }
  const situacao: Situacao = PESSIMO.test(texto) ? 'Péssimo' : REGULAR.test(texto) || ruins >= 2 ? 'Regular' : 'Bom'
  const categoria = situacao === 'Péssimo' ? (CATEGORIA.find(([r]) => r.test(texto))?.[1] ?? CATEGORIAS_PROBLEMA.at(-1)) : undefined
  return { situacao, descricao: primeira(texto), categoria, certeza: Math.min(0.97, 0.78 + fotos * 0.05 + (texto.length > 60 ? 0.06 : 0)) }
}
/** Quantas respostas da visita pesam contra (conferência "Não" e opções ruins da ficha). */
export function pesosContra(modo: ModoId, conferencia: Record<string, Resposta>, ficha: Record<string, string | number>): number {
  const nao = Object.values(conferencia).filter((r) => r === 'Não').length
  const f = fichaDo(modo)
  const ruins = f ? f.campos.filter((c) => c.tipo === 'opcoes' && c.ruim?.includes(String(ficha[c.id] ?? ''))).length : 0
  return nao + ruins
}

// ---------------------------------------------------------------- falas de exemplo, só na prévia
const FALAS: Partial<Record<ModoId, string[]>> = {
  vistoria: [
    'Ambiente limpo e organizado, iluminação e ventilação funcionando. Sem problema aparente.',
    'Pintura desgastada e duas lâmpadas queimadas. Funciona, mas precisa de manutenção.',
    'Infiltração forte no teto, com água escorrendo pela parede e risco de queda do forro.',
    'Ventilador parado e três cadeiras quebradas no canto. Limpeza razoável.',
    'Tudo em ordem. Equipe presente e atendimento fluindo normalmente.',
  ],
  fiscalizacao: [
    'Placa da obra visível e canteiro isolado com tela. Equipe de seis pessoas trabalhando.',
    'Fissuras aparentes na viga do bloco B. Precisa de laudo antes de continuar.',
    'Drenagem executada em parte, com bocas de lobo ainda sem grelha. Serviço atrasado.',
    'Acabamento conforme o projeto, sem pendência na frente visitada.',
  ],
  auditoria: [
    'Escala confere com a equipe presente. Livro de ponto em dia.',
    'Estoque com divergência de doze caixas entre a planilha e o físico.',
    'Metas do contrato com o relatório mensal atrasado desde outubro.',
  ],
  urgencia: [
    'Fiação exposta perto da entrada, a área ainda não está isolada.',
    'Equipe isolou o acesso com fita e cones. Aguardando a concessionária.',
  ],
  sanitaria: [
    'Licença sanitária afixada na recepção, válida até março. Responsável técnico presente.',
    'Geladeira de vacinas a 6 graus, com o mapa de temperatura preenchido de manhã e à tarde.',
    'Medicamentos vencidos misturados com o estoque bom na prateleira de cima. Precisa separar hoje.',
    'Lixo infectante no mesmo saco do lixo comum e caixa de perfurocortante passando do limite.',
    'Sem comprovante da limpeza da caixa d água desde o ano passado. Parede com mofo atrás da pia.',
  ],
  livre: [
    'Tudo em ordem neste ponto, sem problema aparente.',
    'Precisa de manutenção: peça solta e pintura gasta, mas funcionando.',
    'Problema sério: vazamento ativo e risco para quem passa por aqui.',
  ],
}
export function falaExemplo(modo: ModoId, nomeAmb: string, i: number): string {
  const lista = FALAS[modo] ?? roteiroDe(modo)?.falas ?? FALAS.livre!
  let h = i
  for (const c of nomeAmb) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return lista[h % lista.length]
}
