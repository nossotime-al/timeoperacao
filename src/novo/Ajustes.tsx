import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DEMO } from '../lib/firebase'
import { aoMudarInstalacao, ativarAvisos, avisosSuportados, instalado, instalarAgora, passosInstalacao } from '../lib/pwa'
import { encerrarSuporte, mandarSuporte, ouvirMeuChamado, ouvirMinhasMensagens, type Chamado, type Msg } from '../lib/suporte'
import { FolhaAgendar, ListaAgenda } from './Agendar'
import { proximas, quandoFalado, useAgenda, type Agendada } from './agenda'
import { Ic, type NomeIcone } from './icones'
import { LINHAS, tocar, type Linha } from './linha'
import { useEsc } from './movimento'
import type { Operacao } from './operacao'

/*
 * Ajustes, na aba Mais (etapa 6). Reúne o que o menu ☰ do app de hoje tem (nome, sair, ativar alertas, instalar,
 * suporte, estilo do app) e vai além: a agenda de revisitas, o estado de cada coisa à vista (conexão, alertas,
 * app instalado), sair com confirmação no próprio botão e o voltar do celular fechando a folha antes da tela.
 *   1 Claro · lista agrupada com o perfil em cartão   2 Escuro · console do sistema   3 Cor do cliente · perfil no cabeçalho e blocos
 */
type Props = { linha: Linha; mudarLinha: (l: Linha) => void; usuario: { nome: string; email: string }; mudarNome: (n: string) => void; op: Operacao | null; sair: () => void; voltar: () => void }
type Folha = null | { t: 'agenda' } | { t: 'agendar'; a: Agendada } | { t: 'suporte' } | { t: 'instalar' } | { t: 'nome' }
type Alertas = 'ativos' | 'desligados' | 'bloqueados' | 'sem'

const iniciais = (n: string) => n.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '·'
const lerAlertas = (): Alertas => !avisosSuportados() ? 'sem' : Notification.permission === 'granted' ? 'ativos' : Notification.permission === 'denied' ? 'bloqueados' : 'desligados'
const TXT_ALERTA: Record<Alertas, string> = { ativos: 'Ativos', desligados: 'Desligados', bloqueados: 'Bloqueados no celular', sem: 'Este navegador não mostra' }

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const f = () => setOn(navigator.onLine)
    addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  return on
}
function useInstalado() {
  const [v, setV] = useState(instalado)
  useEffect(() => aoMudarInstalacao(() => setV(instalado())), [])
  return v
}

