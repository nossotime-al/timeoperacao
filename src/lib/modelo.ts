import { CFG } from '../config'

/** Escola (unidade). district = região (RA); cnes = código INEP. */
export type Unidade = {
  id: number; name: string; district: string; kind: string; address: string; cnes: string; status: string
  email?: string; fone?: string; referencia?: string; arquivada?: boolean; origem?: 'pdf' | 'lista' | 'manual' | 'semed' | 'cnes'
}
/** Foto. drive = endereço da foto na nuvem (Firebase Storage); lat/lng/tirada_em vêm do carimbo. */
export type Midia = { id: string; type: string; name: string; caption: string; path?: string; room?: string; item?: string; obs?: string; drive?: string; lat?: number; lng?: number; tirada_em?: string }
export type Ocorrencia = {
  id: string; check?: string; item: string; point: string; issue: string; action: string; priority: string
  reason: string; owner: string; due: string; media: Midia[]
}
/** Como está o ambiente. Regular ou Péssimo exigem descrição e pelo menos uma foto. */
export type Situacao = 'Bom' | 'Regular' | 'Péssimo'
export const SITUACOES: { s: Situacao; t: string; c: string }[] = [
  { s: 'Bom', t: '🟢 Bom', c: 'bom' }, { s: 'Regular', t: '🟡 Regular', c: 'regular' }, { s: 'Péssimo', t: '🔴 Péssimo', c: 'pessimo' },
]
/** checks/findings: só em vistorias do modelo antigo (checklist item a item). */
export type Ambiente = {
  id: string; name: string; situacao?: Situacao; descricao?: string; checks?: Record<string, string>; findings?: Ocorrencia[]
  /** Só quando Péssimo: categoria do problema e marca para o cruzamento de reincidência da Fase 3. */
  categoria_problema?: string; reincidencia_pendente?: boolean
  /** B3-02: vistoria nova = conversa do ambiente (áudios que viraram texto e textos escritos). */
  falas?: Fala[]
}
/** B3-02: um balão da conversa do ambiente. O áudio fica no aparelho (e na nuvem em inspecoes/{vid}/audios). */
export type Fala = { id: string; tipo: 'audio' | 'texto'; texto: string; em: string; dur?: number; url?: string }
/** Categorias do problema quando o ambiente está Péssimo (Manual v17.1). */
export const CATEGORIAS_PROBLEMA = ['Hidráulica', 'Elétrica', 'Estrutura / Telhado', 'Climatização', 'Mobiliário', 'Limpeza / Outros']
/** Observação (opcional): de um ambiente (room) ou geral da visita. Pode ter fotos; cada foto precisa de descrição. */
export type Observacao = { id: string; quem: string; texto: string; room?: string; falas?: Fala[] }
/** Observação com conteúdo (as vazias são ignoradas no relatório). */
export const obsComConteudo = (v: Vistoria, o: Observacao) => Boolean(o.texto.trim()) || (o.falas ?? []).length > 0 || (v.photos ?? []).some((m) => m.obs === o.id)
export type Vistoria = {
  id: string; unit_id: number; owner?: string; inspected_on: string; inspector: string
  status: 'draft' | 'completed'; rooms: Ambiente[]; photos?: Midia[]; observacoes?: Observacao[]; general_reason: string; general_by: string; updated_at?: string; created_at?: string
  summary?: ResumoCompacto
  /** salvo sem internet, ainda só neste celular */
  _na_fila?: boolean
  /** assinatura do responsável pela escola, feita na tela do celular (PNG em data URL) */
  assinatura?: { nome: string; png: string; em: string }
  /** B3-02 (dono 07/12): vistoria nova. O vistoriador fala, fotografa e escreve; a nota de cada ambiente é da IA. */
  modo_ia?: boolean
  /** B3-03 (dono 07/12): foto do local (câmera de trás) + GPS ao abrir a vistoria. distancia_m = até a unidade (referência das vistorias anteriores). */
  chegada?: { foto: Midia; lat: number; lng: number; precisao?: number; em: string; distancia_m?: number; fora?: boolean; endereco?: string; referencia?: 'vistorias' | 'endereco' }
  /** B3-02: quando a IA avaliou (as notas ficam em rooms[].situacao/descricao/categoria_problema). */
  ia?: { em: number; modelo?: string }
}
/** Resumo de poucos bytes que fica para sempre; o relatório completo antigo é apagado para o banco não encher. */
export type ResumoCompacto = { nivel: string; pontos: number; problemas: number; imediatas: number; principais: string[]; pdf?: string; pasta?: string }
/** Visita antiga já compactada: só data, quem fez e o resumo. */
export type VisitaAntiga = { id: string; unit_id: number; inspected_on: string; inspector: string; summary: Partial<ResumoCompacto> }
export type Papel = 'adm_operacao' | 'inspetor' | 'operador_chamados'
export type EscopoTela = 'inspecao' | 'chamados' | 'ambos'
export const PAPEIS: { p: Papel; t: string }[] = [
  { p: 'inspetor', t: 'Inspetor(a)' }, { p: 'adm_operacao', t: 'ADM do Time Operação' }, { p: 'operador_chamados', t: 'Operador(a) de chamados' },
]
/** Usuário do Time Operação. approved = ativo (conta liberada). */
export type Perfil = {
  id: string; email: string; name?: string; approved: boolean; role: Papel; escopo_tela: EscopoTela; unidade_id?: number | null
  ativo: boolean; criado_em?: number; convite?: string
  /** Módulos que a pessoa usa (pode ter 1, 2 ou os 3). Sem isto, vale o perfil antigo (role). */
  modulos?: Modulos
  /** Tela de inspeção (só a SEMED escolhe; os outros clientes usam sempre a nova). */
  tela_inspecao?: TelaInspecao
  /** B3-04: formulários das equipes liberados no Time ADM ({id: true}) */
  formularios?: Record<string, boolean>
}
/** Tela de inspeção que a pessoa vê: a nova, a antiga ou as duas (pode alternar). */
export type TelaInspecao = 'nova' | 'antiga' | 'ambas'
export const TELAS_INSPECAO: { t: TelaInspecao; nome: string; d: string }[] = [
  { t: 'nova', nome: 'Tela nova', d: 'visual novo, mesmos comandos' },
  { t: 'antiga', nome: 'Tela antiga', d: 'a tela de inspeção de hoje' },
  { t: 'ambas', nome: 'As duas', d: 'troca quando quiser' },
]
/** Órgão onde o ADM escolhe a tela de inspeção (pedido do dono em 30/11: só a SEMED ativa). */
export const ORGAO_ESCOLHE_TELA = 'semed-maceio'
/** Tela de inspeção efetiva: fora da SEMED, sempre a nova; na SEMED, a escolhida (sem escolha: ADM vê as duas, equipe fica na antiga). */
export function telaInspecaoDe(p: { role?: Papel; tela_inspecao?: TelaInspecao } | null | undefined, orgao: string): TelaInspecao {
  if (orgao !== ORGAO_ESCOLHE_TELA) return 'nova'
  if (p?.tela_inspecao) return p.tela_inspecao
  return p?.role === 'adm_operacao' ? 'ambas' : 'antiga'
}
/** As 3 permissões do Time Operação: Inspeção, Abrir chamado e Resolver chamados. */
export type Modulos = { inspecao?: boolean; abrir?: boolean; resolver?: boolean }
export const MODULOS: { m: keyof Modulos; ic: string; t: string; d: string }[] = [
  { m: 'inspecao', ic: '📝', t: 'Inspeção', d: 'faz as vistorias das escolas' },
  { m: 'abrir', ic: '🛠️', t: 'Abrir chamado', d: 'abre e acompanha os próprios chamados' },
  { m: 'resolver', ic: '✅', t: 'Resolver chamados', d: 'recebe e resolve os chamados' },
]
/** Módulos efetivos: ADM tem tudo; perfil antigo sem módulos usa o role. */
export function modulosDe(p: { role: Papel; escopo_tela?: EscopoTela; modulos?: Modulos } | null | undefined): Required<Modulos> {
  if (!p) return { inspecao: false, abrir: false, resolver: false }
  if (p.role === 'adm_operacao') return { inspecao: true, abrir: true, resolver: true }
  if (p.modulos) return { inspecao: Boolean(p.modulos.inspecao), abrir: Boolean(p.modulos.abrir), resolver: Boolean(p.modulos.resolver) }
  if (p.role === 'operador_chamados') return { inspecao: p.escopo_tela === 'ambos', abrir: true, resolver: p.escopo_tela !== 'inspecao' }
  return { inspecao: true, abrir: true, resolver: false }
}
/** Perfil antigo (role/escopo) que acompanha os módulos, para as regras antigas continuarem valendo. */
export function papelDosModulos(m: Modulos): { role: Papel; escopo_tela: EscopoTela } {
  return { role: m.resolver ? 'operador_chamados' : 'inspetor', escopo_tela: m.inspecao && (m.abrir || m.resolver) ? 'ambos' : m.inspecao ? 'inspecao' : 'chamados' }
}
export const nomeModulos = (m: Required<Modulos>) => MODULOS.filter((x) => m[x.m]).map((x) => x.t).join(' + ') || 'Nenhum módulo'

