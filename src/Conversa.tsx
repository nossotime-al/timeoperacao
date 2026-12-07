import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone } from './Mesa'
import { AjudaMicrofone } from './Microfone'
import { transcreverNaNuvem } from './lib/iaVistoria'
import { VerMidia } from './ui'
import { urlFotoDrive } from './lib/drive'
import { novoId, type Ambiente, type Fala, type Midia } from './lib/modelo'

/*
 * B3-02 (dono 07/12, Modelo B "Conversa"): na vistoria nova, cada ambiente é uma conversa.
 * O vistoriador fala (o áudio vira texto na hora no aparelho; onde o navegador não faz isso, o servidor transforma), tira fotos e escreve.
 * Não escolhe nota: quem dá Bom, Regular ou Péssimo é a IA, só quando ele aperta "Gerar relatório".
 * Para fechar o ambiente basta 1 áudio ou 1 foto.
 */

type Reconhecedor = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null
  onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void
}
const Fala_ = (): (new () => Reconhecedor) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
export const transcreveAqui = () => Boolean(Fala_())

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Botão "Falar": grava o áudio e, ao mesmo tempo, transforma a fala em texto (pt-BR). */
const SEM_GRAVADOR = 'Este navegador não liberou o gravador. Toque em Escrever e use o microfone do teclado para falar.'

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
      proc.disconnect(); fonte.disconnect(); stream.getTracks().forEach((t) => t.stop())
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
function gravarMR(stream: MediaStream): Gravacao {
  const tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t))
  const r = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : undefined)
  const pedacos: Blob[] = []
  r.ondataavailable = (e) => { if (e.data.size) pedacos.push(e.data) }
  r.start(1000)
  return {
    parar: () => new Promise((ok) => {
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); ok(pedacos.length ? new Blob(pedacos, { type: (r.mimeType || 'audio/mp4').split(';')[0] }) : null) }
      if (r.state === 'recording') r.stop(); else ok(null)
    }),
  }
}

