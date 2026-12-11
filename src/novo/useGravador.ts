import { useEffect, useRef, useState } from 'react'
import { pegarFluxo, soltarAgora, soltarDepois } from '../lib/microfone'

/*
 * Gravador do novo layout. Mesmas regras do app de hoje (Conversa.tsx, dono 07/12):
 *  - um só microfone aberto na vistoria (lib/microfone: pede uma vez e reaproveita);
 *  - MediaRecorder onde existe; nos iPhones sem ele, grava WAV leve (8 kHz, mono), preparado ainda no toque;
 *  - só grava: o texto quem escreve é a IA, na hora da nota.
 * Acima do de hoje: o nível da voz aparece ao vivo (AnalyserNode), para a pessoa ver que está captando,
 * e o mesmo botão serve para tocar e falar ou segurar e falar (soltou, parou).
 */
type Gravacao = { parar: () => Promise<Blob | null> }

function gravarWav(stream: MediaStream, ctx: AudioContext): Gravacao {
  const fonte = ctx.createMediaStreamSource(stream)
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const partes: Float32Array[] = []
  proc.onaudioprocess = (e) => { partes.push(new Float32Array(e.inputBuffer.getChannelData(0))) }
  fonte.connect(proc); proc.connect(ctx.destination)
  return {
    parar: async () => {
      proc.disconnect(); fonte.disconnect()
      const taxa = ctx.sampleRate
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
      r.onstop = () => ok(pedacos.length ? new Blob(pedacos, { type: (r.mimeType || 'audio/mp4').split(';')[0] }) : null)
      if (r.state === 'recording') r.stop(); else ok(null)
    }),
  }
}

const BARRAS = 28
export type Gravador = ReturnType<typeof useGravador>

export function useGravador(aoTerminar: (blob: Blob | null, dur: number) => void) {
  const [gravando, setGravando] = useState(false)
  const [seg, setSeg] = useState(0)
  const [niveis, setNiveis] = useState<number[]>(() => Array(BARRAS).fill(0))
  const [erro, setErro] = useState('')
  const fim = useRef(aoTerminar)
  fim.current = aoTerminar
  const rec = useRef<Gravacao | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const inicio = useRef(0)
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  const limpar = () => {
    clearInterval(timer.current)
    void ctxRef.current?.close().catch(() => undefined); ctxRef.current = null
    setNiveis(Array(BARRAS).fill(0))
  }
  useEffect(() => () => { const g = rec.current; rec.current = null; void g?.parar(); limpar(); soltarDepois() }, [])

  const abrindo = useRef(false)
  const pararLogo = useRef(false)
  const t0 = useRef(0)

  async function comecar() {
    if (rec.current || abrindo.current) return
    abrindo.current = true
    try { await abrir() } finally { abrindo.current = false }
    if (pararLogo.current) { pararLogo.current = false; void parar() }
  }
  async function abrir() {
    setErro('')
    if (!navigator.mediaDevices?.getUserMedia) { setErro('Este navegador não entrega o microfone. Use Escrever.'); return }
    // o contexto de áudio nasce dentro do toque (o iPhone exige); serve para o nível da voz e, sem MediaRecorder, para gravar
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
    const Ctx = W.AudioContext ?? W.webkitAudioContext
    const ctx = Ctx ? new Ctx() : null
    let stream: MediaStream
    try { stream = await pegarFluxo() } catch (e) {
      void ctx?.close()
      const n = (e as { name?: string }).name
      setErro(n === 'NotFoundError' || n === 'OverconstrainedError'
        ? 'Não achamos um microfone neste aparelho. Use Escrever.'
        : 'O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador e toque de novo.')
      return
    }
    try {
      if (ctx) await ctx.resume()
      if (typeof MediaRecorder === 'undefined') {
        if (!ctx) throw new Error('sem gravador')
        rec.current = gravarWav(stream, ctx)
      } else rec.current = gravarMR(stream)
    } catch {
      void ctx?.close(); soltarAgora()
      setErro('O navegador não liberou o gravador. Use Escrever.')
      return
    }
    ctxRef.current = ctx
    let medir: (() => number) | null = null
    if (ctx) {
      try {
        const an = ctx.createAnalyser(); an.fftSize = 512
        ctx.createMediaStreamSource(stream).connect(an)
        const buf = new Uint8Array(an.fftSize)
        medir = () => { an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += ((v - 128) / 128) ** 2; return Math.min(1, Math.sqrt(s / buf.length) * 3.2) }
      } catch { medir = null }
    }
    inicio.current = Date.now(); setSeg(0); setGravando(true)
    timer.current = setInterval(() => {
      setSeg((Date.now() - inicio.current) / 1000)
      const v = medir ? medir() : 0.25 + Math.random() * 0.3
      setNiveis((l) => [...l.slice(1), v])
    }, 90)
  }

  async function parar(descartar = false) {
    const g = rec.current; rec.current = null
    if (!g) return
    setGravando(false)
    const dur = (Date.now() - inicio.current) / 1000
    const blob = await g.parar()
    limpar(); soltarDepois()
    if (!descartar && dur >= 0.6) fim.current(blob, dur)
  }

  /** Tocar = liga e desliga; segurar = fala enquanto segura (soltou, parou). */
  function apertar() {
    if (rec.current) { t0.current = 0; void parar(); return }
    t0.current = Date.now(); void comecar()
  }
  function soltar() {
    if (!t0.current) return
    const longo = Date.now() - t0.current > 450
    t0.current = 0
    if (!longo) return
    if (rec.current) void parar(); else if (abrindo.current) pararLogo.current = true
  }
  const alternar = () => void (rec.current ? parar() : comecar())
  /** Props do botão de falar: ponteiro (tocar ou segurar) e teclado (Enter ou espaço alternam). */
  const botao = {
    onPointerDown: (e: { button: number }) => { if (e.button === 0) apertar() },
    onPointerUp: soltar, onPointerCancel: soltar,
    onClick: (e: { detail: number }) => { if (e.detail === 0) alternar() },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    'aria-pressed': gravando,
  }
  return { gravando, seg, niveis, erro, limparErro: () => setErro(''), comecar, parar, alternar, botao }
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
