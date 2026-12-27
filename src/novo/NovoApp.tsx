import { useEffect, useMemo, useState } from 'react'
import type { Perfil } from '../lib/modelo'
import { DEMO, aoMudarSessao, carregarPerfil, sair as sairDaConta } from '../lib/armazenamento'
import { ref, update } from 'firebase/database'
import { db, traduzirErro } from '../lib/firebase'
import { AcessosNovo } from './AcessosNovo'
import { AjustesNovo } from './AjustesNovo'
import { EntradaNova } from './EntradaNova'
import { InicioNovo } from './InicioNovo'
import { NovaVistoria } from './NovaVistoria'
import { Painel, type Foco } from './Painel'
import { useLinha, useTema, type Linha, type Tema } from './linha'
import { ligarChamadas } from '../chamada/app'
import { semRascunhos, useOperacao, type Pasta, type Rascunho } from './operacao'
import { useAceiteDoTermo } from '../termo/ligar'

/*
 * O Time em Campo, nos três modelos aprovados (Aurora, Cockpit e Marca): entrada, início, nova vistoria, coleta, painel,
 * relatório, ajustes e acessos. Lê e grava nos mesmos lugares do banco que o app anterior (escolas, unidades e vistorias não mudam).
 *   ?demo           dados de exemplo, sem conta e sem gravar nada
 *   ?linha=1|2|3    abre direto numa linha (fica guardada neste aparelho)
 *   ?tema=orbita    abre direto num dos layouts novos do Nosso Time (fica guardado neste aparelho)
 * Convite e primeiro acesso abrem em convite.html (a tela de criar a conta), com o mesmo endereço.
 */
const params = new URLSearchParams(location.search)
const PERFIL_DEMO = { id: 'demo', email: 'demo@nossotime.app', name: 'José Júnior', approved: true, ativo: true, role: 'inspetor', escopo_tela: 'inspecao' } as Perfil

