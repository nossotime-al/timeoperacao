import { Ajuda } from './Ajuda'
import { useEffect, useMemo, useState } from 'react'
import {
  PRIORIDADES_CHAMADO, abrirChamado, atrasado, cancelar, distribuir, emAberto, iniciar, ordenarFila, ouvirChamados, podeResolver,
  reincidente, resolver, resumoChamados, editarChamado, reabrir, vezes, type Chamado, type Prioridade,
} from './lib/chamados'
import { AMBIENTES_SUGERIDOS, CATEGORIAS_PROBLEMA, modulosDe, semAcento, type Perfil, type Unidade } from './lib/modelo'
import { carregarUsuarios } from './lib/armazenamento'
import { carimbarComDados, localizacao } from './lib/imagem'
import { DEMO, DEMO_MODS, traduzirErro } from './lib/firebase'
import { RESOLVE } from './lib/app'
import { definirNumeros } from './Atualizar'
import { Resolucao } from './Resolucao'
import { Icone } from './Mesa'
import { varianteInicio } from './Inicio'
import { BotaoRelatorio, relatorioChamados } from './RelatorioGeral'
import { SITE_RESOLVE } from './lib/navegacao'

/*
 * Tela de Chamados · Modelo B (escolhido pelo dono em 29/11): abas Abertos / Fazendo / Resolvidos,
 * cada chamado com a foto "antes" e a foto "depois" lado a lado.
 * Verde = vê e resolve (ADM e operador de chamados). Vermelho = só vê.
 */
export type PreChamado = {
  unidade: Unidade; ambiente: string; categoria?: string; situacao?: 'Regular' | 'Péssimo'; descricao: string; fotoUrl?: string; inspecao_id?: string
}
type Aba = 'aberto' | 'andamento' | 'resolvido'

const quando = (ms: number) => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
function prazoTexto(c: Chamado) {
  const d = c.prazo - Date.now()
  if (d < 0) return `atrasado ${Math.ceil(-d / 86400e3)} d`
  if (d < 86400e3) return `vence em ${Math.max(1, Math.round(d / 3600e3))} h`
  return `vence em ${Math.ceil(d / 86400e3)} d`
}

function Foto({ url, rotulo, vazio }: { url?: string; rotulo: string; vazio: string }) {
  return url
    ? <a className="ch-foto" href={url} target="_blank" rel="noopener noreferrer" style={{ backgroundImage: `url("${url}")` }}><span>{rotulo}</span></a>
    : <div className="ch-foto vazia"><span>{vazio}</span></div>
}

function Selos({ c, so }: { c: Chamado; so: boolean }) {
  return (
    <div className="ch-selos">
      <span className={'ch-tag p-' + c.prioridade.toLowerCase()}>{c.prioridade.toUpperCase()}</span>
      {reincidente(c) && <span className="ch-tag reinc">REINCIDENTE · {vezes(c)}ª VEZ</span>}
      {atrasado(c) && <span className="ch-tag atras">ATRASADO</span>}
      {so && emAberto(c) && <span className="ch-tag so">SÓ VER</span>}
    </div>
  )
}

/** Escolher foto pela câmera; já sai com carimbo (data, hora, escola, GPS). */
async function fotoCarimbada(arq: File, escola: string, ambiente: string) {
  const r = await carimbarComDados(arq, escola, ambiente, await localizacao())
  return { blob: r.arq, geo: r.onde ?? undefined }
}

