import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { atrasado, emAberto, ordenarFila, ouvirChamados, type Chamado } from './lib/chamados'
import { semAcento, type Perfil, type Unidade, type Vistoria } from './lib/modelo'
import { carregarUsuarios } from './lib/armazenamento'
import { DEMO } from './lib/firebase'
import { Cartao, NovoChamado, exemplos } from './Chamados'
import { BotaoRelatorio, relatorioChamados } from './RelatorioGeral'
import { definirNumeros } from './Atualizar'

/*
 * Mesa de Operação (pedido do dono em 29/11): Inspeção, Abrir chamado e Resolver chamados, cada um numa tela só.
 * Quem tem as 3 permissões vê as 3 juntas no computador; no celular troca a função no topo.
 * O layout muda com a aparência escolhida (Institucional = colunas, Grafite = mesa de controle, Papel e tinta = índice e foco).
 * Visual sério e institucional: sem emoji, sem degradê, ícones de traço.
 */
type Funcao = 'insp' | 'abrir' | 'res'

const P: Record<string, ReactNode> = {
  sirene: <><path d="M7 15a5 5 0 0 1 10 0" /><path d="M4 19h16" /><path d="M12 6v2M5.6 8.6l1.4 1.4M18.4 8.6l-1.4 1.4" /></>,
  insp: <><path d="M9 4h6v3H9z" /><path d="M15 5h3v15H6V5h3" /><path d="m9 13 2 2 4-4" /></>,
  abrir: <><circle cx="12" cy="12" r="8.5" /><path d="M12 8v8M8 12h8" /></>,
  res: <path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z" />,
  bus: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>,
  pin: <><path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z" /><circle cx="12" cy="11" r="2" /></>,
  seta: <path d="m9 6 6 6-6 6" />,
  casa: <><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></>,
  escola: <><path d="M3 9l9-5 9 5-9 5z" /><path d="M7 11v5c3 2 7 2 10 0v-5" /></>,
  grafico: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  doc: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /></>,
  pessoas: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2" /></>,
  pasta: <><path d="M3 6h6l2 2h10v11H3z" /></>,
  editar: <><path d="M4 20h4L19 9l-4-4L4 16z" /></>,
  mais: <path d="M4 7h16M4 12h16M4 17h16" />,
  troca: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  volta: <path d="m15 6-6 6 6 6" />,
  lixo: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  clipe: <path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7" />,
  balao: <path d="M4 5h16v11H9l-5 4z" />,
  alerta: <><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.5" /></>,
  trofeu: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" /></>,
  mapa: <><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  caixa: <><path d="M3 12h5l1 3h6l1-3h5" /><path d="M5 5h14l2 7v7H3v-7z" /></>,
  check: <path d="m5 12 4.5 4.5L19 7" />,
  relogio: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
  play: <path d="M8 5.5v13l10-6.5z" />,
  microfone: <><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  parar: <rect x="7" y="7" width="10" height="10" rx="1.5" />,
  lapis: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  proximo: <path d="M6 6l7 6-7 6zM17 6v12" />,
  anterior: <path d="M18 6l-7 6 7 6zM7 6v12" />,
}
export function Icone({ n, t = 18 }: { n: string; t?: number }) {
  return <svg className="ico" width={t} height={t} viewBox="0 0 24 24" aria-hidden="true">{P[n]}</svg>
}

const NOMES: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir chamado', res: 'Resolver chamados' }
const CURTO: Record<Funcao, string> = { insp: 'Inspeção', abrir: 'Abrir', res: 'Resolver' }

function prazoTexto(c: Chamado, agora = Date.now()) {
  const d = c.prazo - agora
  if (d < 0) return `atrasado ${Math.ceil(-d / 864e5)} d`
  if (d < 864e5) return `vence em ${Math.max(1, Math.round(d / 36e5))} h`
  return `vence em ${Math.ceil(d / 864e5)} d`
}
const STATUS: Record<string, string> = { aberto: 'Aberto', andamento: 'Em andamento', resolvido: 'Resolvido', cancelado: 'Cancelado' }

