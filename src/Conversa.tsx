import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone } from './Mesa'
import { AjudaMicrofone } from './Microfone'
import { VerMidia } from './ui'
import { urlFotoDrive } from './lib/drive'
import { novoId, type Ambiente, type Fala, type Midia } from './lib/modelo'

/*
 * B3-02 (dono 07/12, Modelo B "Conversa"): na vistoria nova, cada ambiente é uma conversa.
 * O vistoriador fala (o áudio vira texto na hora, no próprio aparelho, sem gastar crédito de IA), tira fotos e escreve.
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
const SEM_GRAVADOR = 'Este navegador não deixou gravar áudio. Abra o site no Safari para falar, ou use Escrever.'

export function Gravador({ aoTerminar, desligado, precisaTexto }: { aoTerminar: (texto: string, audio: Blob | null, dur: number) => void; desligado?: boolean; precisaTexto?: boolean }) {
  const [gravando, setGravando] = useState(false)
  const [seg, setSeg] = useState(0)
  const [parcial, setParcial] = useState('')
  const [erro, setErro] = useState('')
  const [ajuda, setAjuda] = useState('')
  const fim = useRef(aoTerminar)
  fim.current = aoTerminar
  const rec = useRef<MediaRecorder | null>(null)
  const voz = useRef<Reconhecedor | null>(null)
  const pedacos = useRef<Blob[]>([])
  const texto = useRef('')
  const inicio = useRef(0)
  useEffect(() => { if (!gravando) return; const t = setInterval(() => setSeg((Date.now() - inicio.current) / 1000), 250); return () => clearInterval(t) }, [gravando])
  useEffect(() => () => { rec.current?.stream.getTracks().forEach((t) => t.stop()); voz.current?.stop() }, [])

  async function comecar() {
    setErro(''); setParcial(''); texto.current = ''; pedacos.current = []
    // site aberto sem https: o navegador esconde o microfone. Volta para o endereço seguro.
    if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { location.replace('https:' + location.href.slice(5)); return }
    // navegador sem gravação de áudio (não é bloqueio): avisa e deixa escrever
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErro(SEM_GRAVADOR); return }
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch (e) {
      const n = (e as { name?: string }).name
      if (n === 'NotFoundError' || n === 'OverconstrainedError') setErro('Não achamos um microfone neste aparelho. Use Escrever.')
      else if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'NotReadableError' || n === 'AbortError') setAjuda(n)
      else setErro(`${SEM_GRAVADOR} (código: ${n || 'erro'})`)
      return
    }
    const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t))
    const r = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : undefined)
    r.ondataavailable = (e) => { if (e.data.size) pedacos.current.push(e.data) }
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      const dur = (Date.now() - inicio.current) / 1000
      const blob = pedacos.current.length ? new Blob(pedacos.current, { type: r.mimeType || 'audio/webm' }) : null
      // espera um instante o reconhecimento entregar a última frase
      setTimeout(() => { if (precisaTexto && !texto.current.trim()) setErro('Não deu para entender a fala. Fale de novo, mais perto do celular, ou escreva.'); fim.current(texto.current.trim(), blob, dur); setParcial('') }, 500)
    }
    rec.current = r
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
      v.onend = () => { if (rec.current?.state === 'recording') { try { v.start() } catch { /* já ouvindo */ } } }
      voz.current = v
      try { v.start() } catch { /* sem reconhecimento: fica só o áudio */ }
    }
    inicio.current = Date.now(); setSeg(0)
    r.start(1000); setGravando(true)
  }
  function parar() {
    setGravando(false)
    const v = voz.current; voz.current = null
    if (v) { v.onend = null; try { v.stop() } catch { /* */ } }
    if (rec.current?.state === 'recording') rec.current.stop()
  }
  return (
    <>
      {gravando && <div className="cv-gravando" role="status"><i className="cv-ponto" aria-hidden="true" /><b>Gravando · {mmss(seg)}</b><span>{parcial || 'Fale o que você está vendo…'}</span></div>}
      {erro && <p className="falta-msg cv-erro">{erro}</p>}
      {ajuda && <AjudaMicrofone motivo={ajuda} fechar={() => setAjuda('')} liberado={() => void comecar()} />}
      <button type="button" className={'cv-bt cv-falar' + (gravando ? ' on' : '')} disabled={desligado} onClick={() => (gravando ? parar() : void comecar())}>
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
        <Gravador aoTerminar={(texto, blob, dur) => {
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
