import { useEffect, useMemo, useRef, useState, type PointerEvent as EvP } from 'react'
import { abrirWhatsApp } from '../lib/whatsapp'
import type { K } from './Coleta'
import { fichaDo } from './coleta'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { nomeDoLocal } from './locais'
import { blocoDe, codigoDe, dataHora, dataHoraSeg, numeroDo, parecer, resumoTexto, veredito, type Usuario } from './relatorio'
import { Ajuda } from './AjudaNova'

/*
 * Etapa 4 do rascunho (dono 11/12): o relatório da visita.
 * Do app de hoje: o mesmo PDF (capa azul, faixa laranja, seções numeradas), o resumo para copiar e o WhatsApp.
 * Do escopo: o parecer da IA, a assinatura do responsável (opcional) e o documento oficial com Copiar, PDF e WhatsApp.
 * Pedido do dono: todas as fotos vão no anexo; cada download leva na borda quem baixou, data e hora, como nos processos judiciais.
 * As telas das três propostas (Aurora, Cockpit, Marca) estão em RelNova.tsx; aqui ficam o motor e as peças comuns.
 */

type Estado = { t: 'pronto' } | { t: 'gerando'; passo: string } | { t: 'feito'; paginas: number; fotos: number; codigo: string; em: string; url: string; nome: string; fora: string[] } | { t: 'erro'; msg: string }
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export function useRelatorio(k: K, usuario: Usuario) {
  const { c, pasta, local, m } = k
  const d = c.d
  const v = useMemo(() => veredito(d, c.perguntas), [d, c.perguntas])
  const numero = useMemo(() => numeroDo(d, pasta.sigla), [d, pasta.sigla])
  const nomeLocal = nomeDoLocal(local, pasta.sigla)
  const resumo = useMemo(() => resumoTexto(d, pasta, nomeLocal, v, numero), [d, pasta, nomeLocal, v, numero])
  const texto = parecer(d, v, m.blocos)
  const [umBloco, blocos] = blocoDe(m.blocos)
  const [estado, setEstado] = useState<Estado>({ t: 'pronto' })
  const urlFeita = useRef('')
  useEffect(() => () => { if (urlFeita.current) URL.revokeObjectURL(urlFeita.current) }, [])
  // mudou a assinatura (ou a visita): o documento antigo não vale mais
  useEffect(() => { setEstado((e) => (e.t === 'feito' ? { t: 'pronto' } : e)) }, [d.assinatura])

  const docs = d.ambientes.reduce((s, a) => s + a.arquivos.filter((x) => x.doc).length, 0)
  const fc = fichaDo(d.modo)
  const sumario: { t: string; s: string }[] = [
    { t: 'Identificação', s: `${nomeLocal}${d.chegada ? ', com a chegada pelo GPS' : ''}` },
    { t: 'Classificação', s: `${v.nome}, índice ${v.pontos} de 100${v.criticos.length ? ', com alerta crítico' : ''}` },
    { t: `Situação de cada ${umBloco}`, s: `${v.avaliados} ${v.avaliados === 1 ? umBloco : blocos} com a nota da IA` },
    ...(c.perguntas.length ? [{ t: 'Conferência', s: `${c.respondidas} de ${c.perguntas.length} respondidas${v.naoConferencia ? `, ${v.naoConferencia} em desacordo` : ''}` }] : []),
    ...(fc && Object.keys(d.ficha).length ? [{ t: fc.titulo, s: 'Campos preenchidos na visita' }] : []),
    ...(d.notificacao ? [{ t: 'Notificação', s: `${d.notificacao.numero ? 'Nº ' + d.notificacao.numero + ', p' : 'P'}razo de ${d.notificacao.prazo || '?'} dias; documento próprio no formato oficial` }] : []),
    ...(d.apoios.length ? [{ t: 'Apoio de outras secretarias', s: d.apoios.map((a) => a.para).join(', ') }] : []),
    { t: 'Assinaturas', s: d.assinatura ? `Vistoriador(a) e ${d.assinatura.nome}` : 'Vistoriador(a); responsável sem assinatura' },
    { t: 'Anexo I · Fotos', s: v.fotos ? `Todas as ${v.fotos} fotos, com o carimbo` : 'Sem fotos nesta visita' },
    ...(docs ? [{ t: 'Anexo II · Documentos', s: `${docs} PDF${docs > 1 ? 's' : ''} anexado${docs > 1 ? 's' : ''}, inteiro${docs > 1 ? 's' : ''}` }] : []),
  ]

  async function baixar() {
    if (estado.t === 'gerando') return
    tocar()
    const em = new Date().toISOString()
    const concluida = d.concluida ?? em
    const dd = { ...d, concluida }
    try {
      setEstado({ t: 'gerando', passo: 'Conferindo a visita' })
      const codigo = await codigoDe(dd, numero)
      setEstado({ t: 'gerando', passo: v.fotos ? `Juntando as ${v.fotos} fotos` : 'Montando as páginas' })
      const { gerarDocumento } = await import('./pdfNovo')
      const r = await gerarDocumento({ d: dd, pasta, local, perguntas: c.perguntas, v, numero, codigo, vistoriador: usuario, extraidoPor: usuario, agora: em })
      setEstado({ t: 'gerando', passo: 'Marcando a borda com o seu nome' })
      c.fecharVisita(concluida)
      c.registrarExtracao({ por: usuario.nome, email: usuario.email, em, codigo })
      const blob = new Blob([r.bytes as BlobPart], { type: 'application/pdf' })
      void import('./nuvem').then((n) => n.enviarDocumento(dd, r.bytes, r.nome))
      if (urlFeita.current) URL.revokeObjectURL(urlFeita.current)
      urlFeita.current = URL.createObjectURL(blob)
      setEstado({ t: 'feito', paginas: r.paginas, fotos: r.fotos, codigo, em, url: urlFeita.current, nome: r.nome, fora: r.anexosFora })
      const arq = new File([blob], r.nome, { type: 'application/pdf' })
      try {
        if (navigator.canShare?.({ files: [arq] })) { await navigator.share({ files: [arq], title: r.nome }); return }
      } catch (e) { if ((e as Error)?.name === 'AbortError') return }
      const a = document.createElement('a'); a.href = urlFeita.current; a.download = r.nome; a.rel = 'noopener'
      document.body.appendChild(a); a.click(); a.remove()
    } catch (e) {
      setEstado({ t: 'erro', msg: 'Não deu para montar o PDF neste aparelho. Tente de novo.' })
      console.error(e)
    }
  }
  async function copiar() {
    tocar()
    try { await navigator.clipboard.writeText(resumo); k.aviso('Resumo copiado') } catch { k.aviso('Este aparelho não deixou copiar.') }
  }
  const whats = () => { tocar(); abrirWhatsApp(resumo) }
  return { d, v, numero, nomeLocal, resumo, texto, umBloco, blocos, sumario, estado, baixar, copiar, whats, usuario }
}
export type R = ReturnType<typeof useRelatorio>

