import type { ReactNode } from 'react'
import type { K } from './Coleta'
import { Assuntos, Ferramentas, Perguntas, Pôr, Sugestoes, resumo, useFabrica, type F } from './Fabrica'
import { Ic, type NomeIcone } from './icones'
import type { Linha } from './linha'
import { FERRAMENTAS } from './coleta'
import { Ajuda } from './AjudaNova'

/*
 * Vistoria em branco nas três propostas aprovadas (dono 11/12, 13:09).
 * Mesmas funções de antes (nome, assuntos, ferramentas, perguntas de Sim ou Não, começar), com a pele e a disposição de cada linha:
 *   1 Aurora  · quatro cartões numerados, barra fixa de vidro com o botão de começar
 *   2 Cockpit · placar ao vivo do que vai a campo, blocos de bancada e barra fixa
 *   3 Marca   · faixa da marca com os quatro passos marcados ao vivo, cartões brancos e o botão dourado
 */
const pad = (n: number) => String(n).padStart(2, '0')

export function FabricaNova({ linha, k }: { linha: Linha; k: K }) {
  const f = useFabrica(k)
  const local = k.local.avulso ? `Ponto avulso · ${k.pasta.sigla}` : k.local.nome
  if (linha === 2) return <FabCk k={k} f={f} local={local} />
  if (linha === 3) return <FabMc k={k} f={f} local={local} />
  return <FabAu k={k} f={f} local={local} />
}
type P = { k: K; f: F; local: string }

/** O que já está feito em cada passo, para marcar os passos e o placar. */
const feitos = (f: F) => [f.titulo.trim().length > 0, f.assuntos.length > 0, f.ferr.length > 0, f.perguntas.length > 0]

function Nome({ f, cls, dica = 'Ex.: Vistoria do bebedouro' }: { f: F; cls: string; dica?: string }) {
  return <input className={'fn-nome ' + cls} value={f.titulo} onChange={(e) => f.setTitulo(e.target.value)} placeholder={dica} aria-label="Nome da vistoria" maxLength={60} enterKeyHint="next" />
}

/** O corpo dos assuntos: campo de pôr, a lista em ordem e as sugestões da secretaria. */
function CorpoAssuntos({ f, dica = 'Ex.: Caixa d’água' }: { f: F; dica?: string }) {
  return (
    <>
      <Pôr rotulo="Pôr assunto" dica={dica} aoPor={f.pôr} classe="fn-por" />
      <Assuntos f={f} classe="fn-ass" />
      {f.sugestoes.length > 0 && <p className="fn-sug-t">{f.assuntos.length ? 'Mais sugestões' : 'Sugestões para começar'}</p>}
      <Sugestoes f={f} classe="fn-sug" />
    </>
  )
}

function CorpoPerguntas({ f }: { f: F }) {
  return (
    <>
      <Pôr rotulo="Pôr pergunta" dica="Ex.: O bebedouro tem filtro em dia?" aoPor={f.perguntar} classe="fn-por" max={120} />
      <Perguntas f={f} classe="fn-perg" />
    </>
  )
}

// ---------------------------------------------------------------- 1 Aurora
function CartaoAu({ n, titulo, extra, children }: { n: number; titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="au-ccard fn-parte" aria-labelledby={'fn-au-' + n}>
      <header><span className="fn-n nv-mono" aria-hidden="true">{n}</span><h2 id={'fn-au-' + n}>{titulo}</h2>{extra}</header>
      {children}
    </section>
  )
}

