import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { DEMO, ORGAO, auth } from '../lib/firebase'
import { FotoOu, TrocarFoto } from '../lib/fotoPerfil'
import { aoMudarInstalacao, ativarAvisos, avisosSuportados, instalado, instalarAgora, passosInstalacao } from '../lib/pwa'
import { encerrarSuporte, mandarSuporte, ouvirMeuChamado, ouvirMinhasMensagens, type Chamado, type Msg } from '../lib/suporte'
import { agendar, cancelar, choque, diaFalado, horaCurta, lerAgenda, porNaAgenda, proximas, proximosDias, quandoFalado, restaurar, useAgenda, type Agendada, type Alvo, type TipoVisita } from './agenda'
import { Ic, type NomeIcone } from './icones'
import { AMOSTRA, TemasNovos, iniciaisDe, miniLinha } from './InicioNovo'
import { LINHAS, tocar, type Linha, type Tema } from './linha'
import { useEsc } from './movimento'
import type { Operacao } from './operacao'
import { clsDa } from './PastaNova'
import { Ajuda } from './AjudaNova'
import { BotoesLigar } from '../chamada/Chamada'
import type { ChaveAjuda } from './ajudaNova'
import { PassosIphone, instalarNoIphone, precisaGuiaIphone } from './GuiaIphone'

/*
 * Etapa 6 · Ajustes (aba Mais), proposta nas três linhas aprovadas (Aurora, Cockpit, Marca).
 * Mesmas funções do menu de hoje (seu nome, aparência deste celular, alertas, instalar, suporte, sair) e o que a
 * etapa 6 já trazia: agenda de revisitas com agendar e remarcar, o estado de cada coisa à vista, sair com
 * confirmação no próprio botão e o voltar do celular fechando a folha antes da tela. Para o ADM, a entrada dos Acessos (etapa 7).
 *   1 Aurora  · perfil em vidro, bento do trabalho com a próxima revisita em destaque
 *   2 Cockpit · crachá do operador, painel de status com LED e linha do tempo das revisitas
 *   3 Marca   · você no topo da marca, a próxima revisita num cartão e atalhos redondos
 */
type Props = {
  linha: Linha; mudarLinha: (l: Linha) => void; tema?: Tema | null; escolherTema?: (t: Tema) => void; usuario: { nome: string; email: string }; mudarNome: (n: string) => void
  op: Operacao | null; sair: () => void; voltar: () => void; adm?: { pessoas: number; convites: number }; abrirAcessos?: () => void
}
type Folha = null | { t: 'agenda' } | { t: 'agendar'; a: Alvo } | { t: 'suporte' } | { t: 'instalar' } | { t: 'nome' } | { t: 'iphone' }
type Alertas = 'ativos' | 'desligados' | 'bloqueados' | 'sem'

const lerAlertas = (): Alertas => !avisosSuportados() ? 'sem' : Notification.permission === 'granted' ? 'ativos' : Notification.permission === 'denied' ? 'bloqueados' : 'desligados'
const TXT_ALERTA: Record<Alertas, string> = { ativos: 'Ativos', desligados: 'Desligados', bloqueados: 'Bloqueados no celular', sem: precisaGuiaIphone() ? 'Instale para ativar' : 'Este navegador não mostra' }
const DIA_SEM = (iso: string) => ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][new Date(`${iso.slice(0, 10)}T12:00`).getDay()]
const frase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()
const DIA_N = (iso: string) => String(Number(iso.slice(8, 10)))
const MES_C = (iso: string) => ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'][Number(iso.slice(5, 7)) - 1]

