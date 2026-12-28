import { useState, type CSSProperties, type ReactNode } from 'react'
import iconeNt from '../assets/icone-nt.svg'
import { Ic } from './icones'
import { TEMAS, tocar, type Tema } from './linha'
import { curtoDe, type Operacao, type Pasta, type Rascunho } from './operacao'
import { Ajuda } from './AjudaNova'
import { Alvo as AlvoToque, Toque } from './Clicavel'
import { Anel, Notas, contar, hojeExtenso, pct, saudacao, tomDa, type Ver } from './InicioNovo'

/*
 * O Início nos nove layouts novos do Nosso Time (dono 27/12). As mesmas peças e funções do Início do Cockpit (linha 2):
 * data e saudação, rede, atualizar e rascunhos no topo; conformidade com o movimento da semana; vistorias, críticas e regulares;
 * continue de onde parou; referências da semana; secretarias. Cada toque abre o mesmo que abre hoje. Só a disposição muda.
 * Dono 27/12 17:24: "Não se muda configuração nenhuma do que tem lá, só os layouts trazendo modernidade dos layouts".
 */
type Props = { tema: Tema; op: Operacao; nome?: string; online: boolean; rasc: ReactNode; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; ver: Ver }
type Tom = 'ok' | 'warn' | 'bad' | 'nada'
const COR: Record<Tom, string> = { ok: 'var(--tm-ok)', warn: 'var(--tm-warn)', bad: 'var(--tm-bad)', nada: 'var(--tm-mut)' }
const corDa = (p: Pasta) => COR[tomDa(p) as Tom]
const fita = (c: string) => ({ '--t': c }) as CSSProperties

export function InicioTema({ tema, op, nome, online, rasc, pasta, retomar, ver }: Props) {
  const t = op.tendencia
  const delta = t.length >= 2 ? t[t.length - 1] - t[0] : 0
  const r = op.rascunhos[0]
  const primeiro = (nome || '').split(' ').filter(Boolean)[0]
  const mov = delta > 0 ? 'Subiu esta semana' : delta < 0 ? 'Caiu esta semana' : 'Estável esta semana'
  const nomeTema = TEMAS.find((x) => x.id === tema)?.nome ?? ''
  const pedaco = { op, delta, mov, r, pasta, retomar, ver }

  const topo = (
    <header className="tm-topo">
      <img src={iconeNt} alt="" width={40} height={40} className="tm-logo" />
      <span className="nv-cresce tm-topo-tx">
        <span className="tm-sobre">{hojeExtenso()}</span>
        <b className="tm-ola">{saudacao()}{primeiro ? `, ${primeiro}` : ''}<Ajuda chave="inicio" /></b>
        <Toque className={'tm-rede ' + (online ? 'ok' : 'warn')} rotulo={online ? 'Sincronizado. Ver detalhe' : 'Sem internet, salva no celular. Ver detalhe'} ir={ver.rede}><i aria-hidden="true" />{online ? 'Sincronizado' : 'Sem internet · salva no celular'}</Toque>
      </span>
      <span className="tm-topo-acoes">{rasc}</span>
    </header>
  )

  let cena: ReactNode
  if (tema === 'historia') cena = <Historia {...pedaco} />
  else if (tema === 'numeros') cena = <Numeros {...pedaco} />
  else if (tema === 'origem') cena = <Origem {...pedaco} />
  else if (tema === 'mural') cena = <Mural {...pedaco} />
  else if (tema === 'orbita') cena = <Orbita {...pedaco} />
  else if (tema === 'degraus') cena = <Degraus {...pedaco} />
  else if (tema === 'cidade') cena = <Cidade {...pedaco} />
  else if (tema === 'capa') cena = <Capa {...pedaco} />
  else cena = <Nascente {...pedaco} />

  return (
    <div className={`nv-tela ck-tela tm-tela tm-${tema}`} data-layout={nomeTema}>
      <Cenario />
      {topo}
      {cena}
    </div>
  )
}

type Pedaco = { op: Operacao; delta: number; mov: string; r?: Rascunho; pasta: (p: Pasta) => void; retomar: (r: Rascunho) => void; ver: Ver }