function Linha({ c, abrir, mostrarStatus }: { c: Chamado; abrir: () => void; mostrarStatus?: boolean }) {
  return (
    <button className="ms-ch" onClick={abrir}>
      {c.foto_antes?.url ? <span className="ms-foto" style={{ backgroundImage: `url("${c.foto_antes.url}")` }} /> : <span className="ms-foto vazia" />}
      <span className="ms-ch-t">
        <span className={'ms-pill p-' + c.prioridade.toLowerCase()}>{c.prioridade.toUpperCase()}</span>
        <b>{c.descricao || `${c.categoria_problema} em ${c.ambiente}`}</b>
        <small>{c.unidade_nome} · {c.ambiente}</small>
      </span>
      <span className={'ms-prazo' + (atrasado(c) ? ' at' : '')}>{mostrarStatus && !emAberto(c) ? STATUS[c.status] : prazoTexto(c)}</span>
    </button>
  )
}

export function Mesa({ perfil, unidades, vistorias, mods, admin, abrirVisita, irPara }: {
  perfil: Perfil | null; unidades: Unidade[]; vistorias: Vistoria[]; mods: { inspecao: boolean; abrir: boolean; resolver: boolean }; admin: boolean
  abrirVisita: (u: Unidade, v?: Vistoria) => void; irPara: (t: 'chamados' | 'unidades') => void
}) {
  const funcoes = ([mods.inspecao && 'insp', mods.abrir && 'abrir', mods.resolver && 'res'].filter(Boolean)) as Funcao[]
  const [ativa, setAtiva] = useState<Funcao>(() => {
    try { const f = sessionStorage.getItem('mesa-funcao') as Funcao; if (f && funcoes.includes(f)) return f } catch { /* sem armazenamento */ }
    return funcoes[0] ?? 'abrir'
  })
  useEffect(() => { try { sessionStorage.setItem('mesa-funcao', ativa) } catch { /* sem armazenamento */ } }, [ativa])
  const [lista, setLista] = useState<Chamado[] | null>(DEMO ? exemplos() : null)
  const [aberto, setAberto] = useState('')
  const [aviso, setAviso] = useState('')
  const [form, setForm] = useState(0)
  const [busca, setBusca] = useState('')
  const [equipe, setEquipe] = useState<Perfil[]>([])
  useEffect(() => (DEMO ? undefined : ouvirChamados(setLista)), [])
  useEffect(() => { if (admin && !DEMO) void carregarUsuarios().then(setEquipe).catch(() => undefined) }, [admin])

  const visiveis = useMemo(() => (lista ?? []).filter((c) => c.status !== 'cancelado' && (mods.resolver || c.aberto_por === perfil?.id)), [lista, mods.resolver, perfil?.id])
  const fila = useMemo(() => ordenarFila(visiveis.filter(emAberto)), [visiveis])
  const urgentes = fila.filter((c) => c.prioridade === 'Urgente').length
  const atrasados = fila.filter((c) => atrasado(c)).length
  const hoje = visiveis.filter((c) => c.status === 'resolvido' && (c.resolvido_em ?? 0) > new Date().setHours(0, 0, 0, 0)).length
  const meus = useMemo(() => (lista ?? []).filter((c) => c.aberto_por === perfil?.id).sort((a, b) => b.aberto_em - a.aberto_em).slice(0, 5), [lista, perfil?.id])
  useEffect(() => {
    if (mods.resolver) definirNumeros([
      { rotulo: 'Na fila', numero: fila.length, texto: 'chamados para resolver' },
      { rotulo: 'Urgentes', numero: urgentes, cor: '#B42318', texto: 'com prioridade urgente' },
      { rotulo: 'Resolvidos hoje', numero: hoje, cor: '#1E6B3A', texto: 'chamados fechados hoje' },
    ])
  }, [mods.resolver, fila.length, urgentes, hoje])

  const rascunho = vistorias.filter((v) => v.status === 'draft' && (DEMO || v.owner === perfil?.id))
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))[0]
  const uRasc = rascunho && unidades.find((u) => u.id === rascunho.unit_id)
  const achadas = busca.trim().length >= 2
    ? unidades.filter((u) => !u.arquivada && semAcento(u.name + ' ' + u.district + ' ' + u.cnes).includes(semAcento(busca))).slice(0, 6)
    : []
  const contagem: Record<Funcao, string> = {
    insp: rascunho ? '1 visita em andamento' : 'nenhuma visita aberta',
    abrir: `${meus.filter(emAberto).length} aberto(s) por você`,
    res: `${fila.length} na fila · ${urgentes} urgente(s)`,
  }

  const cAberto = aberto ? (lista ?? []).find((c) => c.id === aberto) : undefined

  const inspecao = (
    <section className="ms-painel ms-insp" data-f="insp">
      <div className="ms-cab"><h2><Icone n="insp" /> Inspeção</h2><small>Uma visita por vez, ambiente por ambiente</small></div>
      <div className="ms-corpo">
        {rascunho && uRasc ? (() => {
          const total = rascunho.rooms.length, feitos = rascunho.rooms.filter((r) => r.situacao).length
          return (
            <div className="ms-cartao">
              <div className="ms-ent"><span className="ms-rot">Visita em andamento</span><small>{new Date(rascunho.inspected_on + 'T12:00:00').toLocaleDateString('pt-BR')}</small></div>
              <h3 className="ms-escola">{uRasc.name}</h3>
              <small className="ms-onde"><Icone n="pin" t={14} /> {uRasc.district} · {feitos} de {total} ambiente(s) avaliado(s)</small>
              <div className="ms-barra"><i style={{ width: `${total ? Math.round((feitos / total) * 100) : 0}%` }} /></div>
              <div className="ms-ambs">
                {rascunho.rooms.slice(0, 8).map((r) => (
                  <button key={r.id} className="ms-amb" onClick={() => abrirVisita(uRasc, rascunho)}>
                    <b>{r.name}</b>
                    <span className="ms-est">{(['Bom', 'Regular', 'Péssimo'] as const).map((s) => <i key={s} className={r.situacao === s ? 'on s-' + s[0].toLowerCase() : ''}>{s}</i>)}</span>
                  </button>
                ))}
                {rascunho.rooms.length > 8 && <small>e mais {rascunho.rooms.length - 8} ambiente(s)</small>}
              </div>
              <button className="primary ms-grande" onClick={() => abrirVisita(uRasc, rascunho)}>Continuar visita</button>
            </div>
          )
        })() : (
          <div className="ms-cartao">
            <span className="ms-rot">Começar uma visita</span>
            <label className="ms-campo"><Icone n="bus" /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome da escola, bairro ou INEP" aria-label="Buscar escola" /></label>
            {achadas.map((u) => (
              <button key={u.id} className="ms-escola-linha" onClick={() => abrirVisita(u)}>
                <span><b>{u.name}</b><small>{u.district}</small></span><span className="ms-acao">Começar <Icone n="seta" t={16} /></span>
              </button>
            ))}
            {busca.trim().length < 2 && <small className="ms-dica">Digite pelo menos 2 letras para achar a escola.</small>}
            <button className="ms-link" onClick={() => irPara('unidades')}>Ver todas as escolas <Icone n="seta" t={16} /></button>
          </div>
        )}
      </div>
    </section>
  )

  const abrir = (
    <section className="ms-painel ms-abrir" data-f="abrir">
      <div className="ms-cab"><h2><Icone n="abrir" /> Abrir chamado</h2><small>Registre o problema com foto</small></div>
      <div className="ms-corpo">
        <NovoChamado key={form} embutido unidades={unidades} fechar={(m) => { if (m) { setAviso(m); setForm((n) => n + 1) } }} />
        {!mods.resolver && meus.length > 0 && (
          <div className="ms-cartao">
            <span className="ms-rot">Meus chamados</span>
            {meus.map((c) => <Linha key={c.id} c={c} abrir={() => setAberto(c.id)} mostrarStatus />)}
            <button className="ms-link" onClick={() => irPara('chamados')}>Ver todos <Icone n="seta" t={16} /></button>
          </div>
        )}
      </div>
    </section>
  )

  const resolver = (
    <section className="ms-painel ms-res" data-f="res">
      <div className="ms-cab"><h2><Icone n="res" /> Resolver chamados</h2><small>Fila por urgência e prazo</small></div>
      <div className="ms-corpo">
        <div className="ms-nums">
          <div><span className="ms-rot">Urgentes</span><b className={urgentes ? 'at' : ''}>{urgentes}</b></div>
          <div><span className="ms-rot">Atrasados</span><b className={atrasados ? 'at' : ''}>{atrasados}</b></div>
          <div><span className="ms-rot">Na fila</span><b>{fila.length}</b></div>
          <div className="ms-num-extra"><span className="ms-rot">Resolvidos hoje</span><b>{hoje}</b></div>
        </div>
        <div className="ms-cartao ms-fila">
          {lista === null && !DEMO && <small className="ms-dica">Carregando…</small>}
          {lista !== null && !fila.length && <small className="ms-dica">Nenhum chamado na fila agora.</small>}
          {fila.slice(0, 8).map((c) => <Linha key={c.id} c={c} abrir={() => setAberto(c.id)} />)}
        </div>
        <button className="ms-link" onClick={() => irPara('chamados')}>Todos os chamados, inclusive resolvidos <Icone n="seta" t={16} /></button>
      </div>
    </section>
  )

  const paineis: Record<Funcao, ReactNode> = { insp: inspecao, abrir, res: resolver }

  return (
    <div className={'mesa n' + funcoes.length} data-ativa={ativa}>
      <div className="ms-topo">
        <div>
          <span className="ms-rot">Operação</span>
          <h1>{funcoes.length > 1 ? 'Mesa de trabalho' : NOMES[funcoes[0] ?? 'abrir']}</h1>
        </div>
        {(mods.resolver || mods.abrir) && <BotaoRelatorio classe="ms-rel" rotulo={<><Icone n="doc" t={14} /> Gerar relatório</>} gerar={(d) => relatorioChamados(visiveis, d, mods.resolver ? 'Chamados' : 'Meus chamados', perfil?.name || perfil?.email)} />}
      </div>
      {funcoes.length > 1 && (
        <div className="ms-troca" role="tablist" aria-label="Função">
          {funcoes.map((f, i) => (
            <button key={f} role="tab" aria-selected={ativa === f} className={ativa === f ? 'on' : ''} onClick={() => setAtiva(f)}>
              <span className="ms-num">{String(i + 1).padStart(2, '0')}</span>
              <span className="ms-troca-t"><b>{CURTO[f]}</b><small>{contagem[f]}</small></span>
            </button>
          ))}
        </div>
      )}
      {aviso && <p role="status" className="ms-aviso" onClick={() => setAviso('')}>{aviso}</p>}
      <div className="ms-grade">
        {funcoes.map((f) => <div key={f} className={'ms-slot ms-slot-' + f + (ativa === f ? ' on' : '')}>{paineis[f]}</div>)}
      </div>
      {cAberto && (
        <div className="rz-folha" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setAberto('') }}>
          <div className="rz-folha-corpo">
            <button className="quiet rz-fechar" onClick={() => setAberto('')} aria-label="Fechar">✕</button>
            <Cartao c={cAberto} perfil={perfil} admin={admin} equipe={equipe} aviso={(m) => { setAviso(m); if (/resolvid/i.test(m)) setAberto('') }} />
          </div>
        </div>
      )}
    </div>
  )
}
