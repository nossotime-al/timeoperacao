import { useEffect, useState } from 'react'
import type { Perfil } from '../lib/modelo'
import { DEMO, aoMudarSessao, carregarPerfil, sair as sairDaConta } from '../lib/armazenamento'
import { traduzirErro } from '../lib/firebase'
import { AcessosNovo } from './AcessosNovo'
import { AjustesNovo } from './AjustesNovo'
import { EntradaNova } from './EntradaNova'
import { InicioNovo } from './InicioNovo'
import { NovaVistoria } from './NovaVistoria'
import { Painel, type Foco } from './Painel'
import { useLinha } from './linha'
import { useOperacao, type Pasta, type Rascunho } from './operacao'

/*
 * Rascunho do novo layout (etapa 1: Entrada + Início; etapa 2: tipo de visita, local e chegada; etapa 3: coleta por ambiente). Entrada separada: novo.html.
 * O app de hoje (index.html) não muda. Aqui só se LÊ do banco; nada é gravado no servidor.
 *   novo.html?demo           dados de exemplo, sem conta
 *   novo.html?linha=1|2|3    abre direto numa linha (fica guardada neste aparelho)
 * Convite e primeiro acesso continuam na tela de hoje: o endereço é passado para ela.
 */
const params = new URLSearchParams(location.search)
const PERFIL_DEMO = { id: 'demo', email: 'demo@nossotime.app', name: 'José Júnior', approved: true, ativo: true, role: 'inspetor', escopo_tela: 'inspecao' } as Perfil

export function NovoApp() {
  const [linha, mudarLinha] = useLinha()
  const [sessao, setSessao] = useState<boolean | null>(DEMO ? false : null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [carregando, setCarregando] = useState(!DEMO)
  const [erro, setErro] = useState('')
  const { op, erro: erroOp } = useOperacao(perfil?.approved && !DEMO ? perfil.id : undefined)

  // convite e primeiro acesso: tela de hoje, com o mesmo endereço
  useEffect(() => { if (params.has('convite') || params.has('primeiro-acesso')) location.replace('./' + location.search + location.hash) }, [])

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
  const mudarNome = (n: string) => { try { localStorage.setItem('nv-nome', n) } catch { /* sem armazenamento */ } setNomeLocal(n) }
  const entrarNaPasta = (p: Pasta) => { setRetomando(undefined); setPasta(p) }
  const retomar = (r: Rascunho) => {
    const p = op?.pastas.find((x) => x.orgao === r.orgao)
    if (!p) return
    setRetomando(r.local); setPasta(p)
  }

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
  if (pasta) return <NovaVistoria key={pasta.orgao} linha={linha} pasta={pasta} uid={DEMO ? undefined : perfil.id} usuario={{ nome: perfil.name || perfil.email, email: perfil.email }} retomar={retomando} sair={() => { setRetomando(undefined); setPasta(null) }} />
  const usuario = { nome: nomeLocal || perfil.name || perfil.email, email: perfil.email }
  // na proposta, o exemplo mostra a entrada do ADM; no app, só quem é adm_operacao
  const ehAdm = DEMO || perfil.role === 'adm_operacao'
  if (tela === 'acessos' && ehAdm) return <AcessosNovo linha={linha} voltar={() => setTela('ajustes')} euId={DEMO ? 'u1' : perfil.id} />
  if (tela === 'ajustes') return <AjustesNovo linha={linha} mudarLinha={mudarLinha} usuario={usuario} mudarNome={mudarNome} op={op} sair={() => { setTela(''); void sair() }} voltar={() => setTela('')}
    adm={ehAdm ? { pessoas: 4, convites: 2 } : undefined} abrirAcessos={ehAdm ? () => setTela('acessos') : undefined} />
  if (painel && op) return <Painel linha={linha} op={op} usuario={usuario} foco={painel} sair={(mais) => { setPainel(null); if (mais) setTela('ajustes') }} />
  return <InicioNovo abrirAjustes={() => setTela('ajustes')} abrirPainel={setPainel} abrirMais={maisAoVoltar} aoAbrirMais={() => setMaisAoVoltar(false)} linha={linha} mudarLinha={mudarLinha} nome={usuario.nome} op={op} erro={erroOp} sair={() => void sair()} entrarNaPasta={entrarNaPasta} retomar={retomar} />
}

function Abrindo() {
  return <div className="nv-abrindo" aria-busy="true" aria-label="Abrindo"><span className="nv-gira" /></div>
}
