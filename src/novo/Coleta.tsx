import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { DadosChegada } from '../Chegada'
import { textoDistancia } from '../lib/geo'
import type { Situacao } from '../lib/modelo'
import { PARCEIRAS, RESPOSTAS, contar, prontoAmb, type AmbienteC, type Arquivo, type Registro } from './coleta'
import { Ic, type NomeIcone } from './icones'
import { tocar, type Linha } from './linha'
import { modoDe, type Local, type ModoId } from './locais'
import { comTransicao, useEsc } from './movimento'
import type { Pasta } from './operacao'
import { useColeta, type Coleta as C } from './useColeta'
import { mmss, useGravador, type Gravador } from './useGravador'

/*
 * Etapa 3 do rascunho (dono 11/12): a coleta por ambiente, depois da chegada.
 * Funções do app de hoje (Conversa.tsx): falar (só grava), foto com carimbo, escrever, anexar; 1 áudio ou 1 foto fecha o ambiente;
 * a nota (Bom, Regular, Péssimo) é da IA. Do escopo: conferência por tipo de visita, ficha técnica, apoio de outra secretaria.
 * Três disposições diferentes, não só cores:
 *   1 Claro · roteiro em lista: os ambientes em cartões que abrem um de cada vez; doca de captura embaixo; conferência em aba (no tablet, ao lado)
 *   2 Escuro · cockpit: trilho de ambientes numerados, painel de provas em mosaico e registro com hora, controle central de voz (tocar ou segurar)
 *   3 Cor do cliente · conversa guiada: o app pergunta, a pessoa responde com voz, foto ou texto; a conferência vem como respostas rápidas
 */
type Folha =
  | { t: 'escrever'; amb: string }
  | { t: 'apoio' }
  | { t: 'foto'; amb: string; i: number }
  | { t: 'ambientes' }
  | { t: 'conf' }
  | null
type Props = {
  linha: Linha; pasta: Pasta; local: Local; modo: ModoId; chegada?: DadosChegada | null
  sair: () => void
  /** a tela de fora pergunta aqui antes de voltar: fecha a folha aberta ou volta da nota para a coleta */
  gancho: MutableRefObject<(() => boolean) | null>
}

type K = {
  c: C; pasta: Pasta; local: Local; m: ReturnType<typeof modoDe>; g: Gravador
  folha: Folha; abrir: (f: Folha) => void; sair: () => void; avaliar: () => void; aviso: (t: string, desfazer?: () => void) => void
  /** apaga o ambiente na hora, sem pergunta; o aviso traz "Desfazer" por alguns segundos */
  apagar: (a: AmbienteC) => void
}

export function Coleta({ linha, pasta, local, modo, chegada, sair, gancho }: Props) {
  const c = useColeta({ pasta, local, modo, chegada })
  const m = modoDe(c.d.modo)
  const [folha, setFolha] = useState<Folha>(null)
  const [vista, setVista] = useState<'coleta' | 'nota'>('coleta')
  const [aviso, setAviso] = useState<{ t: string; desfazer?: () => void } | null>(null)
  const avisar = (t: string, desfazer?: () => void) => setAviso(t ? { t, desfazer } : null)
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), aviso.desfazer ? 6500 : 3400); return () => clearTimeout(t) }, [aviso])
  useEffect(() => { if (c.erro) { avisar(c.erro); c.limparErro() } }, [c.erro])

  // a fala vai para o ambiente que estava aberto quando a gravação começou
  const alvo = useRef(c.atual?.id ?? '')
  const g = useGravador((blob, dur) => { if (alvo.current) c.gravarAudio(alvo.current, blob, dur) })
  if (!g.gravando && c.atual) alvo.current = c.atual.id
  useEffect(() => { if (g.erro) { avisar(g.erro); g.limparErro() } }, [g.erro])

  gancho.current = () => {
    if (g.gravando) { void g.parar(); return true }
    if (folha) { setFolha(null); return true }
    if (vista === 'nota') { comTransicao(() => setVista('coleta')); return true }
    return false
  }
  const abrir = (f: Folha) => { tocar(); setFolha(f) }
  const avaliar = () => { tocar(); void c.avaliar().then((ok) => { if (ok) comTransicao(() => { setVista('nota'); scrollTo({ top: 0 }) }) }) }
  const apagar = (a: AmbienteC) => {
    if (g.gravando && alvo.current === a.id) void g.parar(true)
    const saiu = c.tirar(a.id)
    if (!saiu) { avisar(`A visita precisa de pelo menos 1 ${umBloco(m.blocos)}.`); return }
    tocar()
    if (folha?.t === 'foto' || folha?.t === 'escrever') setFolha(null)
    avisar(`${a.nome} saiu da visita`, () => { tocar(); c.devolver(saiu.a, saiu.i); setAviso(null) })
  }
  const k: K = { c, pasta, local, m, g, folha, abrir, sair, avaliar, aviso: avisar, apagar }
  const estilo = { '--m': m.cor } as CSSProperties
  // as folhas abrem fora desta árvore (no body): a cor do tipo de visita vai junto
  useEffect(() => { const h = document.documentElement; h.style.setProperty('--m', m.cor); return () => { h.style.removeProperty('--m') } }, [m.cor])

  return (
    <div className={`nv-c nv-c${linha}`} style={estilo}>
      {vista === 'nota'
        ? <Nota linha={linha} k={k} voltar={() => comTransicao(() => setVista('coleta'))} />
        : linha === 2 ? <Coleta2 k={k} /> : linha === 3 ? <Coleta3 k={k} /> : <Coleta1 k={k} />}
      {folha?.t === 'escrever' && <FolhaEscrever k={k} amb={folha.amb} fechar={() => setFolha(null)} />}
      {folha?.t === 'apoio' && <FolhaApoio k={k} fechar={() => setFolha(null)} />}
      {folha?.t === 'foto' && <FotoTela k={k} amb={folha.amb} i={folha.i} ir={(i) => setFolha({ ...folha, i })} fechar={() => setFolha(null)} />}
      {c.avaliando && <Avaliando texto={c.avaliando} linha={linha} />}
      {aviso && (
        <div className={'nv-aviso' + (aviso.desfazer ? ' com-acao' : '')} role="status">
          <span><b>{aviso.t}</b></span>
          {aviso.desfazer && <button type="button" className="nv-aviso-acao toque" onClick={aviso.desfazer}>Desfazer</button>}
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso(null)}><Ic n="fechar" /></button>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- peças comuns
const SIT: Record<Situacao, string> = { Bom: 'bom', Regular: 'regular', 'Péssimo': 'pessimo' }
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
/** "ambientes" → "ambiente", "frentes da obra" → "frente da obra" */
const umBloco = (blocos: string) => blocos.replace(/s\b/g, '')
function resumoAmb(a: AmbienteC) {
  const q = contar(a)
  const partes = [q.fotos && plural(q.fotos, 'foto', 'fotos'), q.audios && plural(q.audios, 'áudio', 'áudios'), q.textos && plural(q.textos, 'texto', 'textos'), q.docs && plural(q.docs, 'anexo', 'anexos')].filter(Boolean)
  return partes.length ? partes.join(' · ') : 'Nada ainda'
}

/** Botão de arquivo: câmera de trás (com carimbo) ou anexo da galeria (foto ou PDF). */
function Arquivos({ k, amb, camera, classe, rotulo, children }: { k: K; amb: string; camera?: boolean; classe: string; rotulo: string; children: ReactNode }) {
  return (
    <label className={classe + ' toque'} aria-label={rotulo}>
      {children}
      <input type="file" className="nv-c-arq" multiple={!camera} accept={camera ? 'image/*' : 'image/*,application/pdf'} {...(camera ? { capture: 'environment' } : {})}
        onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; tocar(); void k.c.anexar(amb, l) }} />
    </label>
  )
}