/** A base de escolas começa vazia (Manual v17.1). O ADM importa as escolas na aba Unidades / Escolas (Bloco 4). */
export const UNIDADES: Unidade[] = []

/** Link do Google Maps (abre o app no celular): nome da unidade + endereço, sem o CEP nem observações entre parênteses. */
export function linkMapa(u: Unidade) {
  const end = u.address.replace(/\([^)]*\)/g, '').replace(/,?\s*CEP:?\s*[\d.-]+/i, '').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()
  const q = end.toLowerCase().includes(CFG.cidade.toLowerCase()) ? end : `${end}, ${CFG.cidade} – ${CFG.uf}`
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(u.name + ', ' + q)
}

export const PRIORIDADES = ['Imediata', 'Prioritária', 'Programável']
export const RESPOSTAS = ['OK', 'Reparo', 'Substituição', 'Faltante', 'Não testado', 'Não se aplica']

export const CHECKLIST: Record<string, string[]> = {
  'Área externa': ['Calçada e rampa', 'Corrimãos', 'Fachada e cobertura', 'Muro e grades', 'Portões', 'Jardim e drenagem'],
  'Conservação': ['Paredes e pintura', 'Umidade, mofo e trincas', 'Teto e forro', 'Piso, rodapés e soleiras', 'Revestimentos'],
  'Portas e janelas': ['Folhas e batentes', 'Vidros e esquadrias', 'Dobradiças', 'Maçanetas e trincos', 'Fechaduras e chaves', 'Vedação e grades'],
  'Elétrica e climatização': ['Lâmpadas e luminárias', 'Interruptores', 'Tomadas e espelhos', 'Fiação visível', 'Luz de emergência', 'Ar-condicionado', 'Ventiladores, filtros e drenos'],
  'Hidráulica e sanitários': ['Torneiras e pias', 'Vasos e assentos', 'Descargas', 'Ralos, vazamentos e escoamento', 'Barras e acessórios', 'Insumos de higiene'],
  'Mobília e equipamentos': ['Carteiras e cadeiras', 'Mesas e armários', 'Quadro e equipamentos', 'Informática e rede'],
  'Uso e segurança': ['Passagem e acessibilidade', 'Sinalização e saída de emergência', 'Extintores', 'Limpeza e organização'],
}

