import { useEffect, useMemo, useRef, useState, type PointerEvent as EvP, type ReactNode } from 'react'
import { abrirWhatsApp } from '../lib/whatsapp'
import type { Situacao } from '../lib/modelo'
import type { K } from './Coleta'
import { fichaDo } from './coleta'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { nomeDoLocal } from './locais'
import { blocoDe, codigoDe, dataHora, dataHoraSeg, numeroDo, parecer, resumoTexto, veredito, type Usuario } from './relatorio'

/*
 * Etapa 4 do rascunho (dono 11/12): o relatório da visita.
 * Do app de hoje: o mesmo PDF (capa azul, faixa laranja, seções numeradas), o resumo para copiar e o WhatsApp.
 * Do escopo: o parecer da IA, a assinatura do responsável (opcional) e o documento oficial com Copiar, PDF e WhatsApp.
 * Pedido do dono: todas as fotos vão no anexo; cada download leva na borda quem baixou, data e hora, como nos processos judiciais.
 * Três disposições diferentes:
 *   1 Claro · documento: cartão da classificação, o sumário do que o PDF vai ter, assinatura e barra fixa de ações
 *   2 Escuro · painel: anel do índice, grade de números, assinatura ao lado no tablet e o registro de cada extração
 *   3 Cor do cliente · conversa: o app conta o resultado, pergunta pela assinatura e entrega o documento
 */

