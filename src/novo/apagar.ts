import { auth, db, DEMO } from '../lib/firebase'
import { semInternet } from '../lib/offline'
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth'
import { criarPin, formatoPin, temPin, trocarPin } from '../lib/pin'
import { lerColeta } from './coleta'
import { emEspelho } from '../lib/espelho'

/*
 * Apagar vistoria (pedido do dono, 11/12):
 *  - o vistoriador apaga o rascunho que ELE começou;
 *  - depois de publicada (concluída), só o ADM da secretaria apaga;
 *  - todo apagar de vistoria pede a senha de 6 dígitos (a mesma do Nosso Time e do Time ADM, em pins/{uid}).
 * Quem confere tudo isso é o servidor (função apagarVistoria): o app só manda a senha digitada. O banco não deixa
 * apagar uma vistoria direto do aparelho, nem para o ADM. O que é apagado vai para a lixeira da secretaria
 * (30 dias, o ADM restaura nos Acessos), como sempre foi.
 * Na prévia (?demo) nada sai do aparelho: a senha de exemplo fica só neste navegador.
 */
const URL_APAGAR = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/apagarVistoria'
const CHAVE_DEMO = 'nv-demo-senha6'
let senhaDemo = '' // na prévia, quando o navegador não guarda nada
const lerSenhaDemo = () => { try { return localStorage.getItem(CHAVE_DEMO) || senhaDemo } catch { return senhaDemo } }

export type Alvo = {
  /** id da vistoria no banco (vazio: só existe neste aparelho) */
  vid?: string
  orgao: string
  tipo: 'rascunho' | 'publicada'
  titulo: string
  detalhe: string
  /** onde ela está guardada neste aparelho, se estiver */
  chave?: string
}

export { formatoPin }

/** A pessoa já tem a senha de 6 dígitos? */
export async function jaTemSenha(): Promise<boolean> {
  if (DEMO) return Boolean(lerSenhaDemo())
  // entrada do dono como outra pessoa (13/12): vale a senha DO DONO, que o servidor confere; nunca cria senha para a pessoa
  if (emEspelho()) return true
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Entre de novo no app.')
  return temPin(db, uid)
}

/** Cria a senha de 6 dígitos (a mesma dos três apps). */
export async function criarSenha(pin: string) {
  if (DEMO) {
    if (!formatoPin(pin)) throw new Error('A senha tem que ter 6 números.')
    if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw new Error('Escolha uma senha menos óbvia (sem 111111 nem 123456).')
    senhaDemo = pin
    try { localStorage.setItem(CHAVE_DEMO, pin) } catch { /* sem armazenamento */ }
    return
  }
  if (emEspelho()) throw new Error('Na entrada como outra pessoa, use a sua senha de 6 dígitos de dono.')
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Entre de novo no app.')
  await criarPin(db, uid, pin)
}

/**
 * "Esqueci a senha de 6 dígitos" (dono 14/12): confirma a senha de entrar e cria outra senha de 6 dígitos.
 * O servidor só aceita sem a antiga logo depois de uma entrada (até 5 minutos). Nunca no "Entrar como".
 */
export async function trocarSenhaEsqueci(senhaLogin: string, pin: string) {
  if (DEMO) return criarSenha(pin)
  if (emEspelho()) throw new Error('Na entrada como outra pessoa não dá para trocar a senha da pessoa.')
  const u = auth.currentUser
  if (!u?.email) throw new Error('Entre de novo no app.')
  if (!senhaLogin) throw new Error('Digite a sua senha de entrar.')
  try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, senhaLogin)) }
  catch (e) {
    const c = (e as { code?: string }).code
    if (c === 'auth/invalid-credential' || c === 'auth/wrong-password') throw new Error('Senha de entrar errada.')
    if (c !== 'auth/multi-factor-auth-required') throw e
  }
  await trocarPin(null, pin).catch((x) => {
    // conta com 2 etapas: a senha de entrar sozinha não renova a entrada; precisa sair e entrar de novo
    if ((x as { codigo?: string }).codigo === 'entrar-de-novo') throw new Error('Por segurança, saia do app e entre de novo. Depois toque em "Esqueci" em até 5 minutos.')
    throw x
  })
}

let errosDemo = 0
/** Pede ao servidor para apagar. Lança erro com a frase para a pessoa quando não dá. */
export async function apagarVistoria(a: Alvo, pin: string): Promise<void> {
  if (!formatoPin(pin) && !emEspelho()) throw new Error('Digite os 6 números da senha.')
  if (DEMO) {
    await new Promise((ok) => setTimeout(ok, 700))
    if (pin !== lerSenhaDemo()) { errosDemo++; throw new Error(`Senha de 6 dígitos errada. Faltam ${Math.max(0, 5 - errosDemo)} tentativas.`) }
    errosDemo = 0
    tirarDoAparelho(a)
    return
  }
  if (semInternet()) throw new Error('Sem internet agora. Apagar precisa conferir a senha no servidor.')
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo no app.')
  if (!a.vid) {
    // rascunho que nunca chegou ao banco: só existe neste aparelho; a senha é conferida do mesmo jeito
    const r = await chamar({ tipo: 'conferir', pin }, await u.getIdToken())
    if (!r.ok) throw new Error(r.erro)
    tirarDoAparelho(a)
    return
  }
  const r = await chamar({ tipo: 'apagar', org: a.orgao, id: a.vid, pin }, await u.getIdToken())
  if (!r.ok) throw new Error(r.erro)
  tirarDoAparelho(a)
}

async function chamar(corpo: Record<string, string>, token: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  try {
    const r = await fetch(URL_APAGAR, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    const j = (await r.json().catch(() => ({}))) as { erro?: string }
    if (r.ok) return { ok: true }
    return { ok: false, erro: j.erro || 'O servidor não apagou agora. Tente de novo em instantes.' }
  } catch {
    return { ok: false, erro: 'Não deu para falar com o servidor. Confira a internet e tente de novo.' }
  }
}

/** Tira a cópia deste aparelho (o rascunho guardado aqui), para ela não voltar sozinha. */
export function tirarDoAparelho(a: Alvo) {
  try {
    const chaves = Object.keys(localStorage).filter((k) => k.startsWith('nv-coleta:'))
    for (const k of chaves) {
      if (k === a.chave) { localStorage.removeItem(k); continue }
      const d = lerColeta(k)
      if (!d) continue
      if (a.vid && d.nuvem?.vid === a.vid) localStorage.removeItem(k)
    }
  } catch { /* sem armazenamento */ }
}

/** Na prévia: o rascunho de exemplo do Início e as visitas guardadas só aqui. */
export function chaveDoRascunhoDemo(orgao: string, local: string): string | undefined {
  try {
    return Object.keys(localStorage).find((k) => {
      if (!k.startsWith('nv-coleta:')) return false
      const d = lerColeta(k)
      return Boolean(d && !d.concluida && d.orgao === orgao && d.localNome === local)
    })
  } catch { return undefined }
}
