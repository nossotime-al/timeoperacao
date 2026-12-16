import { Ajuda } from './Ajuda'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from './Mesa'
import { AjudaMicrofone } from './Microfone'
import { pegarFluxo, soltarAgora, soltarDepois } from './lib/microfone'
import { useUrlMidia } from './ui'
import { urlFotoDrive } from './lib/drive'
import { novoId, type Ambiente, type Fala, type Midia } from './lib/modelo'

/*
 * B3-02 (dono 07/12, Modelo B "Conversa"): na vistoria nova, cada ambiente é uma conversa.
 * O vistoriador fala (só grava; a IA transforma em texto no "Gerar relatório"), tira fotos e escreve.
 * Não escolhe nota: quem dá Bom, Regular ou Péssimo é a IA, só quando ele aperta "Gerar relatório".
 * Para fechar o ambiente basta 1 áudio ou 1 foto.
 */


const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Botão "Falar": só grava o áudio. A IA transforma em texto no "Gerar relatório" (decisão do dono 07/12). */
const SEM_GRAVADOR = 'O navegador não liberou o gravador.'

/** Gravador simples: MediaRecorder quando existe; se não (alguns navegadores do iPhone), grava WAV leve (8 kHz, mono). */
type Gravacao = { parar: () => Promise<Blob | null> }
function gravarWav(stream: MediaStream, ctx: AudioContext): Gravacao {
  const fonte = ctx.createMediaStreamSource(stream)
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const partes: Float32Array[] = []
  proc.onaudioprocess = (e) => { partes.push(new Float32Array(e.inputBuffer.getChannelData(0))) }
  fonte.connect(proc); proc.connect(ctx.destination)
  return {
    parar: async () => {
      proc.disconnect(); fonte.disconnect(); soltarDepois()
      const taxa = ctx.sampleRate; void ctx.close()
      const total = partes.reduce((n, p) => n + p.length, 0)
      if (!total) return null
      const alvo = 8000, passo = taxa / alvo, n = Math.floor(total / passo)
      const junto = new Float32Array(total); let o = 0
      for (const p of partes) { junto.set(p, o); o += p.length }
      const buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf)
      const txt = (i: number, t: string) => { for (let k = 0; k < t.length; k++) d.setUint8(i + k, t.charCodeAt(k)) }
      txt(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt '); d.setUint32(16, 16, true)
      d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, alvo, true); d.setUint32(28, alvo * 2, true)
      d.setUint16(32, 2, true); d.setUint16(34, 16, true); txt(36, 'data'); d.setUint32(40, n * 2, true)
      for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, junto[Math.floor(i * passo)])); d.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true) }
      return new Blob([buf], { type: 'audio/wav' })
    },
  }
}
/** Diagnóstico curto do aparelho (vai no código do erro). */
const diag = () => {
  const n = navigator as Navigator & { mediaDevices?: MediaDevices }
  const ua = navigator.userAgent.match(/(CriOS|FxiOS|EdgiOS|Version)\/[\d.]+/)?.[0] ?? ''
  const ios = navigator.userAgent.match(/OS (\d+)_/)?.[1] ?? ''
  return `md${n.mediaDevices ? 1 : 0}gu${typeof n.mediaDevices?.getUserMedia === "function" ? 1 : 0}mr${typeof MediaRecorder !== 'undefined' ? 1 : 0}sc${window.isSecureContext ? 1 : 0}tp${window.top === window ? 1 : 0}sw${navigator.serviceWorker?.controller ? 1 : 0}st${matchMedia('(display-mode: standalone)').matches ? 1 : 0} ${ua} ios${ios}`
}

function gravarMR(stream: MediaStream): Gravacao {
  const tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t))
  const r = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : undefined)
  const pedacos: Blob[] = []
  r.ondataavailable = (e) => { if (e.data.size) pedacos.push(e.data) }
  r.start(1000)
  return {
    parar: () => new Promise((ok) => {
      r.onstop = () => { soltarDepois(); ok(pedacos.length ? new Blob(pedacos, { type: (r.mimeType || 'audio/mp4').split(';')[0] }) : null) }
      if (r.state === 'recording') r.stop(); else ok(null)
    }),
  }
}

