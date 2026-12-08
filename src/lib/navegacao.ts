import { ORGAO, usarOrgao } from './firebase'

/*
 * Entrar direto na tarefa (pedido do dono em 29/11, Modelo 1 · Lista institucional).
 * Quem toca num local fica só naquela tarefa (Inspeção, Abrir chamado ou Resolver), sem menu.
 * A última tarefa fica guardada em "op-ultima": ao abrir o app de novo, ele volta direto para ela.
 * A tela inicial (src/Inicio.tsx) chama entrarNoLocal quando a pessoa escolhe um local.
 */
export type Funcao = 'insp' | 'abrir' | 'res'
/** Dono 07/12: resolver chamados saiu do Time em Campo; agora é no Time Resolve (site ainda a configurar). */
export const SITE_RESOLVE = 'https://timeresolve.site'
export const irParaResolve = () => { window.open(SITE_RESOLVE, '_blank', 'noopener') }
export type Ultima = { funcao: Funcao; orgao: string; unidade?: number; regiao?: string }

const CHAVE = 'op-ultima'
const EVENTO = 'op-foco'
const FUNCOES: Funcao[] = ['insp', 'abrir', 'res']

export function lerUltima(): Ultima | null {
  try {
    const u = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Ultima | null
    return u && FUNCOES.includes(u.funcao) && typeof u.orgao === 'string' ? u : null
  } catch { return null }
}
function guardar(u: Ultima | null) {
  try { if (u) localStorage.setItem(CHAVE, JSON.stringify(u)); else localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ }
}

/** Entra na tarefa daquele local. Se o local é de outro órgão, troca o órgão e recarrega o app já dentro da tarefa. */
export function entrarNoLocal(funcao: Funcao, orgao: string = ORGAO, unidade?: number) {
  guardar({ funcao, orgao, ...(unidade != null ? { unidade } : {}) })
  if (orgao !== ORGAO) {
    usarOrgao(orgao)
    location.hash = ''
    location.reload()
    return
  }
  window.dispatchEvent(new CustomEvent<Ultima | null>(EVENTO, { detail: lerUltima() }))
}

/** Guarda a escola em que a pessoa está (para voltar nela ao reabrir o app). */
export function marcarUnidade(unidade?: number) {
  const u = lerUltima()
  if (!u || u.orgao !== ORGAO) return
  const { unidade: _antiga, ...resto } = u
  guardar(unidade != null ? { ...resto, unidade } : resto)
}

/** Guarda a região (RA / distrito) em que a pessoa está inspecionando. */
export function marcarRegiao(regiao?: string) {
  const u = lerUltima()
  if (!u || u.orgao !== ORGAO || (u.regiao ?? '') === (regiao ?? '')) return
  const { regiao: _antiga, ...resto } = u
  guardar(regiao ? { ...resto, regiao } : resto)
}

/** Sai da tarefa (volta para a escolha). A pessoa continua logada. */
export function sairDaTarefa() {
  guardar(null)
  window.dispatchEvent(new CustomEvent<Ultima | null>(EVENTO, { detail: null }))
}

/** Avisa quando a tarefa muda (entrarNoLocal / sairDaTarefa). */
export function aoMudarTarefa(f: (u: Ultima | null) => void) {
  const h = (e: Event) => f((e as CustomEvent<Ultima | null>).detail)
  window.addEventListener(EVENTO, h)
  return () => window.removeEventListener(EVENTO, h)
}
