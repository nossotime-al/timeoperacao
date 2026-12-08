import { AMBIENTES_SUGERIDOS } from './modelo'

/*
 * Palavras do ramo do cliente. O app nasceu na Educação (SEMED: "escola"); num cliente de Saúde
 * (orgaos/{id}/config/area = "saude") tudo o que aparece na tela e no PDF diz "unidade de saúde".
 * A troca é feita no texto já desenhado, então vale para qualquer tela, inclusive as novas.
 * Os dois nomes são femininos ("da escola" → "da unidade de saúde"), por isso a frase continua certa.
 */
const AMBIENTES_EDUCACAO = [...AMBIENTES_SUGERIDOS]
const AMBIENTES_SAUDE = ['Área externa', 'Recepção', 'Consultório 01', 'Vacinação', 'Farmácia', 'Sanitário acessível', 'Odontologia', 'Esterilização', 'Abrigo de resíduos']
/** B3-01 (dono 06/12): área Infraestrutura, prédios e equipamentos públicos. */
export const AMBIENTES_INFRA = ['Área externa', 'Cobertura e telhado', 'Parte elétrica', 'Hidráulica', 'Calçada e acessibilidade', 'Iluminação', 'Pavimento', 'Drenagem']

/** Dono 07/12: Assistência Social também vistoria os prédios (CRAS, CREAS, Centro POP, abrigos, Conselho Tutelar). */
export const AMBIENTES_ASSISTENCIA = ['Área externa', 'Recepção', 'Sala de atendimento', 'Sala de grupos', 'Brinquedoteca', 'Cozinha', 'Dormitório', 'Sanitário acessível', 'Administração']

/** Dono 08/12: secretaria de "Outra área" (Turismo, Cultura...): palavras neutras ("unidade") e ambientes gerais. */
export const AMBIENTES_OUTRA = ['Área externa', 'Recepção', 'Sala 01', 'Banheiro', 'Copa / Cozinha', 'Administração', 'Elétrica / Hidráulica / Climatização', 'Acessibilidade']

export type Area = 'educacao' | 'saude' | 'infraestrutura' | 'assistencia' | 'outra'
let area: Area = 'educacao'
export const areaAtual = () => area
export const ehSaude = () => area === 'saude'

const SAUDE: [RegExp, string][] = [
  [/\bESCOLAS\b/g, 'UNIDADES DE SAÚDE'], [/\bESCOLA\b/g, 'UNIDADE DE SAÚDE'],
  [/\bEscolas\b/g, 'Unidades de saúde'], [/\bEscola\b/g, 'Unidade de saúde'],
  [/\bescolas\b/g, 'unidades de saúde'], [/\bescola\b/g, 'unidade de saúde'],
  [/🏫/g, '🏥'],
  [/ de ensino\b/g, ''],
  // B1-08: na Saúde o código da unidade é o CNES (na Educação é o INEP)
  [/\bINEP\b/g, 'CNES'],
]
// Infraestrutura: "escola" (feminino) vira "prédio público" (masculino), então os artigos e preposições mudam junto
const INFRA: [RegExp, string][] = [
  [/\b(escolas?|ESCOLAS?|Escolas?) (cadastrad|inspecionad|selecionad|visitad|escolhid|avaliad|atendid|vinculad)a(s?)\b/g, '$1 $2o$3'],
  [/\b([Nn])enhuma escola\b/g, '$1enhum prédio público'], [/\b([Tt])odas as escolas\b/g, '$1odos os prédios públicos'],
  [/\bCódigo INEP\b/g, 'Código'], [/\bcódigo INEP\b/g, 'código'],
  [/\b([Dd])as escolas\b/g, '$1os prédios públicos'], [/\b([Nn])as escolas\b/g, '$1os prédios públicos'], [/\b([Aa])s escolas\b/g, '$1s prédios públicos'],
  [/\b([Dd])a escola\b/g, '$1o prédio público'], [/\b([Nn])a escola\b/g, '$1o prédio público'], [/\b([Pp])ela escola\b/g, '$1elo prédio público'],
  [/\b([Ee])sta escola\b/g, '$1ste prédio público'], [/\b([Ee])ssa escola\b/g, '$1sse prédio público'], [/\b([Uu])ma escola\b/g, '$1m prédio público'],
  [/(^|\s)à escola\b/g, '$1ao prédio público'], [/(^|\s)À escola\b/g, '$1Ao prédio público'], [/\bA escola\b/g, 'O prédio público'], [/\ba escola\b/g, 'o prédio público'],
  [/\bESCOLAS\b/g, 'PRÉDIOS PÚBLICOS'], [/\bESCOLA\b/g, 'PRÉDIO PÚBLICO'],
  [/\bEscolas\b/g, 'Prédios públicos'], [/\bEscola\b/g, 'Prédio público'],
  [/\bescolas\b/g, 'prédios públicos'], [/\bescola\b/g, 'prédio público'],
  [/🏫/g, '🏛️'],
  [/ de ensino\b/g, ''],
  [/\bINEP\b/g, 'Código'],
]
// Assistência Social: "escola" (feminino) vira "unidade" (feminino), como na Saúde
const ASSIST: [RegExp, string][] = [
  [/\bESCOLAS\b/g, 'UNIDADES'], [/\bESCOLA\b/g, 'UNIDADE'],
  [/\bEscolas\b/g, 'Unidades'], [/\bEscola\b/g, 'Unidade'],
  [/\bescolas\b/g, 'unidades'], [/\bescola\b/g, 'unidade'],
  [/🏫/g, '🏠'],
  [/ de ensino\b/g, ''],
  [/\bCódigo INEP\b/g, 'Código'], [/\bcódigo INEP\b/g, 'código'], [/\bINEP\b/g, 'Código'],
]
const trocas = () => (area === 'saude' ? SAUDE : area === 'infraestrutura' ? INFRA : area === 'assistencia' || area === 'outra' ? ASSIST : null)
export function trocarTermos(t: string): string {
  const l = trocas()
  if (!l || !t || !/escola|🏫|ensino|INEP/i.test(t)) return t
  return l.reduce((s, [de, para]) => s.replace(de, para), t)
}