export function NovoApp() {
  const [linhaGuardada, mudarLinhaBase] = useLinha()
  // layouts novos do Nosso Time (dono 27/12): por baixo é a linha 2, com as telas e as funções dela; muda só o desenho
  const [tema, mudarTema] = useTema()
  useEffect(() => { if (tema && linhaGuardada !== 2) mudarLinhaBase(2) }, [tema, linhaGuardada])
  const linha: Linha = tema ? 2 : linhaGuardada
  const mudarLinha = (l: Linha) => { mudarTema(null); mudarLinhaBase(l) }
  const escolherTema = (t: Tema) => { mudarLinhaBase(2); mudarTema(t) }
  const [sessao, setSessao] = useState<boolean | null>(DEMO ? false : null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [carregando, setCarregando] = useState(!DEMO)
  const [erro, setErro] = useState('')
  const { op: opLida, erro: erroOp, recarregar } = useOperacao(perfil?.approved && !DEMO ? perfil.id : undefined)
  // rascunhos apagados agora (com a senha): somem da lista sem esperar a próxima leitura
  const [apagados, setApagados] = useState<Set<string>>(() => new Set())
  const op = useMemo(() => (opLida ? semRascunhos(opLida, apagados) : opLida), [opLida, apagados])

  // convite e primeiro acesso: a tela de criar a conta, com o mesmo endereço
  useEffect(() => { if (params.has('convite') || params.has('primeiro-acesso')) location.replace('./convite.html' + location.search + location.hash) }, [])

  useEffect(() => {
    if (DEMO) return
    return aoMudarSessao((u) => {
      setSessao(Boolean(u))
      if (!u) { setPerfil(null); setCarregando(false); return }
      setCarregando(true)
      carregarPerfil().then(setPerfil).catch((e: unknown) => setErro(traduzirErro(e))).finally(() => setCarregando(false))
    })
  }, [])

  async function sair() {
    if (DEMO) { setPerfil(null); return }
    await sairDaConta().catch(() => undefined)
  }
  // tocar numa pasta abre a nova vistoria nela; retomar um rascunho abre direto a coleta daquele local (etapa 3)
  const [pasta, setPasta] = useState<Pasta | null>(null)
  const [retomando, setRetomando] = useState<string | undefined>()
  const [painel, setPainel] = useState<Foco | null>(null)
  const [maisAoVoltar, setMaisAoVoltar] = useState(false)
  // etapa 6: Mais abre os Ajustes; etapa 7: o ADM chega aos Acessos por eles
  const [tela, setTela] = useState<'' | 'ajustes' | 'acessos'>('')
  const [nomeLocal, setNomeLocal] = useState(() => { try { return localStorage.getItem('nv-nome') || '' } catch { return '' } })
  const mudarNome = (n: string) => {
    try { localStorage.setItem('nv-nome', n) } catch { /* sem armazenamento */ }
    setNomeLocal(n)
    // no app, o nome vai para o cadastro em cada secretaria (como o "Meu nome" de hoje)
    if (!DEMO && perfil && op) for (const p of op.pastas) void update(ref(db, `orgaos/${p.orgao}/usuarios/${perfil.id}`), { nome: n }).catch(() => undefined)
  }
  // Acessos: secretarias em que a pessoa é ADM, e os números que aparecem nos Ajustes
  const admPastas = DEMO ? undefined : op?.pastas.filter((p) => p.adm)
  const [contaAdm, setContaAdm] = useState<{ pessoas: number; convites: number } | null>(null)
  useEffect(() => {
    if (DEMO || tela !== 'ajustes' || !admPastas?.length) return
    let vivo = true
    void import('./acessosNuvem').then((n) => n.lerAcessos(admPastas.map((p) => p.orgao), () => [])).then((r) => {
      if (vivo) setContaAdm({ pessoas: r.pessoas.filter((p) => p.ativo).length, convites: r.convites.filter((c) => c.estado === 'aberto' && c.expira > Date.now()).length })
    }).catch(() => undefined)
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela, admPastas?.map((p) => p.orgao).join(',')])
  const entrarNaPasta = (p: Pasta) => { setRetomando(undefined); setPasta(p) }
  const retomar = (r: Rascunho) => {
    const p = op?.pastas.find((x) => x.orgao === r.orgao)
    if (!p) return
    setRetomando(r.local); setPasta(p)
  }

  // dono 13/12: chamada de voz e vídeo com o suporte (no exemplo, o Time ADM é simulado e nada é enviado)
  const nomeChamada = perfil?.approved ? nomeLocal || perfil.name || perfil.email : null
  useEffect(() => (nomeChamada ? ligarChamadas(nomeChamada) : undefined), [nomeChamada])

  // dono 27/12: só abre depois de aceitar a versão atual do termo de uso (src/termo)
  const aceitouTermo = useAceiteDoTermo(!DEMO && perfil?.approved && perfil.ativo !== false ? perfil.id : undefined)
  if (carregando || sessao === null) return <Abrindo />
  const problema = sessao && !DEMO ? (!perfil ? 'sem-acesso' : perfil.ativo === false ? 'desativado' : !perfil.approved ? 'sem-acesso' : null) : null
  if (!perfil?.approved || problema) {
    return (
      <>
        {erro && <p className="nv-msg nv-msg-erro nv-msg-topo" role="alert">{erro}</p>}
        <EntradaNova linha={linha} aoEntrarDemo={() => setPerfil(PERFIL_DEMO)} problema={problema} emailConta={perfil?.email} sair={() => void sair()} />
      </>
    )
  }
  if (!DEMO && !aceitouTermo) return <Abrindo />
  if (pasta) return <NovaVistoria key={pasta.orgao} linha={linha} pasta={pasta} uid={DEMO ? undefined : perfil.id} usuario={{ nome: perfil.name || perfil.email, email: perfil.email }} retomar={retomando} sair={() => { setRetomando(undefined); setPasta(null) }} />
  const usuario = { nome: nomeLocal || perfil.name || perfil.email, email: perfil.email }
  // no exemplo, a entrada do ADM; no app, quem é ADM em ao menos uma secretaria
  const ehAdm = DEMO || Boolean(admPastas?.length)
  if (tela === 'acessos' && ehAdm) return <AcessosNovo linha={linha} voltar={() => setTela('ajustes')} euId={DEMO ? 'u1' : perfil.id} pastas={admPastas} />
  if (tela === 'ajustes') return <AjustesNovo linha={linha} mudarLinha={mudarLinha} tema={tema} escolherTema={escolherTema} usuario={usuario} mudarNome={mudarNome} op={op} sair={() => { setTela(''); void sair() }} voltar={() => setTela('')}
    adm={ehAdm ? (DEMO ? { pessoas: 4, convites: 2 } : contaAdm ?? { pessoas: 0, convites: 0 }) : undefined} abrirAcessos={ehAdm ? () => setTela('acessos') : undefined} />
  if (painel && op) return <Painel linha={linha} op={op} usuario={usuario} foco={painel} recarregarOp={recarregar} sair={(mais) => { setPainel(null); if (mais) setTela('ajustes') }} />
  return <InicioNovo atualizar={recarregar} abrirAjustes={() => setTela('ajustes')} abrirPainel={setPainel} abrirMais={maisAoVoltar} aoAbrirMais={() => setMaisAoVoltar(false)} linha={linha} mudarLinha={mudarLinha} tema={tema} escolherTema={escolherTema} nome={usuario.nome} op={op} erro={erroOp} sair={() => void sair()} entrarNaPasta={entrarNaPasta} retomar={retomar} apagouRascunho={(id) => setApagados((s) => new Set(s).add(id))} />
}

function Abrindo() {
  return <div className="nv-abrindo" aria-busy="true" aria-label="Abrindo"><span className="nv-gira" /></div>
}
