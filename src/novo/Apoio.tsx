import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { PRIORIDADES, estadoApoio, type Apoio, type Prioridade } from './coleta'
import type { K } from './Coleta'
import { Ic, type NomeIcone } from './icones'
import { tocar } from './linha'
import { useEsc } from './movimento'
import { mmss, useGravador } from './useGravador'
import type { PessoaDestino } from './pedidos'
import { Ajuda } from './AjudaNova'

/*
 * Apoio de outra secretaria. No escopo do dono é o "Acionar Parceira": escolher a secretaria e escrever a demanda.
 * Aqui, acima dele (dono 11/12, "faça superior"):
 *  - a demanda já vem pronta para cada secretaria (tapa-buraco, poda, poste apagado...), e ainda dá para escrever;
 *  - prioridade em três níveis; urgente vai ao topo do painel de quem recebe (melhorias T4);
 *  - a prova vai junto: fotos com carimbo (as da visita ou uma nova), áudio gravado ali e o ponto no mapa;
 *  - marca quem vai receber, na lista de pessoas da secretaria de destino (dono 11/12: o pedido vai para essa pessoa, para o
 *    secretário de lá e para o secretário de quem pediu); sem a lista (sem internet), escreve o nome;
 *  - o pedido é acompanhado na própria vistoria e no relatório: registrado, recebido, resolvido.
 *    Quem pediu ou quem foi marcado pode dar por resolvido (T6). Na prévia o "recebido" é simulado e nada sai do aparelho.
 */
const ICONE: Record<string, NomeIcone> = {
  SEMINFRA: 'obra', ALURB: 'limpeza', SEMSC: 'escudo', 'Defesa Civil': 'alerta', 'Iluminação': 'brilho', SMS: 'saude', SEMDES: 'social',
}
const OUTRA = 'Outra demanda'
const hora = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')
const mapa = (p: { lat: number; lng: number }) => `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`
const ORIGEM = { aparelho: 'GPS do aparelho', chegada: 'GPS da chegada', cadastro: 'endereço do cadastro' }

/** Toca o áudio de um pedido com o mesmo botão (tocar, parar). */
/** Miniatura que não quebra: se a foto não abrir, tenta ler de novo uma vez; se ainda falhar, mostra a câmera. */
function Miniatura({ src, refazer }: { src: string; refazer: () => Promise<boolean> }) {
  const [falha, setFalha] = useState(0)
  if (falha > 1) return <span className="nv-ap-semfoto" title="Foto guardada, sem prévia neste aparelho"><Ic n="camera" t={18} /></span>
  return <img src={src} alt="" onError={() => { if (falha === 0) void refazer().then((ok) => setFalha(ok ? 1 : 2)); else setFalha(2) }} />
}

function Tocar({ url, dur }: { url?: string; dur: number }) {
  const [on, setOn] = useState(false)
  const el = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => el.current?.pause(), [])
  if (!url) return <span className="nv-ap-prova"><Ic n="microfone" t={15} />{mmss(dur)}</span>
  return (
    <button type="button" className="nv-ap-prova toque" aria-pressed={on} aria-label={on ? 'Parar o áudio' : `Ouvir o áudio de ${mmss(dur)}`}
      onClick={() => {
        tocar()
        if (!el.current) { el.current = new Audio(url); el.current.onended = () => setOn(false) }
        if (on) { el.current.pause(); el.current.currentTime = 0; setOn(false) } else { void el.current.play(); setOn(true) }
      }}>
      <Ic n={on ? 'parar' : 'play'} t={15} />{mmss(dur)}
    </button>
  )
}

