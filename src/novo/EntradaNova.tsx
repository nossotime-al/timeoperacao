import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { MultiFactorResolver } from 'firebase/auth'
import { entrar, redefinirSenha } from '../lib/acesso'
import { metodosDe, whatsDoLogin, type Via } from '../lib/duasEtapas'
import { DEMO, traduzirErro } from '../lib/firebase'
import { marcaGuardada } from '../lib/marcaApp'
import iconeNt from '../assets/icone-nt.svg'
import marca from '../assets/nosso-time.svg'
import marcaBranca from '../assets/nosso-time-branco.svg'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { Ajuda } from './AjudaNova'


/*
 * Entrada nova (aprovada pelo dono em 10/12, nas três linhas). Só a marca Nosso Time: nenhum dado de cliente,
 * porque o Time em Campo atende vários clientes. Entrar, Esqueci a senha e o código das 2 etapas (WhatsApp ou app autenticador)
 * usam as mesmas funções do app de hoje. Convite e primeiro acesso continuam na tela de hoje.
 */
type Tela = 'login' | 'email' | 'senha' | 'esqueci'
type Props = { linha: Linha; aoEntrarDemo: () => void; problema?: 'desativado' | 'sem-acesso' | null; emailConta?: string; sair: () => void }

export function EntradaNova({ linha, aoEntrarDemo, problema, emailConta, sair }: Props) {
  const [tela, setTela] = useState<Tela>(linha === 3 ? 'email' : 'login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ver, setVer] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [resolvedor, setResolvedor] = useState<MultiFactorResolver | null>(null)
  const campoSenha = useRef<HTMLInputElement>(null)

  useEffect(() => { setTela(linha === 3 ? 'email' : 'login'); setErro(''); setAviso('') }, [linha])

  async function executar(f: () => Promise<void>) {
    setOcupado(true); setErro(''); setAviso('')
    try { await f() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  function entrarAgora(e?: FormEvent) {
    e?.preventDefault(); tocar()
    if (DEMO) { setOcupado(true); setTimeout(aoEntrarDemo, 650); return }
    void executar(async () => { const r = await entrar(email, senha); if (r) setResolvedor(r) })
  }
  function continuar(e: FormEvent) {
    e.preventDefault(); tocar()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErro('Digite um e-mail válido.'); return }
    setErro(''); setTela('senha'); setTimeout(() => campoSenha.current?.focus(), 60)
  }
  function enviarLink(e: FormEvent) {
    e.preventDefault(); tocar()
    void executar(async () => {
      if (!DEMO) await redefinirSenha(email)
      setAviso('Se o e-mail tiver acesso, chega um link para criar a senha nova. Veja também o spam.')
    })
  }
  const irEsqueci = () => { setTela('esqueci'); setErro(''); setAviso('') }
  const voltar = () => { setTela(linha === 3 ? (email ? 'senha' : 'email') : 'login'); setErro(''); setAviso('') }

  const mensagens = <>
    {erro && <p className="nv-msg nv-msg-erro" role="alert">{erro}</p>}
    {aviso && <p className="nv-msg nv-msg-ok" role="status">{aviso}</p>}
  </>
  const olho = (
    <button type="button" className="nv-olho" aria-label={ver ? 'Esconder senha' : 'Mostrar senha'} aria-pressed={ver} onClick={() => { tocar(); setVer(!ver) }}>
      <Ic n={ver ? 'olhoFechado' : 'olho'} />
    </button>
  )
  const botao = (rotulo: string, ocupadoRotulo: string, seta = false) => (
    <button className="nv-prim toque" disabled={ocupado} aria-busy={ocupado}>
      {ocupado ? <><span className="nv-gira" aria-hidden="true" />{ocupadoRotulo}</> : <>{rotulo}{seta && <Ic n="seta" />}</>}
    </button>
  )

  let corpo: ReactNode
  if (problema) {
    corpo = (
      <div className="nv-ent-form">
        <p className="nv-ent-titulo">{problema === 'desativado' ? 'Acesso desativado' : 'Sem acesso'}</p>
        <p className="nv-ent-sub">{problema === 'desativado' ? `O acesso de ${emailConta ?? 'esta conta'} foi desativado pelo ADM.` : 'Esta conta não tem acesso ao Time em Campo. A entrada é só por convite do ADM.'}</p>
        <button type="button" className="nv-prim toque" onClick={sair}>Sair</button>
      </div>
    )
  } else if (resolvedor) {
    corpo = <CodigoEntrada resolvedor={resolvedor} email={email} senha={senha} voltar={() => setResolvedor(null)} />
  } else if (tela === 'esqueci') {
    corpo = (
      <form className="nv-ent-form" onSubmit={enviarLink}>
        {linha !== 3 && <p className="nv-ent-titulo">Criar senha nova</p>}
        {linha !== 3 && <p className="nv-ent-sub">Digite seu e-mail. Mandamos um link para criar a senha nova.</p>}
        <Campo rotulo="E-mail" linha={linha}><input type="email" autoComplete="email" inputMode="email" required placeholder={linha === 3 ? 'nome@orgao.gov.br' : 'seu e-mail de trabalho'} value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
        {mensagens}
        {botao('Enviar link', 'Enviando…')}
        <button type="button" className="nv-link" onClick={voltar}>Voltar</button>
      </form>
    )
  } else if (linha === 3 && tela === 'email') {
    corpo = (
      <form className="nv-ent-form" onSubmit={continuar}>
        <Campo rotulo="E-mail" linha={3}><input type="email" autoComplete="username" inputMode="email" required autoFocus placeholder="nome@orgao.gov.br" value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
        {mensagens}
        {botao('Continuar', 'Procurando…', true)}
      </form>
    )
  } else if (linha === 3) {
    const nomeCliente = marcaGuardada()
    corpo = (
      <form className="nv-ent-form" onSubmit={entrarAgora}>
        <div className="nv-conta">
          <span className="nv-conta-av" aria-hidden="true">{(nomeCliente || email).slice(0, 2).toUpperCase()}</span>
          <span className="nv-conta-tx"><b>{nomeCliente || 'Sua conta'}</b><small>{email}</small></span>
          <button type="button" className="nv-link-mini" onClick={() => { setTela('email'); setSenha('') }}>Trocar</button>
        </div>
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <Campo rotulo="Senha" linha={3} extra={olho}><input ref={campoSenha} type={ver ? 'text' : 'password'} autoComplete="current-password" required placeholder="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        {mensagens}
        {botao('Entrar', 'Entrando…')}
        <button type="button" className="nv-link" onClick={irEsqueci}>Esqueci a senha</button>
      </form>
    )
  } else {
    corpo = (
      <form className="nv-ent-form" onSubmit={entrarAgora}>
        <div className="nv-campos">
          <Campo rotulo="E-mail" linha={linha}><input type="email" autoComplete="username" inputMode="email" required placeholder="seu e-mail de trabalho" value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
          <Campo rotulo="Senha" linha={linha} extra={olho}><input type={ver ? 'text' : 'password'} autoComplete="current-password" required placeholder={linha === 1 ? 'obrigatória' : '••••••••'} value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        </div>
        {mensagens}
        {botao('Entrar', 'Entrando…', linha === 2)}
        <div className="nv-ent-pe">
          <button type="button" className="nv-link" onClick={irEsqueci}>Esqueci a senha</button>
          {linha === 2 && <span className="nv-convite"><Ic n="cadeado" t={14} />Por convite<Ajuda chave="convite" /></span>}
        </div>
      </form>
    )
  }

  if (linha === 2) return (
    <main className="nv-entrada nv-e2">
      <div className="nv-e2-luz" aria-hidden="true" /><div className="nv-e2-grade" aria-hidden="true" />
      <header className="nv-e2-topo">
        <img src={marcaBranca} alt="Nosso Time" height={30} />
        <span className="nv-e2-pilula">Time em Campo</span>
        <h1>Vistorias em campo,<br /><span>gestão em tempo real.</span></h1>
      </header>
      <section className="nv-e2-folha">{corpo}</section>
    </main>
  )
  if (linha === 3) return (
    <main className="nv-entrada nv-e3">
      <img src={marca} alt="Nosso Time" height={30} className="nv-e3-marca" />
      <header className="nv-e3-topo">
        <span className="nv-e3-app">Time em Campo</span>
        <h1>{problema ? 'Time em Campo' : tela === 'senha' ? 'Bem-vindo de volta' : tela === 'esqueci' ? 'Criar senha nova' : 'Entrar'}</h1>
        {!problema && <p>{tela === 'senha' ? 'Digite sua senha para continuar.' : tela === 'esqueci' ? 'Mandamos um link para o seu e-mail.' : 'Use o e-mail de trabalho.'}</p>}
      </header>
      {corpo}
      <p className="nv-convite nv-e3-pe"><Ic n="cadeado" t={14} />Acesso só por convite.<Ajuda chave="convite" /></p>
    </main>
  )
  return (
    <main className="nv-entrada nv-e1">
      <div className="nv-e1-luz" aria-hidden="true" />
      <header className="nv-e1-topo">
        <img src={iconeNt} alt="" width={76} height={76} className="nv-e1-icone" />
        <h1>Time em Campo</h1>
        <span className="nv-e1-um">um app <img src={marca} alt="Nosso Time" height={16} /></span>
      </header>
      {corpo}
      <p className="nv-convite nv-e1-pe"><Ic n="cadeado" t={14} />Acesso só por convite<Ajuda chave="convite" /></p>
    </main>
  )
}

function Campo({ rotulo, linha, extra, children }: { rotulo: string; linha: Linha; extra?: ReactNode; children: ReactNode }) {
  return (
    <label className="nv-campo">
      <span className={linha === 3 ? 'nv-sr' : 'nv-campo-r'}>{rotulo}</span>
      <span className="nv-campo-in">{children}</span>
      {extra}
    </label>
  )
}

/** Código das 2 etapas (dono 13/12: SMS saiu): chega pelo WhatsApp ou aparece no app autenticador; o teclado do celular sugere o código sozinho. */
function CodigoEntrada({ resolvedor, email, senha, voltar }: { resolvedor: MultiFactorResolver; email: string; senha: string; voltar: () => void }) {
  const metodos = useMemo(() => metodosDe(resolvedor, email, senha), [resolvedor, email, senha])
  const vias: Via[] = [...(metodos.app ? ['app' as const] : []), ...(metodos.whats ? ['whats' as const] : [])]
  const [via, setVia] = useState<Via>(vias[0] ?? 'whats')
  const [desafio, setDesafio] = useState('')
  const [cod, setCod] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [espera, setEspera] = useState(0)
  const pedido = useRef(false)
  const whats = via === 'whats'
  async function mandar() {
    if (!metodos.whats) return
    setErro(''); setOcupado(true)
    try { setDesafio(await metodos.whats.enviar()); setEspera(60) } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  useEffect(() => { if (whats && !pedido.current) { pedido.current = true; void mandar() } }, [whats])
  useEffect(() => { if (espera <= 0) return; const t = setTimeout(() => setEspera(espera - 1), 1000); return () => clearTimeout(t) }, [espera])
  async function confirmar(e: FormEvent) {
    e.preventDefault(); tocar(); setErro(''); setOcupado(true)
    try { if (whats) await metodos.whats!.confirmar(desafio, cod); else await metodos.app!.confirmar(cod) } catch (x) { setErro(traduzirErro(x)); setCod(''); setOcupado(false) }
  }
  return (
    <form className="nv-ent-form" onSubmit={confirmar}>
      <p className="nv-ent-titulo">Código de segurança<Ajuda chave="codigo-entrada" /></p>
      <p className="nv-ent-sub">{whats ? `Mandamos 6 números pelo WhatsApp para ${whatsDoLogin(resolvedor)}.` : 'Abra o app autenticador e digite os 6 números de Nosso Time.'}</p>
      <label className="nv-campo nv-codigo"><span className="nv-sr">Código</span>
        <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={cod} onChange={(e) => setCod(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
      </label>
      {erro && <p className="nv-msg nv-msg-erro" role="alert">{erro}</p>}
      <button className="nv-prim toque" disabled={ocupado || (whats && !desafio) || cod.length < 6}>{ocupado ? 'Conferindo…' : 'Entrar'}</button>
      <div className="nv-ent-pe">
        <button type="button" className="nv-link" onClick={voltar}>Voltar</button>
        {whats && <button type="button" className="nv-link" disabled={espera > 0 || ocupado} onClick={() => void mandar()}>{espera > 0 ? `Reenviar em ${espera}s` : 'Reenviar código'}</button>}
        {vias.length > 1 && <button type="button" className="nv-link" disabled={ocupado} onClick={() => { setVia(whats ? 'app' : 'whats'); setCod(''); setErro('') }}>{whats ? 'Usar o app autenticador' : 'Receber pelo WhatsApp'}</button>}
      </div>
    </form>
  )
}
