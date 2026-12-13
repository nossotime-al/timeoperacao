import { initializeApp } from 'firebase/app'
import { browserPopupRedirectResolver, browserSessionPersistence, getAuth, initializeAuth } from 'firebase/auth'
import { getDatabase, ref, type DatabaseReference } from 'firebase/database'
import { getStorage } from 'firebase/storage'
import cfg from '../firebase.config.json'
import { ABA_ESPELHO } from './espelhoAba'

/*
 * Firebase do Time em Campo: Authentication (e-mail e senha), Realtime Database e Storage.
 * A configuração web é pública; quem protege os dados são as regras em firebase/.
 * Para testar sem servidor, abra o app com ?demo no endereço.
 */
export const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')
/** Demonstração como um perfil só: ?demo=resolver, ?demo=abrir, ?demo=inspecao (sem valor = as 3 permissões). */
export const DEMO_MODS = (() => {
  const v = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('demo') ?? '' : ''
  const so = v.split(',').filter((x) => ['inspecao', 'abrir', 'resolver'].includes(x))
  return so.length ? { inspecao: so.includes('inspecao'), abrir: so.includes('abrir'), resolver: so.includes('resolver') } : { inspecao: true, abrir: true, resolver: true }
})()

const { _leia: _, ...config } = cfg
export const app = initializeApp(config)
// Entrada do dono como outra pessoa (13/12): nessa aba o login fica só nela, sem mexer no login guardado no aparelho.
export const auth = ABA_ESPELHO ? initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver }) : getAuth(app)
export const db = getDatabase(app)
export const storage = getStorage(app)

/**
 * Órgão (cliente) em uso. Padrão: SEMED Maceió (Modelo 3: secretaria única).
 * Clientes novos são criados no Time ADM (timeadm.site); o link de convite leva ?orgao=…
 * e, depois do primeiro acesso, o app descobre o órgão da pessoa em usuarios_orgao/{uid}.
 */
const ORGAO_PADRAO = 'semed-maceio'
function orgaoInicial() {
  try {
    const q = new URLSearchParams(location.search).get('orgao')
    if (q && /^[a-z0-9-]{3,40}$/.test(q)) { localStorage.setItem('orgao', q); return q }
    return localStorage.getItem('orgao') || ORGAO_PADRAO
  } catch { return ORGAO_PADRAO }
}
/** Dono da plataforma (Time ADM): entra em qualquer cliente como ADM, sem depender de convite. */
export const DONO_EMAIL = 'bene.jr84@gmail.com'
/** Órgão pedido no link (?orgao=…), usado quando o Time ADM abre a tela de um cliente. */
export const ORGAO_DO_LINK = (() => { try { const q = new URLSearchParams(location.search).get('orgao'); return q && /^[a-z0-9-]{3,40}$/.test(q) ? q : '' } catch { return '' } })()
export let ORGAO = typeof location === 'undefined' ? ORGAO_PADRAO : orgaoInicial()
export function usarOrgao(id: string) { ORGAO = id; try { localStorage.setItem('orgao', id) } catch { /* sem armazenamento */ } }
/** Caminho dentro do órgão: no('unidades', '12') → orgaos/semed-maceio/unidades/12 */
export const no = (...partes: (string | number)[]): DatabaseReference => ref(db, ['orgaos', ORGAO, ...partes].join('/'))
export const caminho = (...partes: (string | number)[]) => ['orgaos', ORGAO, ...partes].join('/')

/** Tira campos undefined (o Realtime Database não aceita) e funções. */
export const limpo = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** O Realtime Database devolve listas como objeto quando há buracos: volta para lista. */
export function lista<T>(x: unknown): T[] {
  if (!x) return []
  if (Array.isArray(x)) return x.filter((y) => y != null) as T[]
  return Object.values(x as Record<string, T>)
}

/** Mensagens do Firebase em português simples. */
export function traduzirErro(e: unknown): string {
  const c = (e as { code?: string })?.code ?? ''
  const m = (e as { message?: string })?.message ?? String(e)
  const mapa: Record<string, string> = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/invalid-verification-code': 'Código errado. Confira os 6 números e tente de novo.',
    'auth/code-expired': 'O código venceu. Toque em "Mandar de novo".',
    'auth/operation-not-allowed': 'As 2 etapas ainda estão sendo ligadas no sistema. Tente mais tarde.',
    'auth/email-already-in-use': 'Este e-mail já tem conta. Use "Entrar" na tela inicial.',
    'auth/weak-password': 'Senha fraca: use 8 ou mais caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.',
    'auth/password-does-not-meet-requirements': 'A senha precisa ter 8 ou mais caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.',
    'auth/network-request-failed': 'Sem internet agora. Tente de novo.',
    PERMISSION_DENIED: 'Sem permissão para isso.',
    'permission-denied': 'Sem permissão para isso.',
    'storage/unauthorized': 'Sem permissão para enviar o arquivo.',
  }
  return mapa[c] ?? (/permission.denied/i.test(m) ? 'Sem permissão para isso.' : m)
}

/** Regra de senha do Manual v17.1: 8+ caracteres, 1 maiúscula, 1 número e 1 caractere especial. */
export function problemaDaSenha(s: string): string {
  if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (!/[A-ZÀ-Ý]/.test(s)) return 'A senha precisa ter pelo menos 1 letra maiúscula.'
  if (!/\d/.test(s)) return 'A senha precisa ter pelo menos 1 número.'
  if (!/[^A-Za-zÀ-ÿ0-9]/.test(s)) return 'A senha precisa ter pelo menos 1 caractere especial (ex.: ! @ # $ %).'
  return ''
}

/** SHA-256 em hexadecimal (o link do convite leva o token; o banco guarda só o resumo). */
export async function resumo(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