/** Áudio gravado: tocar e pausar, ondas, duração e, depois da nota, o texto que a IA escreveu. */
function Tocador({ r, url, compacto }: { r: Registro; url?: string; compacto?: boolean }) {
  const [tocando, setTocando] = useState(false)
  const [p, setP] = useState(0)
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { audio.current?.pause() }, [])
  const ondas = Array.from({ length: compacto ? 18 : 26 }, (_, i) => { let h = i + 3; for (const ch of r.id.slice(0, 8)) h = (h * 17 + ch.charCodeAt(0)) % 97; return 24 + (h % 70) })
  function alternar() {
    if (!url) return
    tocar()
    if (!audio.current) {
      const a = new Audio(url)
      a.ontimeupdate = () => setP(a.duration ? a.currentTime / a.duration : 0)
      a.onended = () => { setTocando(false); setP(0) }
      audio.current = a
    }
    if (tocando) { audio.current.pause(); setTocando(false) } else { void audio.current.play().then(() => setTocando(true)).catch(() => setTocando(false)) }
  }
  return (
    <div className="nv-c-som" style={{ '--p': p } as CSSProperties}>
      <button type="button" className="nv-c-som-bt toque" onClick={alternar} disabled={!url} aria-label={url ? (tocando ? 'Pausar o áudio' : 'Ouvir o áudio') : 'Áudio de exemplo, sem som'}>
        <Ic n={tocando ? 'pausa' : 'play'} t={16} w={2.2} />
      </button>
      <span className="nv-c-ondas" aria-hidden="true">{ondas.map((h, i) => <i key={i} style={{ height: h + '%' }} className={i / ondas.length < p ? 'on' : ''} />)}</span>
      <small className="nv-mono">{mmss(r.dur ?? 0)}</small>
    </div>
  )
}

/** Nível da voz ao vivo. */
function Nivel({ niveis, classe = 'nv-c-nivel' }: { niveis: number[]; classe?: string }) {
  return <span className={classe} aria-hidden="true">{niveis.map((v, i) => <i key={i} style={{ transform: `scaleY(${0.12 + v * 0.88})` }} />)}</span>
}

function Registros({ k, a, classe }: { k: K; a: AmbienteC; classe: string }) {
  const apagar = (r: Registro) => { if (confirm(r.tipo === 'audio' ? 'Apagar este áudio?' : 'Apagar este texto?')) { tocar(); k.c.apagarRegistro(a.id, r.id) } }
  if (!a.registros.length) return null
  return (
    <ul className={classe}>
      {a.registros.map((r) => (
        <li key={r.id} className={'nv-c-reg ' + r.tipo}>
          <span className="nv-c-reg-hora nv-mono">{hora(r.em)}</span>
          <div className="nv-c-reg-corpo">
            {r.tipo === 'audio' && <Tocador r={r} url={k.c.url(r.id)} />}
            {r.tipo === 'audio'
              ? <p className={'nv-c-reg-txt' + (r.texto ? '' : ' espera')}>{r.texto || 'A IA escreve o que você falou na hora da nota.'}</p>
              : <p className="nv-c-reg-txt">{r.quem && <b>{r.quem}: </b>}{r.texto}</p>}
          </div>
          <button type="button" className="nv-c-x toque" onClick={() => apagar(r)} aria-label={r.tipo === 'audio' ? 'Apagar áudio' : 'Apagar texto'}><Ic n="lixo" t={16} /></button>
        </li>
      ))}
    </ul>
  )
}

function Miniaturas({ k, a, classe, max }: { k: K; a: AmbienteC; classe: string; max?: number }) {
  const fotos = a.arquivos.filter((x) => !x.doc)
  const docs = a.arquivos.filter((x) => x.doc)
  if (!a.arquivos.length) return null
  const mostrar = max ? fotos.slice(0, max) : fotos
  return (
    <>
      {fotos.length > 0 && (
        <div className={classe}>
          {mostrar.map((f, i) => (
            <button type="button" key={f.id} className="nv-c-mini toque" onClick={() => k.abrir({ t: 'foto', amb: a.id, i })} aria-label={`Ver a foto ${i + 1} de ${fotos.length} em tela cheia`}>
              {k.c.url(f.id) ? <img src={k.c.url(f.id)} alt="" /> : <span className="nv-esq" />}
              {f.galeria && <em>Galeria</em>}
              {max && i === mostrar.length - 1 && fotos.length > max && <b>+{fotos.length - max}</b>}
            </button>
          ))}
        </div>
      )}
      {docs.map((x) => (
        <div key={x.id} className="nv-c-doc">
          <Ic n="docpdf" t={20} />
          <a href={k.c.url(x.id)} target="_blank" rel="noopener noreferrer">{x.nome}</a>
          <button type="button" className="nv-c-x toque" aria-label={'Tirar o anexo ' + x.nome} onClick={() => { if (confirm('Tirar este anexo?')) k.c.apagarArquivo(a.id, x.id) }}><Ic n="lixo" t={16} /></button>
        </div>
      ))}
    </>
  )
}

function Salvo({ c }: { c: C }) {
  const t = c.salvoAqui === 'salvando' ? 'Salvando' : c.salvoAqui === 'sem-espaco' ? 'Sem espaço no aparelho' : `Salvo ${hora(c.d.salva)}`
  return <span className={'nv-c-salvo ' + c.salvoAqui} role="status"><i aria-hidden="true" />{t}</span>
}

function Previa({ k, a }: { k: K; a: AmbienteC }) {
  if (!k.c.previa) return null
  return (
    <div className="nv-v-previa">
      <span>Só na prévia</span>
      <button type="button" className="toque" onClick={() => { tocar(); k.c.falaDeExemplo(a.id) }}>Fala de exemplo</button>
      <button type="button" className="toque" onClick={() => { tocar(); void k.c.fotoDeExemplo(a.id) }}>Foto de exemplo</button>
    </div>
  )
}

function Adicionar({ k, classe }: { k: K; classe: string }) {
  const [nome, setNome] = useState('')
  const [aberto, setAberto] = useState(false)
  const pronto = nome.trim().length > 1
  if (!aberto) return <button type="button" className={classe + ' toque'} onClick={() => { tocar(); setAberto(true) }}><Ic n="mais" t={18} />Adicionar {umBloco(k.m.blocos)}</button>
  return (
    <form className={classe + ' aberto'} onSubmit={(e) => { e.preventDefault(); if (!pronto) return; tocar(); k.c.adicionar(nome); setNome(''); setAberto(false) }}>
      <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Sala dos professores" aria-label="Nome do novo item da visita" maxLength={60} />
      <button type="button" className="toque" onClick={() => { setNome(''); setAberto(false) }}>Cancelar</button>
      <button type="submit" className="toque prim" disabled={!pronto}>Incluir</button>
    </form>
  )
}

