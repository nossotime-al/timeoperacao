import type { CSSProperties, ReactNode } from 'react'
import { Icone } from './Mesa'
import { dataBR, linkMapa, type Unidade, type Vistoria } from './lib/modelo'
import { resumir, type LinhaRanking } from './lib/analise'
import type { SecaoPainel } from './Painel'
import type { TelaInspecao } from './lib/modelo'
import { varianteInicio } from './Inicio'

/*
 * Tela NOVA de inspeção (pedido do dono em 30/11). Regra: todos os comandos da tela atual continuam aqui,
 * iguais, chamando as mesmas funções (abrir, excluir, painel, relatórios, filtros). Só muda o visual:
 * padrão Institucional, sem emoji, ícones de traço.
 * Na SEMED o ADM escolhe por pessoa: tela nova, antiga ou as duas. Nos outros clientes, só a nova.
 */

const CHAVE_VER = 'insp-tela-ver'
export function lerTelaVista(): 'nova' | 'antiga' {
  try { return localStorage.getItem(CHAVE_VER) === 'antiga' ? 'antiga' : 'nova' } catch { return 'nova' }
}
export function guardarTelaVista(t: 'nova' | 'antiga') { try { localStorage.setItem(CHAVE_VER, t) } catch { /* sem armazenamento */ } }
/** Qual tela mostrar agora, conforme a permissão e (com "as duas") a última escolha neste aparelho. */
export const telaEfetiva = (perm: TelaInspecao, vista: 'nova' | 'antiga') => (perm === 'ambas' ? vista : perm)

/** Só para quem tem "as duas": troca entre a tela nova e a antiga. */
export function TrocaTela({ valor, mudar }: { valor: 'nova' | 'antiga'; mudar: (t: 'nova' | 'antiga') => void }) {
  return (
    <div className="nv-troca no-print" role="group" aria-label="Tela de inspeção">
      <span>Tela de inspeção</span>
      <div>
        <button type="button" aria-pressed={valor === 'nova'} className={valor === 'nova' ? 'on' : ''} onClick={() => mudar('nova')}>Nova</button>
        <button type="button" aria-pressed={valor === 'antiga'} className={valor === 'antiga' ? 'on' : ''} onClick={() => mudar('antiga')}>Antiga</button>
      </div>
    </div>
  )
}

const NIVEL_COR: Record<string, string> = { critica: 'ruim', alta: 'atencao', baixa: 'bom' }
const cor = (classe: string) => NIVEL_COR[classe] ?? classe

type Props = {
  eyebrow: string; titulo: string; texto: ReactNode
  pedirNome?: ReactNode
  unidades: Unidade[]; vistorias: Vistoria[]; rank: LinhaRanking[]; concluidas: Vistoria[]
  meusRascunhos: Vistoria[]; emVisita: Vistoria[]; rascunhosEquipe: Vistoria[]
  distritos: string[]; filtradas: Unidade[]
  busca: string; setBusca: (s: string) => void
  distrito: string; setDistrito: (s: string) => void
  situacao: string; setSituacao: (s: string) => void
  tipo: string; setTipo: (s: string) => void
  problemasRede: number; imediatas: number
  admin: boolean; ocupado: boolean; dicaAjudar: string
  rascunhoDe: (u: Unidade, dela: Vistoria[]) => Vistoria | undefined
  abrir: (u: Unidade, v?: Vistoria) => void
  excluir: (v: Vistoria) => void
  podeExcluir: (v: Vistoria) => boolean
  abrirPainel: (s: SecaoPainel) => void
  verRelatorio: (id: string) => void
  verRelatorios: () => void
  ir: (t: 'unidades' | 'chamados' | 'escolas' | 'acessos') => void
  diasParado: (v: Vistoria) => number
}

function Barra({ feito, total }: { feito: number; total: number }) {
  const p = total ? Math.round((feito / total) * 100) : 0
  return <span className="nv-barra" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><i style={{ width: p + '%' }} /></span>
}

