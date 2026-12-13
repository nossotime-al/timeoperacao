/*
 * Entrar em 2 etapas: depois da senha, um código de 6 números.
 * Dono 13/12: "Mude as segundas etapas por sms e coloque todas por WhatsApp nos 3" e "Coloque por código autenticador tbm".
 * O SMS saiu. O código vem pelo WhatsApp (servidor functions/codigoWhats.js do Nosso Time, para todas as contas)
 * ou pelo app autenticador (nativo do Firebase). Cada pessoa liga em Ajustes do Nosso Time; vale nos três apps.
 * Tela do código antiga (convite.html): 3 modelos aprovados (A Cartão é o padrão), escolha guardada neste aparelho.
 */
import {
  getMultiFactorResolver, PhoneMultiFactorGenerator, signInWithCustomToken, TotpMultiFactorGenerator,
  type MultiFactorError, type MultiFactorInfo, type MultiFactorResolver, type PhoneMultiFactorInfo,
} from 'firebase/auth'
import { auth } from './firebase'

export type Modelo2E = 'A' | 'B' | 'C'
export const MODELOS_2E: { id: Modelo2E; nome: string; dica: string }[] = [
  { id: 'A', nome: 'Cartão', dica: 'cartão branco no centro' },
  { id: 'B', nome: 'Noite', dica: 'escuro, teclado grande' },
  { id: 'C', nome: 'Briefing', dica: 'passo a passo' },
]
const CHAVE = 'op-modelo-2e'
export function lerModelo2E(): Modelo2E {
  try { const m = localStorage.getItem(CHAVE); if (m === 'A' || m === 'B' || m === 'C') return m } catch { /* */ }
  return 'A'
}
export function guardarModelo2E(m: Modelo2E) { try { localStorage.setItem(CHAVE, m) } catch { /* */ } }

export type Via = 'whats' | 'app'
const ehWhats = (f: MultiFactorInfo) => f.factorId === PhoneMultiFactorGenerator.FACTOR_ID
const ehApp = (f: MultiFactorInfo) => f.factorId === TotpMultiFactorGenerator.FACTOR_ID
/** O que a tela do código sabe fazer: mandar pelo WhatsApp e conferir, e/ou conferir o número do app. */
export type Metodos = {
  whats?: { enviar: () => Promise<string>; confirmar: (desafio: string, codigo: string) => Promise<void> }
  app?: { confirmar: (codigo: string) => Promise<void> }
}

export const pedeSegundaEtapa = (e: unknown) => (e as { code?: string })?.code === 'auth/multi-factor-auth-required'
export const resolvedorDe = (e: unknown) => getMultiFactorResolver(auth, e as MultiFactorError)
/** Número do WhatsApp que o Firebase mostra (com parte escondida). */
export const whatsDoLogin = (r: MultiFactorResolver) => (r.hints.find(ehWhats) as PhoneMultiFactorInfo | undefined)?.phoneNumber ?? 'seu WhatsApp'

const URL_CODIGO = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/codigoWhats'
const ERROS: Record<string, string> = {
  senha: 'Volte e digite a senha de novo.',
  'sem-whats': 'Esta conta não tem WhatsApp nas 2 etapas. Use o app autenticador.',
  limite: 'Muitos pedidos de código. Espere uma hora.', muitas: 'Muitas tentativas. Espere alguns minutos.',
  whatsapp: 'O WhatsApp não aceitou o envio agora. Tente de novo em alguns minutos.',
  vencido: 'O código venceu. Toque em "Mandar de novo".', codigo: 'Código errado. Confira os 6 números do WhatsApp.',
}
async function servidor(corpo: object) {
  const r = await fetch(URL_CODIGO, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    .catch(() => { throw new Error('Sem internet agora. Tente de novo.') })
  const j = await r.json().catch(() => ({})) as { erro?: string; segundos?: number; desafio?: string; token?: string }
  if (!r.ok) throw new Error(j.erro === 'espere' ? `Espere ${j.segundos ?? 60} segundos para pedir outro código.` : ERROS[j.erro ?? ''] ?? 'Não deu para falar com o servidor agora. Tente de novo.')
  return j
}

/** Monta as formas da tela do código a partir do pedido do Firebase: o app vem primeiro (não depende de mensagem). */
export function metodosDe(r: MultiFactorResolver, email: string, senha: string): Metodos {
  const app = r.hints.find(ehApp)
  return {
    app: app ? { confirmar: async (c) => { await r.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(app.uid, c)) } } : undefined,
    whats: r.hints.some(ehWhats) ? {
      enviar: async () => (await servidor({ acao: 'pedir', email: email.trim(), senha })).desafio ?? '',
      confirmar: async (desafio, codigo) => {
        const { token } = await servidor({ acao: 'conferir', email: email.trim(), desafio, codigo })
        if (!token) throw new Error('Não deu para entrar agora. Tente de novo.')
        await signInWithCustomToken(auth, token)
      },
    } : undefined,
  }
}
