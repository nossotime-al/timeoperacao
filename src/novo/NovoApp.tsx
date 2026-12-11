import { useEffect, useState } from 'react'
import type { Perfil } from '../lib/modelo'
import { DEMO, aoMudarSessao, carregarPerfil, sair as sairDaConta } from '../lib/armazenamento'
import { traduzirErro } from '../lib/firebase'
import { EntradaNova } from './EntradaNova'
import { InicioNovo } from './InicioNovo'
import { NovaVistoria } from './NovaVistoria'
import { Painel, type Foco } from './Painel'
import { Ajustes } from './Ajustes'
import { Pastas } from './Pastas'
import { useLinha } from './linha'
import { useOperacao, type Pasta, type Rascunho } from './operacao'

/*
 * Rascunho do novo layout (etapa 1: Entrada + Início; etapa 2: tipo de visita, local e chegada; etapa 3: coleta por ambiente). Entrada separada: novo.html.
 * O app de hoje (index.html) não muda. Aqui só se LÊ do banco; nada é gravado no servidor (fora do exemplo, só o Suporte
 * escreve, na mesma conversa com o Time ADM do app de hoje).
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
  // etapa 6: Ajustes (aba Mais) e Pastas (aba da linha 3) são telas inteiras, como o Painel
  const [tela, setTela] = useState<'' | 'ajustes' | 'pastas'>('')
  // nome editado nos Ajustes: neste rascunho fica neste aparelho (nada é gravado no servidor)
  const [nomeLocal, setNomeLocal] = useState(() => { try { return localStorage.getItem('nv-nome') || '' } catch { return '' } })
  const mudarNome = (n: string) => { setNomeLocal(n); try { localStorage.setItem('nv-nome', n) } catch { /* sem armazenamento */ } }
  const entrarNaPasta = (p: Pasta) => { setRetomando(undefined); setTela(''); setPasta(p) }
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
  const usuario = { nome: nomeLocal || perfil.name || perfil.email, email: perfil.email }
  if (pasta) return <NovaVistoria key={pasta.orgao} linha={linha} pasta={pasta} uid={DEMO ? undefined : perfil.id} usuario={usuario} retomar={retomando} sair={() => { setRetomando(undefined); setPasta(null) }} />
  if (painel && op) return <Painel linha={linha} op={op} usuario={usuario} foco={painel} sair={() => setPainel(null)} />
  if (tela === 'ajustes') return <Ajustes linha={linha} mudarLinha={mudarLinha} usuario={usuario} mudarNome={mudarNome} op={op} sair={() => { setTela(''); void sair() }} voltar={() => setTela('')} />
  if (tela === 'pastas' && op) return <Pastas op={op} entrar={(p) => { setRetomando(undefined); setPasta(p) }} sair={() => setTela('')} />
  return <InicioNovo abrirPainel={setPainel} abrirAjustes={() => setTela('ajustes')} abrirPastas={() => setTela('pastas')} linha={linha} mudarLinha={mudarLinha} nome={nomeLocal || perfil.name} op={op} erro={erroOp} sair={() => void sair()} entrarNaPasta={entrarNaPasta} retomar={retomar} />
}

function Abrindo() {
  return <div className="nv-abrindo" aria-busy="true" aria-label="Abrindo"><span className="nv-gira" /></div>
}
