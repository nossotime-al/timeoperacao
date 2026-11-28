import { resumir } from './analise'
import { dataBR, descricaoDoAmbiente, type Unidade, type Vistoria } from './modelo'
import { CFG } from '../config'

/** Resumo do relatório em texto para o WhatsApp. Péssimo aparece primeiro, em alerta vermelho, com a categoria. */
export function resumoWhatsApp(v: Vistoria, u: Unidade | undefined): string {
  const r = resumir(v)
  const pessimos = v.rooms.filter((x) => x.situacao === 'Péssimo')
  const regulares = v.rooms.filter((x) => x.situacao === 'Regular')
  const bons = v.rooms.filter((x) => x.situacao === 'Bom')
  const linhas = [
    `*${CFG.titulo} · ${CFG.secretaria}*`,
    `*${u?.name ?? 'Unidade'}*`,
    `${u?.district ? u.district + ' · ' : ''}Inspeção de ${dataBR(v.inspected_on)} · ${v.inspector}`,
    `Classificação: *${r.nivel.nome}* (${bons.length} bons, ${regulares.length} regulares, ${pessimos.length} péssimos)`,
  ]
  if (pessimos.length) {
    linhas.push('', '🚨 *ALERTA CRÍTICO · PÉSSIMO*')
    for (const a of pessimos) linhas.push(`🔴 *${a.name}*${a.categoria_problema ? ` · ${a.categoria_problema}` : ''}${descricaoDoAmbiente(v, a) ? `: ${descricaoDoAmbiente(v, a)}` : ''}`)
  }
  if (regulares.length) {
    linhas.push('', '🟡 *Regular*')
    for (const a of regulares) linhas.push(`• ${a.name}${descricaoDoAmbiente(v, a) ? `: ${descricaoDoAmbiente(v, a)}` : ''}`)
  }
  if (bons.length) linhas.push('', `🟢 Bom: ${bons.map((a) => a.name).join(', ')}`)
  return linhas.join('\n')
}

export function abrirWhatsApp(texto: string) {
  window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener')
}
