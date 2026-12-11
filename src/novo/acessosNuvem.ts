import { get, ref, serverTimestamp, update } from 'firebase/database'
import { redefinirSenha } from '../lib/acesso'
import { auth, db, limpo, resumo } from '../lib/firebase'
import { comTempo } from '../lib/offline'

/*
 * Acessos ligados ao banco, do mesmo jeito do app de hoje (lib/acesso e lib/armazenamento), em cada secretaria que o ADM cuida:
 *  - pessoas: orgaos/{secretaria}/usuarios/{uid} (papel, ativo e, agora, os tipos de visita liberados em "vistorias");
 *  - convites: orgaos/{secretaria}/convites/{hash do código}; um convite para várias secretarias grava o mesmo código em cada uma,
 *    e quem aceita entra em todas de uma vez (lib/acesso.aceitarConvite);
 *  - lixeira: orgaos/{secretaria}/lixeira (30 dias), como hoje.
 * Nada de escolas, unidades ou vistorias muda aqui.
 */
export type Perfil = 'equipe' | 'adm'
export type Acesso = Record<string, string[]>
export type PessoaN = { id: string; nome: string; email: string; perfil: Perfil; acesso: Acesso; ativo: boolean; desde: string; orgaos: string[] }
export type ConviteN = { id: string; nome: string; perfil: Perfil; horas: 48 | 72; acesso: Acesso; criado: number; expira: number; estado: 'aberto' | 'usado' | 'vencido' | 'revogado'; por?: string; orgaos: string[] }
export type LixoN = { id: string; t: string; tipo: string; dias: number; orgao: string; dados: unknown }

type UsuarioDb = { nome?: string; email?: string; role?: string; ativo?: boolean; criado_em?: number; modulos?: { inspecao?: boolean }; vistorias?: Record<string, boolean> }
type ConviteDb = { role?: string; criado_em: number; expira_em: number; usado?: boolean; revogado?: boolean; usado_por?: string; nome_sugerido?: string; vistorias?: Record<string, boolean>; modulos?: { inspecao?: boolean } }
const H = 3600e3
const ler = <T,>(c: string) => comTempo(get(ref(db, c)), 15000).then((s) => (s.val() ?? null) as T | null)
const mes = (ms?: number) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '').replace(' de ', ' ') : '')
/** Nome de cada secretaria como está no banco (config/nome): é o que o app lê para montar a sigla. */
async function nomesDoBanco(orgaos: string[], alt: Record<string, string>) {
  const l = await Promise.all(orgaos.map(async (o) => [o, (await ler<string>(`orgaos/${o}/config/nome`).catch(() => null)) || alt[o] || o] as const))
  return Object.fromEntries(l) as Record<string, string>
}
const lista = (m?: Record<string, boolean>) => (m ? Object.keys(m).filter((k) => m[k]) : null)