export function useOnline() {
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
/** Aviso curto no topo, que some sozinho. */
export function useAviso(ms = 3200) {
  const [aviso, setAviso] = useState('')
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), ms); return () => clearTimeout(t) }, [aviso])
  const ui = aviso ? <div className="nv-aviso" role="status"><span><b>{aviso}</b></span><button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}><Ic n="fechar" /></button></div> : null
  return [ui, setAviso] as const
}
/** Botão de duas etapas (sair, desativar, revogar): o primeiro toque arma, o segundo confirma; desarma sozinho. */
export function useArmado(ms = 3500) {
  const [armado, setArmado] = useState<string | null>(null)
  useEffect(() => { if (!armado) return; const t = setTimeout(() => setArmado(null), ms); return () => clearTimeout(t) }, [armado])
  const tocarArmado = (id: string, f: () => void) => { tocar(); if (armado === id) { setArmado(null); f() } else setArmado(id) }
  return [armado, tocarArmado] as const
}
/** O voltar do celular fecha a folha aberta antes de sair da tela. */
export function useVoltar(chave: string, aberta: boolean, fecharFolha: () => void, sairDaTela: () => void) {
  const r = useRef({ aberta, fecharFolha, sairDaTela })
  r.current = { aberta, fecharFolha, sairDaTela }
  useEffect(() => {
    try { history.pushState({ nv: chave }, '') } catch { /* sem histórico */ }
    const f = () => {
      if (r.current.aberta) { r.current.fecharFolha(); try { history.pushState({ nv: chave }, '') } catch { /* idem */ } }
      else r.current.sairDaTela()
    }
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [])
  const voltar = () => { tocar(); try { history.back() } catch { sairDaTela() } }
  useEsc(() => { if (!r.current.aberta) voltar() }, !aberta)
  return voltar
}

export function AjustesNovo({ linha, mudarLinha, tema = null, escolherTema, usuario, mudarNome, op, sair, voltar: sairDaTela, adm, abrirAcessos }: Props) {
  const [folha, setFolha] = useState<Folha>(null)
  const [alertas, setAlertas] = useState<Alertas>(lerAlertas)
  const [ligando, setLigando] = useState(false)
  const [aviso, setAviso] = useAviso()
  const [armado, armar] = useArmado()
  const online = useOnline()
  const noCelular = useInstalado()
  const agenda = proximas(useAgenda())
  const voltar = useVoltar('ajustes', Boolean(folha), () => setFolha(null), sairDaTela)

  const ligarAlertas = async () => {
    if (alertas === 'ativos') { tocar(); setAviso('Os alertas já estão ativos neste celular'); return }
    if (alertas === 'bloqueados') { tocar(); setAviso('Libere as notificações do app nos ajustes do celular'); return }
    // dono 27/12: no iPhone sem o app instalado, o toque mostra o passo a passo da Apple (o mesmo do Nosso Time)
    if (precisaGuiaIphone()) { tocar(); setFolha({ t: 'iphone' }); return }
    tocar(); setLigando(true)
    try {
      await Promise.race([ativarAvisos(), new Promise((_, n) => setTimeout(() => n(new Error('O celular não respondeu. Tente de novo.')), 8000))])
      setAviso('Alertas ativados')
    } catch (e) { setAviso((e as Error).message) }
    finally { setLigando(false); setAlertas(lerAlertas()) }
  }
  const instalar = async () => { tocar(); if (noCelular) { setAviso('O app já está instalado neste celular'); return } if (!(await instalarAgora())) setFolha({ t: 'instalar' }) }
  const k: K = {
    linha, tema, usuario, op, online, noCelular, alertas, ligando, agenda, saindo: armado === 'sair', adm,
    voltar, trocar: (l) => { if (l === linha && !tema) return; tocar(); mudarLinha(l) }, trocarTema: escolherTema ? (t) => { if (t === tema) return; tocar(); escolherTema(t) } : undefined, ligarAlertas: () => void ligarAlertas(), instalar: () => void instalar(),
    botaoSair: () => armar('sair', sair), abrir: (f) => { tocar(); setFolha(f) }, acessos: abrirAcessos ? () => { tocar(); abrirAcessos() } : undefined,
  }
  const fechar = () => setFolha(null)
  return (
    <div className={`${clsDa(linha)} ajn-raiz`}>
      {linha === 2 ? <AjCk k={k} /> : linha === 3 ? <AjMc k={k} /> : <AjAu k={k} />}
      {folha?.t === 'agendar' && <FolhaAgendar linha={linha} alvo={folha.a} fechar={() => setFolha({ t: 'agenda' })} aviso={setAviso} />}
      {folha && folha.t !== 'agendar' && (
        <FolhaN linha={linha} fechar={fechar} rotulo={{ agenda: 'Agenda de revisitas', suporte: 'Suporte', instalar: 'Instalar no celular', nome: 'Seu perfil', iphone: 'Alertas no iPhone' }[folha.t]}>
          {folha.t === 'agenda' ? <ListaAgenda linha={linha} lista={agenda} fechar={fechar} abrir={(a) => { tocar(); setFolha({ t: 'agendar', a }) }} />
            : folha.t === 'suporte' ? <SuporteNovo linha={linha} usuario={usuario} fechar={fechar} />
            : folha.t === 'instalar' ? <Instalar linha={linha} fechar={fechar} />
            : folha.t === 'iphone' ? <GuiaAlertasIphone linha={linha} fechar={fechar} />
            : <>{auth.currentUser && <TrocarFoto uid={auth.currentUser.uid} nome={usuario.nome} aoMudar={setAviso} />}<EditarNome linha={linha} atual={usuario.nome} fechar={fechar} salvar={(n) => { mudarNome(n); setFolha(null); setAviso('Nome atualizado') }} /></>}
        </FolhaN>
      )}
      {aviso}
    </div>
  )
}
type K = {
  tema: Tema | null; trocarTema?: (t: Tema) => void
  linha: Linha; usuario: { nome: string; email: string }; op: Operacao | null; online: boolean; noCelular: boolean; alertas: Alertas; ligando: boolean
  agenda: Agendada[]; saindo: boolean; adm?: { pessoas: number; convites: number }
  voltar: () => void; trocar: (l: Linha) => void; ligarAlertas: () => void; instalar: () => void; botaoSair: () => void; abrir: (f: Folha) => void; acessos?: () => void
}
const nPastas = (k: K) => k.op?.pastas.length ?? 0

// ---------------------------------------------------------------- peças comuns
/** Folha que sobe de baixo (no tablet, centralizada), com a pele de cada linha. */
export function FolhaN({ linha, rotulo, fechar, larga, children }: { linha: Linha; rotulo: string; fechar: () => void; larga?: boolean; children: ReactNode }) {
  useEsc(fechar)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[data-foco]')?.focus() }, [])
  return (
    <div className={`ajn-veu ajn-veu${linha}`} onClick={fechar}>
      <section ref={ref} className={`ajn-folha ajn-folha${linha}` + (larga ? ' larga' : '')} role="dialog" aria-modal="true" aria-label={rotulo} onClick={(e) => e.stopPropagation()}>
        <span className="ajn-alca" aria-hidden="true" />{children}
      </section>
    </div>
  )
}
/** Cabeçalho das folhas: ícone, título, linha de apoio e fechar. */
export function CabFolha({ linha, ic, sobre, t, fechar, ajuda, extra }: { linha: Linha; ic: NomeIcone; sobre?: string; t: string; fechar: () => void; ajuda?: ChaveAjuda; extra?: ReactNode }) {
  return (
    <div className="ajn-fcab">
      {linha === 1 && <button type="button" className="au-icbt ajn-volta toque" aria-label="Voltar" onClick={fechar}><Ic n="voltar" t={20} w={2} /></button>}
      <span className="ajn-fic" aria-hidden="true"><Ic n={ic} t={21} /></span>
      <div className="nv-cresce">{sobre && <small className={linha === 2 ? 'nv-mono' : ''}>{sobre}</small>}<h2>{t}{ajuda && <Ajuda chave={ajuda} />}</h2></div>
      {extra}
      {linha !== 1 && <button type="button" className="ajn-x toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} /></button>}
    </div>
  )
}
/** Aparência deste celular: as três propostas com a miniatura viva, na disposição de cada linha. */
function Aparencia({ k }: { k: K }) {
  if (k.linha === 2) return (
    <div className="ck-linhas" role="radiogroup" aria-label="Aparência deste celular">
      {LINHAS.map((l) => (
        <button key={l.n} type="button" role="radio" aria-checked={(k.linha === l.n && !k.tema)} className={'ck-pn ck-linha toque' + ((k.linha === l.n && !k.tema) ? ' glow' : '')} onClick={() => k.trocar(l.n)}>
          {miniLinha(l.n, 'ck-mini')}<span className="nv-cresce"><b>{l.nome}</b><small className="nv-mono">{AMOSTRA[l.n].sub}</small></span><span className="ck-radio" aria-hidden="true" />
        </button>
      ))}
      {k.trocarTema && <TemasNovos tema={k.tema} escolher={k.trocarTema} estilo="ck" />}
    </div>
  )
  if (k.linha === 3) return (
    <div className="mc-linhas" role="radiogroup" aria-label="Aparência deste celular">
      {LINHAS.map((l) => (
        <button key={l.n} type="button" role="radio" aria-checked={(k.linha === l.n && !k.tema)} className={'mc-linha toque' + ((k.linha === l.n && !k.tema) ? ' on' : '')} onClick={() => k.trocar(l.n)}>
          {miniLinha(l.n, 'mc-mini')}<b>{(k.linha === l.n && !k.tema) && <span className="mc-ok"><Ic n="ok" t={11} w={3} /></span>}{l.nome}</b>
        </button>
      ))}
      {k.trocarTema && <TemasNovos tema={k.tema} escolher={k.trocarTema} estilo="mc" />}
    </div>
  )
  return (
    <div className="au-linhas" role="radiogroup" aria-label="Aparência deste celular">
      {LINHAS.map((l) => (
        <button key={l.n} type="button" role="radio" aria-checked={(k.linha === l.n && !k.tema)} className={'au-linha toque' + ((k.linha === l.n && !k.tema) ? ' on' : '')} onClick={() => k.trocar(l.n)}>
          <span className="au-mini-box">{miniLinha(l.n, 'au-tel')}{(k.linha === l.n && !k.tema) && <span className="au-mini-ok"><Ic n="ok" t={14} w={3} /></span>}</span>
          <b>{l.nome}</b><small>{AMOSTRA[l.n].sub}</small>
        </button>
      ))}
      {k.trocarTema && <TemasNovos tema={k.tema} escolher={k.trocarTema} estilo="au" />}
    </div>
  )
}
/** Interruptor visual dos alertas (o estado real vem do celular). */
function Chave({ on, ocupado }: { on: boolean; ocupado?: boolean }) {
  return <span className={'ajn-chave' + (on ? ' on' : '') + (ocupado ? ' ocupado' : '')} aria-hidden="true"><i /></span>
}
/** Barra que esvazia enquanto o botão de sair está armado. */
const Pavio = ({ on }: { on: boolean }) => (on ? <span className="ajn-pavio" aria-hidden="true" /> : null)

// ---------------------------------------------------------------- 1 Aurora
function AjAu({ k }: { k: K }) {
  const p = k.agenda[0]
  return (
    <div className="au-c ajn ajn-au">
      <div className="au-aurora" aria-hidden="true" />
      <header className="au-ctopo">
        <button type="button" className="au-icbt toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
        <div className="au-ctit"><span>Mais</span><h1>Ajustes<Ajuda chave="trabalho" /></h1></div>
      </header>
      <button type="button" className="au-glass ajn-au-perfil toque" onClick={() => k.abrir({ t: 'nome' })} aria-label={`Seu perfil: ${k.usuario.nome}. Trocar foto ou nome`}>
        <span className="ajn-av" aria-hidden="true"><FotoOu uid={auth.currentUser?.uid}><b>{iniciaisDe(k.usuario.nome) || <Ic n="perfil" t={24} />}</b></FotoOu></span>
        <span className="nv-cresce"><b>{k.usuario.nome}</b><small>{k.usuario.email}</small></span>
        <span className="ajn-au-edit"><Ic n="lapis" t={15} />Editar</span>
      </button>
      <div className="ajn-au-chips">
        <span className={'au-chip ' + (k.online ? 'ok' : 'warn')}><i className={'au-vivo' + (k.online ? '' : ' fora')} />{k.online ? 'Online' : 'Sem internet'}</span>
        <span className="au-chip">{nPastas(k)} {nPastas(k) === 1 ? 'pasta' : 'pastas'}</span>
        <span className="au-chip">{k.adm ? 'ADM' : 'Acesso por convite'}</span>
      </div>

      <div className="au-sec"><h2>Trabalho</h2></div>
      <div className="ajn-au-bento">
        <button type="button" className="au-card ajn-au-ag toque" onClick={() => k.abrir({ t: 'agenda' })}>
          <span className="ajn-au-ag-a"><span className="ajn-au-ic azul" aria-hidden="true"><Ic n="calendario" t={20} /></span><b>Agenda de revisitas</b>{k.agenda.length > 0 && <span className="au-chip">{k.agenda.length}</span>}</span>
          {p ? (
            <span className="ajn-au-prox">
              <span className="ajn-data" aria-hidden="true"><small>{DIA_SEM(p.quando)}</small><b>{DIA_N(p.quando)}</b><small>{MES_C(p.quando)}</small></span>
              <span className="nv-cresce"><small>Próxima · {horaCurta(p.quando.slice(11, 16))}</small><b>{p.local}</b><small>{p.sigla} · {p.tipo === 'surpresa' ? 'surpresa' : 'avisada'}</small></span>
              <Ic n="direita" t={18} />
            </span>
          ) : <span className="ajn-au-vazio">Nada agendado. Quando um local ficar Regular, agende a revisita por ele.</span>}
          {k.agenda.length > 1 && <span className="ajn-au-fila" aria-hidden="true">{k.agenda.slice(1, 4).map((a) => <i key={a.id}><b>{DIA_SEM(a.quando)} {DIA_N(a.quando)}</b>{a.local}</i>)}</span>}
        </button>
        <button type="button" className="au-card ajn-au-tile toque" onClick={k.ligarAlertas} disabled={k.ligando} aria-label={`Alertas: ${k.ligando ? 'ativando' : TXT_ALERTA[k.alertas]}`}>
          <span className="ajn-au-tile-a"><span className={'ajn-au-ic ' + (k.alertas === 'ativos' ? 'verde' : 'ambar')} aria-hidden="true"><Ic n="sino" t={19} /></span><Chave on={k.alertas === 'ativos'} ocupado={k.ligando} /></span>
          <b>Alertas</b><small>{k.ligando ? 'Ativando…' : TXT_ALERTA[k.alertas]}</small>
        </button>
        <button type="button" className="au-card ajn-au-tile toque" onClick={k.instalar}>
          <span className="ajn-au-tile-a"><span className="ajn-au-ic roxo" aria-hidden="true"><Ic n="baixar" t={19} /></span>{k.noCelular && <span className="au-chip ok">Pronto</span>}</span>
          <b>{k.noCelular ? 'Instalado' : 'Instalar'}</b><small>{k.noCelular ? 'Abre pelo ícone' : 'Tela cheia, pelo ícone'}</small>
        </button>
        <button type="button" className={'au-card ajn-au-tile toque' + (k.acessos ? '' : ' largo')} onClick={() => k.abrir({ t: 'suporte' })}>
          <span className="ajn-au-tile-a"><span className="ajn-au-ic verde" aria-hidden="true"><Ic n="apoio" t={19} /></span></span>
          <b>Suporte</b><small>Fale com o Time ADM</small>
        </button>
        {k.acessos && k.adm && (
          <button type="button" className="au-card ajn-au-tile adm toque" onClick={k.acessos}>
            <span className="ajn-au-tile-a"><span className="ajn-au-ic escuro" aria-hidden="true"><Ic n="pessoa" t={19} /></span>{k.adm.convites > 0 && <span className="au-chip warn">{k.adm.convites}</span>}</span>
            <b>Acessos</b><small>{k.adm.pessoas} pessoas · convites</small>
          </button>
        )}
      </div>

      <span className="au-eyebrow ajn-au-eye">Aparência deste celular<Ajuda chave="aparencia" /></span>
      <Aparencia k={k} />
      <a className="au-item toque" href="#termo"><span className="au-sair-ic"><Ic n="escudo" t={20} w={2} /></span><span className="nv-cresce"><b>Termo de uso e privacidade</b><small>Regras, dados guardados e permissões</small></span><Ic n="direita" t={17} /></a>
      <button type="button" className={'au-item au-sair ajn-sair toque' + (k.saindo ? ' armado' : '')} onClick={k.botaoSair} aria-live="polite">
        <span className="au-sair-ic"><Ic n="sair" t={20} w={2} /></span>
        <span className="nv-cresce"><b>{k.saindo ? 'Toque de novo para sair' : 'Sair da conta'}</b><small>Rascunhos ficam salvos na nuvem</small></span>
        <Pavio on={k.saindo} />
      </button>
      <p className="ajn-rodape">Time em Campo · Nosso Time</p>
    </div>
  )
}

// ---------------------------------------------------------------- 2 Cockpit
function AjCk({ k }: { k: K }) {
  const st: [string, string, 'ok' | 'warn' | 'bad' | 'info', NomeIcone, (() => void) | null][] = [
    ['Conexão', k.online ? 'Online' : 'Offline', k.online ? 'ok' : 'bad', 'globo', null],
    ['Alertas', k.ligando ? 'Ativando' : TXT_ALERTA[k.alertas], k.alertas === 'ativos' ? 'ok' : 'warn', 'sino', k.ligarAlertas],
    ['App', k.noCelular ? 'Instalado' : 'No navegador', k.noCelular ? 'ok' : 'warn', 'baixar', k.instalar],
    ['Agenda', `${k.agenda.length} ${k.agenda.length === 1 ? 'revisita' : 'revisitas'}`, 'info', 'calendario', () => k.abrir({ t: 'agenda' })],
  ]
  return (
    <div className="ck-c ajn ajn-ck">
      <div className="ck-grade" aria-hidden="true" />
      <header className="ck-ctopo">
        <button type="button" className="ck-icbt toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
        <div className="ck-ctit"><p className="ck-hud">Ajustes do app</p><h1>Ajustes<Ajuda chave="trabalho" /></h1></div>
      </header>
      <button type="button" className="ck-pn glow ajn-ck-id toque" onClick={() => k.abrir({ t: 'nome' })} aria-label={`Seu perfil: ${k.usuario.nome}. Trocar foto ou nome`}>
        <span className="ajn-ck-av nv-mono" aria-hidden="true"><FotoOu uid={auth.currentUser?.uid}>{iniciaisDe(k.usuario.nome) || '··'}</FotoOu></span>
        <span className="nv-cresce">
          <span className="ck-lbl">{k.adm ? 'ADM' : 'Equipe'}</span>
          <b>{k.usuario.nome}</b>
          <small className="nv-mono">{k.usuario.email}</small>
        </span>
        <span className="ajn-ck-cod" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        <span className="ajn-ck-lapis" aria-hidden="true"><Ic n="lapis" t={16} /></span>
      </button>
      <div className="ajn-ck-st">
        {st.map(([t, v, tom, ic, f]) => (
          <button key={t} type="button" className={'ck-pn ajn-ck-tile toque ' + tom} onClick={() => f?.()} disabled={!f || (t === 'Alertas' && k.ligando)} aria-label={`${t}: ${v}`}>
            <span className="ck-lbl">{t}<Ic n={ic} t={15} /></span>
            <b className="nv-mono"><i className={'ck-led ' + (tom === 'info' ? '' : tom)} />{v}</b>
          </button>
        ))}
      </div>
      <section className="ck-pn ajn-ck-ag" aria-label="Próximas revisitas">
        <header><span className="ck-lbl">Próximas revisitas</span><button type="button" className="ajn-ck-link toque nv-mono" onClick={() => k.abrir({ t: 'agenda' })}>Abrir<Ic n="direita" t={14} /></button></header>
        {k.agenda.length === 0 ? <p className="ajn-ck-vazio nv-mono">Sem revisitas agendadas</p> : (
          <ol className="ajn-ck-tl">
            {k.agenda.slice(0, 3).map((a) => (
              <li key={a.id}><button type="button" className="toque" onClick={() => k.abrir({ t: 'agendar', a })}>
                <span className="ajn-ck-quando nv-mono"><b>{frase(DIA_SEM(a.quando))} {DIA_N(a.quando)}</b><small>{a.quando.slice(11, 16)}</small></span>
                <span className="nv-cresce"><b>{a.local}</b><small className="nv-mono">{a.sigla} · {a.tipo === 'surpresa' ? 'Surpresa' : 'Avisada'}</small></span>
                <i className={'ck-led ' + (a.tipo === 'surpresa' ? 'warn' : '')} aria-hidden="true" />
              </button></li>
            ))}
          </ol>
        )}
      </section>
      <h2 className="ck-lbl ajn-ck-h">Aparência deste celular<Ajuda chave="aparencia" /></h2>
      <Aparencia k={k} />
      <h2 className="ck-lbl ajn-ck-h">Módulos</h2>
      <div className="ajn-ck-mods">
        <button type="button" className="ck-pn ajn-ck-mod toque" onClick={() => k.abrir({ t: 'suporte' })}><span className="ajn-ck-mic" aria-hidden="true"><Ic n="apoio" t={18} /></span><span className="nv-cresce"><b>Suporte</b><small className="nv-mono">Canal direto · Time ADM</small></span><Ic n="direita" t={17} /></button>
        <a className="ck-pn ajn-ck-mod toque" href="#termo"><span className="ajn-ck-mic" aria-hidden="true"><Ic n="escudo" t={18} /></span><span className="nv-cresce"><b>Termo de uso</b><small className="nv-mono">Regras · dados · permissões</small></span><Ic n="direita" t={17} /></a>
        {k.acessos && k.adm && <button type="button" className="ck-pn ajn-ck-mod toque" onClick={k.acessos}><span className="ajn-ck-mic" aria-hidden="true"><Ic n="pessoa" t={18} /></span><span className="nv-cresce"><b>Acessos</b><small className="nv-mono">{k.adm.pessoas} ativos · {k.adm.convites} convites</small></span><Ic n="direita" t={17} /></button>}
      </div>
      <button type="button" className={'ck-bt bad ajn-sair ajn-ck-sair toque' + (k.saindo ? ' armado' : '')} onClick={k.botaoSair} aria-live="polite">
        <Ic n="sair" t={18} w={2} /><span className="nv-mono">{k.saindo ? 'Confirmar saída' : 'Sair da conta'}</span><Pavio on={k.saindo} />
      </button>
      <p className="ck-hud ajn-ck-pe">Rascunhos salvos na nuvem · Time em Campo</p>
    </div>
  )
}

// ---------------------------------------------------------------- 3 Marca
function AjMc({ k }: { k: K }) {
  const p = k.agenda[0]
  const atalhos: [NomeIcone, string, string, () => void, string][] = [
    ['sino', 'Alertas', k.ligando ? 'Ativando…' : TXT_ALERTA[k.alertas], k.ligarAlertas, k.alertas === 'ativos' ? 'ok' : 'pede'],
    ['baixar', k.noCelular ? 'Instalado' : 'Instalar', k.noCelular ? 'Abre pelo ícone' : 'Tela cheia', k.instalar, k.noCelular ? 'ok' : ''],
    ['apoio', 'Suporte', 'Time ADM', () => k.abrir({ t: 'suporte' }), ''],
    ['escudo', 'Termo de uso', 'Regras e privacidade', () => { location.hash = '#termo' }, ''],
  ]
  if (k.acessos && k.adm) atalhos.push(['pessoa', 'Acessos', `${k.adm.pessoas} pessoas`, k.acessos, k.adm.convites ? 'tem' : ''])
  return (
    <div className="mc-c ajn ajn-mc">
      <div className="mc-chero" aria-hidden="true" />
      <header className="mc-ctopo">
        <button type="button" className="mc-ib toque" onClick={k.voltar} aria-label="Voltar ao Início"><Ic n="voltar" /></button>
        <div className="mc-ctit"><span>Mais</span><h1>Ajustes<Ajuda chave="trabalho" /></h1></div>
        <span className={'mc-pill vid ajn-mc-on' + (k.online ? '' : ' fora')}><i aria-hidden="true" />{k.online ? 'Online' : 'Sem internet'}</span>
      </header>
      <div className="ajn-mc-eu">
        <span className="ajn-mc-av" aria-hidden="true"><FotoOu uid={auth.currentUser?.uid}>{iniciaisDe(k.usuario.nome) || <Ic n="perfil" t={26} />}</FotoOu></span>
        <div className="nv-cresce"><h2>{k.usuario.nome}</h2><p>{k.usuario.email}</p></div>
        <button type="button" className="ajn-mc-lapis toque" onClick={() => k.abrir({ t: 'nome' })} aria-label="Trocar a sua foto ou o seu nome"><Ic n="lapis" t={18} /></button>
      </div>
      <div className="mc-pills ajn-mc-pills"><span className="mc-pill vid">{nPastas(k)} {nPastas(k) === 1 ? 'pasta' : 'pastas'}</span><span className="mc-pill vid">{k.adm ? 'ADM do Time em Campo' : 'Acesso por convite'}</span></div>

      <button type="button" className="mc-ccard ajn-mc-prox toque" onClick={() => k.abrir({ t: p ? 'agendar' : 'agenda', ...(p ? { a: p } : {}) } as Folha)} aria-label={p ? `Próxima revisita: ${p.local}, ${quandoFalado(p)}` : 'Agenda de revisitas'}>
        <small>{p ? 'Próxima revisita' : 'Agenda de revisitas'}</small>
        {p ? (
          <span className="ajn-mc-prox-a">
            <span className="ajn-data ouro" aria-hidden="true"><small>{DIA_SEM(p.quando)}</small><b>{DIA_N(p.quando)}</b><small>{MES_C(p.quando)}</small></span>
            <span className="nv-cresce"><b>{p.local}</b><span className="ajn-mc-meta">{horaCurta(p.quando.slice(11, 16))} · {p.sigla}<span className={'mc-pill ' + (p.tipo === 'surpresa' ? 'warn' : 'br')}>{p.tipo === 'surpresa' ? 'Surpresa' : 'Avisada'}</span></span></span>
          </span>
        ) : <b className="ajn-mc-vazio">Nada agendado. Quando um local ficar Regular, agende a revisita por ele.</b>}
      </button>
      {k.agenda.length > 0 && <button type="button" className="mc-bt br ajn-mc-agenda toque" onClick={() => k.abrir({ t: 'agenda' })}>Ver a agenda inteira · {k.agenda.length}<span className="mc-cir"><Ic n="seta" t={20} w={2.4} /></span></button>}

      <div className="ajn-mc-atalhos">
        {atalhos.map(([ic, t, d, f, tom]) => (
          <button key={t} type="button" className={'mc-card ajn-mc-at toque ' + tom} onClick={() => { if (t !== 'Alertas' && t !== 'Instalar' && t !== 'Instalado' && t !== 'Acessos') tocar(); f() }} disabled={t === 'Alertas' && k.ligando}>
            <span className="ajn-mc-aic" aria-hidden="true"><Ic n={ic} t={22} /></span><b>{t}</b><small>{d}</small>
          </button>
        ))}
      </div>

      <b className="mc-mais-t ajn-mc-h">Aparência deste celular<Ajuda chave="aparencia" /></b>
      <Aparencia k={k} />
      <button type="button" className={'mc-bt cl mc-sair ajn-sair toque' + (k.saindo ? ' armado' : '')} onClick={k.botaoSair} aria-live="polite">
        <Ic n="sair" t={19} w={2.2} />{k.saindo ? 'Toque de novo para sair' : 'Sair da conta'}<Pavio on={k.saindo} />
      </button>
      <p className="mc-nota">Seus rascunhos continuam salvos na nuvem</p>
    </div>
  )
}

// ---------------------------------------------------------------- folha: agenda
function ListaAgenda({ linha, lista, abrir, fechar }: { linha: Linha; lista: Agendada[]; abrir: (a: Agendada) => void; fechar: () => void }) {
  return (
    <>
      <CabFolha linha={linha} ic="calendario" sobre={linha === 2 ? 'Agenda deste celular' : 'Guardada neste celular'} t="Agenda de revisitas" fechar={fechar} />
      {lista.length === 0 ? (
        <div className="ajn-vazio"><span aria-hidden="true"><Ic n="calendario" t={28} /></span><b>Nenhuma revisita agendada</b><small>Quando um local ficar Regular, agende a revisita por ele.</small></div>
      ) : (
        <ol className="ajn-ag-lista">
          {lista.map((a) => (
            <li key={a.id}>
              <button type="button" className="ajn-ag-item toque" onClick={() => abrir(a)} aria-label={`${a.local}, ${quandoFalado(a)}, visita ${a.tipo}. Remarcar ou cancelar`}>
                <span className="ajn-data" aria-hidden="true"><small>{DIA_SEM(a.quando)}</small><b>{DIA_N(a.quando)}</b><small>{MES_C(a.quando)}</small></span>
                <span className="nv-cresce"><b>{a.local}</b><small>{horaCurta(a.quando.slice(11, 16))} · {a.sigla}</small></span>
                <span className={'ajn-tipo ' + a.tipo}>{a.tipo === 'surpresa' ? 'Surpresa' : 'Avisada'}</span>
                <Ic n="direita" t={17} />
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="ajn-fnota">Toque numa revisita para remarcar, cancelar ou pôr na agenda do celular.</p>
    </>
  )
}

// ---------------------------------------------------------------- folha: agendar e remarcar
const HORAS = ['08:00', '09:30', '11:00', '14:00', '15:30']
export function FolhaAgendar({ linha, alvo, fechar, aviso }: { linha: Linha; alvo: Alvo; fechar: () => void; aviso?: (t: string) => void }) {
  const lista = useAgenda()
  const atual = useMemo(() => proximas(lista).find((a) => a.orgao === alvo.orgao && a.local === alvo.local) ?? null, [lista, alvo])
  const dias = useMemo(() => proximosDias(14), [])
  const primeiroUtil = dias.find((d) => !d.fimDeSemana)?.iso ?? dias[0].iso
  const [dia, setDia] = useState(atual?.quando.slice(0, 10) ?? primeiroUtil)
  const [hora, setHora] = useState(atual?.quando.slice(11, 16) ?? '09:30')
  const [outra, setOutra] = useState(Boolean(atual && !HORAS.includes(atual.quando.slice(11, 16))))
  const [tipo, setTipo] = useState<TipoVisita>(atual?.tipo ?? 'avisada')
  const [feito, setFeito] = useState<Agendada | null>(null)
  const [antes, setAntes] = useState<Agendada[] | null>(null)
  const [remarcando, setRemarcando] = useState(!atual)
  const [ocupado, setOcupado] = useState(false)
  const [armado, armar] = useArmado()
  const quando = `${dia}T${hora}`
  const bate = choque(lista, quando, atual?.id)
  const trilho = useRef<HTMLDivElement>(null)
  useEffect(() => { trilho.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [remarcando])

  const confirmar = () => { tocar(); setAntes(lerAgenda()); setFeito(agendar(alvo, quando, tipo)); setRemarcando(false) }
  const desfazer = () => { tocar(); if (antes) restaurar(antes); setFeito(null); setAntes(null); setRemarcando(true) }
  const pôr = async (a: Agendada) => {
    tocar(); setOcupado(true)
    try { const r = await porNaAgenda(a); aviso?.(r === 'baixado' ? 'Arquivo da agenda baixado. Abra para salvar no calendário.' : 'Enviado para a agenda do celular') }
    finally { setOcupado(false) }
  }
  const desmarcar = (a: Agendada) => { setAntes(lerAgenda()); cancelar(a.id); setFeito(null); setRemarcando(true); aviso?.('Revisita cancelada') }
  const teclasDia = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = dias.findIndex((d) => d.iso === dia), j = Math.min(dias.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)))
    setDia(dias[j].iso); trilho.current?.querySelectorAll<HTMLElement>('[role=radio]')[j]?.focus()
  }
  const mostrado = feito ?? (!remarcando ? atual : null)
  const mono = linha === 2
  return (
    <FolhaN linha={linha} rotulo={`Agendar revisita em ${alvo.local}`} fechar={fechar}>
      <CabFolha linha={linha} ic="calendario" sobre={mono ? `${alvo.sigla} · REVISITA` : `${alvo.sigla} · revisita`} t={alvo.local} fechar={fechar} />
      <p className="ajn-motivo"><i aria-hidden="true" />{alvo.motivo}</p>
      {mostrado ? (
        <div className="ajn-ok" role="status">
          <span className="ajn-selo" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg></span>
          <b>{feito ? 'Agendada' : 'Já agendada'} para {quandoFalado(mostrado)}</b>
          <small>{mostrado.tipo === 'surpresa' ? 'Visita surpresa: ninguém é avisado.' : 'Visita avisada: a unidade sabe do dia.'}</small>
          <button type="button" className="ajn-prim toque" disabled={ocupado} onClick={() => void pôr(mostrado)}><Ic n="calendario" t={18} />Pôr na agenda do celular</button>
          <div className="ajn-ok-sec">
            {feito && antes ? <button type="button" className="ajn-sec toque" onClick={desfazer}><Ic n="desfazer" t={16} />Desfazer</button>
              : <button type="button" className="ajn-sec toque" onClick={() => { tocar(); setRemarcando(true) }}><Ic n="lapis" t={16} />Remarcar</button>}
            {!feito && <button type="button" className={'ajn-sec perigo toque' + (armado === 'c' ? ' armado' : '')} onClick={() => armar('c', () => desmarcar(mostrado))}>{armado === 'c' ? 'Toque para cancelar' : 'Cancelar revisita'}</button>}
          </div>
        </div>
      ) : <>
        <div className="ajn-rot" id="ajn-ag-dia">Dia</div>
        <div className="ajn-dias" ref={trilho} role="radiogroup" aria-labelledby="ajn-ag-dia" onKeyDown={teclasDia}>
          {dias.map((d) => (
            <button key={d.iso} type="button" role="radio" aria-checked={dia === d.iso} tabIndex={dia === d.iso ? 0 : -1} aria-label={`${diaFalado(d.iso)}${d.fimDeSemana ? ', fim de semana' : ''}`}
              className={'ajn-dia toque' + (dia === d.iso ? ' on' : '') + (d.fimDeSemana ? ' fds' : '') + (proximas(lista).some((a) => a.quando.startsWith(d.iso) && a.id !== atual?.id) ? ' tem' : '')} onClick={() => { tocar(); setDia(d.iso) }}>
              <small>{d.sem}</small><b>{d.dia}</b><small>{d.mes}</small>
            </button>
          ))}
        </div>
        <div className="ajn-rot" id="ajn-ag-hora">Horário</div>
        <div className="ajn-horas" role="radiogroup" aria-labelledby="ajn-ag-hora">
          {HORAS.map((h) => (
            <button key={h} type="button" role="radio" aria-checked={!outra && hora === h} className={'ajn-hora toque' + (!outra && hora === h ? ' on' : '')} onClick={() => { tocar(); setOutra(false); setHora(h) }}>{horaCurta(h)}</button>
          ))}
          {outra ? <input type="time" className="ajn-hora on" aria-label="Outro horário" value={hora} min="06:00" max="20:00" step={900} onChange={(e) => e.target.value && setHora(e.target.value)} autoFocus />
            : <button type="button" role="radio" aria-checked={false} className="ajn-hora toque" onClick={() => { tocar(); setOutra(true) }}>Outro</button>}
        </div>
        <div className="ajn-rot" id="ajn-ag-tipo">Tipo de visita</div>
        <div className="ajn-tipos" role="radiogroup" aria-labelledby="ajn-ag-tipo">
          {([['avisada', 'Avisada', 'A unidade sabe do dia', 'sino'], ['surpresa', 'Surpresa', 'Ninguém é avisado', 'olho']] as const).map(([id, t, d, ic]) => (
            <button key={id} type="button" role="radio" aria-checked={tipo === id} className={'ajn-tipo-op toque' + (tipo === id ? ' on' : '')} onClick={() => { tocar(); setTipo(id) }}>
              <Ic n={ic} t={18} /><b>{t}</b><small>{d}</small>
            </button>
          ))}
        </div>
        {bate && <p className="ajn-choque" role="status"><Ic n="alerta" t={16} />Você já tem {bate.local} às {horaCurta(bate.quando.slice(11, 16))} neste dia.</p>}
        <button type="button" className="ajn-prim ajn-vai toque" onClick={confirmar}>
          <span className="ajn-prim-2"><b>{atual ? 'Remarcar' : 'Agendar'}</b><small>{diaFalado(dia)} às {horaCurta(hora)}</small></span><span className="ajn-prim-bola" aria-hidden="true"><Ic n="seta" t={18} w={2.2} /></span>
        </button>
        {atual && <button type="button" className="ajn-link toque" onClick={() => { tocar(); setRemarcando(false) }}>Manter {quandoFalado(atual)}</button>}
      </>}
    </FolhaN>
  )
}

// ---------------------------------------------------------------- folha: seu nome
function EditarNome({ linha, atual, salvar, fechar }: { linha: Linha; atual: string; salvar: (n: string) => void; fechar: () => void }) {
  const [v, setV] = useState(atual.includes('@') ? '' : atual)
  const limpo = v.trim().replace(/\s+/g, ' ')
  const ok = limpo.length >= 3 && limpo !== atual
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ok) { tocar(); salvar(limpo) } }}>
      <CabFolha linha={linha} ic="perfil" sobre={linha === 2 ? 'Sua conta' : 'Sua conta'} t="Seu nome" fechar={fechar} />
      <label className="ajn-campo">
        <span>Nome completo</span>
        <input data-foco value={v} onChange={(e) => setV(e.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="done" maxLength={80} placeholder="Como aparece nos relatórios" />
      </label>
      <div className="ajn-assim" aria-live="polite"><small>Assim sai no relatório e na marca d’água do PDF</small><b>Vistoriado por {limpo || '…'}</b></div>
      <button type="submit" className="ajn-prim toque" disabled={!ok}><span>Salvar nome</span><span className="ajn-prim-bola" aria-hidden="true"><Ic n="ok" t={18} w={2.4} /></span></button>
    </form>
  )
}

// ---------------------------------------------------------------- folha: instalar
function Instalar({ linha, fechar }: { linha: Linha; fechar: () => void }) {
  return (
    <>
      <CabFolha linha={linha} ic="baixar" sobre={linha === 2 ? 'Este celular' : 'Este celular'} t="Instalar no celular" fechar={fechar} />
      <ul className="ajn-ganhos">
        <li><Ic n="raio" t={18} />Abre direto pelo ícone, em tela cheia</li>
        <li><Ic n="nuvem" t={18} />Continua salvando quando a internet cai</li>
        <li><Ic n="sino" t={18} />Recebe os alertas das vistorias</li>
      </ul>
      {instalarNoIphone() ? <PassosIphone nome={nomeDoIcone()} /> : <p className="ajn-passos"><Ic n="ajuda" t={18} />{passosInstalacao()}</p>}
      <button type="button" className="ajn-prim toque" data-foco onClick={fechar}><span>Entendi</span></button>
    </>
  )
}
/** Nome que o ícone ganha na Tela de Início do iPhone. */
const nomeDoIcone = () => document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content || 'Time em Campo'
function GuiaAlertasIphone({ linha, fechar }: { linha: Linha; fechar: () => void }) {
  return (
    <>
      <CabFolha linha={linha} ic="sino" sobre="Este iPhone" t="Alertas no iPhone" fechar={fechar} />
      <PassosIphone nome={nomeDoIcone()} />
      <button type="button" className="ajn-prim toque" data-foco onClick={fechar}><span>Entendi</span></button>
    </>
  )
}

// ---------------------------------------------------------------- folha: suporte
const ATALHOS_SUP = ['O PDF não abriu', 'Não acho um local', 'A foto não salvou', 'Outra dúvida']
function SuporteNovo({ linha, usuario, fechar }: { linha: Linha; usuario: { nome: string; email: string }; fechar: () => void }) {
  const [chamado, setChamado] = useState<Chamado | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (DEMO) return
    const a = ouvirMeuChamado(setChamado), b = ouvirMinhasMensagens(setMsgs)
    return () => { a(); b() }
  }, [])
  useEffect(() => { fim.current?.scrollIntoView?.({ block: 'end' }) }, [msgs.length])
  useEffect(() => { const c = campo.current; if (c) { c.style.height = 'auto'; c.style.height = Math.min(c.scrollHeight, 132) + 'px' } }, [texto])
  const enviar = async () => {
    const t = texto.trim()
    if (!t || ocupado) return
    tocar(); setOcupado(true); setErro('')
    try {
      if (DEMO) setMsgs((m) => [...m, { id: 'm' + m.length, autor: 'usuario', texto: t, em: Date.now() }])
      else await mandarSuporte(t, { de_nome: usuario.nome, app: 'Time em Campo', orgao: ORGAO })
      setTexto('')
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="ajn-sup">
      {/* dono 13/12: chamada de voz e de vídeo com o Time ADM, com a tela compartilhada se a pessoa quiser */}
      <CabFolha linha={linha} ic="apoio" sobre={linha === 2 ? 'Canal direto com o Time ADM' : 'Time ADM · uma conversa só'} t="Suporte" fechar={fechar}
        extra={<BotoesLigar destino={{ origem: 'suporte', para: 'suporte', app: 'Time em Campo', orgao: ORGAO }} />} />
      <div className="ajn-sup-msgs" aria-live="polite">
        {msgs.length === 0 && (
          <div className="ajn-sup-vazio">
            <p>Escreva o que precisa. O Time ADM responde aqui mesmo, nesta mesma conversa.{DEMO ? ' No exemplo, nada é enviado.' : ''}</p>
            <div className="ajn-sup-atalhos">{ATALHOS_SUP.map((a) => <button key={a} type="button" className="toque" onClick={() => { tocar(); setTexto(a === 'Outra dúvida' ? '' : a + '. '); campo.current?.focus() }}>{a}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={'ajn-bolha ' + (m.autor === 'usuario' ? 'eu' : 'adm')}>
            {m.autor === 'adm' && <small>Time ADM</small>}
            <p>{m.texto}</p><time>{hora(m.em)}{m.autor === 'usuario' && <Ic n="ok" t={12} w={2.6} />}</time>
          </div>
        ))}
        <div ref={fim} />
      </div>
      {chamado?.status === 'fechado' && <p className="ajn-fnota">Conversa encerrada. Se precisar, escreva de novo.</p>}
      {erro && <p className="nv-msg nv-msg-erro" role="alert">{erro}</p>}
      <form className="ajn-sup-enviar" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <textarea ref={campo} data-foco rows={1} maxLength={2000} placeholder="Escreva aqui" aria-label="Mensagem para o suporte" value={texto} onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); void enviar() } }} />
        <button type="submit" className="toque" disabled={ocupado || !texto.trim()} aria-label="Enviar"><Ic n="enviar" t={19} /></button>
      </form>
      {!DEMO && chamado?.status === 'aberto' && msgs.length > 0 && (
        <button type="button" className="ajn-link toque" disabled={ocupado} onClick={() => void encerrarSuporte().catch((e: Error) => setErro(e.message))}>Encerrar conversa</button>
      )}
    </div>
  )
}