const ATRIBUTOS = ['placeholder', 'title', 'aria-label', 'alt']
/** Aba de baixo: "Unidades de saúde"/"Prédios públicos" não cabem no celular, então usa "Unidades"/"Prédios" (SEMED segue com "Escolas").
 *  Vale também quando a aba inteira entra na tela de uma vez (antes só valia quando o texto mudava, e aparecia "rédios público"). */
function trocarTexto(no: Node, v: string): string {
  const naBarra = no.parentElement?.closest('nav[aria-label="Navegação principal"]')
  if (naBarra && area !== 'educacao' && /^\s*(Escolas|Prédios públicos|Unidades de saúde)\s*$/.test(v)) return v.replace(/Escolas|Prédios públicos|Unidades de saúde/, area === 'infraestrutura' ? 'Prédios' : 'Unidades')
  return trocarTermos(v)
}
function trocarEm(raiz: Node) {
  if (raiz.nodeType === Node.TEXT_NODE) {
    const v = raiz.nodeValue ?? ''
    const n = trocarTexto(raiz, v)
    if (n !== v) raiz.nodeValue = n
    return
  }
  if (!(raiz instanceof Element) || raiz.closest('textarea,[contenteditable="true"]')) return
  for (const a of ATRIBUTOS) {
    const v = raiz.getAttribute(a)
    if (v) { const n = trocarTermos(v); if (n !== v) raiz.setAttribute(a, n) }
  }
  const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let no = andar.nextNode(); no; no = andar.nextNode()) {
    if (no.nodeType === Node.TEXT_NODE) {
      if (no.parentElement?.closest('textarea,[contenteditable="true"]')) continue
      const v = no.nodeValue ?? ''
      const n = trocarTexto(no, v)
      if (n !== v) no.nodeValue = n
    } else for (const a of ATRIBUTOS) {
      const el = no as Element, v = el.getAttribute(a)
      if (v) { const n = trocarTermos(v); if (n !== v) el.setAttribute(a, n) }
    }
  }
}

let vigia: MutationObserver | null = null
/** Chamado quando o app lê a configuração do cliente. */
/** Chamado quando o app lê a configuração do cliente (orgaos/{id}/config/area e, se o Time ADM editou, config/ambientes). */
export function definirArea(nome?: string, ambientes?: string[] | Record<string, string>) {
  const agora: Area = /sa[uú]de/i.test(nome ?? '') ? 'saude' : /infra/i.test(nome ?? '') ? 'infraestrutura' : /assist/i.test(nome ?? '') ? 'assistencia' : /outra/i.test(nome ?? '') ? 'outra' : 'educacao'
  const proprios = (Array.isArray(ambientes) ? ambientes : Object.values(ambientes ?? {})).filter((x) => typeof x === 'string' && x.trim())
  AMBIENTES_SUGERIDOS.splice(0, AMBIENTES_SUGERIDOS.length, ...(proprios.length ? proprios : agora === 'saude' ? AMBIENTES_SAUDE : agora === 'infraestrutura' ? AMBIENTES_INFRA : agora === 'assistencia' ? AMBIENTES_ASSISTENCIA : agora === 'outra' ? AMBIENTES_OUTRA : AMBIENTES_EDUCACAO))
  if (agora === area) return
  area = agora
  vigia?.disconnect(); vigia = null
  if (typeof document === 'undefined') return
  if (area !== 'educacao') {
    document.title = trocarTermos(document.title)
    trocarEm(document.body)
    vigia = new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') trocarEm(m.target)
        else if (m.type === 'attributes') trocarEm(m.target)
        else m.addedNodes.forEach(trocarEm)
      }
    })
    vigia.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS })
  }
}
