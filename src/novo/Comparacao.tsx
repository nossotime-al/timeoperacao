import { useMemo, useState } from 'react'
import type { Situacao } from '../lib/modelo'
import type { K } from './Coleta'
import { SIT } from './Coleta'
import { Toque } from './Clicavel'
import { Ic } from './icones'
import { chaveItem, comparar, diaBR, emOrdem, type Comparacao, type ItemComparado, type Mudanca } from './comparar'
import { tocar } from './linha'

/*
 * Sugestão 30 (dono, 15/12, desenho B "Antes e agora"): na nota do time, um cartão com o índice da visita anterior e o de agora,
 * só os itens que mudaram (o que piorou primeiro) e o que ficou igual recolhido. Cores de cada linha pelas variáveis do notarel.css.
 * Tudo é tocável: cada item leva a ele na lista; a data abre o detalhe da visita anterior.
 */

export function useComparacao(k: K): Comparacao | null {
  const { d } = k.c
  return useMemo(() => (d.anterior ? comparar(d, k.c.perguntas, d.anterior) : null), [d, k.c.perguntas])
}

const CLS: Record<Mudanca, string> = { melhorou: 'cv-mel', piorou: 'cv-pio', igual: 'cv-igu', novo: 'cv-nov' }
const um = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`

/** Leva ao item na lista da nota (a mesma lista de sempre), com o foco nele. */
export function irAoItem(nome: string) {
  const li = document.querySelector<HTMLElement>(`.rn-lista > li[data-cv="${CSS.escape(chaveItem(nome))}"]`)
  if (!li) return
  li.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  li.focus({ preventScroll: true })
  li.classList.remove('cv-pisca'); void li.offsetWidth; li.classList.add('cv-pisca')
}
const irPrimeiro = (c: Comparacao, m: Mudanca) => { const x = emOrdem(c).find((i) => i.mudanca === m); if (x) irAoItem(x.nome) }

function Seta({ m, t = 14 }: { m: Mudanca; t?: number }) {
  if (m === 'melhorou') return <Ic n="subir" t={t} w={2.4} />
  if (m === 'piorou') return <Ic n="descer" t={t} w={2.4} />
  if (m === 'novo') return <Ic n="mais" t={t} w={2.4} />
  return <span className="cv-traco" aria-hidden="true" />
}

/** O que foi a visita anterior: abre embaixo de onde foi tocado. */
function Anterior({ c, aberto }: { c: Comparacao; aberto: boolean }) {
  const a = c.anterior
  if (!aberto) return null
  return (
    <div className="cv-ant" role="region" aria-label="Visita anterior">
      <dl>
        <div><dt>Visita anterior</dt><dd>{diaBR(a.dia)}</dd></div>
        <div><dt>Feita por</dt><dd>{a.por}</dd></div>
        <div><dt>Índice</dt><dd className="nv-mono">{c.pontosAntes}<span>/100</span></dd></div>
        <div><dt>Itens avaliados</dt><dd className="nv-mono">{a.itens.length}</dd></div>
      </dl>
      {c.saiu.length > 0 && <p>Não foram vistos agora: {c.saiu.map((x) => x.nome).join(', ')}.</p>}
      <p className="cv-ant-letra">A comparação vem do relatório dessa visita e vai igual no PDF.</p>
    </div>
  )
}

/** Contas tocáveis: cada uma leva ao primeiro item daquele tipo. */
function Contas({ c }: { c: Comparacao }) {
  const it: [Mudanca, number, string][] = [['piorou', c.piorou, um(c.piorou, 'piorou', 'pioraram')], ['melhorou', c.melhorou, um(c.melhorou, 'melhorou', 'melhoraram')], ['igual', c.igual, um(c.igual, 'igual', 'iguais')], ['novo', c.novos, um(c.novos, 'novo', 'novos')]]
  return (
    <ul className="cv-contas" aria-label="Mudanças desde a visita anterior">
      {it.filter(([, n]) => n > 0).map(([m, , t]) => (
        <li key={m} className={CLS[m]}><Toque rotulo={`${t}. Ver na lista`} ir={() => irPrimeiro(c, m)}><Seta m={m} t={13} />{t}</Toque></li>
      ))}
    </ul>
  )
}

function CartaoB({ c }: { c: Comparacao }) {
  const [aberto, setAberto] = useState(false)
  const [iguais, setIguais] = useState(false)
  const lista = emOrdem(c)
  const mudou = lista.filter((x) => x.mudanca !== 'igual')
  const fic = lista.filter((x) => x.mudanca === 'igual')
  const delta = c.pontosAgora - c.pontosAntes
  const tom: Mudanca = delta < 0 ? 'melhorou' : delta > 0 ? 'piorou' : 'igual'
  const conf = c.conferencia.filter((x) => x.mudanca === 'melhorou' || x.mudanca === 'piorou')
  return (
    <section className={'cv cv-b ' + CLS[tom]} aria-label="Antes e agora">
      <header className="cv-b-cab">
        <small>Antes e agora</small>
        <Toque className="cv-b-dia" rotulo={`Visita anterior em ${diaBR(c.anterior.dia)}. Ver detalhes`} ir={() => setAberto(!aberto)}>{diaBR(c.anterior.dia)}<Ic n="baixo" t={14} /></Toque>
      </header>
      <Anterior c={c} aberto={aberto} />
      <div className="cv-b-ind" role="img" aria-label={`Índice: era ${c.pontosAntes}, agora ${c.pontosAgora}. ${tom === 'igual' ? 'Igual' : tom === 'melhorou' ? 'Melhorou' : 'Piorou'}`}>
        <span className="cv-b-n antes nv-mono">{c.pontosAntes}</span>
        <span className="cv-b-fio" aria-hidden="true"><i /></span>
        <span className="cv-b-n nv-mono">{c.pontosAgora}</span>
        <span className="cv-b-delta"><Seta m={tom} t={15} />{tom === 'igual' ? 'igual' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} no índice`}</span>
      </div>
      <Contas c={c} />
      {mudou.length > 0 && (
        <ul className="cv-b-lista">
          {mudou.map((x) => <LinhaB key={x.nome} x={x} />)}
        </ul>
      )}
      {conf.length > 0 && (
        <ul className="cv-b-lista cv-b-conf" aria-label="Conferência que mudou">
          {conf.map((x) => <li key={x.id} className={CLS[x.mudanca!]}><span className="cv-b-nome">{x.t}</span><span className="cv-b-par"><em>{x.antes}</em><Ic n="direita" t={13} w={2.2} /><b>{x.agora}</b></span></li>)}
        </ul>
      )}
      {fic.length > 0 && (
        <>
          <button type="button" className="cv-b-mais toque" aria-expanded={iguais} onClick={() => { tocar(); setIguais(!iguais) }}>
            {iguais ? 'Esconder' : 'Mostrar'} {um(fic.length, 'item que ficou igual', 'itens que ficaram iguais')}<Ic n="baixo" t={15} />
          </button>
          {iguais && <ul className="cv-b-lista cv-b-iguais">{fic.map((x) => <LinhaB key={x.nome} x={x} />)}</ul>}
        </>
      )}
    </section>
  )
}
function LinhaB({ x }: { x: ItemComparado }) {
  return (
    <li className={CLS[x.mudanca]}>
      <button type="button" className="cv-b-it" onClick={() => { tocar(); irAoItem(x.nome) }} aria-label={`${x.nome}: ${x.antes ? `era ${x.antes}, agora ${x.agora}` : `novo, ${x.agora}`}. Ver na lista`}>
        <span className="cv-b-sinal" aria-hidden="true"><Seta m={x.mudanca} t={14} /></span>
        <span className="cv-b-nome">{x.nome}</span>
        <span className="cv-b-par">{x.antes ? <Pilula s={x.antes} apagada /> : <em>novo</em>}<Ic n="direita" t={13} w={2.2} /><Pilula s={x.agora} /></span>
      </button>
    </li>
  )
}
const Pilula = ({ s, apagada }: { s: Situacao; apagada?: boolean }) => <span className={'cv-pil ' + SIT[s] + (apagada ? ' ap' : '')}>{s}</span>

/** O bloco da comparação na nota, logo abaixo do resultado. Sem visita anterior concluída, não aparece nada. */
export function ComparacaoNota({ k }: { k: K }) {
  const c = useComparacao(k)
  if (!c) return null
  return <CartaoB c={c} />
}
