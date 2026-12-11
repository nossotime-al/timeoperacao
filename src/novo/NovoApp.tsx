import { useEffect, useState } from 'react'
import type { Perfil } from '../lib/modelo'
import { DEMO, aoMudarSessao, carregarPerfil, sair as sairDaConta } from '../lib/armazenamento'
import { traduzirErro } from '../lib/firebase'
import { EntradaNova } from './EntradaNova'
import { InicioNovo } from './InicioNovo'
import { NovaVistoria } from './NovaVistoria'
import { useLinha } from './linha'
import { useOperacao, type Pasta, type Rascunho } from './operacao'

/*
 * Rascunho do novo layout (etapa 1: Entrada + Início; etapa 2: tipo de visita, local e chegada). Entrada separada: novo.html.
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
  // etapa 2: tocar numa pasta abre a nova vistoria nela; retomar o rascunho é da etapa 3 (o Início mostra o aviso)
  const [pasta, setPasta] = useState<Pasta | null>(null)
  const entrarNaPasta = (p: Pasta) => setPasta(p)
  const retomar = (_r: Rascunho) => undefined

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
  if (pasta) return <NovaVistoria key={pasta.orgao} linha={linha} pasta={pasta} uid={DEMO ? undefined : perfil.id} sair={() => setPasta(null)} />
  return <InicioNovo linha={linha} mudarLinha={mudarLinha} nome={perfil.name} op={op} erro={erroOp} sair={() => void sair()} entrarNaPasta={entrarNaPasta} retomar={retomar} />
}

function Abrindo() {
  return <div className="nv-abrindo" aria-busy="true" aria-label="Abrindo"><span className="nv-gira" /></div>
}
