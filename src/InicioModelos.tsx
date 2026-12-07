import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { Situacao, Unidade, Vistoria } from './lib/modelo'
import type { ModeloFormulario } from './lib/formulariosCatalogo'
import { entrarNoLocal, type Funcao } from './lib/navegacao'
import { DEMO, ORGAO } from './lib/firebase'
import { atrasado, emAberto, ouvirChamados, type Chamado } from './lib/chamados'
import { Ajuda } from './Ajuda'
import './inicio-modelos.css'

/*
 * Time em Campo · 4 telas de Início aprovadas pelo dono em 07/12 (opções; o padrão de hoje continua padrão).
 *   A Cockpit de campo (marinho e dourado) · B Missão do dia (claro, royal e amarelo)
 *   C Placar de campo (petróleo e turquesa) · D Agenda da semana (noite, violeta e ciano)
 * Feitas para o celular; no computador a mesma tela se espalha em colunas.
 * Cada pessoa só vê os botões, as vistorias e os formulários que tem.
 */

export const MODELOS_INICIO = [
  { id: '', nome: 'Padrão', desc: 'A tela de hoje, com a faixa azul' },
  { id: 'A', nome: 'Cockpit de campo', desc: 'Marinho e dourado, anel do mês e próxima parada' },
  { id: 'B', nome: 'Missão do dia', desc: 'Claro, o dia vira um roteiro' },
  { id: 'C', nome: 'Placar de campo', desc: 'Petróleo e turquesa, placar e unidades' },
  { id: 'D', nome: 'Agenda da semana', desc: 'Noite, violeta e ciano, semana sugerida' },
] as const
export type ModeloInicio = (typeof MODELOS_INICIO)[number]['id']

export function lerModeloInicio(): ModeloInicio {
  try { const m = localStorage.getItem('inicio-modelo') ?? ''; return MODELOS_INICIO.some((x) => x.id === m) ? (m as ModeloInicio) : '' } catch { return '' }
}
export function guardarModeloInicio(m: ModeloInicio) {
  try { localStorage.setItem('inicio-modelo', m) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event('inicio-modelo-mudou'))
}
export function useModeloInicio(): ModeloInicio {
  const [m, setM] = useState<ModeloInicio>(lerModeloInicio)
  useEffect(() => { const f = () => setM(lerModeloInicio()); addEventListener('inicio-modelo-mudou', f); return () => removeEventListener('inicio-modelo-mudou', f) }, [])
  return m
}

// ---------------- ícones de linha ----------------
const I = {
  insp: 'M9 4h6v3H9z M15 5h3v15H6V5h3 M9 13l2 2 4-4',
  abrir: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 8v8 M8 12h8',
  res: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z',
  form: 'M7 3h10v18H7z M10 8h4 M10 12h4 M10 16h2',
  seta: 'm9 6 6 6-6 6',
  ok: 'M5 12l5 5 9-10',
  busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4',
  mais: 'M12 5v14 M5 12h14',
  brilho: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M6 6l2.5 2.5 M15.5 15.5 18 18 M6 18l2.5-2.5 M15.5 8.5 18 6',
  play: 'M8 5v14l11-7z',
  casa: 'M4 11l8-7 8 7 M6 10v10h12V10',
}
function Ic({ d, t = 18 }: { d: string; t?: number }) {
  return (
    <svg className="im-ic" width={t} height={t} viewBox="0 0 24 24" aria-hidden="true">
      {d.split(' M').map((p, i) => <path key={i} d={i === 0 ? p : 'M' + p} />)}
    </svg>
  )
}

// ---------------- contas ----------------
const DIA = 86400000
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dataDe = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00')
const mesDe = (iso: string) => iso.slice(0, 7)
const mesAtras = (n: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const primeiro = (nome?: string) => (nome ? nome.split(' ')[0] : '')
const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
const dataHoje = () => { const t = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1) }

type Sit = 'boa' | 'regular' | 'pessima'
const COR_SIT: Record<Sit, string> = { boa: '#19c38a', regular: '#e8b64a', pessima: '#ef4444' }
const NOME_SIT: Record<Sit, string> = { boa: 'boa', regular: 'regular', pessima: 'péssima' }
function situacaoDe(v: Vistoria): Sit {
  const s = new Set<Situacao | undefined>(v.rooms.map((r) => r.situacao))
  return s.has('Péssimo') ? 'pessima' : s.has('Regular') ? 'regular' : 'boa'
}

type InfoUnidade = {
  u: Unidade; ultima?: Vistoria; sit?: Sit; dias: number | null; rascunho?: Vistoria
  noMes: boolean; semaforo: (Sit | null)[]; piorando: boolean; prioridade: number
}

export type PropsModelo = {
  modelo: Exclude<ModeloInicio, ''>
  nome?: string; funcoes: Funcao[]; unidades: Unidade[]; rascunhos: Vistoria[]; vistorias: Vistoria[]
  nomeOrgao: string; uid?: string
  abrirUnidade: (u: Unidade, v?: Vistoria) => void
  formularios?: ModeloFormulario[]; abrirFormulario?: (id: string) => void
  /** abre a lista de locais da inspeção (tela que já existe) */
  irInspecao: () => void
  /** tela da vistoria (ao tocar em Inspeção): só unidades, com o botão de voltar ao Início */
  soInsp?: boolean; voltar?: () => void
}