export function Gravador({ aoTerminar, desligado, semGravador }: { aoTerminar: (texto: string, audio: Blob | null, dur: number) => void; desligado?: boolean; semGravador?: () => void }) {
  const [gravando, setGravando] = useState(false)
  const [seg, setSeg] = useState(0)
  const [erro, setErro] = useState('')
  const [ajuda, setAjuda] = useState('')
  const fim = useRef(aoTerminar)
  fim.current = aoTerminar
  const rec = useRef<Gravacao | null>(null)
  const inicio = useRef(0)
  useEffect(() => { if (!gravando) return; const t = setInterval(() => setSeg((Date.now() - inicio.current) / 1000), 250); return () => clearInterval(t) }, [gravando])
  useEffect(() => () => { void rec.current?.parar() }, [])

  async function comecar() {
    setErro('')
    // site aberto sem https: o navegador esconde o microfone. Volta para o endereço seguro.
    if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { location.replace('https:' + location.href.slice(5)); return }
    // getUserMedia é chamado direto no toque (nada é esperado antes)
    if (!navigator.mediaDevices?.getUserMedia) { setErro(`O navegador não entregou o microfone ao app. Mande este código ao suporte: ${diag()}`); return }
    // sem MediaRecorder: prepara o gravador WAV ainda dentro do toque (o iPhone exige)
    const W = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
    const ctx = typeof MediaRecorder === 'undefined' ? new (W.AudioContext ?? W.webkitAudioContext!)() : null
    let stream: MediaStream
    try { stream = await pegarFluxo() } catch (e) {
      void ctx?.close()
      const n = (e as { name?: string }).name
      if (n === 'NotFoundError' || n === 'OverconstrainedError') setErro('Não achamos um microfone neste aparelho. Use Escrever.')
      else if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'NotReadableError' || n === 'AbortError') setAjuda(n)
      else { setErro(`${SEM_GRAVADOR} (código: ${n || 'erro'} ${diag()})`); semGravador?.() }
      return
    }
    try {
      if (ctx) { await ctx.resume(); rec.current = gravarWav(stream, ctx) } else rec.current = gravarMR(stream)
    } catch (e) {
      soltarAgora()
      setErro(`${SEM_GRAVADOR} (código: ${(e as { name?: string }).name || 'gravador'} ${diag()})`); semGravador?.(); return
    }
    inicio.current = Date.now(); setSeg(0); setGravando(true)
  }
  async function parar() {
    setGravando(false)
    const g = rec.current; rec.current = null
    const dur = (Date.now() - inicio.current) / 1000
    const blob = g ? await g.parar() : null
    // dono 07/12: a IA só entra no "Gerar relatório" (lá ela transforma os áudios em texto e dá as notas)
    fim.current('', blob, dur)
  }
  return (
    <>
      {gravando && <div className="cv-gravando" role="status"><i className="cv-ponto" aria-hidden="true" /><b>Gravando · {mmss(seg)}</b><span>Fale o que você está vendo…</span></div>}
      {erro && <p className="falta-msg cv-erro">{erro}</p>}
      {ajuda && <AjudaMicrofone motivo={ajuda} fechar={() => setAjuda('')} liberado={() => void comecar()} />}
      <button type="button" className={'cv-bt cv-falar' + (gravando ? ' on' : '')} disabled={desligado} onClick={() => void (gravando ? parar() : comecar())}>
        <Icone n={gravando ? 'parar' : 'microfone'} t={18} />{gravando ? 'Parar' : 'Falar'}{!gravando && <Ajuda chave="falar" />}
      </button>
    </>
  )
}

type Props = {
  amb: Ambiente; fotos: Midia[]; trocar: (a: Ambiente) => void
  guardarAudio: (fala: Fala, blob: Blob) => void; ouvir: (fala: Fala) => Promise<string | null>
  botaoFoto: (texto: ReactNode, classe: string) => ReactNode; tirarFoto: (m: Midia) => void; falta?: boolean
}