function FabAu({ k, f, local }: P) {
  return (
    <div className="au-c fn au-fb">
      <header className="au-ctopo">
        <button type="button" className="au-icbt toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="au-ctit"><span>Vistoria em branco<Ajuda chave="montar" /></span><h1>{local}</h1></div>
      </header>
      <p className="fn-lead">Monte do seu jeito o que vai olhar aqui. Vira relatório com nota da IA, como as outras.</p>
      <CartaoAu n={1} titulo="Nome da vistoria"><Nome f={f} cls="" /></CartaoAu>
      <CartaoAu n={2} titulo="Assuntos" extra={<span className={'fn-cont nv-mono' + (f.assuntos.length ? ' ok' : '')}>{f.assuntos.length}</span>}><CorpoAssuntos f={f} /></CartaoAu>
      <CartaoAu n={3} titulo="Ferramentas" extra={<span className="fn-cont nv-mono ok">{f.ferr.length}/{FERRAMENTAS.length}</span>}><Ferramentas f={f} classe="fn-ferr" /></CartaoAu>
      <CartaoAu n={4} titulo="Perguntas de Sim ou Não" extra={<small className="fn-op">opcional</small>}><CorpoPerguntas f={f} /></CartaoAu>
      <div className="au-n-barra fn-barra">
        <button type="button" className={'au-btn toque' + (f.pode ? '' : ' falta')} disabled={!f.pode} onClick={f.começar}>
          {resumo(f)}{f.pode && <span className="au-bola" aria-hidden="true"><Ic n="seta" t={20} /></span>}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 2 Cockpit
function BlocoCk({ n, titulo, extra, children }: { n: number; titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="fn-ck-bloco" aria-labelledby={'fn-ck-' + n}>
      <header><span className="ck-lbl" id={'fn-ck-' + n}>{pad(n)} · {titulo}</span>{extra}</header>
      {children}
    </section>
  )
}

function FabCk({ k, f, local }: P) {
  const placar: [string, string, boolean][] = [
    ['ASSUNTOS', pad(f.assuntos.length), f.assuntos.length > 0],
    ['FERRAMENTAS', `${pad(f.ferr.length)}/${pad(FERRAMENTAS.length)}`, true],
    ['PERGUNTAS', pad(f.perguntas.length), f.perguntas.length > 0],
  ]
  return (
    <div className="ck-c fn ck-fb">
      <div className="ck-grade" aria-hidden="true" />
      <header className="ck-ctopo">
        <button type="button" className="ck-icbt toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="ck-ctit"><p className="ck-hud">MONTAGEM · EM BRANCO<Ajuda chave="montar" /></p><h1>{local}</h1></div>
      </header>
      <dl className="fn-ck-placar" aria-label="O que vai a campo">
        {placar.map(([t, v, on]) => <div key={t} className={on ? 'on' : ''}><dt className="ck-lbl">{t}</dt><dd className="nv-mono" key={v}>{v}</dd></div>)}
      </dl>
      <BlocoCk n={1} titulo="NOME"><Nome f={f} cls="" dica="Nome da vistoria" /></BlocoCk>
      <BlocoCk n={2} titulo="ASSUNTOS"><CorpoAssuntos f={f} dica="Novo assunto" /></BlocoCk>
      <BlocoCk n={3} titulo="MÓDULOS DE CAPTURA"><Ferramentas f={f} classe="fn-ferr" /></BlocoCk>
      <BlocoCk n={4} titulo="PERGUNTAS · SIM / NÃO" extra={<span className="ck-lbl fn-op">OPCIONAL</span>}><CorpoPerguntas f={f} /></BlocoCk>
      <div className="ck-n-barra fn-barra">
        <button type="button" className={'ck-bt toque' + (f.pode ? '' : ' falta')} disabled={!f.pode} onClick={f.começar}>
          {resumo(f)}{f.pode && <Ic n="seta" t={20} />}
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 3 Marca
const PASSOS: [string, NomeIcone][] = [['Nome', 'lapis'], ['Assuntos', 'lista'], ['Ferramentas', 'camera'], ['Perguntas', 'conferencia']]

function CartaoMc({ n, titulo, sub, extra, children }: { n: number; titulo: string; sub: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="mc-ccard fn-parte" aria-labelledby={'fn-mc-' + n}>
      <header>
        <span className="mc-cic" aria-hidden="true"><Ic n={PASSOS[n - 1][1]} t={22} /></span>
        <div><small>Passo {n} de 4</small><h2 id={'fn-mc-' + n}>{titulo}</h2></div>
        {extra}
      </header>
      <p className="fn-sub">{sub}</p>
      {children}
    </section>
  )
}

function FabMc({ k, f, local }: P) {
  const ok = feitos(f)
  return (
    <div className="mc-c fn mc-fb">
      <div className="mc-chero" aria-hidden="true" />
      <header className="mc-ctopo">
        <button type="button" className="mc-ib toque" onClick={k.sair} aria-label="Sair. O rascunho fica salvo neste aparelho"><Ic n="voltar" /></button>
        <div className="mc-ctit"><span>Vistoria em branco</span><h1>{local}</h1></div>
      </header>
      <div className="fn-mc-heroi">
        <h2>Monte a sua vistoria<Ajuda chave="montar" /></h2>
        <p>Quatro passos. No fim ela vira relatório com nota da IA, como as outras.</p>
        <ol className="fn-mc-passos" aria-label="Passos">
          {PASSOS.map(([t], i) => (
            <li key={t} className={ok[i] ? 'ok' : ''} aria-label={`${t}: ${ok[i] ? 'feito' : i === 3 ? 'opcional' : 'falta'}`}>
              <i aria-hidden="true">{ok[i] ? <Ic n="ok" t={14} w={3} /> : i + 1}</i><span>{t}</span>
            </li>
          ))}
        </ol>
      </div>
      <CartaoMc n={1} titulo="Que nome damos a ela?" sub="Sem nome, ela fica Vistoria em branco."><Nome f={f} cls="" /></CartaoMc>
      <CartaoMc n={2} titulo="O que você vai olhar?" sub="Cada assunto vira um bloco com fotos, fala e nota da IA."
        extra={f.assuntos.length > 0 ? <span className="fn-cont nv-mono ok">{f.assuntos.length}</span> : undefined}><CorpoAssuntos f={f} /></CartaoMc>
      <CartaoMc n={3} titulo="Com o que vai registrar?" sub="Deixe ligado só o que vai usar. Ao menos uma fica ligada."><Ferramentas f={f} classe="fn-ferr" /></CartaoMc>
      <CartaoMc n={4} titulo="Quer perguntas de Sim ou Não?" sub="Opcional. Elas entram na conferência, antes da nota."><CorpoPerguntas f={f} /></CartaoMc>
      <div className="mc-n-barra fn-barra">
        <button type="button" className={'mc-bt ouro toque' + (f.pode ? '' : ' falta')} disabled={!f.pode} onClick={f.começar}>
          <span>{resumo(f)}</span>{f.pode && <span className="mc-cir" aria-hidden="true"><Ic n="seta" t={20} w={2.4} /></span>}
        </button>
      </div>
    </div>
  )
}