/** Modelos da tela da vistoria (aprovados 07/12, opção separada do Início). */
export function lerModeloVistoria(): ModeloInicio {
  try { const m = localStorage.getItem('vistoria-modelo') ?? ''; return MODELOS_INICIO.some((x) => x.id === m) ? (m as ModeloInicio) : '' } catch { return '' }
}
export function guardarModeloVistoria(m: ModeloInicio) {
  try { localStorage.setItem('vistoria-modelo', m) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event('inicio-modelo-mudou'))
}
export function useModeloVistoria(): ModeloInicio {
  const [m, setM] = useState<ModeloInicio>(lerModeloVistoria)
  useEffect(() => { const f = () => setM(lerModeloVistoria()); addEventListener('inicio-modelo-mudou', f); return () => removeEventListener('inicio-modelo-mudou', f) }, [])
  return m
}
function Cab({ p, titulo, sub }: { p: PropsModelo; titulo: ReactNode; sub: ReactNode }) {
  return (
    <div className="im-cab">
      {p.voltar && <button type="button" className="im-vol" aria-label="Voltar ao Início" onClick={p.voltar}><Ic d="m15 6-6 6 6 6" t={16} /></button>}
      <span><b>{titulo}</b><small>{sub}</small></span><em>{p.nomeOrgao}</em>
    </div>
  )
}

function useDados(p: PropsModelo) {
  const temChamado = p.funcoes.includes('abrir') || p.funcoes.includes('res')
  const [chamados, setChamados] = useState<Chamado[]>([])
  useEffect(() => (temChamado && !DEMO ? ouvirChamados(setChamados) : undefined), [temChamado])
  return useMemo(() => {
    const ativas = p.unidades.filter((u) => !u.arquivada)
    const concl = p.vistorias.filter((v) => v.status === 'completed').sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
    const mes = mesAtras(0)
    const meses = [mesAtras(3), mesAtras(2), mesAtras(1), mes]
    const agora = Date.now()
    const info: InfoUnidade[] = ativas.map((u) => {
      const dela = concl.filter((v) => v.unit_id === u.id)
      const ultima = dela[0]
      const semaforo = meses.map((m) => { const v = dela.find((x) => mesDe(x.inspected_on) === m); return v ? situacaoDe(v) : null })
      const peso = { boa: 0, regular: 1, pessima: 2 }
      const ult3 = semaforo.slice(1).filter(Boolean) as Sit[]
      const piorando = ult3.length === 3 && peso[ult3[0]] < peso[ult3[1]] && peso[ult3[1]] <= peso[ult3[2]]
      const sit = ultima ? situacaoDe(ultima) : undefined
      const dias = ultima ? Math.max(0, Math.round((agora - dataDe(ultima.inspected_on).getTime()) / DIA)) : null
      const rascunho = p.rascunhos.find((v) => v.unit_id === u.id)
      // quem vai primeiro: nunca vistoriada, depois mais tempo sem vistoria; péssima e piorando sobem
      const prioridade = (dias === null ? 400 : dias) + (sit === 'pessima' ? 60 : sit === 'regular' ? 20 : 0) + (piorando ? 40 : 0)
      return { u, ultima, sit, dias, rascunho, noMes: Boolean(ultima && mesDe(ultima.inspected_on) === mes), semaforo, piorando, prioridade }
    })
    const fila = info.filter((x) => !x.rascunho && !x.noMes).sort((a, b) => b.prioridade - a.prioridade || a.u.name.localeCompare(b.u.name))
    const noMes = info.filter((x) => x.noMes)
    const contagem = { boa: noMes.filter((x) => x.sit === 'boa').length, regular: noMes.filter((x) => x.sit === 'regular').length, pessima: noMes.filter((x) => x.sit === 'pessima').length }
    const pessimas = info.filter((x) => x.sit === 'pessima')
    const abertos = chamados.filter(emAberto)
    const meus = abertos.filter((c) => !c.responsavel_uid || c.responsavel_uid === p.uid)
    const hoje = hojeISO()
    const feitasHoje = concl.filter((v) => v.inspected_on.slice(0, 10) === hoje && (DEMO || !p.uid || v.owner === p.uid))
    const resolvidosHoje = chamados.filter((c) => c.resolvido_em && new Date(c.resolvido_em).toDateString() === new Date().toDateString() && (!p.uid || c.resolvido_por === p.uid))
    return { ativas, info, fila, noMes, contagem, pessimas, abertos, meus, atrasados: abertos.filter((c) => atrasado(c)), feitasHoje, resolvidosHoje, mesNome: ((t) => t.charAt(0).toUpperCase() + t.slice(1))(new Date().toLocaleDateString('pt-BR', { month: 'long' })) }
  }, [p.unidades, p.vistorias, p.rascunhos, p.uid, chamados])
}