/** A marca d'água como ela sai: a borda de uma página com o seu nome, e-mail, data e hora. */
export function Marca({ r }: { r: R }) {
  const [agora, setAgora] = useState(() => new Date().toISOString())
  useEffect(() => { const t = setInterval(() => setAgora(new Date().toISOString()), 1000); return () => clearInterval(t) }, [])
  const quem = r.usuario.email ? `${r.usuario.nome} · ${r.usuario.email}` : r.usuario.nome
  return (
    <figure className="nv-r-marca" aria-label="Como sai a marca d'água">
      <div className="nv-r-folha" aria-hidden="true">
        <i /><i /><i /><i className="curta" /><i /><i className="curta" />
        <span className="nv-r-borda"><span>Extraído por {quem} em {dataHoraSeg(agora)} · nº {r.numero}</span></span>
      </div>
      <figcaption>
        <b>Marca d'água em todas as páginas</b>
        <span>Cada download sai com o nome e o e-mail de quem baixou, a data, a hora com segundos e um código de conferência na borda. Como nos processos judiciais.</span>
      </figcaption>
    </figure>
  )
}

/** Recibo do último download e a lista de quem já baixou. */
export function Extracoes({ r, mono }: { r: R; mono?: boolean }) {
  const lista = [...(r.d.extracoes ?? [])].reverse()
  if (!lista.length) return null
  return (
    <section className="nv-r-ext" aria-label="Quem já baixou este relatório">
      <p className="nv-c-rot">Quem já baixou · {lista.length}<Ajuda chave="quem-baixou" /></p>
      <ol>
        {lista.slice(0, 6).map((x) => (
          <li key={x.em}>
            <span><b>{x.por}</b>{x.email ? <small>{x.email}</small> : null}</span>
            <span className={mono ? 'nv-mono' : ''}>{dataHora(x.em).replace(',', ' ·')}:{new Date(x.em).getSeconds().toString().padStart(2, '0')}<small className="nv-mono">{x.codigo}</small></span>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function Situacao_({ e, linha }: { e: R['estado']; linha: Linha }) {
  if (e.t === 'gerando') return <p className="nv-r-estado gerando" role="status" aria-live="polite"><span className="nv-gira" />{e.passo}…</p>
  if (e.t === 'erro') return <p className="nv-r-estado erro" role="alert">{e.msg}</p>
  if (e.t === 'feito') return (
    <div className="nv-r-estado feito" role="status" aria-live="polite">
      <span className="nv-r-selo" aria-hidden="true"><Ic n="ok" t={18} w={2.4} /></span>
      <div>
        <b>PDF pronto · {e.paginas} {e.paginas === 1 ? 'página' : 'páginas'}{e.fotos ? `, ${e.fotos} ${e.fotos === 1 ? 'foto' : 'fotos'} no anexo` : ''}</b>
        <small className={linha === 2 ? 'nv-mono' : ''}>Baixado às {hora(e.em)} · código {e.codigo}</small>
        {e.fora.length > 0 && <small>Não entraram: {e.fora.join(', ')}</small>}
      </div>
      <a className="toque" href={e.url} download={e.nome} target="_blank" rel="noopener">Abrir</a>
    </div>
  )
  return null
}

// ---------------------------------------------------------------- assinatura do responsável (opcional)
export type Ponto = { x: number; y: number; p: number }
/**
 * Quadro de assinatura: nítido em qualquer tela (pixels do aparelho), traço suavizado (curvas entre os pontos),
 * mais grosso quando a caneta aperta ou o dedo vai devagar, desfaz traço por traço. Nome e cargo são campos de verdade,
 * então dá para assinar só com o nome, sem desenhar (acessível a quem não consegue fazer o traço).
 */
export function Assinatura({ k, linha, fechar }: { k: K; linha: Linha; fechar?: () => void }) {
  const salvo = k.c.d.assinatura
  const tela = useRef<HTMLCanvasElement>(null)
  const tracos = useRef<Ponto[][]>([])
  const atual = useRef<Ponto[] | null>(null)
  const [n, setN] = useState(0)
  const [nome, setNome] = useState(salvo?.nome ?? '')
  const [cargo, setCargo] = useState(salvo?.cargo ?? '')
  const [editando, setEditando] = useState(!salvo)
  const cor = linha === 2 ? '#e8f0ff' : '#0b1f3a'

  const desenhar = () => {
    const cv = tela.current; if (!cv) return
    const g = cv.getContext('2d'); if (!g) return
    const dpr = cv.width / cv.clientWidth || 1
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = cor; g.fillStyle = cor
    for (const t of [...tracos.current, ...(atual.current ? [atual.current] : [])]) traco(g, t)
  }
  useEffect(() => {
    const cv = tela.current; if (!cv) return
    const ajustar = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr)
      desenhar()
    }
    ajustar()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ajustar) : null
    ro?.observe(cv)
    return () => ro?.disconnect()
  }, [editando])

  const ponto = (e: EvP<HTMLCanvasElement>): Ponto => {
    const b = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top, p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5 }
  }
  const apertou = (e: EvP<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture?.(e.pointerId); atual.current = [ponto(e)]; desenhar() }
  const moveu = (e: EvP<HTMLCanvasElement>) => {
    if (!atual.current) return
    const eventos = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? []
    if (eventos.length) { const b = e.currentTarget.getBoundingClientRect(); for (const x of eventos) atual.current.push({ x: x.clientX - b.left, y: x.clientY - b.top, p: x.pointerType === 'pen' && x.pressure > 0 ? x.pressure : 0.5 }) }
    else atual.current.push(ponto(e))
    desenhar()
  }
  const soltou = () => { if (atual.current && atual.current.length) { tracos.current.push(atual.current); setN(tracos.current.length) } atual.current = null; desenhar() }
  const desfazer = () => { tocar(); tracos.current.pop(); setN(tracos.current.length); desenhar() }
  const limpar = () => { tocar(); tracos.current = []; setN(0); desenhar() }

  /** O traço sai recortado e em tinta escura (o PDF é branco), seja qual for a linha. */
  const png = (): string => {
    if (!tracos.current.length) return ''
    const pts = tracos.current.flat()
    const x0 = Math.min(...pts.map((p) => p.x)) - 6, y0 = Math.min(...pts.map((p) => p.y)) - 6
    const w = Math.max(...pts.map((p) => p.x)) - x0 + 6, h = Math.max(...pts.map((p) => p.y)) - y0 + 6
    const esc = 3, cv = document.createElement('canvas')
    cv.width = Math.ceil(w * esc); cv.height = Math.ceil(h * esc)
    const g = cv.getContext('2d'); if (!g) return ''
    g.setTransform(esc, 0, 0, esc, -x0 * esc, -y0 * esc)
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0b1f3a'; g.fillStyle = '#0b1f3a'
    for (const t of tracos.current) traco(g, t)
    try { return cv.toDataURL('image/png') } catch { return '' }
  }
  const podeSalvar = nome.trim().length >= 3
  const salvar = () => {
    if (!podeSalvar) return
    tocar()
    k.c.assinar({ nome: nome.trim(), cargo: cargo.trim(), png: png() || salvo?.png || '', em: new Date().toISOString() })
    setEditando(false); fechar?.()
  }

  if (salvo && !editando) return (
    <div className="nv-r-ass-feita">
      {salvo.png ? <img src={salvo.png} alt={`Assinatura de ${salvo.nome}`} /> : <span className="nv-r-ass-so">Assinado só com o nome</span>}
      <div><b>{salvo.nome}</b><small>{[salvo.cargo, `assinou às ${hora(salvo.em).slice(0, 5)}`].filter(Boolean).join(' · ')}</small></div>
      <button type="button" className="nv-v-sec toque" onClick={() => { tocar(); tracos.current = []; setN(0); setEditando(true) }}><Ic n="lapis" t={16} />Refazer</button>
      <button type="button" className="nv-r-tirar toque" onClick={() => { tocar(); k.c.assinar(null) }} aria-label="Tirar a assinatura"><Ic n="lixo" t={16} /></button>
    </div>
  )
  return (
    <div className="nv-r-ass">
      <div className="nv-r-quadro">
        <canvas ref={tela} role="img" aria-label="Quadro para o responsável assinar com o dedo ou a caneta"
          onPointerDown={apertou} onPointerMove={moveu} onPointerUp={soltou} onPointerCancel={soltou} onPointerLeave={(e) => { if (e.buttons === 0) soltou() }} />
        {!n && <span className="nv-r-quadro-dica" aria-hidden="true"><Ic n="assinar" t={22} />Assine aqui</span>}
        <span className="nv-r-quadro-linha" aria-hidden="true" />
        <div className="nv-r-quadro-bts">
          <button type="button" className="toque" onClick={desfazer} disabled={!n} aria-label="Desfazer o último traço"><Ic n="desfazer" t={18} /></button>
          <button type="button" className="toque" onClick={limpar} disabled={!n}>Limpar</button>
        </div>
      </div>
      <div className="nv-r-campos">
        <label><span>Nome completo</span><input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" placeholder="Quem responde pelo local" maxLength={80} /></label>
        <label><span>Cargo ou matrícula</span><input value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex.: Diretora · 12345" maxLength={60} /></label>
      </div>
      <div className="nv-r-ass-bts">
        <button type="button" className="nv-v-sec toque" onClick={salvar} disabled={!podeSalvar}><Ic n="ok" t={18} />{n ? 'Guardar assinatura' : 'Guardar só com o nome'}</button>
        {fechar && <button type="button" className="nv-r-link toque" onClick={() => { tocar(); fechar() }}>Agora não</button>}
      </div>
    </div>
  )
}
/** Um traço com curvas entre os pontos médios; a largura segue a pressão e a velocidade. */
export function traco(g: CanvasRenderingContext2D, t: Ponto[]) {
  if (t.length === 1) { g.beginPath(); g.arc(t[0].x, t[0].y, 1.4, 0, Math.PI * 2); g.fill(); return }
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i], c = t[i + 1]
    const vel = Math.hypot(b.x - a.x, b.y - a.y)
    g.lineWidth = Math.max(1.1, Math.min(3.6, 1 + b.p * 3 - vel * 0.04))
    g.beginPath()
    const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const m2 = c ? { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 } : b
    g.moveTo(i === 1 ? a.x : m1.x, i === 1 ? a.y : m1.y)
    g.quadraticCurveTo(b.x, b.y, m2.x, m2.y)
    g.stroke()
  }
}

// ---------------------------------------------------------------- 1 Claro · documento
