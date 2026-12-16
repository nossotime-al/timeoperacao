import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { textoDistancia } from '../lib/geo'
import type { Situacao } from '../lib/modelo'
import { ApoiosLista } from './Apoio'
import { SIT, hora, resumoAmb, type K } from './Coleta'
import type { AmbienteC } from './coleta'
import { Ic } from './icones'
import { tocar } from './linha'
import { nomeDoLocal } from './locais'
import { Assinatura, Extracoes, Marca, Situacao_, useRelatorio, type R } from './Relatorio'
import { dataHora, veredito, type Usuario, type Veredito } from './relatorio'
import { roteiroDe } from './roteiros'
import { Alvo, Toque } from './Clicavel'
import { Ajuda } from './AjudaNova'
import { ComparacaoNota } from './Comparacao'
import { chaveItem } from './comparar'

/*
 * Nota do time e relatório da visita nas três propostas aprovadas (11/12):
 *   Aurora (linha 1): cartão de resultado com a barra dos três tons, ambientes em cartões e barra fixa com o botão escuro.
 *   Cockpit (linha 2): painel de classificação com o índice em LEDs, contadores e a estrutura do PDF em lista conferida.
 *   Marca (linha 3): o resultado grande no topo azul, anel do índice e o documento em folha com as ações redondas.
 * Mesmas funções de antes: a nota de cada ambiente, chegada, conferência, roteiro, apoios, assinatura opcional,
 * PDF com marca d'água, WhatsApp, copiar o resumo e quem já baixou.
 */

type Nav = { k: K; voltar: () => void; seguir: () => void }

function useNota(k: K) {
  const { c, m } = k
  const v = useMemo(() => veredito(c.d, c.perguntas), [c.d, c.perguntas])
  const ambs = c.d.ambientes
  const titulo = nomeDoLocal(k.local, k.pasta.sigla)
  return { c, m, v, ambs, titulo }
}

/** Os três tons lado a lado, do tamanho de cada parte. */
function Barra({ v, cls }: { v: Veredito; cls: string }) {
  const partes: [Situacao, number][] = [['Bom', v.bons], ['Regular', v.regulares], ['Péssimo', v.pessimos]]
  return (
    <div className={cls} role="img" aria-label={`${v.bons} bom, ${v.regulares} regular, ${v.pessimos} péssimo`}>
      {partes.filter(([, n]) => n > 0).map(([s, n], i) => <i key={s} className={SIT[s]} style={{ flexGrow: n, animationDelay: `${i * 90}ms` } as CSSProperties} />)}
    </div>
  )
}
/** Toque numa contagem leva ao primeiro ambiente com aquela situação na lista logo abaixo. */
function irAo(c: string) {
  const li = document.querySelector<HTMLElement>(`.rn-lista > li.${c}`)
  if (!li) return
  li.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  li.focus({ preventScroll: true })
}
const fala = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

function Contas({ v, cls }: { v: Veredito; cls: string }) {
  const it: [string, number, string, string][] = [['bom', v.bons, 'Bom', fala(v.bons, 'ambiente bom', 'ambientes bons')], ['regular', v.regulares, 'Regular', fala(v.regulares, 'ambiente regular', 'ambientes regulares')], ['pessimo', v.pessimos, 'Péssimo', fala(v.pessimos, 'ambiente péssimo', 'ambientes péssimos')]]
  return (
    <ul className={cls} aria-label="Ambientes por situação">
      {it.map(([c, n, t, r]) => <li key={c} className={c}>{n > 0 ? <Toque rotulo={`${r}. Ver na lista`} ir={() => irAo(c)}><i />{n} {t}</Toque> : <><i />{n} {t}</>}</li>)}
    </ul>
  )
}