export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Itens extras conforme o nome do ambiente. */
export function itensDoAmbiente(nome: string): string[] {
  const n = semAcento(nome)
  if (n.includes('cozinha') || n.includes('refeit')) return ['Fogão e gás', 'Geladeira e freezer', 'Pia e bancada', 'Despensa e validade dos alimentos', 'Telas nas janelas']
  if (n.includes('bibliot') || n.includes('leitura')) return ['Estantes e acervo', 'Iluminação para leitura']
  if (n.includes('quadra') || n.includes('patio')) return ['Piso da quadra', 'Traves e tabelas', 'Cobertura', 'Bebedouros']
  if (n.includes('eletric') || n.includes('hidraul') || n.includes('climatiz')) return ['Quadro de energia', 'Caixa d\'água e bomba', 'Ar-condicionado e ventiladores']
  // B3-01: ambientes da Infraestrutura
  if (n.includes('cobertura') || n.includes('telhado')) return ['Telhas e cumeeira', 'Calhas e rufos', 'Estrutura (madeira ou metal)', 'Infiltração no forro', 'Para-raios']
  if (n.includes('iluminac')) return ['Postes e braços', 'Luminárias e lâmpadas', 'Refletores', 'Pontos apagados', 'Fiação e quadro']
  if (n.includes('paviment')) return ['Buracos e afundamentos', 'Rachaduras', 'Sinalização no piso', 'Meio-fio', 'Lombadas e faixas']
  if (n.includes('drenag')) return ['Bocas de lobo', 'Galerias e grelhas', 'Canaletas', 'Pontos de alagamento', 'Entulho e lixo']
  if (n.includes('calcada')) return ['Piso e desníveis', 'Rampas', 'Piso tátil', 'Obstáculos na passagem']
  if (n.includes('acessib')) return ['Rampas e corrimãos', 'Banheiro acessível', 'Piso tátil e sinalização']
  return []
}