export function Ajustes({ linha, mudarLinha, usuario, mudarNome, op, sair, voltar: sairDaTela }: Props) {
  const [folha, setFolha] = useState<Folha>(null)
  const [alertas, setAlertas] = useState<Alertas>(lerAlertas)
  const [ligando, setLigando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [saindo, setSaindo] = useState(false)
  const online = useOnline()
  const noCelular = useInstalado()
  const agenda = proximas(useAgenda())
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 3000); return () => clearTimeout(t) }, [aviso])
  useEffect(() => { if (!saindo) return; const t = setTimeout(() => setSaindo(false), 3500); return () => clearTimeout(t) }, [saindo])

  // voltar do celular: fecha a folha aberta; sem folha, volta ao Início
  const folhaRef = useRef(folha)
  folhaRef.current = folha
  useEffect(() => {
    try { history.pushState({ nv: 'ajustes' }, '') } catch { /* sem histórico */ }
    const f = () => {
      if (folhaRef.current) { setFolha(null); try { history.pushState({ nv: 'ajustes' }, '') } catch { /* idem */ } }
      else sairDaTela()
    }
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [])
  const voltar = () => { tocar(); try { history.back() } catch { sairDaTela() } }
  useEsc(() => { if (!folhaRef.current) voltar() }, !folha)

  const ligarAlertas = async () => {
    if (alertas === 'ativos') { setAviso('Os alertas já estão ativos neste celular'); return }
    tocar(); setLigando(true)
    try {
      await Promise.race([ativarAvisos(), new Promise((_, n) => setTimeout(() => n(new Error('O celular não respondeu. Tente de novo.')), 8000))])
      setAviso('Alertas ativados')
    } catch (e) { setAviso((e as Error).message) }
    finally { setLigando(false); setAlertas(lerAlertas()) }
  }
  const instalar = async () => { tocar(); if (noCelular) return; if (!(await instalarAgora())) setFolha({ t: 'instalar' }) }
  const botaoSair = () => { tocar(); if (saindo) sair(); else setSaindo(true) }
  const trocar = (l: Linha) => { if (l === linha) return; tocar(); mudarLinha(l) }

  const k: K = {
    linha, usuario, op, online, noCelular, alertas, ligando, agenda, saindo,
    voltar, trocar, ligarAlertas: () => void ligarAlertas(), instalar: () => void instalar(), botaoSair,
    abrir: (f) => { tocar(); setFolha(f) },
  }
  return (
    <div className={`nv-aj nv-aj${linha}`}>
      {linha === 2 ? <Ajustes2 k={k} /> : linha === 3 ? <Ajustes3 k={k} /> : <Ajustes1 k={k} />}
      {folha?.t === 'agendar' ? <FolhaAgendar linha={linha} alvo={folha.a} fechar={() => setFolha({ t: 'agenda' })} aviso={setAviso} />
        : folha && (
        <Folha fechar={() => setFolha(null)} rotulo={folha.t === 'agenda' ? 'Agenda de revisitas' : folha.t === 'suporte' ? 'Suporte' : folha.t === 'instalar' ? 'Instalar no celular' : 'Seu nome'}>
          {folha.t === 'agenda' ? <>
            <h2>Agenda de revisitas</h2>
            <p className="nv-folha-sub">Guardada neste celular. Toque para remarcar ou cancelar.</p>
            <ListaAgenda abrir={(a) => setFolha({ t: 'agendar', a })} />
          </> : folha.t === 'suporte' ? <SuporteNovo usuario={usuario} />
            : folha.t === 'instalar' ? <>
              <h2>Instalar no celular</h2>
              <p className="nv-folha-sub">O ícone fica junto com os seus aplicativos e o app abre em tela cheia.</p>
              <p className="nv-aj-passos"><Ic n="baixar" t={20} />{passosInstalacao()}</p>
              <button type="button" className="nv-aj-prim toque" onClick={() => setFolha(null)}>Entendi</button>
            </> : <EditarNome atual={usuario.nome} salvar={(n) => { mudarNome(n); setFolha(null); setAviso('Nome atualizado') }} />}
        </Folha>
      )}
      {aviso && <div className="nv-aviso" role="status"><span><b>{aviso}</b></span><button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}><Ic n="fechar" /></button></div>}
    </div>
  )
}
type K = {
  linha: Linha; usuario: { nome: string; email: string }; op: Operacao | null; online: boolean; noCelular: boolean; alertas: Alertas; ligando: boolean; agenda: Agendada[]; saindo: boolean
  voltar: () => void; trocar: (l: Linha) => void; ligarAlertas: () => void; instalar: () => void; botaoSair: () => void; abrir: (f: Folha) => void
}