/** Chegada, conferência, roteiro e apoios, os mesmos dados da nota de antes. */
function Extras({ k, mono }: { k: K; mono?: boolean }) {
  const { c } = k
  const chegada = c.d.chegada
  const fonte = roteiroDe(c.d.modo)?.fonte
  return (
    <>
      {(chegada || c.perguntas.length > 0 || fonte) && (
        <dl className="rn-extra">
          {chegada && <div><dt>Chegada</dt><dd className={mono ? 'nv-mono' : ''}>{hora(chegada.em)}{chegada.distancia_m != null ? ` · ${textoDistancia(chegada.distancia_m)}${chegada.fora ? ', fora do local' : ''}` : ''}</dd></div>}
          {c.perguntas.length > 0 && (
            <div className="col"><dt>Conferência</dt><dd><ul className="rn-conf">{c.perguntas.map((p) => {
              const r = c.d.conferencia[p.id]
              return <li key={p.id} className={r === 'Sim' ? 'sim' : r === 'Não' ? 'nao' : r ? 'na' : 'sem'}><span>{p.t}</span><b>{r ?? 'Sem resposta'}</b></li>
            })}</ul></dd></div>
          )}
          {fonte && <div><dt>Roteiro</dt><dd>{fonte}</dd></div>}
        </dl>
      )}
      {c.d.apoios.length > 0 && (
        <section className="rn-apoio" aria-label="Pedidos de apoio que vão no relatório">
          <p className="rn-rot">Apoio de outras secretarias · vai no relatório</p>
          <ApoiosLista k={k} compacto rotulo="Pedidos de apoio que vão no relatório" />
        </section>
      )}
      <p className="rn-letra">A nota do time é a que vale no relatório. Se você mandar mais coisa num ambiente, a nota dele é refeita.{c.previa ? ' Na prévia a nota é simulada.' : ''}</p>
    </>
  )
}

function meta(a: AmbienteC, certeza?: boolean) {
  if (!a.ia) return ''
  return [a.ia.categoria, resumoAmb(a), certeza && a.ia.certeza != null ? `certeza ${Math.round(a.ia.certeza * 100)}%` : ''].filter(Boolean).join(' · ')
}

// ================================================================ NOTA
export function NotaNova({ linha, ...p }: Nav & { linha: 1 | 2 | 3 }) {
  useEffect(() => { scrollTo({ top: 0 }) }, [])
  return linha === 2 ? <NotaCk {...p} /> : linha === 3 ? <NotaMc {...p} /> : <NotaAu {...p} />
}

function NotaAu({ k, voltar, seguir }: Nav) {
  const { v, ambs, titulo } = useNota(k)
  const s = SIT[v.situacao]
  return (
    <main className="au-n rn">
      <header className="rn-topo">
        <button type="button" className="au-icbt toque" onClick={voltar} aria-label="Voltar à coleta"><Ic n="voltar" /></button>
        <div><span className="au-n-sob"><Ic n="brilho" t={14} w={2.2} />Nota do time</span><h1>{titulo}</h1></div>
      </header>
      <section className={'au-n-res ' + s} aria-label={`Resultado da visita: ${v.nome}, índice ${v.pontos} de 100`}>
        <div className="au-n-res-l"><small>Resultado da visita<Ajuda chave="nota-ia" /></small><h2>{v.nome}</h2></div>
        <div className="au-n-res-r"><b className="nv-mono">{v.pontos}<span>/100</span></b><small>índice · 0 é tudo bom</small></div>
        <Barra v={v} cls="rn-barra" />
        <Contas v={v} cls="rn-contas" />
      </section>
      <ComparacaoNota k={k} />
      <ul className="rn-lista au-n-lista">
        {ambs.map((a, i) => a.ia && (
          <li key={a.id} tabIndex={-1} data-cv={chaveItem(a.nome)} className={SIT[a.ia.situacao]} style={{ animationDelay: `${i * 60}ms` }}>
            <div className="rn-cab"><b>{a.nome}</b><span className="rn-sit">{a.ia.situacao}</span></div>
            <p>{a.ia.descricao}</p>
            <small>{meta(a)}</small>
          </li>
        ))}
      </ul>
      <Extras k={k} />
      <div className="au-n-barra">
        <button type="button" className="au-icbt toque" onClick={voltar} aria-label="Voltar à coleta"><Ic n="voltar" /></button>
        <button type="button" className="au-btn toque" onClick={seguir}>Seguir para o relatório<span className="au-bola" aria-hidden="true"><Ic n="seta" t={20} /></span></button>
      </div>
    </main>
  )
}