/** O ambiente como conversa: balões em ordem (áudio com o texto, fotos, textos) e embaixo Falar, Foto, Escrever. */
export function ConversaAmbiente({ amb, fotos, trocar, guardarAudio, ouvir, botaoFoto, tirarFoto, falta }: Props) {
  const [escrevendo, setEscrevendo] = useState(false)
  const [rascunho, setRascunho] = useState('')
  const [tocando, setTocando] = useState('')
  const [aberta, setAberta] = useState<number | null>(null)
  const falas = amb.falas ?? []
  const baloes = [
    ...falas.map((f) => ({ em: f.em, f, m: undefined as Midia | undefined })),
  ].sort((a, b) => a.em.localeCompare(b.em))
  const somar = (f: Fala) => trocar({ ...amb, falas: [...falas, f] })
  const mudarFala = (f: Fala) => trocar({ ...amb, falas: falas.map((x) => (x.id === f.id ? f : x)) })
  const tirarFala = (f: Fala) => { if (confirm(f.tipo === 'audio' ? 'Apagar este áudio?' : 'Apagar este texto?')) trocar({ ...amb, falas: falas.filter((x) => x.id !== f.id) }) }
  async function tocar(f: Fala) {
    const url = await ouvir(f)
    if (!url) { alert('Este áudio não está neste aparelho.'); return }
    setTocando(f.id); const a = new Audio(url); a.onended = () => setTocando(''); void a.play().catch(() => setTocando(''))
  }
  return (
    <div className={'cv' + (falta ? ' falta' : '')}>
      {falta && <em className="falta-msg">Grave pelo menos 1 áudio ou tire 1 foto deste ambiente para gerar o relatório.</em>}
      <div className="cv-lista">
        {!baloes.length && !fotos.length && <p className="cv-vazio">Toque em <b>Falar</b> e conte como está {amb.name}. Depois tire as fotos. Se quiser, escreva também. A nota (Bom, Regular ou Péssimo) quem dá é a análise do time, ao gerar o relatório.</p>}
        {baloes.map(({ f }) => f ? (
          <div key={f.id} className={'cv-bal ' + f.tipo}>
            {f.tipo === 'audio' && <button type="button" className="cv-play" onClick={() => void tocar(f)} aria-label="Ouvir o áudio"><Icone n={tocando === f.id ? 'parar' : 'play'} t={16} /><span className="cv-onda" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ height: 6 + ((i * 7) % 13) }} />)}</span><small>{mmss(f.dur ?? 0)}</small></button>}
            <textarea className="cv-texto" value={f.texto} rows={Math.min(6, Math.max(1, Math.ceil(f.texto.length / 34)))}
              placeholder={f.tipo === 'audio' ? 'O que você falou vira texto ao gerar o relatório.' : ''}
              onChange={(e) => mudarFala({ ...f, texto: e.target.value })} aria-label={f.tipo === 'audio' ? 'Texto do áudio' : 'Texto'} />
            <button type="button" className="cv-x" onClick={() => tirarFala(f)} aria-label="Apagar"><Icone n="lixo" t={14} /></button>
          </div>
        ) : null)}
      </div>
      {fotos.length > 0 && <Carrossel fotos={fotos} abrir={setAberta} apagar={(m) => { if (confirm('Apagar esta foto?')) tirarFoto(m) }} />}
      {aberta != null && fotos[aberta] && (
        <FotoGrande fotos={fotos} i={aberta} ir={setAberta} fechar={() => setAberta(null)}
          apagar={(m) => { setAberta(null); tirarFoto(m) }} />
      )}
      {escrevendo && (
        <div className="cv-escrever">
          <textarea autoFocus value={rascunho} onChange={(e) => setRascunho(e.target.value)} placeholder={`Detalhe ${amb.name}: o que está bom, o que está ruim…`} />
          <div className="row">
            <button type="button" onClick={() => { setEscrevendo(false); setRascunho('') }}>Cancelar</button>
            <button type="button" className="primary" disabled={!rascunho.trim()} onClick={() => { somar({ id: novoId(), tipo: 'texto', texto: rascunho.trim(), em: new Date().toISOString() }); setRascunho(''); setEscrevendo(false) }}>Pôr na conversa</button>
          </div>
        </div>
      )}
      <div className="cv-barra">
        <Gravador semGravador={() => setEscrevendo(true)} aoTerminar={(texto, blob, dur) => {
          const f: Fala = { id: novoId(), tipo: 'audio', texto, dur: Math.round(dur), em: new Date().toISOString() }
          somar(f)
          if (blob) guardarAudio(f, blob)
        }} />
        {botaoFoto(<><Icone n="camera" t={18} />Foto<Ajuda chave="foto" /></>, 'cv-bt')}
        <button type="button" className="cv-bt" onClick={() => setEscrevendo(true)}><Icone n="lapis" t={18} />Escrever<Ajuda chave="escrever" /></button>
      </div>
    </div>
  )
}

