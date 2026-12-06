import { AMBIENTES_SUGERIDOS } from './modelo'

/*
 * Palavras do ramo do cliente. O app nasceu na Educação (SEMED: "escola"); num cliente de Saúde
 * (orgaos/{id}/config/area = "saude") tudo o que aparece na tela e no PDF diz "unidade de saúde".
 * A troca é feita no texto já desenhado, então vale para qualquer tela, inclusive as novas.
 * Os dois nomes são femininos ("da escola" → "da unidade de saúde"), por isso a frase continua certa.
 */
const AMBIENTES_EDUCACAO = [...AMBIENTES_SUGERIDOS]
const AMBIENTES_SAUDE = ['Área externa', 'Recepção', 'Consultório 01', 'Vacinação', 'Farmácia', 'Sanitário acessível', 'Odontologia', 'Esterilização', 'Abrigo de resíduos']

let saude = false
export const ehSaude = () => saude

const TROCAS: [RegExp, string][] = [
  [/\bESCOLAS\b/g, 'UNIDADES DE SAÚDE'], [/\bESCOLA\b/g, 'UNIDADE DE SAÚDE'],
  [/\bEscolas\b/g, 'Unidades de saúde'], [/\bEscola\b/g, 'Unidade de saúde'],
  [/\bescolas\b/g, 'unidades de saúde'], [/\bescola\b/g, 'unidade de saúde'],
  [/🏫/g, '🏥'],
  [/ de ensino\b/g, ''],
  // B1-08: na Saúde o código da unidade é o CNES (na Educação é o INEP)
  [/\bINEP\b/g, 'CNES'],
]
export function trocarTermos(t: string): string {
  if (!saude || !t || !/escola|🏫|ensino|INEP/i.test(t)) return t
  return TROCAS.reduce((s, [de, para]) => s.replace(de, para), t)
}

const ATRIBUTOS = ['placeholder', 'title', 'aria-label', 'alt']
function trocarEm(raiz: Node) {
  if (raiz.nodeType === Node.TEXT_NODE) {
    const v = raiz.nodeValue ?? ''
    // Aba de baixo: "Unidades de saúde" não cabe no celular, então usa "Unidades" (SEMED segue com "Escolas")
    const naBarra = raiz.parentElement?.closest('nav[aria-label="Navegação principal"]')
    const n = naBarra && saude && v.trim() === 'Escolas' ? v.replace('Escolas', 'Unidades') : trocarTermos(v)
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
      const n = trocarTermos(v)
      if (n !== v) no.nodeValue = n
    } else for (const a of ATRIBUTOS) {
      const el = no as Element, v = el.getAttribute(a)
      if (v) { const n = trocarTermos(v); if (n !== v) el.setAttribute(a, n) }
    }
  }
}

let vigia: MutationObserver | null = null
/** Chamado quando o app lê a configuração do cliente. */
export function definirArea(area?: string) {
  const agora = /sa[uú]de/i.test(area ?? '')
  if (agora === saude) return
  saude = agora
  AMBIENTES_SUGERIDOS.splice(0, AMBIENTES_SUGERIDOS.length, ...(saude ? AMBIENTES_SAUDE : AMBIENTES_EDUCACAO))
  if (typeof document === 'undefined') return
  if (saude) {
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
  } else { vigia?.disconnect(); vigia = null }
}