const pode = (p: PropsModelo, f: Funcao) => p.funcoes.includes(f) && (!p.soInsp || f === 'insp')
const formsDe = (p: PropsModelo) => (p.soInsp ? [] : p.formularios ?? [])
const NOME_F: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Resolver' }

/** Ações que todos os modelos usam. */
function useAcoes(p: PropsModelo) {
  return {
    vistoriar: (u: Unidade) => { entrarNoLocal('insp', ORGAO, u.id); p.abrirUnidade(u) },
    continuar: (u: Unidade, v: Vistoria) => { entrarNoLocal('insp', ORGAO, u.id); p.abrirUnidade(u, v) },
    ver: (u: Unidade, v: Vistoria) => { entrarNoLocal('insp', ORGAO, u.id); p.abrirUnidade(u, v) },
    funcao: (f: Funcao) => (f === 'insp' ? p.irInspecao() : entrarNoLocal(f, ORGAO)),
    form: (id: string) => p.abrirFormulario?.(id),
  }
}

const progresso = (v: Vistoria) => { const t = v.rooms.length; const f = v.rooms.filter((r) => r.situacao || r.falas?.length).length; return { t, f } }
const quando = (v: Vistoria) => { const d = v.updated_at || v.created_at || v.inspected_on; const x = new Date(d.length <= 10 ? d + 'T12:00:00' : d); return x.toDateString() === new Date().toDateString() ? 'hoje ' + x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : x.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) }
const textoDias = (x: InfoUnidade) => (x.dias === null ? 'nunca vistoriada' : x.dias === 0 ? 'vistoriada hoje' : `${x.dias} dias sem vistoria`)

/** Lista com limite (regra do dono: toda lista tem limite; "Ver mais" até 10). */
function Limite<T>({ itens, ini = 3, max = 10, render, classe }: { itens: T[]; ini?: number; max?: number; render: (x: T) => ReactNode; classe?: string }) {
  const [mais, setMais] = useState(false)
  const vis = itens.slice(0, mais ? max : ini)
  return (
    <>
      {vis.map(render)}
      {itens.length > ini && !mais && <button type="button" className={'im-vermais ' + (classe ?? '')} onClick={() => setMais(true)}>Ver mais ({Math.min(itens.length, max) - ini})</button>}
    </>
  )
}

export function InicioModelo(p: PropsModelo) {
  if (p.modelo === 'A') return <ModeloA {...p} />
  if (p.modelo === 'B') return <ModeloB {...p} />
  if (p.modelo === 'C') return <ModeloC {...p} />
  return <ModeloD {...p} />
}

// ======================= A · Cockpit de campo =======================
function ModeloA(p: PropsModelo) {
  const d = useDados(p)
  const a = useAcoes(p)
  const [pulo, setPulo] = useState(0)
  const total = d.ativas.length || 1
  const pct = (n: number) => (n / total) * 100
  const c = d.contagem
  const g1 = pct(c.boa), g2 = g1 + pct(c.regular), g3 = g2 + pct(c.pessima)
  const prox = d.fila.length ? d.fila[pulo % d.fila.length] : undefined
  return (
    <div className="im im-a">
      <Cab p={p} titulo={p.soInsp ? 'Inspeção' : `${saudacao()}${p.nome ? `, ${primeiro(p.nome)}` : ''}`} sub={p.soInsp ? `${d.ativas.length} unidades` : dataHoje()} />
      <div className="im-cols">
        <div className="im-col">
          {pode(p, 'insp') && <div className="a-hero">
            <div className="a-anel" style={{ background: `conic-gradient(${COR_SIT.boa} 0 ${g1}%, ${COR_SIT.regular} ${g1}% ${g2}%, ${COR_SIT.pessima} ${g2}% ${g3}%, rgba(255,255,255,.1) 0)` }}>
              <span>{d.noMes.length}<small>de {d.ativas.length} no mês</small></span>
            </div>
            <div className="a-leg">
              <span><i style={{ background: COR_SIT.boa }} />{c.boa} boas</span>
              <span><i style={{ background: COR_SIT.regular }} />{c.regular} regulares</span>
              <span><i style={{ background: COR_SIT.pessima }} />{c.pessima} péssimas</span>
              <span><i style={{ background: 'rgba(255,255,255,.3)' }} />{d.ativas.length - d.noMes.length} sem vistoria no mês</span>
            </div>
          </div>}
          {pode(p, 'insp') && prox && <div className="a-prox">
            <small>PRÓXIMA PARADA SUGERIDA<Ajuda chave="f-insp" /></small>
            <h3>{prox.u.name}</h3>
            <p>{textoDias(prox)}{prox.sit ? ` · última: ${NOME_SIT[prox.sit]}` : ''}{prox.u.district ? ` · ${prox.u.district}` : ''}</p>
            <div className="a-bts">
              <button type="button" className="a-go" onClick={() => a.vistoriar(prox.u)}>Começar vistoria</button>
              {d.fila.length > 1 && <button type="button" className="a-out" onClick={() => setPulo(pulo + 1)}>Outra <Ic d={I.seta} t={14} /></button>}
            </div>
          </div>}
          {!p.soInsp && p.funcoes.length > 0 && <div className="a-tres" style={{ '--n': p.funcoes.length } as CSSProperties}>
            {p.funcoes.map((f) => (
              <button key={f} type="button" className={'a-f a-' + f} onClick={() => a.funcao(f)}>
                <b>{f === 'insp' ? d.ativas.length : f === 'res' ? d.meus.length : <Ic d={I.mais} t={20} />}</b>
                <small>{NOME_F[f]}</small>
              </button>
            ))}
          </div>}
        </div>
        <div className="im-col">
          {p.rascunhos.length > 0 && <>
            <div className="im-sec">CONTINUAR (RASCUNHOS)</div>
            <Limite itens={p.rascunhos} render={(v) => {
              const u = d.ativas.find((x) => x.id === v.unit_id); if (!u) return null
              const g = progresso(v)
              return (
                <button key={v.id} type="button" className="a-li" onClick={() => a.continuar(u, v)}>
                  <span className="a-pill">{g.f}/{g.t || '–'}</span>
                  <span className="a-t"><b>{u.name}</b><small>{quando(v)}</small></span>
                  <span className="a-bar"><u style={{ width: (g.t ? (g.f / g.t) * 100 : 0) + '%' }} /></span>
                </button>
              )
            }} />
          </>}
          {pode(p, 'insp') && d.pessimas.length > 0 && <>
            <div className="im-sec">PÉSSIMAS PARA VOLTAR</div>
            <Limite itens={d.pessimas} render={(x) => (
              <button key={x.u.id} type="button" className="a-li" onClick={() => a.vistoriar(x.u)}>
                <span className="a-pill a-pess">!</span>
                <span className="a-t"><b>{x.u.name}</b><small>{textoDias(x)}</small></span>
                <Ic d={I.seta} t={16} />
              </button>
            )} />
          </>}
          {p.soInsp && <BuscaA p={p} />}
          {!!formsDe(p).length && <>
            <div className="im-sec">FORMULÁRIOS DE CAMPO<Ajuda chave="formularios" /></div>
            <div className="a-chips">{formsDe(p).slice(0, 10).map((f) => <button key={f.id} type="button" onClick={() => a.form(f.id)}>{f.nome}</button>)}</div>
          </>}
        </div>
      </div>
    </div>
  )
}

