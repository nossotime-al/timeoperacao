import { Ajuda } from './Ajuda'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Gravador } from './Conversa'
import { Icone } from './Mesa'
import { carimbarComDados, localizacao } from './lib/imagem'
import { enderecoDe, pontoDoEndereco, textoDistancia } from './lib/geo'
import { enviarResposta, escutarRespostas } from './lib/formularios'
import { respostaRuim, type ModeloFormulario, type Pergunta, type Resposta } from './lib/formulariosCatalogo'
import { LIMITE_CHEGADA_M, distanciaM, novoId, type Perfil, type Unidade } from './lib/modelo'
import './formularios.css'

/*
 * B3-04 (dono 07/12, Modelo A "Cartões"): o técnico responde tocando. Cada pergunta num cartão com botões grandes,
 * foto e áudio só se quiser. O rascunho fica no aparelho; "Enviar" grava e já abre o próximo (outra casa, outra turma).
 */
type Valor = string | number | string[]
type Gps = { lat: number; lng: number; precisao: number }
type DadosEntrada = { arq: File; url: string; gps: Gps; em: number; endereco?: string; distancia_m?: number; fora?: boolean }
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
type Rascunho = { r: Record<string, Valor>; obs: string; unidade?: number }
const chaveRasc = (f: string) => `form-rasc:${f}`