/** Tudo o que a tela de Acessos mostra, das secretarias em que quem abre é ADM. todosTipos dá a lista completa de cada uma. */
export async function lerAcessos(orgaos: string[], todosTipos: (orgao: string) => string[]): Promise<{ pessoas: PessoaN[]; convites: ConviteN[]; lixeira: LixoN[] }> {
  const pessoas = new Map<string, PessoaN>()
  const convites = new Map<string, ConviteN>()
  const lixeira: LixoN[] = []
  const nomes = new Map<string, string>()
  await Promise.all(orgaos.map(async (o) => {
    const [us, cs, lx] = await Promise.all([
      ler<Record<string, UsuarioDb>>(`orgaos/${o}/usuarios`).catch(() => null),
      ler<Record<string, ConviteDb>>(`orgaos/${o}/convites`).catch(() => null),
      ler<Record<string, { tipo: string; titulo: string; excluido_em: number; dados: unknown }>>(`orgaos/${o}/lixeira`).catch(() => null),
    ])
    for (const [id, u] of Object.entries(us ?? {})) {
      nomes.set(id, u.nome || u.email || '')
      const p = pessoas.get(id) ?? { id, nome: u.nome || u.email || 'Sem nome', email: u.email || '', perfil: 'equipe' as Perfil, acesso: {}, ativo: false, desde: mes(u.criado_em), orgaos: [] }
      p.orgaos.push(o)
      if (u.role === 'adm_operacao') p.perfil = 'adm'
      if (u.ativo === true) {
        p.ativo = true
        if (u.modulos?.inspecao !== false || u.role === 'adm_operacao') p.acesso[o] = lista(u.vistorias) ?? todosTipos(o)
      }
      pessoas.set(id, p)
    }
    for (const [hash, c] of Object.entries(cs ?? {})) {
      const x = convites.get(hash) ?? {
        id: hash, nome: c.nome_sugerido || '', perfil: (c.role === 'adm_operacao' ? 'adm' : 'equipe') as Perfil,
        horas: (Math.round((c.expira_em - c.criado_em) / H) >= 60 ? 72 : 48) as 48 | 72, acesso: {}, criado: c.criado_em, expira: c.expira_em,
        estado: (c.revogado ? 'revogado' : c.usado ? 'usado' : c.expira_em <= Date.now() ? 'vencido' : 'aberto') as ConviteN['estado'], por: c.usado_por, orgaos: [],
      }
      x.orgaos.push(o)
      x.acesso[o] = lista(c.vistorias) ?? todosTipos(o)
      convites.set(hash, x)
    }
    for (const [id, x] of Object.entries(lx ?? {})) {
      const dias = 30 - Math.floor((Date.now() - x.excluido_em) / 864e5)
      if (dias > 0) lixeira.push({ id, t: x.titulo, tipo: x.tipo === 'convite' ? 'Convite' : x.tipo === 'unidade' ? 'Unidade' : 'Vistoria', dias, orgao: o, dados: x.dados })
    }
  }))
  for (const c of convites.values()) if (c.por) c.por = nomes.get(c.por) || c.por
  return {
    pessoas: [...pessoas.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    convites: [...convites.values()].sort((a, b) => b.criado - a.criado),
    lixeira: lixeira.sort((a, b) => a.dias - b.dias),
  }
}

const tokenAleatorio = () => {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const mapa = (l: string[]) => Object.fromEntries(l.map((x) => [x, true]))

/** Gera o convite (o mesmo código em cada secretaria escolhida) e devolve o link, que só aparece agora. */
export async function criarConviteN(c: { nome: string; perfil: Perfil; horas: 48 | 72; acesso: Acesso; nomes: Record<string, string> }): Promise<{ link: string; id: string }> {
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo.')
  const token = tokenAleatorio()
  const hash = await resumo(token)
  const agora = Date.now()
  const orgaos = Object.keys(c.acesso)
  const principal = orgaos[0]
  const adm = c.perfil === 'adm'
  const nomes = orgaos.length > 1 ? await nomesDoBanco(orgaos, c.nomes) : {}
  const mud: Record<string, unknown> = {}
  for (const o of orgaos) {
    mud[`orgaos/${o}/convites/${hash}`] = limpo({
      role: adm ? 'adm_operacao' : 'inspetor', escopo_tela: adm ? 'ambos' : 'inspecao',
      modulos: adm ? undefined : { inspecao: true, abrir: false, resolver: false },
      vistorias: mapa(c.acesso[o]), secretarias: orgaos.length > 1 ? mapa(orgaos) : undefined, principal: orgaos.length > 1 ? principal : undefined,
      nomes: orgaos.length > 1 ? nomes : undefined,
      criado_por: u.uid, criado_em: agora, expira_em: agora + c.horas * H, usado: false, revogado: false, nome_sugerido: c.nome.trim() || undefined,
    })
  }
  await update(ref(db), mud)
  const base = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`
  return { link: `${base}?convite=${token}&orgao=${principal}`, id: hash }
}

export async function revogarConviteN(c: ConviteN) {
  await update(ref(db), Object.fromEntries(c.orgaos.map((o) => [`orgaos/${o}/convites/${c.id}/revogado`, true])))
}

/** Apagar convite: vai para a lixeira de cada secretaria (30 dias), como hoje. */
export async function apagarConviteN(c: ConviteN) {
  const u = auth.currentUser
  const mud: Record<string, unknown> = {}
  for (const o of c.orgaos) {
    const d = await ler<ConviteDb>(`orgaos/${o}/convites/${c.id}`).catch(() => null)
    if (!d) continue
    mud[`orgaos/${o}/lixeira/convite_${c.id}`] = limpo({ tipo: 'convite', titulo: `Convite · ${c.nome || (c.perfil === 'adm' ? 'ADM' : 'Equipe')}`, dados: { ...d, hash: c.id }, excluido_por: u?.uid, excluido_nome: u?.displayName || u?.email || '', excluido_em: Date.now() })
    mud[`orgaos/${o}/convites/${c.id}`] = null
  }
  await update(ref(db), mud)
}

/** Volta da lixeira para o lugar de onde saiu (convite, unidade ou vistoria), como hoje. */
export async function restaurarN(x: LixoN) {
  const o = x.orgao
  if (x.id.startsWith('convite_')) {
    const d = x.dados as { hash?: string }
    await update(ref(db), { [`orgaos/${o}/convites/${d.hash ?? x.id.slice(8)}`]: d, [`orgaos/${o}/lixeira/${x.id}`]: null })
  } else if (x.id.startsWith('unidade_')) {
    const d = x.dados as { id: number }
    await update(ref(db), { [`orgaos/${o}/unidades/${d.id}`]: d, [`orgaos/${o}/lixeira/${x.id}`]: null })
  } else {
    await update(ref(db), { [`orgaos/${o}/inspecoes/${x.id.replace(/^inspecao_/, '')}`]: x.dados, [`orgaos/${o}/lixeira/${x.id}`]: null })
  }
}

/**
 * Salva onde a pessoa tem acesso. Em cada secretaria que o ADM cuida: liberada, fica ativa com os tipos de visita escolhidos
 * (o cadastro é criado se ainda não existe); tirada, fica desativada ali (nada é apagado).
 */
export async function salvarAcessoN(p: PessoaN, novo: Acesso, minhas: string[], nomes: Record<string, string>) {
  const mud: Record<string, unknown> = {}
  const nomesB = await nomesDoBanco(Object.keys(novo), nomes)
  // a lista de secretarias da pessoa muda só nas que este ADM cuida; as outras ficam como estão
  const lista = Object.fromEntries(minhas.map((o) => [o, novo[o] ? nomesB[o] : null]))
  for (const o of minhas) {
    const tem = p.orgaos.includes(o)
    if (novo[o] && !tem) {
      mud[`orgaos/${o}/usuarios/${p.id}`] = limpo({
        nome: p.nome, email: p.email, role: p.perfil === 'adm' ? 'adm_operacao' : 'inspetor', escopo_tela: p.perfil === 'adm' ? 'ambos' : 'inspecao', unidade_id: null,
        modulos: p.perfil === 'adm' ? undefined : { inspecao: true, abrir: false, resolver: false }, vistorias: mapa(novo[o]), ativo: true, criado_em: serverTimestamp(),
        outros_orgaos: Object.fromEntries(Object.entries(lista).filter(([, n]) => n)),
      })
      continue
    }
    if (!tem) continue
    if (novo[o]) {
      mud[`orgaos/${o}/usuarios/${p.id}/ativo`] = true
      mud[`orgaos/${o}/usuarios/${p.id}/vistorias`] = mapa(novo[o])
      if (p.perfil !== 'adm') mud[`orgaos/${o}/usuarios/${p.id}/modulos/inspecao`] = true
    } else mud[`orgaos/${o}/usuarios/${p.id}/ativo`] = false
    for (const [x, n] of Object.entries(lista)) mud[`orgaos/${o}/usuarios/${p.id}/outros_orgaos/${x}`] = n
  }
  await update(ref(db), mud)
}

export async function mudarPerfilN(p: PessoaN, perfil: Perfil, minhas: string[]) {
  const mud: Record<string, unknown> = {}
  for (const o of p.orgaos.filter((x) => minhas.includes(x))) {
    mud[`orgaos/${o}/usuarios/${p.id}/role`] = perfil === 'adm' ? 'adm_operacao' : 'inspetor'
    mud[`orgaos/${o}/usuarios/${p.id}/escopo_tela`] = perfil === 'adm' ? 'ambos' : 'inspecao'
  }
  await update(ref(db), mud)
}

/**
 * Desativar ou reativar a entrada da pessoa nas secretarias que o ADM cuida. Desativar marca "pausado" onde ela estava ativa,
 * e reativar religa só essas (uma secretaria tirada em Onde vai ter acesso continua fora).
 */
export async function ativarN(p: PessoaN, ativo: boolean, minhas: string[]) {
  const nelas = p.orgaos.filter((x) => minhas.includes(x))
  const mud: Record<string, unknown> = {}
  if (!ativo) {
    for (const o of Object.keys(p.acesso).filter((x) => nelas.includes(x))) mud[`orgaos/${o}/usuarios/${p.id}/pausado`] = true
    for (const o of nelas) mud[`orgaos/${o}/usuarios/${p.id}/ativo`] = false
  } else {
    const marcadas = (await Promise.all(nelas.map(async (o) => ((await ler<boolean>(`orgaos/${o}/usuarios/${p.id}/pausado`).catch(() => null)) ? o : null)))).filter(Boolean) as string[]
    for (const o of marcadas.length ? marcadas : nelas) { mud[`orgaos/${o}/usuarios/${p.id}/ativo`] = true; mud[`orgaos/${o}/usuarios/${p.id}/pausado`] = null }
  }
  await update(ref(db), mud)
}

export const mandarNovaSenha = (email: string) => redefinirSenha(email)