/** A (vistoria): todas as unidades com busca + feitas hoje. */
function BuscaA({ p }: { p: PropsModelo }) {
  const d = useDados(p)
  const a = useAcoes(p)
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const achadas = t ? d.info.filter((x) => x.u.name.toLowerCase().includes(t) || x.u.district?.toLowerCase().includes(t)) : []
  return (
    <>
      <div className="im-sec">TODAS AS UNIDADES</div>
      <label className="a-busca"><Ic d={I.busca} t={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou bairro" /></label>
      {achadas.slice(0, 10).map((x) => (
        <button key={x.u.id} type="button" className="a-li" onClick={() => (x.rascunho ? a.continuar(x.u, x.rascunho) : a.vistoriar(x.u))}>
          <span className="a-pill" style={x.sit ? { background: COR_SIT[x.sit], color: '#08121f' } : undefined}>{x.sit ? NOME_SIT[x.sit][0].toUpperCase() : '–'}</span>
          <span className="a-t"><b>{x.u.name}</b><small>{x.rascunho ? 'em andamento' : textoDias(x)}</small></span><Ic d={I.seta} t={16} />
        </button>
      ))}
      {t && achadas.length === 0 && <p className="im-vazio">Nenhuma unidade com esse nome.</p>}
      {d.feitasHoje.length > 0 && <>
        <div className="im-sec">FEITAS HOJE</div>
        <Limite itens={d.feitasHoje} render={(v) => {
          const u = d.ativas.find((x) => x.id === v.unit_id); if (!u) return null
          const s = situacaoDe(v)
          return (
            <button key={v.id} type="button" className="a-li" onClick={() => a.ver(u, v)}>
              <span className="a-pill" style={{ background: COR_SIT[s], color: '#08121f' }}>{NOME_SIT[s]}</span>
              <span className="a-t"><b>{u.name}</b><small>{v.rooms.length} ambientes</small></span><Ic d={I.seta} t={16} />
            </button>
          )
        }} />
      </>}
    </>
  )
}

// ======================= B · Missão do dia =======================
type Parada = { id: string; feito?: boolean; titulo: string; sub: string; acao?: string; fazer?: () => void }
function useRoteiro() {
  const chave = 'roteiro-' + hojeISO()
  const [ids, setIds] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(chave) ?? '[]') } catch { return [] } })
  const [fora, setFora] = useState<number[]>([])
  const por = (id: number) => { const n = [...ids, id]; setIds(n); try { localStorage.setItem(chave, JSON.stringify(n)) } catch { /* sem armazenamento */ } }
  return { ids, fora, por, agoraNao: (id: number) => setFora([...fora, id]) }
}
function ModeloB(p: PropsModelo) {
  const d = useDados(p)
  const a = useAcoes(p)
  const r = useRoteiro()
  const paradas: Parada[] = []
  for (const v of d.feitasHoje.slice(0, 10)) {
    const u = d.ativas.find((x) => x.id === v.unit_id)
    if (u) paradas.push({ id: 'v' + v.id, feito: true, titulo: u.name, sub: `${v.rooms.length} ambientes · concluída`, acao: 'Ver', fazer: () => a.ver(u, v) })
  }
  for (const c of d.resolvidosHoje.slice(0, 5)) paradas.push({ id: 'c' + c.id, feito: true, titulo: 'Chamado: ' + c.categoria_problema, sub: `${c.unidade_nome} · resolvido` })
  for (const v of p.rascunhos) {
    const u = d.ativas.find((x) => x.id === v.unit_id); if (!u) continue
    const g = progresso(v)
    paradas.push({ id: 'r' + v.id, titulo: u.name, sub: `Em andamento · ${g.f}/${g.t || '–'} ambientes`, acao: 'Continuar', fazer: () => a.continuar(u, v) })
  }
  const naFila = d.fila.filter((x) => r.ids.includes(x.u.id))
  if (pode(p, 'insp')) {
    const base = [...naFila, ...d.fila.filter((x) => !r.ids.includes(x.u.id)).slice(0, Math.max(0, 2 - naFila.length))]
    for (const x of base) paradas.push({ id: 'u' + x.u.id, titulo: x.u.name, sub: textoDias(x) + (x.sit ? ` · última: ${NOME_SIT[x.sit]}` : ''), acao: 'Começar', fazer: () => a.vistoriar(x.u) })
  }
  if (pode(p, 'res')) for (const c of d.meus.slice(0, 2)) paradas.push({ id: 'c' + c.id, titulo: 'Chamado: ' + c.categoria_problema, sub: `${c.unidade_nome}${atrasado(c) ? ' · atrasado' : ''}`, acao: 'Resolver', fazer: () => a.funcao('res') })
  const feitas = paradas.filter((x) => x.feito).length
  const faltam = paradas.length - feitas
  const agora = paradas.find((x) => !x.feito)
  const sug = pode(p, 'insp') ? d.fila.find((x) => !r.ids.includes(x.u.id) && !r.fora.includes(x.u.id) && !paradas.some((y) => y.id === 'u' + x.u.id)) : undefined
  return (
    <div className="im im-b">
      <div className="b-top">
        <small>{dataHoje()} · {p.nomeOrgao}</small>
        {p.voltar && <button type="button" className="b-vol" onClick={p.voltar}><Ic d="m15 6-6 6 6 6" t={15} /> Início</button>}
        <h3>{p.soInsp ? 'Seu roteiro de vistorias' : `${p.nome ? `${primeiro(p.nome)}, sua` : 'Sua'} missão de hoje`}</h3>
        <div className="b-pg">{paradas.slice(0, 12).map((x) => <i key={x.id} className={x.feito ? 'ok' : ''} />)}</div>
        <div className="b-meta"><span><b>{feitas}</b>feitas hoje</span><span><b>{faltam}</b>faltam</span><span><b>{d.noMes.length}</b>no mês</span></div>
      </div>
      <div className="im-cols b-cols">
        <div className="im-col b-cards">
          {paradas.length === 0 && <div className="b-stop"><span className="b-t"><b>Nada no roteiro agora</b><small>Use os botões abaixo para começar.</small></span></div>}
          <Limite itens={paradas} ini={6} max={12} classe="b-vm" render={(x) => {
            const n = paradas.indexOf(x) + 1
            return (
              <div key={x.id} className={'b-stop' + (x.feito ? ' ok' : x === agora ? ' ag' : '')}>
                <span className="b-n">{x.feito ? <Ic d={I.ok} t={16} /> : n}</span>
                <span className="b-t"><b>{x.titulo}</b><small>{x === agora ? 'Agora · ' : ''}{x.sub}</small></span>
                {x.fazer && x.acao && <button type="button" className="b-bt" onClick={x.fazer}>{x.acao}</button>}
              </div>
            )
          }} />
        </div>
        <div className="im-col">
          {sug && <div className="b-sug">
            <Ic d={I.brilho} t={16} /> <b>Sugestão:</b> {sug.u.name} ({textoDias(sug)}{sug.sit ? `, última ${NOME_SIT[sug.sit]}` : ''}).
            <div className="b-s2"><button type="button" className="b-sim" onClick={() => r.por(sug.u.id)}>Pôr no roteiro</button><button type="button" onClick={() => r.agoraNao(sug.u.id)}>Agora não</button></div>
          </div>}
          {!!formsDe(p).length && <div className="b-forms" id="b-forms">
            <div className="im-sec">FORMULÁRIOS<Ajuda chave="formularios" /></div>
            {formsDe(p).slice(0, 10).map((f) => (
              <button key={f.id} type="button" className="b-stop b-form" onClick={() => a.form(f.id)}>
                <span className="b-n"><Ic d={I.form} t={16} /></span><span className="b-t"><b>{f.nome}</b>{f.descricao && <small>{f.descricao}</small>}</span><Ic d={I.seta} t={16} />
              </button>
            ))}
          </div>}
        </div>
      </div>
      <div className="b-dock">
        {(pode(p, 'abrir') || pode(p, 'res')) && <button type="button" onClick={() => a.funcao(pode(p, 'res') ? 'res' : 'abrir')}><Ic d={I.res} /><span>Chamados</span></button>}
        {pode(p, 'insp') && <button type="button" className="b-big" onClick={() => (agora?.fazer ? agora.fazer() : a.funcao('insp'))}><Ic d={I.mais} /> {agora?.fazer ? agora.acao : 'Nova vistoria'}</button>}
        {pode(p, 'abrir') && <button type="button" onClick={() => a.funcao('abrir')}><Ic d={I.abrir} /><span>Abrir</span></button>}
        {!!formsDe(p).length && <button type="button" onClick={() => document.getElementById('b-forms')?.scrollIntoView({ behavior: 'smooth' })}><Ic d={I.form} /><span>Formulários</span></button>}
      </div>
    </div>
  )
}

