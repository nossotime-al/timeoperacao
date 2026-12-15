import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { get } from 'firebase/database'
import logoNT from './assets/nosso-time.svg'
import { auth, no } from './lib/firebase'
import { marcaGuardada } from './lib/marcaApp'
import { entregarArquivo } from './lib/entregarArquivo'
import { nomeDoPdf, pdfDaFolha } from './lib/pdfDaFolha'
import { atrasado, emAberto, reincidente, type Chamado } from './lib/chamados'

const quando = (n?: number) => (n ? new Date(n).toLocaleString('pt-BR', { timeZone: 'America/Maceio', dateStyle: 'short', timeStyle: 'short' }) : '')

/*
 * Relatório em qualquer tela, para todos os perfis: o botão "📄 Relatório" abre uma folha pronta para
 * salvar em PDF (Imprimir › Salvar como PDF) ou mandar o resumo pelo WhatsApp.
 * Cada pessoa só vê no relatório o que já pode ver no app.
 */

/** barra = índice da coluna numérica que vira barra (gráfico dentro da tabela). */
export type Secao = { titulo: string; colunas: string[]; linhas: (string | number)[][]; vazio?: string; barra?: number }
export type Fatia = { rotulo: string; valor: number; cor: string }
/** B2-02: foto do chamado (antes ou depois), com a data e quem tirou. grupo = de qual chamado. */
export type FotoRelatorio = { url: string; legenda: string; quando: number; quem: string; grupo?: string }
export type DadosRelatorio = { titulo: string; sub?: string; numeros: { rotulo: string; valor: string | number; cor?: string }[]; secoes: Secao[]; grafico?: { titulo: string; fatias: Fatia[] }; resumo?: string; fotos?: FotoRelatorio[] }
/** Máximo de fotos num relatório (o PDF não fica gigante); o resto fica no app. */
const LIMITE_FOTOS = 60
export type Periodo = 7 | 30 | 90 | 0
const PERIODOS: { p: Periodo; t: string }[] = [{ p: 7, t: '7 dias' }, { p: 30, t: '30 dias' }, { p: 90, t: '90 dias' }, { p: 0, t: 'Tudo' }]
export const desdeDe = (p: Periodo) => (p ? Date.now() - p * 864e5 : 0)
const nomePeriodo = (p: Periodo) => (p ? `Últimos ${p} dias` : 'Todo o período')

export function textoWhatsApp(d: DadosRelatorio, p: Periodo) {
  const linhas = [`*${d.titulo}*`, d.sub ?? '', `${nomePeriodo(p)} · gerado em ${quando(Date.now())}`, '']
  d.numeros.forEach((n) => linhas.push(`• ${n.rotulo}: *${n.valor}*`))
  d.secoes.forEach((s) => {
    if (!s.linhas.length) return
    linhas.push('', `*${s.titulo}*`)
    s.linhas.slice(0, 10).forEach((l) => linhas.push(`- ${l.filter((x) => x !== '' && x != null).join(' · ')}`))
    if (s.linhas.length > 10) linhas.push(`(+${s.linhas.length - 10} no PDF)`)
  })
  linhas.push('', '_Nosso Time · Em Campo_')
  return linhas.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
}

/** Botão + folha do relatório. `gerar` recebe a data inicial do período escolhido (0 = tudo). */
export function BotaoRelatorio({ gerar, rotulo = <><svg className="ico" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></svg> Gerar relatório</>, classe = '', semPeriodo }: { gerar: (desde: number) => DadosRelatorio; rotulo?: ReactNode; classe?: string; semPeriodo?: boolean }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button className={'botao-relatorio ' + classe} onClick={() => setAberto(true)}>{rotulo}</button>
      {aberto && <FolhaRelatorio gerar={gerar} fechar={() => setAberto(false)} semPeriodo={semPeriodo} />}
    </>
  )
}

