import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { RESPOSTAS, prontoAmb, type AmbienteC, type Resposta } from './coleta'
import { Ic, type NomeIcone } from './icones'
import { tocar } from './linha'
import { nomeDoLocal } from './locais'
import { comTransicao } from './movimento'
import { ApoiosLista } from './Apoio'
import { mmss } from './useGravador'
import { Ambientes3, Arquivos, BotaoApoio, podeApoio, Ficha, Nivel, Previa, Adicionar, SIT, Tocador, hora, minimo, umBloco, verbos, type K } from './Coleta'
import { Ajuda } from './AjudaNova'

/*
 * A coleta e a conferência nas três propostas aprovadas pelo dono em 11/12. Mesmas funções da coleta de antes:
 * falar (toque ou segure), foto com carimbo, escrever (com quem relatou), anexar, apoio de outra secretaria,
 * apagar e incluir ambiente, concluir e seguir, conferência Sim / Não / Não se aplica, ficha técnica e avaliar com a IA.
 *   Aurora (linha 1)  · abas em pílula, ambientes em fichas que deslizam, cartão do ambiente e doca com o microfone no centro
 *   Cockpit (linha 2) · trilho vertical numerado, painel do ambiente aberto e console com anel de progresso
 *   Marca (linha 3)   · cenário na cor do cliente, cartão empilhado, botão dourado; a conferência vem uma pergunta por vez
 */

// ---------------------------------------------------------------- peças comuns
const pad = (n: number) => String(n).padStart(2, '0')
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** "Consultório médico" → "Consultório"; "Recepção / Triagem" → "Recepção" */
const curto = (n: string) => { const s = n.split(' / ')[0]; return s.length > 16 ? s.split(' ')[0] : s }
const RCLS = ['sim', 'nao', 'na'] as const
const RIC: NomeIcone[] = ['ok', 'fechar', 'baixo']

function useAlvo(k: K) {
  const { c, g } = k
  const ambs = c.d.ambientes
  const at = c.d.ativo
  const depois = ambs.findIndex((x, i) => i > at && !prontoAmb(x))
  const prox = depois >= 0 ? depois : ambs.findIndex((x, i) => i !== at && !prontoAmb(x))
  const ir = (i: number) => { tocar(); if (g.gravando) void g.parar(); comTransicao(() => c.irPara(i)) }
  return { ambs, at, total: ambs.length, prox, ir }
}

/** O texto do "salvo" no estilo de cada linha. */
function salvoTxt(k: K) {
  const s = k.c.salvoAqui
  return s === 'salvando' ? 'Salvando' : s === 'sem-espaco' ? 'Sem espaço no aparelho' : `Salvo ${hora(k.c.d.salva)}`
}

/** Este é o último ambiente que faltava? (o retorno de c.concluir vem de dentro do setState e pode chegar tarde) */
const ultimo = (c: K['c']) => c.d.ambientes.every((x, i) => i === c.d.ativo || prontoAmb(x))