type Estado = { t: 'pronto' } | { t: 'gerando'; passo: string } | { t: 'feito'; paginas: number; fotos: number; codigo: string; em: string; url: string; nome: string; fora: string[] } | { t: 'erro'; msg: string }
const SIT: Record<Situacao, string> = { Bom: 'bom', Regular: 'regular', 'Péssimo': 'pessimo' }
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function useRelatorio(k: K, usuario: Usuario) {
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
type R = ReturnType<typeof useRelatorio>

export function Relatorio({ linha, k, usuario, voltar }: { linha: Linha; k: K; usuario: Usuario; voltar: () => void }) {
  const r = useRelatorio(k, usuario)
  return linha === 2 ? <Relatorio2 k={k} r={r} voltar={voltar} /> : linha === 3 ? <Relatorio3 k={k} r={r} voltar={voltar} /> : <Relatorio1 k={k} r={r} voltar={voltar} />
}

// ---------------------------------------------------------------- peças comuns
function Topo({ linha, titulo, sobre, voltar }: { linha: Linha; titulo: string; sobre: string; voltar: () => void }) {
  return (
    <header className="nv-r-topo">
      <button type="button" className={(linha === 3 ? 'nv-c3-redondo' : 'nv-v-redondo') + ' toque'} onClick={voltar} aria-label="Voltar à nota da IA"><Ic n="voltar" /></button>
      <div><p className={linha === 2 ? 'nv-mono' : ''}>{sobre}</p><h1>{titulo}</h1></div>
    </header>
  )
}

/** A marca d'água como ela sai: a borda de uma página com o seu nome, e-mail, data e hora. */
function Marca({ r }: { r: R }) {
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
function Extracoes({ r, mono }: { r: R; mono?: boolean }) {
  const lista = [...(r.d.extracoes ?? [])].reverse()
  if (!lista.length) return null
  return (
    <section className="nv-r-ext" aria-label="Quem já baixou este relatório">
      <p className="nv-c-rot">Quem já baixou · {lista.length}</p>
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

function Situacao_({ e, linha }: { e: R['estado']; linha: Linha }) {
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

function Acoes({ r, linha, fixo }: { r: R; linha: Linha; fixo?: boolean }) {
  const gerando = r.estado.t === 'gerando'
  return (
    <div className={'nv-r-acoes' + (fixo ? ' fixo' : '')}>
      <button type="button" className="nv-v-prim toque" onClick={() => void r.baixar()} disabled={gerando} aria-busy={gerando}>
        {gerando ? <span className="nv-gira" /> : <Ic n="baixar" t={20} />}
        {gerando ? 'Montando o PDF' : r.estado.t === 'feito' ? 'Baixar de novo' : 'Baixar o relatório em PDF'}
      </button>
      <div className="nv-r-acoes-sec">
        <button type="button" className="nv-v-sec toque" onClick={r.whats}><Ic n="whatsapp" t={18} />WhatsApp</button>
        <button type="button" className="nv-v-sec toque" onClick={() => void r.copiar()}><Ic n="copiar" t={18} />Copiar resumo</button>
      </div>
      {linha !== 3 && <p className="nv-r-letra">O PDF é montado aqui no aparelho. {r.d.concluida ? `Visita concluída em ${dataHora(r.d.concluida)}.` : 'Baixar conclui a visita.'}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- assinatura do responsável (opcional)
type Ponto = { x: number; y: number; p: number }
/**
 * Quadro de assinatura: nítido em qualquer tela (pixels do aparelho), traço suavizado (curvas entre os pontos),
 * mais grosso quando a caneta aperta ou o dedo vai devagar, desfaz traço por traço. Nome e cargo são campos de verdade,
 * então dá para assinar só com o nome, sem desenhar (acessível a quem não consegue fazer o traço).
 */
function Assinatura({ k, linha, fechar }: { k: K; linha: Linha; fechar?: () => void }) {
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
function traco(g: CanvasRenderingContext2D, t: Ponto[]) {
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
function Relatorio1({ k, r, voltar }: { k: K; r: R; voltar: () => void }) {
  const s = SIT[r.v.situacao]
  return (
    <main className="nv-r nv-r1">
      <Topo linha={1} titulo={r.nomeLocal} sobre="Relatório da visita" voltar={voltar} />
      <section className={'nv-r1-heroi ' + s} aria-label="Classificação da visita">
        <div className="nv-r1-heroi-cab">
          <span className="nv-r1-pilula">Classificação da IA</span>
          <span className="nv-r1-num">nº {r.numero}</span>
        </div>
        <h2>Visita {r.v.nome.toLowerCase()}</h2>
        <div className="nv-r1-indice" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.v.pontos} aria-label="Índice de problemas, de 0 a 100">
          <span style={{ width: `${Math.max(3, r.v.pontos)}%` }} />
        </div>
        <p className="nv-r1-indice-tx"><b>{r.v.pontos}</b> de 100 no índice · 0 é tudo bom</p>
        <p>{r.texto}</p>
      </section>
      {r.v.criticos.length > 0 && (
        <p className="nv-r-alerta" role="note"><Ic n="alerta" t={18} />Alerta crítico no PDF: {r.v.criticos.map((x) => x.nome).join(', ')}</p>
      )}
      <section className="nv-r1-sum" aria-label="O que vai no PDF">
        <p className="nv-c-rot">O que vai no PDF</p>
        <ol>{r.sumario.map((x, i) => <li key={x.t} style={{ animationDelay: `${i * 40}ms` }}><span className="nv-r1-sum-n">{i + 1}</span><div><b>{x.t}</b><small>{x.s}</small></div></li>)}</ol>
      </section>
      <section className="nv-r-cartao" aria-label="Assinatura do responsável pelo local">
        <p className="nv-c-rot">Assinatura do responsável · opcional</p>
        <Assinatura k={k} linha={1} />
      </section>
      <Marca r={r} />
      <Extracoes r={r} />
      <Situacao_ e={r.estado} linha={1} />
      <Acoes r={r} linha={1} fixo />
    </main>
  )
}

// ---------------------------------------------------------------- 2 Escuro · painel
function Relatorio2({ k, r, voltar }: { k: K; r: R; voltar: () => void }) {
  const s = SIT[r.v.situacao]
  const R_ = 52, C = 2 * Math.PI * R_
  const grade: [string, number, string?][] = [
    [r.blocos.toUpperCase(), r.v.avaliados], ['PÉSSIMO', r.v.pessimos, 'pessimo'], ['REGULAR', r.v.regulares, 'regular'], ['BOM', r.v.bons, 'bom'],
    ['FOTOS', r.v.fotos], ['RELATOS', r.v.audios + r.v.textos], ['CONF. NÃO', r.v.naoConferencia, r.v.naoConferencia ? 'pessimo' : undefined], ['APOIOS', r.d.apoios.length],
  ]
  return (
    <main className="nv-r nv-r2">
      <Topo linha={2} titulo={r.nomeLocal} sobre={`DOC · ${r.numero}`} voltar={voltar} />
      <div className="nv-r2-palco">
        <section className={'nv-r2-anel ' + s} aria-label={`Visita ${r.v.nome}, índice ${r.v.pontos} de 100`}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r={R_} className="trilho" />
            <circle cx="60" cy="60" r={R_} className="valor" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0.02, r.v.pontos / 100))} />
          </svg>
          <div><b className="nv-mono">{r.v.pontos}</b><small className="nv-mono">ÍNDICE</small><span>{r.v.nome}</span></div>
        </section>
        <dl className="nv-r2-grade">{grade.map(([t, n, c]) => <div key={t} className={c ?? ''}><dt className="nv-mono">{t}</dt><dd className="nv-mono">{String(n).padStart(2, '0')}</dd></div>)}</dl>
      </div>
      <p className="nv-r2-parecer"><span className="nv-mono">PARECER</span>{r.texto}</p>
      <div className="nv-r2-duas">
        <section className="nv-r-cartao" aria-label="Assinatura do responsável pelo local">
          <p className="nv-c-rot nv-mono">ASSINATURA · OPCIONAL</p>
          <Assinatura k={k} linha={2} />
        </section>
        <div>
          <Marca r={r} />
          <Extracoes r={r} mono />
        </div>
      </div>
      <Situacao_ e={r.estado} linha={2} />
      <Acoes r={r} linha={2} />
    </main>
  )
}

// ---------------------------------------------------------------- 3 Cor do cliente · conversa
function Bolha({ children, nota, respostas }: { children: ReactNode; nota?: Situacao; respostas?: { t: string; f: () => void; prim?: boolean }[] }) {
  return (
    <div className={'nv-c3-app' + (nota ? ' nota ' + SIT[nota] : '')}>
      <span className="nv-c3-av" aria-hidden="true"><Ic n="brilho" t={14} /></span>
      <div>
        <p>{children}</p>
        {respostas && respostas.length > 0 && <div className="nv-c3-rapidas">{respostas.map((x) => <button type="button" key={x.t} className={'toque' + (x.prim ? ' prim' : '')} onClick={x.f}>{x.t}</button>)}</div>}
      </div>
    </div>
  )
}
function Relatorio3({ k, r, voltar }: { k: K; r: R; voltar: () => void }) {
  const [passo, setPasso] = useState<'assinar' | 'quadro' | 'entregar'>(r.d.assinatura || r.d.extracoes?.length ? 'entregar' : 'assinar')
  const fim = useRef<HTMLDivElement>(null)
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [passo, r.estado.t])
  const ir = (p: typeof passo) => { tocar(); setPasso(p) }
  return (
    <main className="nv-r nv-r3 nv-c-nota3">
      <Topo linha={3} titulo={r.nomeLocal} sobre="Relatório" voltar={voltar} />
      <div className="nv-r3-conversa">
        <Bolha nota={r.v.situacao}>A visita ficou <b>{r.v.nome.toLowerCase()}</b>, com índice {r.v.pontos} de 100. {r.texto}</Bolha>
        <div className="nv-r3-doc" aria-label="O documento">
          <span className="nv-r3-doc-capa" aria-hidden="true"><Ic n="doc" t={22} /></span>
          <div><b>Relatório nº {r.numero}</b><small>{r.sumario.length} partes · {r.v.fotos} {r.v.fotos === 1 ? 'foto' : 'fotos'} no anexo{r.d.apoios.length ? ` · ${r.d.apoios.length} apoio${r.d.apoios.length > 1 ? 's' : ''}` : ''}</small></div>
        </div>
        {passo === 'assinar' && <Bolha respostas={[{ t: 'Assinar agora', f: () => ir('quadro'), prim: true }, { t: 'Seguir sem assinatura', f: () => ir('entregar') }]}>O responsável pelo local quer assinar? É opcional.</Bolha>}
        {passo === 'quadro' && (
          <>
            <Bolha>Passe o aparelho para quem responde pelo local. Pode assinar com o dedo ou só digitar o nome.</Bolha>
            <div className="nv-r3-quadro"><Assinatura k={k} linha={3} fechar={() => ir('entregar')} /></div>
          </>
        )}
        {passo === 'entregar' && (
          <>
            {r.d.assinatura
              ? <div className="nv-r3-eu"><p>Assinado por {r.d.assinatura.nome}{r.d.assinatura.cargo ? `, ${r.d.assinatura.cargo}` : ''}</p><button type="button" className="nv-r-link toque" onClick={() => ir('quadro')}>Refazer</button></div>
              : <div className="nv-r3-eu"><p>Sem assinatura do responsável</p><button type="button" className="nv-r-link toque" onClick={() => ir('quadro')}>Assinar</button></div>}
            <Bolha>Pronto para entregar. O PDF leva todas as fotos no anexo e, na borda de cada página, o seu nome, a data e a hora do download.</Bolha>
            <Marca r={r} />
            <Extracoes r={r} />
            <Situacao_ e={r.estado} linha={3} />
            <Acoes r={r} linha={3} />
          </>
        )}
        <div ref={fim} />
      </div>
    </main>
  )
}