export function InicioInspecaoNova(p: Props) {
  const { unidades, vistorias, rank, concluidas } = p
  const nome = (v: Vistoria) => unidades.find((x) => x.id === v.unit_id)
  const hora = (x: Vistoria) => new Date(x.created_at ?? x.updated_at ?? '').toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })
  const atalhos: { ic: string; t: string; n: string; e: string; ir: () => void; cor: string; destaque?: boolean; alerta?: boolean }[] = [
    { ic: 'insp', t: 'Nova vistoria', cor: '#2f6fd6', n: String(unidades.length), e: 'Escolher a unidade e começar', ir: () => p.ir('unidades'), destaque: true },
    { ic: 'trofeu', t: 'Ranking', cor: '#d99a1e', n: String(rank.filter((l) => l.resumo.nivel.nome === 'Péssima').length), e: 'Unidades em pior situação (péssimas)', ir: () => p.abrirPainel('ranking') },
    { ic: 'grafico', t: 'Principais problemas', cor: '#e0712b', n: String(p.problemasRede), e: 'Ambientes com mais problemas na rede', ir: () => p.abrirPainel('problemas') },
    { ic: 'sirene', t: 'Ambientes péssimos', cor: '#d64545', n: String(p.imediatas), e: 'O que precisa ser resolvido primeiro', ir: () => p.abrirPainel('imediatas'), alerta: p.imediatas > 0 },
    { ic: 'mapa', t: 'Por região', cor: '#1a9c8c', n: String(new Set(rank.map((l) => l.unidade.district)).size) + '/' + p.distritos.length, e: 'Situação de cada região (RA)', ir: () => p.abrirPainel('distritos') },
    { ic: 'caixa', t: 'Sem vistoria', cor: '#7c5cd6', n: String(unidades.length - rank.length), e: 'Unidades que ainda não foram vistoriadas', ir: () => p.abrirPainel('sem') },
    { ic: 'res', t: 'Chamados', cor: '#0b8fb8', n: '', e: 'Problemas abertos, em andamento e resolvidos', ir: () => p.ir('chamados') },
    { ic: 'doc', t: 'Relatórios', cor: '#2e9e5b', n: String(concluidas.length), e: 'Vistorias concluídas, para imprimir em PDF', ir: p.verRelatorios },
    ...(p.admin ? [
      { ic: 'pasta', t: 'Cadastro de escolas', cor: '#4f6b8a', n: String(unidades.length), e: 'Importar, editar e arquivar escolas', ir: () => p.ir('escolas') },
      { ic: 'pessoas', t: 'Acessos', cor: '#5b5fc7', n: '', e: 'Convites e perfis da equipe', ir: () => p.ir('acessos') },
    ] : []),
  ]
  const rascunhos = vistorias.filter((v) => v.status === 'draft').length

  return (
    <div className={'insp-nova nv-inicio' + (varianteInicio() === 'm1' ? ' fb' : '')}>
      <section className="nv-topo">
        <p className="nv-eyebrow">{p.eyebrow}</p>
        <h1>{p.titulo}</h1>
        <p className="nv-sub">{p.texto}</p>
        <button type="button" className="nv-avanco" onClick={() => p.abrirPainel('visitadas')}>
          <span className="nv-anel" aria-hidden="true" style={{ '--p': Math.round((rank.length / Math.max(1, unidades.length)) * 100) } as CSSProperties}><i /></span>
          <span className="nv-avanco-t"><b>{rank.length}</b> de {unidades.length} unidades vistoriadas<Icone n="seta" t={16} /></span>
          <Barra feito={rank.length} total={unidades.length} />
        </button>
      </section>

      {p.pedirNome}

      {p.meusRascunhos.length > 0 && (
        <section className="nv-bloco continuar">
          <h2 className="nv-rot">Continue de onde parou</h2>
          <div className="nv-lista">
            {p.meusRascunhos.map((v) => {
              const u = nome(v)
              const feitos = v.rooms.filter((r) => r.situacao).length
              return u && (
                <div key={v.id} className="nv-linha">
                  <button type="button" className="nv-linha-main" onClick={() => p.abrir(u, v)}>
                    <span className="nv-linha-t">
                      <b>{u.name}{v._na_fila && <em className="nv-tag">salvo no celular</em>}</b>
                      <small>{v.rooms.length} ambiente(s) · {feitos} avaliado(s) · iniciada em {dataBR(v.inspected_on)}</small>
                      <Barra feito={feitos} total={v.rooms.length} />
                    </span>
                    <span className="nv-acao">Retomar</span>
                  </button>
                  <button type="button" className="nv-icone-btn" onClick={() => p.excluir(v)} aria-label="Excluir rascunho" title="Excluir rascunho"><Icone n="lixo" /></button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="nv-bloco em-visita-lista nv-visita-destaque">
        <h2 className="nv-visita-topo"><span className="nv-visita-luz" aria-hidden="true" />Em visita agora <b>{p.emVisita.length}</b></h2>
        <div className="nv-visita-corpo">
          {!p.emVisita.length && <p className="nv-vazio">Ninguém em visita neste momento.</p>}
          {p.emVisita.map((x) => (
            <p key={x.id} className="nv-visita-item">
              <span className="nv-visita-avatar" aria-hidden="true">{(x.inspector || 'V').trim()[0].toUpperCase()}</span>
              <span className="nv-visita-txt"><b>{x.inspector || 'Vistoriador'}</b><small>{nome(x)?.name}</small></span>
              <span className="nv-visita-hora">desde {hora(x)}</span>
            </p>
          ))}
        </div>
      </section>

      {p.rascunhosEquipe.length > 0 && (
        <section className="nv-bloco">
          <h2 className="nv-rot">Rascunhos da equipe <small>{p.rascunhosEquipe.length}</small></h2>
          <p className="nv-dica">{p.dicaAjudar}</p>
          <div className="nv-lista">
            {p.rascunhosEquipe.map((v) => {
              const u = nome(v)
              const d = p.diasParado(v)
              return (
                <div key={v.id} className="nv-linha">
                  <span className="nv-linha-t"><b>{v.inspector || 'Sem nome'} · {u?.name}</b>
                    <small>Começou em {dataBR(v.inspected_on)} · <span className={d >= 3 ? 'nv-parado' : ''}>{d <= 0 ? 'mexido hoje' : d === 1 ? 'parado há 1 dia' : `parado há ${d} dias`}</span></small></span>
                  {u && <button type="button" className="nv-btn" onClick={() => p.abrir(u, v)}>Ajudar</button>}
                  {p.podeExcluir(v) && <button type="button" className="nv-icone-btn" onClick={() => p.excluir(v)} aria-label="Excluir rascunho"><Icone n="lixo" /></button>}
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="nv-numeros" aria-label="Números">
        <button type="button" style={{ '--c': '#2f6fd6' } as CSSProperties} className="nv-num" onClick={() => p.abrirPainel('visitadas')}><b>{rank.length}<small>/{unidades.length}</small></b><span>Unidades vistoriadas</span></button>
        <button type="button" style={{ '--c': '#7c5cd6' } as CSSProperties} className="nv-num" onClick={() => p.abrirPainel('sem')}><b>{unidades.length - rank.length}</b><span>Faltam vistoriar</span></button>
        <button type="button" style={{ '--c': '#2e9e5b' } as CSSProperties} className="nv-num" onClick={p.verRelatorios}><b>{concluidas.length}</b><span>Vistorias concluídas</span></button>
        <button type="button" style={{ '--c': '#e0712b' } as CSSProperties} className="nv-num" onClick={() => document.querySelector(p.meusRascunhos.length ? '.continuar' : '.em-visita-lista')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><b>{rascunhos}</b><span>Rascunhos</span></button>
        <button type="button" style={{ '--c': '#1a9c8c' } as CSSProperties} className="nv-num" onClick={() => document.getElementById('lista-unidades')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><b>{unidades.length}</b><span>Unidades disponíveis</span></button>
      </section>

      <section className="nv-atalhos" aria-label="Atalhos">
        {atalhos.map((a) => (
          <button type="button" key={a.t} style={{ '--c': a.cor } as CSSProperties} className={'nv-atalho' + (a.destaque ? ' destaque' : '') + (a.alerta ? ' alerta' : '')} onClick={a.ir}>
            <span className="nv-atalho-ic"><Icone n={a.ic} t={20} /></span>
            <span className="nv-atalho-t"><b>{a.t}</b><small>{a.e}</small></span>
            {a.n && <span className="nv-atalho-n">{a.n}</span>}
          </button>
        ))}
      </section>

      <h2 id="lista-unidades" className="nv-titulo-lista">Unidades <small>{p.filtradas.length}</small></h2>
      <section className="nv-filtros">
        <label className="nv-busca"><Icone n="bus" /><input type="search" placeholder="Buscar por nome, bairro, INEP ou endereço" value={p.busca} onChange={(e) => p.setBusca(e.target.value)} aria-label="Buscar unidade" /></label>
        <div className="nv-chips" role="group" aria-label="Região">
          <button type="button" className={!p.distrito ? 'on' : ''} onClick={() => p.setDistrito('')}>Todas as regiões</button>
          {[...p.distritos].sort().map((d) => <button type="button" key={d} className={p.distrito === d ? 'on' : ''} onClick={() => p.setDistrito(p.distrito === d ? '' : d)}>{d}</button>)}
        </div>
        <div className="nv-chips" role="group" aria-label="Situação">
          {[['', 'Todas'], ['nunca', 'Nunca vistoriadas'], ['rascunho', 'Com rascunho'], ['critica', 'Situação péssima ou regular']].map(([k, t]) => (
            <button type="button" key={k} className={p.situacao === k ? 'on' : ''} onClick={() => p.setSituacao(k)}>{t}</button>
          ))}
          <select value={p.tipo} onChange={(e) => p.setTipo(e.target.value)} aria-label="Tipo de unidade"><option value="">Todos os tipos</option>{[...new Set(unidades.map((u) => u.kind))].sort().map((k) => <option key={k}>{k}</option>)}</select>
        </div>
      </section>
      {!p.filtradas.length && <p className="nv-vazio">Nenhuma unidade disponível neste recorte.</p>}
      <div className="nv-unidades">
        {p.filtradas.map((u) => {
          const dela = vistorias.filter((v) => v.unit_id === u.id).sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
          const rascunho = p.rascunhoDe(u, dela)
          const ultima = dela.find((v) => v.status === 'completed')
          const nivel = ultima ? resumir(ultima).nivel : null
          const visita = p.emVisita.find((x) => x.unit_id === u.id)
          return (
            <article className={'nv-unidade' + (nivel ? ' n-' + cor(nivel.classe) : '')} key={u.id}>
              <p className="nv-unidade-tipo">{u.kind} · {u.district}</p>
              <h3>{u.name}</h3>
              <p className="nv-unidade-end">{u.address}</p>
              {(u.cnes || u.email) && <p className="nv-unidade-end">{u.cnes && 'INEP ' + u.cnes}{u.cnes && u.email && ' · '}{u.email}</p>}
              {ultima && nivel && <p className="nv-unidade-ult">Última vistoria: {dataBR(ultima.inspected_on)} <span className={'nv-pill ' + cor(nivel.classe)}>Situação {nivel.nome.toLowerCase()}</span></p>}
              {visita && <p className="nv-unidade-visita"><i className="nv-ponto bom" aria-hidden="true" />Em visita agora: {visita.inspector}</p>}
              <div className="nv-unidade-acoes">
                <button type="button" className="nv-btn primario" disabled={p.ocupado} onClick={() => p.abrir(u, rascunho)}>{rascunho ? 'Retomar rascunho' : 'Nova vistoria'}</button>
                {ultima && <button type="button" className="nv-btn" onClick={() => p.verRelatorio(ultima.id)}>Último relatório</button>}
                <a className="nv-btn leve" href={linkMapa(u)} target="_blank" rel="noopener noreferrer"><Icone n="pin" t={16} />Ver no mapa</a>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
