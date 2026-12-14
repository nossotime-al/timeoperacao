import { Ajuda } from './Ajuda'
import { AJUDA_ATALHO } from './lib/ajuda'
import { PedidoMicrofone } from './Microfone'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone, Mesa } from './Mesa'
import { EscolherRegiao, FocoBarra, TrocarSecretaria, type Local } from './Foco'
import { Inicio, varianteInicio } from './Inicio'
import { EntradaResolve } from './EntradaResolve'
import { Chamados } from './Chamados'
import { InicioInspecaoNova } from './InspecaoNova'
import { aoMudarTarefa, lerUltima, marcarRegiao, marcarUnidade, sairDaTarefa, type Funcao, type Ultima } from './lib/navegacao'
import { Campo, Selo } from './ui'
import logoNossoTime from './assets/nosso-time.svg'
import logoNossoTimeBranco from './assets/nosso-time-branco.svg'
import { get, ref } from 'firebase/database'
import {
  LIMITE_BYTES, SITUACOES, descricaoDoAmbiente, linkMapa, obsComConteudo, UNIDADES, dataBR, hoje, novoId, semAcento,
  type Midia, type VisitaAntiga, type Perfil, type Unidade, type Vistoria,
} from './lib/modelo'
import {
  DEMO, apagarFotosLocais, excluirVistoria, carregarPerfil, carregarHistorico, carregarUnidades, carregarVistorias, gravarDemo, lerDemo,
  juntarRascunho, lerRascunhoNoServidor, limparFotosAntigas, marcarRemovidos, midiaDemo, salvarVistoria, temFotosLocais,
  aoMudarSessao, sair as sairDaConta, salvarMeuNome, minhasSecretarias,
} from './lib/armazenamento'
import { db, no, ORGAO, DEMO_MODS } from './lib/firebase'
import { ativarAvisos, avisosSuportados, vigiarInspecoes } from './lib/pwa'
import { carimbarComDados, localizacao } from './lib/imagem'
import { Chegada, type DadosChegada } from './Chegada'
import { abrirWhatsApp, resumoWhatsApp } from './lib/whatsapp'
import escolasSemed from './data/escolas-semed.json'
import { Acessos } from './Acessos'
import { Entrada } from './Entrada'
import { Formulario, faltasDaObservacao, faltasDoAmbiente, type Destino } from './Formulario'
import { AparenciaLista, ehClassico, useClassico, useModeloEstilo } from './Aparencia'
import { InicioModelo } from './InicioModelos'
import { Suporte } from './Suporte'
import { modulosDe, telaInspecaoDe, ORGAO_ESCOLHE_TELA, type TelaInspecao, type Fala } from './lib/modelo'
import { pontosDaUnidade } from './lib/referencia'
import { Instalar } from './Instalar'
import { Painel, type SecaoPainel } from './Painel'
import { usarFixados } from './Fixados'
import { ESTILOS_RELATORIO, Relatorio, type EstiloRelatorio } from './Relatorio'
import { compactar, problemasDaRede, ranking, resumir } from './lib/analise'
import { DRIVE_LIGADO, carregarArquivosRelatorio, enviarAoDrive, enviarFoto, arquivosNoDrive, enviandoAgora, jaNoDrive, salvarArquivosRelatorio, type ArquivosRelatorio } from './lib/drive'
import { gerarPdf, type ResultadoPdf } from './lib/pdf'
import { CFG } from './config'
import { FotoOu, TrocarFoto } from './lib/fotoPerfil'
import { RESOLVE, NOME_APP, APP_COMPLETO } from './lib/app'
import { GuiaIphone, precisaGuiaIphone } from './GuiaIphone'
import { AvisoVersao, BotaoAtualizar, definirNumeros } from './Atualizar'
import { AvisoOffline } from './AvisoOffline'
import { ligarEnvioAutomatico } from './lib/offline'
import { definirArea } from './lib/termos'
import { FormularioTela } from './Formularios'
import { escutarModelosProprios } from './lib/formularios'
import { formulariosDaArea, type ModeloFormulario } from './lib/formulariosCatalogo'
import { registrarPush } from './lib/push'
import { ligarPresenca } from './lib/presenca'
import { aplicarMarcaDoCliente, nomeDaMarca, voltarMarcaPadrao } from './lib/marcaApp'
import { ColetarAssinatura } from './Assinatura'
import { Roteiro } from './Roteiro'
import { avaliarComIA, enderecoAudio, guardarAudioNaNuvem, type NotaIA } from './lib/iaVistoria'

type Tela = 'mesa' | 'inicio' | 'unidades' | 'painel' | 'roteiro' | 'vistoria' | 'relatorios' | 'acessos' | 'escolas' | 'chamados'

function Atalho({ ic, t, n, e, onClick, destaque, alerta }: { ic: string; t: string; n: string; e: string; onClick: () => void; destaque?: boolean; alerta?: boolean }) {
  return (
    <button className={'atalho' + (destaque ? ' destaque' : '') + (alerta ? ' alerta' : '')} onClick={onClick}>
      <span className="a-ic" aria-hidden="true">{ic}</span>
      <span className="a-num">{n}</span>
      <span className="a-tit">{t}{AJUDA_ATALHO[t] && <Ajuda chave={AJUDA_ATALHO[t]} />}</span>
      <span className="a-desc">{e}</span>
    </button>
  )
}

/** Onde está o PDF deste relatório: na nuvem (com as fotos) ou ainda só neste aparelho. */
function PainelPdf({ v, arquivos, enviar, baixar, ocupado }: {
  v: Vistoria; arquivos: ArquivosRelatorio | null; enviar: () => void; baixar: () => void; ocupado: boolean
}) {
  const [tem, setTem] = useState(false)
  useEffect(() => { void temFotosLocais(v).then(setTem) }, [v.id, arquivos])
  if (arquivos) return (
    <div className="panel aviso-fotos ok no-print">
      <p><b>✅ Guardado na nuvem:</b> o PDF e as fotos deste relatório. Toda a equipe vê aqui no app.</p>
      <div className="row">
        <a className="btn primary" href={arquivos.pdf_url} target="_blank" rel="noopener noreferrer">📄 Abrir PDF</a>
      </div>
    </div>
  )
  return (
    <div className="panel aviso-fotos no-print">
      {DRIVE_LIGADO && !DEMO
        ? <p><b>☁️ Este relatório ainda não foi para a nuvem.</b>{tem ? ' As fotos estão só neste aparelho: envie agora para não perder.' : ''}</p>
        : <p><b>📷 As fotos não ficam guardadas no app.</b> Elas estão só neste aparelho para montar o PDF. Baixe o PDF e guarde.{tem ? ' As fotos saem deste aparelho sozinhas em 24 horas.' : ''}</p>}
      <div className="row">
        {DRIVE_LIGADO && !DEMO && <button className="primary" disabled={ocupado} onClick={enviar}>☁️ Enviar para a nuvem</button>}
        <button className={DRIVE_LIGADO && !DEMO ? '' : 'primary'} disabled={ocupado} onClick={baixar}>📄 Baixar PDF</button>
        {tem && !(DRIVE_LIGADO && !DEMO) && <button onClick={async () => { if (confirm('Já guardou o PDF? As fotos desta vistoria serão apagadas deste aparelho.')) { await apagarFotosLocais(v); setTem(false); location.reload() } }}>✓ Já guardei · apagar fotos</button>}
      </div>
    </div>
  )
}

function PedirNome({ aoSalvar, inicial = '', cancelar }: { aoSalvar: (nome: string) => void; inicial?: string; cancelar?: () => void }) {
  const [nome, setNome] = useState(inicial)
  const [erro, setErro] = useState('')
  return (
    <form className="panel continuar" onSubmit={async (e) => {
      e.preventDefault()
      if (nome.trim().split(/\s+/).length < 2) { setErro('Escreva nome e sobrenome.'); return }
      try { await salvarMeuNome(nome.trim()); aoSalvar(nome.trim()) } catch (e) { setErro((e as Error).message) }
    }}>
      <h2>{inicial ? 'Editar meu nome' : 'Como você quer aparecer nos relatórios?'}</h2>
      {inicial && <p className="dica">É o nome que aparece em "Em visita agora", nos rascunhos e como vistoriador(a) das próximas vistorias.</p>}
      <div className="row"><input className="busca-campo" style={{ flex: 1 }} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome e sobrenome" autoComplete="name" autoFocus={Boolean(inicial)} />
        <button className="primary">Salvar</button>{cancelar && <button type="button" onClick={cancelar}>Cancelar</button>}</div>
      {erro && <p className="error">{erro}</p>}
    </form>
  )
}

