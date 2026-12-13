/*
 * Dono 13/12: "o GPS e o sistema não estão observando o local correto; tem que ler o endereço do equipamento e
 * comparar com o local que o usuário está". Vale para todo o Time em Campo.
 *
 * Antes, o ponto do local era a média das chegadas e das fotos das vistorias anteriores, e o endereço do cadastro
 * só entrava na 1ª vistoria. Uma vistoria feita longe (fotos de outra cidade, foto da galeria, chegada já com o
 * ponto errado) virava o "ponto da unidade", e quem estava nesse outro lugar aparecia como "no local".
 *
 * Agora o endereço do cadastro manda: as chegadas anteriores só refinam o ponto quando estão perto do endereço.
 * Sem o endereço no mapa, o local fica sem conferência (nunca "no local" por falta de dado), porque sem o endereço
 * não há como saber se as vistorias anteriores foram feitas no lugar certo.
 */
export type Ponto = { lat: number; lng: number }
export type Referencia = { ponto: Ponto; origem: 'endereco' | 'vistorias' }

/** Chegadas anteriores mais longe que isso do endereço não contam (o geocódigo de rua pode errar algumas centenas de metros). */
export const RAIO_CONFERE_M = 1000

export function distanciaM(a: Ponto, b: Ponto): number {
  const R = 6371000, rad = (x: number) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}

export const pontoValido = (p: { lat?: number; lng?: number } | null | undefined): p is Ponto =>
  !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && isFinite(p.lat) && isFinite(p.lng)
  && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && !(p.lat === 0 && p.lng === 0)

const media = (pts: Ponto[]): Ponto => ({ lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length })

/** Mediana de cada eixo: um ponto que não é puxado por um ou dois pontos de outra cidade. */
function mediana(pts: Ponto[]): Ponto {
  const m = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }
  return { lat: m(pts.map((p) => p.lat)), lng: m(pts.map((p) => p.lng)) }
}

/**
 * Ponto do local para conferir a chegada: média das chegadas anteriores que ficam a até 1 km do endereço do cadastro;
 * sem nenhuma, o próprio endereço. Sem o endereço no mapa: null (não dá para conferir).
 */
export function referenciaDoLocal(endereco: Ponto | null, anteriores: Ponto[]): Referencia | null {
  if (!pontoValido(endereco)) return null
  const perto = anteriores.filter(pontoValido).filter((p) => distanciaM(p, endereco) <= RAIO_CONFERE_M)
  return perto.length ? { ponto: media(perto), origem: 'vistorias' } : { ponto: endereco, origem: 'endereco' }
}

/** Só para ordenar a lista "Perto de mim": onde a maioria das vistorias anteriores foi feita (null se não concordam). */
export function centroDasVistorias(anteriores: Ponto[]): Ponto | null {
  const pts = anteriores.filter(pontoValido)
  if (!pts.length) return null
  const centro = mediana(pts)
  const juntos = pts.filter((p) => distanciaM(p, centro) <= RAIO_CONFERE_M)
  if (juntos.length * 2 <= pts.length) return null
  return media(juntos)
}

/**
 * Pontos das vistorias anteriores do local: a chegada que ficou dentro do raio; nas vistorias antigas, sem chegada,
 * as fotos com GPS. Chegada marcada como fora NÃO entra, nem as fotos dessa vistoria (foram tiradas fora do local).
 */
export function pontosDaUnidade(vistorias: { unit_id: number; chegada?: { lat: number; lng: number; fora?: boolean }; photos?: { lat?: number; lng?: number }[] }[], unitId: number): Ponto[] {
  const pts: Ponto[] = []
  for (const v of vistorias) {
    if (v.unit_id !== unitId) continue
    if (v.chegada) { if (!v.chegada.fora && pontoValido(v.chegada)) pts.push({ lat: v.chegada.lat, lng: v.chegada.lng }); continue }
    for (const m of v.photos ?? []) if (pontoValido(m)) pts.push({ lat: m.lat, lng: m.lng })
  }
  return pts
}
