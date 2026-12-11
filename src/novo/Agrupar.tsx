import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react'
import { Ic, type NomeIcone } from './icones'
import { tocar } from './linha'
import { modoDe, type ModoId } from './locais'
import { curtoDe, haQuanto, type Pasta } from './operacao'
import type { Visto } from './painel'
import { Nota, SIT, plural } from './Painel'

/*
 * Vistorias prontas por secretaria, assunto e unidade (dono 11/12: "tem que ter por secretaria, assunto, unidades e assim por diante").
 * Secretaria = a pasta; assunto = o tipo de visita (os ASSUNTOS do escopo do dono: vistoria, obra, auditoria, urgente, sanitária,
 * roteiros); unidade = o local. Na unidade, as visitas dela no desenho de cada linha (a mesma lista por data de antes).
 * Tudo é LIDO e sai de k.hist (a mesma busca e o mesmo filtro de nota): nada novo vem do banco.
 * "Por data" continua lá, a um toque, e a escolha fica guardada neste aparelho.
 */

export type Ver = 'grupos' | 'data'
const CHAVE_VER = 'nv-vist-ver'
const lerVer = (): Ver => { try { return localStorage.getItem(CHAVE_VER) === 'data' ? 'data' : 'grupos' } catch { return 'grupos' } }

/** Como ver as vistorias prontas: agrupadas ou por data (fica guardado no aparelho). */
export function useVer() {
  const [ver, setVer] = useState<Ver>(lerVer)
  const mudar = (v: Ver) => { if (v === ver) return; tocar(); setVer(v); try { localStorage.setItem(CHAVE_VER, v) } catch { /* modo privado */ } }
  return { ver, mudar }
}