function NotaCk({ k, voltar, seguir }: Nav) {
  const { m, v, ambs, titulo } = useNota(k)
  const s = SIT[v.situacao]
  const acesos = Math.round(v.pontos / 2.5)
  const contas: [string, number, string][] = [['Bom', v.bons, 'bom'], ['Regular', v.regulares, 'regular'], ['Péssimo', v.pessimos, 'pessimo']]
  return (
    <main className="ck-n rn">
      <div className="ck-grade" aria-hidden="true" />
      <header className="rn-topo">
        <button type="button" className="ck-icbt toque" onClick={voltar} aria-label="Voltar à coleta"><Ic n="voltar" /></button>
        <div><span className="ck-hud nv-mono"><Ic n="brilho" t={13} w={2.2} />Avaliação do time<Ajuda chave="nota-ia" /></span><h1>{titulo}</h1></div>
      </header>
      <section className={'ck-n-painel ' + s} aria-label={`Classificação ${v.nome}, índice ${v.pontos} de 100`}>
        <div className="ck-n-painel-cab">
          <div><small className="nv-mono">Classificação</small><b>{v.nome}</b></div>
          <div><small className="nv-mono">Índice</small><b className="nv-mono">{v.pontos}<span>/100</span></b></div>
        </div>
        <div className="ck-n-leds" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v.pontos} aria-label="Índice de problemas, 0 é tudo bom">
          {Array.from({ length: 40 }, (_, i) => <i key={i} className={i < acesos ? 'on' : ''} style={{ '--i': i } as CSSProperties} />)}
        </div>
        <div className="ck-n-escala nv-mono" aria-hidden="true"><span>0 tudo bom</span><span>50</span><span>100</span></div>
      </section>
      <dl className="ck-n-contas">{contas.map(([t, n, c]) => <div key={t} className={c + (n > 0 ? ' nv-clica' : '')}>{n > 0 && <Alvo rotulo={`${n} ${t.toLowerCase()}. Ver na lista`} ir={() => irAo(c)} />}<dt className="nv-mono">{t}</dt><dd className="nv-mono">{n}</dd></div>)}</dl>
      <ComparacaoNota k={k} />
      <p className="ck-n-rot nv-mono">Por {m.blocos.split(' ')[0].toLowerCase()}</p>
      <ol className="rn-lista ck-n-lista">
        {ambs.map((a, i) => a.ia && (
          <li key={a.id} tabIndex={-1} data-cv={chaveItem(a.nome)} className={SIT[a.ia.situacao]} style={{ animationDelay: `${i * 50}ms` }}>
            <span className="ck-n-num nv-mono">{i + 1}</span>
            <div>
              <div className="rn-cab"><b>{a.nome}</b><span className="rn-sit nv-mono">{a.ia.situacao}</span></div>
              <p>{a.ia.descricao}</p>
              <small className="nv-mono">{meta(a, true)}</small>
            </div>
          </li>
        ))}
      </ol>
      <Extras k={k} mono />
      <div className="ck-n-barra">
        <button type="button" className="ck-icbt toque" onClick={voltar} aria-label="Voltar à coleta"><Ic n="voltar" /></button>
        <button type="button" className="ck-bt toque" onClick={seguir}>Seguir para o relatório<Ic n="seta" t={20} /></button>
      </div>
    </main>
  )
}

function Anel({ pontos, cls, raio = 44, larg = 9 }: { pontos: number; cls: string; raio?: number; larg?: number }) {
  const C = 2 * Math.PI * raio
  const lado = (raio + larg) * 2
  return (
    <div className={cls} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pontos} aria-label={`Índice ${pontos} de 100, 0 é tudo bom`}>
      <svg viewBox={`0 0 ${lado} ${lado}`} aria-hidden="true">
        <circle cx={lado / 2} cy={lado / 2} r={raio} className="trilho" strokeWidth={larg} />
        <circle cx={lado / 2} cy={lado / 2} r={raio} className="valor" strokeWidth={larg} strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0.02, pontos / 100))} style={{ '--c': C } as CSSProperties} />
      </svg>
      <span><b>{pontos}</b><small>de 100</small></span>
    </div>
  )
}

