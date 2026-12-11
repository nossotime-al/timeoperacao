import { useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { FERRAMENTAS, TODAS, type Ferramenta } from './coleta'
import type { K } from './Coleta'
import { Ic, type NomeIcone } from './icones'
import { tocar, type Linha } from './linha'
import { itensDoModo } from './locais'
import { comTransicao } from './movimento'

/*
 * Vistoria em branco (dono 11/12): uma fábrica. O vistoriador dá o nome, cria os assuntos na hora,
 * liga as ferramentas que quer (câmera com carimbo, fala, texto, anexos) e, se quiser, as próprias perguntas de Sim ou Não.
 * Vale para toda secretaria e vira relatório como as outras. Três disposições:
 *   1 Claro · ficha em quatro partes numeradas, com o botão de começar sempre à vista
 *   2 Escuro · bancada: módulos que ligam e desligam e um contador ao vivo do que vai a campo
 *   3 Cor do cliente · conversa: uma pergunta de cada vez, com respostas rápidas
 */
const ICONE: Record<Ferramenta, NomeIcone> = { foto: 'camera', fala: 'microfone', texto: 'lapis', anexo: 'clipe' }
const GERAIS = ['Entrada / Fachada', 'Área externa', 'Sanitários', 'Cozinha / Copa', 'Depósito', 'Acessibilidade', 'Segurança e extintores']

function useFabrica(k: K) {
  const [titulo, setTitulo] = useState('')
  const [assuntos, setAssuntos] = useState<string[]>([])
  const [ferr, setFerr] = useState<Ferramenta[]>([...TODAS])
  const [perguntas, setPerguntas] = useState<string[]>([])
  const sugestoes = [...new Set([...itensDoModo('vistoria', k.pasta.sigla), ...GERAIS])].filter((s) => !assuntos.includes(s))
  const pode = assuntos.length > 0 && ferr.length > 0
  return {
    titulo, setTitulo, assuntos, ferr, perguntas, sugestoes, pode,
    pôr: (n: string) => { const t = n.trim().replace(/\s+/g, ' '); if (t.length < 2 || assuntos.includes(t)) return false; tocar(); setAssuntos((x) => [...x, t]); return true },
    tirar: (n: string) => { tocar(); setAssuntos((x) => x.filter((y) => y !== n)) },
    subir: (i: number) => { if (i < 1) return; tocar(); setAssuntos((x) => { const y = [...x]; [y[i - 1], y[i]] = [y[i], y[i - 1]]; return y }) },
    alternar: (f: Ferramenta) => { tocar(); setFerr((x) => (x.includes(f) ? (x.length > 1 ? x.filter((y) => y !== f) : x) : TODAS.filter((y) => y === f || x.includes(y)))) },
    perguntar: (t: string) => { const p = t.trim(); if (p.length < 4) return false; tocar(); setPerguntas((x) => [...x, p.endsWith('?') ? p : p + '?']); return true },
    tirarPergunta: (i: number) => { tocar(); setPerguntas((x) => x.filter((_, j) => j !== i)) },
    começar: () => {
      if (!pode) return
      tocar()
      comTransicao(() => k.c.montar({ titulo: titulo || 'Vistoria em branco', assuntos, ferramentas: ferr, perguntas }))
      scrollTo({ top: 0 })
    },
  }
}
type F = ReturnType<typeof useFabrica>

/** Campo de uma linha com botão de pôr; Enter também põe. */
function Pôr({ rotulo, dica, aoPor, classe, max = 60 }: { rotulo: string; dica: string; aoPor: (t: string) => boolean; classe: string; max?: number }) {
  const [t, setT] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const enviar = (e: FormEvent) => { e.preventDefault(); if (aoPor(t)) { setT(''); ref.current?.focus() } }
  return (
    <form className={classe} onSubmit={enviar}>
      <input ref={ref} value={t} onChange={(e) => setT(e.target.value)} placeholder={dica} aria-label={rotulo} maxLength={max} enterKeyHint="done" />
      <button type="submit" className="toque" disabled={t.trim().length < 2} aria-label={rotulo}><Ic n="somar" t={20} w={2.2} /></button>
    </form>
  )
}

function Ferramentas({ f, classe }: { f: F; classe: string }) {
  return (
    <div className={classe} role="group" aria-label="Ferramentas da coleta">
      {FERRAMENTAS.map((x) => {
        const on = f.ferr.includes(x.id)
        return (
          <button type="button" key={x.id} className="toque" aria-pressed={on} onClick={() => f.alternar(x.id)}
            aria-label={`${x.nome}: ${on ? 'ligada' : 'desligada'}${on && f.ferr.length === 1 ? ' (precisa ficar ao menos uma)' : ''}`}>
            <span className="nv-fb-ic"><Ic n={ICONE[x.id]} t={22} /></span>
            <span className="nv-fb-t"><b>{x.nome}</b><small>{x.desc}</small></span>
            <span className="nv-fb-chave" aria-hidden="true"><i /></span>
          </button>
        )
      })}
    </div>
  )
}

function Assuntos({ f, classe }: { f: F; classe: string }) {
  return (
    <ol className={classe}>
      {f.assuntos.map((a, i) => (
        <li key={a}>
          <span className="nv-mono">{String(i + 1).padStart(2, '0')}</span>
          <b>{a}</b>
          {i > 0 && <button type="button" className="toque" onClick={() => f.subir(i)} aria-label={`Subir ${a}`}><Ic n="baixo" t={16} /></button>}
          <button type="button" className="toque" onClick={() => f.tirar(a)} aria-label={`Tirar ${a}`}><Ic n="fechar" t={16} /></button>
        </li>
      ))}
    </ol>
  )
}

function Sugestoes({ f, classe, max = 8 }: { f: F; classe: string; max?: number }) {
  if (!f.sugestoes.length) return null
  return (
    <div className={classe} role="group" aria-label="Sugestões de assunto">
      {f.sugestoes.slice(0, max).map((s) => <button type="button" key={s} className="toque" onClick={() => f.pôr(s)}><Ic n="somar" t={14} w={2.2} />{s}</button>)}
    </div>
  )
}

function Perguntas({ f, classe }: { f: F; classe: string }) {
  if (!f.perguntas.length) return null
  return (
    <ul className={classe}>
      {f.perguntas.map((p, i) => (
        <li key={i}><span>{p}</span><small>Sim · Não · Não se aplica</small>
          <button type="button" className="toque" onClick={() => f.tirarPergunta(i)} aria-label={`Tirar a pergunta ${p}`}><Ic n="fechar" t={16} /></button>
        </li>
      ))}
    </ul>
  )
}

const resumo = (f: F) => {
  const n = f.assuntos.length
  return n ? `Começar com ${n} ${n === 1 ? 'assunto' : 'assuntos'}` : 'Crie ao menos 1 assunto'
}

export function Fabrica({ linha, k }: { linha: Linha; k: K }) {
  const f = useFabrica(k)
  const estilo = { '--m': k.m.cor } as CSSProperties
  const local = k.local.avulso ? `Ponto avulso · ${k.pasta.sigla}` : k.local.nome
  if (linha === 2) return <Fabrica2 k={k} f={f} local={local} estilo={estilo} />
  if (linha === 3) return <Fabrica3 k={k} f={f} local={local} estilo={estilo} />
  return <Fabrica1 k={k} f={f} local={local} estilo={estilo} />
}
type PF = { k: K; f: F; local: string; estilo: CSSProperties }

// ---------------------------------------------------------------- 1 Claro: ficha em quatro partes
function Parte({ n, titulo, extra, children }: { n: number; titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="nv-fb1-parte" aria-labelledby={'nv-fb1-' + n}>
      <header><span className="nv-mono">{n}</span><h2 id={'nv-fb1-' + n}>{titulo}</h2>{extra}</header>
      {children}
    </section>
  )
}
function Fabrica1({ k, f, local, estilo }: PF) {
  return (
    <div className="nv-fb nv-fb1" style={estilo}>
      <header className="nv-fb1-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div><p><span className="nv-v-ponto" />Vistoria em branco</p><h1>{local}</h1></div>
      </header>
      <p className="nv-fb1-lead">Monte do seu jeito o que vai olhar aqui. Vira relatório com nota da IA, como as outras.</p>
      <Parte n={1} titulo="Nome da vistoria">
        <input className="nv-fb1-nome" value={f.titulo} onChange={(e) => f.setTitulo(e.target.value)} placeholder="Ex.: Vistoria do bebedouro" aria-label="Nome da vistoria" maxLength={60} />
      </Parte>
      <Parte n={2} titulo="Assuntos" extra={<span className="nv-mono nv-fb1-conta">{f.assuntos.length}</span>}>
        <Assuntos f={f} classe="nv-fb-lista" />
        <Pôr rotulo="Criar assunto" dica={f.assuntos.length ? 'Outro assunto' : 'Ex.: Caixa d’água'} aoPor={f.pôr} classe="nv-fb-por" />
        <Sugestoes f={f} classe="nv-fb-sug" />
      </Parte>
      <Parte n={3} titulo="Ferramentas" extra={<span className="nv-mono nv-fb1-conta">{f.ferr.length}/4</span>}>
        <Ferramentas f={f} classe="nv-fb-ferr" />
      </Parte>
      <Parte n={4} titulo="Perguntas de Sim ou Não" extra={<small className="nv-fb1-op">opcional</small>}>
        <Perguntas f={f} classe="nv-fb-perg" />
        <Pôr rotulo="Criar pergunta" dica="Ex.: O bebedouro tem filtro em dia?" aoPor={f.perguntar} classe="nv-fb-por" max={120} />
      </Parte>
      <div className="nv-fb1-pe">
        <button type="button" className="nv-v-prim toque" disabled={!f.pode} onClick={f.começar}><Ic n="ok" t={18} w={2.4} />{resumo(f)}</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 2 Escuro: bancada de módulos
function Fabrica2({ k, f, local, estilo }: PF) {
  return (
    <div className="nv-fb nv-fb2" style={estilo}>
      <header className="nv-c2-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="nv-c2-tit"><p className="nv-mono">{k.pasta.sigla} · EM BRANCO</p><h1>{local}</h1></div>
      </header>
      <dl className="nv-fb2-placar nv-mono" aria-label="O que vai a campo">
        <div><dt>Assuntos</dt><dd>{String(f.assuntos.length).padStart(2, '0')}</dd></div>
        <div><dt>Ferramentas</dt><dd>{String(f.ferr.length).padStart(2, '0')}</dd></div>
        <div><dt>Perguntas</dt><dd>{String(f.perguntas.length).padStart(2, '0')}</dd></div>
      </dl>
      <div className="nv-fb2-grade">
        <section className="nv-fb2-bloco" aria-labelledby="nv-fb2-a">
          <h2 id="nv-fb2-a" className="nv-mono">ASSUNTOS</h2>
          <input className="nv-fb2-nome" value={f.titulo} onChange={(e) => f.setTitulo(e.target.value)} placeholder="Nome da vistoria" aria-label="Nome da vistoria" maxLength={60} />
          <Assuntos f={f} classe="nv-fb-lista" />
          <Pôr rotulo="Criar assunto" dica="Novo assunto" aoPor={f.pôr} classe="nv-fb-por" />
          <Sugestoes f={f} classe="nv-fb-sug" max={6} />
        </section>
        <section className="nv-fb2-bloco" aria-labelledby="nv-fb2-f">
          <h2 id="nv-fb2-f" className="nv-mono">MÓDULOS DE CAPTURA</h2>
          <Ferramentas f={f} classe="nv-fb-ferr nv-fb2-mod" />
          <h2 className="nv-mono nv-fb2-sub">PERGUNTAS · SIM / NÃO</h2>
          <Perguntas f={f} classe="nv-fb-perg" />
          <Pôr rotulo="Criar pergunta" dica="Escreva a pergunta" aoPor={f.perguntar} classe="nv-fb-por" max={120} />
        </section>
      </div>
      <div className="nv-c2-controle">
        <p className="nv-c2-dica">{f.pode ? 'Tudo pronto para ir a campo' : 'Crie ao menos 1 assunto para começar'}</p>
        <button type="button" className="nv-c2-avaliar nv-fb2-ir toque" disabled={!f.pode} onClick={f.começar}><Ic n="seta" t={18} />{resumo(f)}</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 3 Cor do cliente: conversa, uma pergunta de cada vez
function Fabrica3({ k, f, local, estilo }: PF) {
  const [passo, setPasso] = useState(0)
  const avançar = (n: number) => { tocar(); comTransicao(() => setPasso(n)) }
  const App = ({ children }: { children: ReactNode }) => (
    <div className="nv-c3-app"><span className="nv-c3-av" aria-hidden="true"><Ic n="brilho" t={14} /></span><div><p>{children}</p></div></div>
  )
  return (
    <div className="nv-fb nv-fb3" style={estilo}>
      <header className="nv-c3-topo">
        <div className="nv-c3-topo-l1">
          <button type="button" className="nv-c3-redondo toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
          <div className="nv-c3-tit"><b>{local}</b><small>Vistoria em branco</small></div>
        </div>
        <div className="nv-fb3-passos" aria-label={`Passo ${passo + 1} de 4`}>{[0, 1, 2, 3].map((i) => <i key={i} className={i <= passo ? 'on' : ''} />)}</div>
      </header>
      <main className="nv-c3-conversa" aria-live="polite">
        <App>Vamos montar esta vistoria. Que nome damos a ela?</App>
        {passo === 0 ? (
          <div className="nv-fb3-resp">
            <input autoFocus value={f.titulo} onChange={(e) => f.setTitulo(e.target.value)} placeholder="Ex.: Vistoria do bebedouro" aria-label="Nome da vistoria" maxLength={60}
              onKeyDown={(e) => { if (e.key === 'Enter') avançar(1) }} />
            <div className="nv-c3-rapidas"><button type="button" className="toque" onClick={() => avançar(1)}>{f.titulo.trim() ? 'Pronto' : 'Pular, fica "Vistoria em branco"'}</button></div>
          </div>
        ) : <button type="button" className="nv-c3-eu nv-fb3-eu toque" onClick={() => avançar(0)}><p>{f.titulo.trim() || 'Vistoria em branco'}</p></button>}

        {passo >= 1 && <App>O que você vai olhar aqui? Crie os assuntos, um por vez.</App>}
        {passo >= 1 && f.assuntos.length > 0 && <div className="nv-c3-eu nv-fb3-eu"><Assuntos f={f} classe="nv-fb-lista nv-fb3-lista" /></div>}
        {passo === 1 && (
          <div className="nv-fb3-resp">
            <Pôr rotulo="Criar assunto" dica="Ex.: Caixa d’água" aoPor={f.pôr} classe="nv-fb-por" />
            <Sugestoes f={f} classe="nv-fb-sug" max={6} />
            {f.assuntos.length > 0 && <div className="nv-c3-rapidas"><button type="button" className="toque" onClick={() => avançar(2)}>Pronto, {f.assuntos.length === 1 ? '1 assunto' : `${f.assuntos.length} assuntos`}</button></div>}
          </div>
        )}
        {passo > 1 && <div className="nv-c3-rapidas nv-fb3-mudar"><button type="button" className="toque" onClick={() => avançar(1)}>Mudar os assuntos</button></div>}

        {passo >= 2 && <App>Com o que você vai registrar? Ligue só o que precisa.</App>}
        {passo === 2 && (
          <div className="nv-fb3-resp">
            <Ferramentas f={f} classe="nv-fb-ferr nv-fb3-ferr" />
            <div className="nv-c3-rapidas"><button type="button" className="toque" onClick={() => avançar(3)}>Pronto</button></div>
          </div>
        )}
        {passo > 2 && <button type="button" className="nv-c3-eu nv-fb3-eu toque" onClick={() => avançar(2)}><p>{FERRAMENTAS.filter((x) => f.ferr.includes(x.id)).map((x) => x.nome).join(', ')}</p></button>}

        {passo >= 3 && <App>Quer perguntas de Sim ou Não para conferir no fim? É opcional.</App>}
        {passo === 3 && (
          <div className="nv-fb3-resp">
            <Perguntas f={f} classe="nv-fb-perg" />
            <Pôr rotulo="Criar pergunta" dica="Ex.: O bebedouro tem filtro em dia?" aoPor={f.perguntar} classe="nv-fb-por" max={120} />
          </div>
        )}
      </main>
      <footer className="nv-c3-compor fim">
        <button type="button" className="nv-c3-avaliar nv-v-prim toque" disabled={!f.pode || passo < 3} onClick={f.começar}>
          {passo < 3 ? `Passo ${passo + 1} de 4` : resumo(f)}
        </button>
      </footer>
    </div>
  )
}