/** Um pedido, com a linha do tempo dele. Serve na coleta, na conferência e na nota. */
export function ApoioCartao({ k, a, compacto }: { k: K; a: Apoio; compacto?: boolean }) {
  const est = estadoApoio(a)
  // recusado lá: o terceiro passo vira Recusado, com a justificativa de quem recusou
  const passos: [string, string | undefined][] = [['Registrado', a.em], ['Recebido', a.recebido], est === 'Recusado' ? ['Recusado', a.recusado] : ['Resolvido', a.resolvido]]
  const n = passos.filter(([, t]) => t).length
  return (
    <li className={'nv-ap-cartao p-' + (a.prioridade ?? 'normal') + (est === 'Resolvido' ? ' feito' : '')}>
      <div className="nv-ap-cab">
        <span className="nv-ap-sig" aria-hidden="true"><Ic n={ICONE[a.para] ?? 'apoio'} t={18} /></span>
        <span className="nv-ap-tit"><b>{a.tipo || 'Pedido de apoio'}</b><small>{[a.para, a.onde || 'a visita toda'].join(' · ')}</small></span>
        {a.prioridade && a.prioridade !== 'normal' && <span className={'nv-ap-pri ' + a.prioridade}>{a.prioridade === 'urgente' ? 'Urgente' : 'Alta'}</span>}
      </div>
      {a.texto && !compacto && <p className="nv-ap-texto">{a.texto}</p>}
      {est === 'Recusado' && <p className="nv-ap-texto" role="note">{`${a.para} recusou${a.recebidoPor ? ` (${a.recebidoPor})` : ''}${a.motivo ? `: ${a.motivo}` : '.'}`}</p>}
      {(a.fotos?.length || a.audio || a.ponto || a.pessoa) && (
        <div className="nv-ap-provas">
          {a.fotos?.length ? <span className="nv-ap-prova"><Ic n="camera" t={15} />{a.fotos.length} {a.fotos.length === 1 ? 'foto' : 'fotos'}</span> : null}
          {a.audio && <Tocar url={k.c.url(a.audio.id)} dur={a.audio.dur} />}
          {a.ponto && <a className="nv-ap-prova toque" href={mapa(a.ponto)} target="_blank" rel="noopener noreferrer"><Ic n="pin" t={15} />No mapa</a>}
          {a.pessoa && <span className="nv-ap-prova"><Ic n="pessoa" t={15} />{a.pessoa}</span>}
        </div>
      )}
      <ol className={'nv-ap-linha' + (est === 'Recusado' ? ' recusado' : '')} aria-label={`Andamento: ${est}${a.recebidoPor && est !== 'Registrado' ? `, por ${a.recebidoPor}` : ''}`} style={{ '--n': n } as CSSProperties}>
        {passos.map(([t, quando]) => (
          <li key={t} className={quando ? 'on' : ''}><i aria-hidden="true" /><span>{t}</span>{quando && <small className="nv-mono">{hora(quando)}</small>}</li>
        ))}
      </ol>
      {!compacto && (
        <div className="nv-ap-acoes">
          <button type="button" className="toque" onClick={() => { tocar(); k.c.resolverApoio(a.id) }}>
            <Ic n={a.resolvido ? 'trocar' : 'ok'} t={15} w={2.2} />{a.resolvido ? 'Reabrir' : 'Marcar resolvido'}
          </button>
          <button type="button" className="toque" onClick={() => { tocar(); void k.c.tirarApoio(a.id).then((m) => { if (m) k.aviso(m) }) }} aria-label={`Tirar o pedido para ${a.para}`}><Ic n="lixo" t={15} />Tirar</button>
        </div>
      )}
    </li>
  )
}

export function ApoiosLista({ k, compacto, rotulo = 'Pedidos de apoio desta visita' }: { k: K; compacto?: boolean; rotulo?: string }) {
  if (!k.c.d.apoios.length) return null
  return <ul className="nv-ap-lista" aria-label={rotulo}>{k.c.d.apoios.map((a) => <ApoioCartao key={a.id} k={k} a={a} compacto={compacto} />)}</ul>
}