function NotaMc({ k, voltar, seguir }: Nav) {
  const { v, ambs, titulo } = useNota(k)
  const s = SIT[v.situacao]
  return (
    <main className="mc-n rn">
      <div className="mc-n-heroi" aria-hidden="true" />
      <header className="rn-topo mc-n-topo">
        <button type="button" className="mc-ib toque" onClick={voltar} aria-label="Voltar à coleta"><Ic n="voltar" /></button>
        <div><span className="mc-n-sob"><Ic n="brilho" t={13} w={2.4} />Nota do time</span><h1>{titulo}</h1></div>
      </header>
      <section className={'mc-n-res ' + s} aria-label={`Esta visita ficou ${v.nome}, índice ${v.pontos} de 100`}>
        <div><small>Esta visita ficou<Ajuda chave="nota-ia" /></small><h2>{v.nome}</h2></div>
        <Anel pontos={v.pontos} cls="mc-n-anel" />
      </section>
      <Contas v={v} cls="rn-contas mc-n-contas" />
      <ComparacaoNota k={k} />
      <ul className="rn-lista mc-n-lista">
        {ambs.map((a, i) => a.ia && (
          <li key={a.id} tabIndex={-1} data-cv={chaveItem(a.nome)} className={SIT[a.ia.situacao]} style={{ animationDelay: `${i * 60}ms` }}>
            <div className="rn-cab"><i className="rn-ponto" aria-hidden="true" /><b>{a.nome}</b><span className="rn-sit">{a.ia.situacao}</span></div>
            <p>{a.ia.descricao}</p>
            <small>{meta(a)}</small>
          </li>
        ))}
      </ul>
      <Extras k={k} />
      <div className="mc-n-barra">
        <button type="button" className="mc-bt toque" onClick={seguir}>Seguir para o relatório<span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} /></span></button>
      </div>
    </main>
  )
}

// ================================================================ RELATÓRIO
export function RelNova({ linha, k, usuario, voltar }: { linha: 1 | 2 | 3; k: K; usuario: Usuario; voltar: () => void }) {
  const r = useRelatorio(k, usuario)
  useEffect(() => { scrollTo({ top: 0 }) }, [])
  return linha === 2 ? <RelCk k={k} r={r} voltar={voltar} /> : linha === 3 ? <RelMc k={k} r={r} voltar={voltar} /> : <RelAu k={k} r={r} voltar={voltar} />
}
type PR = { k: K; r: R; voltar: () => void }

/** O botão do PDF com os mesmos estados de antes: montando, pronto e baixar de novo. */
function Baixar({ r, cls, children }: { r: R; cls: string; children?: ReactNode }) {
  const gerando = r.estado.t === 'gerando'
  return (
    <button type="button" className={cls + ' toque'} onClick={() => void r.baixar()} disabled={gerando} aria-busy={gerando}>
      {gerando ? <span className="nv-gira" /> : <Ic n="baixar" t={20} />}
      {gerando ? 'Montando o PDF' : r.estado.t === 'feito' ? 'Baixar de novo' : (children ?? 'Baixar o PDF')}
    </button>
  )
}
const dataDa = (r: R) => dataHora(r.d.concluida ?? r.d.iniciada).replace(',', ' ·')
const letra = (r: R) => r.d.concluida ? `Visita concluída em ${dataHora(r.d.concluida)}.` : 'Baixar conclui a visita.'
function Alerta({ r }: { r: R }) {
  if (!r.v.criticos.length) return null
  return (
    <p className="rn-alerta" role="note"><Ic n="alerta" t={18} />
      <span><b>Alerta crítico no PDF</b><small>{r.v.criticos.map((x) => x.nome + (x.categoria ? ` · ${x.categoria}` : '')).join(', ')}</small></span>
    </p>
  )
}

function RelAu({ k, r, voltar }: PR) {
  const s = SIT[r.v.situacao]
  const [aberto, setAberto] = useState(-1)
  return (
    <main className="au-r rn">
      <header className="rn-topo">
        <button type="button" className="au-icbt toque" onClick={voltar} aria-label="Voltar à nota do time"><Ic n="voltar" /></button>
        <div><span className="au-n-sob">Relatório da visita<Ajuda chave="relatorio" /></span><h1 className="nv-mono">nº {r.numero}</h1></div>
      </header>
      <section className={'au-r-doc ' + s} aria-label="O documento">
        <div className="au-r-doc-cab">
          <span className="au-r-doc-ic" aria-hidden="true"><Ic n="doc" t={20} /></span>
          <div><b>Relatório de vistoria</b><small>{r.nomeLocal} · {dataDa(r)}</small></div>
          <span className="rn-sit">{r.v.nome} · {r.v.pontos}</span>
        </div>
        <Barra v={r.v} cls="rn-barra" />
        <p className="au-r-par">{r.texto}</p>
        <Alerta r={r} />
        <p className="rn-rot">O que vai no PDF</p>
        <ol className="au-r-sum">
          {r.sumario.map((x, i) => (
            <li key={x.t}><button type="button" className={'toque' + (aberto === i ? ' on' : '')} aria-expanded={aberto === i} onClick={() => { tocar(); setAberto(aberto === i ? -1 : i) }}><span className="nv-mono">{i + 1}</span>{x.t}</button></li>
          ))}
        </ol>
        {aberto >= 0 && r.sumario[aberto] && <p className="au-r-sum-tx" role="status"><b>{aberto + 1}. {r.sumario[aberto].t}</b> {r.sumario[aberto].s}</p>}
      </section>
      <section className="rn-ass au-r-ass" aria-label="Assinatura do responsável pelo local">
        <div className="rn-ass-cab"><h2>Assinatura do responsável<Ajuda chave="assinatura" /></h2><span>opcional</span></div>
        <Assinatura k={k} linha={1} />
      </section>
      <Marca r={r} />
      <Extracoes r={r} />
      <Situacao_ e={r.estado} linha={1} />
      <div className="au-r-barra">
        <div className="au-r-barra-bts">
          <Baixar r={r} cls="au-btn">Baixar PDF</Baixar>
          <button type="button" className="au-icbt toque" onClick={r.whats} aria-label="Mandar o resumo no WhatsApp"><Ic n="whatsapp" t={20} /></button>
          <button type="button" className="au-icbt toque" onClick={() => void r.copiar()} aria-label="Copiar o resumo"><Ic n="copiar" t={20} /></button>
        </div>
        <p>Marca d'água com o seu nome, a data e o código de conferência. {letra(r)}</p>
      </div>
    </main>
  )
}