export function FormularioTela({ f, outros, trocar, perfil, unidades, sair }: {
  f: ModeloFormulario; outros: ModeloFormulario[]; trocar: (id: string) => void
  perfil: Perfil | null; unidades: Unidade[]; sair?: () => void
}) {
  const inicial = useMemo<Rascunho>(() => { try { return JSON.parse(localStorage.getItem(chaveRasc(f.id)) || 'null') ?? { r: {}, obs: '' } } catch { return { r: {}, obs: '' } } }, [f.id])
  const [r, setR] = useState<Record<string, Valor>>(inicial.r)
  const [obs, setObs] = useState(inicial.obs)
  const [unidade, setUnidade] = useState<number | undefined>(inicial.unidade)
  const [fotos, setFotos] = useState<{ arq: File; url: string }[]>([])
  const [audios, setAudios] = useState<{ blob: Blob; dur: number; url: string }[]>([])
  const [gps, setGps] = useState<Gps | null>(null)
  const [endereco, setEndereco] = useState('')
  const [faltam, setFaltam] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [minhas, setMinhas] = useState<Resposta[]>([])
  const [entrada, setEntrada] = useState<DadosEntrada | null>(null)
  const [preparando, setPreparando] = useState(false)
  const [erroGps, setErroGps] = useState('')
  const entradaFoto = useRef<HTMLInputElement>(null)
  const camEntrada = useRef<HTMLInputElement>(null)
  const topo = useRef<HTMLDivElement>(null)

  useEffect(() => { setR(inicial.r); setObs(inicial.obs); setUnidade(inicial.unidade); setFotos([]); setAudios([]); setFaltam([]) }, [inicial])
  useEffect(() => { try { localStorage.setItem(chaveRasc(f.id), JSON.stringify({ r, obs, unidade })) } catch { /* cheio */ } }, [f.id, r, obs, unidade])
  useEffect(() => escutarRespostas(f.id, (l) => setMinhas(l.filter((x) => x.por === perfil?.id))), [f.id, perfil?.id])
  const buscarGps = () => { setErroGps(''); void pegarGps().then((g) => { setGps(g); void enderecoDe(g).then((e) => setEndereco(e ?? '')) }).catch((e) => { setGps(null); setErroGps((e as Error).message) }) }
  useEffect(buscarGps, [f.id])
  useEffect(() => () => { if (entrada) URL.revokeObjectURL(entrada.url) }, [entrada])

  /** Foto de entrada (como a chegada da vistoria): câmera de trás, GPS obrigatório, carimbo; longe da unidade = "fora". */
  async function aoEntrada(arq?: File) {
    if (!arq) return
    setPreparando(true)
    const g = await pegarGps().catch((e) => { setErroGps((e as Error).message); return null })
    if (!g) { setPreparando(false); return }
    setGps(g)
    const u = ativas.find((x) => x.id === unidade)
    const c = await carimbarComDados(arq, u?.name ?? '', `Entrada · ${f.nome}`, g)
    let distancia_m: number | undefined
    if (u) { const ref0 = await pontoDoEndereco(u); if (ref0) distancia_m = distanciaM(g, ref0) }
    if (c.endereco) setEndereco(c.endereco)
    setEntrada({ arq: c.arq, url: URL.createObjectURL(c.arq), gps: g, em: Date.now(), endereco: c.endereco ?? undefined, distancia_m, fora: distancia_m != null && distancia_m > LIMITE_CHEGADA_M })
    setPreparando(false)
  }

  const hojeIni = new Date(); hojeIni.setHours(0, 0, 0, 0)
  const hojeN = minhas.filter((x) => x.em >= hojeIni.getTime()).length
  const respondidas = f.perguntas.filter((p) => tem(r[p.id])).length
  const ativas = unidades.filter((u) => !u.arquivada).sort((a, b) => a.name.localeCompare(b.name))
  const marcar = (p: Pergunta, v: Valor) => { setR((x) => ({ ...x, [p.id]: v })); setFaltam((l) => l.filter((id) => id !== p.id)) }

  async function aoFoto(l: FileList | null) {
    for (const arq of Array.from(l ?? [])) {
      const nomeLocal = f.local === 'unidade' ? (ativas.find((u) => u.id === unidade)?.name ?? '') : endereco
      const g = await localizacao()
      const c = await carimbarComDados(arq, nomeLocal, f.nome, g ?? (gps ? { lat: gps.lat, lng: gps.lng } : null))
      setFotos((x) => [...x, { arq: c.arq, url: URL.createObjectURL(c.arq) }])
      setFaltam((l) => l.filter((id) => id !== '_fotos'))
    }
  }

  async function enviar() {
    const falta = f.perguntas.filter((p) => !p.opcional && !tem(r[p.id])).map((p) => p.id)
    if (f.local === 'unidade' && unidade == null) falta.unshift('_unidade')
    if (f.foto !== 'opcional' && !fotos.length) falta.push('_fotos')
    setFaltam(falta)
    if (!entrada) { setAviso('Tire a foto de entrada do local para começar.'); return }
    if (falta.length) { setAviso(`Falta preencher ${falta.length} ${falta.length === 1 ? 'item' : 'itens'} (em vermelho).`); document.getElementById('fq-' + falta[0])?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    setEnviando(true); setAviso('')
    try {
      const u = ativas.find((x) => x.id === unidade)
      await enviarResposta({
        id: novoId(), form: f.id, por_nome: perfil?.name || perfil?.email || '', em: Date.now(),
        lat: entrada.gps.lat, lng: entrada.gps.lng, precisao: Math.round(entrada.gps.precisao), ...(entrada.endereco || endereco ? { endereco: entrada.endereco || endereco } : {}),
        ...(u ? { unidade_id: u.id, unidade_nome: u.name } : {}), r, ...(obs.trim() ? { obs: obs.trim() } : {}),
      }, { arq: entrada.arq, lat: entrada.gps.lat, lng: entrada.gps.lng, precisao: Math.round(entrada.gps.precisao), em: entrada.em,
        ...(entrada.endereco ? { endereco: entrada.endereco } : {}), ...(entrada.distancia_m != null ? { distancia_m: entrada.distancia_m, fora: !!entrada.fora } : {}) },
      fotos.map((x) => x.arq), audios.map(({ blob, dur }) => ({ blob, dur })))
      fotos.forEach((x) => URL.revokeObjectURL(x.url)); audios.forEach((x) => URL.revokeObjectURL(x.url))
      setR({}); setObs(''); setFotos([]); setAudios([]); setFaltam([]); setEntrada(null)
      try { localStorage.removeItem(chaveRasc(f.id)) } catch { /* nada */ }
      setAviso('Enviado. Para o próximo, tire a foto de entrada do novo local.')
      buscarGps()
      topo.current?.scrollIntoView({ behavior: 'smooth' })
    } catch (e) {
      setAviso('Não foi possível enviar agora. O rascunho continua guardado neste aparelho. ' + ((e as Error).message || ''))
    } finally { setEnviando(false) }
  }

  return (
    <div className="fq" style={{ '--fc': f.cor } as CSSProperties} ref={topo}>
      <header className="fq-topo">
        {sair && <button type="button" className="fq-volta" onClick={sair} aria-label="Voltar"><Icone n="volta" t={18} /></button>}
        <div><b>{f.nome}</b><span>{f.local === 'unidade' ? (ativas.find((u) => u.id === unidade)?.name ?? 'Escolha o local') : (endereco || (gps ? 'Procurando o endereço…' : 'Procurando o GPS…'))} · {respondidas} de {f.perguntas.length}</span></div>
        <small className="fq-hoje"><b>{hojeN}</b> hoje</small>
      </header>
      {outros.length > 1 && (
        <div className="fq-chips">{outros.map((o) => <button key={o.id} type="button" className={o.id === f.id ? 'on' : ''} style={{ '--fc': o.cor } as CSSProperties} onClick={() => trocar(o.id)}>{o.nome}</button>)}</div>
      )}
      <div className="fq-corpo">
        {f.local === 'unidade' && (
          <div id="fq-_unidade" className={'fq-cart' + (faltam.includes('_unidade') ? ' falta' : '')}>
            <b>Local</b>
            <select value={unidade ?? ''} onChange={(e) => { setUnidade(e.target.value ? Number(e.target.value) : undefined); setEntrada(null); setFaltam((l) => l.filter((x) => x !== '_unidade')) }}>
              <option value="">Escolha…</option>
              {ativas.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
        )}
        <div id="fq-_entrada" className={'fq-cart fq-entrada' + (entrada ? ' feita' : '')}>
          <b>Foto de entrada do local<Ajuda chave="foto-entrada" /></b>
          {entrada ? <>
            <img src={entrada.url} alt="Foto de entrada com carimbo" />
            <span className={'fq-gps ' + (entrada.fora ? 'av' : 'ok')}>{entrada.fora ? `Fora da unidade · ${textoDistancia(entrada.distancia_m!)}` : `GPS ok · precisão ${Math.round(entrada.gps.precisao)} m${entrada.distancia_m != null ? ` · ${textoDistancia(entrada.distancia_m)} da unidade` : ''}`}</span>
            {entrada.endereco && <small>{entrada.endereco}</small>}
            <button type="button" className="fq-link" onClick={() => camEntrada.current?.click()}>Tirar outra</button>
          </> : <>
            <p>Fotografe a fachada ou o local. Use a câmera de trás: quem preenche não aparece. Sem a foto e o GPS o formulário não abre.</p>
            <button type="button" className="fq-tirar" disabled={preparando || (f.local === 'unidade' && unidade == null)} onClick={() => camEntrada.current?.click()}>
              <Icone n="camera" t={20} />{preparando ? 'Preparando a foto…' : f.local === 'unidade' && unidade == null ? 'Escolha o local acima' : 'Tirar foto de entrada'}</button>
            <span className={'fq-gps ' + (gps ? 'ok' : 'av')}>{gps ? `GPS ok · precisão ${Math.round(gps.precisao)} m` : erroGps || 'Procurando o GPS…'}</span>
            {erroGps && <button type="button" className="fq-link" onClick={buscarGps}>Tentar de novo</button>}
          </>}
          <input ref={camEntrada} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; void aoEntrada(a) }} />
        </div>
        {entrada && f.perguntas.map((p) => <CartaoPergunta key={p.id} p={p} v={r[p.id]} falta={faltam.includes(p.id)} marcar={(v) => marcar(p, v)} />)}
        {entrada && <div id="fq-_fotos" className={'fq-cart' + (faltam.includes('_fotos') ? ' falta' : '')}>
          <b>{f.foto === 'opcional' ? 'Fotos ou áudio (se quiser)' : 'Fotos (pelo menos 1) e áudio se quiser'}</b>
          <div className="fq-midia">
            <button type="button" onClick={() => entradaFoto.current?.click()}><Icone n="camera" t={18} />Foto</button>
            <Gravador aoTerminar={(_t, blob, dur) => { if (blob) setAudios((x) => [...x, { blob, dur, url: URL.createObjectURL(blob) }]) }} />
          </div>
          <input ref={entradaFoto} type="file" accept="image/*" multiple hidden onChange={(e) => { const l = e.target.files; void aoFoto(l).then(() => { e.target.value = '' }) }} />
          {fotos.length > 0 && <div className="fq-fotos">{fotos.map((x, i) => (
            <span key={x.url}><img src={x.url} alt={`Foto ${i + 1}`} /><button type="button" aria-label="Apagar foto" onClick={() => { URL.revokeObjectURL(x.url); setFotos((l) => l.filter((_, j) => j !== i)) }}><Icone n="lixo" t={13} /></button></span>
          ))}</div>}
          {audios.length > 0 && <div className="fq-audios">{audios.map((a, i) => (
            <span key={a.url}><audio src={a.url} controls preload="none" /><button type="button" aria-label="Apagar áudio" onClick={() => { URL.revokeObjectURL(a.url); setAudios((l) => l.filter((_, j) => j !== i)) }}><Icone n="lixo" t={13} /></button></span>
          ))}</div>}
          <textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Observação (se quiser)" rows={2} />
        </div>}
        {aviso && <p className={'fq-aviso' + (aviso.startsWith('Enviado') ? ' ok' : '')} role="status">{aviso}</p>}
      </div>
      <div className="fq-barra">
        <button type="button" className="fq-bt" onClick={() => { setAviso('Rascunho guardado neste aparelho.'); sair?.() }}>Rascunho</button>
        <button type="button" className="fq-bt p" disabled={enviando || !entrada} onClick={() => void enviar()}>{enviando ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </div>
  )
}

const tem = (v: Valor | undefined) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)