export function NovoChamado({ unidades, pre, fechar, embutido }: { unidades: Unidade[]; pre?: PreChamado; fechar: (msg?: string) => void; embutido?: boolean }) {
  const [unidadeId, setUnidadeId] = useState<number | ''>(pre?.unidade.id ?? '')
  const [busca, setBusca] = useState('')
  const [ambiente, setAmbiente] = useState(pre?.ambiente ?? '')
  const [categoria, setCategoria] = useState(pre?.categoria ?? '')
  const [prioridade, setPrioridade] = useState<Prioridade>(pre?.situacao === 'Péssimo' ? 'Urgente' : 'Regular')
  const [descricao, setDescricao] = useState(pre?.descricao ?? '')
  const [foto, setFoto] = useState<{ blob: Blob; geo?: { lat: number; lng: number } } | null>(null)
  const [previa, setPrevia] = useState(pre?.fotoUrl ?? '')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const u = unidades.find((x) => x.id === unidadeId)
  const achadas = busca.trim().length >= 2 ? unidades.filter((x) => !x.arquivada && semAcento(x.name).includes(semAcento(busca))).slice(0, 8) : []

  async function enviar() {
    setErro('')
    if (!u) return setErro('Escolha a escola.')
    if (!ambiente.trim()) return setErro('Escolha o ambiente.')
    if (!categoria) return setErro('Escolha o tipo de problema.')
    if (descricao.trim().length < 5) return setErro('Escreva em poucas palavras qual é o problema.')
    if (!foto && !pre?.fotoUrl) return setErro('Tire a foto "antes".')
    setOcupado(true)
    try {
      const r = await abrirChamado({
        unidade_id: u.id, unidade_nome: u.name, ambiente: ambiente.trim(), categoria_problema: categoria, situacao_ambiente: pre?.situacao,
        descricao, prioridade, inspecao_id: pre?.inspecao_id, geo: foto?.geo,
        foto_antes: foto?.blob ?? (pre?.fotoUrl ? { url: pre.fotoUrl, path: '', em: Date.now() } : undefined),
      })
      fechar(r.naFila
        ? 'Sem internet: o chamado ficou guardado neste celular, com a foto. Ele é aberto sozinho quando a internet voltar.'
        : r.reincidente
        ? 'Já havia um chamado aberto para este ambiente e este problema. Registrei como REINCIDÊNCIA nele, sem duplicar.'
        : 'Chamado aberto. Ele já aparece em "Abertos".')
    } catch (e) { setErro(traduzirErro(e)); setOcupado(false) }
  }

  return (
    <div className="panel ch-form">
      {!embutido && <div className="row" style={{ justifyContent: 'space-between' }}><h2>Novo chamado<Ajuda chave="novo-chamado" /></h2><button className="quiet" onClick={() => fechar()}>✕</button></div>}
      {pre ? <p className="dica">{pre.unidade.name} · {pre.ambiente}{pre.situacao ? ` · ${pre.situacao}` : ''}</p> : (
        <>
          <p className="ch-rot">Escola</p>
          {u ? <div className="row"><b>{u.name}</b><button className="quiet" onClick={() => { setUnidadeId(''); setBusca('') }}>trocar</button></div> : (
            <>
              <input className="busca-campo" placeholder="Digite parte do nome da escola" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <div className="chips">{achadas.map((x) => <button key={x.id} className="chip" onClick={() => setUnidadeId(x.id)}>{x.name}</button>)}</div>
            </>
          )}
          <p className="ch-rot">Ambiente</p>
          <div className="chips">{AMBIENTES_SUGERIDOS.slice(0, 9).map((a) => <button key={a} className={'chip' + (ambiente === a ? ' ativo' : '')} onClick={() => setAmbiente(a)}>{a}</button>)}</div>
        </>
      )}
      <p className="ch-rot">Tipo de problema</p>
      <div className="chips">{CATEGORIAS_PROBLEMA.map((c) => <button key={c} className={'chip' + (categoria === c ? ' ativo' : '')} onClick={() => setCategoria(c)}>{c}</button>)}</div>
      <p className="ch-rot">Prioridade</p>
      <div className="chips">{PRIORIDADES_CHAMADO.map((p) => <button key={p.p} className={'chip ch-pri p-' + p.p.toLowerCase() + (prioridade === p.p ? ' ativo' : '')} onClick={() => setPrioridade(p.p)}>{p.p} · {p.dias} d</button>)}</div>
      <p className="ch-rot">O que está acontecendo</p>
      <textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: vazamento no vaso, molhando o piso" />
      <p className="ch-rot">Foto "antes"</p>
      <div className="ch-fotos um">
        {previa ? <Foto url={previa} rotulo="ANTES" vazio="" /> : <div className="ch-foto vazia"><span>Sem foto ainda</span></div>}
      </div>
      <label className="btn">{previa ? 'Trocar foto' : 'Tirar foto'}
        <input hidden type="file" accept="image/*" capture="environment" onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return
          const r = await fotoCarimbada(f, u?.name ?? '', ambiente); setFoto(r); setPrevia(URL.createObjectURL(r.blob))
        }} />
      </label>
      {erro && <p className="error">{erro}</p>}
      <button className="primary grande" disabled={ocupado} onClick={() => void enviar()}>{ocupado ? 'Abrindo…' : 'Abrir chamado'}</button>
    </div>
  )
}

