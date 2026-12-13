import { Ajuda } from './Ajuda'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { carimbarComDados } from './lib/imagem'
import { enderecoCadastro, enderecoDe, pontoDoEndereco, textoDistancia } from './lib/geo'
import { LIMITE_CHEGADA_M, distanciaM, novoId, type Midia, type Unidade } from './lib/modelo'
import { referenciaDoLocal, type Ponto } from './lib/referencia'

/*
 * B3-03 (dono 07/12, Modelo B "Cartão de chegada"): a vistoria nova só abre com a foto do LOCAL
 * (câmera de trás, nunca o vistoriador) e o GPS ligado. A foto sai com carimbo de data, hora e GPS
 * e abre o relatório. Mais de 300 m do ponto da unidade = "foto tirada fora da unidade".
 */
export type DadosChegada = { foto: Midia; arquivo: File; lat: number; lng: number; precisao?: number; em: string; distancia_m?: number; fora?: boolean; endereco?: string; referencia?: 'vistorias' | 'endereco' }
type Gps = { lat: number; lng: number; precisao: number }

function pegarGps(): Promise<Gps> {
  return new Promise((ok, erro) => {
    if (!('geolocation' in navigator)) { erro(new Error('Este aparelho não tem GPS.')); return }
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy }),
      (e) => erro(new Error(e.code === 1 ? 'A localização está bloqueada para o site. Libere a localização e toque em Tentar de novo.' : 'Não deu para achar a sua localização. Vá para um lugar aberto e toque em Tentar de novo.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  })
}

export function Chegada({ u, anteriores, cancelar, abrir }: { u: Unidade; anteriores: Ponto[]; cancelar: () => void; abrir: (d: DadosChegada) => void }) {
  const [gps, setGps] = useState<Gps | null>(null)
  const [erroGps, setErroGps] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [foto, setFoto] = useState<{ arq: File; url: string; em: Date; endereco: string | null } | null>(null)
  const [preparando, setPreparando] = useState(false)
  // Dono 13/12: a referência é o endereço do cadastro; as chegadas anteriores só refinam quando estão perto dele (lib/referencia).
  const [refEnd, setRefEnd] = useState<{ lat: number; lng: number } | null>(null)
  const [conferindo, setConferindo] = useState(true)
  const [endAqui, setEndAqui] = useState<string | null>(null)
  useEffect(() => { let vivo = true; setConferindo(true); void pontoDoEndereco(u).then((p) => { if (vivo) { setRefEnd(p); setConferindo(false) } }); return () => { vivo = false } }, [u.id])
  const refInfo = conferindo ? null : referenciaDoLocal(refEnd, anteriores)
  const ref = refInfo?.ponto ?? null
  const entrada = useRef<HTMLInputElement>(null)

  const buscar = async () => {
    setBuscando(true); setErroGps('')
    try { const g = await pegarGps(); setGps(g); void enderecoDe(g).then(setEndAqui) } catch (e) { setErroGps((e as Error).message) }
    setBuscando(false)
  }
  useEffect(() => { void buscar() }, [])
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url) }, [foto])

  const dist = gps && ref ? distanciaM(gps, ref) : undefined
  const fora = dist != null && dist > LIMITE_CHEGADA_M
  const semConferir = !conferindo && ref == null

  async function aoEscolher(f?: File) {
    if (!f) return
    setPreparando(true)
    // atualiza o GPS na hora da foto
    const g = await pegarGps().catch(() => gps)
    if (g) setGps(g)
    const em = new Date()
    const c = await carimbarComDados(f, u.name, 'Chegada à unidade', g ? { lat: g.lat, lng: g.lng } : null, em)
    if (c.endereco) setEndAqui(c.endereco)
    setFoto({ arq: c.arq, url: URL.createObjectURL(c.arq), em, endereco: c.endereco })
    setPreparando(false)
  }

  function confirmar() {
    if (!foto || !gps || conferindo) return
    const m: Midia = { id: novoId(), type: foto.arq.type, name: foto.arq.name, caption: 'Chegada à unidade', lat: gps.lat, lng: gps.lng, tirada_em: foto.em.toISOString() }
    abrir({ foto: m, arquivo: foto.arq, lat: gps.lat, lng: gps.lng, precisao: Math.round(gps.precisao), em: foto.em.toISOString(), distancia_m: dist, fora,
      ...(foto.endereco ? { endereco: foto.endereco } : {}), ...(dist != null && refInfo ? { referencia: refInfo.origem } : {}) })
  }

  const distTxt = dist == null ? '' : textoDistancia(dist)
  return createPortal(
    <div className="chegada-fundo no-print" role="dialog" aria-modal="true" aria-labelledby="chegada-tit">
      <div className="chegada">
        <header><b id="chegada-tit">Nova vistoria<Ajuda chave="chegada" /></b><span>{u.name}{u.district ? ` · ${u.district}` : ''}</span></header>
        <section className="chegada-passo">
          <h3>Foto do local</h3>
          <p>Fotografe a fachada ou a entrada. Use a câmera de trás: o vistoriador não aparece.</p>
          {foto
            ? <img className="chegada-foto" src={foto.url} alt="Foto do local com carimbo" />
            : <button type="button" className="chegada-tirar" disabled={!gps || preparando} onClick={() => entrada.current?.click()}>{preparando ? 'Preparando a foto…' : 'Tirar foto do local'}</button>}
          <input ref={entrada} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void aoEscolher(f) }} />
        </section>
        <div className="chegada-gps">
          {gps
            ? <span className={'gps ' + (fora || semConferir ? 'av' : 'ok')}><i />{conferindo ? `Conferindo o endereço da unidade… · precisão ${Math.round(gps.precisao)} m` : fora ? `Fora da unidade · ${distTxt}` : semConferir ? `Não deu para conferir o local · precisão ${Math.round(gps.precisao)} m` : `GPS ok · precisão ${Math.round(gps.precisao)} m · ${distTxt} da unidade`}</span>
            : <span className="gps av"><i />{buscando ? 'Procurando o GPS…' : 'GPS desligado'}</span>}
          {foto && <span>Foto conferida</span>}
        </div>
        {endAqui && <p className="chegada-end"><b>Você está em:</b> {endAqui}</p>}
        <p className="chegada-end"><b>Endereço da unidade:</b> {enderecoCadastro(u)}</p>
        {erroGps && <p className="falta-msg">{erroGps} <button type="button" onClick={() => void buscar()}>Tentar de novo</button></p>}
        {fora && <p className="chegada-aviso">Você está a {distTxt} {refInfo?.origem === 'vistorias' ? 'do local das vistorias anteriores' : 'do endereço da unidade'}. A vistoria pode ser aberta, mas o relatório vai mostrar "foto tirada fora da unidade".<Ajuda chave="fora" /></p>}
        <div className="chegada-botoes">
          <button type="button" className="primary" disabled={!foto || !gps || conferindo} onClick={confirmar}>Abrir a vistoria</button>
          {foto && <button type="button" onClick={() => { setFoto(null); entrada.current?.click() }}>Tirar outra foto</button>}
          <button type="button" className="link" onClick={cancelar}>Cancelar</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