function CartaoPergunta({ p, v, falta, marcar }: { p: Pergunta; v: Valor | undefined; falta: boolean; marcar: (v: Valor) => void }) {
  const ops = p.opcoes ?? (p.tipo === 'sim_nao' ? ['Sim', 'Não'] : [])
  return (
    <div id={'fq-' + p.id} className={'fq-cart' + (falta ? ' falta' : '')}>
      <b>{p.texto}{p.opcional ? <small> (se houver)</small> : null}</b>
      {(p.tipo === 'sim_nao' || p.tipo === 'escolha') && (
        <div className="fq-ops">{ops.map((o) => <button key={o} type="button" className={v === o ? (respostaRuim(p, o) ? 'ruim' : 'on') : ''} onClick={() => marcar(o)}>{o}</button>)}</div>
      )}
      {p.tipo === 'varias' && (
        <div className="fq-ops">{ops.map((o) => {
          const l = Array.isArray(v) ? v : []
          const on = l.includes(o)
          return <button key={o} type="button" className={on ? (respostaRuim(p, [o]) ? 'ruim' : 'on') : ''} onClick={() => marcar(on ? l.filter((x) => x !== o) : [...l, o])}>{o}</button>
        })}</div>
      )}
      {p.tipo === 'numero' && (
        <div className="fq-num">
          <button type="button" aria-label="Menos" onClick={() => marcar(Math.max(0, Number(v ?? 0) - 1))}>−</button>
          <input inputMode="numeric" value={v === undefined ? '' : String(v)} placeholder="0" onChange={(e) => { const n = e.target.value.replace(/\D/g, ''); marcar(n === '' ? '' : Number(n)) }} aria-label={p.texto} />
          <button type="button" aria-label="Mais" onClick={() => marcar(Number(v ?? 0) + 1)}>+</button>
        </div>
      )}
      {p.tipo === 'texto' && <input className="fq-txt" value={typeof v === 'string' ? v : ''} onChange={(e) => marcar(e.target.value)} placeholder="Escreva aqui" />}
    </div>
  )
}
