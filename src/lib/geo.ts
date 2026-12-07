import { CFG } from '../config'
import type { Unidade } from './modelo'

/*
 * Dono 07/12: o carimbo da foto mostra o ENDEREÇO de verdade (rua, número, bairro, cidade) e a distância até a
 * unidade já aparece na 1ª vistoria, pelo endereço do cadastro. Usa o OpenStreetMap (Nominatim), grátis,
 * com memória no aparelho para não perguntar duas vezes a mesma coisa.
 */
type Ponto = { lat: number; lng: number }
const BASE = 'https://nominatim.openstreetmap.org'

function guardado<T>(chave: string): T | undefined {
  try { const s = localStorage.getItem(chave); return s ? (JSON.parse(s) as T) : undefined } catch { return undefined }
}
function guardar(chave: string, v: unknown) { try { localStorage.setItem(chave, JSON.stringify(v)) } catch { /* cheio */ } }

async function buscarJson(url: string, ms = 6000): Promise<any> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Accept-Language': 'pt-BR' } })
    if (!r.ok) throw new Error('geo ' + r.status)
    return await r.json()
  } finally { clearTimeout(t) }
}

/** Endereço do ponto: "Rua X, 123 · Bairro · Cidade/UF". Sem internet ou sem resposta: null (o carimbo fica só com o GPS). */
export async function enderecoDe(p: Ponto | null): Promise<string | null> {
  if (!p) return null
  const chave = `geo-rev2:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
  const ja = guardado<string>(chave)
  if (ja) return ja
  try {
    const j = await buscarJson(`${BASE}/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=pt-BR&lat=${p.lat}&lon=${p.lng}`)
    const a = j?.address ?? {}
    const rua = a.road ?? a.pedestrian ?? a.footway ?? a.residential ?? a.path ?? a.square
    const num = a.house_number
    const bairro = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district ?? a.hamlet
    const cidade = a.city ?? a.town ?? a.village ?? a.municipality
    const uf = (a['ISO3166-2-lvl4'] as string | undefined)?.split('-')[1] ?? a.state
    // dono 07/12: bairro com o mesmo nome da cidade (ex.: Barra de São Miguel) aparece uma vez só
    const igual = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()
    const bairroOk = bairro && !igual(bairro, cidade) && !igual(bairro, rua) ? bairro : null
    const partes = [rua ? (num ? `${rua}, ${num}` : rua) : null, bairroOk, cidade ? (uf ? `${cidade}/${uf}` : cidade) : null].filter(Boolean)
    const txt = partes.length ? partes.join(' · ') : (j?.display_name as string | undefined)?.split(',').slice(0, 4).join(',') ?? null
    if (txt) guardar(chave, txt)
    return txt
  } catch { return null }
}

/** Endereço do cadastro limpo (sem CEP e sem observações), com a cidade do cliente. */
export function enderecoCadastro(u: Unidade): string {
  const end = (u.address ?? '').replace(/\([^)]*\)/g, '').replace(/,?\s*CEP:?\s*[\d.-]+/i, '').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()
  if (!end) return `${CFG.cidade} – ${CFG.uf}`
  return end.toLowerCase().includes(CFG.cidade.toLowerCase()) ? end : `${end}, ${CFG.cidade} – ${CFG.uf}`
}

/**
 * Ponto da unidade pelo endereço do cadastro (para a distância já na 1ª vistoria). Tenta o endereço inteiro,
 * depois só rua + bairro + cidade, depois o nome da unidade na cidade.
 */
export async function pontoDoEndereco(u: Unidade): Promise<Ponto | null> {
  const chave = `geo-uni:${u.id}:${u.address ?? ''}`
  const ja = guardado<Ponto | 0>(chave)
  if (ja !== undefined) return ja || null
  const end = enderecoCadastro(u)
  const semNumero = end.replace(/,?\s*(n[ºo°.]?\s*)?\d+[a-z]?\b/gi, '').replace(/\s+/g, ' ')
  const tentativas = [end, semNumero, [u.name, u.district, CFG.cidade, CFG.uf].filter(Boolean).join(', ')]
  for (const q of [...new Set(tentativas)]) {
    try {
      const j = await buscarJson(`${BASE}/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(q)}`)
      const r = Array.isArray(j) ? j[0] : null
      if (r) { const p = { lat: Number(r.lat), lng: Number(r.lon) }; guardar(chave, p); return p }
    } catch { return null }
  }
  guardar(chave, 0)
  return null
}

export const textoDistancia = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`)