function Resolver({ c, fechar }: { c: Chamado; fechar: (msg?: string) => void }) {
  const [relato, setRelato] = useState('')
  const [foto, setFoto] = useState<{ blob: Blob; geo?: { lat: number; lng: number } } | null>(null)
  const [previa, setPrevia] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  return (
    <div className="ch-resolver">
      <p className="ch-rot">Foto "depois" (obrigatória)<Ajuda chave="resolver" /></p>
      <label className="btn">{previa ? 'Trocar foto' : 'Tirar foto do serviço feito'}
        <input hidden type="file" accept="image/*" capture="environment" onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return
          const r = await fotoCarimbada(f, c.unidade_nome, c.ambiente); setFoto(r); setPrevia(URL.createObjectURL(r.blob))
        }} />
      </label>
      {previa && <div className="ch-fotos um"><Foto url={previa} rotulo="DEPOIS" vazio="" /></div>}
      <p className="ch-rot">O que foi feito (obrigatório)</p>
      <textarea rows={3} value={relato} onChange={(e) => setRelato(e.target.value)} placeholder="Ex.: troquei o sifão e a vedação do vaso; testado sem vazamento." />
      {erro && <p className="error">{erro}</p>}
      <div className="row">
        <button className="primary ok" disabled={ocupado} onClick={async () => {
          setErro('')
          if (!foto) return setErro('Tire a foto "depois".')
          if (relato.trim().length < 10) return setErro('Escreva o que foi feito (foto sozinha não basta).')
          setOcupado(true)
          try { const r = await resolver(c.id, relato, foto.blob, foto.geo); fechar(r.naFila ? 'Sem internet: a resolução ficou guardada neste celular, com a foto. Ela é enviada sozinha quando a internet voltar.' : 'Chamado resolvido.') } catch (e) { setErro(traduzirErro(e)); setOcupado(false) }
        }}>{ocupado ? 'Enviando…' : 'Concluir'}</button>
        <button onClick={() => fechar()}>Voltar</button>
      </div>
    </div>
  )
}

function Distribuir({ c, equipe, fechar }: { c: Chamado; equipe: Perfil[]; fechar: (msg?: string) => void }) {
  const [uid, setUid] = useState(c.responsavel_uid ?? '')
  const [pri, setPri] = useState<Prioridade>(c.prioridade)
  const [dias, setDias] = useState(0)
  return (
    <div className="ch-resolver">
      <p className="ch-rot">Quem vai resolver</p>
      <div className="chips">{equipe.filter((p) => p.ativo && podeResolver(p)).map((p) => (
        <button key={p.id} className={'chip' + (uid === p.id ? ' ativo' : '')} onClick={() => setUid(p.id)}>{p.name || p.email}</button>
      ))}</div>
      <p className="ch-rot">Prioridade</p>
      <div className="chips">{PRIORIDADES_CHAMADO.map((p) => <button key={p.p} className={'chip ch-pri p-' + p.p.toLowerCase() + (pri === p.p ? ' ativo' : '')} onClick={() => setPri(p.p)}>{p.p}</button>)}</div>
      <p className="ch-rot">Novo prazo</p>
      <div className="chips">{[0, 1, 2, 3, 5, 7, 15].map((d) => <button key={d} className={'chip' + (dias === d ? ' ativo' : '')} onClick={() => setDias(d)}>{d ? `${d} dia${d > 1 ? 's' : ''}` : 'manter'}</button>)}</div>
      <div className="row">
        <button className="primary" onClick={async () => {
          const p = equipe.find((x) => x.id === uid)
          await distribuir(c.id, { responsavel_uid: p?.id, responsavel_nome: p ? (p.name || p.email) : undefined, prioridade: pri, prazo: dias ? Date.now() + dias * 86400e3 : undefined })
          fechar('Chamado distribuído.')
        }}>Salvar</button>
        <button onClick={() => fechar()}>Voltar</button>
      </div>
    </div>
  )
}

