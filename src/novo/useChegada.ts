import { useEffect, useRef, useState } from 'react'
import type { DadosChegada } from '../Chegada'
import { DEMO } from '../lib/firebase'
import { enderecoDe, pontoDoEndereco, textoDistancia } from '../lib/geo'
import { carimbarComDados } from '../lib/imagem'
import { prepararRostos } from '../lib/rostos'
import { LIMITE_CHEGADA_M, distanciaM, novoId, type Midia } from '../lib/modelo'
import { referenciaDoLocal, type Referencia } from '../lib/referencia'
import type { Local, Ponto } from './locais'

/*
 * Chegada com as mesmas regras do app de hoje (Chegada.tsx, B3-03 do dono 07/12):
 *  - GPS de alta precisão; referência = o endereço do cadastro (dono 13/12), refinado pelas chegadas anteriores
 *    só quando elas ficam perto do endereço (lib/referencia). Sem o endereço no mapa e sem chegadas que concordem,
 *    o local fica "sem conferência": nunca aparece como "no local" por falta de dado;
 *  - mais de 300 m = "foto tirada fora da unidade" (a vistoria abre, o relatório avisa);
 *  - foto do local pela câmera de trás, com o carimbo de data, hora, endereço e GPS (carimbarComDados).
 * Acima do de hoje: o GPS fica acompanhando enquanto a tela está aberta (a distância se atualiza andando)
 * e a precisão aparece em metros. Ponto avulso não tem referência: vale o GPS do momento.
 * Só na prévia (?demo): posição e foto de exemplo, porque a moldura da prévia pode bloquear GPS e câmera.
 */
export type Gps = Ponto & { precisao: number }
export type FotoChegada = { arq: File; url: string; em: Date; endereco: string | null; galeria: boolean }

const erroDoGps = (code: number) => code === 1
  ? 'A localização está bloqueada para o site. Libere a localização e toque em Tentar de novo.'
  : 'Não deu para achar a sua localização. Vá para um lugar aberto e toque em Tentar de novo.'

