import { get, ref, set, update, serverTimestamp } from 'firebase/database'
import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile, type MultiFactorResolver } from 'firebase/auth'
import { comTrava } from './trava'
import { pedeSegundaEtapa, resolvedorDe } from './duasEtapas'
import { auth, db, limpo, no, resumo, ORGAO } from './firebase'
import { papelDosModulos, type EscopoTela, type Modulos, type Papel, type TelaInspecao, type Unidade } from './modelo'
import escolasSemed from '../data/escolas-semed.json'

/*
 * Entrada só por convite (Manual v17.1): o ADM gera um link de uso único, que vence em 48 ou 72 horas
 * e pode ser revogado. O link leva um token aleatório; o banco guarda só o SHA-256 dele.
 * Quem abre o link preenche Nome, E-mail e Senha e já entra, sem segunda aprovação.
 */
export type Convite = {
  hash: string; role: Papel; escopo_tela: EscopoTela; criado_por: string; criado_em: number; expira_em: number
  usado: boolean; revogado: boolean; usado_por?: string; usado_em?: number; nome_sugerido?: string; modulos?: Modulos
  /** Só na SEMED: qual tela de inspeção a pessoa vai ver. */
  tela_inspecao?: TelaInspecao
  /** B3-04: formulários liberados no convite (Time ADM) */
  formularios?: Record<string, boolean>
  /** Modelo novo: tipos de visita liberados nesta secretaria. */
  vistorias?: Record<string, boolean>
  /** Modelo novo: o mesmo convite vale em várias secretarias (o mesmo código gravado em cada uma). */
  secretarias?: Record<string, boolean>
  principal?: string
  nomes?: Record<string, string>
}

const tokenAleatorio = () => {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const linkDoConvite = (token: string) => `${location.origin}${location.pathname}?convite=${token}&orgao=${ORGAO}`

/** ADM: cria o convite e devolve o link (o token só aparece agora; depois não dá para ver de novo). */
export async function criarConvite(role: Papel, horas: 48 | 72, nome_sugerido = '', modulos?: Modulos, tela_inspecao?: TelaInspecao): Promise<string> {
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo.')
  const token = tokenAleatorio()
  const hash = await resumo(token)
  const agora = Date.now()
  await set(no('convites', hash), limpo({
    ...(role === 'adm_operacao' || !modulos ? { role, escopo_tela: role === 'adm_operacao' ? 'ambos' : role === 'operador_chamados' ? 'chamados' : 'inspecao' } : papelDosModulos(modulos)),
    modulos: role === 'adm_operacao' ? undefined : modulos, criado_por: u.uid, criado_em: agora,
    expira_em: agora + horas * 3600e3, usado: false, revogado: false, nome_sugerido: nome_sugerido || undefined, tela_inspecao,
  }))
  return linkDoConvite(token)
}
export async function carregarConvites(): Promise<Convite[]> {
  const s = await get(no('convites'))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<Convite, 'hash'>>).map(([hash, c]) => ({ ...c, hash }))
    .sort((a, b) => b.criado_em - a.criado_em)
}
export async function revogarConvite(hash: string) { await set(no('convites', hash, 'revogado'), true) }
/** Apagar convite: vai para a lixeira (30 dias, o ADM pode restaurar). O link antigo deixa de valer quando ele some. */
export async function apagarConvite(c: Convite) {
  const u = auth.currentUser
  await update(no(), JSON.parse(JSON.stringify({
    [`lixeira/convite_${c.hash}`]: { tipo: 'convite', titulo: `Convite · ${c.nome_sugerido || c.role}`, dados: c, excluido_por: u?.uid, excluido_nome: u?.displayName || u?.email || '', excluido_em: Date.now() },
    [`convites/${c.hash}`]: null,
  })))
}
export const conviteValido = (c: Pick<Convite, 'usado' | 'revogado' | 'expira_em'> | null) => Boolean(c && !c.usado && !c.revogado && c.expira_em > Date.now())

/** Quem abriu o link: lê o convite pelo token (sem estar logado). */
export async function lerConvite(token: string): Promise<(Convite & { token: string }) | null> {
  const hash = await resumo(token)
  const s = await get(no('convites', hash))
  return s.exists() ? { ...(s.val() as Convite), hash, token } : null
}