/** Fotos do ambiente em fichas que deslizam, com a hora do carimbo, e o atalho para mais uma foto. */
function Fotos({ k, a, mais }: { k: K; a: AmbienteC; mais: string }) {
  const fotos = a.arquivos.filter((x) => !x.doc)
  const docs = a.arquivos.filter((x) => x.doc)
  const pode = k.c.ferramentas.has('foto')
  const trilho = useRef<HTMLDivElement>(null)
  const antes = useRef(fotos.length)
  useEffect(() => {
    const el = trilho.current
    if (el && fotos.length > antes.current) el.scrollTo({ left: el.scrollWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    antes.current = fotos.length
  }, [fotos.length])
  return (
    <>
      {(fotos.length > 0 || pode || k.c.preparando > 0) && (
        <div ref={trilho} className="cn-fotos" role="list" aria-label={`Fotos de ${a.nome}`}>
          {fotos.map((f, i) => (
            <button type="button" role="listitem" key={f.id} className="cn-foto toque" onClick={() => k.abrir({ t: 'foto', amb: a.id, i })} aria-label={`Ver a foto ${i + 1} de ${fotos.length} em tela cheia`}>
              {k.c.url(f.id) ? <img src={k.c.url(f.id)} alt="" /> : <span className="nv-esq" />}
              <span className="cn-foto-h nv-mono">{hora(f.em)}</span>
              {f.galeria && <em>Galeria</em>}
            </button>
          ))}
          {k.c.preparando > 0 && <span className="cn-foto prep" role="listitem"><span className="nv-gira nv-gira-p" /><small>Pondo o carimbo</small></span>}
          {pode && (
            <Arquivos k={k} amb={a.id} camera classe={'cn-foto-mais' + (fotos.length ? '' : ' primeira')} rotulo={'Tirar foto em ' + a.nome}>
              <Ic n="camera" t={24} /><span>{fotos.length ? mais : 'Tirar a primeira foto'}</span>
            </Arquivos>
          )}
        </div>
      )}
      {docs.map((x) => (
        <div key={x.id} className="cn-doc">
          <Ic n="docpdf" t={20} />
          <a href={k.c.url(x.id)} target="_blank" rel="noopener noreferrer">{x.nome}</a>
          <button type="button" className="cn-x toque" aria-label={'Tirar o anexo ' + x.nome} onClick={() => { if (confirm('Tirar este anexo?')) { tocar(); k.c.apagarArquivo(a.id, x.id) } }}><Ic n="lixo" t={16} /></button>
        </div>
      ))}
    </>
  )
}

/** Áudios e textos do ambiente; o aviso da IA aparece enquanto houver fala sem texto. */
function Falas({ k, a, dica }: { k: K; a: AmbienteC; dica: ReactNode }) {
  if (!a.registros.length) return null
  const apagar = (id: string, audio: boolean) => { if (confirm(audio ? 'Apagar este áudio?' : 'Apagar este texto?')) { tocar(); k.c.apagarRegistro(a.id, id) } }
  const espera = !a.ia && a.registros.some((r) => r.tipo === 'audio' && !r.texto)
  return (
    <>
      <ul className="cn-falas">
        {a.registros.map((r) => (
          <li key={r.id} className={'cn-fala ' + r.tipo}>
            <div className="cn-fala-l">
              {r.tipo === 'audio' ? <Tocador r={r} url={k.c.url(r.id)} /> : <p className="cn-txt">{r.quem && <b>{r.quem}: </b>}{r.texto}</p>}
              <button type="button" className="cn-x toque" onClick={() => apagar(r.id, r.tipo === 'audio')} aria-label={r.tipo === 'audio' ? `Apagar o áudio das ${hora(r.em)}` : `Apagar o texto das ${hora(r.em)}`}><Ic n="lixo" t={17} /></button>
            </div>
            {r.tipo === 'audio' && r.texto && <p className="cn-transc">{r.texto}</p>}
          </li>
        ))}
      </ul>
      {espera && <div className="cn-ia">{dica}</div>}
    </>
  )
}

function NotaIA({ a }: { a: AmbienteC }) {
  if (!a.ia) return null
  return <p className={'cn-nota ' + SIT[a.ia.situacao]}><b>{a.ia.situacao} pela análise do time.</b> {a.ia.descricao}</p>
}

function Vazio({ k, a }: { k: K; a: AmbienteC }) {
  if (a.registros.length || a.arquivos.length) return null
  return <p className="cn-vazio">{verbos(k.c)} o que você vê em {a.nome}. Para fechar, basta {minimo(k.c)}.</p>
}

/** Sim / Não / Não se aplica com indicador que desliza e setas do teclado (padrão de grupo de opções). */
function Seg({ k, id, rotulo, cls, rotulos }: { k: K; id: string; rotulo: string; cls: string; rotulos?: string[] }) {
  const v = k.c.d.conferencia[id]
  const i = v ? RESPOSTAS.indexOf(v) : -1
  const bts = useRef<(HTMLButtonElement | null)[]>([])
  const marcar = (r: Resposta) => { tocar(); k.c.responder(id, r) }
  const teclas = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const j = ((i < 0 ? (d > 0 ? -1 : 0) : i) + d + 3) % 3
    if (RESPOSTAS[j] !== v) marcar(RESPOSTAS[j])
    bts.current[j]?.focus()
  }
  return (
    <div className={cls + (i >= 0 ? ' tem r-' + RCLS[i] : '')} role="radiogroup" aria-label={rotulo} style={{ '--i': Math.max(i, 0) } as CSSProperties} onKeyDown={teclas}>
      <i className="cn-seg-luz" aria-hidden="true" />
      {RESPOSTAS.map((r, j) => (
        <button type="button" key={r} ref={(e) => { bts.current[j] = e }} role="radio" aria-checked={v === r} tabIndex={j === Math.max(i, 0) ? 0 : -1}
          aria-label={rotulos ? r : undefined} className={'toque r-' + RCLS[j]} onClick={() => marcar(r)}>
          {j === i && j < 2 && <Ic n={RIC[j]} t={16} w={2.6} />}{rotulos?.[j] ?? r}
        </button>
      ))}
    </div>
  )
}

function Apoio({ k, cls, sub }: { k: K; cls: string; sub: string }) {
  const n = k.c.d.apoios.length
  // dono 21/12: sem a autoridade dada no Time ADM, só vê os pedidos já feitos
  if (!podeApoio(k)) return n ? <div className={cls}><ApoiosLista k={k} /></div> : null
  return (
    <div className={cls}>
      <ApoiosLista k={k} />
      <button type="button" className={cls + '-bt toque'} onClick={() => k.abrir({ t: 'apoio' })} aria-haspopup="dialog">
        <span className={cls + '-ic'}><Ic n="apoio" t={22} /></span>
        <span className={cls + '-tx'}><b>{n ? 'Pedir outro apoio' : 'Pedir apoio de outra secretaria'}</b><small>{sub}</small></span>
        <Ic n="direita" t={20} />
      </button>
    </div>
  )
}

function Avaliar({ k, cls, chip, seta }: { k: K; cls: string; chip?: string; seta?: boolean }) {
  const { c } = k
  const falta = c.faltam.length
  const aviso = falta ? `Falta ${minimo(c)} em ${falta === 1 ? c.faltam[0].nome : `${falta} ${k.m.blocos}`}.` : c.preparando ? 'Preparando as fotos…' : ''
  return (
    <div className={cls}>
      {!c.podeAvaliar && aviso && <p className="cn-falta" role="status">{aviso}</p>}
      <button type="button" className={cls + '-bt toque'} disabled={!c.podeAvaliar} onClick={k.avaliar}>
        <Ic n="brilho" t={22} /><span>{c.notasEmDia ? 'Ver a nota do time' : 'Pedir a nota do time'}</span>
        {chip && <span className={cls + '-chip nv-mono'}>{chip}</span>}
        {seta && <span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} w={2.4} /></span>}
      </button>
    </div>
  )
}