function EditarChamado({ c, fechar }: { c: Chamado; fechar: (msg?: string) => void }) {
  const [descricao, setDescricao] = useState(c.descricao)
  const [ambiente, setAmbiente] = useState(c.ambiente)
  const [categoria, setCategoria] = useState(c.categoria_problema)
  const [pri, setPri] = useState<Prioridade>(c.prioridade)
  const [prazo, setPrazo] = useState(new Date(c.prazo - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 10))
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  return (
    <div className="ch-resolver">
      <p className="ch-rot">Descrição</p>
      <textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      <p className="ch-rot">Ambiente</p>
      <input list="ch-amb-ed" value={ambiente} onChange={(e) => setAmbiente(e.target.value)} />
      <datalist id="ch-amb-ed">{AMBIENTES_SUGERIDOS.map((a) => <option key={a} value={a} />)}</datalist>
      <p className="ch-rot">Problema</p>
      <div className="chips">{CATEGORIAS_PROBLEMA.map((x) => <button key={x} className={'chip' + (categoria === x ? ' ativo' : '')} onClick={() => setCategoria(x)}>{x}</button>)}</div>
      <p className="ch-rot">Prioridade</p>
      <div className="chips">{PRIORIDADES_CHAMADO.map((p) => <button key={p.p} className={'chip ch-pri p-' + p.p.toLowerCase() + (pri === p.p ? ' ativo' : '')} onClick={() => setPri(p.p)}>{p.p}</button>)}</div>
      <p className="ch-rot">Prazo</p>
      <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
      {erro && <p className="error">{erro}</p>}
      <div className="row">
        <button className="primary" disabled={ocupado} onClick={async () => {
          if (!ambiente.trim()) return setErro('Informe o ambiente.')
          setOcupado(true)
          try {
            await editarChamado(c.id, { descricao: descricao.trim(), ambiente: ambiente.trim(), categoria_problema: categoria, prioridade: pri, prazo: prazo ? new Date(prazo + 'T17:00:00-03:00').getTime() : c.prazo })
            fechar('Chamado atualizado.')
          } catch (e) { setErro(traduzirErro(e)); setOcupado(false) }
        }}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
        <button onClick={() => fechar()}>Voltar</button>
      </div>
    </div>
  )
}

