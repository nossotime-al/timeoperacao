// Regras da notificação da Vigilância Sanitária, sem dependências (pedido do dono 13/12).
// Ficam fora da tela (Notificacao.tsx) para as travas (scripts/travas.mjs) conferirem, antes de cada publicação,
// que estes comportamentos não voltam a quebrar: ditado, CNPJ, data e hora de Maceió, o texto oficial e,
// sobretudo, que o app nunca dá a notificação por assinada sem o traço feito pela própria pessoa no aparelho.
import type { AssinaturaNotif, Notificacao } from './coleta'

export const so = (t: string) => (t ?? '').replace(/\D/g, '')
export const formatarCnpj = (t: string) => {
  const d = so(t).slice(0, 14)
  if (d.length !== 14) return t
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}
/** confere os dígitos do CNPJ (o mesmo cálculo da Receita) */
export function cnpjValido(t: string): boolean {
  const d = so(t)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const s = pesos.reduce((a, p, i) => a + Number(d[i]) * p, 0) % 11
    return s < 2 ? 0 : 11 - s
  }
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}
export const fuso = { timeZone: 'America/Sao_Paulo' } as const
/** "2026-12-13" e "14:44" no fuso de Maceió */
export const diaDe = (iso: string) => new Intl.DateTimeFormat('sv-SE', fuso).format(new Date(iso))
export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { ...fuso, hour: '2-digit', minute: '2-digit' })
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const partesDe = (iso: string) => {
  const [a, m, d] = diaDe(iso).split('-')
  return { dia: String(Number(d)), mes: MESES[Number(m) - 1], ano: a, hora: horaDe(iso), data: `${d}/${m}/${a}` }
}

/** Assinatura só vale com o desenho feito no aparelho (imagem PNG do traço), o nome de quem assinou e a hora. O app nunca assina por ninguém. */
export function assinaturaValida(a?: AssinaturaNotif | null): boolean {
  return !!a && typeof a.png === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]{40,}$/.test(a.png) && (a.nome ?? '').trim().length >= 3 && !Number.isNaN(Date.parse(a.em))
}

/** Pronta quando tem o essencial e as duas assinaturas (ou a recusa registrada). */
export function situacaoNotif(n?: Notificacao) {
  if (!n) return { feitos: 0, total: 9, falta: [] as string[], pronta: false, assinada: false }
  const itens: [string, boolean][] = [
    ['razão social ou nome', !!(n.campos.razao?.trim() || n.campos.fantasia?.trim())],
    ['CNPJ', !!n.campos.cnpj?.trim()],
    ['endereço', !!n.campos.endereco?.trim()],
    ['legislação', !!n.legislacao.trim()],
    ['o motivo', n.motivo.trim().length >= 10],
    ['o notificado', !!n.senhoria.trim()],
    ['o prazo', Number(n.prazo) > 0],
    ['a assinatura do técnico', assinaturaValida(n.tecnico)],
    ['a ciência do notificado', assinaturaValida(n.notificado) || !Number.isNaN(Date.parse(n.recusa ?? ''))],
  ]
  const falta = itens.filter(([, ok]) => !ok).map(([t]) => t)
  return { feitos: itens.length - falta.length, total: itens.length, falta, pronta: !falta.length, assinada: !!(n.tecnico || n.notificado || n.recusa) }
}

/** O texto da notificação, como sai no documento (o notificado lê antes de assinar). */
export function textoNotificacao(n: Notificacao): { abertura: string; motivo: string; fecho: string } {
  const p = partesDe(n.quando)
  const v = (t: string, vazio = '________') => (t?.trim() ? t.trim() : vazio)
  return {
    abertura: `Ao(s) ${p.dia} dia(s) do mês de ${p.mes} do ano ${p.ano}, às ${p.hora.replace(':', 'h')}, no exercício de FISCALIZAÇÃO E CONTROLE SANITÁRIO, verifiquei(amos) que o estabelecimento acima citado infringiu a legislação em vigor: ${v(n.legislacao)}, em virtude de:`,
    motivo: v(n.motivo, '(descrever as irregularidades)'),
    fecho: `Pelo qual NOTIFICAMOS v. senhoria ${v(n.senhoria)} (proprietário e representante legal da empresa) a tudo presente, a fim de sanar as irregularidades acima citadas, no prazo de ${v(n.prazo, '___')} dias, sob pena de iniciarmos o Processo Administrativo Sanitário competente, para aplicação das sanções legais previstas. Para tanto, extraímos o presente documento em 03 (três) vias, assinadas por mim (nós), inspetor(es) da Vigilância Sanitária, cientificando-o do teor.`,
  }
}

/** Comandos falados viram pontuação; "próximo campo" passa para o campo seguinte. */
export function falado(t: string, linhas: boolean): { texto: string; proximo: boolean } {
  let s = ' ' + t + ' '
  const proximo = /\bpr[oó]ximo campo\b/i.test(s)
  s = s.replace(/\s*\bpr[oó]ximo campo\b\s*/gi, ' ')
  s = s.replace(/\s*\bponto e v[ií]rgula\b/gi, ';')
  s = s.replace(/\s*\bv[ií]rgula\b/gi, ',')
  s = s.replace(/\s*\bponto final\b/gi, '.')
  s = s.replace(/\s*\bdois pontos\b/gi, ':')
  s = s.replace(/\s*\bponto de interroga[cç][aã]o\b/gi, '?')
  s = s.replace(/\s*\b(nova linha|pr[oó]xima linha|novo par[aá]grafo)\b\s*/gi, linhas ? '\n' : ' ')
  s = s.replace(/[ \t]+([,.;:?])/g, '$1').replace(/([,.;:?])(?=[^\s\n\d])/g, '$1 ').replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n')
  s = s.replace(/(^|[.?]\s+|\n)(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase())
  return { texto: s.replace(/^[ \t]+|[ \t]+$/g, ''), proximo }
}
export function juntar(base: string, t: string): string {
  if (!t) return base
  if (!base.trim()) return t.charAt(0).toUpperCase() + t.slice(1)
  if (/^[,.;:?\n]/.test(t) || /[\s\n]$/.test(base)) return base + t
  const cap = /[.?]\s*$/.test(base)
  return base + ' ' + (cap ? t.charAt(0).toUpperCase() + t.slice(1) : t)
}

