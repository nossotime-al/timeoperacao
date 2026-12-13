import { useEffect, useState, type FormEvent } from 'react'
import { aceitarConvite, ativarDono, conviteValido, criarContaDoDono, entrar, lerConvite, redefinirSenha, reenviarConfirmacao, type Convite } from './lib/acesso'
import { db, ORGAO, ORGAO_DO_LINK, problemaDaSenha, traduzirErro } from './lib/firebase'
import { get, ref } from 'firebase/database'
import { sair } from './lib/armazenamento'
import type { Perfil } from './lib/modelo'
import logoNossoTime from './assets/nosso-time.svg'
import { marcaGuardada } from './lib/marcaApp'
import { TelaCodigo } from './DuasEtapas'
import { metodosDe, whatsDoLogin, type Metodos } from './lib/duasEtapas'
import type { MultiFactorResolver } from 'firebase/auth'

type Props = { sessao: boolean; perfil: Perfil | null; aoMudar: () => void }

const params = new URLSearchParams(location.search)
const tokenConvite = params.get('convite') ?? ''
const primeiroAcesso = params.has('primeiro-acesso')
const limparEndereco = () => history.replaceState(null, '', location.pathname + location.hash)

function useAcao() {
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function executar(acao: () => Promise<void>) {
    setOcupado(true); setErro(''); setAviso('')
    try { await acao() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  return { erro, aviso, setAviso, ocupado, executar }
}

/*
 * Nome do cliente embaixo da marca (dono, 06/12): vem do Time ADM (orgaos/{órgão}/config/marca_nome, leitura pública),
 * pelo cliente do link ou o último usado neste aparelho. Sem cliente conhecido, fica só "nossotime.", sem cidade fixa.
 */
function Marca() {
  const [nome, setNome] = useState(marcaGuardada())
  useEffect(() => {
    let conhecido = Boolean(ORGAO_DO_LINK)
    try { conhecido ||= Boolean(localStorage.getItem('orgao')) } catch { /* */ }
    if (!conhecido) return
    void get(ref(db, `orgaos/${ORGAO}/config/marca_nome`)).then((s) => { const v = (s.val() as string) || ''; if (v) { setNome(v); try { localStorage.setItem('marca_nome', v) } catch { /* */ } } }).catch(() => undefined)
  }, [])
  return (
    <div className="marca-entrada">
      <img src={logoNossoTime} alt="Nosso Time" />
      {nome && <p className="marca-cliente">{nome}</p>}
    </div>
  )
}

function CampoSenha({ valor, mudar, nova }: { valor: string; mudar: (s: string) => void; nova?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <label className="field">Senha
      <span className="senha-linha">
        <input type={ver ? 'text' : 'password'} autoComplete={nova ? 'new-password' : 'current-password'} value={valor} onChange={(e) => mudar(e.target.value)} required />
        <button type="button" className="quiet" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>{ver ? '🙈' : '👁️'}</button>
      </span>
      {nova && <small className="dica">Mínimo de 8 caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.</small>}
    </label>
  )
}

/** Cadastro pelo link de convite: Nome, E-mail real e Senha. O token é queimado e a pessoa já entra. */
function TelaConvite({ aoMudar }: { aoMudar: () => void }) {
  const [c, setC] = useState<(Convite & { token: string }) | null | undefined>(undefined)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const { erro, ocupado, executar } = useAcao()
  useEffect(() => { void lerConvite(tokenConvite).then((x) => { setC(x); if (x?.nome_sugerido) setNome(x.nome_sugerido) }).catch(() => setC(null)) }, [])
  if (c === undefined) return <section className="panel auth"><Marca /><p>Conferindo o convite…</p></section>
  if (!conviteValido(c)) return (
    <section className="panel auth"><Marca />
      <h2>Convite inválido</h2>
      <p>Este link já foi usado, venceu ou foi revogado. Peça um novo convite ao ADM do Time em Campo.</p>
      <button onClick={() => { limparEndereco(); location.reload() }}>Ir para a entrada</button>
    </section>
  )
  return (
    <section className="panel auth"><Marca />
      <h2>Criar seu acesso</h2>
      <p>Convite válido até {new Date(c!.expira_em).toLocaleString('pt-BR', { timeZone: 'America/Maceio', dateStyle: 'short', timeStyle: 'short' })}. Use seu e-mail real: é por ele que você recupera a senha.</p>
      {erro && <div role="alert" className="error">{erro}</div>}
      <form onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (nome.trim().split(/\s+/).length < 2) throw new Error('Escreva nome e sobrenome.')
          const p = problemaDaSenha(senha); if (p) throw new Error(p)
          await aceitarConvite(tokenConvite, nome, email, senha)
          limparEndereco(); aoMudar()
        })
      }}>
        <label className="field">Nome e sobrenome<input autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        <label className="field">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <CampoSenha valor={senha} mudar={setSenha} nova />
        <button className="primary" disabled={ocupado}>Criar acesso e entrar</button>
      </form>
    </section>
  )
}