/** Apoio de outra secretaria: sempre à mão na tela de coleta, com o número de pedidos já feitos. */
function BotaoApoio({ k, classe, t = 20, children }: { k: K; classe: string; t?: number; children?: ReactNode }) {
  const n = k.c.d.apoios.length
  return (
    <button type="button" className={classe + ' toque'} onClick={() => k.abrir({ t: 'apoio' })} aria-haspopup="dialog"
      aria-label={n ? `Apoio de outra secretaria: ${plural(n, 'pedido feito', 'pedidos feitos')}` : 'Pedir apoio de outra secretaria'}>
      <span className="nv-c-apoio-ic"><Ic n="apoio" t={t} />{n > 0 && <i className="nv-c-selo nv-mono" aria-hidden="true">{n}</i>}</span>
      {children ?? <span>Apoio</span>}
    </button>
  )
}

/** Conferência (Sim / Não / Não se aplica), ficha técnica do tipo de visita e pedidos de apoio. */
function Conferencia({ k, classe }: { k: K; classe: string }) {
  const { c } = k
  const total = c.perguntas.length
  return (
    <div className={classe}>
      <section className="nv-c-conf" aria-labelledby="nv-conf-t">
        <header>
          <h2 id="nv-conf-t">Conferência</h2>
          <span className="nv-mono">{c.respondidas}/{total}</span>
        </header>
        <span className="nv-c-barra" aria-hidden="true"><i style={{ width: (total ? (c.respondidas / total) * 100 : 0) + '%' }} /></span>
        {c.perguntas.map((p) => (
          <fieldset key={p.id} className="nv-c-perg">
            <legend>{p.t}</legend>
            <div className="nv-c-seg" role="radiogroup" aria-label={p.t}>
              {RESPOSTAS.map((r) => (
                <button type="button" key={r} role="radio" aria-checked={c.d.conferencia[p.id] === r} className={'toque r-' + (r === 'Sim' ? 'sim' : r === 'Não' ? 'nao' : 'na')}
                  onClick={() => { tocar(); c.responder(p.id, r) }}>{r}</button>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <Ficha k={k} />
      <section className="nv-c-apoio" aria-labelledby="nv-apoio-t">
        <header><h2 id="nv-apoio-t">Apoio de outra secretaria</h2>{c.d.apoios.length > 0 && <span className="nv-mono">{c.d.apoios.length}</span>}</header>
        {c.d.apoios.map((a) => (
          <div key={a.id} className="nv-c-apoio-item">
            <Ic n="apoio" t={18} />
            <span><b>{a.para}</b><small>{[a.onde, a.texto || 'Sem descrição'].filter(Boolean).join(' · ')}</small></span>
            <button type="button" className="nv-c-x toque" aria-label={'Tirar o pedido para ' + a.para} onClick={() => { tocar(); c.tirarApoio(a.id) }}><Ic n="fechar" t={16} /></button>
          </div>
        ))}
        <button type="button" className="nv-c-apoio-bt toque" onClick={() => k.abrir({ t: 'apoio' })}><Ic n="mais" t={18} />Pedir apoio</button>
        <p className="nv-c-nota">O pedido vai junto no relatório. Daqui nada é enviado.</p>
      </section>
    </div>
  )
}

function Ficha({ k }: { k: K }) {
  const { c } = k
  if (!c.ficha) return null
  return (
    <section className="nv-c-ficha" aria-labelledby="nv-ficha-t">
      <header><h2 id="nv-ficha-t">{c.ficha.titulo}</h2></header>
      {c.ficha.campos.map((f) => {
        const v = c.d.ficha[f.id]
        if (f.tipo === 'escala') {
          const n = Number(v ?? 0)
          return (
            <label key={f.id} className="nv-c-escala" style={{ '--v': n / 100 } as CSSProperties}>
              <span>{f.rotulo}<b className="nv-mono">{n}{f.sufixo}</b></span>
              <input type="range" min={0} max={100} step={5} value={n} onChange={(e) => c.mudarFicha(f.id, Number(e.target.value))} aria-valuetext={`${n}${f.sufixo}`} />
            </label>
          )
        }
        if (f.tipo === 'texto') return (
          <label key={f.id} className="nv-c-texto"><span>{f.rotulo}</span><input value={String(v ?? '')} placeholder={f.dica} onChange={(e) => c.mudarFicha(f.id, e.target.value)} /></label>
        )
        return (
          <fieldset key={f.id} className="nv-c-perg">
            <legend>{f.rotulo}</legend>
            <div className="nv-c-seg" role="radiogroup" aria-label={f.rotulo}>
              {f.opcoes.map((o) => (
                <button type="button" key={o} role="radio" aria-checked={v === o} className={'toque' + (f.ruim?.includes(o) ? ' r-nao' : ' r-sim')} onClick={() => { tocar(); c.mudarFicha(f.id, v === o ? '' : o) }}>{o}</button>
              ))}
            </div>
          </fieldset>
        )
      })}
    </section>
  )
}

function BotaoAvaliar({ k, classe }: { k: K; classe: string }) {
  const { c } = k
  const falta = c.faltam.length
  return (
    <div className={classe}>
      <button type="button" className="nv-v-prim toque" disabled={!c.podeAvaliar} onClick={k.avaliar}>
        <Ic n="brilho" t={20} />{c.notasEmDia ? 'Ver a nota da IA' : 'Avaliar com a IA'}
      </button>
      <p className="nv-c-nota">
        {falta ? `Falta 1 áudio ou 1 foto em ${falta === 1 ? `${c.faltam[0].nome}` : `${falta} ${k.m.blocos}`}.`
          : c.preparando ? 'Preparando as fotos…' : 'A IA ouve, lê e olha as fotos de cada ambiente e dá a nota. A nota dela é a que vale.'}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- linha 1 · Claro: roteiro em lista
function Coleta1({ k }: { k: K }) {
  const { c, m, g } = k
  const [aba, setAba] = useState<'amb' | 'conf'>('amb')
  const a = c.atual
  return (
    <>
      <header className="nv-c1-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="nv-c1-tit">
          <p><span className="nv-v-ponto" />{m.nome}</p>
          <h1>{k.local.avulso ? `Ponto avulso · ${k.pasta.sigla}` : k.local.nome}</h1>
        </div>
        <Salvo c={c} />
      </header>
      <div className="nv-c1-progresso" aria-label={`${c.prontos} de ${c.d.ambientes.length} ${m.blocos} prontos`}>
        {c.d.ambientes.map((x, i) => <i key={x.id} className={(prontoAmb(x) ? 'ok' : '') + (i === c.d.ativo ? ' agora' : '')} />)}
      </div>
      <div className="nv-c1-abas" role="tablist" aria-label="Partes da coleta">
        <button type="button" role="tab" aria-selected={aba === 'amb'} className="toque" onClick={() => { tocar(); setAba('amb') }}>
          {m.blocos[0].toUpperCase() + m.blocos.slice(1)} <span className="nv-mono">{c.prontos}/{c.d.ambientes.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={aba === 'conf'} className="toque" onClick={() => { tocar(); setAba('conf') }}>
          Conferência <span className="nv-mono">{c.respondidas}/{c.perguntas.length}</span>
        </button>
      </div>
      <div className={'nv-c1-corpo aba-' + aba}>
        <section className="nv-c1-lista" aria-label={m.blocos}>
          {c.d.ambientes.map((x, i) => <Cartao1 key={x.id} k={k} a={x} i={i} aberto={i === c.d.ativo} />)}
          <Adicionar k={k} classe="nv-c1-add" />
          <BotaoAvaliar k={k} classe="nv-c1-avaliar" />
        </section>
        <Conferencia k={k} classe="nv-c1-conf" />
      </div>
      {a && aba === 'amb' && (
        <div className={'nv-c1-doca' + (g.gravando ? ' gravando' : '')}>
          <p className="nv-c1-doca-alvo" aria-live="polite">
            {g.gravando ? <><Nivel niveis={g.niveis} /><b className="nv-mono">{mmss(g.seg)}</b> Gravando em {a.nome}</> : <>Em <b>{a.nome}</b></>}
          </p>
          <div className="nv-c1-doca-bts">
            <Arquivos k={k} amb={a.id} camera classe="nv-c1-bt" rotulo={'Tirar foto em ' + a.nome}><Ic n="camera" t={22} /><span>Foto</span></Arquivos>
            <button type="button" className="nv-c1-bt falar toque" {...g.botao} aria-label={g.gravando ? 'Parar a gravação' : 'Falar sobre ' + a.nome}>
              <span className="nv-c1-mic"><Ic n={g.gravando ? 'parar' : 'microfone'} t={24} w={2} /></span><span>{g.gravando ? 'Parar' : 'Falar'}</span>
            </button>
            <button type="button" className="nv-c1-bt toque" onClick={() => k.abrir({ t: 'escrever', amb: a.id })}><Ic n="lapis" t={22} /><span>Escrever</span></button>
            <Arquivos k={k} amb={a.id} classe="nv-c1-bt" rotulo={'Anexar foto ou PDF em ' + a.nome}><Ic n="clipe" t={22} /><span>Anexar</span></Arquivos>
            <BotaoApoio k={k} classe="nv-c1-bt apoio" t={22} />
          </div>
        </div>
      )}
    </>
  )
}

function Cartao1({ k, a, i, aberto }: { k: K; a: AmbienteC; i: number; aberto: boolean }) {
  const { c } = k
  const pronto = prontoAmb(a)
  return (
    <article className={'nv-c1-amb' + (aberto ? ' aberto' : '') + (pronto ? ' ok' : '')}>
      <button type="button" className="nv-c1-amb-cab toque" aria-expanded={aberto} onClick={() => { tocar(); comTransicao(() => c.irPara(i)) }}>
        <span className="nv-c1-amb-n nv-mono">{pronto ? <Ic n="ok" t={14} w={2.6} /> : String(i + 1).padStart(2, '0')}</span>
        <span className="nv-c1-amb-t"><b>{a.nome}</b><small>{a.ia ? `${a.ia.situacao} pela IA` : resumoAmb(a)}</small></span>
        {a.ia && <span className={'nv-c-sit ' + SIT[a.ia.situacao]}>{a.ia.situacao}</span>}
        <span className="nv-c1-amb-seta"><Ic n="baixo" t={18} /></span>
      </button>
      {aberto && (
        <div className="nv-c1-amb-corpo">
          {!a.registros.length && !a.arquivos.length && <p className="nv-c1-vazio">Fale, fotografe ou escreva o que você vê em {a.nome}. Para fechar, basta 1 áudio ou 1 foto.</p>}
          <Miniaturas k={k} a={a} classe="nv-c1-fotos" />
          <Registros k={k} a={a} classe="nv-c1-regs" />
          {c.preparando > 0 && <p className="nv-c-prep"><span className="nv-gira nv-gira-p" />Pondo o carimbo na foto…</p>}
          <Previa k={k} a={a} />
          <div className="nv-c1-amb-pe">
            <button type="button" className="nv-c1-tirar toque" onClick={() => k.apagar(a)} disabled={c.d.ambientes.length < 2}
              aria-label={`Apagar ${a.nome} desta visita`}><Ic n="lixo" t={18} />Apagar</button>
            <button type="button" className="nv-v-prim toque" disabled={!pronto} onClick={() => { tocar(); comTransicao(() => c.concluir()) }}>
              {pronto ? <><Ic n="ok" t={18} w={2.4} />Concluir {a.nome}</> : 'Falta 1 áudio ou 1 foto'}
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

// ---------------------------------------------------------------- linha 2 · Escuro: cockpit
function Coleta2({ k }: { k: K }) {
  const { c, m, g } = k
  const a = c.atual
  const trilho = useRef<HTMLDivElement>(null)
  useEffect(() => { trilho.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }, [c.d.ativo])
  const total = c.d.ambientes.length
  const pct = total ? Math.round((c.prontos / total) * 100) : 0
  const q = a ? contar(a) : null
  const fotos = a ? a.arquivos.filter((x) => !x.doc) : []
  return (
    <>
      <header className="nv-c2-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="nv-c2-tit">
          <p className="nv-mono">{k.pasta.sigla} · {m.curto.toUpperCase()}</p>
          <h1>{k.local.avulso ? `Ponto avulso · ${k.pasta.sigla}` : k.local.nome}</h1>
        </div>
        <span className="nv-c2-anel" style={{ '--p': pct / 100 } as CSSProperties} role="img" aria-label={`${pct}% pronto`}>
          <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle cx="22" cy="22" r="19" pathLength="100" strokeDasharray={`${pct} 100`} /></svg>
          <b className="nv-mono">{pct}</b>
        </span>
      </header>
      <nav className="nv-c2-trilho" ref={trilho} aria-label={m.blocos}>
        {c.d.ambientes.map((x, i) => (
          <button type="button" key={x.id} className={'nv-c2-pos toque' + (prontoAmb(x) ? ' ok' : '')} aria-current={i === c.d.ativo ? 'step' : undefined}
            onClick={() => { tocar(); if (g.gravando) void g.parar(); comTransicao(() => c.irPara(i)) }}>
            <span className="nv-mono">{String(i + 1).padStart(2, '0')}</span><b>{x.nome}</b><i aria-hidden="true" />
          </button>
        ))}
        <Adicionar k={k} classe="nv-c2-add" />
      </nav>
      <div className="nv-c2-grade">
        {a && q && (
          <main className="nv-c2-painel">
            <div className="nv-c2-cab">
              <span className="nv-mono">{String(c.d.ativo + 1).padStart(2, '0')}/{String(total).padStart(2, '0')}</span>
              <h2>{a.nome}</h2>
              {a.ia && <span className={'nv-c-sit ' + SIT[a.ia.situacao]}>{a.ia.situacao}</span>}
              <button type="button" className="nv-c2-apagar toque" onClick={() => k.apagar(a)} disabled={total < 2} aria-label={`Apagar ${a.nome} desta visita`}>
                <Ic n="lixo" t={16} /><span>Apagar</span>
              </button>
            </div>
            <dl className="nv-c2-cont nv-mono">
              <div><dt>Fotos</dt><dd>{String(q.fotos).padStart(2, '0')}</dd></div>
              <div><dt>Áudios</dt><dd>{String(q.audios).padStart(2, '0')}</dd></div>
              <div><dt>Textos</dt><dd>{String(q.textos).padStart(2, '0')}</dd></div>
              <div><dt>Anexos</dt><dd>{String(q.docs).padStart(2, '0')}</dd></div>
            </dl>
            {fotos.length ? <Miniaturas k={k} a={a} classe={'nv-c2-mosaico n' + Math.min(fotos.length, 5)} max={5} /> : (
              <div className="nv-c2-visor" aria-hidden="true"><i /><i /><i /><i /><span>Sem foto ainda</span></div>
            )}
            {a.arquivos.some((x) => x.doc) && fotos.length === 0 && <Miniaturas k={k} a={{ ...a, arquivos: a.arquivos.filter((x) => x.doc) }} classe="nv-c2-mosaico" />}
            <Registros k={k} a={a} classe="nv-c2-log" />
            {c.preparando > 0 && <p className="nv-c-prep"><span className="nv-gira nv-gira-p" />Pondo o carimbo na foto…</p>}
            <Previa k={k} a={a} />
          </main>
        )}
        <aside className={'nv-c2-lado' + (k.folha?.t === 'conf' ? ' aberto' : '')} aria-label="Conformidade">
          <div className="nv-c2-lado-cab">
            <b>Conformidade</b>
            <button type="button" className="nv-v-redondo toque" aria-label="Fechar a conformidade" onClick={() => k.abrir(null)}><Ic n="fechar" t={18} /></button>
          </div>
          <Conferencia k={k} classe="nv-c2-conf" />
        </aside>
      </div>
      {a && (
        <div className={'nv-c2-controle' + (g.gravando ? ' gravando' : '')}>
          {c.podeAvaliar && !g.gravando ? (
            <button type="button" className="nv-c2-avaliar toque" onClick={k.avaliar}><Ic n="brilho" t={18} />{c.notasEmDia ? 'Ver a nota da IA' : 'Avaliar com a IA'}<span className="nv-mono">{total} {m.blocos.split(' ')[0]}</span></button>
          ) : (
            <p className="nv-c2-dica" aria-live="polite">
              {g.gravando ? <><b className="nv-mono">REC {mmss(g.seg)}</b> solte ou toque para parar</> : c.faltam.length ? `Toque para falar ou segure enquanto fala · faltam ${c.faltam.length}` : 'Toque para falar ou segure enquanto fala'}
            </p>
          )}
          <div className="nv-c2-bts">
            <Arquivos k={k} amb={a.id} classe="nv-c2-bt" rotulo={'Anexar foto ou PDF em ' + a.nome}><Ic n="clipe" t={20} /></Arquivos>
            <Arquivos k={k} amb={a.id} camera classe="nv-c2-bt" rotulo={'Tirar foto em ' + a.nome}><Ic n="camera" t={22} /></Arquivos>
            <button type="button" className="nv-c2-mic toque" {...g.botao} aria-label={g.gravando ? 'Parar a gravação' : 'Falar sobre ' + a.nome}
              style={{ '--nv': g.niveis.at(-1) ?? 0 } as CSSProperties}>
              <Ic n={g.gravando ? 'parar' : 'microfone'} t={30} w={2} />
            </button>
            <button type="button" className="nv-c2-bt toque" onClick={() => k.abrir({ t: 'escrever', amb: a.id })} aria-label={'Escrever sobre ' + a.nome}><Ic n="lapis" t={20} /></button>
            <button type="button" className={'nv-c2-bt toque' + (prontoAmb(a) ? ' ok' : '')} disabled={!prontoAmb(a)}
              onClick={() => { tocar(); comTransicao(() => c.concluir()) }} aria-label={prontoAmb(a) ? `Concluir ${a.nome} e ir para o próximo` : 'Falta 1 áudio ou 1 foto para concluir'}>
              <Ic n="ok" t={22} w={2.4} />
            </button>
          </div>
          <div className="nv-c2-extra">
            <button type="button" className="nv-c2-conf-bt toque" onClick={() => k.abrir({ t: 'conf' })}>
              <Ic n="conferencia" t={18} />Conformidade <span className="nv-mono">{c.respondidas}/{c.perguntas.length}</span>
            </button>
            <BotaoApoio k={k} classe="nv-c2-conf-bt apoio" t={18} />
          </div>
          {g.gravando && <Nivel niveis={g.niveis} classe="nv-c2-nivel" />}
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------- linha 3 · Cor do cliente: conversa guiada
type Item3 = { em: string; r?: Registro; f?: Arquivo; i?: number }
function Coleta3({ k }: { k: K }) {
  const { c, m, g } = k
  const [tela, setTela] = useState<'amb' | 'conf'>('amb')
  const [texto, setTexto] = useState('')
  const [quem, setQuem] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  const a = c.atual
  const n = a ? a.registros.length + a.arquivos.length : 0
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [n, c.d.ativo, tela, c.preparando])
  if (!a) return null
  const fotos = a.arquivos.filter((x) => !x.doc)
  const itens: Item3[] = [
    ...a.registros.map((r) => ({ em: r.em, r })),
    ...a.arquivos.map((f) => ({ em: f.em, f, i: f.doc ? undefined : fotos.indexOf(f) })),
  ].sort((x, y) => x.em.localeCompare(y.em))
  const proximo = c.d.ambientes.findIndex((x, i) => i !== c.d.ativo && !prontoAmb(x))
  const enviar = () => { if (!texto.trim()) return; tocar(); c.escrever(a.id, texto, quem); setTexto(''); setQuem('') }
  const irAmb = (i: number) => { tocar(); if (g.gravando) void g.parar(); comTransicao(() => { setTela('amb'); c.irPara(i) }) }
  const pergunta: Record<ModoId, string> = {
    vistoria: `Como está ${a.nome}?`, fiscalizacao: `Como está a frente ${a.nome}?`,
    auditoria: `O que você conferiu em ${a.nome}?`, urgencia: `O que você vê em ${a.nome}?`,
  }
  return (
    <>
      <header className="nv-c3-topo">
        <div className="nv-c3-topo-l1">
          <button type="button" className="nv-c3-redondo toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
          <div className="nv-c3-tit"><b>{k.local.avulso ? `Ponto avulso · ${k.pasta.sigla}` : k.local.nome}</b><small>{m.nome}</small></div>
          <BotaoApoio k={k} classe="nv-c3-apoio" t={18} />
          <Salvo c={c} />
        </div>
        <button type="button" className="nv-c3-seletor toque" onClick={() => k.abrir({ t: 'ambientes' })} aria-haspopup="dialog">
          <span className="nv-c3-pontos" aria-hidden="true">{c.d.ambientes.map((x, i) => <i key={x.id} className={(prontoAmb(x) ? 'ok' : '') + (tela === 'amb' && i === c.d.ativo ? ' agora' : '')} />)}</span>
          <span className="nv-c3-seletor-t">{tela === 'conf' ? <b>Conferência e nota</b> : <><small>{c.d.ativo + 1} de {c.d.ambientes.length}</small><b>{a.nome}</b></>}</span>
          <Ic n="baixo" t={18} />
        </button>
      </header>
      <main className="nv-c3-conversa" aria-live="polite">
        {tela === 'amb' ? (
          <>
            <Bolha3 respostas={n === 0 && c.d.ambientes.length > 1 ? [{ t: `Não tem ${a.nome} aqui, apagar`, f: () => k.apagar(a) }] : undefined}>
              {pergunta[c.d.modo]} Fale, fotografe ou escreva. Para fechar, basta 1 áudio ou 1 foto.
            </Bolha3>
            {itens.map((x) => x.r ? (
              <div key={x.r.id} className={'nv-c3-eu ' + x.r.tipo}>
                {x.r.tipo === 'audio' ? <Tocador r={x.r} url={c.url(x.r.id)} compacto /> : <p>{x.r.quem && <b>{x.r.quem}: </b>}{x.r.texto}</p>}
                {x.r.tipo === 'audio' && x.r.texto && <p className="nv-c3-transc">{x.r.texto}</p>}
                <span className="nv-c3-meta nv-mono">{hora(x.r.em)}
                  <button type="button" className="toque" aria-label={x.r.tipo === 'audio' ? 'Apagar áudio' : 'Apagar texto'} onClick={() => { if (confirm('Apagar?')) c.apagarRegistro(a.id, x.r!.id) }}><Ic n="lixo" t={14} /></button>
                </span>
              </div>
            ) : x.f && (
              <div key={x.f.id} className={'nv-c3-eu ' + (x.f.doc ? 'doc' : 'foto')}>
                {x.f.doc
                  ? <a className="nv-c3-doc" href={c.url(x.f.id)} target="_blank" rel="noopener noreferrer"><Ic n="docpdf" t={22} />{x.f.nome}</a>
                  : <button type="button" className="nv-c3-foto toque" onClick={() => k.abrir({ t: 'foto', amb: a.id, i: x.i ?? 0 })} aria-label="Ver a foto em tela cheia">{c.url(x.f.id) ? <img src={c.url(x.f.id)} alt="" /> : <span className="nv-esq" />}</button>}
                <span className="nv-c3-meta nv-mono">{hora(x.f.em)}{x.f.galeria ? ' · galeria' : ''}
                  <button type="button" className="toque" aria-label="Tirar" onClick={() => { if (confirm('Tirar este arquivo?')) c.apagarArquivo(a.id, x.f!.id) }}><Ic n="lixo" t={14} /></button>
                </span>
              </div>
            ))}
            {c.preparando > 0 && <div className="nv-c3-eu foto"><span className="nv-c3-prep"><span className="nv-gira nv-gira-p" />Pondo o carimbo…</span></div>}
            {a.ia && <Bolha3 nota={a.ia.situacao}>A IA deu <b>{a.ia.situacao}</b>: {a.ia.descricao}</Bolha3>}
            {prontoAmb(a) && (
              <Bolha3 respostas={[
                ...(proximo >= 0 ? [{ t: `Ir para ${c.d.ambientes[proximo].nome}`, f: () => { c.concluir(); irAmb(proximo) } }] : []),
                ...(proximo < 0 ? [{ t: 'Conferência e nota', f: () => { tocar(); c.concluir(); comTransicao(() => setTela('conf')) } }] : []),
              ]}>Pronto, {a.nome} já tem o que a IA precisa. Pode mandar mais, se quiser.</Bolha3>
            )}
            <Previa k={k} a={a} />
          </>
        ) : (
          <Conf3 k={k} irAmb={irAmb} />
        )}
        <div ref={fim} />
      </main>
      {tela === 'amb' ? (
        <footer className={'nv-c3-compor' + (g.gravando ? ' gravando' : '')}>
          {texto.trim() && !g.gravando && (
            <div className="nv-c3-quem" role="group" aria-label="Quem relatou (opcional)">
              <span>Quem disse?</span>
              {c.quem.map((q) => <button type="button" key={q} aria-pressed={quem === q} className="toque" onClick={() => setQuem(quem === q ? '' : q)}>{q}</button>)}
            </div>
          )}
          {g.gravando ? (
            <div className="nv-c3-gravando">
              <button type="button" className="nv-c3-ic toque" aria-label="Descartar a gravação" onClick={() => { tocar(); void g.parar(true) }}><Ic n="lixo" t={20} /></button>
              <span className="nv-c3-rec"><i aria-hidden="true" /><b className="nv-mono">{mmss(g.seg)}</b><Nivel niveis={g.niveis} /></span>
              <button type="button" className="nv-c3-enviar toque" aria-label="Parar e pôr na conversa" onClick={() => { tocar(); void g.parar() }}><Ic n="enviar" t={20} w={2.4} /></button>
            </div>
          ) : (
            <div className="nv-c3-linha">
              <Arquivos k={k} amb={a.id} camera classe="nv-c3-ic" rotulo={'Tirar foto em ' + a.nome}><Ic n="camera" t={22} /></Arquivos>
              <Arquivos k={k} amb={a.id} classe="nv-c3-ic" rotulo={'Anexar foto ou PDF em ' + a.nome}><Ic n="clipe" t={20} /></Arquivos>
              <textarea rows={1} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={`Escreva sobre ${a.nome}`} aria-label={'Escrever sobre ' + a.nome}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }} />
              {texto.trim()
                ? <button type="button" className="nv-c3-enviar toque" onClick={enviar} aria-label="Pôr na conversa"><Ic n="enviar" t={20} w={2.4} /></button>
                : <button type="button" className="nv-c3-enviar mic toque" {...g.botao} aria-label={'Falar sobre ' + a.nome}><Ic n="microfone" t={22} w={2} /></button>}
            </div>
          )}
        </footer>
      ) : (
        <footer className="nv-c3-compor fim"><BotaoAvaliar k={k} classe="nv-c3-avaliar" /></footer>
      )}
      {k.folha?.t === 'ambientes' && <Ambientes3 k={k} tela={tela} irAmb={irAmb} irConf={() => { tocar(); k.abrir(null); comTransicao(() => setTela('conf')) }} />}
    </>
  )
}

function Bolha3({ children, respostas, nota }: { children: ReactNode; respostas?: { t: string; f: () => void }[]; nota?: Situacao }) {
  return (
    <div className={'nv-c3-app' + (nota ? ' nota ' + SIT[nota] : '')}>
      <span className="nv-c3-av" aria-hidden="true"><Ic n="brilho" t={14} /></span>
      <div>
        <p>{children}</p>
        {respostas && respostas.length > 0 && <div className="nv-c3-rapidas">{respostas.map((r) => <button type="button" key={r.t} className="toque" onClick={r.f}>{r.t}</button>)}</div>}
      </div>
    </div>
  )
}

/** Conferência como conversa: cada pergunta é uma bolha com respostas rápidas. */
function Conf3({ k, irAmb }: { k: K; irAmb: (i: number) => void }) {
  const { c } = k
  return (
    <>
      {c.faltam.length > 0 && (
        <Bolha3 respostas={c.faltam.slice(0, 3).map((x) => ({ t: x.nome, f: () => irAmb(c.d.ambientes.indexOf(x)) }))}>
          Ainda falta 1 áudio ou 1 foto em {c.faltam.length === 1 ? c.faltam[0].nome : `${c.faltam.length} ${k.m.blocos}`}.
        </Bolha3>
      )}
      <Bolha3>Antes da nota, {c.perguntas.length === 1 ? 'uma conferência rápida' : `${c.perguntas.length} conferências rápidas`}.</Bolha3>
      {c.perguntas.map((p) => (
        <div key={p.id} className="nv-c3-perg">
          <Bolha3>{p.t}</Bolha3>
          <div className="nv-c3-resp" role="radiogroup" aria-label={p.t}>
            {RESPOSTAS.map((r) => (
              <button type="button" key={r} role="radio" aria-checked={c.d.conferencia[p.id] === r} className={'toque r-' + (r === 'Sim' ? 'sim' : r === 'Não' ? 'nao' : 'na')} onClick={() => { tocar(); c.responder(p.id, r) }}>{r}</button>
            ))}
          </div>
        </div>
      ))}
      {c.ficha && <div className="nv-c3-cartao"><Ficha k={k} /></div>}
      <Bolha3 respostas={[{ t: c.d.apoios.length ? 'Pedir outro apoio' : 'Pedir apoio', f: () => k.abrir({ t: 'apoio' }) }]}>
        {c.d.apoios.length ? `Apoio pedido: ${c.d.apoios.map((a) => a.para).join(', ')}. Vai junto no relatório.` : 'Precisa de outra secretaria aqui? O pedido vai junto no relatório.'}
      </Bolha3>
    </>
  )
}

function Ambientes3({ k, tela, irAmb, irConf }: { k: K; tela: 'amb' | 'conf'; irAmb: (i: number) => void; irConf: () => void }) {
  const { c } = k
  const fechar = () => k.abrir(null)
  useEsc(fechar)
  return createPortal(
    <div className="nv-folha-fundo nv-c-fundo" onClick={fechar}>
      <div className="nv-c-folha nv-c3-folha" role="dialog" aria-modal="true" aria-label={k.m.blocos} onClick={(e) => e.stopPropagation()}>
        <span className="nv-c-pega" aria-hidden="true" />
        <h2>{k.m.blocos[0].toUpperCase() + k.m.blocos.slice(1)} <span className="nv-mono">{c.prontos}/{c.d.ambientes.length}</span></h2>
        <ul className="nv-c3-lista">
          {c.d.ambientes.map((x, i) => (
            <li key={x.id} className="nv-c3-item">
              <button type="button" className={'toque' + (tela === 'amb' && i === c.d.ativo ? ' agora' : '')} onClick={() => { fechar(); irAmb(i) }}>
                <span className={'nv-c3-st' + (prontoAmb(x) ? ' ok' : '')}>{prontoAmb(x) ? <Ic n="ok" t={14} w={2.6} /> : i + 1}</span>
                <span><b>{x.nome}</b><small>{x.ia ? `${x.ia.situacao} pela IA` : resumoAmb(x)}</small></span>
              </button>
              <button type="button" className="nv-c3-lixo toque" onClick={() => k.apagar(x)} disabled={c.d.ambientes.length < 2} aria-label={`Apagar ${x.nome} desta visita`}><Ic n="lixo" t={18} /></button>
            </li>
          ))}
          <li>
            <button type="button" className={'toque' + (tela === 'conf' ? ' agora' : '')} onClick={irConf}>
              <span className="nv-c3-st conf"><Ic n="conferencia" t={16} /></span>
              <span><b>Conferência e nota</b><small>{c.respondidas} de {c.perguntas.length} respondidas</small></span>
            </button>
          </li>
        </ul>
        <Adicionar k={k} classe="nv-c3-add" />
        <BotaoApoio k={k} classe="nv-c3-add apoio" t={18}><span>{c.d.apoios.length ? 'Apoio de outra secretaria' : 'Pedir apoio de outra secretaria'}</span></BotaoApoio>
      </div>
    </div>,
    document.body,
  )
}

// ---------------------------------------------------------------- folhas comuns
function FolhaEscrever({ k, amb, fechar }: { k: K; amb: string; fechar: () => void }) {
  const a = k.c.d.ambientes.find((x) => x.id === amb)
  const [texto, setTexto] = useState('')
  const [quem, setQuem] = useState('')
  useEsc(fechar)
  if (!a) return null
  return createPortal(
    <div className="nv-folha-fundo nv-c-fundo" onClick={fechar}>
      <form className="nv-c-folha" role="dialog" aria-modal="true" aria-label={'Escrever sobre ' + a.nome} onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (!texto.trim()) return; tocar(); k.c.escrever(amb, texto, quem); fechar() }}>
        <span className="nv-c-pega" aria-hidden="true" />
        <h2>Escrever em {a.nome}</h2>
        <textarea autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={`O que está bom e o que está ruim em ${a.nome}`} rows={5} />
        <p className="nv-c-rot">Quem relatou <small>(opcional)</small></p>
        <div className="nv-c-chips" role="group" aria-label="Quem relatou">
          {k.c.quem.map((q) => <button type="button" key={q} aria-pressed={quem === q} className="toque" onClick={() => { tocar(); setQuem(quem === q ? '' : q) }}>{q}</button>)}
        </div>
        <div className="nv-c-folha-bts">
          <button type="button" className="nv-v-sec toque" onClick={fechar}>Cancelar</button>
          <button type="submit" className="nv-v-prim toque" disabled={!texto.trim()}>Pôr em {a.nome}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

function FolhaApoio({ k, fechar }: { k: K; fechar: () => void }) {
  const [para, setPara] = useState('')
  const [texto, setTexto] = useState('')
  const aqui = k.c.atual?.nome ?? ''
  const [onde, setOnde] = useState(aqui)
  useEsc(fechar)
  const opcoes = PARCEIRAS.filter((p) => p.sigla !== k.pasta.sigla)
  const feitos = k.c.d.apoios
  return createPortal(
    <div className="nv-folha-fundo nv-c-fundo" onClick={fechar}>
      <form className="nv-c-folha" role="dialog" aria-modal="true" aria-label="Pedir apoio de outra secretaria" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (!para) return; tocar(); k.c.pedirApoio(para, texto, onde); fechar(); k.aviso(`Pedido de apoio para ${para} registrado`) }}>
        <span className="nv-c-pega" aria-hidden="true" />
        <h2>Apoio de outra secretaria</h2>
        {feitos.length > 0 && (
          <ul className="nv-c-feitos" aria-label="Pedidos já feitos nesta visita">
            {feitos.map((a) => (
              <li key={a.id}>
                <Ic n="apoio" t={18} />
                <span><b>{a.para}</b><small>{[a.onde, a.texto || 'Sem descrição', hora(a.em)].filter(Boolean).join(' · ')}</small></span>
                <button type="button" className="nv-c-x toque" aria-label={'Tirar o pedido para ' + a.para} onClick={() => { tocar(); k.c.tirarApoio(a.id) }}><Ic n="fechar" t={16} /></button>
              </li>
            ))}
          </ul>
        )}
        <p className="nv-c-rot">{feitos.length ? 'Novo pedido para' : 'Para quem'}</p>
        <div className="nv-c-parceiras" role="radiogroup" aria-label="Para quem">
          {opcoes.map((p) => (
            <button type="button" key={p.sigla} role="radio" aria-checked={para === p.sigla} className="toque" onClick={() => { tocar(); setPara(p.sigla) }}>
              <b>{p.sigla}</b><small>{p.faz}</small>
            </button>
          ))}
        </div>
        {aqui && (
          <>
            <p className="nv-c-rot">Onde</p>
            <div className="nv-c-chips" role="radiogroup" aria-label="Onde precisa do apoio">
              <button type="button" role="radio" aria-checked={onde === aqui} className="toque" onClick={() => { tocar(); setOnde(aqui) }}>{aqui}</button>
              <button type="button" role="radio" aria-checked={onde === ''} className="toque" onClick={() => { tocar(); setOnde('') }}>A visita toda</button>
            </div>
          </>
        )}
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="O que precisa ser feito (ex.: poda da árvore sobre a fiação)" rows={3} aria-label="O que precisa ser feito" />
        <p className="nv-c-nota">Fica registrado na visita e sai no relatório. Daqui nada é enviado.</p>
        <div className="nv-c-folha-bts">
          <button type="button" className="nv-v-sec toque" onClick={fechar}>Cancelar</button>
          <button type="submit" className="nv-v-prim toque" disabled={!para}>Registrar o pedido</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

/** Foto em tela cheia: deslizar para os lados, setas do teclado, apagar e fechar (como no app de hoje, mais o endereço do carimbo). */
function FotoTela({ k, amb, i, ir, fechar }: { k: K; amb: string; i: number; ir: (i: number) => void; fechar: () => void }) {
  const a = k.c.d.ambientes.find((x) => x.id === amb)
  const fotos = a ? a.arquivos.filter((x) => !x.doc) : []
  const f = fotos[Math.min(i, fotos.length - 1)]
  const x0 = useRef<number | null>(null)
  useEsc(fechar)
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' && i > 0) ir(i - 1); if (e.key === 'ArrowRight' && i < fotos.length - 1) ir(i + 1) }
    addEventListener('keydown', t); return () => removeEventListener('keydown', t)
  }, [i, fotos.length])
  useEffect(() => { if (!f) fechar() }, [f])
  if (!a || !f) return null
  return createPortal(
    <div className="nv-c-tela" role="dialog" aria-modal="true" aria-label={`Foto ${i + 1} de ${fotos.length} em ${a.nome}`}
      onPointerDown={(e) => { x0.current = e.clientX }}
      onPointerUp={(e) => { if (x0.current == null) return; const d = e.clientX - x0.current; x0.current = null; if (d > 50 && i > 0) ir(i - 1); if (d < -50 && i < fotos.length - 1) ir(i + 1) }}>
      <header>
        <span className="nv-mono">{i + 1}/{fotos.length}</span>
        <b>{a.nome}</b>
        <button type="button" className="toque" onClick={() => { if (confirm('Apagar esta foto?')) { tocar(); k.c.apagarArquivo(a.id, f.id); if (i > 0) ir(i - 1) } }}><Ic n="lixo" t={18} />Apagar</button>
        <button type="button" className="toque" onClick={fechar} aria-label="Fechar"><Ic n="fechar" t={20} /></button>
      </header>
      <div className="nv-c-tela-foto">{k.c.url(f.id) ? <img src={k.c.url(f.id)} alt={`Foto de ${a.nome} com o carimbo`} /> : <span className="nv-gira" />}</div>
      <footer>
        <span>{new Date(f.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}{f.galeria ? ' · foto da galeria' : ''}</span>
        {f.endereco && <span>{f.endereco}</span>}
        {f.lat != null && f.lng != null && <span className="nv-mono">{f.lat.toFixed(5)}, {f.lng.toFixed(5)}</span>}
      </footer>
      {fotos.length > 1 && (
        <nav>
          <button type="button" className="toque" disabled={i === 0} onClick={() => ir(i - 1)} aria-label="Foto anterior"><Ic n="voltar" t={22} /></button>
          <button type="button" className="toque" disabled={i >= fotos.length - 1} onClick={() => ir(i + 1)} aria-label="Próxima foto"><Ic n="seta" t={22} /></button>
        </nav>
      )}
    </div>,
    document.body,
  )
}

function Avaliando({ texto, linha }: { texto: string; linha: Linha }) {
  return createPortal(
    <div className={'nv-c-ia nv-c-ia' + linha} role="status" aria-live="assertive">
      <div className="nv-c-ia-caixa">
        <span className="nv-c-ia-orbe" aria-hidden="true"><Ic n="brilho" t={28} /></span>
        <b>{texto}</b>
        <small>Nota simulada na prévia. Nada é enviado.</small>
      </div>
    </div>,
    document.body,
  )
}

// ---------------------------------------------------------------- a nota de cada ambiente (depois da IA)
function Nota({ linha, k, voltar }: { linha: Linha; k: K; voltar: () => void }) {
  const { c, m } = k
  const ambs = c.d.ambientes
  const conta = (s: Situacao) => ambs.filter((a) => a.ia?.situacao === s).length
  const resumo: [Situacao, number][] = [['Bom', conta('Bom')], ['Regular', conta('Regular')], ['Péssimo', conta('Péssimo')]]
  const chegada = c.d.chegada
  const seguir = () => { tocar(); k.aviso('O relatório e a nota final da visita são a etapa 4 do rascunho.') }
  const titulo = k.local.avulso ? `Ponto avulso · ${k.pasta.sigla}` : k.local.nome
  const cartao = (a: AmbienteC, i: number) => a.ia && (
    <li key={a.id} className={'nv-c-n ' + SIT[a.ia.situacao]} style={{ animationDelay: `${i * 70}ms` }}>
      <div className="nv-c-n-cab">
        {linha === 2 && <span className="nv-mono">{String(i + 1).padStart(2, '0')}</span>}
        <b>{a.nome}</b>
        <span className={'nv-c-sit ' + SIT[a.ia.situacao]}>{a.ia.situacao}</span>
      </div>
      <p>{a.ia.descricao}</p>
      <small className={linha === 2 ? 'nv-mono' : ''}>
        {a.ia.categoria ? `${a.ia.categoria} · ` : ''}{resumoAmb(a)}{linha === 2 ? ` · certeza ${Math.round(a.ia.certeza * 100)}%` : ''}
      </small>
    </li>
  )
  return (
    <main className={'nv-c-nota-tela nv-c-nota' + linha}>
      <header>
        <button type="button" className={(linha === 3 ? 'nv-c3-redondo' : 'nv-v-redondo') + ' toque'} onClick={voltar} aria-label="Voltar à coleta"><Ic n="voltar" /></button>
        <div>
          <p className={linha === 2 ? 'nv-mono' : ''}>{linha === 2 ? `IA · ${m.curto.toUpperCase()}` : 'Nota da IA'}</p>
          <h1>{titulo}</h1>
        </div>
      </header>
      {linha === 3
        ? <Bolha3>Ouvi os áudios, li o que foi escrito e olhei as fotos. Esta é a nota de cada {umBloco(m.blocos)}.</Bolha3>
        : (
          <div className="nv-c-n-resumo">
            {resumo.map(([s, n]) => <div key={s} className={SIT[s]}><b className={linha === 2 ? 'nv-mono' : ''}>{n}</b><span>{s}</span></div>)}
          </div>
        )}
      <ul className="nv-c-n-lista">{ambs.map(cartao)}</ul>
      {(chegada || c.respondidas > 0 || c.d.apoios.length > 0) && (
        <dl className="nv-c-n-extra">
          {chegada && <div><dt>Chegada</dt><dd>{hora(chegada.em)}{chegada.distancia_m != null ? ` · ${textoDistancia(chegada.distancia_m)}${chegada.fora ? ', fora do local' : ''}` : ''}</dd></div>}
          {c.perguntas.length > 0 && <div><dt>Conferência</dt><dd>{c.perguntas.map((p) => c.d.conferencia[p.id] ?? 'sem resposta').join(' · ')}</dd></div>}
          {c.d.apoios.length > 0 && <div><dt>Apoio</dt><dd>{c.d.apoios.map((a) => a.para).join(', ')}</dd></div>}
        </dl>
      )}
      <p className="nv-c-nota">A nota da IA é a que vale no relatório. Se você mandar mais coisa num ambiente, a nota dele é refeita. {c.previa ? 'Na prévia a nota é simulada.' : ''}</p>
      <div className="nv-c-n-bts">
        <button type="button" className="nv-v-prim toque" onClick={seguir}><Ic n="doc" t={20} />Seguir para o relatório</button>
        <button type="button" className="nv-v-sec toque" onClick={voltar}>Voltar à coleta</button>
      </div>
    </main>
  )
}

export type { NomeIcone }