/** Interruptor Por secretaria · Por data, com o indicador que desliza. */
export function TrocaVer({ ver, mudar, soAssunto, cls }: { ver: Ver; mudar: (v: Ver) => void; soAssunto: boolean; cls: string }) {
  const op: [Ver, string, NomeIcone][] = [['grupos', soAssunto ? 'Por assunto' : 'Por secretaria', 'pasta'], ['data', 'Por data', 'calendario']]
  const i = ver === 'grupos' ? 0 : 1
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - i
    mudar(op[n][0])
    requestAnimationFrame(() => (e.currentTarget.parentElement?.querySelectorAll('button')[n] as HTMLButtonElement | undefined)?.focus())
  }
  return (
    <div className={'nv-ag-troca ' + cls + '-agtroca'} role="radiogroup" aria-label="Como ver as vistorias" style={{ '--i': i } as CSSProperties}>
      <i className="nv-ag-troca-luz" aria-hidden="true" />
      {op.map(([v, t, ic]) => (
        <button key={v} type="button" role="radio" aria-checked={ver === v} tabIndex={ver === v ? 0 : -1} className={ver === v ? 'on' : ''} onClick={() => mudar(v)} onKeyDown={tecla}>
          <Ic n={ic} t={17} w={2} />{t}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- os grupos
type Nivel = 'sec' | 'ass' | 'uni' | 'vis'
type Caminho = { sec?: string; ass?: ModoId; uni?: string }
type Grupo = { chave: string; titulo: string; sub: string; ic: NomeIcone; cor: string; vs: Visto[]; regiao?: string }
const unidadeDe = (v: Visto) => v.orgao + '|' + v.local.id
const conta = (vs: Visto[]) => ({ boa: vs.filter((v) => v.nivel === 'Boa').length, reg: vs.filter((v) => v.nivel === 'Regular').length, pess: vs.filter((v) => v.nivel === 'Péssima').length })
const nUnidades = (vs: Visto[]) => new Set(vs.map(unidadeDe)).size
const alfa = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' })

function secretarias(vs: Visto[], pastas: Pasta[]): Grupo[] {
  const ordem = new Map(pastas.map((p, i) => [p.orgao, i]))
  const g = new Map<string, Visto[]>()
  for (const v of vs) g.set(v.orgao, [...(g.get(v.orgao) ?? []), v])
  return [...g.entries()].sort((a, b) => (ordem.get(a[0]) ?? 99) - (ordem.get(b[0]) ?? 99)).map(([o, xs]) => {
    const p = pastas.find((x) => x.orgao === o)
    const assuntos = new Set(xs.map((v) => v.modo)).size
    return {
      chave: o, titulo: p ? curtoDe(p.nome) : xs[0].sigla, ic: p?.icone ?? 'pasta', cor: p?.cor ?? '#475467', vs: xs,
      sub: [p?.sigla ?? xs[0].sigla, plural(assuntos, 'assunto', 'assuntos'), plural(nUnidades(xs), 'unidade', 'unidades')].join(' · '),
    }
  })
}
function assuntos(vs: Visto[]): Grupo[] {
  const g = new Map<ModoId, Visto[]>()
  for (const v of vs) g.set(v.modo, [...(g.get(v.modo) ?? []), v])
  return [...g.entries()].sort((a, b) => b[1].length - a[1].length || alfa(modoDe(a[0]).nome, modoDe(b[0]).nome)).map(([m, xs]) => {
    const md = modoDe(m)
    return { chave: m, titulo: md.nome, ic: md.icone, cor: md.cor, vs: xs, sub: plural(nUnidades(xs), 'unidade', 'unidades') }
  })
}
function unidades(vs: Visto[]): Grupo[] {
  const g = new Map<string, Visto[]>()
  for (const v of vs) g.set(unidadeDe(v), [...(g.get(unidadeDe(v)) ?? []), v])
  return [...g.entries()].map(([k, xs]) => {
    const ult = xs.slice().sort((a, b) => b.data.localeCompare(a.data))
    return { chave: k, titulo: ult[0].local.nome, ic: 'pin' as NomeIcone, cor: '', vs: ult, regiao: ult[0].local.regiao || '', sub: `${plural(xs.length, 'vistoria', 'vistorias')} · última ${haQuanto(ult[0].data)}` }
  }).sort((a, b) => alfa(a.regiao ?? '', b.regiao ?? '') || alfa(a.titulo, b.titulo))
}

/** Faixa das notas do grupo (boas, regulares, péssimas), proporcional. */
function Faixa({ vs }: { vs: Visto[] }) {
  const c = conta(vs)
  return (
    <span className="nv-ag-faixa" aria-hidden="true">
      {c.boa > 0 && <i className="bom" style={{ flex: c.boa }} />}{c.reg > 0 && <i className="regular" style={{ flex: c.reg }} />}{c.pess > 0 && <i className="pessimo" style={{ flex: c.pess }} />}
    </span>
  )
}
const falaNotas = (vs: Visto[]) => { const c = conta(vs); return [c.boa && `${c.boa} boa${c.boa > 1 ? 's' : ''}`, c.reg && `${c.reg} regular${c.reg > 1 ? 'es' : ''}`, c.pess && `${c.pess} péssima${c.pess > 1 ? 's' : ''}`].filter(Boolean).join(', ') }

type Props = {
  vs: Visto[]; pastas: Pasta[]; cls: string
  /** dentro da pasta (ou com uma secretaria só): começa no assunto */
  soAssunto: boolean
  /** a lista por data no desenho da linha, para as visitas da unidade escolhida */
  lista: (vs: Visto[]) => ReactNode
  /** o voltar do celular sobe um nível antes de sair */
  subir?: MutableRefObject<(() => boolean) | null>
  vazio: ReactNode
}

/** Secretaria › assunto › unidade › visitas, com a trilha para voltar a qualquer nível. */
export function Agrupado({ vs, pastas, cls, soAssunto, lista, subir, vazio }: Props) {
  const [c, setC] = useState<Caminho>({})
  const [dir, setDir] = useState<'desce' | 'sobe'>('desce')
  const corpo = useRef<HTMLDivElement>(null)
  const mexeu = useRef(false)
  const sec = soAssunto ? (c.sec ?? vs[0]?.orgao) : c.sec
  const nivel: Nivel = !soAssunto && !c.sec ? 'sec' : !c.ass ? 'ass' : !c.uni ? 'uni' : 'vis'

  const daSec = useMemo(() => (sec ? vs.filter((v) => v.orgao === sec) : vs), [vs, sec])
  const doAss = useMemo(() => (c.ass ? daSec.filter((v) => v.modo === c.ass) : daSec), [daSec, c.ass])
  const daUni = useMemo(() => (c.uni ? doAss.filter((v) => unidadeDe(v) === c.uni) : doAss), [doAss, c.uni])
  const grupos = useMemo(() => (nivel === 'sec' ? secretarias(vs, pastas) : nivel === 'ass' ? assuntos(daSec) : nivel === 'uni' ? unidades(doAss) : []), [nivel, vs, pastas, daSec, doAss])

  const pasta = pastas.find((p) => p.orgao === sec)
  const trilha: { t: string; ir: Caminho; ic?: NomeIcone }[] = []
  if (!soAssunto) trilha.push({ t: 'Secretarias', ir: {}, ic: 'grade' })
  if (sec) trilha.push({ t: pasta ? (soAssunto ? curtoDe(pasta.nome) : pasta.sigla) : (vs.find((v) => v.orgao === sec)?.sigla ?? ''), ir: soAssunto ? {} : { sec }, ic: soAssunto ? (pasta?.icone ?? 'pasta') : undefined })
  if (c.ass) trilha.push({ t: modoDe(c.ass).curto, ir: { sec: c.sec, ass: c.ass } })
  if (c.uni) trilha.push({ t: daUni[0]?.local.nome ?? doAss.find((v) => unidadeDe(v) === c.uni)?.local.nome ?? 'Unidade', ir: c })

  const ir = (n: Caminho, d: 'desce' | 'sobe') => { tocar(); mexeu.current = true; setDir(d); setC(n) }
  const abrir = (g: Grupo) => ir(nivel === 'sec' ? { sec: g.chave } : nivel === 'ass' ? { sec: c.sec, ass: g.chave as ModoId } : { ...c, uni: g.chave }, 'desce')
  const acima = (): Caminho | null => (c.uni ? { sec: c.sec, ass: c.ass } : c.ass ? { sec: c.sec } : !soAssunto && c.sec ? {} : null)

  // o voltar do celular sobe um nível; no topo, deixa sair
  useEffect(() => {
    if (!subir) return
    subir.current = () => { const n = acima(); if (!n) return false; ir(n, 'sobe'); return true }
    return () => { subir.current = null }
  })
  // a busca ou a nota tirou tudo deste nível: sobe até onde ainda há visitas
  useEffect(() => {
    if (c.uni && !daUni.length && doAss.length) setC({ sec: c.sec, ass: c.ass })
    else if (c.ass && !doAss.length && daSec.length) setC({ sec: c.sec })
    else if (!soAssunto && c.sec && !daSec.length && vs.length) setC({})
  }, [vs])
  // foco no novo nível (leitor de tela e teclado) e de volta ao topo da lista
  useLayoutEffect(() => {
    if (!mexeu.current) return
    mexeu.current = false
    const el = corpo.current
    if (!el) return
    el.focus({ preventScroll: true })
    const r = el.getBoundingClientRect()
    if (r.top < 0 || r.top > innerHeight * 0.6) scrollTo({ top: scrollY + r.top - 96, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [c])

  const rotulo = nivel === 'sec' ? 'Secretarias' : nivel === 'ass' ? `Assuntos${pasta ? ' da ' + curtoDe(pasta.nome) : ''}` : nivel === 'uni' ? `Unidades em ${modoDe(c.ass!).nome}` : `Vistorias de ${trilha[trilha.length - 1]?.t}`
  return (
    <div className={'nv-ag ' + cls + '-ag'}>
      {trilha.length > 1 && (
        <nav className="nv-ag-trilha" aria-label="Onde você está">
          <button type="button" className="nv-ag-volta toque" aria-label="Voltar um nível" onClick={() => { const n = acima(); if (n) ir(n, 'sobe') }}><Ic n="esquerda" t={18} w={2.2} /></button>
          <ol>
            {trilha.map((p, i) => {
              const ult = i === trilha.length - 1
              return (
                <li key={i}>
                  {ult
                    ? <span aria-current="location">{p.ic && <Ic n={p.ic} t={14} w={2.2} />}{p.t}</span>
                    : <button type="button" className="toque" onClick={() => ir(p.ir, 'sobe')}>{p.ic && <Ic n={p.ic} t={14} w={2.2} />}{p.t}</button>}
                </li>
              )
            })}
          </ol>
        </nav>
      )}
      <div ref={corpo} tabIndex={-1} className={'nv-ag-corpo ' + dir} key={nivel + (c.sec ?? '') + (c.ass ?? '') + (c.uni ?? '')} aria-label={rotulo}>
        {nivel === 'vis'
          ? (daUni.length ? <>{daUni[0] && <Cabeca v={daUni[0]} vs={daUni} />}{lista(daUni)}</> : vazio)
          : !grupos.length ? vazio
          : nivel === 'uni' ? <Unidades gs={grupos} abrir={abrir} />
          : <ul className="nv-ag-lista">
            {grupos.map((g, i) => <li key={g.chave} style={{ '--d': `${Math.min(i, 10) * 35}ms` } as CSSProperties}><Cartao g={g} abrir={abrir} nivel={nivel} /></li>)}
          </ul>}
      </div>
    </div>
  )
}

function Cartao({ g, abrir, nivel }: { g: Grupo; abrir: (g: Grupo) => void; nivel: Nivel }) {
  const n = g.vs.length
  return (
    <button type="button" className="nv-ag-item toque" style={{ '--c': g.cor } as CSSProperties} onClick={() => abrir(g)}
      aria-label={`${g.titulo}: ${plural(n, 'vistoria', 'vistorias')}, ${g.sub}. ${falaNotas(g.vs)}. Abrir ${nivel === 'sec' ? 'os assuntos' : 'as unidades'}`}>
      <span className="nv-ag-ic"><Ic n={g.ic} t={22} w={1.9} /></span>
      <span className="nv-cresce">
        <b>{g.titulo}</b>
        <small>{g.sub}</small>
        <Faixa vs={g.vs} />
      </span>
      <span className="nv-ag-n"><b>{n}</b><small>{n === 1 ? 'vistoria' : 'vistorias'}</small></span>
      <span className="nv-ag-seta"><Ic n="direita" t={18} w={2.2} /></span>
    </button>
  )
}

/** Unidades em ordem alfabética, separadas pela região quando há mais de uma. */
function Unidades({ gs, abrir }: { gs: Grupo[]; abrir: (g: Grupo) => void }) {
  const regioes = [...new Set(gs.map((g) => g.regiao ?? ''))]
  const partes: [string, Grupo[]][] = regioes.length > 1 ? regioes.map((r) => [r || 'Sem região', gs.filter((g) => (g.regiao ?? '') === r)]) : [['', gs]]
  let i = 0
  return (
    <>
      {partes.map(([r, lista]) => (
        <section key={r || 'tudo'} className="nv-ag-reg" aria-label={r || undefined}>
          {r && <h3>{r}<small>{lista.length}</small></h3>}
          <ul className="nv-ag-lista uni">
            {lista.map((g) => {
              const v = g.vs[0]
              return (
                <li key={g.chave} style={{ '--d': `${Math.min(i++, 12) * 30}ms` } as CSSProperties}>
                  <button type="button" className={'nv-ag-item nv-ag-uni toque ' + SIT[v.nivel]} onClick={() => abrir(g)}
                    aria-label={`${g.titulo}: ${g.sub}. Última nota ${v.nivel}. Ver as vistorias`}>
                    <span className="nv-cresce"><b>{g.titulo}</b><small>{g.sub}</small></span>
                    <Nota v={v} />
                    <span className="nv-ag-seta"><Ic n="direita" t={18} w={2.2} /></span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}

/** Topo da unidade: nome, onde fica e a conta das notas. */
function Cabeca({ v, vs }: { v: Visto; vs: Visto[] }) {
  const c = conta(vs)
  return (
    <div className="nv-ag-cabeca">
      <div className="nv-cresce">
        <b>{v.local.nome}</b>
        <small>{[v.sigla, modoDe(v.modo).nome, v.local.regiao].filter(Boolean).join(' · ')}</small>
      </div>
      <span className="nv-ag-conta" aria-label={falaNotas(vs)}>
        {c.boa > 0 && <span className="bom"><i />{c.boa}</span>}{c.reg > 0 && <span className="regular"><i />{c.reg}</span>}{c.pess > 0 && <span className="pessimo"><i />{c.pess}</span>}
      </span>
    </div>
  )
}
