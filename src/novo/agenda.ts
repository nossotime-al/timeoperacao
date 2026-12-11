import { useEffect, useState } from 'react'

/*
 * Agenda de revisitas (etapa 6). Nasce do "Agendar" de um local regular no Início (linha 3) e aparece nos Ajustes.
 * Fica neste aparelho (como o roteiro do app de hoje); nada vai ao banco. O agendamento pode ir para a agenda
 * do celular como arquivo de calendário (.ics), gerado aqui mesmo, sem internet.
 */
export type TipoVisita = 'avisada' | 'surpresa'
export type Agendada = { id: string; orgao: string; sigla: string; local: string; quando: string; tipo: TipoVisita; motivo: string; criada: number }
export type Alvo = { orgao: string; sigla: string; local: string; motivo: string }

const CHAVE = 'nv-agenda'
const EVENTO = 'nv-agenda'
export function lerAgenda(): Agendada[] {
  try { const l = JSON.parse(localStorage.getItem(CHAVE) || '[]') as Agendada[]; return Array.isArray(l) ? l : [] } catch { return [] }
}
function gravar(l: Agendada[]) {
  try { localStorage.setItem(CHAVE, JSON.stringify(l)) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event(EVENTO))
}
/** Só as que ainda vão acontecer (ou de hoje), em ordem de data. */
export const proximas = (l: Agendada[]) => {
  const hoje = isoDia(new Date())
  return l.filter((a) => a.quando.slice(0, 10) >= hoje).sort((a, z) => a.quando.localeCompare(z.quando))
}
export const doLocal = (l: Agendada[], orgao: string, local: string) => proximas(l).find((a) => a.orgao === orgao && a.local === local) ?? null

/** Agenda ou remarca (um local tem um agendamento por vez). Devolve o que ficou. */
export function agendar(alvo: Alvo, quando: string, tipo: TipoVisita): Agendada {
  const l = lerAgenda().filter((a) => !(a.orgao === alvo.orgao && a.local === alvo.local))
  const a: Agendada = { id: 'ag-' + Date.now().toString(36), ...alvo, quando, tipo, criada: Date.now() }
  gravar([...l, a])
  return a
}
export function cancelar(id: string) { gravar(lerAgenda().filter((a) => a.id !== id)) }
/** Desfazer: devolve a lista exatamente como estava. */
export function restaurar(l: Agendada[]) { gravar(l) }

export function useAgenda(): Agendada[] {
  const [l, setL] = useState(lerAgenda)
  useEffect(() => {
    const f = () => setL(lerAgenda())
    addEventListener(EVENTO, f); addEventListener('storage', f)
    return () => { removeEventListener(EVENTO, f); removeEventListener('storage', f) }
  }, [])
  return l
}

// ---------------------------------------------------------------- datas
export const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const deIso = (iso: string) => { const [a, m, d] = iso.slice(0, 10).split('-').map(Number); return new Date(a, m - 1, d) }
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
/** Os próximos n dias, começando amanhã. */
export function proximosDias(n = 14): { iso: string; sem: string; dia: number; mes: string; fimDeSemana: boolean }[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i + 1)
    return { iso: isoDia(d), sem: SEM[d.getDay()], dia: d.getDate(), mes: MES[d.getMonth()], fimDeSemana: d.getDay() === 0 || d.getDay() === 6 }
  })
}
/** "9h", "9h30", "14h". */
export const horaCurta = (hhmm: string) => { const [h, m] = hhmm.split(':'); return `${Number(h)}h${m && m !== '00' ? m : ''}` }
/** "amanhã", "qui, 12 dez" */
export function diaFalado(iso: string) {
  const d = deIso(iso), hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const dif = Math.round((d.getTime() - hoje.getTime()) / 86400000)
  if (dif === 0) return 'hoje'
  if (dif === 1) return 'amanhã'
  return `${SEM[d.getDay()]}, ${d.getDate()} ${MES[d.getMonth()]}`
}
export const quandoFalado = (a: Pick<Agendada, 'quando'>) => `${diaFalado(a.quando)} às ${horaCurta(a.quando.slice(11, 16))}`
/** Outro agendamento no mesmo dia, a menos de 90 minutos. */
export function choque(l: Agendada[], quando: string, ignorar?: string) {
  const t = Date.parse(quando)
  return proximas(l).find((a) => a.id !== ignorar && a.quando.slice(0, 10) === quando.slice(0, 10) && Math.abs(Date.parse(a.quando) - t) < 90 * 60000) ?? null
}

// ---------------------------------------------------------------- agenda do celular (.ics)
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const carimbo = (iso: string, mais = 0) => { const d = new Date(Date.parse(iso) + mais * 60000); return `${isoDia(d).replace(/-/g, '')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00` }
export function ics(a: Agendada): string {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nosso Time//Time em Campo//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${a.id}@timeemcampo`, `DTSTAMP:${agora}`, `DTSTART:${carimbo(a.quando)}`, `DTEND:${carimbo(a.quando, 60)}`,
    `SUMMARY:${esc(`Vistoria ${a.tipo === 'surpresa' ? 'surpresa' : 'avisada'} · ${a.local}`)}`,
    `DESCRIPTION:${esc(`${a.sigla}. Revisita: ${a.motivo}. Agendada no Time em Campo.`)}`,
    `LOCATION:${esc(a.local)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT30M', `DESCRIPTION:${esc('Vistoria em 30 minutos')}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
/** Entrega o arquivo de calendário: compartilhar no celular (abre a agenda), senão baixar. */
export async function porNaAgenda(a: Agendada): Promise<'compartilhado' | 'baixado'> {
  const nome = `vistoria-${a.quando.slice(0, 10)}.ics`
  const arq = new File([ics(a)], nome, { type: 'text/calendar' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [arq] }) && nav.share) {
    try { await nav.share({ files: [arq], title: `Vistoria · ${a.local}` }); return 'compartilhado' } catch (e) { if ((e as Error).name === 'AbortError') return 'compartilhado' }
  }
  const url = URL.createObjectURL(arq)
  const el = document.createElement('a'); el.href = url; el.download = nome; document.body.appendChild(el); el.click(); el.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'baixado'
}