export default function App() {
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [sessao, setSessao] = useState<boolean>(DEMO)
  const [carregando, setCarregando] = useState(!DEMO)
  const [unidades, setUnidades] = useState<Unidade[]>(DEMO ? (escolasSemed as Unidade[]) : UNIDADES)
  const [vistorias, setVistorias] = useState<Vistoria[]>(DEMO ? lerDemo() : [])
  const [historico, setHistorico] = useState<VisitaAntiga[]>([])
  const [editandoNome, setEditandoNome] = useState(false)
  // '' = ainda não baixado · data = baixado desde essa data · 'tudo' = baixado inteiro
  const [historicoAte, setHistoricoAte] = useState('')
  function baixarHistorico(tudo: boolean) {
    const desde = tudo ? undefined : new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)
    void carregarHistorico(desde).then((h) => { setHistorico(h); setHistoricoAte(tudo ? 'tudo' : desde!) })
  }
  const [tela, setTela] = useState<Tela>((location.hash.slice(1) as Tela) || (ehClassico() ? 'inicio' : 'mesa'))
  // dono 08/12: Time em Campo só coleta; Chamados, Painel e Roteiro não abrem mais aqui
  useEffect(() => {
    // Time Resolve (timeresolve.site): só chamados; qualquer outra tela volta para Chamados
    if (RESOLVE) { if (tela !== 'chamados' && tela !== 'acessos') { location.hash = 'chamados'; setTela('chamados') } return }
    if (tela === 'chamados' || tela === 'painel' || tela === 'roteiro' || tela === 'escolas') { location.hash = 'inicio'; setTela('inicio') }
  }, [tela])
  const [secaoPainel, setSecaoPainel] = useState<SecaoPainel>('ranking')
  const fixados = usarFixados(perfil?.id)
  const [executivo, setExecutivo] = useState(false)
  useEffect(() => {
    if (DEMO || !sessao || !perfil?.id) { setExecutivo(false); return }
    const uid = perfil.id
    Promise.all([
      get(ref(db, `instituicoes/prefeitura-maceio/gabinete/${uid}`)).catch(() => null),
      get(ref(db, `instituicoes/prefeitura-maceio/orgaos/${ORGAO}/membros/${uid}/tipo`)).catch(() => null),
    ]).then(([g, t]) => setExecutivo(g?.val() === true || t?.val() === 'secretario'))
  }, [sessao, perfil?.id])
  const [aberta, setAberta] = useState<Vistoria | null>(null)
  // B3-04: formulários das equipes (um por assunto, liberados no Time ADM)
  const [areaCfg, setAreaCfg] = useState('')
  const [formsProprios, setFormsProprios] = useState<ModeloFormulario[]>([])
  const [formAberto, setFormAberto] = useState<string | null>(null)
  const [relatorioId, setRelatorioId] = useState('')
  const [confirmarGerar, setConfirmarGerar] = useState(false)
  // B3-02: notas que a IA deu (tela de conferência antes do PDF; a nota da IA é a que vale)
  const [notasIA, setNotasIA] = useState<NotaIA[] | null>(null)
  const [chegadaDe, setChegadaDe] = useState<Unidade | null>(null)
  const [busca, setBusca] = useState('')
  const [distrito, setDistrito] = useState(() => lerUltima()?.regiao ?? '')
  const [tipo, setTipo] = useState('')
  const [situacao, setSituacao] = useState('')
  const [fSituacao, setFSituacao] = useState('')
  const [fUnidade, setFUnidade] = useState('')
  const [fAmbiente, setFAmbiente] = useState('')
  const [fDe, setFDe] = useState('')
  const [fAte, setFAte] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [pendente, setPendente] = useState(false)
  const [logoUrl, setLogoUrl] = useState('')
  const [alertas, setAlertas] = useState(() => avisosSuportados() && Notification.permission)
  const [guiaIos, setGuiaIos] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [suporteAberto, setSuporteAberto] = useState(false)
  const [maisAberto, setMaisAberto] = useState(false)
  const [estilo, setEstilo] = useState<EstiloRelatorio>(() => {
    try { return (localStorage.getItem('estilo-relatorio') as EstiloRelatorio) || 'institucional' } catch { return 'institucional' }
  })
  const versao = useRef(0)
  const fila = useRef<Promise<void>>(Promise.resolve())
  const [faltas, setFaltas] = useState<string[]>([])

  const admin = !DEMO && perfil?.role === 'adm_operacao' && perfil.approved
  // cada pessoa só vê os módulos que tem (Inspeção / Abrir chamado / Resolver chamados); o ADM vê tudo
  // dono 07/12: resolver chamados saiu do Time em Campo (agora no Time Resolve, timeresolve.site); o acesso guardado não muda
  const modsReal = DEMO ? DEMO_MODS : modulosDe(perfil)
  // dono 07/12 (depois): ABRIR chamado também saiu; Time em Campo = vistorias, formulários e relatórios
  // Time Resolve: o contrário (só abrir e resolver chamados, sem inspeção)
  const mods = RESOLVE ? { ...modsReal, inspecao: false } : { ...modsReal, abrir: false, resolver: false }
  const soChamados = !mods.inspecao && (mods.abrir || mods.resolver)
  // quem não faz inspeção fica só na Mesa (Abrir/Resolver) e em Chamados
  const classico = useClassico()
  // estilo do app 1 a 4 (07/12): Início e vistoria com as telas novas
  const modeloEstilo = useModeloEstilo()
  // Clássico (modelo anterior): quem só mexe com chamados vai direto para Chamados, como antes; nos outros, para a Mesa
  useEffect(() => {
    const destino: Tela = classico ? 'chamados' : 'mesa'
    if (soChamados && tela !== 'chamados' && tela !== destino) { location.hash = destino; setTela(destino) }
  }, [soChamados, tela, classico])
  // ao trocar de modelo, a tela inicial acompanha
  useEffect(() => { if (classico && tela === 'mesa' && !soChamados) ir('inicio'); if (!classico && tela === 'inicio') ir('mesa') }, [classico]) // eslint-disable-line react-hooks/exhaustive-deps
  const unidadeAberta = unidades.find((u) => u.id === aberta?.unit_id)
  // Entrar direto na tarefa (29/11): fora do Clássico, quem não é ADM fica só na tarefa escolhida, sem abas
  const [foco, setFoco] = useState<Ultima | null>(() => lerUltima())
  useEffect(() => aoMudarTarefa(setFoco), [])
  const [nomeLocal, setNomeLocal] = useState('')
  useEffect(() => { if (!DEMO && sessao && perfil?.approved) return escutarModelosProprios(setFormsProprios) }, [sessao, perfil?.id, perfil?.approved])
  // Time Resolve: formulários e vistorias ficam no Time em Campo
  const meusForms = RESOLVE ? [] : formulariosDaArea(areaCfg, formsProprios).filter((f) => DEMO || admin || perfil?.formularios?.[f.id] === true)
  const minhasFuncoes = ([mods.inspecao && 'insp', mods.abrir && 'abrir', mods.resolver && 'res'].filter(Boolean)) as Funcao[]
  // todos passam pela tela inicial de cartões, inclusive o ADM (pedido do dono em 29/11)
  const usaFoco = DEMO || Boolean(perfil?.approved)
  // quem só tem 1 formulário (e nenhuma outra função) entra direto nele
  const soUmForm = minhasFuncoes.length === 0 && meusForms.length === 1 ? meusForms[0].id : null
  const formAtual = meusForms.find((f) => f.id === (formAberto ?? soUmForm)) ?? null
  const focoAtivo: Funcao | null = usaFoco && foco && foco.orgao === ORGAO && minhasFuncoes.includes(foco.funcao) ? foco.funcao : null
  const localAqui: Local = { orgao: ORGAO, nome: nomeLocal || CFG.secretaria, detalhe: unidades.length ? `${unidades.filter((u) => !u.arquivada).length} escola(s)` : undefined }
  // Acessos extras (Time ADM > Acessos): a pessoa troca de secretaria e o que preencher vai para a secretaria escolhida
  const secs = perfil && !DEMO ? minhasSecretarias() : []
  const locais: Local[] = secs.length > 1 && secs.some((x) => x.orgao === ORGAO)
    ? secs.map((x) => (x.orgao === ORGAO ? localAqui : { orgao: x.orgao, nome: x.nome || x.orgao }))
    : [localAqui]
  // inspeção por região (RA / distrito): lembra a região escolhida
  // Inspeção por região (RA): pronta, mas DESLIGADA. O dono pediu (29/11) que a inspeção da SEMED continue como está; a região fica para depois.
  const REGIAO_LIGADA = false
  const porRegiao = REGIAO_LIGADA && focoAtivo === 'insp' && ORGAO === 'semed-maceio'
  useEffect(() => { if (porRegiao) marcarRegiao(distrito) }, [porRegiao, distrito])
  // uma tarefa só: entra direto, sem tela de escolha
  // dentro da tarefa, só as telas dela
  useEffect(() => {
    if (!focoAtivo) return
    if (focoAtivo !== 'insp' && tela !== 'chamados' && (classico || tela !== 'mesa')) ir(classico ? 'chamados' : 'mesa')
  }, [focoAtivo, tela, classico]) // eslint-disable-line react-hooks/exhaustive-deps
  // Ao ENTRAR numa tarefa, começa na tela inicial dela (30/11): antes, quem vinha de Abrir/Resolver chamados
  // e tocava em Inspeção continuava na tela 'chamados' guardada, e às vezes abria a tela de chamados no lugar da inspeção.
  const focoAnterior = useRef(focoAtivo)
  useEffect(() => {
    if (focoAnterior.current === focoAtivo) return
    focoAnterior.current = focoAtivo
    if (focoAtivo === 'insp') ir('inicio')
  }, [focoAtivo]) // eslint-disable-line react-hooks/exhaustive-deps
  const bloqueada = aberta?.status === 'completed' && !DEMO && !admin
  // Tela de inspeção nova x antiga (30/11): só a SEMED escolhe por pessoa; os outros clientes usam sempre a nova.
  // Demonstração: ?tela=nova|antiga|ambas (sem isso, na SEMED mostra as duas).
  const permTela: TelaInspecao = DEMO
    ? ((t) => (t === 'nova' || t === 'antiga' || t === 'ambas' ? t : ORGAO === ORGAO_ESCOLHE_TELA ? 'ambas' : 'nova'))(new URLSearchParams(location.search).get('tela'))
    : telaInspecaoDe(perfil, ORGAO)
  // Só a tela nova (a troca com a antiga saiu da barra, pedido do dono 30/11)
  const telaNova = permTela !== 'antiga'
  // rascunho: quem começou ou a administração; relatório concluído: quem fez ou a administração
  const podeExcluir = (v: Vistoria) => DEMO || admin || v.owner === perfil?.id || !v.owner

  function ir(t: Tela) {
    location.hash = t; setTela(t); setErro(''); setAviso('')
    if (t === 'unidades') setTimeout(() => document.getElementById('lista-unidades')?.scrollIntoView({ block: 'start' }), 60)
    else window.scrollTo(0, 0)
  }
  function abrirPainel(s: SecaoPainel) { setSecaoPainel(s); ir('painel') }

  useEffect(() => {
    const f = () => setTela((location.hash.slice(1) as Tela) || (ehClassico() ? 'inicio' : 'mesa'))
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  // sessão do Firebase Auth
  useEffect(() => {
    if (DEMO) return
    return aoMudarSessao((u) => { setSessao(Boolean(u)); if (!u) { setCarregando(false); setPerfil(null) } })
  }, [])
  // brasão do cabeçalho (config/logo_url), com a logo do Nosso Time quando vazio
  const [suspenso, setSuspenso] = useState(false)
  const [marcaNome, setMarcaNome] = useState('')
  // dono 07/12: o atalho "Ir para o Nosso Time" saiu do menu
  useEffect(() => {
    if (sessao && !DEMO) void get(no('config')).then((s) => {
      const c = (s.val() ?? {}) as { logo_url?: string; suspenso?: boolean; nome?: string; cor?: string; marca_nome?: string; area?: string; ambientes?: string[] }
      definirArea(c.area, c.ambientes); setAreaCfg(c.area || '')
      setLogoUrl(c.logo_url || ''); setSuspenso(c.suspenso === true)
      // ícone do app = brasão do cliente, só depois do login
      const marca = c.marca_nome || nomeDaMarca(c.nome || CFG.secretaria)
      setMarcaNome(marca); setNomeLocal(c.nome || '')
      aplicarMarcaDoCliente(marca, NOME_APP, c.logo_url, c.cor)
    }).catch(() => undefined)
    if (!sessao) voltarMarcaPadrao()
  }, [sessao, perfil?.id])
  // alerta com o app fechado: registra o aparelho
  useEffect(() => { if (!DEMO && perfil?.approved && alertas === 'granted') void registrarPush(perfil.id) }, [perfil?.id, alertas])
  // presença (online / visto por último) para o Time ADM
  useEffect(() => { if (!DEMO && sessao && perfil?.approved) return ligarPresenca(perfil.id) }, [sessao, perfil?.id, perfil?.approved])
  // alertas no aparelho: inspeção começou ou foi concluída (de outras pessoas)
  useEffect(() => {
    if (DEMO || !perfil?.approved || alertas !== 'granted') return
    return vigiarInspecoes(perfil.id, (id) => unidadesRef.current.find((u) => u.id === id)?.name ?? 'escola')
  }, [perfil?.id, alertas])

  async function recarregar() {
    if (DEMO) return
    setCarregando(true)
    try {
      const p = await carregarPerfil()
      setPerfil(p)
      if (p?.approved) {
        const [u, v] = await Promise.all([carregarUnidades(), carregarVistorias()])
        setUnidades(u); setVistorias(v); setHistoricoAte('')
        void (DRIVE_LIGADO && !DEMO
          // com o Drive ligado, só apaga do aparelho o que já subiu (nada se perde se o envio falhou)
          ? jaNoDrive(v.filter((x) => x.status === 'completed').map((x) => x.id)).then((ok) => limparFotosAntigas(v.filter((x) => ok.has(x.id))))
          : limparFotosAntigas(v))
      }
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao carregar.') } finally { setCarregando(false) }
  }
  useEffect(() => { if (sessao && !DEMO) void recarregar() }, [sessao])
  // modo offline: envia sozinho o que ficou guardado no celular (ao abrir, ao voltar a internet e a cada minuto)
  useEffect(() => (sessao && !DEMO ? ligarEnvioAutomatico() : undefined), [sessao])

  async function executar(acao: () => Promise<void>) {
    setOcupado(true); setErro(''); setAviso('')
    try { await acao() } catch (e) {
      setErro(e instanceof Error ? e.message : (e as { message?: string })?.message ?? 'Falha ao executar a operação.')
    } finally { setOcupado(false) }
  }

  function lembrar(v: Vistoria) { setVistorias((l) => [v, ...l.filter((x) => x.id !== v.id)]) }

  async function gravar(v: Vistoria) {
    const p = fila.current.catch(() => {}).then(async () => {
      let salvo = v
      if (DEMO) gravarDemo(v); else salvo = await salvarVistoria(v)
      const agora = new Date().toISOString()
      lembrar({ ...salvo, updated_at: agora, created_at: v.created_at ?? agora })
      // trouxe algo que outra pessoa fez? põe na tela sem perder o que está sendo digitado
      if (salvo !== v && abertaRef.current?.id === v.id) {
        const n = juntarRascunho(abertaRef.current, salvo)
        abertaRef.current = n; setAberta(n)
      }
    })
    fila.current = p
    await p
  }

  // links do Google Drive do relatório aberto (PDF e fotos)
  const [arquivos, setArquivos] = useState<ArquivosRelatorio | null>(null)
  useEffect(() => { setArquivos(null); if (relatorioId) void carregarArquivosRelatorio(relatorioId).then(setArquivos) }, [relatorioId])

  /** Entrega o PDF: abre o "compartilhar" do celular (Drive, WhatsApp, e-mail) ou baixa o arquivo. */
  async function entregarPdf(p: ResultadoPdf) {
    const blob = new Blob([p.bytes as BlobPart], { type: 'application/pdf' })
    const arq = new File([blob], p.nome, { type: 'application/pdf' })
    try {
      if (navigator.canShare?.({ files: [arq] })) { await navigator.share({ files: [arq], title: p.nome }); return }
    } catch { /* cancelado ou sem permissão: baixa */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = p.nome; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  function baixarPdf(v: Vistoria) {
    void executar(async () => {
      setAviso('Montando o PDF…')
      const p = await gerarPdf(v, unidades.find((u) => u.id === v.unit_id))
      setAviso('PDF pronto.')
      await entregarPdf(p)
    })
  }
  // Nenhum relatório fica de fora do Drive. A cada 3 minutos (e ao abrir o app):
  //  • relatório concluído sem PDF no Drive → monta o PDF (fotos do celular ou do Drive) e envia;
  //  • relatório no Drive, mas com fotos que só este celular tem → envia as fotos e refaz o PDF.
  // Quem tenta: quem fez a vistoria e a administração (o PDF sai igual em qualquer celular).
  const reenviando = useRef(false)
  useEffect(() => {
    if (!DRIVE_LIGADO || DEMO || !perfil) return
    const tentar = async () => {
      if (reenviando.current || enviandoAgora()) return
      reenviando.current = true
      try {
        const lista = vistoriasRef.current.filter((v) => v.status === 'completed' && (v.owner === perfil.id || admin))
        if (!lista.length) return
        const noDrive = await arquivosNoDrive(lista.map((v) => v.id))
        for (const v of lista) {
          const rf = noDrive.get(v.id)
          const fotos = v.photos ?? []
          const faltam = fotos.filter((m) => !m.drive && !rf?.[m.id])
          const locais = (await Promise.all(faltam.map((m) => midiaDemo(m.id)))).filter(Boolean).length
          const idadeMin = (Date.now() - Date.parse(v.updated_at ?? '')) / 60000
          const enviar = rf ? locais > 0 : (faltam.length === 0 || locais > 0 || idadeMin > 15)
          if (!enviar) continue
          const u = unidades.find((x) => x.id === v.unit_id)
          try {
            // fotos que já subiram (registradas no relatório do Drive) não sobem de novo
            const comIds: Vistoria = { ...v, photos: fotos.map((m) => (m.drive || !rf?.[m.id] ? m : { ...m, drive: rf[m.id] })) }
            setEnvio(`${u?.name ?? 'Relatório'}: enviando para a nuvem…`)
            const a = await enviarAoDrive(comIds, u, await gerarPdf(comIds, u), () => undefined)
            await salvarArquivosRelatorio(a)
            if (v.owner === perfil.id) await apagarFotosLocais(v)
            if (relatorioIdRef.current === v.id) setArquivos(a)
            setAviso(`☁️ ${u?.name ?? 'Relatório'}: enviado para a nuvem.`)
          } catch { /* tenta de novo daqui a 3 minutos */ } finally { setEnvio('') }
        }
      } finally { reenviando.current = false }
    }
    const t = setInterval(() => void tentar(), 180_000)
    const primeira = setTimeout(() => void tentar(), 8_000)
    return () => { clearInterval(t); clearTimeout(primeira) }
  }, [perfil, admin])

  // Rascunho aberto: a cada 20 s traz o que outra pessoa acrescentou (fotos, ambientes, observações)
  useEffect(() => {
    if (DEMO || tela !== 'vistoria' || !aberta || aberta.status !== 'draft') return
    const id = aberta.id
    const t = setInterval(async () => {
      const r = await lerRascunhoNoServidor(id).catch(() => null)
      const atual = abertaRef.current
      if (!r || r.status !== 'draft' || !atual || atual.id !== id) return
      const n = juntarRascunho(atual, r)
      const conta = (x: Vistoria) => x.rooms.length + (x.photos ?? []).length + (x.observacoes ?? []).length
      if (conta(n) !== conta(atual) || (n.photos ?? []).some((m, i) => m.drive !== atual.photos?.[i]?.drive)) { abertaRef.current = n; setAberta(n) }
    }, 20_000)
    return () => clearInterval(t)
  }, [tela, aberta?.id, aberta?.status])

  // Fotos de rascunho que ainda não subiram: tenta de novo a cada minuto e sempre que o app volta para a tela
  const subindoPendentes = useRef(false)
  useEffect(() => {
    if (!DRIVE_LIGADO || DEMO || !perfil) return
    const tentar = async () => {
      if (subindoPendentes.current) return
      subindoPendentes.current = true
      try {
        const lista = [...(abertaRef.current ? [abertaRef.current] : []), ...vistoriasRef.current.filter((x) => x.id !== abertaRef.current?.id)]
        for (const v of lista.filter((x) => x.status === 'draft' && x.owner === perfil.id)) {
          for (const m of (v.photos ?? []).filter((p) => !p.drive)) {
            const blob = await midiaDemo(m.id)
            if (blob) await subirFoto(v.id, m, blob)
          }
        }
      } finally { subindoPendentes.current = false }
    }
    const t = setInterval(() => void tentar(), 60_000)
    const vis = () => { if (document.visibilityState === 'visible') void tentar() }
    document.addEventListener('visibilitychange', vis)
    void tentar()
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [perfil])

  /** Monta o PDF e manda PDF + fotos para o Google Drive; no app fica só o link. Depois tira as fotos do aparelho. */
  /** Depois de concluir: envia ao Drive em segundo plano; o vistoriador já pode seguir para a próxima unidade. */
  const [envio, setEnvio] = useState('')
  async function enviarEmSegundoPlano(v: Vistoria) {
    const u = unidades.find((x) => x.id === v.unit_id)
    if (!DRIVE_LIGADO || DEMO) { await enviarRelatorio(v); return }
    const nome = u?.name ?? 'unidade'
    try {
      setEnvio(`Montando o PDF de ${nome}…`)
      const p = await gerarPdf(v, u)
      const a = await enviarAoDrive(v, u, p, (t) => setEnvio(`${nome}: ${t}`))
      await salvarArquivosRelatorio(a)
      setArquivos((atual) => (relatorioIdRef.current === v.id ? a : atual))
      await apagarFotosLocais(v)
      setAviso(p.fotosSemArquivo ? `⚠️ ${nome}: na nuvem, mas ${p.fotosSemArquivo} foto(s) não foram encontradas.` : `✅ ${nome}: relatório na nuvem com todas as fotos.`)
    } catch {
      setAviso(`☁️ ${nome}: não foi para a nuvem agora. O app tenta de novo sozinho; as fotos ficam guardadas neste aparelho.`)
    } finally { setEnvio('') }
  }
  const relatorioIdRef = useRef(''); relatorioIdRef.current = relatorioId

  async function enviarRelatorio(v: Vistoria) {
    await executar(async () => {
      const u = unidades.find((x) => x.id === v.unit_id)
      setAviso('Montando o PDF…')
      const p = await gerarPdf(v, u)
      if (!DRIVE_LIGADO || DEMO) { setAviso('PDF pronto.'); await entregarPdf(p); return }
      const a = await enviarAoDrive(v, u, p, setAviso)
      await salvarArquivosRelatorio(a)
      setArquivos(a)
      await apagarFotosLocais(v)
      setAviso(p.fotosSemArquivo
        ? `⚠️ Relatório na nuvem, mas ${p.fotosSemArquivo} foto(s) não foram encontradas (nem no celular nem na nuvem).`
        : '✅ Relatório guardado na nuvem com todas as fotos.')
    })
  }

  // mensagens somem sozinhas
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 6000); return () => clearTimeout(t) }, [aviso])

  // salvamento automático do rascunho
  useEffect(() => {
    if (!aberta || !pendente || ocupado || bloqueada) return
    const minha = versao.current
    const t = window.setTimeout(() => {
      gravar(aberta).then(() => { if (minha === versao.current) setPendente(false) })
        .catch((e: Error) => setErro('Rascunho ainda não salvo. ' + e.message))
    }, 900)
    return () => clearTimeout(t)
  }, [aberta, pendente, ocupado])

  useEffect(() => {
    if (!pendente) return
    const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [pendente])

  function mudar(v: Vistoria) {
    const antes = abertaRef.current
    if (antes && antes.id === v.id) {
      const ids = (x: Vistoria) => [...x.rooms.map((r) => r.id), ...(x.photos ?? []).map((m) => m.id), ...(x.observacoes ?? []).map((o) => o.id)]
      const agora = new Set(ids(v))
      marcarRemovidos(v.id, ids(antes).filter((i) => !agora.has(i)))
    }
    versao.current++; setAberta(v); setPendente(true)
  }

  // ---- cada foto sobe para o Drive assim que é anexada: não depende de o celular guardar a foto
  const abertaRef = useRef<Vistoria | null>(null); abertaRef.current = aberta
  const vistoriasRef = useRef<Vistoria[]>([]); vistoriasRef.current = vistorias
  const unidadesRef = useRef<Unidade[]>([]); unidadesRef.current = unidades
  useEffect(() => { document.body.dataset.ocupado = ocupado ? 'sim' : 'nao' }, [ocupado])
  async function subirFoto(vid: string, m: Midia, blob: Blob) {
    if (!DRIVE_LIGADO || DEMO) return
    const base = abertaRef.current?.id === vid ? abertaRef.current : vistoriasRef.current.find((x) => x.id === vid)
    if (!base) return
    try {
      const driveId = await enviarFoto(base, unidades.find((u) => u.id === base.unit_id), m, blob)
      const marcar = (x: Vistoria): Vistoria => ({ ...x, photos: (x.photos ?? []).map((p) => (p.id === m.id ? { ...p, drive: driveId } : p)) })
      if (abertaRef.current?.id === vid) { const n = marcar(abertaRef.current); abertaRef.current = n; setAberta(n); setPendente(true) }
      else { const v = vistoriasRef.current.find((x) => x.id === vid); if (v && v.status === 'draft') await gravar(marcar(v)) }
    } catch { /* sem internet: sobe depois (ao gerar o relatório ou ao abrir o app) */ }
  }

  function abrir(u: Unidade, existente?: Vistoria, chegada?: DadosChegada) {
    // B3-03 (dono 07/12): vistoria nova só abre com a foto do local e o GPS (cartão de chegada)
    if (!existente && !chegada) { setChegadaDe(u); return }
    void executar(async () => {
      if (pendente && aberta && !bloqueada) await gravar(aberta)
      const v: Vistoria = existente ?? {
        id: novoId(), unit_id: u.id, inspected_on: hoje(), inspector: perfil?.name || perfil?.email || '',
        status: 'draft', rooms: [], general_reason: '', general_by: '',
        // B3-02 (dono 07/12): toda vistoria nova é por conversa (áudio, foto, texto) com a nota dada pela IA
        modo_ia: true,
        ...(chegada ? { chegada: { foto: chegada.foto, lat: chegada.lat, lng: chegada.lng, em: chegada.em,
          ...(chegada.precisao != null ? { precisao: chegada.precisao } : {}),
          ...(chegada.endereco ? { endereco: chegada.endereco } : {}),
          ...(chegada.distancia_m != null ? { distancia_m: chegada.distancia_m, fora: !!chegada.fora, ...(chegada.referencia ? { referencia: chegada.referencia } : {}) } : {}) } } : {}),
      }
      if (chegada) await midiaDemo(chegada.foto.id, chegada.arquivo)
      if (!existente) await gravar(v)
      setAberta(v); setPendente(false); marcarUnidade(u.id); ir('vistoria')
      if (chegada && DRIVE_LIGADO && !DEMO) {
        const vid = v.id
        void enviarFoto(v, u, chegada.foto, chegada.arquivo).then(async (drive) => {
          const marcar = (x: Vistoria): Vistoria => (x.chegada ? { ...x, chegada: { ...x.chegada, foto: { ...x.chegada.foto, drive } } } : x)
          if (abertaRef.current?.id === vid) { const n = marcar(abertaRef.current); abertaRef.current = n; setAberta(n); setPendente(true) }
          else { const x = vistoriasRef.current.find((y) => y.id === vid); if (x && x.status === 'draft') await gravar(marcar(x)) }
        }).catch(() => { /* sem internet: a foto fica no aparelho e entra no PDF por ele */ })
      }
    })
  }


  /** Anexa fotos (só fotos) à galeria da visita ou a um problema. Elas ficam só neste aparelho até o PDF. */
  async function anexar(destino: Destino, arquivos: File[]) {
    if (!aberta || !arquivos.length) return
    const base = aberta
    await executar(async () => {
      if (base.status === 'draft' && pendente) { await gravar(base); setPendente(false) }
      let atual = base
      for (const [n, original] of arquivos.entries()) {
        if (!original.type.startsWith('image/')) throw new Error('Só fotos podem ser anexadas (JPG, PNG, WebP ou HEIC).')
        if (original.size > LIMITE_BYTES) throw new Error('A foto passa de 50 MB.')
        setAviso(arquivos.length > 1 ? `Guardando ${n + 1} de ${arquivos.length}…` : 'Guardando a foto…')
        // carimbo: data, hora, escola, ambiente e GPS desenhados na foto antes de guardar ou enviar
        const ondeAgora = await localizacao()
        const ambNome = base.rooms.find((r) => r.id === destino.roomId)?.name ?? 'Observação geral'
        const { arq, onde, quando: agora } = await carimbarComDados(original, unidades.find((u) => u.id === base.unit_id)?.name ?? '', ambNome, ondeAgora)
        // a foto fica só neste aparelho até o PDF; não vai para servidor nenhum
        // toda foto pertence a um ambiente ou a uma observação
        const m: Midia = { id: novoId(), type: arq.type, name: arq.name, caption: '', room: destino.roomId, obs: destino.obsId, lat: onde?.lat, lng: onde?.lng, tirada_em: agora.toISOString() }
        await midiaDemo(m.id, arq)
        atual = { ...atual, photos: [...(atual.photos ?? []), m] }
        setAberta(atual); setPendente(true)
        await gravar(atual); setPendente(false)
        void subirFoto(atual.id, m, arq)
      }
      setAviso(arquivos.length === 1 ? 'Foto anexada. Agora descreva o que ela mostra.' : `${arquivos.length} fotos anexadas. Agora descreva cada uma.`)
    })
  }

  function excluir(v: Vistoria) {
    const u = unidades.find((x) => x.id === v.unit_id)
    const rel = v.status === 'completed'
    if (!confirm(rel
      ? `Excluir o relatório da vistoria em ${u?.name ?? 'unidade'} de ${dataBR(v.inspected_on)}? Ele vai para a lixeira por 30 dias (o ADM pode restaurar). O PDF e as fotos continuam na nuvem.`
      : `Excluir o rascunho da vistoria em ${u?.name ?? 'unidade'}${v.owner && v.owner !== perfil?.id && v.inspector ? ` (de ${v.inspector})` : ''}? Ele vai para a lixeira por 30 dias (o ADM pode restaurar).`)) return
    void executar(async () => {
      await excluirVistoria(v, u?.name)
      // o que está no Google Drive nunca é apagado pelo app (a administração apaga lá quando quiser)
      setVistorias((l) => l.filter((x) => x.id !== v.id))
      if (aberta?.id === v.id) { setAberta(null); setPendente(false); ir(rel ? 'relatorios' : ehClassico() ? 'inicio' : 'mesa') }
      if (relatorioId === v.id) setRelatorioId('')
      setAviso(rel ? 'Relatório excluído.' : 'Rascunho excluído.')
    })
  }

  async function concluir() {
    if (!aberta) return
    // Só o essencial é obrigatório; o que faltar fica em vermelho no próprio campo.
    const inspector = aberta.inspector.trim() || perfil?.name || perfil?.email || ''
    const lista: string[] = []
    if (!aberta.inspected_on) lista.push('data')
    if (!inspector) lista.push('vistoriador')
    if (!aberta.rooms.length) lista.push('conteudo')
    for (const r of aberta.rooms) lista.push(...faltasDoAmbiente(aberta, r))
    for (const o of aberta.observacoes ?? []) lista.push(...faltasDaObservacao(aberta, o))
    setFaltas(lista)
    if (lista.length) {
      const nomes = { data: 'a data', vistoriador: 'o nome do vistoriador', conteudo: 'pelo menos um ambiente' } as Record<string, string>
      const conta = (p: string) => lista.filter((k) => k.startsWith(p)).length
      const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios.replace('#', String(n)))
      const partes = [
        ...lista.filter((k) => nomes[k]).map((k) => nomes[k]),
        ...(conta('s:') ? [plural(conta('s:'), 'a situação de 1 ambiente', 'a situação de # ambientes')] : []),
        ...(conta('m:') ? [plural(conta('m:'), '1 áudio ou 1 foto em 1 ambiente', '1 áudio ou 1 foto em # ambientes')] : []),
        ...(conta('c:') ? [plural(conta('c:'), 'a categoria do problema de 1 ambiente péssimo', 'a categoria do problema de # ambientes péssimos')] : []),
                ...(conta('f:') ? [plural(conta('f:'), 'foto em 1 ambiente regular/péssimo', 'foto em # ambientes regulares/péssimos')] : []),
        ...(conta('l:') ? [plural(conta('l:'), 'descrever 1 foto em 1 ambiente regular/péssimo', 'descrever 1 foto em # ambientes regulares/péssimos')] : []),
      ]
      setErro(`Para concluir, falta: ${partes.join(', ')}. Está marcado em vermelho.`)
      return
    }
    setConfirmarGerar(true)
  }

  /** B3-02: a IA lê as falas, os textos e as fotos e dá a nota de cada ambiente. Só aqui gasta crédito. */
  async function avaliarIA() {
    if (!aberta) return
    setConfirmarGerar(false)
    await executar(async () => {
      const base: Vistoria = { ...aberta, inspector: aberta.inspector.trim() || perfil?.name || perfil?.email || '' }
      await gravar(base); setPendente(false)
      const { notas, modelo, transcricoes } = await avaliarComIA(base, setAviso)
      const mapa = new Map(notas.map((n) => [n.id, n]))
      // a IA também escreveu o que foi falado em cada áudio
      const ditos = new Map(transcricoes.filter((t) => t.texto).map((t) => [t.fala, t.texto]))
      const comTexto = (fs?: Fala[]) => fs?.map((f) => (f.tipo === 'audio' && !f.texto.trim() && ditos.has(f.id) ? { ...f, texto: ditos.get(f.id)! } : f))
      const v: Vistoria = {
        ...base, ia: { em: Date.now(), modelo },
        rooms: base.rooms.map((r) => {
          const n = mapa.get(r.id)
          const r2 = { ...r, falas: comTexto(r.falas) }
          return n ? { ...r2, situacao: n.situacao, descricao: n.descricao, categoria_problema: n.situacao === 'Péssimo' ? n.categoria_problema || 'Limpeza / Outros' : undefined } : r2
        }),
        observacoes: base.observacoes?.map((o) => {
          const novos = (o.falas ?? []).filter((f) => !f.texto.trim() && ditos.has(f.id)).map((f) => ditos.get(f.id)!)
          return novos.length ? { ...o, falas: comTexto(o.falas), texto: [o.texto.trim(), ...novos].filter(Boolean).join(' ') } : o
        }),
      }
      await gravar(v); setAberta(v); setNotasIA(notas); setAviso('')
    })
  }

  async function gerarRelatorio() {
    if (!aberta) return
    setConfirmarGerar(false); setNotasIA(null)
    const inspector = aberta.inspector.trim() || perfil?.name || perfil?.email || ''
    let concluida: Vistoria | null = null
    await executar(async () => {
      const pronta: Vistoria = { ...aberta, inspector, status: 'completed' }
      const v: Vistoria = { ...pronta, summary: compactar(pronta) }
      await gravar(v); setAberta(v); setPendente(false); setRelatorioId(v.id); ir('relatorios')
      concluida = v
    })
    if (concluida) { setAviso('✓ Inspeção concluída. O relatório está indo para a nuvem; pode seguir para a próxima escola.'); void enviarEmSegundoPlano(concluida) }
  }

  async function sair() {
    await executar(async () => {
      if (pendente && aberta && !bloqueada) { await gravar(aberta); setPendente(false) }
      await sairDaConta()
      sairDaTarefa() // no próximo login, abre de novo na tela de cartões
      setAberta(null); setUnidades([]); setVistorias([]); setPerfil(null); setRelatorioId(''); ir('inicio')
    })
  }

  /* ---------------------------------------------------------------- entrada, cadastro e aprovação */
  // Nome da cidade só uma vez por tela (pedido do dono 30/11): o topo azul já mostra "nossotime. Maceió",
  // então abaixo dele aparece "SEMED", e não "SEMED Maceió".
  const cidadeTopo = marcaNome || nomeDaMarca(CFG.secretaria)
  const semCidade = (t: string) => {
    if (varianteInicio() !== 'm1' || !cidadeTopo) return t
    const esc = cidadeTopo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const r = t.replace(new RegExp(`\\s*(?:[-–·]\\s*|\\b(?:de|do|da)\\s+)?${esc}(?=$|[\\s·,.)-])`, 'gi'), '').trim()
    return r || t
  }
  const cabecalho = (
    <header>
      {/* tocar na marca volta sempre para a tela principal */}
      <button type="button" className="ir-inicio" title="Início" aria-label="Voltar ao início" disabled={!sessao}
        onClick={() => (focoAtivo ? sairDaTarefa() : ir(classico ? (soChamados ? 'chamados' : 'inicio') : 'mesa'))}>
        <img src={(sessao && logoUrl) || logoNossoTime} alt={sessao && logoUrl ? CFG.orgao_logo_alt : 'Nosso Time'} onError={(e) => { e.currentTarget.src = logoNossoTime }} />
        {/* Modelo B (faixa azul): marca branca "nossotime. Maceió" no topo azul */}
        <span className="marca-fb" aria-hidden="true"><img src={logoNossoTimeBranco} alt="" /><b>{marcaNome || nomeDaMarca(CFG.secretaria)}</b></span>
        <span className="titulo-app"><b>{sessao ? CFG.secretaria : NOME_APP}</b><small>{sessao ? `Nosso Time ${marcaNome || nomeDaMarca(CFG.secretaria)} · ${NOME_APP}` : (RESOLVE ? 'Chamados' : 'Inspeção')}</small></span>
      </button>
      {/* botão visível de tela inicial (pedido do dono 30/11): a marca sozinha não deixa claro que volta ao início */}
      {sessao && <button type="button" className="quiet btn-tela-inicial no-print" title="Tela inicial" aria-label="Tela inicial"
        onClick={() => { dispatchEvent(new Event('ir-tela-inicial')); if (focoAtivo) sairDaTarefa(); else ir(classico ? (soChamados ? 'chamados' : 'inicio') : 'mesa') }}>
        <svg className="ico" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></svg><span>Início</span>
      </button>}
      <BotaoAtualizar className="quiet" />
      {/* Nova x antiga na barra de cima, em todas as telas (antes só aparecia dentro da inspeção) */}
      <AvisoVersao />
      {!DEMO && <AvisoOffline aoEnviar={() => void recarregar()} />}
      {guiaIos && <GuiaIphone nome={'Nosso Time ' + (marcaNome || nomeDaMarca(CFG.secretaria))} fechar={() => setGuiaIos(false)} />}
      {suporteAberto && sessao && <Suporte fechar={() => setSuporteAberto(false)} nome={perfil?.name || perfil?.email || 'Sem nome'} app={APP_COMPLETO} orgao={CFG.secretaria} />}
      <div className="menu-conta no-print">
        <button className="quiet menu-btn" aria-expanded={menuAberto} aria-label="Menu" title="Menu" onClick={() => setMenuAberto(!menuAberto)}><svg className="ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
        {menuAberto && (
          <div className="menu-fundo" onClick={() => setMenuAberto(false)}>
            <div className="menu-painel" role="menu" onClick={(e) => e.stopPropagation()}>
              {!DEMO && sessao && perfil && <p className="menu-quem"><span className="menu-quem-av" aria-hidden="true"><FotoOu uid={perfil.id}>{(perfil.name || perfil.email || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</FotoOu></span>{perfil.name || perfil.email}</p>}
              {!DEMO && sessao && <button className="menu-item sair menu-sair-topo" disabled={ocupado} onClick={() => { setMenuAberto(false); void sair() }}>Sair da conta</button>}
              {!DEMO && sessao && perfil?.approved && precisaGuiaIphone() && <button className="menu-item" onClick={() => { setMenuAberto(false); setGuiaIos(true) }}>🔔 Ativar alertas</button>}
              {!DEMO && sessao && perfil?.approved && alertas === 'default' && <button className="menu-item" onClick={() => { setMenuAberto(false); void ativarAvisos().then(() => setAlertas('granted')).catch((e: Error) => { setErro(e.message); setAlertas(Notification.permission) }) }}>🔔 Ativar alertas</button>}
              {focoAtivo && <button className="menu-item" onClick={() => { setMenuAberto(false); sairDaTarefa() }}>Voltar para a tela inicial</button>}
              {(DEMO || sessao) && <Instalar item />}
              {!DEMO && sessao && <button className="menu-item" onClick={() => { setMenuAberto(false); setSuporteAberto(true) }}>💬 Suporte</button>}
              {!DEMO && sessao && perfil && <button className="menu-item" onClick={() => { setMenuAberto(false); setEditandoNome(true) }}>Meu perfil: foto e nome</button>}
              <details className="menu-aparencia">
                <summary className="menu-item">Estilo do app</summary>
                <AparenciaLista aoEscolher={() => setMenuAberto(false)} />
              </details>
            </div>
          </div>
        )}
      </div>
    </header>
  )
  if (!DEMO && sessao && suspenso) {
    return (
      <div className="shell">{cabecalho}
        <div className="layout"><main>
          <section className="panel auth"><h2>Acesso suspenso</h2><p>O acesso deste órgão ao Time em Campo está suspenso no momento. Fale com a administração.</p>
            <button onClick={() => void sair()}>Sair</button></section>
        </main></div>
      </div>
    )
  }
  if (!DEMO && (!sessao || carregando || !perfil?.approved)) {
    return (
      <div className="shell">{cabecalho}
        <div className="layout"><main>
          {erro && <div role="alert" className="error">{erro}</div>}
          {carregando ? <p>Carregando…</p> : <Entrada sessao={sessao} perfil={perfil} aoMudar={() => void recarregar()} />}
        </main></div>
      </div>
    )
  }

  /* ---------------------------------------------------------------- dados derivados */
  const concluidas = vistorias.filter((v) => v.status === 'completed')
  const ultimaDe = (id: number) => concluidas.filter((v) => v.unit_id === id).sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))[0]
  const filtradas = unidades.filter((u) => (!distrito || u.district === distrito) && (!tipo || u.kind === tipo)
    && semAcento(u.name + ' ' + u.cnes + ' ' + u.address).includes(semAcento(busca))
    && (!situacao
      || (situacao === 'nunca' && !vistorias.some((v) => v.unit_id === u.id))
      || (situacao === 'rascunho' && vistorias.some((v) => v.unit_id === u.id && v.status === 'draft'))
      || (situacao === 'critica' && ultimaDe(u.id) && resumir(ultimaDe(u.id)!).nivel.nome !== 'Boa')))
  const rank = ranking(unidades, vistorias)
  const imediatas = rank.reduce((s, l) => s + l.resumo.pessimos, 0)
  const problemasRede = problemasDaRede(rank, 99).length
  const meusRascunhos = vistorias.filter((v) => v.status === 'draft' && (DEMO || v.owner === perfil?.id))
  // na região: primeiro as visitas abertas, depois as nunca vistoriadas, depois as visitadas há mais tempo
  const ordemDaVisita = (lista: Unidade[]) => {
    const peso = (u: Unidade) => meusRascunhos.some((v) => v.unit_id === u.id) ? '0' : ultimaDe(u.id) ? '2' + ultimaDe(u.id)!.inspected_on : '1'
    return [...lista].sort((a, b) => peso(a).localeCompare(peso(b)) || a.name.localeCompare(b.name))
  }
  // "Seu dia em números": o que aparece ao tocar em 🔄 (Chamados e Painel registram os seus próprios números)
  if (tela !== 'chamados' && tela !== 'painel') {
    const dias = [...Array(7)].map((_, i) => new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10))
    const semana = dias.map((d) => concluidas.filter((v) => v.inspected_on.slice(0, 10) === d).length)
    const visitadas = new Set(concluidas.map((v) => v.unit_id)).size
    definirNumeros([
      { rotulo: 'Inspeções na semana', numero: semana.reduce((a, b) => a + b, 0), cor: '#4FB3F2', texto: 'inspeções concluídas nos últimos 7 dias', serie: semana },
      { rotulo: 'Unidades visitadas', numero: unidades.length ? Math.round((visitadas / unidades.length) * 100) : 0, sufixo: '%', cor: '#4fe3a1', texto: `${visitadas} de ${unidades.length} já têm inspeção` },
      { rotulo: 'Resolver primeiro', numero: imediatas, cor: '#ff7b7b', texto: imediatas === 1 ? 'ambiente péssimo na rede' : 'ambientes péssimos na rede' },
    ])
  }
  const relatorio = concluidas.find((v) => v.id === relatorioId)
  const recorte = concluidas.filter((v) => {
    const u = unidades.find((x) => x.id === v.unit_id)
    return u && (!distrito || u.district === distrito) && (!fUnidade || String(u.id) === fUnidade)
      && (!fDe || v.inspected_on >= fDe) && (!fAte || v.inspected_on <= fAte)
  })
  // ambientes regulares e péssimos de todas as vistorias do recorte (péssimos primeiro)
  const acoes = recorte.flatMap((v) => v.rooms.filter((r) => r.situacao === 'Regular' || r.situacao === 'Péssimo').map((r) => ({ v, r, u: unidades.find((x) => x.id === v.unit_id)! })))
    .filter((x) => (!fSituacao || x.r.situacao === fSituacao) && (!fAmbiente || semAcento(x.r.name).includes(semAcento(fAmbiente))))
    .sort((a, b) => (a.r.situacao === b.r.situacao ? 0 : a.r.situacao === 'Péssimo' ? -1 : 1))
  const distritos = [...new Set(unidades.map((u) => u.district))]
  // rascunhos mexidos nas últimas 12 horas = gente em visita agora
  const emVisita = vistorias.filter((v) => v.status === 'draft' && v.updated_at && Date.now() - Date.parse(v.updated_at) < 12 * 3600e3)
  // administração: rascunhos de outras pessoas (para excluir os abandonados)
  const rascunhosEquipe = (perfil?.approved || admin || DEMO) ? vistorias.filter((v) => v.status === 'draft' && v.owner && v.owner !== perfil?.id && !meusRascunhos.includes(v))
    .sort((a, b) => (a.updated_at ?? '').localeCompare(b.updated_at ?? '')) : []
  const diasParado = (v: Vistoria) => Math.floor((Date.now() - Date.parse(v.updated_at ?? v.created_at ?? '')) / 864e5)

  function exportarCsv() {
    const cel = (t: string) => '"' + (/^[\s\u0000-\u001f]*[=+@-]/.test(t) ? "'" + t : t).replaceAll('"', '""') + '"'
    const linhas = [['Unidade', 'Região', 'Data', 'Classificação da unidade', 'Ambiente', 'Situação', 'Problema descrito'],
      ...acoes.map(({ u, v, r }) => [u.name, u.district, v.inspected_on, resumir(v).nivel.nome, r.name, r.situacao ?? '', descricaoDoAmbiente(v, r)])]
    const url = URL.createObjectURL(new Blob(['﻿', linhas.map((l) => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = 'ambientes-com-problema.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  /* ---------------------------------------------------------------- telas */
  return (
    <div className="shell">
      {cabecalho}
      <div className="layout">
        {(!usaFoco || focoAtivo === 'insp') && (() => {
          type Aba = { id: string; ic: ReactNode; t: string; ir: () => void; classe?: string; ativa?: boolean }
          const abas: Aba[] = classico ? [
            // modelo anterior (Vistoria Saúde), como era antes
            ...(mods.inspecao ? [
              { id: 'inicio', ic: <Icone n="casa" t={20} />, t: 'Início', ir: () => ir('inicio') },
              ...(aberta ? [{ id: 'vistoria', ic: <Icone n="editar" t={20} />, t: 'Vistoria', ir: () => ir('vistoria'), classe: 'aberta' }] : []),
              { id: 'unidades', ic: <Icone n="escola" t={20} />, t: 'Escolas', ir: () => ir('unidades') },
            ] : []),
            ...(mods.abrir || mods.resolver ? [{ id: 'chamados', ic: <Icone n="res" t={20} />, t: mods.resolver && !mods.abrir ? 'Resolver' : 'Chamados', ir: () => ir('chamados') }] : []),
            ...(mods.inspecao ? [
              // dono 08/12: Time em Campo é só coleta; Painel e Roteiro saíram da barra
              { id: 'relatorios', ic: <Icone n="doc" t={20} />, t: 'Relatórios', ir: () => { setRelatorioId(''); ir('relatorios') } },
            ] : []),
            // dono 08/12: cadastro de escolas/prédios públicos saiu do Time em Campo
            ...(admin ? [
              { id: 'acessos', ic: <Icone n="pessoas" t={20} />, t: 'Acessos', ir: () => ir('acessos') },
            ] : []),
          ] : [
            { id: 'mesa', ic: <Icone n="casa" t={20} />, t: 'Início', ir: () => ir('mesa') },
            ...(mods.inspecao ? [
              ...(aberta ? [{ id: 'vistoria', ic: <Icone n="editar" t={20} />, t: 'Vistoria', ir: () => ir('vistoria'), classe: 'aberta' }] : []),
              { id: 'unidades', ic: <Icone n="escola" t={20} />, t: 'Escolas', ir: () => ir('unidades'), ativa: tela === 'inicio' },
            ] : []),
            ...(mods.abrir || mods.resolver ? [{ id: 'chamados', ic: <Icone n="res" t={20} />, t: 'Chamados', ir: () => ir('chamados') }] : []),
            ...(mods.inspecao ? [
              { id: 'relatorios', ic: <Icone n="doc" t={20} />, t: 'Relatórios', ir: () => { setRelatorioId(''); ir('relatorios') } },
            ] : []),
            // dono 08/12: cadastro de escolas/prédios públicos saiu do Time em Campo
            ...(admin ? [
              { id: 'acessos', ic: <Icone n="pessoas" t={20} />, t: 'Acessos', ir: () => ir('acessos') },
            ] : []),
          ]
          // no celular: no máximo 5 abas; o resto vai para "Mais"
          const cabem = abas.length <= 5 ? abas.length : 4
          const extras = abas.slice(cabem)
          const extraAtiva = extras.some((a) => a.id === tela)
          return (
            <nav aria-label="Navegação principal">
              {abas.map((a, i) => (
                <button key={a.id} className={[a.classe, tela === a.id || a.ativa ? 'active' : '', i >= cabem ? 'so-largo' : ''].filter(Boolean).join(' ')} onClick={a.ir}><i aria-hidden="true">{a.ic}</i>{a.t}</button>
              ))}
              {extras.length > 0 && <button className={'so-celular' + (extraAtiva ? ' active' : '')} onClick={() => setMaisAberto(true)}><i aria-hidden="true"><Icone n="mais" t={20} /></i>Mais</button>}
              {maisAberto && (
                <div className="menu-fundo" onClick={() => setMaisAberto(false)}>
                  <div className="menu-painel baixo" role="menu" onClick={(e) => e.stopPropagation()}>
                    {extras.map((a) => <button key={a.id} className={'menu-item' + (tela === a.id ? ' ativo' : '')} onClick={() => { setMaisAberto(false); a.ir() }}>{a.ic} {a.t}</button>)}
                  </div>
                </div>
              )}
            </nav>
          )
        })()}
        <main>
          {focoAtivo && focoAtivo !== 'insp' && (
            <FocoBarra funcao={focoAtivo} local={semCidade(nomeLocal || CFG.secretaria)} funcoes={minhasFuncoes} locais={locais} sair={() => void sair()}
              voltar={tela === 'chamados' && !classico ? { rotulo: 'Voltar', ir: () => ir('mesa') } : undefined} />
          )}
          {DEMO && <div className="banner no-print">Modo de demonstração · Use dados fictícios. As vistorias ficam neste navegador.</div>}
          {confirmarGerar && aberta?.modo_ia && (
            <div className="modal-fundo no-print" role="dialog" aria-modal="true" aria-labelledby="gerar-tit" onClick={() => setConfirmarGerar(false)}>
              <div className="modal" onClick={(e) => e.stopPropagation()}>
                <h2 id="gerar-tit">Gerar o relatório com a IA?</h2>
                <p>{unidades.find((u) => u.id === aberta.unit_id)?.name} · {dataBR(aberta.inspected_on)}</p>
                <ul className="modal-resumo">
                  <li><b>{aberta.rooms.length}</b> {aberta.rooms.length === 1 ? 'ambiente' : 'ambientes'}</li>
                  {((n) => <li><b>{n}</b> {n === 1 ? 'áudio' : 'áudios'}</li>)(aberta.rooms.reduce((s, r) => s + (r.falas ?? []).filter((f) => f.tipo === 'audio').length, 0))}
                  {((n) => <li><b>{n}</b> {n === 1 ? 'foto' : 'fotos'}</li>)((aberta.photos ?? []).length)}
                </ul>
                <p className="dica">A IA vai ler o que você falou e escreveu e olhar as fotos de cada ambiente. Ela dá a nota (Bom, Regular ou Péssimo) e escreve a descrição. A nota da IA é a que vale no relatório.</p>
                <div className="modal-botoes">
                  <button onClick={() => setConfirmarGerar(false)}>Continuar editando</button>
                  <button className="primary" onClick={() => void avaliarIA()}>Gerar relatório</button><Ajuda chave="gerar-relatorio" />
                </div>
              </div>
            </div>
          )}
          {!DEMO && sessao && perfil?.approved && mods.inspecao && <PedidoMicrofone ativo />}
          {chegadaDe && <Chegada u={chegadaDe} anteriores={pontosDaUnidade(vistorias, chegadaDe.id)} cancelar={() => setChegadaDe(null)} abrir={(d) => { const u = chegadaDe; setChegadaDe(null); abrir(u, undefined, d) }} />}
          {notasIA && aberta && (
            <div className="modal-fundo no-print" role="dialog" aria-modal="true" aria-labelledby="notas-tit">
              <div className="modal modal-notas-ia">
                <p className="eyebrow">NOTAS DADAS PELA IA (VALEM NO RELATÓRIO)</p>
                <h2 id="notas-tit">{unidades.find((u) => u.id === aberta.unit_id)?.name}</h2>
                <div className="notas-ia">
                  {aberta.rooms.map((r) => (
                    <div key={r.id} className={'nota-ia s-' + (r.situacao === 'Bom' ? 'bom' : r.situacao === 'Regular' ? 'regular' : 'pessimo')}>
                      <div><b>{r.name}</b><small>{r.descricao}</small></div><span>{r.situacao}</span>
                    </div>
                  ))}
                </div>
                <p className="dica">A IA leu os áudios, os textos e as fotos de cada ambiente.</p>
                <div className="modal-botoes">
                  <button className="primary" onClick={() => void gerarRelatorio()}>Fechar e baixar o PDF</button>
                </div>
              </div>
            </div>
          )}
          {confirmarGerar && aberta && !aberta.modo_ia && (
            <div className="modal-fundo no-print" role="dialog" aria-modal="true" aria-labelledby="gerar-tit" onClick={() => setConfirmarGerar(false)}>
              <div className="modal" onClick={(e) => e.stopPropagation()}>
                <h2 id="gerar-tit">Terminou a vistoria?</h2>
                <p>{unidades.find((u) => u.id === aberta.unit_id)?.name} · {dataBR(aberta.inspected_on)}</p>
                <ul className="modal-resumo">
                  <li><b>{aberta.rooms.length}</b> {aberta.rooms.length === 1 ? 'ambiente' : 'ambientes'}</li>
                  {SITUACOES.map((b) => <li key={b.s}><b>{aberta.rooms.filter((r) => r.situacao === b.s).length}</b> {telaNova ? b.s : b.t}</li>)}
                  {((n) => <li><b>{n}</b> {n === 1 ? 'foto' : 'fotos'}</li>)((aberta.photos ?? []).length)}
                  {((n) => n > 0 && <li><b>{n}</b> {n === 1 ? 'observação' : 'observações'}</li>)((aberta.observacoes ?? []).filter((o) => obsComConteudo(aberta, o)).length)}
                </ul>
                {((r) => <p className={'classif-modal nivel ' + r.nivel.classe}>Classificação da unidade: <b>{r.nivel.nome}</b></p>)(resumir(aberta))}
                <p className="dica">Ao gerar, a vistoria é concluída e o PDF do relatório abre para salvar.</p>
                <div className="modal-botoes">
                  <button onClick={() => setConfirmarGerar(false)}>{telaNova ? '' : '✏️ '}Continuar editando</button>
                  <button className="primary" onClick={() => void gerarRelatorio()}>{telaNova ? '' : '📄 '}Gerar relatório</button><Ajuda chave="gerar-relatorio" />
                </div>
              </div>
            </div>
          )}
          {envio && <div className="envio-fundo no-print" role="status">☁️ {envio}<small>Pode continuar usando o app. Não feche até terminar.</small></div>}
          {editandoNome && perfil && (
            <div className="modal-fundo no-print" role="dialog" aria-modal="true" onClick={() => setEditandoNome(false)}>
              <div className="modal" onClick={(e) => e.stopPropagation()}>
                {/* dono 14/12: a pessoa coloca a própria foto no perfil (recortada e reduzida no aparelho) */}
                <TrocarFoto uid={perfil.id} nome={perfil.name} aoMudar={setAviso} />
                <PedirNome inicial={perfil.name || ''} cancelar={() => setEditandoNome(false)}
                  aoSalvar={(n) => { setPerfil({ ...perfil, name: n }); setEditandoNome(false); setAviso('Nome atualizado.') }} />
              </div>
            </div>
          )}
          {erro && <div role="alert" className="error toast" onClick={() => setErro('')}>⚠️ {erro}<small>Toque para fechar</small></div>}
          {aviso && <div role="status" className="notice toast" onClick={() => setAviso('')}>{aviso}</div>}

          {formAtual && tela !== 'acessos' && tela !== 'escolas' ? <FormularioTela f={formAtual} outros={meusForms} trocar={setFormAberto} perfil={perfil} unidades={unidades}
            sair={soUmForm && !formAberto ? undefined : () => setFormAberto(null)} /> :
          tela === 'acessos' && admin ? <Acessos euId={perfil!.id} logoAtual={logoUrl} /> :
          usaFoco && !focoAtivo && RESOLVE ? <EntradaResolve perfil={perfil} funcoes={minhasFuncoes} nomeOrgao={semCidade(nomeLocal || CFG.secretaria)} /> :
          RESOLVE ? <Chamados perfil={perfil} unidades={unidades} pre={null} limparPre={() => undefined} foco={focoAtivo === 'abrir' || focoAtivo === 'res' ? focoAtivo : undefined} local={nomeLocal || CFG.secretaria} /> :
          usaFoco && !focoAtivo ? (minhasFuncoes.length > 0 || meusForms.length > 0 ? <><TrocarSecretaria locais={locais} /><Inicio nome={perfil?.name} funcoes={minhasFuncoes} formularios={meusForms} abrirFormulario={setFormAberto} unidades={unidades} rascunhos={meusRascunhos} vistoriadas={rank.length} vistorias={vistorias} uid={perfil?.id}
            nomeOrgao={semCidade(nomeLocal || CFG.secretaria)} abrirUnidade={(u, v) => abrir(u, v)} /></> : perfil ? <div className="panel"><TrocarSecretaria locais={locais} /><h2>Nada liberado ainda</h2><p>O administrador ainda não liberou vistorias nem formulários para você.</p></div> : <p>Carregando…</p>) :
          tela === 'mesa' ? <Mesa perfil={perfil} unidades={unidades} vistorias={vistorias} mods={mods} admin={DEMO || !!admin} abrirVisita={(u, v) => abrir(u, v)} irPara={(t) => ir(t)} /> :

          tela === 'vistoria' && aberta && unidadeAberta ? (
            <Formulario nova={telaNova} v={aberta} u={unidadeAberta} ocupado={ocupado} bloqueada={bloqueada} pendente={pendente} mudar={mudar} faltas={faltas}
              anexar={(destino, l) => void anexar(destino, l)} concluir={() => void concluir()}
              guardarAudio={(roomId, f, blob) => {
                const vid = aberta.id
                void guardarAudioNaNuvem(vid, roomId, f, blob).then((url) => {
                  const a = abertaRef.current
                  if (!url || a?.id !== vid) return
                  const n: Vistoria = { ...a, rooms: a.rooms.map((r) => (r.id === roomId ? { ...r, falas: (r.falas ?? []).map((x) => (x.id === f.id ? { ...x, url } : x)) } : r)) }
                  abertaRef.current = n; setAberta(n); setPendente(true)
                })
              }}
              ouvir={enderecoAudio}
              excluir={podeExcluir(aberta) ? () => excluir(aberta) : undefined}
              salvar={() => void executar(async () => { await gravar(aberta); setPendente(false); setAviso('Vistoria salva.') })} />
          ) :

          tela === 'roteiro' ? <Roteiro unidades={unidades} /> :
          tela === 'painel' ? <Painel uid={perfil?.id} fixados={fixados} executivo={executivo} abrirFixado={(t, sec) => { if (sec) setSecaoPainel(sec as SecaoPainel); ir(t as Tela) }} unidades={unidades} vistorias={vistorias} historico={historico}
            historicoDesde={historicoAte} pedirHistorico={baixarHistorico} secao={secaoPainel} mudarSecao={setSecaoPainel} abrirRelatorio={(id) => { setRelatorioId(id); ir('relatorios') }} iniciar={(u) => abrir(u)} /> :

          tela === 'relatorios' ? (
            <>
              <div className="heading no-print">
                <div><p className="eyebrow">ACOMPANHAMENTO</p><h1>Relatórios</h1></div>
                <div className="row">
                  {relatorio ? <>
                    <button className="quiet" onClick={() => setRelatorioId('')}>‹ Todos os relatórios</button>
                    <button className="primary" onClick={() => abrirWhatsApp(resumoWhatsApp(relatorio, unidades.find((u) => u.id === relatorio.unit_id)))}>💬 Enviar no WhatsApp</button>
                    <details className="mais-menu">
                      <summary>⋯ Mais</summary>
                      <div className="mais-menu-itens">
                        <select aria-label="Estilo do relatório" value={estilo} onChange={(e) => { setEstilo(e.target.value as EstiloRelatorio); try { localStorage.setItem('estilo-relatorio', e.target.value) } catch { /* sem armazenamento */ } }}>
                          {ESTILOS_RELATORIO.map((x) => <option key={x.id} value={x.id}>Estilo: {x.nome}</option>)}
                        </select>
                        <button onClick={() => window.print()}>🖨️ Imprimir</button>
                        {podeExcluir(relatorio) && <button className="excluir" onClick={() => excluir(relatorio)}>🗑️ Excluir relatório</button>}
                      </div>
                    </details>
                  </> : <>
                    <button onClick={exportarCsv} disabled={!acoes.length}>📊 Exportar planilha</button>
                    <button onClick={() => window.print()}>🖨️ Imprimir</button>
                  </>}
                </div>
              </div>
              {relatorio && <PainelPdf v={relatorio} arquivos={arquivos} ocupado={ocupado} enviar={() => void enviarRelatorio(relatorio)} baixar={() => baixarPdf(relatorio)} />}
              {relatorio ? (
                <>
                  {!relatorio.assinatura && <ColetarAssinatura salvar={(a) => void executar(async () => { const v = { ...relatorio, assinatura: a }; await gravar(v); setAviso('Assinatura salva. Gere o PDF de novo para ela aparecer no relatório.') })} />}
                  <Relatorio vistoria={relatorio} unidade={unidades.find((u) => u.id === relatorio.unit_id)} estilo={estilo} remotas={arquivos?.fotos} />
                </>
              ) : (
                <>
                  <div className="panel filters no-print">
                    <Campo label="Região"><select value={distrito} onChange={(e) => setDistrito(e.target.value)}><option value="">Todos</option>{distritos.map((d) => <option key={d}>{d}</option>)}</select></Campo>
                    <Campo label="Unidade"><select value={fUnidade} onChange={(e) => setFUnidade(e.target.value)}><option value="">Todas</option>{unidades.map((u) => <option value={u.id} key={u.id}>{u.name}</option>)}</select></Campo>
                    <Campo label="Ambiente"><input value={fAmbiente} onChange={(e) => setFAmbiente(e.target.value)} /></Campo>
                    <Campo label="Situação do ambiente"><select value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}><option value="">Regular e péssimo</option><option>Péssimo</option><option>Regular</option></select></Campo>
                    <Campo label="De"><input type="date" value={fDe} onChange={(e) => setFDe(e.target.value)} /></Campo>
                    <Campo label="Até"><input type="date" value={fAte} onChange={(e) => setFAte(e.target.value)} /></Campo>
                  </div>
                  <div className="panel">
                    <h2>Vistorias concluídas <small>{recorte.length}</small></h2>
                    {!recorte.length && <p>Nenhuma vistoria concluída neste recorte.</p>}
                    {recorte.map((v) => (
                      <div className="result row result-toque" key={v.id}>
                        <button className="result-abrir" onClick={() => setRelatorioId(v.id)} aria-label="Abrir relatório">
                          <strong>{unidades.find((u) => u.id === v.unit_id)?.name}</strong>
                          <span>{dataBR(v.inspected_on)}</span>
                          {((r) => <span className={'nivel ' + r.nivel.classe}>{r.nivel.nome}</span>)(resumir(v))}
                          <b className="seta no-print" aria-hidden="true">›</b>
                        </button>
                        {(DEMO || admin) && <button className="no-print quiet" onClick={() => abrir(unidades.find((u) => u.id === v.unit_id)!, v)}>✏️ Revisar</button>}
                      </div>
                    ))}
                  </div>
                  <div className="panel">
                    <h2>Ambientes com problema <small>{acoes.length}</small></h2>
                    {!acoes.length && <p>Nenhum ambiente regular ou péssimo neste recorte.</p>}
                    {acoes.map(({ u, r, v }) => (
                      <article className="result" key={v.id + r.id}>
                        <div className="row"><span className={'nivel ' + (r.situacao === 'Péssimo' ? 'critica' : 'alta')}>{r.situacao === 'Péssimo' ? '🔴' : '🟡'} {r.situacao}</span><strong>{r.name}</strong></div>
                        <p>{u.name} · {dataBR(v.inspected_on)}</p>
                        {descricaoDoAmbiente(v, r) && <p>{descricaoDoAmbiente(v, r)}</p>}
                      </article>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : modeloEstilo && classico ? (
            <InicioModelo modelo={modeloEstilo} soInsp dentroDaInspecao={Boolean(focoAtivo)} nome={perfil?.name} funcoes={['insp']} unidades={unidades} rascunhos={meusRascunhos} vistorias={vistorias}
              nomeOrgao={semCidade(nomeLocal || CFG.secretaria)} uid={perfil?.id} abrirUnidade={(u, v) => abrir(u, v)}
              voltar={focoAtivo ? sairDaTarefa : undefined} irInspecao={() => ir('unidades')} />
          ) : telaNova ? (
            <InicioInspecaoNova
              eyebrow={`${semCidade(CFG.secretaria)} · ${CFG.vinculo}`}
              titulo={perfil?.name ? `Olá, ${perfil.name.split(' ')[0]}!` : 'Inspeção das escolas'}
              texto={<>Inspeção das escolas da {CFG.rede}. Escolha a unidade e toque em <b>Nova vistoria</b>; tudo é salvo sozinho enquanto você preenche.</>}
              pedirNome={!DEMO && perfil && !perfil.name ? <PedirNome aoSalvar={(n) => setPerfil({ ...perfil, name: n })} /> : undefined}
              unidades={unidades} vistorias={vistorias} rank={rank} concluidas={concluidas}
              meusRascunhos={meusRascunhos} emVisita={emVisita} rascunhosEquipe={rascunhosEquipe}
              distritos={distritos} filtradas={filtradas}
              busca={busca} setBusca={setBusca} distrito={distrito} setDistrito={setDistrito}
              situacao={situacao} setSituacao={setSituacao} tipo={tipo} setTipo={setTipo}
              problemasRede={problemasRede} imediatas={imediatas} admin={Boolean(admin)} ocupado={ocupado}
              dicaAjudar={'Vistorias que outras pessoas começaram. Toque em Ajudar para trabalhar junto na mesma visita: as fotos de cada um vão para o mesmo relatório.' + (admin ? ' A administração também pode excluir os abandonados.' : '')}
              rascunhoDe={(_u, dela) => dela.find((v) => v.status === 'draft' && (DEMO || admin || v.owner === perfil?.id))}
              abrir={(u, v) => abrir(u, v)} excluir={excluir} podeExcluir={podeExcluir} abrirPainel={abrirPainel}
              verRelatorio={(id) => { setRelatorioId(id); ir('relatorios') }} verRelatorios={() => { setRelatorioId(''); ir('relatorios') }}
              ir={(t) => ir(t)} diasParado={diasParado} />
          ) : (
            <>
              <div className="hero">
                <p className="eyebrow">{CFG.secretaria.toUpperCase()} · {CFG.vinculo.toUpperCase()}</p>
                <h1>{perfil?.name ? `Olá, ${perfil.name.split(' ')[0]}!` : 'Inspeção das escolas'}</h1>
                <p>Inspeção das escolas da {CFG.rede}. Escolha a unidade e toque em <b>Nova vistoria</b>; tudo é salvo sozinho enquanto você preenche.</p>
              </div>
              {!DEMO && perfil && !perfil.name && <PedirNome aoSalvar={(n) => setPerfil({ ...perfil, name: n })} />}
              {meusRascunhos.length > 0 && (
                <div className="panel continuar">
                  <h2>Continue de onde parou</h2>
                  {meusRascunhos.map((v) => {
                    const u = unidades.find((x) => x.id === v.unit_id)
                    return u && (
                      <div key={v.id} className="continuar-linha">
                        <button className="continuar-item" onClick={() => abrir(u, v)}>
                          <span><strong>{u.name}{v._na_fila && <span className="selo-fila" title="Salvo sem internet; sobe sozinho">📴 no celular</span>}</strong><small>{v.rooms.length} ambiente(s) · {v.rooms.filter((r) => r.situacao).length} avaliado(s) · iniciada em {dataBR(v.inspected_on)}</small></span>
                          <b>Retomar →</b>
                        </button>
                        <button className="excluir" onClick={() => excluir(v)} aria-label="Excluir rascunho" title="Excluir rascunho">🗑️</button>
                      </div>
                    )
                  })}
                </div>
              )}
              {(
                <div className="panel em-visita-lista">
                  <h2>🟢 Em visita agora <small>{emVisita.length}</small></h2>
                  {!emVisita.length && <p className="dica">Ninguém em visita neste momento.</p>}
                  {emVisita.map((x) => <p key={x.id}><strong>{x.inspector || 'Vistoriador'}</strong> · {unidades.find((u) => u.id === x.unit_id)?.name} · desde {new Date(x.created_at ?? x.updated_at ?? '').toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })}</p>)}
                </div>
              )}
              {rascunhosEquipe.length > 0 && (
                <div className="panel rascunhos-equipe">
                  <h2>📝 Rascunhos da equipe <small>{rascunhosEquipe.length}</small></h2>
                  <p className="dica">Vistorias que outras pessoas começaram. Toque em <b>Ajudar</b> para trabalhar junto na mesma visita: as fotos de cada um vão para o mesmo relatório.{admin ? ' A administração também pode excluir os abandonados.' : ''}</p>
                  {rascunhosEquipe.map((v) => {
                    const u = unidades.find((x) => x.id === v.unit_id)
                    const d = diasParado(v)
                    return (
                      <div key={v.id} className="linha">
                        <div><strong>{v.inspector || 'Sem nome'}</strong> · {u?.name}
                          <small>Começou em {dataBR(v.inspected_on)} · <span className={d >= 3 ? 'parado' : ''}>{d <= 0 ? 'mexido hoje' : d === 1 ? 'parado há 1 dia' : `parado há ${d} dias`}</span></small></div>
                        {u && <button onClick={() => abrir(u, v)}>Ajudar</button>}
                        {podeExcluir(v) && <button className="excluir" onClick={() => excluir(v)} aria-label="Excluir rascunho">🗑️</button>}
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="stats">
                <button onClick={() => abrirPainel('visitadas')}><strong>{rank.length}<small>/{unidades.length}</small></strong><span>Unidades vistoriadas</span></button>
                <button onClick={() => abrirPainel('sem')}><strong>{unidades.length - rank.length}</strong><span>Faltam vistoriar</span></button>
                <button onClick={() => { setRelatorioId(''); ir('relatorios') }}><strong>{concluidas.length}</strong><span>Vistorias concluídas</span></button>
                <button onClick={() => document.querySelector(meusRascunhos.length ? '.continuar' : '.em-visita-lista')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><strong>{vistorias.filter((v) => v.status === 'draft').length}</strong><span>Rascunhos</span></button>
                <button onClick={() => document.getElementById('lista-unidades')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><strong>{unidades.length}</strong><span>Unidades disponíveis</span></button>
              </div>
              <div className="atalhos">
                <Atalho ic="📝" t="Nova vistoria" n={String(unidades.length)} e="Escolher a unidade e começar" onClick={() => ir('unidades')} destaque />
                <Atalho ic="🏆" t="Ranking" n={String(rank.filter((l) => l.resumo.nivel.nome === 'Péssima').length)} e="Unidades em pior situação (🔴 péssimas)" onClick={() => abrirPainel('ranking')} />
                <Atalho ic="⚠️" t="Principais problemas" n={String(problemasRede)} e="Ambientes com mais problemas na rede" onClick={() => abrirPainel('problemas')} />
                <Atalho ic="🚨" t="Ambientes péssimos" n={String(imediatas)} e="O que precisa ser resolvido primeiro" onClick={() => abrirPainel('imediatas')} alerta={imediatas > 0} />
                <Atalho ic="🗺️" t="Por região" n={String(new Set(rank.map((l) => l.unidade.district)).size) + '/' + distritos.length} e="Situação de cada região (RA)" onClick={() => abrirPainel('distritos')} />
                <Atalho ic="📭" t="Sem vistoria" n={String(unidades.length - rank.length)} e="Unidades que ainda não foram vistoriadas" onClick={() => abrirPainel('sem')} />
                <Atalho ic="📄" t="Relatórios" n={String(concluidas.length)} e="Vistorias concluídas, para imprimir em PDF" onClick={() => { setRelatorioId(''); ir('relatorios') }} />
                {admin && <Atalho ic="👥" t="Acessos" n="" e="Convites e perfis da equipe" onClick={() => ir('acessos')} />}
              </div>
              {porRegiao && !distrito ? (
                <EscolherRegiao unidades={unidades.filter((u) => !u.arquivada)} vistorias={vistorias} meus={meusRascunhos} escolher={(d) => { setDistrito(d); setBusca(''); setSituacao(''); ir('unidades') }} />
              ) : <>
              {porRegiao && <button type="button" className="foco-volta-regiao" onClick={() => { setDistrito(''); setBusca(''); setTimeout(() => document.getElementById('lista-unidades')?.scrollIntoView({ block: 'start' }), 60) }}>‹ Todas as regiões</button>}
              <h2 id="lista-unidades" className="titulo-lista">{porRegiao ? `Escolas da ${distrito}` : 'Unidades'} <small>{filtradas.length}</small></h2>
              <div className="panel busca">
                <input type="search" className="busca-campo" placeholder="🔎 Buscar por nome, bairro, INEP ou endereço" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar unidade" />
                {!porRegiao && <div className="chips" role="group" aria-label="Região">
                  <button className={'chip' + (!distrito ? ' ativo' : '')} onClick={() => setDistrito('')}>Todas as regiões</button>
                  {distritos.sort().map((d) => <button key={d} className={'chip' + (distrito === d ? ' ativo' : '')} onClick={() => setDistrito(distrito === d ? '' : d)}>{d}</button>)}
                </div>}
                <div className="chips" role="group" aria-label="Situação">
                  {[['', 'Todas'], ['nunca', 'Nunca vistoriadas'], ['rascunho', 'Com rascunho'], ['critica', 'Situação péssima ou regular']].map(([k, t]) => (
                    <button key={k} className={'chip' + (situacao === k ? ' ativo' : '')} onClick={() => setSituacao(k)}>{t}</button>
                  ))}
                  <select className="chip-select" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo de unidade"><option value="">Todos os tipos</option>{[...new Set(unidades.map((u) => u.kind))].sort().map((k) => <option key={k}>{k}</option>)}</select>
                </div>
              </div>
              {!filtradas.length && <p>Nenhuma unidade disponível neste recorte.</p>}
              <div className="cards">
                {(porRegiao ? ordemDaVisita(filtradas) : filtradas).map((u) => {
                  const dela = vistorias.filter((v) => v.unit_id === u.id).sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
                  const rascunho = dela.find((v) => v.status === 'draft' && (DEMO || admin || v.owner === perfil?.id))
                  const ultima = dela.find((v) => v.status === 'completed')
                  return (
                    <article className={'panel unit' + (ultima ? ' nivel-' + resumir(ultima).nivel.classe : '')} key={u.id}>
                      <div className="row"><Selo value={u.kind} /><span>{u.district}</span></div>
                      <h3>{u.name}</h3>
                      <p>{u.address}</p>
                      {(u.cnes || u.email) && <p>{u.cnes && 'INEP ' + u.cnes}{u.cnes && u.email && ' · '}{u.email}</p>}
                      {ultima && <p>Última vistoria: {dataBR(ultima.inspected_on)} · <span className={'nivel ' + resumir(ultima).nivel.classe}>Situação {resumir(ultima).nivel.nome.toLowerCase()}</span></p>}
                      {emVisita.find((x) => x.unit_id === u.id) && <p className="em-visita">🟢 Em visita agora: {emVisita.find((x) => x.unit_id === u.id)!.inspector}</p>}
                      <div className="row">
                        <button className="primary" disabled={ocupado} onClick={() => abrir(u, rascunho)}>{rascunho ? 'Retomar rascunho' : 'Nova vistoria'}</button>
                        {ultima && <button onClick={() => { setRelatorioId(ultima.id); ir('relatorios') }}>Último relatório</button>}
                        <a className="btn-mapa" href={linkMapa(u)} target="_blank" rel="noopener noreferrer">📍 Ver no mapa</a>
                      </div>
                    </article>
                  )
                })}
              </div>
              </>}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