function RelCk({ k, r, voltar }: PR) {
  const s = SIT[r.v.situacao]
  const feito = r.estado.t === 'feito'
  const grade: [string, ReactNode, string?][] = [
    ['Local', r.nomeLocal],
    ['Data', dataDa(r)],
    ['Classificação', `${r.v.nome} · ${r.v.pontos}`, s],
    [r.blocos.charAt(0).toUpperCase() + r.blocos.slice(1), `${r.v.avaliados} · ${r.v.bons}B ${r.v.regulares}R ${r.v.pessimos}P`],
    ['Marca d\'água', r.usuario.nome],
    ['Conferência', k.c.perguntas.length ? `${k.c.respondidas}/${k.c.perguntas.length}${r.v.naoConferencia ? ` · ${r.v.naoConferencia} não` : ''}` : 'código + borda'],
  ]
  return (
    <main className="ck-r rn">
      <div className="ck-grade" aria-hidden="true" />
      <header className="rn-topo">
        <button type="button" className="ck-icbt toque" onClick={voltar} aria-label="Voltar à nota do time"><Ic n="voltar" /></button>
        <div><span className="ck-hud nv-mono">Relatório<Ajuda chave="relatorio" /></span><h1 className="nv-mono">{r.numero}</h1></div>
        <span className={'ck-r-st nv-mono' + (feito ? ' ok' : '')} role="status">{feito ? <><Ic n="ok" t={13} w={2.6} />Baixado</> : r.d.concluida ? 'Concluída' : 'Pronto'}</span>
      </header>
      <dl className="ck-r-grade">{grade.map(([t, v, c]) => <div key={t} className={c ?? ''}><dt className="nv-mono">{t}</dt><dd className="nv-mono">{v}</dd></div>)}</dl>
      <Alerta r={r} />
      <p className="ck-r-par"><span className="nv-mono">Parecer</span>{r.texto}</p>
      <p className="ck-n-rot nv-mono">Estrutura do PDF</p>
      <ol className="ck-r-est">
        {r.sumario.map((x, i) => {
          const opc = x.t === 'Assinaturas' && !r.d.assinatura
          return (
            <li key={x.t} style={{ animationDelay: `${i * 35}ms` }}>
              <span className="nv-mono">{i + 1}</span>
              <div><b>{x.t}</b><small>{x.s}</small></div>
              {opc ? <em className="nv-mono">Opcional</em> : <Ic n="ok" t={16} w={2.4} />}
            </li>
          )
        })}
      </ol>
      <section className="rn-ass ck-r-ass" aria-label="Assinatura do responsável pelo local">
        <div className="rn-ass-cab"><h2 className="nv-mono">Assinatura<Ajuda chave="assinatura" /></h2><span className="nv-mono">Opcional</span></div>
        <Assinatura k={k} linha={2} />
      </section>
      <Marca r={r} />
      <Extracoes r={r} mono />
      <Situacao_ e={r.estado} linha={2} />
      <div className="ck-r-barra">
        <Baixar r={r} cls="ck-bt">Baixar PDF</Baixar>
        <button type="button" className="ck-icbt toque" onClick={r.whats} aria-label="Mandar o resumo no WhatsApp"><Ic n="whatsapp" t={20} /></button>
        <button type="button" className="ck-icbt toque" onClick={() => void r.copiar()} aria-label="Copiar o resumo"><Ic n="copiar" t={20} /></button>
        <p className="nv-mono">{letra(r)}</p>
      </div>
    </main>
  )
}