/* Que grupos e itens cada tipo de ambiente mostra. Ambiente criado com outro nome mostra a lista completa. */
const SO = (grupo: string, itens?: string[]) => [grupo, itens ?? CHECKLIST[grupo]] as const
const INTERNO_BASICO = [SO('Conservação'), SO('Portas e janelas'), SO('Elétrica e climatização')]
const PERFIS: [RegExp, (readonly [string, string[]])[]][] = [
  [/^fachada|^acesso|^area externa|^portao|^muro/, [SO('Área externa'), SO('Elétrica e climatização', ['Lâmpadas e luminárias', 'Fiação visível'])]],
  [/^sala de aula|^sala /, [...INTERNO_BASICO, SO('Mobília e equipamentos'), SO('Uso e segurança')]],
  [/^banheiro|^sanitario|^wc/, [SO('Conservação'), SO('Portas e janelas', ['Folhas e batentes', 'Maçanetas e trincos', 'Fechaduras e chaves']), SO('Elétrica e climatização', ['Lâmpadas e luminárias', 'Interruptores', 'Tomadas e espelhos']), SO('Hidráulica e sanitários'), SO('Uso e segurança', ['Passagem e acessibilidade', 'Limpeza e organização'])]],
  [/^cozinha|^refeitorio/, [...INTERNO_BASICO, SO('Hidráulica e sanitários', ['Torneiras e pias', 'Ralos, vazamentos e escoamento', 'Insumos de higiene']), SO('Uso e segurança', ['Extintores', 'Limpeza e organização'])]],
  [/^patio|^quadra/, [SO('Área externa', ['Fachada e cobertura', 'Muro e grades', 'Jardim e drenagem']), SO('Elétrica e climatização', ['Lâmpadas e luminárias', 'Fiação visível']), SO('Uso e segurança')]],
  [/^biblioteca|^sala de leitura/, [...INTERNO_BASICO, SO('Mobília e equipamentos', ['Mesas e armários', 'Informática e rede']), SO('Uso e segurança')]],
  [/^cobertura|^telhado/, [SO('Área externa', ['Fachada e cobertura', 'Jardim e drenagem']), SO('Conservação', ['Umidade, mofo e trincas', 'Teto e forro'])]],
  [/^parte eletrica|^iluminacao/, [SO('Elétrica e climatização', ['Lâmpadas e luminárias', 'Interruptores', 'Tomadas e espelhos', 'Fiação visível', 'Luz de emergência']), SO('Uso e segurança', ['Sinalização e saída de emergência', 'Extintores'])]],
  [/^pavimento|^drenagem/, [SO('Área externa', ['Calçada e rampa', 'Jardim e drenagem', 'Muro e grades']), SO('Uso e segurança', ['Passagem e acessibilidade', 'Limpeza e organização'])]],
  [/^calcada/, [SO('Área externa', ['Calçada e rampa', 'Corrimãos', 'Portões']), SO('Uso e segurança', ['Passagem e acessibilidade', 'Sinalização e saída de emergência'])]],
  [/^eletrica|^hidraulica|^climatizacao/, [SO('Elétrica e climatização'), SO('Hidráulica e sanitários', ['Torneiras e pias', 'Ralos, vazamentos e escoamento'])]],
  [/^acessibilidade/, [SO('Área externa', ['Calçada e rampa', 'Corrimãos', 'Portões']), SO('Uso e segurança', ['Passagem e acessibilidade', 'Sinalização e saída de emergência'])]],
  [/^secretaria|^diretoria|^sala dos professores|^coordenacao|^almoxarifado/, [...INTERNO_BASICO, SO('Mobília e equipamentos', ['Mesas e armários', 'Informática e rede']), SO('Uso e segurança')]],
]