function FolhaRelatorio({ gerar, fechar, semPeriodo }: { gerar: (desde: number) => DadosRelatorio; fechar: () => void; semPeriodo?: boolean }) {
  const [p, setP] = useState<Periodo>(semPeriodo ? 0 : 30)
  const [cli, setCli] = useState<{ logo: string; org: string }>({ logo: '', org: '' })
  useEffect(() => {
    void Promise.all([get(no('config', 'logo_url')).catch(() => null), get(no('config', 'nome')).catch(() => null)])
      .then(([l, o]) => setCli({ logo: (l?.val() as string) || '', org: (o?.val() as string) || '' }))
  }, [])
  const d = gerar(desdeDe(p))
  const quemGerou = auth.currentUser?.displayName || auth.currentUser?.email || ''
  const totalG = d.grafico ? d.grafico.fatias.reduce((n, f) => n + f.valor, 0) : 0
  useEffect(() => {
    document.body.classList.add('com-relatorio')
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    addEventListener('keydown', esc)
    return () => { document.body.classList.remove('com-relatorio'); removeEventListener('keydown', esc) }
  }, [fechar])
  // Salvar PDF gera o arquivo PDF de verdade (14/12): no iPhone a impressão não gerava arquivo. Só se falhar, cai na impressão.
  const folha = useRef<HTMLElement>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const imprimir = () => { const t = document.title; document.title = `${d.titulo} - ${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}`; print(); document.title = t }
  const pdf = async () => {
    if (gerandoPdf) return
    if (!folha.current) { imprimir(); return }
    setGerandoPdf(true)
    try { await entregarArquivo(await pdfDaFolha(folha.current, d.titulo), nomeDoPdf(d.titulo), 'application/pdf') }
    catch (e) { console.error(e); imprimir() }
    finally { setGerandoPdf(false) }
  }
  const zap = () => open('https://wa.me/?text=' + encodeURIComponent(textoWhatsApp(d, p)), '_blank', 'noopener')
  return createPortal(
    <div className="rel-overlay" role="dialog" aria-modal="true" aria-label={d.titulo}>
      <div className="rel-acoes">
        <button className={'primario' + (gerandoPdf ? ' rel-gerando' : '')} onClick={() => void pdf()} disabled={gerandoPdf} aria-busy={gerandoPdf}>Salvar PDF</button>
        <button onClick={zap}>WhatsApp</button>
        <button className="quieto" onClick={fechar} aria-label="Fechar">✕</button>
      </div>
      {!semPeriodo && <div className="filtros rel-periodo">{PERIODOS.map((x) => <button key={x.p} className={'pilula' + (x.p === p ? ' on' : '')} onClick={() => setP(x.p)}>{x.t}</button>)}</div>}
      <article className="rel-folha" ref={folha}>
        {/* capa em div (não em header): a impressão do app esconde todo header, e a capa sumia do PDF. Trava: scripts/travas.mjs */}
        <div className="rel-capa">
          <div className="rel-marcas"><img src={logoNT} alt="Nosso Time" className="rel-nt" />{cli.logo && <img src={cli.logo} alt="Logo" className="rel-cli" />}</div>
          <p className="rel-org">{[marcaGuardada() && `Nosso Time ${marcaGuardada()}`, cli.org].filter(Boolean).join(' · ') || 'Nosso Time'}</p>
          <h1>{d.titulo}</h1>
          {d.sub && <p className="rel-sub">{d.sub}</p>}
          <p className="rel-meta">{nomePeriodo(p)} · gerado em {quando(Date.now())}{quemGerou ? ` · ${quemGerou}` : ''}</p>
        </div>
        {d.resumo && <p className="rel-resumo">{d.resumo}</p>}
        {d.numeros.length > 0 && <div className="rel-numeros">{d.numeros.map((n) => <div key={n.rotulo} className={n.cor ?? ''}><b>{n.valor}</b><span>{n.rotulo}</span></div>)}</div>}
        {d.grafico && totalG > 0 && (
          <section className="rel-grafico">
            <h2>{d.grafico.titulo}</h2>
            <div className="rel-pilha">{d.grafico.fatias.filter((f) => f.valor).map((f) => <span key={f.rotulo} style={{ width: `${(f.valor / totalG) * 100}%`, background: f.cor }} title={`${f.rotulo}: ${f.valor}`} />)}</div>
            <div className="rel-legenda">{d.grafico.fatias.map((f) => <span key={f.rotulo}><i style={{ background: f.cor }} />{f.rotulo}: <b>{f.valor}</b> ({Math.round((f.valor / totalG) * 100)}%)</span>)}</div>
          </section>
        )}
        {d.secoes.map((s) => {
          const max = s.barra != null ? Math.max(1, ...s.linhas.map((l) => Number(l[s.barra!]) || 0)) : 1
          return (
            <section key={s.titulo}>
              <h2>{s.titulo} <small>{s.linhas.length}</small></h2>
              {s.linhas.length ? (
                <table><thead><tr>{s.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{s.linhas.map((l, i) => <tr key={i}>{l.map((x, j) => <td key={j}>{j === s.barra ? <span className="rel-barra"><i style={{ width: `${((Number(x) || 0) / max) * 100}%` }} /><b>{x}</b></span> : x}</td>)}</tr>)}</tbody></table>
              ) : <p className="dica">{s.vazio ?? 'Nada neste período.'}</p>}
            </section>
          )
        })}
        {!!d.fotos?.length && <FotosRelatorio fotos={d.fotos} />}
        <footer><img src={logoNT} alt="" /> Relatório gerado pelo Nosso Time a partir dos registros do app, sem edição manual · {quando(Date.now())}</footer>
      </article>
    </div>,
    document.body,
  )
}

/** B2-02: fotos de antes e depois em grade. Poucos chamados: fotos grandes; muitos: miniaturas, 4 por linha. */
function FotosRelatorio({ fotos }: { fotos: FotoRelatorio[] }) {
  const mostrar = fotos.slice(0, LIMITE_FOTOS)
  const grupos = new Map<string, FotoRelatorio[]>()
  mostrar.forEach((f) => grupos.set(f.grupo ?? '', [...(grupos.get(f.grupo ?? '') ?? []), f]))
  const mini = grupos.size > 3
  return (
    <section className="rel-fotos">
      <h2>Fotos de antes e depois <small>{fotos.length}</small></h2>
      <div className={'rel-pares' + (mini ? ' mini' : '')}>
        {[...grupos.entries()].map(([g, fs]) => (
          <div key={g} className="rel-par">
            <b>{g.split('|')[0]}</b>
            <div className="rel-fotos-grade">
              {fs.map((f, k) => (
                <figure key={f.url + k}>
                  <img src={f.url} alt={`${f.legenda} · ${g.split('|')[0]}`} loading="eager" />
                  <figcaption><b>{f.legenda}</b><span>{quando(f.quando)}{f.quem ? ` · ${f.quem}` : ''}</span></figcaption>
                </figure>
              ))}
            </div>
          </div>
        ))}
      </div>
      {fotos.length > LIMITE_FOTOS && <p className="dica">Mais {fotos.length - LIMITE_FOTOS} foto(s) no app. Escolha um período menor para ver todas.</p>}
    </section>
  )
}
/** B2-02: as fotos de antes e depois de cada chamado, lado a lado. */
export function fotosDosChamados(cs: Chamado[]): FotoRelatorio[] {
  const out: FotoRelatorio[] = []
  for (const c of [...cs].sort((a, b) => a.aberto_em - b.aberto_em)) {
    const g = `${c.unidade_nome} · ${c.ambiente}|${c.id}`
    if (c.foto_antes?.url) out.push({ url: c.foto_antes.url, legenda: 'Antes', quando: c.foto_antes.em || c.aberto_em, quem: c.aberto_por_nome, grupo: g })
    if (c.foto_depois?.url) out.push({ url: c.foto_depois.url, legenda: 'Depois', quando: c.foto_depois.em || c.resolvido_em || 0, quem: c.resolvido_por_nome || '', grupo: g })
  }
  return out
}

/* ---------------------------------------------------------------- relatórios prontos */
const dia = (n?: number) => (n ? new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '-')
const sit = (c: Chamado) => (atrasado(c) ? 'Atrasado' : c.status === 'aberto' ? 'Aberto' : c.status === 'andamento' ? 'Fazendo' : c.status === 'resolvido' ? 'Resolvido' : 'Cancelado')

/** Chamados: números, gráfico, por escola, por responsável, atrasados e resolvidos. */
export function relatorioChamados(cs: Chamado[], desde: number, titulo = 'Chamados', sub?: string): DadosRelatorio {
  const l = cs.filter((c) => !desde || c.aberto_em >= desde || emAberto(c) || (c.resolvido_em ?? 0) >= desde)
  const abertos = l.filter(emAberto), atras = l.filter((c) => atrasado(c)), res = l.filter((c) => c.status === 'resolvido')
  const noPrazo = res.filter((c) => (c.resolvido_em ?? 0) <= c.prazo).length
  const porEscola = new Map<string, { a: number; t: number; r: number }>()
  const porResp = new Map<string, { a: number; r: number; p: number }>()
  for (const c of l) {
    const e = porEscola.get(c.unidade_nome) ?? { a: 0, t: 0, r: 0 }; if (emAberto(c)) e.a++; if (atrasado(c)) e.t++; if (c.status === 'resolvido') e.r++; porEscola.set(c.unidade_nome, e)
    const n = c.status === 'resolvido' ? c.resolvido_por_nome || 'Sem nome' : c.responsavel_nome || 'Sem responsável'
    const x = porResp.get(n) ?? { a: 0, r: 0, p: 0 }; if (emAberto(c)) x.a++; if (c.status === 'resolvido') { x.r++; if ((c.resolvido_em ?? 0) <= c.prazo) x.p++ } porResp.set(n, x)
  }
  const linha = (c: Chamado) => [c.unidade_nome, `${c.ambiente} · ${c.categoria_problema}`, c.prioridade, sit(c), dia(c.prazo), c.responsavel_nome || '-']
  const col = ['Escola', 'Ambiente / problema', 'Prioridade', 'Situação', 'Prazo', 'Responsável']
  return {
    titulo, sub,
    fotos: fotosDosChamados(l),
    resumo: `No período: ${l.length} chamado(s), ${abertos.length} em aberto, ${atras.length} atrasado(s), ${res.length} resolvido(s)${res.length ? ` (${Math.round((noPrazo / res.length) * 100)}% no prazo)` : ''}. ${l.filter(reincidente).length} reincidente(s).`,
    grafico: { titulo: 'Situação dos chamados', fatias: [
      { rotulo: 'Atrasados', valor: atras.length, cor: '#dc2626' },
      { rotulo: 'Abertos no prazo', valor: abertos.length - atras.length, cor: '#2563eb' },
      { rotulo: 'Resolvidos', valor: res.length, cor: '#16a34a' },
      { rotulo: 'Cancelados', valor: l.filter((c) => c.status === 'cancelado').length, cor: '#94a3b8' },
    ] },
    numeros: [
      { rotulo: 'No período', valor: l.length },
      { rotulo: 'Em aberto', valor: abertos.length, cor: 'azul' },
      { rotulo: 'Atrasados', valor: atras.length, cor: 'vermelho' },
      { rotulo: 'Resolvidos', valor: res.length, cor: 'verde' },
      { rotulo: 'No prazo', valor: res.length ? Math.round((noPrazo / res.length) * 100) + '%' : '-', cor: 'ouro' },
      { rotulo: 'Urgentes abertos', valor: abertos.filter((c) => c.prioridade === 'Urgente').length, cor: 'vermelho' },
    ],
    secoes: [
      { titulo: 'Atrasados', colunas: col, linhas: atras.sort((a, b) => a.prazo - b.prazo).map(linha), vazio: 'Nenhum atrasado.' },
      { titulo: 'Por escola', colunas: ['Escola', 'Abertos', 'Atrasados', 'Resolvidos'], linhas: [...porEscola].sort(([, a], [, b]) => b.t - a.t || b.a - a.a).map(([n, v]) => [n, v.a, v.t, v.r]), barra: 1 },
      { titulo: 'Por responsável', colunas: ['Pessoa / equipe', 'Abertos', 'Resolvidos', 'No prazo'], linhas: [...porResp].sort(([, a], [, b]) => b.r - a.r).map(([n, v]) => [n, v.a, v.r, v.r ? Math.round((v.p / v.r) * 100) + '%' : '-']), barra: 2 },
      { titulo: 'Em aberto', colunas: col, linhas: abertos.filter((c) => !atrasado(c)).map(linha) },
      { titulo: 'Resolvidos', colunas: ['Escola', 'Ambiente', 'Por', 'Em', 'Relato'], linhas: res.sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).map((c) => [c.unidade_nome, c.ambiente, c.resolvido_por_nome ?? '-', dia(c.resolvido_em), (c.relato ?? '').slice(0, 140)]) },
    ],
  }
}