/**
 * Fotos do ambiente (dono 07/12): 1 foto fica grande; a partir da 2ª vira carrossel que desliza para o lado,
 * com a mesma foto grande e o contador "2 de 5". A tela não cresce para baixo. Toque abre em tela cheia.
 */
function Carrossel({ fotos, abrir, apagar }: { fotos: Midia[]; abrir: (i: number) => void; apagar: (m: Midia) => void }) {
  const trilho = useRef<HTMLDivElement>(null)
  const [atual, setAtual] = useState(0)
  const n = fotos.length
  const antes = useRef(n)
  useEffect(() => {
    // foto nova: vai para ela
    if (n > antes.current && trilho.current) trilho.current.scrollTo({ left: trilho.current.scrollWidth, behavior: 'smooth' })
    antes.current = n
  }, [n])
  const aoRolar = () => { const t = trilho.current; if (t) setAtual(Math.min(n - 1, Math.round(t.scrollLeft / t.clientWidth))) }
  const ir = (i: number) => { const t = trilho.current; if (t) t.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' }) }
  return (
    <div className="cv-carrossel">
      <div className="cv-trilho" ref={trilho} onScroll={aoRolar}>
        {fotos.map((m, i) => (
          <div key={m.id} className="cv-slide">
            <FotoSlide m={m} abrir={() => abrir(i)} />
            <button type="button" className="cv-x" onClick={() => apagar(m)} aria-label="Apagar foto"><Icone n="lixo" t={14} /></button>
          </div>
        ))}
      </div>
      {n > 1 && (
        <div className="cv-contador">
          <button type="button" disabled={atual === 0} onClick={() => ir(atual - 1)} aria-label="Foto anterior"><Icone n="volta" t={16} /></button>
          <span>{atual + 1} de {n}</span>
          <button type="button" disabled={atual >= n - 1} onClick={() => ir(atual + 1)} aria-label="Próxima foto"><Icone n="seta" t={16} /></button>
        </div>
      )}
    </div>
  )
}

function FotoSlide({ m, abrir }: { m: Midia; abrir: () => void }) {
  const { url, falha } = useUrlMidia(m, m.drive ? urlFotoDrive(m.drive) : undefined)
  return (
    <button type="button" className="cv-foto" onClick={abrir} aria-label="Ver a foto em tela cheia">
      {url ? <img src={url} alt="" /> : <span>{falha ? 'Foto não está neste aparelho' : 'Carregando foto…'}</span>}
    </button>
  )
}

/** Foto em tela cheia: passar para os lados, apagar e fechar. */
function FotoGrande({ fotos, i, ir, fechar, apagar }: { fotos: Midia[]; i: number; ir: (i: number) => void; fechar: () => void; apagar: (m: Midia) => void }) {
  const m = fotos[i]
  const { url } = useUrlMidia(m, m.drive ? urlFotoDrive(m.drive) : undefined)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); if (e.key === 'ArrowLeft' && i > 0) ir(i - 1); if (e.key === 'ArrowRight' && i < fotos.length - 1) ir(i + 1) }
    window.addEventListener('keydown', tecla); return () => window.removeEventListener('keydown', tecla)
  }, [i, fotos.length])
  const x0 = useRef<number | null>(null)
  return createPortal(
    <div className="cv-tela" role="dialog" aria-modal="true" aria-label="Foto"
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }}
      onTouchEnd={(e) => { if (x0.current == null) return; const d = e.changedTouches[0].clientX - x0.current; x0.current = null; if (d > 50 && i > 0) ir(i - 1); if (d < -50 && i < fotos.length - 1) ir(i + 1) }}>
      <header>
        <span>{i + 1} de {fotos.length}</span>
        <button type="button" onClick={() => { if (confirm('Apagar esta foto?')) apagar(m) }}><Icone n="lixo" t={16} />Apagar</button>
        <button type="button" onClick={fechar}>Fechar</button>
      </header>
      <div className="cv-tela-foto">{url ? <img src={url} alt="Foto do ambiente" /> : <span>Carregando…</span>}</div>
      {fotos.length > 1 && (
        <nav>
          <button type="button" disabled={i === 0} onClick={() => ir(i - 1)} aria-label="Foto anterior"><Icone n="volta" t={22} /></button>
          <button type="button" disabled={i === fotos.length - 1} onClick={() => ir(i + 1)} aria-label="Próxima foto"><Icone n="seta" t={22} /></button>
        </nav>
      )}
    </div>,
    document.body,
  )
}