const RESOLVER_SAIU: boolean = !RESOLVE
export function Cartao({ c, perfil, admin, equipe, aviso }: { c: Chamado; perfil: Perfil | null; admin: boolean; equipe: Perfil[]; aviso: (m: string) => void }) {
  const [modo, setModo] = useState<'' | 'resolver' | 'distribuir' | 'historico' | 'editar'>('')
  // dono 07/12: resolver saiu do Time em Campo (agora no Time Resolve); aqui os chamados só são vistos
  const verde = RESOLVER_SAIU ? false : (DEMO ? DEMO_MODS.resolver : podeResolver(perfil))
  const fechar = (m?: string) => { setModo(''); if (m) aviso(m) }
  const ultimaReinc = Object.values(c.reincidencias ?? {}).sort((a, b) => b.em - a.em)[0]
  return (
    <article className={'ch-card' + (verde ? '' : ' vermelho')}>
      <div className="ch-fotos">
        <Foto url={c.foto_antes?.url} rotulo="ANTES" vazio="sem foto" />
        <Foto url={c.foto_depois?.url} rotulo="DEPOIS" vazio={c.status === 'resolvido' ? 'sem foto' : 'DEPOIS (obrigatória)'} />
      </div>
      <div className="ch-corpo">
        <Selos c={c} so={!verde} />
        <h3>{c.descricao || `${c.categoria_problema} em ${c.ambiente}`}</h3>
        <p className="ch-meta">{c.unidade_nome} · {c.ambiente} · {c.categoria_problema}</p>
        <p className="ch-meta">
          {c.status === 'resolvido'
            ? <>Resolvido por {c.resolvido_por_nome} em {quando(c.resolvido_em!)}{(c.resolvido_em ?? 0) <= c.prazo ? ' · no prazo' : ' · fora do prazo'}</>
            : <>{c.responsavel_nome ? `Resp.: ${c.responsavel_nome}` : 'Sem responsável'} · {prazoTexto(c)}</>}
        </p>
        {ultimaReinc && <p className="ch-meta reinc-txt">Visto de novo em {quando(ultimaReinc.em)} por {ultimaReinc.nome}</p>}
        {c.status === 'resolvido' && c.relato && <p className="ch-relato">“{c.relato}”</p>}

        {modo === 'resolver' && <Resolver c={c} fechar={fechar} />}
        {modo === 'distribuir' && <Distribuir c={c} equipe={equipe} fechar={fechar} />}
        {modo === 'editar' && <EditarChamado c={c} fechar={fechar} />}
        {modo === 'historico' && (
          <ol className="ch-hist">{Object.values(c.historico ?? {}).sort((a, b) => a.em - b.em).map((h, i) => (
            <li key={i}><b>{quando(h.em)}</b> · {h.nome}: {h.acao}{h.texto ? ` (${h.texto})` : ''}</li>
          ))}</ol>
        )}

        {!modo && (
          <div className="ch-acoes">
            {verde && c.status === 'aberto' && <button className="primary grande" onClick={() => void iniciar(c.id).then(() => aviso('Você começou este chamado. Ele foi para "Fazendo".'))}>Começar</button>}
            {verde && c.status === 'andamento' && <button className="primary ok grande" onClick={() => setModo('resolver')}>Resolver (foto + relato)</button>}
            {admin && emAberto(c) && <button onClick={() => setModo('distribuir')}>Distribuir</button>}
            {admin ? (
              <details className="mais-menu">
                <summary>⋯ Mais</summary>
                <div className="mais-menu-itens">
                  <button onClick={() => setModo('historico')}>Histórico</button>
                  <button onClick={() => setModo('editar')}>Editar</button>
                  {!emAberto(c) && <button onClick={async () => {
                    const m = prompt('Por que reabrir este chamado?'); if (!m) return
                    try { await reabrir(c.id, m); aviso('Chamado reaberto. Ele voltou para "Abertos".') } catch (e) { aviso(traduzirErro(e)) }
                  }}>Reabrir</button>}
                  {emAberto(c) && <button className="excluir" onClick={async () => {
                    const m = prompt('Motivo do cancelamento:'); if (!m) return
                    try { await cancelar(c.id, m); aviso('Chamado cancelado.') } catch (e) { aviso(traduzirErro(e)) }
                  }}>Cancelar chamado</button>}
                </div>
              </details>
            ) : <button className="quiet" onClick={() => setModo('historico')}>Histórico</button>}
          </div>
        )}
        {modo === 'historico' && <button className="quiet" onClick={() => setModo('')}>Fechar histórico</button>}
      </div>
    </article>
  )
}

/** Só no modo de demonstração: exemplos fictícios para ver a tela. */
export function exemplos(): Chamado[] {
  const t = Date.now()
  const base = { aberto_por: 'demo', aberto_por_nome: 'Inspetor(a) de teste', situacao_ambiente: 'Péssimo' as const }
  return [
    { ...base, id: 'd1', chave: 'a', unidade_id: 1, unidade_nome: 'EM Padre Brandão', ambiente: 'Banheiro Alunos', categoria_problema: 'Hidráulica', descricao: 'Vazamento no banheiro dos alunos', prioridade: 'Urgente', prazo: t + 5 * 3600e3, status: 'andamento', aberto_em: t - 86400e3, responsavel_nome: 'Equipe Hidráulica', reincidencias: { r: { em: t - 3600e3, uid: 'x', nome: 'Inspetor(a) de teste' } } },
    { ...base, id: 'd2', chave: 'b', unidade_id: 2, unidade_nome: 'EM José Haroldo', ambiente: 'Sala de Aula 03', categoria_problema: 'Climatização', descricao: 'Ar-condicionado da sala 3 parado', prioridade: 'Regular', prazo: t + 2 * 86400e3, status: 'aberto', aberto_em: t - 3600e3 },
    { ...base, id: 'd3', chave: 'c', unidade_id: 3, unidade_nome: 'CMEI Zélia Lessa', ambiente: 'Pátio / Quadra', categoria_problema: 'Estrutura / Telhado', descricao: 'Telha quebrada sobre o pátio', prioridade: 'Normal', prazo: t - 86400e3, status: 'resolvido', aberto_em: t - 6 * 86400e3, resolvido_em: t - 2 * 86400e3, resolvido_por_nome: 'Equipe Manutenção', relato: 'Troquei 4 telhas e revisei a calha.' },
  ]
}