// ---------------------------------------------------------------- peças comuns
function Folha({ fechar, rotulo, children }: { fechar: () => void; rotulo: string; children: ReactNode }) {
  useEsc(fechar)
  return (
    <div className="nv-folha-fundo" onClick={fechar}>
      <section className="nv-folha nv-aj-folha" role="dialog" aria-modal="true" aria-label={rotulo} onClick={(e) => e.stopPropagation()}>
        <span className="nv-folha-alca" aria-hidden="true" />{children}
      </section>
    </div>
  )
}
/** Miniatura viva de cada linha: a disposição de verdade em pequeno, não só a cor. */
function Miniatura({ n }: { n: Linha }) {
  return (
    <span className={`nv-aj-mini nv-aj-mini${n}`} aria-hidden="true">
      <i className="a" /><i className="b" /><i className="c" /><i className="d" /><i className="e" />
    </span>
  )
}
function Linhas({ k, classe = '' }: { k: K; classe?: string }) {
  return (
    <div className={'nv-aj-linhas ' + classe} role="radiogroup" aria-label="Linha do app">
      {LINHAS.map((l) => (
        <button key={l.n} type="button" role="radio" aria-checked={k.linha === l.n} className={'nv-aj-linha toque' + (k.linha === l.n ? ' on' : '')} onClick={() => k.trocar(l.n)}>
          <Miniatura n={l.n} />
          <b>{l.nome}</b><small>{l.desc}</small>
          <span className="nv-aj-marca" aria-hidden="true"><Ic n="ok" t={14} w={3} /></span>
        </button>
      ))}
    </div>
  )
}
const proximaTxt = (k: K) => k.agenda[0] ? `${k.agenda[0].local}, ${quandoFalado(k.agenda[0])}` : 'Nenhuma revisita agendada'
const nPastas = (k: K) => k.op?.pastas.length ?? 0
function Sair({ k, classe }: { k: K; classe: string }) {
  return (
    <button type="button" className={classe + ' toque' + (k.saindo ? ' armado' : '')} onClick={k.botaoSair} aria-live="polite">
      <Ic n="sair" t={19} />{k.saindo ? 'Toque de novo para sair' : 'Sair da conta'}
    </button>
  )
}
function Linha1({ ic, t, d, estado, tom = '', onClick, disabled }: { ic: NomeIcone; t: string; d: string; estado?: ReactNode; tom?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="nv-aj-item toque" onClick={onClick} disabled={disabled}>
      <span className={'nv-aj-ic ' + tom} aria-hidden="true"><Ic n={ic} t={19} /></span>
      <span className="nv-cresce"><b>{t}</b><small>{d}</small></span>
      {estado}
      <Ic n="direita" t={17} />
    </button>
  )
}

// ---------------------------------------------------------------- Linha 1 · Claro · lista agrupada
function Ajustes1({ k }: { k: K }) {
  return (
    <div className="nv-aj-tela">
      <header className="nv-p-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
        <div className="nv-cresce"><small>Mais</small><h1>Ajustes</h1></div>
      </header>
      <button type="button" className="nv-aj1-perfil toque" onClick={() => k.abrir({ t: 'nome' })} aria-label={`Editar o nome: ${k.usuario.nome}`}>
        <span className="nv-aj-av" aria-hidden="true">{iniciais(k.usuario.nome)}</span>
        <span className="nv-cresce"><b>{k.usuario.nome}</b><small>{k.usuario.email}</small></span>
        <span className="nv-aj1-edit"><Ic n="lapis" t={16} />Editar</span>
      </button>
      <section className="nv-aj1-grupo" aria-label="Aparência">
        <h2>Aparência deste celular</h2>
        <Linhas k={k} />
      </section>
      <section className="nv-aj1-grupo" aria-label="Trabalho">
        <h2>Trabalho</h2>
        <div className="nv-aj1-cartao">
          <Linha1 ic="relogio" t="Agenda de revisitas" d={proximaTxt(k)} tom="azul" onClick={() => k.abrir({ t: 'agenda' })} estado={k.agenda.length > 0 && <span className="nv-aj-n">{k.agenda.length}</span>} />
          <Linha1 ic="alerta" t="Alertas" d="Quando uma vistoria começa ou termina" tom={k.alertas === 'ativos' ? 'verde' : 'ambar'} onClick={k.ligarAlertas} disabled={k.ligando}
            estado={<span className={'nv-aj-st ' + k.alertas}>{k.ligando ? 'Ativando' : TXT_ALERTA[k.alertas]}</span>} />
          <Linha1 ic="baixar" t="Instalar no celular" d={k.noCelular ? 'O app já abre pelo ícone' : 'Abre em tela cheia, pelo ícone'} tom="roxo" onClick={k.instalar}
            estado={<span className={'nv-aj-st ' + (k.noCelular ? 'ativos' : 'desligados')}>{k.noCelular ? 'Instalado' : 'Instalar'}</span>} />
        </div>
      </section>
      <section className="nv-aj1-grupo" aria-label="Ajuda">
        <h2>Ajuda</h2>
        <div className="nv-aj1-cartao">
          <Linha1 ic="apoio" t="Suporte" d="Fale com o Time ADM, numa conversa só" tom="verde" onClick={() => k.abrir({ t: 'suporte' })} />
        </div>
      </section>
      <Sair k={k} classe="nv-aj1-sair" />
      <p className="nv-aj-rodape"><span className={'nv-aj-ponto' + (k.online ? '' : ' fora')} aria-hidden="true" />{k.online ? 'Online' : 'Sem internet, salvando no celular'} · Time em Campo · Nosso Time</p>
    </div>
  )
}