/** A folha de acionar outra secretaria. */
export function FolhaApoio({ k, fechar }: { k: K; fechar: () => void }) {
  const c = k.c
  const aqui = c.atual?.nome ?? ''
  const [para, setPara] = useState('')
  const [tipo, setTipo] = useState('')
  const [prioridade, setPrioridade] = useState<Prioridade>('normal')
  const [onde, setOnde] = useState(aqui)
  const [texto, setTexto] = useState('')
  const caixa = useRef<HTMLTextAreaElement>(null)
  // o campo cresce com o texto (onde o navegador não faz sozinho, como em iPhones mais antigos)
  useEffect(() => {
    const t = caixa.current
    if (!t || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return
    t.style.height = 'auto'
    t.style.height = `${Math.max(128, Math.min(t.scrollHeight + 2, window.innerHeight * 0.45))}px`
  }, [texto])
  const [fotos, setFotos] = useState<string[]>([])
  const [audio, setAudio] = useState<Apoio['audio']>()
  const [ponto, setPonto] = useState<Apoio['ponto'] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [pessoa, setPessoa] = useState('')
  const [escolhida, setEscolhida] = useState<PessoaDestino | null>(null)
  // pessoas da secretaria escolhida: undefined = carregando; null = a lista não abriu (sem internet); [] = ninguém cadastrado lá
  const [gente, setGente] = useState<PessoaDestino[] | null | undefined>(undefined)
  const listaRef = useRef<HTMLUListElement>(null)
  // dono 21/12: só pede apoio quem tem a autoridade (Time ADM > Acessos > Cobrar apoio); sem ela, a folha só mostra os pedidos já feitos
  const pode = k.pasta.apoio === true
  const [novo, setNovo] = useState(pode && c.d.apoios.length === 0)
  const camera = useRef<HTMLInputElement>(null)
  const g = useGravador((blob, dur) => { const r = c.guardarAudio(blob, dur); if (r) setAudio(r) })
  useEsc(fechar)
  // um microfone só: se a fala do ambiente estava gravando, ela fecha e fica no ambiente
  useEffect(() => { if (k.g.gravando) void k.g.parar() }, [])
  const gr = useRef(g); gr.current = g
  useEffect(() => () => { if (gr.current.gravando) void gr.current.parar(true) }, [])

  // as secretarias da instituição no banco (na prévia, a lista de exemplo); a própria pasta não entra
  const opcoes = (c.destinos ?? []).filter((p) => p.sigla !== k.pasta.sigla && p.orgao !== k.pasta.orgao)
  const parceira = opcoes.find((p) => p.sigla === para)
  useEffect(() => {
    setEscolhida(null); setPessoa(''); setGente(undefined)
    if (!parceira) return
    let vivo = true
    void c.pessoasDa(parceira.orgao).then((l) => { if (vivo) setGente(l) }).catch(() => { if (vivo) setGente(null) })
    return () => { vivo = false }
  }, [parceira?.orgao])
  const sem = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const busca = sem(pessoa.trim().replace(/^@/, ''))
  const achados = !gente || escolhida ? [] : (gente.length <= 6 && !busca ? gente
    : busca.length < 2 ? [] : gente.filter((x) => [x.nome, x.usuario ?? '', x.cargo ?? ''].some((t) => sem(t).split(/\s+/).some((w) => w.startsWith(busca)) || sem(t).includes(busca)))).slice(0, 8)
  const escolher = (x: PessoaDestino) => { tocar(); setEscolhida(x); setPessoa(x.nome) }
  // setas andam pela lista; Esc limpa a busca
  const teclaLista = (e: KeyboardEvent, i: number) => {
    const bts = [...(listaRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    if (e.key === 'ArrowDown') { e.preventDefault(); bts[Math.min(i + 1, bts.length - 1)]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) (document.getElementById('nv-ap-quem') as HTMLInputElement | null)?.focus(); else bts[i - 1]?.focus() }
  }
  // quem recebe: obrigatório quando a lista de lá tem gente; sem a lista, vale o nome escrito; sem ninguém cadastrado lá, vai para o secretário
  const quemOk = gente === undefined ? false : gente === null ? pessoa.trim().length > 2 : gente.length ? Boolean(escolhida) : true
  // fotos da visita, as do lugar escolhido primeiro
  const todas = useMemo(() => {
    const ambs = [...c.d.ambientes].sort((x, y) => Number(y.nome === onde) - Number(x.nome === onde))
    return ambs.flatMap((a) => a.arquivos.filter((x) => !x.doc).map((x) => ({ id: x.id, amb: a.nome })))
  }, [c.d.ambientes, onde])
  const podeFoto = c.ferramentas.has('foto') || c.ferramentas.has('anexo')
  const precisaTexto = !tipo || tipo === OUTRA
  const pronto = !!para && (!precisaTexto || texto.trim().length > 2) && quemOk
  const pri = PRIORIDADES.find((p) => p.id === prioridade)!

  const marcarPonto = async () => { tocar(); setBuscando(true); setPonto(await c.pontoAgora()); setBuscando(false) }
  const fotografar = async (lista: FileList | null) => {
    const alvo = c.d.ambientes.find((a) => a.nome === onde) ?? c.atual
    if (!lista || !alvo) return
    const ids = await c.anexar(alvo.id, [...lista])
    if (ids.length) setFotos((x) => [...x, ...ids])
  }
  const enviar = () => {
    if (!pronto || !pode) return
    if (g.gravando) return
    tocar()
    c.pedirApoio({ para, destino: parceira?.orgao, tipo: tipo && tipo !== OUTRA ? tipo : undefined, texto, onde, prioridade, fotos: fotos.length ? fotos : undefined, audio, ponto: ponto ?? undefined, pessoa: escolhida?.nome ?? (pessoa.trim() || undefined), pessoaId: escolhida?.id, destinoNome: parceira?.nome })
    fechar()
    k.aviso(`${tipo && tipo !== OUTRA ? tipo : 'Pedido'} para ${para} registrado${prioridade === 'urgente' ? ', urgente' : ''}`)
  }

  return createPortal(
    <div className="nv-folha-fundo nv-c-fundo" onClick={fechar}>
      <form className="nv-c-folha nv-ap" role="dialog" aria-modal="true" aria-labelledby="nv-ap-t" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); enviar() }} style={{ '--m': k.m.cor } as CSSProperties}>
        <span className="nv-c-pega" aria-hidden="true" />
        <header className="nv-ap-topo">
          <span className="nv-ap-sig grande" aria-hidden="true"><Ic n="apoio" t={22} /></span>
          <div><h2 id="nv-ap-t">Acionar outra secretaria</h2><small>{k.local.avulso ? 'Ponto avulso' : k.local.nome}</small></div>
          <button type="button" className="nv-c-x toque" onClick={fechar} aria-label="Fechar"><Ic n="fechar" t={18} /></button>
        </header>

        {c.d.apoios.length > 0 && (
          <section className="nv-ap-feitos">
            <p className="nv-c-rot">Nesta visita <span className="nv-mono">{c.d.apoios.length}</span><Ajuda chave="apoio" /></p>
            <ApoiosLista k={k} />
            {!novo && pode && <button type="button" className="nv-ap-novo toque" onClick={() => { tocar(); setNovo(true) }}><Ic n="somar" t={18} w={2.2} />Novo pedido</button>}
          </section>
        )}

        {novo && (
          <>
            <fieldset className="nv-ap-parte">
              <legend className="nv-c-rot">Para qual secretaria{!c.d.apoios.length && <Ajuda chave="apoio" />}</legend>
              <div className="nv-c-parceiras nv-ap-parceiras" role="radiogroup" aria-label="Para qual secretaria">
                {c.destinos === null && <span className="nv-ap-dica" role="status">Buscando as secretarias…</span>}
                {c.destinos !== null && !opcoes.length && <span className="nv-ap-dica" role="status">Sem internet para listar as secretarias agora. Tente de novo em instantes.</span>}
                {opcoes.map((p) => (
                  <button type="button" key={p.sigla} role="radio" aria-checked={para === p.sigla} className="toque"
                    onClick={() => { tocar(); setPara(p.sigla); setTipo('') }}>
                    <span className="nv-ap-sig" aria-hidden="true"><Ic n={ICONE[p.sigla] ?? 'apoio'} t={18} /></span>
                    <b>{p.sigla}</b><small>{p.faz}</small>
                  </button>
                ))}
              </div>
            </fieldset>

            {parceira && (
              <>
                <fieldset className="nv-ap-parte">
                  <legend className="nv-c-rot">Qual a demanda</legend>
                  <div className="nv-c-chips" role="radiogroup" aria-label="Qual a demanda">
                    {[...parceira.tipos, OUTRA].map((t) => (
                      <button type="button" key={t} role="radio" aria-checked={tipo === t} className="toque" onClick={() => { tocar(); setTipo(t) }}>{t}</button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="nv-ap-parte">
                  <legend className="nv-c-rot">Prioridade</legend>
                  <div className="nv-ap-pris" role="radiogroup" aria-label="Prioridade">
                    {PRIORIDADES.map((p) => (
                      <button type="button" key={p.id} role="radio" aria-checked={prioridade === p.id} className={'toque ' + p.id}
                        onClick={() => { tocar(); setPrioridade(p.id) }}><i aria-hidden="true" />{p.nome}</button>
                    ))}
                  </div>
                  <small className="nv-ap-dica" aria-live="polite">{pri.desc}</small>
                </fieldset>

                {aqui && (
                  <fieldset className="nv-ap-parte">
                    <legend className="nv-c-rot">Onde</legend>
                    <div className="nv-c-chips" role="radiogroup" aria-label="Onde precisa do apoio">
                      <button type="button" role="radio" aria-checked={onde === aqui} className="toque" onClick={() => { tocar(); setOnde(aqui) }}>{aqui}</button>
                      <button type="button" role="radio" aria-checked={onde === ''} className="toque" onClick={() => { tocar(); setOnde('') }}>A visita toda</button>
                    </div>
                  </fieldset>
                )}

                <textarea ref={caixa} value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} aria-label="Detalhe do pedido"
                  placeholder={precisaTexto ? 'Descreva o que precisa ser feito' : 'Detalhe, se quiser (ex.: galho sobre a fiação da entrada)'} />

                <fieldset className="nv-ap-parte">
                  <legend className="nv-c-rot">Prova junto ao pedido</legend>
                  <div className="nv-ap-trio">
                    <div className={'nv-ap-bloco' + (fotos.length ? ' on' : '')}>
                      <span className="nv-ap-bloco-t"><Ic n="camera" t={18} /><b>Fotos</b><small className="nv-mono">{fotos.length}</small></span>
                      {podeFoto && (
                        <>
                          <button type="button" className="nv-ap-mini toque" onClick={() => camera.current?.click()}>Fotografar</button>
                          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void fotografar(e.target.files); e.target.value = '' }} />
                        </>
                      )}
                    </div>
                    <div className={'nv-ap-bloco' + (audio || g.gravando ? ' on' : '')}>
                      <span className="nv-ap-bloco-t"><Ic n="microfone" t={18} /><b>Áudio</b>{(audio || g.gravando) && <small className="nv-mono">{mmss(g.gravando ? g.seg : audio!.dur)}</small>}</span>
                      {g.gravando
                        ? <button type="button" className="nv-ap-mini grava toque" onClick={() => void g.parar()}><span className="nv-ap-ondas" aria-hidden="true">{g.niveis.slice(-5).map((v, i) => <i key={i} style={{ transform: `scaleY(${0.25 + v})` }} />)}</span>Parar</button>
                        : audio
                          ? <span className="nv-ap-linha2"><Tocar url={c.url(audio.id)} dur={audio.dur} /><button type="button" className="nv-c-x toque" onClick={() => { tocar(); setAudio(undefined) }} aria-label="Tirar o áudio"><Ic n="fechar" t={14} /></button></span>
                          : <button type="button" className="nv-ap-mini toque" onClick={() => { tocar(); void g.comecar() }}>Gravar</button>}
                    </div>
                    <div className={'nv-ap-bloco' + (ponto ? ' on' : '')}>
                      <span className="nv-ap-bloco-t"><Ic n="pin" t={18} /><b>Ponto</b></span>
                      {ponto
                        ? <a className="nv-ap-mini toque" href={mapa(ponto)} target="_blank" rel="noopener noreferrer">Ver no mapa</a>
                        : <button type="button" className="nv-ap-mini toque" disabled={buscando} onClick={() => void marcarPonto()}>{buscando ? 'Buscando…' : 'Marcar'}</button>}
                    </div>
                  </div>
                  {g.erro && <small className="nv-ap-dica erro" role="alert">{g.erro}</small>}
                  {ponto && <small className="nv-ap-dica nv-mono">{ponto.lat.toFixed(5)}, {ponto.lng.toFixed(5)} · {ORIGEM[ponto.origem]}</small>}
                  {todas.length > 0 && (
                    <div className="nv-ap-fotos" role="group" aria-label="Fotos da visita para juntar ao pedido">
                      {todas.map((f) => {
                        const on = fotos.includes(f.id)
                        return (
                          <button type="button" key={f.id} className="toque" aria-pressed={on} aria-label={`Foto de ${f.amb}${on ? ', vai junto' : ''}`}
                            onClick={() => { tocar(); setFotos((x) => (on ? x.filter((y) => y !== f.id) : [...x, f.id])) }}>
                            {c.url(f.id) ? <Miniatura src={c.url(f.id)!} refazer={() => c.refazerUrl(f.id)} /> : <span className="nv-gira" />}
                            <i aria-hidden="true"><Ic n="ok" t={12} w={3} /></i>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </fieldset>

                <div className="nv-ap-parte">
                  <label className="nv-c-rot" htmlFor="nv-ap-quem">Quem vai receber na {para}</label>
                  {escolhida ? (
                    <div className="nv-ap-escolhida" role="status">
                      <span className="nv-ap-sig" aria-hidden="true"><Ic n="pessoa" t={18} /></span>
                      <span><b>{escolhida.nome}</b>{escolhida.cargo && <small>{escolhida.cargo}{escolhida.usuario ? ` · @${escolhida.usuario}` : ''}</small>}</span>
                      <button type="button" className="toque" aria-label={`Trocar ${escolhida.nome}`}
                        onClick={() => { tocar(); setEscolhida(null); setPessoa(''); requestAnimationFrame(() => document.getElementById('nv-ap-quem')?.focus()) }}>Trocar</button>
                    </div>
                  ) : gente === undefined ? (
                    <small className="nv-ap-dica" role="status"><span className="nv-gira" aria-hidden="true" /> Buscando as pessoas da {para}…</small>
                  ) : (
                    <>
                      <input id="nv-ap-quem" value={pessoa} onChange={(e) => setPessoa(e.target.value)} autoComplete="off" autoCapitalize="words"
                        placeholder={gente ? 'Nome, sobrenome ou @usuário' : 'Nome e sobrenome de quem vai receber'}
                        aria-controls={achados.length ? 'nv-ap-quem-lista' : undefined} aria-required={gente ? gente.length > 0 : true} aria-describedby="nv-ap-quem-dica"
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown' && achados.length) { e.preventDefault(); listaRef.current?.querySelector<HTMLButtonElement>('button')?.focus() }
                          else if (e.key === 'Enter' && achados.length === 1) { e.preventDefault(); escolher(achados[0]) }
                          else if (e.key === 'Escape' && pessoa) { e.preventDefault(); e.stopPropagation(); setPessoa('') }
                        }} />
                      {achados.length > 0 && (
                        <ul id="nv-ap-quem-lista" ref={listaRef} className="nv-ap-pessoas" aria-label={`Pessoas da ${para}`}>
                          {achados.map((x, i) => (
                            <li key={x.id}>
                              <button type="button" className="toque" onClick={() => escolher(x)} onKeyDown={(e) => teclaLista(e, i)}>
                                <b>{x.nome}</b><small>{x.cargo}{x.usuario ? ` · @${x.usuario}` : ''}</small>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {gente && busca.length >= 2 && !achados.length && <small className="nv-ap-dica" role="status">Ninguém da {para} com esse nome.</small>}
                      <small id="nv-ap-quem-dica" className="nv-ap-dica">
                        {gente === null ? `A lista da ${para} não abriu agora (sem internet). Escreva o nome; o secretário de lá confirma quem recebe.`
                          : gente.length ? `Obrigatório. O pedido vai para essa pessoa, para o secretário da ${para} e para o secretário da sua secretaria.`
                          : `Ninguém da ${para} está cadastrado ainda. O pedido vai para o secretário de lá.`}
                      </small>
                    </>
                  )}
                </div>

                <p className="nv-c-nota">Vai na hora para o painel da {para} e do secretário da sua secretaria, em Pedidos de outras secretarias, e você acompanha aqui. {c.previa ? 'Na prévia nada sai do aparelho e a resposta é simulada.' : 'Sem internet, sai quando ela voltar.'}</p>
              </>
            )}
            <div className="nv-c-folha-bts">
              <button type="button" className="nv-v-sec toque" onClick={fechar}>Cancelar</button>
              <button type="submit" className={'nv-v-prim toque nv-ap-ir ' + prioridade} disabled={!pronto || g.gravando}>
                {para ? `Acionar ${para}${prioridade !== 'normal' ? ' · ' + pri.nome : ''}` : 'Escolha a secretaria'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>,
    document.body,
  )
}