/** Primeiro acesso do dono (só quando o banco ainda não tem nenhum usuário). */
function TelaPrimeiroAcesso({ sessao, aoMudar }: { sessao: boolean; aoMudar: () => void }) {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const { erro, aviso, setAviso, ocupado, executar } = useAcao()
  if (sessao) return (
    <section className="panel auth"><Marca />
      <h2>Primeiro acesso do ADM</h2>
      <p>1. Abra o e-mail de confirmação que enviamos e toque no link. 2. Volte aqui e toque em <b>Ativar como ADM</b>.</p>
      {erro && <div role="alert" className="error">{erro}</div>}
      {aviso && <div role="status" className="notice">{aviso}</div>}
      <label className="field">Seu nome e sobrenome<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como aparece nos relatórios" /></label>
      <div className="row">
        <button className="primary" disabled={ocupado} onClick={() => void executar(async () => { await ativarDono(nome); limparEndereco(); aoMudar() })}>Ativar como ADM</button>
        <button disabled={ocupado} onClick={() => void executar(async () => { await reenviarConfirmacao(); setAviso('E-mail de confirmação enviado de novo.') })}>Reenviar e-mail</button>
        <button className="quiet" onClick={() => void sair()}>Sair</button>
      </div>
    </section>
  )
  return (
    <section className="panel auth"><Marca />
      <h2>Primeiro acesso do ADM</h2>
      <p>Crie a conta do dono. Depois confirme o e-mail pelo link que vai chegar.</p>
      {erro && <div role="alert" className="error">{erro}</div>}
      <form onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          const p = problemaDaSenha(senha); if (p) throw new Error(p)
          await criarContaDoDono(nome, email, senha)
          aoMudar()
        })
      }}>
        <label className="field">Nome e sobrenome<input value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        <label className="field">E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <CampoSenha valor={senha} mudar={setSenha} nova />
        <button className="primary" disabled={ocupado}>Criar conta</button>
      </form>
    </section>
  )
}

/** Tela pública: só E-mail, Senha, Entrar e Esqueci a senha (sem lista de clientes e sem pedir acesso). */
export function Entrada({ sessao, perfil, aoMudar }: Props) {
  const [modo, setModo] = useState<'login' | 'senha'>('login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const { erro, aviso, setAviso, ocupado, executar } = useAcao()
  const [resolvedor, setResolvedor] = useState<MultiFactorResolver | null>(null)

  if (tokenConvite && !sessao) return <TelaConvite aoMudar={aoMudar} />
  if (primeiroAcesso && (!perfil)) return <TelaPrimeiroAcesso sessao={sessao} aoMudar={aoMudar} />

  if (sessao && perfil && !perfil.approved) return (
    <section className="panel auth"><Marca />
      <h2>Acesso desativado</h2>
      <p>O acesso de {perfil.email} foi desativado pelo ADM.</p>
      <button onClick={() => void sair()}>Sair</button>
    </section>
  )
  if (sessao && !perfil) return (
    <section className="panel auth"><Marca />
      <h2>Sem acesso</h2>
      <p>Esta conta não tem acesso ao Time em Campo. A entrada é só por convite do ADM.</p>
      <button onClick={() => void sair()}>Sair</button>
    </section>
  )

  if (resolvedor) return (
    <TelaCodigo marca={<Marca />} destino={whatsDoLogin(resolvedor)} voltar={() => setResolvedor(null)}
      metodos={depoisDeEntrar(metodosDe(resolvedor, email, senha), aoMudar)} />
  )

  function enviar(e: FormEvent) {
    e.preventDefault()
    void executar(async () => {
      if (modo === 'login') { const r = await entrar(email, senha); if (r) setResolvedor(r); else aoMudar() }
      else { await redefinirSenha(email); setAviso('Se o e-mail tiver acesso, chega um link para criar uma nova senha. Veja também o spam.') }
    })
  }
  return (
    <section className="panel auth"><Marca />
      {erro && <div role="alert" className="error">{erro}</div>}
      {aviso && <div role="status" className="notice">{aviso}</div>}
      {new URLSearchParams(location.search).get('de') === 'nt' && <div role="status" className="notice">Você veio do Nosso Time. Entre uma vez com o <b>mesmo e-mail e senha</b>; depois fica salvo neste aparelho.</div>}
      <form onSubmit={enviar}>
        <label className="field">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {modo === 'login' && <CampoSenha valor={senha} mudar={setSenha} />}
        <button className="primary" disabled={ocupado}>{modo === 'login' ? 'Entrar' : 'Enviar link'}</button>
      </form>
      <div className="row">
        {modo === 'login'
          ? <button className="quiet" onClick={() => setModo('senha')}>Esqueci a senha</button>
          : <button className="quiet" onClick={() => setModo('login')}>Voltar</button>}
      </div>
    </section>
  )
}

/** Depois do código certo (WhatsApp ou app), segue para dentro do app. */
function depoisDeEntrar(m: Metodos, entrou: () => void): Metodos {
  return {
    whats: m.whats && { enviar: m.whats.enviar, confirmar: async (d, c) => { await m.whats!.confirmar(d, c); entrou() } },
    app: m.app && { confirmar: async (c) => { await m.app!.confirmar(c); entrou() } },
  }
}