/** Checklist do ambiente: só o que existe naquele lugar (+ itens específicos, como rede de frio na vacinação). */
export function checklistDoAmbiente(nome: string): Record<string, string[]> {
  const n = semAcento(nome).trim()
  const perfil = PERFIS.find(([re]) => re.test(n))
  const base: Record<string, string[]> = perfil ? Object.fromEntries(perfil[1].map(([g, i]) => [g, [...i]])) : { ...CHECKLIST }
  const extras = itensDoAmbiente(nome)
  return extras.length ? { ...base, 'Itens do ambiente': extras } : base
}

/** Ambientes de uma escola (Manual v17.1) e outros comuns na rede. */
export const AMBIENTES_SUGERIDOS = [
  'Fachada / Acesso', 'Sala de Aula 01', 'Banheiro Alunos', 'Banheiro Servidores', 'Cozinha / Refeitório', 'Pátio / Quadra',
  'Biblioteca / Sala de Leitura', 'Elétrica / Hidráulica / Climatização', 'Acessibilidade',
  'Secretaria', 'Diretoria', 'Sala dos Professores', 'Sala de Recursos (AEE)', 'Laboratório de Informática', 'Almoxarifado', 'Despensa', 'Lavanderia',
]

export const novoId = () => crypto.randomUUID()
export const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
export const dataBR = (iso: string) => iso.split('-').reverse().join('/')

export function maiorPrioridade(ocorrencias: Ocorrencia[]): string {
  return PRIORIDADES.find((p) => ocorrencias.some((o) => o.priority === p)) ?? ''
}

/** Fotos de um ambiente ou de uma observação. */
export const fotosDoAmbiente = (v: Vistoria, roomId: string) => (v.photos ?? []).filter((m) => m.room === roomId && !m.obs)
export const fotosDaObservacao = (v: Vistoria, obsId: string) => (v.photos ?? []).filter((m) => m.obs === obsId)
export const precisaFoto = (s?: string) => s === 'Regular' || s === 'Péssimo'
/** O que foi observado no ambiente: o comentário, ou as descrições das fotos quando não há comentário. */
export const descricaoDoAmbiente = (v: Vistoria, amb: Ambiente) =>
  amb.descricao?.trim() || fotosDoAmbiente(v, amb.id).map((m) => m.caption.trim()).filter(Boolean).join('; ')

export const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
export const LIMITE_BYTES = 50 * 1024 * 1024

/** B3-03: distância em metros entre dois pontos (fórmula de haversine). */
export function distanciaM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000, rad = (x: number) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}
/** B3-03: ponto de referência da unidade = média das chegadas (ou fotos com GPS) das vistorias anteriores. */
export function pontoDaUnidade(vistorias: Vistoria[], unitId: number): { lat: number; lng: number } | null {
  const pts: { lat: number; lng: number }[] = []
  for (const v of vistorias) {
    if (v.unit_id !== unitId) continue
    if (v.chegada && !v.chegada.fora) pts.push(v.chegada)
    else for (const m of v.photos ?? []) if (m.lat != null && m.lng != null && isFinite(m.lat) && isFinite(m.lng) && !(m.lat === 0 && m.lng === 0)) pts.push({ lat: m.lat, lng: m.lng })
  }
  if (!pts.length) return null
  return { lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length }
}
export const LIMITE_CHEGADA_M = 300