/** O fundo dos layouts novos: o céu da Central com as fitas ao longe. */
function Cenario() {
  return (
    <div className="tm-cenario" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="none"><g><path d="M-40 760 C 300 640, 520 820, 820 600 S 1260 380, 1500 300" className="tm-fita" /><path d="M-40 760 C 300 640, 520 820, 820 600 S 1260 380, 1500 300" className="tm-fita-luz" /><path d="M-40 520 C 260 470, 640 560, 900 420 S 1300 160, 1500 120" className="tm-fita fina" /></g></svg>
    </div>
  )
}

// ---------------------------------------------------------------- peças comuns (as do Cockpit, no desenho novo)
function Mov({ delta, mov }: { delta: number; mov: string }) {
  return (
    <span className="tm-mov">
      <b>{mov}</b>
      {delta !== 0 && <span className={'tm-chip ' + (delta > 0 ? 'ok' : 'bad')}>{delta > 0 ? '↗ +' : '↘ '}{delta} {Math.abs(delta) === 1 ? 'ponto' : 'pontos'} em 7 dias</span>}
    </span>
  )
}
/** Conformidade da rede: abre o painel, como hoje. */
function Conf({ op, delta, mov, ver, cls = '' }: Pedaco & { cls?: string }) {
  return (
    <section className={'tm-conf nv-clica ' + cls} aria-label={`Conformidade da rede: ${op.conformidade}%`}>
      <AlvoToque rotulo={`Conformidade da rede: ${op.conformidade}%. Abrir o painel`} ir={ver.painel} />
      <span className="tm-rot">Conformidade da rede<Ajuda chave="conformidade" /></span>
      <b className="tm-conf-n">{op.conformidade}<small>%</small></b>
      <Mov delta={delta} mov={mov} />
    </section>
  )
}
type Num = { k: string; n: number; tom: string; ir: () => void; rotulo: string }
const numeros = (op: Operacao, ver: Ver): Num[] => [
  { k: 'vistorias', n: op.total, tom: 'az', ir: ver.todas, rotulo: `Ver as ${contar(op.total, 'vistoria', 'vistorias')}` },
  { k: op.pessimo === 1 ? 'crítica' : 'críticas', n: op.pessimo, tom: 'bad', ir: () => ver.nota('Péssima'), rotulo: `Ver as ${contar(op.pessimo, 'crítica', 'críticas')}` },
  { k: op.regular === 1 ? 'regular' : 'regulares', n: op.regular, tom: 'warn', ir: () => ver.nota('Regular'), rotulo: `Ver as ${contar(op.regular, 'regular', 'regulares')}` },
]
function Nums({ op, ver, cls = '' }: { op: Operacao; ver: Ver; cls?: string }) {
  return (
    <div className={'tm-nums ' + cls}>
      {numeros(op, ver).map((x) => (
        <button key={x.k} type="button" className={'tm-num toque ' + x.tom} aria-label={x.rotulo} onClick={() => { tocar(); x.ir() }}>
          <strong>{x.n}</strong><span>{x.k}</span>
          {x.k === 'vistorias' && <Notas b={op.bom} r={op.regular} p={op.pessimo} cls="tm-notas" />}
        </button>
      ))}
    </div>
  )
}
function Rasc({ r, retomar, cls = '' }: { r?: Rascunho; retomar: (r: Rascunho) => void; cls?: string }) {
  if (!r) return null
  return (
    <section className={'tm-vid tm-fita-e tm-rasc nv-clica ' + cls} style={fita('var(--tm-az)')} aria-label="Rascunho salvo">
      <AlvoToque extra rotulo="Retomar o rascunho" ir={() => retomar(r)} />
      <Anel p={r.total ? (r.feitos / r.total) * 100 : 0} cor="var(--tm-az)" t={46} w={4} trilho="rgba(169,185,212,.18)"><small className="tm-rasc-n">{r.feitos}/{r.total}</small></Anel>
      <span className="nv-cresce"><span className="tm-rot">Continue de onde parou</span><b className="tm-rasc-local">{r.local}</b><small className="tm-sub">{r.sigla} · salvo às {r.salvo}</small></span>
      <button type="button" className="ck-bt tm-bt toque nv-sobre" onClick={() => retomar(r)}>Retomar<Ic n="seta" t={18} w={2.4} /></button>
    </section>
  )
}
function Refs({ op, ver, cls = '' }: { op: Operacao; ver: Ver; cls?: string }) {
  if (!op.referencias.length) return null
  return (
    <section className={'tm-vid tm-refs ' + cls} aria-label="Referências da semana">
      <span className="tm-rot">Referências da semana<Ajuda chave="referencias" /></span>
      {op.referencias.map((x, i) => (
        <div key={x.local + i} className="tm-ref nv-clica">
          <AlvoToque rotulo={`Abrir o relatório de ${x.local}, nota boa, ${x.quando}`} ir={() => ver.local(x.local, x.orgao)} />
          <i aria-hidden="true" /><b>{x.local}</b><small>{x.sigla} · {x.quando}</small>
        </div>
      ))}
    </section>
  )
}
function TituloSec({ op }: { op: Operacao }) {
  return <div className="tm-sec"><b>Secretarias<Ajuda chave="secretarias" /></b><span className="tm-sub">{op.pastas.length} {op.pastas.length === 1 ? 'pasta' : 'pastas'}</span></div>
}
const nPct = (p: Pasta) => (p.vistorias ? <>{pct(p)}<small>%</small></> : '–')
const alerta = (p: Pasta) => (p.pessimo > 0 ? <span className="tm-alerta">{p.pessimo} {p.pessimo === 1 ? 'crítica' : 'críticas'}</span> : null)
const rotulo = (p: Pasta) => `Entrar em ${p.sigla}, ${p.nome}`
/** A secretaria em cartão de vidro, com a fita da situação do lado (Nascente, Números, Mural, Capa e celular). */
function CartaoPasta({ p, pasta, cls = '' }: { p: Pasta; pasta: (p: Pasta) => void; cls?: string }) {
  return (
    <button type="button" className={'tm-vid tm-fita-e tm-pasta toque nv-pasta ' + tomDa(p) + ' ' + cls} style={fita(corDa(p))} onClick={() => pasta(p)} aria-label={rotulo(p)}>
      <span className="tm-pasta-tx"><b>{p.sigla}{alerta(p)}</b><small>{curtoDe(p.nome)}</small></span>
      <b className="tm-pasta-p" style={{ color: corDa(p) }}>{nPct(p)}</b>
      <small className="tm-pasta-q">{p.vistorias} de {p.locais}</small>
      <span className="tm-barra" aria-hidden="true"><i style={{ width: `${p.vistorias ? pct(p) : 0}%`, background: corDa(p) }} /></span>
    </button>
  )
}
function Pastas({ op, pasta, cls = '' }: { op: Operacao; pasta: (p: Pasta) => void; cls?: string }) {
  return <div className={'tm-pastas ' + cls}>{op.pastas.map((p) => <CartaoPasta key={p.orgao} p={p} pasta={pasta} />)}</div>
}
/** Anel da rede: Bom, Regular e Péssimo em volta, com a luz que anda. */
function AnelRede({ op, r = 128, esp = 20 }: { op: Operacao; r?: number; esp?: number }) {
  const tot = op.bom + op.regular + op.pessimo || 1, c = r + esp + 8, lado = c * 2
  const b = (op.bom / tot) * 100, g = (op.regular / tot) * 100, p = (op.pessimo / tot) * 100
  const arco = (cor: string, tam: number, de: number, k: string) => tam > 0 && <circle key={k} cx={c} cy={c} r={r} stroke={cor} strokeWidth={esp} pathLength={100} strokeDasharray={`${Math.max(tam - 1.2, .6)} ${100 - Math.max(tam - 1.2, .6)}`} strokeDashoffset={-de} />
  return (
    <svg className="tm-anel" viewBox={`0 0 ${lado} ${lado}`} aria-hidden="true">
      <g transform={`rotate(-90 ${c} ${c})`} fill="none" strokeLinecap="round">
        <circle cx={c} cy={c} r={r} className="tm-anel-trilho" strokeWidth={esp} />
        <g className="tm-anel-brilho">{arco('var(--tm-ok)', b, 0, 'b')}{arco('var(--tm-warn)', g, b, 'g')}{arco('var(--tm-bad)', p, b + g, 'p')}</g>
        {arco('var(--tm-ok)', b, 0, 'b')}{arco('var(--tm-warn)', g, b, 'g')}{arco('var(--tm-bad)', p, b + g, 'p')}
        <circle cx={c} cy={c} r={r} className="tm-anel-luz" strokeWidth={Math.max(3, esp * .22)} pathLength={100} />
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- 1 · Nascente: o principal no centro e o que sai dele
function Nascente(k: Pedaco) {
  return (
    <div className="tm-cena">
      <div className="tm-abt">
        <svg className="tm-abt-fitas" viewBox="0 0 200 236" preserveAspectRatio="none" aria-hidden="true"><path d="M0 118 C 80 118, 100 38, 200 38" className="az" /><path d="M0 118 C 80 118, 100 118, 200 118" className="bad" /><path d="M0 118 C 80 118, 100 198, 200 198" className="warn" /><path d="M0 118 C 80 118, 100 118, 200 118" className="tm-risca" /></svg>
        <Conf {...k} cls="tm-abt-frase" />
        <Nums op={k.op} ver={k.ver} cls="tm-abt-nums" />
      </div>
      <Rasc r={k.r} retomar={k.retomar} />
      <Refs op={k.op} ver={k.ver} />
      <TituloSec op={k.op} />
      <Pastas op={k.op} pasta={k.pasta} />
    </div>
  )
}

// ---------------------------------------------------------------- 2 · História: uma secretaria por vez, com o caminho dela
function Historia(k: Pedaco) {
  const [i, setI] = useState(0)
  const p = k.op.pastas[Math.min(i, k.op.pastas.length - 1)]
  return (
    <div className="tm-cena">
      <div className="tm-linha-topo"><Conf {...k} cls="tm-conf-linha" /><Nums op={k.op} ver={k.ver} cls="tm-nums-linha" /></div>
      <TituloSec op={k.op} />
      <div className="tm-hist">
        <div className="tm-hist-indice" role="tablist" aria-label="Secretarias">
          {k.op.pastas.map((x, j) => (
            <button key={x.orgao} type="button" role="tab" aria-selected={x === p} className={'tm-hist-aba toque' + (x === p ? ' on' : '')} style={fita(corDa(x))} onClick={() => { tocar(); setI(j) }}>
              <b>{x.sigla}</b><span style={{ color: corDa(x) }}>{nPct(x)}</span>
            </button>
          ))}
        </div>
        {p && (
          <section className="tm-vid tm-hist-capitulo" role="tabpanel" aria-label={p.nome} style={fita(corDa(p))}>
            <span className="tm-rot">{curtoDe(p.nome)}</span>
            <b className="tm-hist-sigla">{p.sigla}{alerta(p)}</b>
            <b className="tm-hist-n" style={{ color: corDa(p) }}>{nPct(p)}</b>
            <span className="tm-hist-caminho" aria-hidden="true"><i className="ok" style={{ flex: p.bom || 0.0001 }} /><i className="warn" style={{ flex: p.regular || 0.0001 }} /><i className="bad" style={{ flex: p.pessimo || 0.0001 }} /><i className="nada" style={{ flex: Math.max(p.locais - p.vistorias, 0) || 0.0001 }} /></span>
            <small className="tm-sub">{contar(p.vistorias, 'vistoria', 'vistorias')} · {contar(p.locais, 'local', 'locais')} · {p.bom} {p.bom === 1 ? 'boa' : 'boas'} · {contar(p.regular, 'regular', 'regulares')} · {contar(p.pessimo, 'crítica', 'críticas')}</small>
            <button type="button" className="ck-bt tm-bt toque" onClick={() => k.pasta(p)} aria-label={rotulo(p)}>Entrar em {p.sigla}<Ic n="seta" t={18} w={2.4} /></button>
          </section>
        )}
      </div>
      <div className="tm-par"><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
    </div>
  )
}

// ---------------------------------------------------------------- 3 · Números: tudo grande, lado a lado
function Numeros(k: Pedaco) {
  return (
    <div className="tm-cena">
      <div className="tm-grandes">
        <Conf {...k} cls="tm-vid tm-grande" />
        {numeros(k.op, k.ver).map((x) => (
          <button key={x.k} type="button" className={'tm-vid tm-grande tm-num toque ' + x.tom} aria-label={x.rotulo} onClick={() => { tocar(); x.ir() }}><strong>{x.n}</strong><span>{x.k}</span></button>
        ))}
      </div>
      <TituloSec op={k.op} />
      <div className="tm-pastas tm-pastas-grandes">
        {k.op.pastas.map((p) => (
          <button key={p.orgao} type="button" className={'tm-vid tm-pnum toque nv-pasta ' + tomDa(p)} onClick={() => k.pasta(p)} aria-label={rotulo(p)}>
            <strong style={{ color: corDa(p) }}>{nPct(p)}</strong><b>{p.sigla}{alerta(p)}</b><small>{p.vistorias} de {p.locais}</small>
          </button>
        ))}
      </div>
      <div className="tm-par"><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
    </div>
  )
}

// ---------------------------------------------------------------- 4 · Origem: de onde vem cada coisa, tudo ligado
function Origem(k: Pedaco) {
  const n = k.op.pastas.length || 1
  return (
    <div className="tm-cena">
      <TituloSec op={k.op} />
      <div className="tm-origem">
        <div className="tm-origem-raiz"><Conf {...k} cls="tm-vid" /><Nums op={k.op} ver={k.ver} cls="tm-nums-linha" /></div>
        <svg className="tm-origem-fios" viewBox={`0 0 100 ${n * 10}`} preserveAspectRatio="none" aria-hidden="true">
          {k.op.pastas.map((p, i) => <path key={p.orgao} d={`M0 ${n * 5} C 50 ${n * 5}, 50 ${i * 10 + 5}, 100 ${i * 10 + 5}`} style={{ stroke: corDa(p) }} />)}
        </svg>
        <div className="tm-origem-folhas">
          {k.op.pastas.map((p) => <CartaoPasta key={p.orgao} p={p} pasta={k.pasta} cls="tm-folha" />)}
        </div>
      </div>
      <div className="tm-par"><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
    </div>
  )
}

// ---------------------------------------------------------------- 5 · Mural: a parede inteira em painéis cheios
function Mural(k: Pedaco) {
  return (
    <div className="tm-cena">
      <div className="tm-mural">
        <Conf {...k} cls="tm-vid tm-m-conf" />
        <Nums op={k.op} ver={k.ver} cls="tm-m-nums" />
        {k.r && <Rasc r={k.r} retomar={k.retomar} cls="tm-m-rasc" />}
        <Refs op={k.op} ver={k.ver} cls="tm-m-refs" />
        <div className="tm-m-sec"><TituloSec op={k.op} /></div>
        {k.op.pastas.map((p) => <CartaoPasta key={p.orgao} p={p} pasta={k.pasta} cls="tm-m-pasta" />)}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 6 · Órbita: a rede no centro, as secretarias em volta
/** Mais secretarias que isto não cabem em volta do anel sem se encostar: vão para a grade embaixo dele. */
export const MAX_EM_VOLTA = 10
function Orbita(k: Pedaco) {
  const n = k.op.pastas.length || 1, emVolta = n <= MAX_EM_VOLTA
  return (
    <div className="tm-cena">
      <div className="tm-orbita">
        <div className="tm-orbita-roda">
          <AnelRede op={k.op} />
          <Conf {...k} cls="tm-orbita-centro" />
          {emVolta && k.op.pastas.map((p, i) => {
            const a = (-90 + (i * 360) / n) * Math.PI / 180
            return (
              <button key={p.orgao} type="button" className={'tm-vid tm-lua toque nv-pasta ' + tomDa(p)} style={{ '--x': `${50 + 43 * Math.cos(a)}%`, '--y': `${50 + 43 * Math.sin(a)}%`, '--t': corDa(p) } as CSSProperties} onClick={() => k.pasta(p)} aria-label={rotulo(p)}>
                <strong style={{ color: corDa(p) }}>{nPct(p)}</strong><b>{p.sigla}</b><small>{p.vistorias} de {p.locais}</small>{p.pessimo > 0 && <i className="tm-lua-alerta" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        {!emVolta && (
          <div className="tm-orbita-grade">
            {k.op.pastas.map((p) => (
              <button key={p.orgao} type="button" className={'tm-vid tm-lua toque nv-pasta ' + tomDa(p)} style={fita(corDa(p))} onClick={() => k.pasta(p)} aria-label={rotulo(p)}>
                <strong style={{ color: corDa(p) }}>{nPct(p)}</strong><b>{p.sigla}</b><small>{p.vistorias} de {p.locais}</small>{p.pessimo > 0 && <i className="tm-lua-alerta" aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
        <div className="tm-orbita-lado"><Nums op={k.op} ver={k.ver} cls="tm-nums-linha" /><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 7 · Degraus: a que mais precisa no alto, as outras descendo
function Degraus(k: Pedaco) {
  // a ordem dos degraus: menor nota primeiro; sem vistoria por último (só a disposição; os dados são os mesmos)
  const ordem = [...k.op.pastas].sort((a, b) => (a.vistorias ? pct(a) : 101) - (b.vistorias ? pct(b) : 101) || b.pessimo - a.pessimo)
  return (
    <div className="tm-cena">
      <div className="tm-linha-topo"><Conf {...k} cls="tm-conf-linha" /><Nums op={k.op} ver={k.ver} cls="tm-nums-linha" /></div>
      <TituloSec op={k.op} />
      <div className="tm-degraus">
        {ordem.map((p, i) => <div key={p.orgao} className="tm-degrau" style={{ '--i': i } as CSSProperties}><CartaoPasta p={p} pasta={k.pasta} /></div>)}
      </div>
      <div className="tm-par"><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
    </div>
  )
}

/** Um prédio tem no máximo 20 janelas (dono 27/12: uma secretaria com 155 locais virava um prédio sem fim). Com mais locais, cada janela é uma parte deles, na proporção das notas. */
export const MAX_JANELAS = 20
export function janelas(p: Pick<Pasta, 'bom' | 'regular' | 'pessimo' | 'locais' | 'vistorias'>): Tom[] {
  const tot = Math.max(p.locais, p.vistorias, 0), n = Math.min(tot, MAX_JANELAS)
  if (!n) return []
  const parte = (q: number) => (q > 0 ? Math.max(1, Math.round((q / tot) * n)) : 0)
  let b = parte(p.bom), g = parte(p.regular), r = parte(p.pessimo)
  while (b + g + r > n) { if (b >= g && b >= r && b > 1) b--; else if (g >= r && g > 1) g--; else if (r > 1) r--; else break }
  const j: Tom[] = [...Array(b).fill('ok'), ...Array(g).fill('warn'), ...Array(r).fill('bad')]
  while (j.length < n) j.push('nada')
  return j.slice(0, n)
}

// ---------------------------------------------------------------- 8 · Cidade: um prédio para cada secretaria, com as janelas acesas
function Cidade(k: Pedaco) {
  return (
    <div className="tm-cena">
      <div className="tm-linha-topo"><Conf {...k} cls="tm-conf-linha" /><Nums op={k.op} ver={k.ver} cls="tm-nums-linha" /></div>
      <TituloSec op={k.op} />
      <div className="tm-cidade">
        {k.op.pastas.map((p) => {
          // as janelas: uma por local (ou por vistoria, se houver mais), acesas na cor da nota de cada vistoria; as apagadas ainda não têm vistoria
          const jan = janelas(p)
          return (
            <button key={p.orgao} type="button" className={'tm-predio toque nv-pasta ' + tomDa(p)} style={fita(corDa(p))} onClick={() => k.pasta(p)} aria-label={`${rotulo(p)}: ${contar(p.vistorias, 'vistoria', 'vistorias')} em ${contar(p.locais, 'local', 'locais')}${p.vistorias ? `, ${pct(p)}% conforme` : ''}`}>
              <span className="tm-predio-cab"><b>{p.sigla}</b><strong style={{ color: corDa(p) }}>{nPct(p)}</strong></span>
              <span className="tm-predio-corpo">{jan.map((j, x) => <i key={x} className={'tm-jan ' + j} />)}</span>
            </button>
          )
        })}
      </div>
      <div className="tm-rua" aria-hidden="true" />
      <div className="tm-par"><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
    </div>
  )
}

// ---------------------------------------------------------------- 9 · Capa: a manchete enorme e as chamadas embaixo
function Capa(k: Pedaco) {
  return (
    <div className="tm-cena">
      <section className="tm-manchete nv-clica" aria-label={`Conformidade da rede: ${k.op.conformidade}%`}>
        <AlvoToque rotulo={`Conformidade da rede: ${k.op.conformidade}%. Abrir o painel`} ir={k.ver.painel} />
        <span className="tm-rot">Conformidade da rede<Ajuda chave="conformidade" /></span>
        <b className="tm-manchete-n">{k.op.conformidade}<small>%</small></b>
        <Mov delta={k.delta} mov={k.mov} />
      </section>
      <Nums op={k.op} ver={k.ver} cls="tm-chamadas" />
      <div className="tm-par"><Rasc r={k.r} retomar={k.retomar} /><Refs op={k.op} ver={k.ver} /></div>
      <TituloSec op={k.op} />
      <Pastas op={k.op} pasta={k.pasta} cls="tm-colunas" />
    </div>
  )
}