/** Cria a conta pelo convite e queima o token na mesma gravação. */
export async function aceitarConvite(token: string, nome: string, email: string, senha: string) {
  const c = await lerConvite(token)
  if (!conviteValido(c)) throw new Error('Este convite não vale mais (já foi usado, venceu ou foi revogado). Peça um novo ao ADM.')
  // convite de várias secretarias: o mesmo código está em cada uma; a pessoa entra em todas as que ainda valem
  const outras = Object.keys(c!.secretarias ?? {}).filter((o) => c!.secretarias![o] && o !== ORGAO && /^[a-z0-9-]{3,40}$/.test(o))
  const validas = (await Promise.all(outras.map(async (o) => {
    const s = await get(ref(db, `orgaos/${o}/convites/${c!.hash}`)).catch(() => null)
    const x = (s?.val() ?? null) as Convite | null
    return conviteValido(x) ? { o, x: { ...x!, hash: c!.hash } } : null
  }))).filter(Boolean) as { o: string; x: Convite }[]
  const todas = [{ o: ORGAO, x: c! as Convite }, ...validas]
  const outros = todas.length > 1 ? Object.fromEntries(todas.map(({ o }) => [o, c!.nomes?.[o] || o])) : undefined
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), senha)
  await updateProfile(cred.user, { displayName: nome.trim() }).catch(() => undefined)
  const uid = cred.user.uid
  const mud: Record<string, unknown> = { [`usuarios_orgao/${uid}`]: ORGAO }
  for (const { o, x } of todas) {
    mud[`orgaos/${o}/usuarios/${uid}`] = limpo({
      nome: nome.trim(), email: cred.user.email, role: x.role, escopo_tela: x.escopo_tela, unidade_id: null, ...(x.modulos ? { modulos: x.modulos } : {}), ...(x.tela_inspecao ? { tela_inspecao: x.tela_inspecao } : {}), ...(x.formularios ? { formularios: x.formularios } : {}),
      ...(x.vistorias ? { vistorias: x.vistorias } : {}), ...(outros ? { outros_orgaos: outros } : {}),
      ativo: true, convite: x.hash, criado_em: serverTimestamp(),
    })
    mud[`orgaos/${o}/convites/${x.hash}/usado`] = true
    mud[`orgaos/${o}/convites/${x.hash}/usado_por`] = uid
    mud[`orgaos/${o}/convites/${x.hash}/usado_em`] = serverTimestamp()
  }
  try {
    await update(ref(db), mud)
  } catch (e) {
    // não deixa conta solta sem perfil
    await cred.user.delete().catch(() => undefined)
    throw e
  }
}

/** Entra. Se a pessoa ligou as 2 etapas (no Nosso Time), devolve o resolvedor para a tela do código (WhatsApp ou app autenticador). */
export const entrar = (email: string, senha: string) => comTrava(email, async (): Promise<MultiFactorResolver | null> => {
  try { await signInWithEmailAndPassword(auth, email.trim(), senha); return null } catch (e) { if (pedeSegundaEtapa(e)) return resolvedorDe(e); throw e }
})
/** Fluxo nativo do Firebase: manda o link de nova senha ao e-mail. Ninguém vê senha nenhuma. */
export async function redefinirSenha(email: string) { await sendPasswordResetEmail(auth, email.trim()) }

/* ---------------------------------------------------------------- primeiro acesso do dono */
/**
 * Só vale enquanto não há nenhum usuário, e só para o e-mail guardado em privado/dono_email
 * (gravado pelo console do Firebase), já confirmado pelo link do e-mail. Ver firebase/database.rules.json.
 */
export async function criarContaDoDono(nome: string, email: string, senha: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), senha)
  await updateProfile(cred.user, { displayName: nome.trim() }).catch(() => undefined)
  await sendEmailVerification(cred.user, { url: `${location.origin}${location.pathname}?primeiro-acesso` })
}
export async function reenviarConfirmacao() {
  const u = auth.currentUser
  if (u) await sendEmailVerification(u, { url: `${location.origin}${location.pathname}?primeiro-acesso` })
}
export async function ativarDono(nome: string) {
  const u = auth.currentUser
  if (!u) throw new Error('Entre com o e-mail e a senha que você acabou de criar.')
  await u.reload()
  if (!u.emailVerified) throw new Error('Confirme o e-mail primeiro: abra o link que chegou na sua caixa de entrada (veja o spam também).')
  await u.getIdToken(true)
  await set(no('usuarios', u.uid), {
    nome: nome.trim() || u.displayName || '', email: u.email, role: 'adm_operacao', escopo_tela: 'ambos', unidade_id: null, ativo: true, criado_em: serverTimestamp(),
  })
  // base inicial: a relação de unidades de ensino da SEMED (o ADM edita, arquiva ou exclui na aba Unidades / Escolas)
  const us: Record<string, Unidade> = {}
  for (const e of escolasSemed as Unidade[]) us[String(e.id)] = limpo({ ...e, origem: 'semed' })
  await update(no('unidades'), us)
  await set(no('config'), { nome: 'SEMED Maceió', modelo: 3, logo_url: './marca-prefeitura.png', cor: '#103656' })
}