export function Gravador({ aoTerminar, desligado, precisaTexto, semGravador }: { aoTerminar: (texto: string, audio: Blob | null, dur: number) => void; desligado?: boolean; precisaTexto?: boolean; semGravador?: () => void }) {
  const [gravando, setGravando] = useState(false)
  const [seg, setSeg] = useState(0)
  const [parcial, setParcial] = useState('')
  const [erro, setErro] = useState('')
  const [ajuda, setAjuda] = useState('')
  const fim = useRef(aoTerminar)
  fim.current = aoTerminar
  const rec = useRef<Gravacao | null>(null)
  const [convertendo, setConvertendo] = useState(false)
  const voz = useRef<Reconhecedor | null>(null)
  const texto = useRef('')
  const inicio = useRef(0)
  useEffect(() => { if (!gravando) return; const t = setInterval(() => setSeg((Date.now() - inicio.current) / 1000), 250); return () => clearInterval(t) }, [gravando])
  useEffect(() => () => { void rec.current?.parar(); voz.current?.stop() }, [])

  async function comecar() {
    setErro(''); setParcial(''); texto.current = ''
    // site aberto sem https: o navegador esconde o microfone. Volta para o endereço seguro.
    if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { location.replace('https:' + location.href.slice(5)); return }
    if (!navigator.mediaDevices?.getUserMedia) { setErro(`${SEM_GRAVADOR} (código: ${window.isSecureContext ? 'sem-gravador' : 'site-inseguro'})`); semGravador?.(); return }
    // sem MediaRecorder: prepara o gravador WAV ainda dentro do toque (o iPhone exige)
    const W = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
    const ctx = typeof MediaRecorder === 'undefined' ? new (W.AudioContext ?? W.webkitAudioContext!)() : null
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch (e) {
      void ctx?.close()
      const n = (e as { name?: string }).name
      if (n === 'NotFoundError' || n === 'OverconstrainedError') setErro('Não achamos um microfone neste aparelho. Use Escrever.')
      else if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'NotReadableError' || n === 'AbortError') setAjuda(n)
      else { setErro(`${SEM_GRAVADOR} (código: ${n || 'erro'})`); semGravador?.() }
      return
    }
    try {
      if (ctx) { await ctx.resume(); rec.current = gravarWav(stream, ctx) } else rec.current = gravarMR(stream)
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop())
      setErro(`${SEM_GRAVADOR} (código: ${(e as { name?: string }).name || 'gravador'})`); semGravador?.(); return
    }
    const R = Fala_()
    if (R) {
      const v = new R(); v.lang = 'pt-BR'; v.continuous = true; v.interimResults = true
      v.onresult = (e) => {
        let fim = '', meio = ''
        for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) fim += x[0].transcript + ' '; else meio += x[0].transcript }
        texto.current = fim; setParcial((fim + meio).trim())
      }
      v.onerror = () => undefined
      // o reconhecimento para sozinho depois de um silêncio: enquanto grava, volta a ouvir
      v.onend = () => { if (rec.current) { try { v.start() } catch { /* já ouvindo */ } } }
      voz.current = v
      try { v.start() } catch { /* sem reconhecimento: fica só o áudio */ }
    }
    inicio.current = Date.now(); setSeg(0); setGravando(true)
  }
  async function parar() {
    setGravando(false)
    const v = voz.current; voz.current = null
    if (v) { v.onend = null; try { v.stop() } catch { /* */ } }
    const g = rec.current; rec.current = null
    const dur = (Date.now() - inicio.current) / 1000
    const blob = g ? await g.parar() : null
    // espera um instante o reconhecimento entregar a última frase
    await new Promise((ok) => setTimeout(ok, 500))
    let t = texto.current.trim()
    // navegador que não transforma fala em texto (Chrome do iPhone): o servidor transforma
    if (!t && blob) {
      setConvertendo(true)
      t = (await transcreverNaNuvem(blob).catch(() => '')).trim()
      setConvertendo(false)
    }
    if (precisaTexto && !t) setErro('Não deu para entender a fala. Fale de novo, mais perto do celular, ou escreva.')
    fim.current(t, blob, dur); setParcial('')
  }
  return (
    <>
      {convertendo && <div className="cv-gravando" role="status"><b>Transformando a fala em texto…</b></div>}
      {gravando && <div className="cv-gravando" role="status"><i className="cv-ponto" aria-hidden="true" /><b>Gravando · {mmss(seg)}</b><span>{parcial || 'Fale o que você está vendo…'}</span></div>}
      {erro && <p className="falta-msg cv-erro">{erro}</p>}
      {ajuda && <AjudaMicrofone motivo={ajuda} fechar={() => setAjuda('')} liberado={() => void comecar()} />}
      <button type="button" className={'cv-bt cv-falar' + (gravando ? ' on' : '')} disabled={desligado || convertendo} onClick={() => void (gravando ? parar() : comecar())}>
        <Icone n={gravando ? 'parar' : 'microfone'} t={18} />{gravando ? 'Parar' : 'Falar'}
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
  const falas = amb.falas ?? []
  const baloes = [
    ...falas.map((f) => ({ em: f.em, f, m: undefined as Midia | undefined })),
    ...fotos.map((m) => ({ em: m.tirada_em ?? '', f: undefined as Fala | undefined, m })),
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
        {!baloes.length && <p className="cv-vazio">Toque em <b>Falar</b> e conte como está {amb.name}. Depois tire as fotos. Se quiser, escreva também. A nota (Bom, Regular ou Péssimo) quem dá é a IA, ao gerar o relatório.</p>}
        {baloes.map(({ f, m }) => f ? (
          <div key={f.id} className={'cv-bal ' + f.tipo}>
            {f.tipo === 'audio' && <button type="button" className="cv-play" onClick={() => void tocar(f)} aria-label="Ouvir o áudio"><Icone n={tocando === f.id ? 'parar' : 'play'} t={16} /><span className="cv-onda" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ height: 6 + ((i * 7) % 13) }} />)}</span><small>{mmss(f.dur ?? 0)}</small></button>}
            <textarea className="cv-texto" value={f.texto} rows={Math.min(6, Math.max(1, Math.ceil(f.texto.length / 34)))}
              placeholder={f.tipo === 'audio' ? (transcreveAqui() ? 'Não deu para entender a fala. Escreva aqui, se quiser.' : 'Este aparelho não transforma a fala em texto. A IA vai ouvir o áudio ao gerar o relatório.') : ''}
              onChange={(e) => mudarFala({ ...f, texto: e.target.value })} aria-label={f.tipo === 'audio' ? 'Texto do áudio' : 'Texto'} />
            <button type="button" className="cv-x" onClick={() => tirarFala(f)} aria-label="Apagar"><Icone n="lixo" t={14} /></button>
          </div>
        ) : m && (
          <div key={m.id} className="cv-bal foto">
            <VerMidia media={m} remoto={m.drive ? urlFotoDrive(m.drive) : undefined} />
            <button type="button" className="cv-x" onClick={() => tirarFoto(m)} aria-label="Tirar foto"><Icone n="lixo" t={14} /></button>
          </div>
        ))}
      </div>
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
        {botaoFoto(<><Icone n="camera" t={18} />Foto</>, 'cv-bt')}
        <button type="button" className="cv-bt" onClick={() => setEscrevendo(true)}><Icone n="lapis" t={18} />Escrever</button>
      </div>
    </div>
  )
}