function Concluir({ k, prox, children }: { k: K; prox: number; children: (pronto: boolean, rotulo: string) => ReactNode }) {
  const { c } = k
  const pronto = prontoAmb(c.atual!)
  const rotulo = pronto ? (prox >= 0 ? `Concluir e ir para ${curto(c.d.ambientes[prox].nome)}` : 'Concluir e ir para a conferência') : `Falta ${minimo(c)}`
  return <>{children(pronto, rotulo)}</>
}

// ---------------------------------------------------------------- linha 1 · Aurora
export function ColetaAu({ k }: { k: K }) {
  const { c, m, g } = k
  const f = c.ferramentas
  const [aba, setAba] = useState<'amb' | 'conf'>('amb')
  const fichas = useRef<HTMLDivElement>(null)
  const { ambs, at, total, prox, ir } = useAlvo(k)
  useEffect(() => { fichas.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }, [at])
  const a = c.atual
  if (!a) return null
  const pronto = prontoAmb(a)
  const mudar = (x: 'amb' | 'conf') => { if (x === aba) return; tocar(); comTransicao(() => setAba(x)); scrollTo({ top: 0 }) }
  const concluir = () => { tocar(); comTransicao(() => { const fim = ultimo(c); c.concluir(); if (fim) setAba('conf') }); scrollTo({ top: 0, behavior: 'smooth' }) }
  return (
    <div className={'au-c aba-' + aba}>
      <header className="au-ctopo">
        <button type="button" className="au-icbt toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="au-ctit"><span>{m.curto}</span><h1>{nomeDoLocal(k.local, k.pasta.sigla)}</h1></div>
        <span className={'au-csalvo ' + c.salvoAqui} role="status" aria-label={salvoTxt(k)}><Ic n="nuvem" t={16} w={2} />{c.salvoAqui === 'sem-espaco' ? 'Sem espaço' : c.salvoAqui === 'salvando' ? 'Salvando' : hora(c.d.salva)}</span>
      </header>
      <div className="au-cabas" role="tablist" aria-label="Partes da coleta" style={{ '--i': aba === 'amb' ? 0 : 1 } as CSSProperties}>
        <i aria-hidden="true" />
        <button type="button" role="tab" aria-selected={aba === 'amb'} className="toque" onClick={() => mudar('amb')}>
          {cap(m.blocos)} <b className={'nv-mono' + (c.prontos === total ? ' ok' : '')}>{c.prontos}/{total}</b>
        </button>
        <button type="button" role="tab" aria-selected={aba === 'conf'} className="toque" onClick={() => mudar('conf')}>
          Conferência <b className={'nv-mono' + (c.perguntas.length && c.respondidas === c.perguntas.length ? ' ok' : '')}>{c.respondidas}/{c.perguntas.length}</b>
        </button>
      </div>
      <div className="au-ccorpo">
        <section className="au-camb" aria-label={m.blocos}>
          <nav className="au-cfichas" ref={fichas} aria-label={`Todos os ${m.blocos}`}>
            {ambs.map((x, i) => (
              <button type="button" key={x.id} className={'au-cficha toque' + (prontoAmb(x) ? ' ok' : '')} aria-current={i === at ? 'step' : undefined} onClick={() => i !== at && ir(i)}>
                {prontoAmb(x) ? <Ic n="ok" t={16} w={2.6} /> : <span className="nv-mono">{pad(i + 1)}</span>}{x.nome}
              </button>
            ))}
          </nav>
          <article className="au-ccard" key={a.id}>
            <header>
              <div><small>{cap(umBloco(m.blocos))} {at + 1} de {total}</small><h2>{a.nome}<Ajuda chave="registrar" /></h2></div>
              {a.ia ? <span className={'nv-c-sit ' + SIT[a.ia.situacao]}>{a.ia.situacao}</span>
                : pronto ? <span className="au-cpronto"><Ic n="ok" t={16} w={2.6} />Pronto</span> : null}
            </header>
            <Vazio k={k} a={a} />
            <Fotos k={k} a={a} mais="Mais foto" />
            <Falas k={k} a={a} dica={<><Ic n="brilho" t={16} />O que você falou vira texto na hora da nota.</>} />
            <NotaIA a={a} />
            <Previa k={k} a={a} />
            <footer>
              <button type="button" className="cn-apagar toque" onClick={() => k.apagar(a)} disabled={total < 2} aria-label={`Apagar ${a.nome} desta visita`}><Ic n="lixo" t={16} />Apagar</button>
              <Adicionar k={k} classe="cn-add" />
            </footer>
          </article>
          <Concluir k={k} prox={prox}>
            {(ok, rot) => (
              <button type="button" className={'au-btn escuro au-cconcluir toque' + (ok ? '' : ' falta')} disabled={!ok} onClick={concluir}>
                {ok && <Ic n="ok" t={20} w={2.4} />}<span>{rot}</span>
              </button>
            )}
          </Concluir>
        </section>
        <section className="au-cconf" aria-label="Conferência">
          <div className="au-cconf-tit"><h2>Conferência rápida<Ajuda chave="conferencia" /></h2><p>Toque na resposta. Muda a qualquer hora.</p></div>
          {c.perguntas.map((p, i) => (
            <fieldset key={p.id} className="au-cperg">
              <legend><span className="nv-mono">{pad(i + 1)}</span>{p.t}</legend>
              <Seg k={k} id={p.id} rotulo={p.t} cls="au-cseg" />
            </fieldset>
          ))}
          <Ficha k={k} />
          <Apoio k={k} cls="au-capoio" sub="Vai com o relatório e o painel dela" />
          <Avaliar k={k} cls="au-cavaliar" chip={`${total} ${m.blocos.split(' ')[0].slice(0, 3)}.`} />
        </section>
      </div>
      <div className={'au-cdoca' + (g.gravando ? ' gravando' : '')}>
        {g.gravando && <p className="au-cgrav" aria-live="polite"><i aria-hidden="true" /><b className="nv-mono">{mmss(g.seg)}</b><span>Gravando em {a.nome}</span><Nivel niveis={g.niveis} /></p>}
        <div className="au-cdoca-bts">
          {f.has('foto') && <Arquivos k={k} amb={a.id} camera classe="au-cdbt" rotulo={'Tirar foto em ' + a.nome}><span className="au-cdic"><Ic n="camera" t={22} /></span><span>Foto</span></Arquivos>}
          {f.has('texto') && <button type="button" className="au-cdbt toque" onClick={() => k.abrir({ t: 'escrever', amb: a.id })} aria-label={'Escrever sobre ' + a.nome}><span className="au-cdic"><Ic n="lapis" t={22} /></span><span>Escrever</span></button>}
          {f.has('fala') && (
            <button type="button" className="au-cdmic toque" {...g.botao} aria-label={g.gravando ? 'Parar a gravação' : 'Falar sobre ' + a.nome + '. Toque ou segure enquanto fala'}
              style={{ '--nv': g.niveis.at(-1) ?? 0 } as CSSProperties}>
              <span className="au-cdmic-b"><Ic n={g.gravando ? 'parar' : 'microfone'} t={30} w={2} /></span><span>{g.gravando ? 'Parar' : 'Falar'}</span>
            </button>
          )}
          {f.has('anexo') && <Arquivos k={k} amb={a.id} classe="au-cdbt" rotulo={'Anexar foto ou PDF em ' + a.nome}><span className="au-cdic"><Ic n="clipe" t={22} /></span><span>Anexar</span></Arquivos>}
          <BotaoApoio k={k} classe="au-cdbt" t={22}><span>Apoio</span></BotaoApoio>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- linha 2 · Cockpit
export function ColetaCk({ k }: { k: K }) {
  const { c, m, g } = k
  const f = c.ferramentas
  const [aba, setAba] = useState<'amb' | 'conf'>('amb')
  const { ambs, at, total, prox, ir } = useAlvo(k)
  const passo = useRef<HTMLLIElement>(null)
  useEffect(() => { passo.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [at])
  const a = c.atual
  if (!a) return null
  const pct = total ? Math.round((c.prontos / total) * 100) : 0
  const mudar = (x: 'amb' | 'conf') => { if (x === aba) return; tocar(); comTransicao(() => setAba(x)); scrollTo({ top: 0 }) }
  const concluir = () => { tocar(); comTransicao(() => { const fim = ultimo(c); c.concluir(); if (fim) setAba('conf') }) }
  const salv = c.salvoAqui
  return (
    <div className={'ck-c aba-' + aba}>
      <div className="ck-grade" aria-hidden="true" />
      <header className="ck-ctopo">
        <button type="button" className="ck-icbt toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="ck-ctit">
          <p className="ck-hud">{m.curto} · <i className={'ck-led ' + (salv === 'sem-espaco' ? 'bad' : salv === 'salvando' ? 'warn' : 'ok')} /><span className={'ck-csalvo ' + salv}>{salv === 'salvo' || !salv ? 'Salvo às ' + hora(c.d.salva) : salvoTxt(k)}</span></p>
          <h1>{nomeDoLocal(k.local, k.pasta.sigla)}</h1>
        </div>
        <span className={'ck-cbadge nv-mono' + (c.prontos === total ? ' ok' : '')} aria-label={`${c.prontos} de ${total} ${m.blocos} prontos`}>{c.prontos}/{total}</span>
      </header>
      <div className="ck-cabas" role="tablist" aria-label="Partes da coleta" style={{ '--i': aba === 'amb' ? 0 : 1 } as CSSProperties}>
        <button type="button" role="tab" aria-selected={aba === 'amb'} className="toque" onClick={() => mudar('amb')}>{cap(m.blocos.split(' ')[0])} <span className="nv-mono">{c.prontos}/{total}</span></button>
        <button type="button" role="tab" aria-selected={aba === 'conf'} className="toque" onClick={() => mudar('conf')}>Conformidade <span className="nv-mono">{c.respondidas}/{c.perguntas.length}</span></button>
        <i aria-hidden="true" />
      </div>
      <div className="ck-ccorpo">
        <section className="ck-camb" aria-label={m.blocos}>
          <ol className="ck-ctrilho">
            {ambs.map((x, i) => {
              const ok = prontoAmb(x)
              const num = <span className="ck-cnum nv-mono" aria-hidden="true">{ok ? <Ic n="ok" t={15} w={2.8} /> : i + 1}</span>
              if (i !== at) return (
                <li key={x.id} className={'ck-cpasso' + (ok ? ' ok' : '')}>
                  <button type="button" className="ck-cpasso-bt toque" onClick={() => ir(i)}>
                    {num}<span className="ck-cpasso-nome">{x.nome}</span>
                    {x.ia ? <span className={'nv-c-sit ' + SIT[x.ia.situacao]}>{x.ia.situacao}</span> : ok && <small className="nv-mono">Pronto</small>}
                  </button>
                </li>
              )
              return (
                <li key={x.id} ref={passo} className={'ck-cpasso agora' + (ok ? ' ok' : '')} aria-current="step">
                  {num}
                  <div className="ck-cpasso-corpo">
                    <div className="ck-cpasso-cab">
                      <span className="ck-lbl">{cap(umBloco(m.blocos))} {i + 1}</span>
                      {x.ia && <span className={'nv-c-sit ' + SIT[x.ia.situacao]}>{x.ia.situacao}</span>}
                      <button type="button" className="ck-capagar toque" onClick={() => k.apagar(a)} disabled={total < 2} aria-label={`Apagar ${a.nome} desta visita`}><Ic n="lixo" t={16} /></button>
                    </div>
                    <h2>{a.nome}<Ajuda chave="registrar" /></h2>
                    <Vazio k={k} a={a} />
                    <Fotos k={k} a={a} mais="+ Foto" />
                    <Falas k={k} a={a} dica={<><b>Nota ›</b> a fala vira texto e a nota sai quando você avaliar.</>} />
                    <NotaIA a={a} />
                    <Previa k={k} a={a} />
                  </div>
                </li>
              )
            })}
          </ol>
          <Adicionar k={k} classe="cn-add ck-cadd" />
        </section>
        <section className="ck-cconf" aria-label="Conformidade">
          <div className="ck-cconf-cab"><span className="ck-lbl">Checklist de conformidade<Ajuda chave="conferencia" /></span><span className="ck-lbl"><b>{c.respondidas}</b> /{c.perguntas.length} respondidas</span></div>
          {c.perguntas.map((p, i) => {
            const v = c.d.conferencia[p.id]
            const j = v ? RESPOSTAS.indexOf(v) : -1
            const agora = !v && c.perguntas.findIndex((q) => !c.d.conferencia[q.id]) === i
            return (
              <fieldset key={p.id} className={'ck-cperg' + (j >= 0 ? ' r-' + RCLS[j] : '') + (agora ? ' agora' : '')}>
                <legend>
                  <span className="ck-cperg-st nv-mono" aria-hidden="true">{j === 0 ? <Ic n="ok" t={16} w={2.6} /> : j === 1 ? <Ic n="fechar" t={16} w={2.6} /> : j === 2 ? 'N/A' : pad(i + 1)}</span>
                  {p.t}
                </legend>
                <Seg k={k} id={p.id} rotulo={p.t} cls="ck-cseg" rotulos={['SIM', 'NÃO', 'N/A']} />
              </fieldset>
            )
          })}
          <Ficha k={k} />
          <Apoio k={k} cls="ck-capoio" sub="Vai junto com o relatório" />
          <Avaliar k={k} cls="ck-cavaliar" chip={`${total} ${m.blocos.split(' ')[0].toLowerCase()} · ${c.perguntas.length} ${c.perguntas.length === 1 ? 'pergunta' : 'perguntas'}`} />
        </section>
      </div>
      <div className={'ck-cctl' + (g.gravando ? ' gravando' : '')}>
        {g.gravando && <p className="ck-crec" aria-live="polite"><i className="ck-led bad" /><b className="nv-mono">REC {mmss(g.seg)}</b><span>solte ou toque para parar</span><Nivel niveis={g.niveis} /></p>}
        <div className="ck-cctl-grade">
          {(f.has('foto') || f.has('texto')) && (
            <div className="ck-cctl-col">
              {f.has('foto') && <Arquivos k={k} amb={a.id} camera classe="ck-cbt" rotulo={'Tirar foto em ' + a.nome}><Ic n="camera" t={22} /></Arquivos>}
              {f.has('texto') && <button type="button" className="ck-cbt toque" onClick={() => k.abrir({ t: 'escrever', amb: a.id })} aria-label={'Escrever sobre ' + a.nome}><Ic n="lapis" t={22} /></button>}
            </div>
          )}
          {f.has('fala') && (
            <button type="button" className="ck-cmic toque" {...g.botao} aria-label={g.gravando ? 'Parar a gravação' : 'Falar sobre ' + a.nome + '. Toque ou segure enquanto fala'}
              style={{ '--nv': g.niveis.at(-1) ?? 0 } as CSSProperties}>
              <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="46" pathLength="100" strokeDasharray={`${pct} 100`} /></svg>
              <span className="ck-cmic-b"><Ic n={g.gravando ? 'parar' : 'microfone'} t={30} w={2} /></span>
            </button>
          )}
          <div className="ck-cctl-col">
            {f.has('anexo') && <Arquivos k={k} amb={a.id} classe="ck-cbt" rotulo={'Anexar foto ou PDF em ' + a.nome}><Ic n="clipe" t={22} /></Arquivos>}
            <BotaoApoio k={k} classe="ck-cbt" t={22}><span className="nv-sr">Apoio</span></BotaoApoio>
          </div>
          <Concluir k={k} prox={prox}>
            {(ok, rot) => (
              <button type="button" className="ck-cconcluir toque" disabled={!ok} onClick={concluir}>
                {ok && <Ic n="ok" t={24} w={2.4} />}<span>{rot}</span>
              </button>
            )}
          </Concluir>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- linha 3 · Marca
const NUM = ['nenhuma', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez']
const ORD = ['primeira', 'segunda', 'terceira', 'quarta', 'quinta', 'sexta', 'sétima', 'oitava', 'nona', 'décima']
const num = (n: number) => NUM[n] ?? String(n)

export function ColetaMc({ k }: { k: K }) {
  const { c, m, g } = k
  const f = c.ferramentas
  const [tela, setTela] = useState<'amb' | 'conf'>('amb')
  const { ambs, at, total, prox } = useAlvo(k)
  const a = c.atual
  if (!a) return null
  const pronto = prontoAmb(a)
  const irAmb = (i: number) => { tocar(); if (g.gravando) void g.parar(); comTransicao(() => { setTela('amb'); c.irPara(i) }); scrollTo({ top: 0 }) }
  const irConf = () => { tocar(); k.abrir(null); if (g.gravando) void g.parar(); comTransicao(() => setTela('conf')); scrollTo({ top: 0 }) }
  const concluir = () => { tocar(); comTransicao(() => { const fim = ultimo(c); c.concluir(); if (fim) setTela('conf') }); scrollTo({ top: 0, behavior: 'smooth' }) }
  return (
    <div className={'mc-c tela-' + tela}>
      <div className="mc-chero" aria-hidden="true" />
      <header className="mc-ctopo">
        <button type="button" className="mc-ib toque" onClick={tela === 'conf' ? () => irAmb(at) : k.sair} aria-label={tela === 'conf' ? `Voltar aos ${m.blocos}` : 'Sair. O rascunho fica salvo neste aparelho'}><Ic n="voltar" /></button>
        <div className="mc-ctit"><span role="status" aria-label={m.curto + ', ' + salvoTxt(k)}>{m.curto}<i aria-hidden="true"><Ic n="nuvem" t={13} w={2.4} />{c.salvoAqui === 'salvando' ? '…' : hora(c.d.salva)}</i></span><h1>{tela === 'conf' ? <>Conferência e nota<Ajuda chave="conferencia" /></> : nomeDoLocal(k.local, k.pasta.sigla)}</h1></div>
        <button type="button" className="mc-cpill toque" onClick={tela === 'amb' ? irConf : () => irAmb(at)}>
          {tela === 'amb' ? <>Conferência <b className="nv-mono">{c.respondidas}/{c.perguntas.length}</b></> : <>{cap(m.blocos.split(' ')[0])} <b className="nv-mono">{c.prontos}/{total}</b></>}
        </button>
      </header>
      {tela === 'amb' ? (
        <>
          <button type="button" className="mc-cprog toque" onClick={() => k.abrir({ t: 'ambientes' })} aria-haspopup="dialog" aria-label={`${at + 1} de ${total}: ${a.nome}. Ver todos os ${m.blocos}`}>
            <span className="mc-cbarras" aria-hidden="true">{ambs.map((x, i) => <i key={x.id} className={(prontoAmb(x) ? 'ok' : '') + (i === at ? ' agora' : '')} />)}</span>
            <span className="mc-cprog-t"><b>{at + 1} de {total} · {curto(a.nome)}</b><span>{prox >= 0 ? `Próximo: ${curto(ambs[prox].nome)}` : 'Depois: conferência'}<Ic n="baixo" t={16} /></span></span>
          </button>
          <article className="mc-ccard" key={a.id}>
            <header>
              <span className="mc-cic" aria-hidden="true"><Ic n={m.icone} t={22} /></span>
              <div><small>{cap(umBloco(m.blocos))} {at + 1}</small><h2>{a.nome}<Ajuda chave="registrar" /></h2></div>
              {a.ia ? <span className={'nv-c-sit ' + SIT[a.ia.situacao]}>{a.ia.situacao}</span> : pronto && <span className="mc-cpronto"><Ic n="ok" t={16} w={2.8} /></span>}
              <button type="button" className="mc-capagar toque" onClick={() => k.apagar(a)} disabled={total < 2} aria-label={`Apagar ${a.nome} desta visita`}><Ic n="lixo" t={18} /></button>
            </header>
            <Vazio k={k} a={a} />
            <Fotos k={k} a={a} mais="Mais uma foto" />
            <Falas k={k} a={a} dica={<><span className="mc-cav" aria-hidden="true"><Ic n="brilho" t={16} /></span><span>Ouvi a sua fala. Na hora da nota eu escrevo o texto deste {umBloco(m.blocos)}.</span></>} />
            <NotaIA a={a} />
            <div className="mc-cacoes">
              {f.has('texto') && <button type="button" className="mc-cchip toque" onClick={() => k.abrir({ t: 'escrever', amb: a.id })}><Ic n="lapis" t={18} />Escrever</button>}
              {f.has('anexo') && <Arquivos k={k} amb={a.id} classe="mc-cchip" rotulo={'Anexar foto ou PDF em ' + a.nome}><Ic n="clipe" t={18} />Anexar</Arquivos>}
              <BotaoApoio k={k} classe="mc-cchip" t={18}><span>Apoio</span></BotaoApoio>
            </div>
            <Previa k={k} a={a} />
          </article>
          <div className={'mc-cbarra' + (g.gravando ? ' gravando' : '')}>
            {f.has('fala') && (
              <button type="button" className="mc-cmic toque" {...g.botao} aria-label={g.gravando ? 'Parar a gravação' : 'Falar sobre ' + a.nome + '. Toque ou segure enquanto fala'}
                style={{ '--nv': g.niveis.at(-1) ?? 0 } as CSSProperties}>
                <Ic n={g.gravando ? 'parar' : 'microfone'} t={28} w={2} />
              </button>
            )}
            {g.gravando ? (
              <p className="mc-crec" aria-live="polite"><i aria-hidden="true" /><b className="nv-mono">{mmss(g.seg)}</b><span>Gravando em {curto(a.nome)}</span><Nivel niveis={g.niveis} /></p>
            ) : (
              <button type="button" className="mc-bt ouro mc-cconc toque" disabled={!pronto} onClick={concluir}>
                <span>{pronto ? (prox >= 0 ? `Concluir ${umBloco(m.blocos)}` : 'Concluir e conferir') : `Falta ${minimo(c)}`}</span>
                <span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} w={2.4} /></span>
              </button>
            )}
          </div>
        </>
      ) : <ConfMc k={k} irAmb={irAmb} />}
      {k.folha?.t === 'ambientes' && <Ambientes3 k={k} tela={tela} irAmb={irAmb} irConf={irConf} />}
    </div>
  )
}

/** Conferência da Marca: uma pergunta por vez, botões grandes e arrastar para o lado (direita Sim, esquerda Não). */
function ConfMc({ k, irAmb }: { k: K; irAmb: (i: number) => void }) {
  const { c } = k
  const ps = c.perguntas
  const resp = c.d.conferencia
  const [foco, setFoco] = useState<number | null>(null)
  const pend = ps.findIndex((p) => !resp[p.id])
  const atual = foco ?? pend
  const faltam = ps.filter((p) => !resp[p.id]).length
  const fala = !ps.length ? <>Este tipo de visita não tem conferência. Pode pedir a nota do time.</>
    : faltam === 0 ? <>Tudo respondido. Agora é só pedir a <b>nota do time</b>.</>
    : faltam === ps.length ? <>Agora {ps.length === 1 ? 'uma pergunta rápida' : `${num(ps.length)} perguntas rápidas`}. Arraste ou toque na resposta.</>
    : faltam === 1 ? <>Agora {num(ps.length)} perguntas rápidas. Falta só a <b>{ORD[pend] ?? 'última'}</b>.</>
    : <>Faltam <b>{num(faltam)}</b> perguntas. Muda a qualquer hora.</>
  return (
    <>
      <div className="mc-cassist">
        <span className="mc-av" aria-hidden="true"><Ic n="brilho" t={20} /></span>
        <p aria-live="polite">{fala}</p>
      </div>
      {ps.length > 0 && <span className="mc-cbarras conf" aria-hidden="true">{ps.map((p, i) => <i key={p.id} className={(resp[p.id] ? 'ok' : '') + (i === atual ? ' agora' : '')} />)}</span>}
      <div className="mc-cconf">
        {c.faltam.length > 0 && (
          <div className="mc-cfalta">
            <span><b>Falta {minimo(c)}</b> em {c.faltam.length === 1 ? c.faltam[0].nome : `${c.faltam.length} ${k.m.blocos}`}.</span>
            <button type="button" className="toque" onClick={() => irAmb(c.d.ambientes.indexOf(c.faltam[0]))}>Ir para {curto(c.faltam[0].nome)}</button>
          </div>
        )}
        {ps.some((p, i) => resp[p.id] && i !== atual) && (
          <ul className="mc-cfeitas" aria-label="Respostas dadas">
            {ps.map((p, i) => resp[p.id] && i !== atual && (
              <li key={p.id}>
                <button type="button" className={'mc-cfeita toque r-' + RCLS[RESPOSTAS.indexOf(resp[p.id]!)]} onClick={() => { tocar(); comTransicao(() => setFoco(i)) }} aria-label={`${p.t}: ${resp[p.id]}. Tocar para mudar`}>
                  <span className="mc-cfeita-st" aria-hidden="true"><Ic n={resp[p.id] === 'Sim' ? 'ok' : resp[p.id] === 'Não' ? 'fechar' : 'baixo'} t={14} w={2.8} /></span>
                  <span className="mc-cfeita-t">{p.t}</span><b>{resp[p.id]}</b>
                </button>
              </li>
            ))}
          </ul>
        )}
        {atual >= 0 && ps[atual] && <CartaoMc key={ps[atual].id} k={k} id={ps[atual].id} t={ps[atual].t} i={atual} n={ps.length} depois={() => comTransicao(() => setFoco(null))} />}
        {c.ficha && <div className="mc-cficha"><Ficha k={k} /></div>}
        <Apoio k={k} cls="mc-capoio" sub="Vai com o relatório e o painel dela" />
      </div>
      <Avaliar k={k} cls="mc-cavaliar" seta />
    </>
  )
}

function CartaoMc({ k, id, t, i, n, depois }: { k: K; id: string; t: string; i: number; n: number; depois: () => void }) {
  const [dx, setDx] = useState(0)
  const x0 = useRef<number | null>(null)
  const v = k.c.d.conferencia[id]
  const marcar = (r: Resposta) => { tocar(); if (v !== r) k.c.responder(id, r); setDx(0); depois() }
  const lado = dx > 40 ? ' puxa-sim' : dx < -40 ? ' puxa-nao' : ''
  return (
    <div className={'mc-cperg' + lado + (x0.current != null ? ' arrastando' : '')} style={{ '--dx': dx + 'px' } as CSSProperties}
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; x0.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => { if (x0.current != null) setDx(e.clientX - x0.current) }}
      onPointerUp={() => { if (x0.current == null) return; x0.current = null; if (dx > 90) marcar('Sim'); else if (dx < -90) marcar('Não'); else setDx(0) }}
      onPointerCancel={() => { x0.current = null; setDx(0) }}>
      <span className="mc-cperg-n">Pergunta {i + 1} de {n}</span>
      <h2 id={'mc-p-' + id}>{t}</h2>
      <div className="mc-cperg-bts" role="radiogroup" aria-labelledby={'mc-p-' + id}>
        <button type="button" role="radio" aria-checked={v === 'Sim'} className="sim toque" onClick={() => marcar('Sim')}><Ic n="ok" t={22} w={2.6} />Sim</button>
        <button type="button" role="radio" aria-checked={v === 'Não'} className="nao toque" onClick={() => marcar('Não')}><Ic n="fechar" t={22} w={2.6} />Não</button>
        <button type="button" role="radio" aria-checked={v === 'Não se aplica'} className="na toque" onClick={() => marcar('Não se aplica')}>Não se aplica</button>
      </div>
      <p className="mc-cperg-dica" aria-hidden="true"><span>← arraste para Não</span><span>arraste para Sim →</span></p>
    </div>
  )
}