function RelMc({ k, r, voltar }: PR) {
  const s = SIT[r.v.situacao]
  const [assinar, setAssinar] = useState(false)
  const fotos = useMemo(() => k.c.d.ambientes.flatMap((a) => a.arquivos.filter((x) => !x.doc)).slice(0, 3), [k.c.d.ambientes])
  const ass = r.d.assinatura
  const abrirAss = () => { tocar(); setAssinar(true); setTimeout(() => document.getElementById('mc-r-ass')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60) }
  return (
    <main className="mc-r rn">
      <div className="mc-n-heroi alto" aria-hidden="true" />
      <header className="rn-topo mc-n-topo">
        <button type="button" className="mc-ib toque" onClick={voltar} aria-label="Voltar à nota do time"><Ic n="voltar" /></button>
        <div><span className="mc-n-sob">{r.estado.t === 'feito' ? 'Relatório baixado' : 'Relatório pronto'}<Ajuda chave="relatorio" /></span><h1 className="nv-mono">{r.numero}</h1></div>
      </header>
      <figure className={'mc-r-folha ' + s} aria-label="Prévia do documento">
        <div className="mc-r-folha-cab"><span aria-hidden="true"><Ic n="doc" t={15} /></span>Relatório de vistoria</div>
        <div className="mc-r-folha-corpo">
          <b>{r.nomeLocal}</b>
          <small>{dataDa(r)} · {r.usuario.nome}</small>
          <div className="mc-r-folha-sit"><span className="rn-sit">{r.v.nome} · {r.v.pontos}</span><Barra v={r.v} cls="rn-barra" /></div>
          {r.v.criticos.length > 0 && <span className="mc-r-folha-alerta">Alerta crítico: {r.v.criticos.map((x) => x.nome).join(', ')}</span>}
          <i /><i /><i className="curta" />
          {fotos.length > 0 && <div className="mc-r-folha-fotos">{fotos.map((f) => k.c.url(f.id) ? <img key={f.id} src={k.c.url(f.id)} alt="" /> : <span key={f.id} />)}</div>}
          <div className="mc-r-folha-ass">{ass?.png ? <img src={ass.png} alt="" /> : <span className="vazio">sem assinatura</span>}<small>{ass ? `${ass.nome}${ass.cargo ? ' · ' + ass.cargo : ''}` : 'Responsável pelo local'}</small></div>
        </div>
      </figure>
      <div className="mc-r-acoes">
        <Baixar r={r} cls="mc-r-redondo prim">PDF</Baixar>
        <button type="button" className="mc-r-redondo toque" onClick={r.whats}><Ic n="whatsapp" t={22} />WhatsApp</button>
        <button type="button" className="mc-r-redondo toque" onClick={() => void r.copiar()}><Ic n="copiar" t={22} />Copiar</button>
        <button type="button" className="mc-r-redondo toque" onClick={abrirAss} aria-expanded={assinar || !!ass}><Ic n="assinar" t={22} />{ass ? 'Assinado' : 'Assinar'}</button>
      </div>
      <p className="mc-r-dica">Assinatura do responsável é opcional · marca d'água com o seu nome</p>
      <Situacao_ e={r.estado} linha={3} />
      <Alerta r={r} />
      <div className="mc-r-par"><span className="mc-r-av" aria-hidden="true"><Ic n="brilho" t={14} /></span><p>{r.texto}</p></div>
      {(assinar || ass) && (
        <section id="mc-r-ass" className="rn-ass mc-r-ass" aria-label="Assinatura do responsável pelo local">
          <div className="rn-ass-cab"><h2>Assinatura do responsável<Ajuda chave="assinatura" /></h2><span>opcional</span></div>
          <Assinatura k={k} linha={3} fechar={ass ? undefined : () => setAssinar(false)} />
        </section>
      )}
      <Marca r={r} />
      <Extracoes r={r} />
      <div className="mc-n-barra">
        <Baixar r={r} cls="mc-bt">Baixar o PDF</Baixar>
        <p>{letra(r)}</p>
      </div>
    </main>
  )
}