// ======================= C · Placar de campo =======================
function ModeloC(p: PropsModelo) {
  const d = useDados(p)
  const a = useAcoes(p)
  type Aba = 'fazer' | 'pessimas' | 'regulares' | 'boas' | 'chamados' | 'forms'
  const abas: { id: Aba; n: number; t: string }[] = []
  if (pode(p, 'insp')) abas.push({ id: 'fazer', n: d.ativas.length - d.noMes.length, t: 'a fazer' }, { id: 'pessimas', n: d.pessimas.length, t: 'péssimas' })
  if (p.soInsp) abas.push({ id: 'regulares', n: d.info.filter((x) => x.sit === 'regular').length, t: 'regulares' }, { id: 'boas', n: d.info.filter((x) => x.sit === 'boa').length, t: 'boas' })
  if (pode(p, 'abrir') || pode(p, 'res')) abas.push({ id: 'chamados', n: pode(p, 'res') ? d.meus.length : d.abertos.length, t: 'chamados' })
  if (formsDe(p).length) abas.push({ id: 'forms', n: formsDe(p).length, t: 'formulários' })
  const [aba, setAba] = useState<Aba | undefined>(abas[0]?.id)
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState(false)
  const [mais, setMais] = useState(false)
  const termo = q.trim().toLowerCase()
  const base = aba === 'pessimas' ? d.pessimas : aba === 'regulares' ? d.info.filter((x) => x.sit === 'regular') : aba === 'boas' ? d.info.filter((x) => x.sit === 'boa') : termo ? d.info : [...d.info.filter((x) => x.rascunho), ...d.fila, ...d.info.filter((x) => x.noMes && !x.rascunho)]
  const lista = base.filter((x) => !termo || x.u.name.toLowerCase().includes(termo) || x.u.district?.toLowerCase().includes(termo))
  const vis = lista.slice(0, mais ? 20 : 8)
  return (
    <div className="im im-c">
      <Cab p={p} titulo={p.soInsp ? 'Inspeção' : 'Em campo'} sub={`${p.nome && !p.soInsp ? primeiro(p.nome) + ' · ' : ''}${d.mesNome}`} />
      {abas.length > 0 && <div className="c-tabs" style={{ '--n': abas.length } as CSSProperties}>
        {abas.map((x) => <button key={x.id} type="button" className={aba === x.id ? 'on' : ''} onClick={() => { setAba(x.id); setMais(false) }}><b>{x.n}</b>{x.t}</button>)}
      </div>}
      {aba !== 'chamados' && aba !== 'forms' && <>
        <label className="c-busca"><Ic d={I.busca} t={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar unidade ou bairro" /></label>
        <div className="c-grid">
          {vis.map((x) => {
            const acao = x.rascunho ? { t: `Continuar ${progresso(x.rascunho).f}/${progresso(x.rascunho).t || '–'}`, f: () => a.continuar(x.u, x.rascunho!) }
              : x.noMes && x.ultima ? { t: 'Ver vistoria', f: () => a.ver(x.u, x.ultima!) } : { t: 'Vistoriar', f: () => a.vistoriar(x.u) }
            return (
              <button key={x.u.id} type="button" className="c-u" style={{ '--s': x.sit ? COR_SIT[x.sit] : 'rgba(255,255,255,.25)' } as CSSProperties} onClick={acao.f}>
                <small>{x.rascunho ? 'rascunho' : textoDias(x)}{x.piorando ? ' · piorando' : ''}</small>
                <b>{x.u.name}</b>
                <span className="c-sem" title="Últimos 4 meses">{x.semaforo.map((s, i) => <i key={i} style={s ? { background: COR_SIT[s] } : undefined} />)}</span>
                <span className="c-ac">{acao.t}</span>
              </button>
            )
          })}
          {lista.length === 0 && <p className="c-vazio">Nenhuma unidade aqui.</p>}
        </div>
        {lista.length > 8 && !mais && <button type="button" className="im-vermais c-vm" onClick={() => setMais(true)}>Ver mais ({Math.min(lista.length, 20) - 8})</button>}
        {mais && lista.length > 20 && <button type="button" className="im-vermais c-vm" onClick={() => a.funcao('insp')}>Ver todas na lista de locais</button>}
      </>}
      {aba === 'chamados' && <div className="c-lista">
        {(pode(p, 'res') ? d.meus : d.abertos).length === 0 && <p className="c-vazio">Nenhum chamado em aberto.</p>}
        <Limite itens={pode(p, 'res') ? d.meus : d.abertos} ini={5} render={(c) => (
          <button key={c.id} type="button" className="c-li" onClick={() => a.funcao(pode(p, 'res') ? 'res' : 'abrir')}>
            <span className={'c-dot' + (atrasado(c) ? ' at' : '')} /><span className="c-t"><b>{c.categoria_problema} · {c.ambiente}</b><small>{c.unidade_nome}{atrasado(c) ? ' · atrasado' : ''}</small></span><Ic d={I.seta} t={16} />
          </button>
        )} />
      </div>}
      {aba === 'forms' && <div className="c-lista">
        {formsDe(p).slice(0, 10).map((f) => (
          <button key={f.id} type="button" className="c-li" onClick={() => a.form(f.id)}>
            <span className="c-dot fm" /><span className="c-t"><b>{f.nome}</b>{f.descricao && <small>{f.descricao}</small>}</span><Ic d={I.seta} t={16} />
          </button>
        ))}
      </div>}
      {(p.funcoes.length > 0 || !!formsDe(p).length) && <div className="c-fab-area">
        {menu && <div className="c-menu">
          {pode(p, 'insp') && <button type="button" onClick={() => a.funcao('insp')}><Ic d={I.insp} /> Vistoria</button>}
          {pode(p, 'abrir') && <button type="button" onClick={() => a.funcao('abrir')}><Ic d={I.abrir} /> Abrir chamado</button>}
          {pode(p, 'res') && <button type="button" onClick={() => a.funcao('res')}><Ic d={I.res} /> Resolver chamados</button>}
          {!!formsDe(p).length && <button type="button" onClick={() => { setAba('forms'); setMenu(false) }}><Ic d={I.form} /> Formulário</button>}
        </div>}
        <button type="button" className="c-fab" aria-expanded={menu} onClick={() => (p.soInsp ? a.funcao('insp') : setMenu(!menu))}><Ic d={I.mais} t={20} /> {p.soInsp ? 'Nova vistoria' : 'Novo'}</button>
      </div>}
    </div>
  )
}

// ======================= D · Agenda da semana =======================
type Evento = { hora: string; tipo: string; titulo: string; sub: string; cor: string; fazer?: () => void; acao?: string }
const DIAS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX']
function inicioSemana() { const d = new Date(); d.setHours(12, 0, 0, 0); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d }
function semanaNum() { const d = new Date(); const j = new Date(d.getFullYear(), 0, 1); return Math.ceil(((d.getTime() - j.getTime()) / DIA + j.getDay() + 1) / 7) }
function ModeloD(p: PropsModelo) {
  const d = useDados(p)
  const a = useAcoes(p)
  const seg = inicioSemana()
  const hojeIdx = Math.min(4, Math.max(0, (new Date().getDay() + 6) % 7))
  const fimDeSemana = new Date().getDay() === 0 || new Date().getDay() === 6
  const chave = 'semana-' + seg.toISOString().slice(0, 10)
  const [plano, setPlano] = useState<Record<number, number[]> | null>(() => { try { return JSON.parse(localStorage.getItem(chave) ?? 'null') } catch { return null } })
  const [dia, setDia] = useState(hojeIdx)
  // semana sugerida: 2 unidades por dia útil que falta, as péssimas primeiro
  const sugerido = useMemo(() => {
    const ordem = [...d.fila].sort((x, y) => (y.sit === 'pessima' ? 1 : 0) - (x.sit === 'pessima' ? 1 : 0) || y.prioridade - x.prioridade)
    const m: Record<number, number[]> = {}
    let k = 0
    for (let i = fimDeSemana ? 0 : hojeIdx; i < 5; i++) m[i] = ordem.slice(k, (k += 2)).map((x) => x.u.id)
    return m
  }, [d.fila, hojeIdx, fimDeSemana])
  const usado = plano ?? sugerido
  const aceitar = () => { setPlano(sugerido); try { localStorage.setItem(chave, JSON.stringify(sugerido)) } catch { /* sem armazenamento */ } }
  const nSug = Object.values(sugerido).flat().length
  const nPess = Object.values(sugerido).flat().filter((id) => d.pessimas.some((x) => x.u.id === id)).length
  const eventos = (i: number): Evento[] => {
    const ev: Evento[] = []
    if (i === hojeIdx && !fimDeSemana) {
      for (const v of p.rascunhos.slice(0, 3)) {
        const u = d.ativas.find((x) => x.id === v.unit_id); if (!u) continue
        ev.push({ hora: 'agora', tipo: 'EM ANDAMENTO', titulo: u.name, sub: `${progresso(v).f}/${progresso(v).t || '–'} ambientes`, cor: '#e8b64a', fazer: () => a.continuar(u, v), acao: 'Continuar' })
      }
    }
    const horas = ['08:00', '10:00']
    if (pode(p, 'insp')) (usado[i] ?? []).forEach((id, j) => {
      const x = d.info.find((y) => y.u.id === id); if (!x) return
      const feita = x.noMes && x.dias !== null && x.dias <= 7
      ev.push({ hora: horas[j] ?? '', tipo: feita ? 'FEITA' : 'VISTORIA', titulo: x.u.name, sub: textoDias(x) + (x.piorando ? ' · piorando' : x.sit ? ` · última: ${NOME_SIT[x.sit]}` : ''), cor: feita ? COR_SIT.boa : x.sit === 'pessima' ? COR_SIT.pessima : '#7b6cff', fazer: feita ? undefined : () => a.vistoriar(x.u), acao: 'Começar' })
    })
    if (i === hojeIdx && pode(p, 'res')) for (const c of d.meus.slice(0, 2)) ev.push({ hora: '13:00', tipo: 'CHAMADO', titulo: 'Resolver: ' + c.categoria_problema, sub: `${c.unidade_nome}${atrasado(c) ? ' · atrasado' : ''}`, cor: '#ff8a4c', fazer: () => a.funcao('res'), acao: 'Resolver' })
    if (formsDe(p).length && i === hojeIdx) { const f = formsDe(p)[0]; ev.push({ hora: '14:00', tipo: 'FORMULÁRIO', titulo: f.nome, sub: f.descricao ?? 'Formulário de campo', cor: '#22c3ee', fazer: () => a.form(f.id), acao: 'Abrir' }) }
    return ev
  }
  const lista = eventos(dia)
  const agora = eventos(hojeIdx).find((e) => e.fazer)
  return (
    <div className="im im-d">
      <Cab p={p} titulo={p.soInsp ? 'Semana de vistorias' : `${saudacao()}${p.nome ? `, ${primeiro(p.nome)}` : ''}`} sub={`semana ${semanaNum()}`} />
      <div className="d-dias">
        {DIAS.map((n, i) => { const dt = new Date(seg); dt.setDate(seg.getDate() + i); return (
          <button key={n} type="button" className={dia === i ? 'on' : ''} onClick={() => setDia(i)}>{n}<b>{dt.getDate()}</b>{eventos(i).length > 0 && <i />}</button>
        ) })}
      </div>
      <div className="im-cols">
        <div className="im-col">
          {pode(p, 'insp') && !plano && nSug > 0 && <div className="d-ia">
            <Ic d={I.brilho} t={16} /> <b>Semana sugerida:</b> {nSug} unidade(s), escolhidas pelo tempo sem vistoria{nPess ? `; ${nPess} péssima(s) vêm primeiro` : ''}.
            <button type="button" onClick={aceitar}>Aceitar</button>
          </div>}
          {plano && <div className="d-ia ok"><Ic d={I.ok} t={16} /> Semana aceita. <button type="button" onClick={() => { setPlano(null); try { localStorage.setItem(chave, 'null') } catch { /* sem armazenamento */ } }}>Sugerir de novo</button></div>}
          <div className="d-tl">
            {lista.length === 0 && <div className="d-ev livre"><span className="d-h">livre</span><b>Nada marcado neste dia</b>{pode(p, 'insp') && <button type="button" className="d-link" onClick={() => a.funcao('insp')}>Escolher uma unidade</button>}</div>}
            {lista.slice(0, 10).map((e, k) => (
              <div key={k} className="d-ev" style={{ '--c': e.cor } as CSSProperties}>
                <span className="d-h">{e.hora}{e.tipo ? ' · ' + e.tipo : ''}</span>
                <b>{e.titulo}</b><small>{e.sub}</small>
                {e.fazer && <button type="button" className="d-link" onClick={e.fazer}>{e.acao} <Ic d={I.seta} t={14} /></button>}
              </div>
            ))}
          </div>
        </div>
        <div className="im-col">
          {!p.soInsp && p.funcoes.length > 0 && <div className="d-atalhos">
            {p.funcoes.map((f) => <button key={f} type="button" onClick={() => a.funcao(f)}><Ic d={I[f]} /> {NOME_F[f]}</button>)}
          </div>}
          {!!formsDe(p).length && <>
            <div className="im-sec">FORMULÁRIOS<Ajuda chave="formularios" /></div>
            <div className="d-atalhos">{formsDe(p).slice(0, 10).map((f) => <button key={f.id} type="button" onClick={() => a.form(f.id)}><Ic d={I.form} /> {f.nome}</button>)}</div>
          </>}
        </div>
      </div>
      {agora && <button type="button" className="d-bt" onClick={agora.fazer}><Ic d={I.play} t={16} /> <span>{agora.acao} · {agora.titulo}</span></button>}
    </div>
  )
}