export function useChegada(l: Local) {
  useEffect(() => { const t = setTimeout(() => void prepararRostos(), 1500); return () => clearTimeout(t) }, []) // sugestão 35
  const [gps, setGps] = useState<Gps | null>(null)
  const [erroGps, setErroGps] = useState('')
  const [buscando, setBuscando] = useState(true)
  const [foto, setFoto] = useState<FotoChegada | null>(null)
  const [preparando, setPreparando] = useState(false)
  const [refEnd, setRefEnd] = useState<Ponto | null>(null)
  const [endAqui, setEndAqui] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const [simulado, setSimulado] = useState(false)
  const gpsRef = useRef<Gps | null>(null)
  gpsRef.current = gps

  // dono 13/12: o endereço do cadastro é sempre lido e é ele que manda (na prévia, os locais de exemplo já têm o ponto)
  const [conferindo, setConferindo] = useState(!l.avulso && !DEMO)
  useEffect(() => {
    if (l.avulso || DEMO) { setConferindo(false); return }
    let vivo = true
    setConferindo(true); setRefEnd(null)
    void pontoDoEndereco(l.unidade).then((p) => { if (vivo) { setRefEnd(p); setConferindo(false) } })
    return () => { vivo = false }
  }, [l.id])
  const refInfo: Referencia | null = l.avulso ? null
    : DEMO ? (l.referencia ? { ponto: l.referencia, origem: 'vistorias' } : null)
    : conferindo ? null : referenciaDoLocal(refEnd, l.anteriores ?? [])
  const ref = refInfo?.ponto ?? null

  // GPS acompanhando enquanto a chegada está aberta
  useEffect(() => {
    if (simulado) return
    if (!('geolocation' in navigator)) { setErroGps('Este aparelho não tem GPS.'); setBuscando(false); return }
    setBuscando(true); setErroGps('')
    let primeiro = true
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const g = { lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy }
        setGps(g); setBuscando(false); setErroGps('')
        if (primeiro) { primeiro = false; void enderecoDe(g).then((e) => { if (e) setEndAqui(e) }) }
      },
      (e) => { setBuscando(false); if (!gpsRef.current) setErroGps(erroDoGps(e.code)) },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [tentativa, simulado])

  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url) }, [foto])

  const dist = gps && ref ? distanciaM(gps, ref) : undefined
  const fora = dist != null && dist > LIMITE_CHEGADA_M
  /** dentro do raio de verdade: há ponto do local e a distância foi medida */
  const noLocal = !l.avulso && dist != null && !fora
  /** o endereço não foi achado no mapa e não há chegadas anteriores que concordem: não dá para dizer onde fica o local */
  const semConferir = !l.avulso && !conferindo && ref == null

  async function usarFoto(f?: File) {
    if (!f) return
    setPreparando(true)
    const g = gpsRef.current
    const em = new Date()
    const c = await carimbarComDados(f, l.unidade.name, 'Chegada à unidade', g ? { lat: g.lat, lng: g.lng } : null, em)
    if (c.endereco) setEndAqui(c.endereco)
    setFoto({ arq: c.arq, url: URL.createObjectURL(c.arq), em, endereco: c.endereco, galeria: c.galeria })
    setPreparando(false)
  }

  function dados(): DadosChegada | null {
    if (!foto || !gps || conferindo) return null
    const m: Midia = { id: novoId(), type: foto.arq.type, name: foto.arq.name, caption: 'Chegada à unidade', lat: gps.lat, lng: gps.lng, tirada_em: foto.em.toISOString() }
    return {
      foto: m, arquivo: foto.arq, lat: gps.lat, lng: gps.lng, precisao: Math.round(gps.precisao), em: foto.em.toISOString(), distancia_m: dist, fora,
      ...(foto.endereco ? { endereco: foto.endereco } : {}), ...(dist != null && refInfo ? { referencia: refInfo.origem } : {}),
    }
  }

  // ---- só na prévia
  function simular(dentro: boolean) {
    const base = ref ?? { lat: -9.6658, lng: -35.7353 }
    const passo = dentro ? 0.00035 : 0.0068 // ~40 m ou ~760 m
    setSimulado(true); setErroGps(''); setBuscando(false)
    setGps({ lat: base.lat + passo, lng: base.lng + passo / 2, precisao: dentro ? 6 : 9 })
    setEndAqui(dentro ? enderecoExemplo(l) : 'Rua de exemplo, a alguns quarteirões do local · Maceió/AL')
  }
  async function fotoExemplo() { void usarFoto(await desenharFachada(l)) }

  return {
    gps, erroGps, buscando, foto, preparando, endAqui, ref, dist, fora, noLocal, semConferir, conferindo, limite: LIMITE_CHEGADA_M,
    distTxt: dist == null ? '' : textoDistancia(dist),
    referenciaDe: refInfo?.origem === 'vistorias' ? 'do local das vistorias anteriores' : 'do endereço do local',
    pronto: Boolean(foto && gps && !conferindo),
    tentarDeNovo: () => { setSimulado(false); setTentativa((n) => n + 1) },
    usarFoto, descartarFoto: () => setFoto(null), dados,
    previa: DEMO, simular, fotoExemplo,
  }
}
export type Chegada = ReturnType<typeof useChegada>

const enderecoExemplo = (l: Local) => `${l.endereco.split(',')[0]} · Maceió/AL`

/** Só na prévia: uma fachada desenhada, para mostrar o carimbo de verdade sem câmera. */
async function desenharFachada(l: Local): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 1200; c.height = 900
  const g = c.getContext('2d')!
  const ceu = g.createLinearGradient(0, 0, 0, 900)
  ceu.addColorStop(0, '#7fb6e6'); ceu.addColorStop(0.55, '#cfe4f5'); ceu.addColorStop(0.56, '#9aa3ab'); ceu.addColorStop(1, '#6f777e')
  g.fillStyle = ceu; g.fillRect(0, 0, 1200, 900)
  g.fillStyle = '#f2efe8'; g.fillRect(140, 230, 920, 400)
  g.fillStyle = '#d9d3c7'; g.fillRect(140, 600, 920, 30)
  g.fillStyle = '#1f4f7a'; g.fillRect(140, 200, 920, 60)
  g.fillStyle = '#fff'; g.font = '600 34px system-ui, sans-serif'; g.textBaseline = 'middle'
  g.fillText(l.nome.slice(0, 44), 170, 231)
  g.fillStyle = '#8fb3cf'
  for (let i = 0; i < 6; i++) g.fillRect(190 + i * 140, 300, 90, 110)
  g.fillStyle = '#5b4636'; g.fillRect(540, 440, 120, 190)
  g.fillStyle = '#3d6b3a'
  for (const x of [60, 1110]) { g.beginPath(); g.arc(x, 520, 90, 0, Math.PI * 2); g.fill() }
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.86))
  return new File([blob ?? new Blob()], 'fachada-exemplo.jpg', { type: 'image/jpeg', lastModified: Date.now() })
}