// ---------------------------------------------------------------- Linha 2 · Escuro · console do sistema
function Ajustes2({ k }: { k: K }) {
  const tiles: [string, string, string, () => void, NomeIcone][] = [
    ['CONEXÃO', k.online ? 'ONLINE' : 'OFFLINE', k.online ? 'ok' : 'bad', () => undefined, 'alvo'],
    ['ALERTAS', k.ligando ? 'ATIVANDO' : k.alertas === 'ativos' ? 'ATIVOS' : k.alertas === 'sem' ? 'SEM SUPORTE' : k.alertas === 'bloqueados' ? 'BLOQUEADOS' : 'DESLIGADOS', k.alertas === 'ativos' ? 'ok' : 'warn', k.ligarAlertas, 'alerta'],
    ['APP', k.noCelular ? 'INSTALADO' : 'NO NAVEGADOR', k.noCelular ? 'ok' : 'warn', k.instalar, 'baixar'],
    ['AGENDA', `${k.agenda.length} ${k.agenda.length === 1 ? 'REVISITA' : 'REVISITAS'}`, k.agenda.length ? 'info' : '', () => k.abrir({ t: 'agenda' }), 'relogio'],
  ]
  return (
    <div className="nv-aj-tela">
      <header className="nv-p-topo">
        <button type="button" className="nv-v-redondo toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
        <div className="nv-cresce"><small className="nv-mono">SISTEMA · AJUSTES</small><h1>Ajustes</h1></div>
      </header>
      <button type="button" className="nv-aj2-op toque" onClick={() => k.abrir({ t: 'nome' })} aria-label={`Editar o nome: ${k.usuario.nome}`}>
        <span className="nv-aj-av" aria-hidden="true">{iniciais(k.usuario.nome)}</span>
        <span className="nv-cresce"><small className="nv-mono">OPERADOR</small><b>{k.usuario.nome}</b><small className="nv-mono">{k.usuario.email}</small></span>
        <span className="nv-mono nv-aj2-acesso">{nPastas(k)} {nPastas(k) === 1 ? 'PASTA' : 'PASTAS'}</span>
      </button>
      <div className="nv-aj2-tiles">
        {tiles.map(([t, v, tom, f, ic]) => (
          <button key={t} type="button" className={'nv-aj2-tile toque ' + tom} onClick={() => { tocar(); f() }} disabled={t === 'CONEXÃO' || (t === 'ALERTAS' && k.ligando)}>
            <span className="nv-mono">{t}<Ic n={ic} t={15} /></span>
            <b className="nv-mono"><i aria-hidden="true" />{v}</b>
          </button>
        ))}
      </div>
      {k.agenda[0] && <p className="nv-aj2-prox nv-mono"><span>PRÓXIMA</span>{proximaTxt(k).toUpperCase()}</p>}
      <section aria-label="Aparência">
        <h2 className="nv-aj2-h nv-mono">APARÊNCIA · ESTE CELULAR</h2>
        <Linhas k={k} classe="nv-aj2-linhas" />
      </section>
      <section aria-label="Ajuda">
        <h2 className="nv-aj2-h nv-mono">AJUDA</h2>
        <button type="button" className="nv-aj2-linha toque" onClick={() => k.abrir({ t: 'suporte' })}><Ic n="apoio" t={18} /><span className="nv-cresce"><b>Suporte</b><small>Conversa com o Time ADM</small></span><Ic n="direita" t={17} /></button>
      </section>
      <Sair k={k} classe="nv-aj2-sair nv-mono" />
    </div>
  )
}