export function Chamados({ perfil, unidades, pre, limparPre, foco, local }: { perfil: Perfil | null; unidades: Unidade[]; pre?: PreChamado | null; limparPre: () => void
  /** tarefa escolhida na tela inicial: 'abrir' mostra só abrir chamado; 'res' mostra só resolver (pedido do dono 30/11) */
  foco?: 'abrir' | 'res'; local?: string }) {
  const [lista, setLista] = useState<Chamado[] | null>(DEMO ? exemplos() : null)
  const [aba, setAba] = useState<Aba>('aberto')
  const [novo, setNovo] = useState(false)
  const [aviso, setAviso] = useState('')
  const [equipe, setEquipe] = useState<Perfil[]>([])
  const [filtro, setFiltro] = useState<'' | 'meus' | 'urgentes' | 'reincidentes'>('')
  const [visao, setVisao] = useState<'resolver' | 'lista'>('resolver')
  const [aberto, setAberto] = useState<string>('')
  const admin = perfil?.role === 'adm_operacao'

  useEffect(() => (DEMO ? undefined : ouvirChamados(setLista)), [])
  useEffect(() => { if (admin && !DEMO) void carregarUsuarios().then(setEquipe).catch(() => undefined) }, [admin])
  useEffect(() => { if (pre) setNovo(true) }, [pre])

  // quem só abre chamado vê os chamados que abriu; quem resolve (e o ADM) vê a fila toda
  const modsReal = DEMO ? DEMO_MODS : modulosDe(perfil)
  const mods = RESOLVE ? modsReal : { ...modsReal, resolver: false }
  const avisoResolve = !RESOLVE && (modsReal.resolver || admin) && <a className="panel ch-resolve" href={SITE_RESOLVE} target="_blank" rel="noopener"><b>Resolver chamados</b><small>Agora é no Time Resolve · timeresolve.site</small></a>
  const visiveis = useMemo(() => (lista ?? []).filter((c) => mods.resolver || c.aberto_por === perfil?.id), [lista, mods.resolver, perfil?.id])
  const r = useMemo(() => resumoChamados(visiveis), [visiveis])
  if (lista) definirNumeros([
    { rotulo: 'Chamados abertos', numero: r.abertos + r.andamento, cor: '#4FB3F2', texto: `${r.andamento} em andamento agora` },
    { rotulo: 'Urgentes', numero: r.urgentes, cor: '#ff7b7b', texto: r.atrasados ? `${r.atrasados} com prazo vencido` : 'nenhum com prazo vencido' },
    { rotulo: 'Resolvidos no prazo', numero: r.taxaNoPrazo, sufixo: '%', cor: '#4fe3a1', texto: `${r.resolvidos} chamados resolvidos` },
  ])
  const daAba = useMemo(() => {
    let l = visiveis.filter((c) => c.status === aba)
    if (filtro === 'meus') l = l.filter((c) => c.responsavel_uid === perfil?.id || c.aberto_por === perfil?.id)
    if (filtro === 'urgentes') l = l.filter((c) => c.prioridade === 'Urgente')
    if (filtro === 'reincidentes') l = l.filter(reincidente)
    return aba === 'resolvido' ? l.sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)) : ordenarFila(l)
  }, [visiveis, aba, filtro, perfil?.id])

  const fecharNovo = (m?: string) => { setNovo(false); limparPre(); if (m) { setAviso(m); setAba('aberto') } }

  const cAberto = aberto ? (lista ?? []).find((c) => c.id === aberto) : undefined
  const folha = cAberto && (
    <div className="rz-folha" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setAberto('') }}>
      <div className="rz-folha-corpo">
        <button className="quiet rz-fechar" onClick={() => setAberto('')} aria-label="Fechar">✕</button>
        <Cartao c={cAberto} perfil={perfil} admin={admin} equipe={equipe} aviso={(m) => { setAviso(m); if (/resolvid/i.test(m)) setAberto('') }} />
      </div>
    </div>
  )
  const trocaVisao = (mods.abrir || admin) && (
    <div className="rz-visao" role="tablist">
      <button role="tab" aria-selected={visao === 'resolver'} className={visao === 'resolver' ? 'on' : ''} onClick={() => setVisao('resolver')}>Resolver</button>
      <button role="tab" aria-selected={visao === 'lista'} className={visao === 'lista' ? 'on' : ''} onClick={() => setVisao('lista')}>Todos</button>
    </div>
  )
  const faixa = varianteInicio() === 'm1'
  // Fora de uma tarefa (ex.: aba Chamados dentro da Inspeção) também não mistura: na aparência padrão,
  // quem resolve cai na fila de resolver e quem não resolve cai em "abrir / meus chamados". Sem "Resolver / Todos".
  const modo = foco ?? (faixa ? (mods.resolver ? 'res' : 'abrir') : undefined)
  // ---------- só RESOLVER (entrou por "Resolver chamados"): sem "Todos", sem abrir chamado
  if (modo === 'res') return (
    <div className="chamados ch-foco">
      {aviso && <p className="panel aviso-ok" onClick={() => setAviso('')}>{aviso}</p>}
      {lista === null ? <p className="dica">Carregando…</p> : <Resolucao lista={visiveis} uid={perfil?.id} abrir={(c) => setAberto(c.id)} aviso={setAviso}
        faixa={faixa ? { local: local || '' } : undefined}
        extra={<BotaoRelatorio gerar={(d) => relatorioChamados(visiveis, d, 'Resolução de chamados', perfil?.name || perfil?.email)} />} />}
      {folha}
    </div>
  )
  // ---------- só ABRIR (entrou por "Abrir chamado"): só os chamados que a pessoa abriu
  if (modo === 'abrir') {
    const meus = (lista ?? []).filter((c) => c.aberto_por === perfil?.id || DEMO)
    const rm = resumoChamados(meus)
    const daAbaMeus = meus.filter((c) => c.status === aba)
    const listaAba = aba === 'resolvido' ? daAbaMeus.sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)) : ordenarFila(daAbaMeus)
    return (
      <div className={'chamados ch-foco ch-abrir' + (faixa ? ' fb' : '')}>
        {folha}
        {avisoResolve}
        <div className="fb-hero ch-fb-hero">
          <h2>Abrir <b>chamado</b><Ajuda chave="chamados" /></h2>
          <p>Viu um problema? Registre com foto e acompanhe aqui até ser resolvido.</p>
          <div className="fb-resumo">
            <span><b>{rm.abertos}</b><small>esperando</small></span>
            <span><b>{rm.andamento}</b><small>sendo feitos</small></span>
            <span><b>{rm.resolvidos}</b><small>resolvidos</small></span>
          </div>
        </div>
        <div className="fb-sobe ch-sobe">
          {aviso && <p className="fb-card ch-aviso" onClick={() => setAviso('')}><Icone n="check" t={18} /> {aviso}</p>}
          {novo ? <div className="fb-card ch-novo"><NovoChamado unidades={unidades} pre={pre ?? undefined} fechar={fecharNovo} /></div> : (
            <button type="button" className="fb-card ch-cta" onClick={() => setNovo(true)}>
              <span className="fb-ic"><Icone n="camera" t={24} /></span>
              <span className="fb-t"><h3>Novo chamado<Ajuda chave="novo-chamado" /></h3><p>Escola, ambiente, problema e foto do antes</p></span>
              <span className="ch-cta-bt"><Icone n="abrir" t={18} /><span>Abrir</span></span>
            </button>
          )}
        </div>
        <div className="ch-sec"><span>Meus chamados</span><BotaoRelatorio gerar={(d) => relatorioChamados(meus, d, 'Meus chamados', perfil?.name || perfil?.email)} /></div>
        <div className="ch-abas" role="tablist">
          {([['aberto', 'Esperando', rm.abertos], ['andamento', 'Sendo feitos', rm.andamento], ['resolvido', 'Resolvidos', rm.resolvidos]] as const).map(([a, t, n]) => (
            <button key={a} role="tab" aria-selected={aba === a} className={aba === a ? 'on' : ''} onClick={() => setAba(a)}>{t} <b>{n}</b></button>
          ))}
        </div>
        {lista === null && <p className="dica">Carregando…</p>}
        {lista && !listaAba.length && <div className="fb-card ch-vazio"><Icone n={aba === 'resolvido' ? 'check' : 'caixa'} t={22} /><span>{aba === 'resolvido' ? 'Nenhum chamado seu foi resolvido ainda.' : aba === 'andamento' ? 'Nenhum chamado seu está sendo feito agora.' : 'Nenhum chamado seu esperando. Tudo em dia.'}</span></div>}
        <div className="ch-lista">
          {listaAba.map((c) => <Cartao key={c.id} c={c} perfil={perfil} admin={admin} equipe={equipe} aviso={setAviso} />)}
        </div>
      </div>
    )
  }

  if (mods.resolver && visao === 'resolver') return (
    <div className="chamados">
      {aviso && <p className="panel aviso-ok" onClick={() => setAviso('')}>{aviso}</p>}
      {lista === null ? <p className="dica">Carregando…</p> : <Resolucao lista={visiveis} uid={perfil?.id} abrir={(c) => setAberto(c.id)} aviso={setAviso} extra={<>{trocaVisao}<BotaoRelatorio gerar={(d) => relatorioChamados(visiveis, d, 'Resolução de chamados', perfil?.name || perfil?.email)} /></>} />}
      {folha}
    </div>
  )

  return (
    <div className="chamados">
      {avisoResolve}
      {mods.resolver && trocaVisao}
      {folha}
      <div className="ch-topo">
        <div>
          <h1>{mods.resolver && !mods.abrir ? 'Resolver chamados' : mods.resolver ? 'Chamados' : 'Meus chamados'}</h1>
          <p className="dica">Você vê os chamados (resolver é no Time Resolve) · {r.atrasados} atrasado(s) · {r.reincidentes} reincidente(s)</p>
        </div>
        <span className="row"><BotaoRelatorio gerar={(d) => relatorioChamados(visiveis, d, mods.resolver ? 'Chamados' : 'Meus chamados', perfil?.name || perfil?.email)} />
        {!novo && (mods.abrir || mods.inspecao) && <button className="primary" onClick={() => setNovo(true)}>Novo chamado</button>}</span>
      </div>
      {aviso && <p className="panel aviso-ok" onClick={() => setAviso('')}>{aviso}</p>}
      {novo && <NovoChamado unidades={unidades} pre={pre ?? undefined} fechar={fecharNovo} />}

      <div className="ch-abas" role="tablist">
        {([['aberto', 'Abertos', r.abertos], ['andamento', 'Fazendo', r.andamento], ['resolvido', 'Resolvidos', r.resolvidos]] as const).map(([a, t, n]) => (
          <button key={a} role="tab" aria-selected={aba === a} className={aba === a ? 'on' : ''} onClick={() => setAba(a)}>{t} <b>{n}</b></button>
        ))}
      </div>
      <div className="chips">
        {([['', 'Todos'], ['urgentes', 'Urgentes'], ['reincidentes', 'Reincidentes'], ['meus', 'Meus']] as const).map(([f, t]) => (
          <button key={f} className={'chip' + (filtro === f ? ' ativo' : '')} onClick={() => setFiltro(f)}>{t}</button>
        ))}
      </div>
      {lista === null && <p className="dica">Carregando…</p>}
      {lista && !daAba.length && <p className="panel dica">{aba === 'resolvido' ? 'Nenhum chamado resolvido ainda.' : 'Nada aqui.'}</p>}
      <div className="ch-lista">
        {daAba.map((c) => <Cartao key={c.id} c={c} perfil={perfil} admin={admin} equipe={equipe} aviso={setAviso} />)}
      </div>
      {r.resolvidos > 0 && <p className="dica" style={{ textAlign: 'center' }}>{r.taxaNoPrazo}% dos resolvidos ficaram no prazo.</p>}
    </div>
  )
}