// ---------------------------------------------------------------- Linha 3 · Cor do cliente · perfil no cabeçalho e blocos
function Ajustes3({ k }: { k: K }) {
  const blocos: [NomeIcone, string, string, () => void, string][] = [
    ['relogio', 'Agenda', k.agenda.length ? `${k.agenda.length} ${k.agenda.length === 1 ? 'revisita' : 'revisitas'}` : 'Nada agendado', () => k.abrir({ t: 'agenda' }), k.agenda.length ? 'tem' : ''],
    ['alerta', 'Alertas', k.ligando ? 'Ativando' : TXT_ALERTA[k.alertas], k.ligarAlertas, k.alertas === 'ativos' ? 'ok' : 'pede'],
    ['baixar', 'Instalar', k.noCelular ? 'Já instalado' : 'Tela cheia, pelo ícone', k.instalar, k.noCelular ? 'ok' : ''],
    ['apoio', 'Suporte', 'Fale com o Time ADM', () => k.abrir({ t: 'suporte' }), ''],
  ]
  return (
    <div className="nv-aj3-tudo">
      <header className="nv-aj3-cab">
        <div className="nv-aj3-a">
          <button type="button" className="nv-c3-redondo toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
          <small>Mais · Ajustes</small>
          <span className={'nv-aj3-on' + (k.online ? '' : ' fora')}><i aria-hidden="true" />{k.online ? 'Online' : 'Sem internet'}</span>
        </div>
        <button type="button" className="nv-aj3-perfil toque" onClick={() => k.abrir({ t: 'nome' })} aria-label={`Editar o nome: ${k.usuario.nome}`}>
          <span className="nv-aj-av" aria-hidden="true">{iniciais(k.usuario.nome)}</span>
          <span className="nv-cresce"><b>{k.usuario.nome}</b><small>{k.usuario.email}</small></span>
          <Ic n="lapis" t={18} />
        </button>
      </header>
      <div className="nv-aj3-corpo">
        <div className="nv-aj3-blocos">
          {blocos.map(([ic, t, d, f, tom]) => (
            <button key={t} type="button" className={'nv-aj3-bloco toque ' + tom} onClick={() => { tocar(); f() }} disabled={t === 'Alertas' && k.ligando}>
              <span className="nv-aj3-bic" aria-hidden="true"><Ic n={ic} t={22} /></span>
              <b>{t}</b><small>{d}</small>
            </button>
          ))}
        </div>
        {k.agenda[0] && (
          <button type="button" className="nv-aj3-prox toque" onClick={() => k.abrir({ t: 'agendar', a: k.agenda[0] })}>
            <span className="nv-aj3-pdata" aria-hidden="true"><Ic n="relogio" t={18} /></span>
            <span className="nv-cresce"><small>Próxima revisita</small><b>{proximaTxt(k)}</b></span>
            <Ic n="direita" t={18} />
          </button>
        )}
        <section aria-label="Aparência">
          <div className="nv-sec-cab"><h2>Aparência deste celular</h2></div>
          <Linhas k={k} classe="nv-aj3-linhas" />
        </section>
        <Sair k={k} classe="nv-aj3-sair" />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- folhas
function EditarNome({ atual, salvar }: { atual: string; salvar: (n: string) => void }) {
  const [v, setV] = useState(atual.includes('@') ? '' : atual)
  const ok = v.trim().length >= 3 && v.trim() !== atual
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) { tocar(); salvar(v.trim().replace(/\s+/g, ' ')) } }}>
      <h2>Seu nome</h2>
      <p className="nv-folha-sub">É o nome que vai nos relatórios e na marca d'água dos PDFs.</p>
      <label className="nv-aj-campo">
        <span>Nome completo</span>
        <input value={v} onChange={(e) => setV(e.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="done" maxLength={80} autoFocus placeholder="Como aparece nos relatórios" />
      </label>
      <button type="submit" className="nv-aj-prim toque" disabled={!ok}>Salvar nome</button>
    </form>
  )
}

/** Suporte: a mesma conversa única com o Time ADM do app de hoje. No exemplo, fica só neste aparelho. */
function SuporteNovo({ usuario }: { usuario: { nome: string; email: string } }) {
  const [chamado, setChamado] = useState<Chamado | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (DEMO) return
    const a = ouvirMeuChamado(setChamado), b = ouvirMinhasMensagens(setMsgs)
    return () => { a(); b() }
  }, [])
  useEffect(() => { fim.current?.scrollIntoView?.({ block: 'end' }) }, [msgs.length])
  const enviar = async () => {
    const t = texto.trim()
    if (!t || ocupado) return
    tocar(); setOcupado(true); setErro('')
    try {
      if (DEMO) setMsgs((m) => [...m, { id: 'm' + m.length, autor: 'usuario', texto: t, em: Date.now() }])
      else await mandarSuporte(t, { de_nome: usuario.nome, app: 'Time em Campo', orgao: '' })
      setTexto('')
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="nv-sup">
      <div className="nv-sup-cab">
        <span className="nv-aj-ic verde" aria-hidden="true"><Ic n="apoio" t={19} /></span>
        <div className="nv-cresce"><h2>Suporte</h2><small>Time ADM · uma conversa só, sempre a mesma</small></div>
      </div>
      <div className="nv-sup-msgs" aria-live="polite">
        {msgs.length === 0 && <p className="nv-sup-vazio">Escreva o que precisa. O Time ADM responde aqui mesmo.{DEMO ? ' No exemplo, a conversa fica só neste aparelho.' : ''}</p>}
        {msgs.map((m) => (
          <div key={m.id} className={'nv-sup-bolha ' + (m.autor === 'usuario' ? 'eu' : 'adm')}>
            {m.autor === 'adm' && <small>Time ADM</small>}
            <p>{m.texto}</p><time>{hora(m.em)}</time>
          </div>
        ))}
        <div ref={fim} />
      </div>
      {chamado?.status === 'fechado' && <p className="nv-sup-vazio">Conversa encerrada. Se precisar, escreva de novo.</p>}
      {erro && <p className="nv-msg nv-msg-erro" role="alert">{erro}</p>}
      <form className="nv-sup-enviar" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <textarea rows={1} maxLength={2000} placeholder="Escreva aqui" aria-label="Mensagem para o suporte" value={texto} onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); void enviar() } }} />
        <button type="submit" className="toque" disabled={ocupado || !texto.trim()} aria-label="Enviar"><Ic n="enviar" t={19} /></button>
      </form>
      {!DEMO && chamado?.status === 'aberto' && msgs.length > 0 && (
        <button type="button" className="nv-ag-cancela toque" disabled={ocupado} onClick={() => void encerrarSuporte().catch((e: Error) => setErro(e.message))}>Encerrar conversa</button>
      )}
    </div>
  )
}
