import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DEMO } from '../lib/firebase'
import { FotoOu } from '../lib/fotoPerfil'
import { abrirWhatsApp } from '../lib/whatsapp'
import { CabFolha, FolhaN, useArmado, useAviso, useVoltar } from './AjustesNovo'
import { Ic, type NomeIcone } from './icones'
import { iniciaisDe } from './InicioNovo'
import { tocar, type Linha } from './linha'
import { tiposDoAcesso } from './locais'
import { operacaoDemo, type Pasta } from './operacao'
import type * as N from './acessosNuvem'
import { clsDa } from './PastaNova'
import { Alvo } from './Clicavel'
import { Ajuda } from './AjudaNova'

/*
 * Etapa 7 · Acessos (só o ADM), proposta nas três linhas.
 * Convite de uso único: nome, perfil, validade de 48 ou 72 horas e, antes de gerar o link, onde a pessoa vai ter acesso:
 * quais secretarias e, em cada uma, quais vistorias (dono 11/12). Não existe mais escolha de tela nova ou antiga:
 * todos usam o modelo da linha. Link mostrado uma vez com Copiar e WhatsApp, convites em aberto com Revogar,
 * convites usados ou vencidos com Apagar, pessoas com perfil, acessos, redefinir senha e desativar ou reativar,
 * lixeira de 30 dias e o brasão (que o dono troca no Time ADM).
 * No app, lê e grava no banco das secretarias em que quem abre é ADM (acessosNuvem); com ?demo, dados de exemplo só na memória.
 * As vistorias que se liberam são os tipos de visita do modelo novo de cada secretaria (locais.tiposDoAcesso).
 */
type Perfil = 'equipe' | 'adm'
type Pessoa = { id: string; nome: string; email: string; perfil: Perfil; acesso: Acesso; ativo: boolean; desde: string; orgaos?: string[] }
type Convite = { id: string; nome: string; perfil: Perfil; horas: 48 | 72; acesso: Acesso; criado: number; expira: number; estado: 'aberto' | 'usado' | 'vencido' | 'revogado'; por?: string; orgaos?: string[] }
/** Onde a pessoa tem acesso: secretaria (órgão) e, nela, as vistorias liberadas. */
type Acesso = Record<string, string[]>
type Vist = { id: string; nome: string; d: string }
type Sec = { orgao: string; sigla: string; nome: string; cor: string; icone: NomeIcone; vist: Vist[] }
const secsDe = (pastas: Pasta[]): Sec[] => pastas.map((p) => ({
  orgao: p.orgao, sigla: p.sigla, nome: p.nome, cor: p.cor, icone: p.icone,
  vist: tiposDoAcesso(p.sigla).map((m) => ({ id: m.id, nome: m.nome, d: m.sub })),
}))
const SECS_DEMO = secsDe(operacaoDemo().pastas)
/** As secretarias que aparecem na escolha: as do exemplo, ou as que quem abre cuida como ADM. */
const SecsCtx = createContext<Sec[]>(SECS_DEMO)
const useSecs = () => useContext(SecsCtx)
const tudo = (...os: string[]) => Object.fromEntries(os.map((o) => [o, SECS_DEMO.find((x) => x.orgao === o)?.vist.map((v) => v.id) ?? []])) as Acesso
const nVist = (a: Acesso) => Object.values(a).reduce((n, l) => n + l.length, 0)
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const acessoValido = (a: Acesso) => Object.keys(a).length > 0 && Object.values(a).every((l) => l.length > 0)
function resumoAcesso(a: Acesso, SECS: Sec[]) {
  const sig = SECS.filter((x) => a[x.orgao]).map((x) => x.sigla)
  if (!sig.length) return 'Sem acesso'
  const s = sig.length > 2 ? `${sig.slice(0, 2).join(', ')} +${sig.length - 2}` : sig.join(', ')
  return `${s} · ${plural(nVist(a), 'vistoria', 'vistorias')}`
}
const mesmo = (a: Acesso, b: Acesso) => JSON.stringify(Object.entries(a).map(([k, l]) => [k, [...l].sort()]).sort()) === JSON.stringify(Object.entries(b).map(([k, l]) => [k, [...l].sort()]).sort())
type Lixo = { id: string; t: string; tipo: string; dias: number; orgao?: string; dados?: unknown }
type Aba = 'pessoas' | 'convites' | 'lixeira'
type Folha = null | { t: 'convite' } | { t: 'pessoa'; id: string } | { t: 'brasao' }

const H = 3600e3
const agora = Date.now()
const PESSOAS: Pessoa[] = [
  { id: 'u1', nome: 'José Júnior', email: 'jose@exemplo.app', perfil: 'adm', acesso: tudo('semed', 'sms', 'seminfra'), ativo: true, desde: 'mar 2025' },
  { id: 'u2', nome: 'Ana Lima', email: 'ana.lima@exemplo.app', perfil: 'equipe', acesso: { semed: ['vistoria', 'merenda', 'transporte'] }, ativo: true, desde: 'jun 2025' },
  { id: 'u3', nome: 'Bruno Costa', email: 'bruno.costa@exemplo.app', perfil: 'equipe', acesso: { sms: ['vistoria', 'sanitaria'], semed: ['vistoria'] }, ativo: true, desde: 'ago 2025' },
  { id: 'u4', nome: 'Carla Souza', email: 'carla.souza@exemplo.app', perfil: 'adm', acesso: tudo('sms', 'semed', 'seminfra', 'semdes', 'semsc', 'alurb'), ativo: true, desde: 'abr 2025' },
  { id: 'u5', nome: 'Diego Alves', email: 'diego.alves@exemplo.app', perfil: 'equipe', acesso: { seminfra: ['vistoria', 'fiscalizacao'] }, ativo: false, desde: 'jan 2025' },
]
const CONVITES: Convite[] = [
  { id: 'c1', nome: 'Fernanda Rocha', perfil: 'equipe', horas: 48, acesso: { semed: ['vistoria', 'transporte'] }, criado: agora - 6 * H, expira: agora + 42 * H, estado: 'aberto' },
  { id: 'c2', nome: 'Gustavo Melo', perfil: 'equipe', horas: 72, acesso: { sms: ['vistoria', 'sanitaria', 'farmacia'] }, criado: agora - 61 * H, expira: agora + 11 * H, estado: 'aberto' },
  { id: 'c3', nome: 'Helena Prado', perfil: 'equipe', horas: 48, acesso: { semed: ['vistoria'] }, criado: agora - 5 * 24 * H, expira: agora - 3 * 24 * H, estado: 'usado', por: 'Helena Prado' },
  { id: 'c4', nome: '', perfil: 'equipe', horas: 48, acesso: { semdes: ['vistoria'] }, criado: agora - 9 * 24 * H, expira: agora - 7 * 24 * H, estado: 'vencido' },
]
const LIXEIRA: Lixo[] = [
  { id: 'l1', t: 'E.M. Rui Palmeira', tipo: 'Rascunho de vistoria', dias: 24 },
  { id: 'l2', t: 'CMEI Pajuçara', tipo: 'Unidade', dias: 9 },
]
const NOME_PERFIL: Record<Perfil, string> = { equipe: 'Equipe', adm: 'ADM do Time em Campo' }
const restante = (c: Convite) => Math.max(0, c.expira - Date.now())
const fmtResta = (ms: number) => { const h = Math.floor(ms / H); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h >= 1 ? `${h}h` : `${Math.max(1, Math.round(ms / 60e3))} min` }
const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('')
const nuvem = () => import('./acessosNuvem')

export function AcessosNovo({ linha, voltar: sairDaTela, euId = 'u1', pastas }: { linha: Linha; voltar: () => void; euId?: string; pastas?: Pasta[] }) {
  const secs = useMemo(() => (DEMO || !pastas ? SECS_DEMO : secsDe(pastas)), [pastas])
  const chave = secs.map((x) => x.orgao).join(',')
  const [pessoas, setPessoas] = useState<Pessoa[]>(DEMO ? PESSOAS : [])
  const [convites, setConvites] = useState<Convite[]>(DEMO ? CONVITES : [])
  const [lixeira, setLixeira] = useState<Lixo[]>(DEMO ? LIXEIRA : [])
  const [carregando, setCarregando] = useState(!DEMO)
  const [aba, setAba] = useState<Aba>('pessoas')
  const [folha, setFolha] = useState<Folha>(null)
  const [aviso, setAviso] = useAviso()
  const [armado, armar] = useArmado()
  const [, pulsar] = useState(0)
  useEffect(() => { const t = setInterval(() => pulsar((n) => n + 1), 60e3); return () => clearInterval(t) }, [])
  const voltar = useVoltar('acessos', Boolean(folha), () => setFolha(null), sairDaTela)

  const minhas = useMemo(() => secs.map((x) => x.orgao), [secs])
  const nomes = useMemo(() => Object.fromEntries(secs.map((x) => [x.orgao, x.nome])), [secs])
  const recarregar = useCallback(async () => {
    if (DEMO) return
    try {
      const n = await nuvem()
      const r = await n.lerAcessos(minhas, (o) => secs.find((x) => x.orgao === o)?.vist.map((v) => v.id) ?? [])
      setPessoas(r.pessoas); setConvites(r.convites); setLixeira(r.lixeira)
    } catch { setAviso('Não deu para carregar os acessos agora. Confira a internet e abra de novo.') }
    finally { setCarregando(false) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  useEffect(() => { void recarregar() }, [recarregar])
  /** No app: grava no banco, avisa e relê. No exemplo: só muda a tela. */
  const fazer = async (banco: (n: typeof N) => Promise<unknown>, local: () => void, ok: string) => {
    if (DEMO) { local(); setAviso(ok); return }
    try { await banco(await nuvem()); setAviso(ok); await recarregar() }
    catch { setAviso('Não deu para salvar. Confira a internet e tente de novo.') }
  }

  const abertos = convites.filter((c) => c.estado === 'aberto' && restante(c) > 0)
  const encerrados = convites.filter((c) => !abertos.includes(c))
  const ativos = pessoas.filter((p) => p.ativo)
  const mudarPessoa = (id: string, m: Partial<Pessoa>) => setPessoas((l) => l.map((p) => (p.id === id ? { ...p, ...m } : p)))
  const pessoa = folha?.t === 'pessoa' ? pessoas.find((p) => p.id === folha.id) ?? null : null

  const k: KA = {
    linha, pessoas, abertos, encerrados, lixeira, ativos: ativos.length, aba, euId, armado, carregando,
    voltar, convidar: () => { tocar(); setFolha({ t: 'convite' }) }, brasao: () => { tocar(); setFolha({ t: 'brasao' }) },
    trocarAba: (a) => { if (a !== aba) { tocar(); setAba(a) } }, abrirPessoa: (id) => { tocar(); setFolha({ t: 'pessoa', id }) },
    revogar: (c) => armar('rev' + c.id, () => void fazer((n) => n.revogarConviteN(c as N.ConviteN), () => setConvites((l) => l.map((x) => (x.id === c.id ? { ...x, estado: 'revogado' } : x))), 'Convite revogado. O link não abre mais.')),
    apagar: (c) => { tocar(); void fazer((n) => n.apagarConviteN(c as N.ConviteN), () => setConvites((l) => l.filter((x) => x.id !== c.id)), 'Convite foi para a lixeira') },
    restaurar: (x) => { tocar(); void fazer((n) => n.restaurarN(x as N.LixoN), () => setLixeira((l) => l.filter((y) => y.id !== x.id)), `${x.t} voltou para o lugar`) },
  }
  const criar = async (c: Omit<Convite, 'id' | 'criado' | 'expira' | 'estado'>): Promise<string> => {
    if (DEMO) {
      const cod = codigo()
      setConvites((l) => [{ ...c, id: 'n' + cod, criado: Date.now(), expira: Date.now() + c.horas * H, estado: 'aberto' }, ...l]); setAba('convites')
      return `timeemcampo/convite/${cod.slice(0, 3)}-${cod.slice(3)}`
    }
    const n = await nuvem()
    const r = await n.criarConviteN({ nome: c.nome, perfil: c.perfil, horas: c.horas, acesso: c.acesso, nomes })
    setAba('convites'); void recarregar()
    return r.link
  }
  const mudar = (p: Pessoa, m: Partial<Pessoa>, txt: string) => void fazer(
    (n) => (m.acesso ? n.salvarAcessoN(p as N.PessoaN, m.acesso, minhas, nomes) : m.perfil ? n.mudarPerfilN(p as N.PessoaN, m.perfil, minhas) : n.ativarN(p as N.PessoaN, Boolean(m.ativo), minhas)),
    () => mudarPessoa(p.id, m), txt)
  return (
    <SecsCtx.Provider value={secs}>
    <div className={`${clsDa(linha)} ajn-raiz`}>
      <TelaAcessos k={k} />
      {folha?.t === 'convite' && (
        <FolhaN linha={linha} rotulo="Novo convite" fechar={() => setFolha(null)}>
          <NovoConvite linha={linha} fechar={() => setFolha(null)} aviso={setAviso} criar={criar} />
        </FolhaN>
      )}
      {pessoa && (
        <FolhaN linha={linha} rotulo={pessoa.nome} fechar={() => setFolha(null)}>
          <EditarPessoa key={pessoa.id} linha={linha} p={pessoa} eu={pessoa.id === euId} armado={armado} armar={armar} fechar={() => setFolha(null)}
            mudar={(m, txt) => mudar(pessoa, m, txt ?? '')} aviso={setAviso} />
        </FolhaN>
      )}
      {folha?.t === 'brasao' && (
        <FolhaN linha={linha} rotulo="Brasão do órgão" fechar={() => setFolha(null)}>
          <CabFolha linha={linha} ic="escudo" sobre={linha === 2 ? 'Aparece nos relatórios' : 'Aparece nos relatórios'} t="Brasão do órgão" fechar={() => setFolha(null)} />
          <div className="acn-brasao-prev" aria-hidden="true"><span><Ic n="escudo" t={34} /></span><i /><i /><i /></div>
          <p className="ajn-fnota acn-brasao-t">O brasão sai no topo de cada relatório em PDF. Quem troca é o dono da conta, no Time ADM. Aqui você só confere.</p>
          <button type="button" className="ajn-prim toque" data-foco onClick={() => setFolha(null)}><span>Entendi</span></button>
        </FolhaN>
      )}
      {aviso}
    </div>
    </SecsCtx.Provider>
  )
}
type KA = {
  linha: Linha; pessoas: Pessoa[]; abertos: Convite[]; encerrados: Convite[]; lixeira: Lixo[]; ativos: number; aba: Aba; euId: string; armado: string | null; carregando: boolean
  voltar: () => void; convidar: () => void; brasao: () => void; trocarAba: (a: Aba) => void; abrirPessoa: (id: string) => void
  revogar: (c: Convite) => void; apagar: (c: Convite) => void; restaurar: (x: Lixo) => void
}

// ---------------------------------------------------------------- a tela, com o topo de cada linha
function TelaAcessos({ k }: { k: KA }) {
  const L = ['au', 'ck', 'mc'][k.linha - 1]
  const kpis: [string, number, NomeIcone, Aba][] = [['Pessoas ativas', k.ativos, 'pessoa', 'pessoas'], ['Convites em aberto', k.abertos.length, 'compart', 'convites'], ['Na lixeira', k.lixeira.length, 'lixo', 'lixeira']]
  const topo = k.linha === 2 ? (
    <>
      <div className="ck-grade" aria-hidden="true" />
      <header className="ck-ctopo">
        <button type="button" className="ck-icbt toque" onClick={k.voltar} aria-label="Voltar aos Ajustes"><Ic n="voltar" /></button>
        <div className="ck-ctit"><p className="ck-hud">Administração</p><h1>Acessos<Ajuda chave="acessos" /></h1></div>
      </header>
      <div className="acn-ck-kpis">
        {kpis.map(([t, n, , a]) => (
          <button key={t} type="button" className={'ck-pn toque' + (k.aba === a ? ' glow' : '')} onClick={() => k.trocarAba(a)} aria-label={`${t}: ${n}`}>
            <span className="ck-lbl">{t}</span><b className="nv-mono">{n}</b>
          </button>
        ))}
      </div>
      <button type="button" className="ck-bt lime acn-cta toque" onClick={k.convidar}><Ic n="somar" t={18} w={2.2} /><span>Gerar convite</span></button>
    </>
  ) : k.linha === 3 ? (
    <>
      <div className="mc-chero" aria-hidden="true" />
      <header className="mc-ctopo">
        <button type="button" className="mc-ib toque" onClick={k.voltar} aria-label="Voltar aos Ajustes"><Ic n="voltar" /></button>
        <div className="mc-ctit"><span>Administração</span><h1>Acessos<Ajuda chave="acessos" /></h1></div>
      </header>
      <div className="acn-mc-hero">
        <div className="nv-clica"><Alvo rotulo={`${k.ativos} ${k.ativos === 1 ? 'pessoa' : 'pessoas'} com acesso ao Time em Campo. Ver a lista`} ir={() => k.trocarAba('pessoas')} /><b>{k.ativos}</b><span>pessoas com acesso ao Time em Campo</span></div>
        <div className="acn-mc-faces" aria-hidden="true">{k.pessoas.filter((p) => p.ativo).slice(0, 4).map((p) => <i key={p.id}>{iniciaisDe(p.nome)}</i>)}</div>
      </div>
      <button type="button" className="mc-bt ouro acn-cta toque" onClick={k.convidar}>Convidar alguém<span className="mc-cir"><Ic n="somar" t={20} w={2.4} /></span></button>
    </>
  ) : (
    <>
      <div className="au-aurora" aria-hidden="true" />
      <header className="au-ctopo">
        <button type="button" className="au-icbt toque" onClick={k.voltar} aria-label="Voltar aos Ajustes"><Ic n="voltar" /></button>
        <div className="au-ctit"><span>Administração</span><h1>Acessos<Ajuda chave="acessos" /></h1></div>
      </header>
      <div className="acn-au-kpis">
        {kpis.map(([t, n, ic, a]) => (
          <button key={t} type="button" className={'au-glass toque' + (k.aba === a ? ' on' : '')} onClick={() => k.trocarAba(a)} aria-label={`${t}: ${n}`}>
            <span aria-hidden="true"><Ic n={ic} t={17} /></span><b>{n}</b><small>{t}</small>
          </button>
        ))}
      </div>
      <button type="button" className="au-btn acn-cta toque" onClick={k.convidar}><span>Convidar alguém</span><span className="au-bola" aria-hidden="true"><Ic n="somar" t={18} w={2.2} /></span></button>
    </>
  )
  const abas: [Aba, string, number][] = [['pessoas', 'Pessoas', k.pessoas.length], ['convites', 'Convites', k.abertos.length], ['lixeira', 'Lixeira', k.lixeira.length]]
  return (
    <div className={`${L}-c ajn acn acn-${L}`}>
      {topo}
      <div className="acn-abas" role="tablist" aria-label="Acessos">
        {abas.map(([a, t, n]) => (
          <button key={a} type="button" role="tab" aria-selected={k.aba === a} className={'toque' + (k.aba === a ? ' on' : '')} onClick={() => k.trocarAba(a)}>
            {t}<small>{n}</small>
          </button>
        ))}
      </div>
      <div className="acn-corpo" role="tabpanel" key={k.aba}>
        {k.aba === 'pessoas' ? <ListaPessoas k={k} /> : k.aba === 'convites' ? <ListaConvites k={k} /> : <ListaLixo k={k} />}
      </div>
      <button type="button" className="acn-brasao toque" onClick={k.brasao}>
        <span className="acn-brasao-ic" aria-hidden="true"><Ic n="escudo" t={20} /></span>
        <span className="nv-cresce"><b>Brasão do órgão</b><small>O dono troca no Time ADM</small></span><Ic n="direita" t={17} />
      </button>
      <p className="acn-pe">Ninguém vê senha nenhuma. Convites valem para uma pessoa e uma vez só.</p>
    </div>
  )
}

function ListaPessoas({ k }: { k: KA }) {
  const secs = useSecs()
  if (k.carregando) return <div className="ajn-vazio" aria-busy="true"><span aria-hidden="true"><Ic n="relogio" t={26} /></span><b>Carregando as pessoas</b><small>Lendo os acessos das suas secretarias.</small></div>
  const ordem = [...k.pessoas].sort((a, b) => Number(b.ativo) - Number(a.ativo) || Number(b.id === k.euId) - Number(a.id === k.euId))
  return (
    <ul className="acn-lista">
      {ordem.map((p) => (
        <li key={p.id}>
          <button type="button" className={'acn-pessoa toque' + (p.ativo ? '' : ' off')} onClick={() => k.abrirPessoa(p.id)} aria-label={`${p.nome}, ${NOME_PERFIL[p.perfil]}${p.ativo ? '' : ', desativado'}. Abrir`}>
            <span className={'acn-av' + (p.perfil === 'adm' ? ' adm' : '')} aria-hidden="true"><FotoOu uid={p.id}>{iniciaisDe(p.nome)}</FotoOu></span>
            <span className="nv-cresce"><b>{p.nome}{p.id === k.euId && <em>você</em>}</b><small>{resumoAcesso(p.acesso, secs)}</small></span>
            <span className={'acn-tag ' + (!p.ativo ? 'off' : p.perfil)}>{!p.ativo ? 'Desativado' : p.perfil === 'adm' ? 'ADM' : 'Equipe'}</span>
            <Ic n="direita" t={16} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function Anel({ c }: { c: Convite }) {
  const f = Math.min(1, restante(c) / (c.horas * H))
  const r = 17, p = 2 * Math.PI * r
  return (
    <span className={'acn-anel' + (f < 0.25 ? ' fim' : '')} aria-hidden="true">
      <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r={r} /><circle cx="20" cy="20" r={r} style={{ strokeDasharray: p, strokeDashoffset: p * (1 - f) }} /></svg>
      <b>{fmtResta(restante(c)).split(' ')[0]}</b>
    </span>
  )
}
function ListaConvites({ k }: { k: KA }) {
  const secs = useSecs()
  const [verVelhos, setVerVelhos] = useState(false)
  return (
    <>
      {k.abertos.length === 0 ? (
        <div className="ajn-vazio"><span aria-hidden="true"><Ic n="compart" t={26} /></span><b>Nenhum convite em aberto</b><small>Toque em Convidar alguém para gerar um link de uso único.</small></div>
      ) : (
        <ul className="acn-lista">
          {k.abertos.map((c) => (
            <li key={c.id} className="acn-convite">
              <Anel c={c} />
              <span className="nv-cresce"><b>{c.nome || 'Sem nome'}</b><small>{resumoAcesso(c.acesso, secs)} · vence em {fmtResta(restante(c))}</small></span>
              <button type="button" className={'acn-rev toque' + (k.armado === 'rev' + c.id ? ' armado' : '')} onClick={() => k.revogar(c)}>{k.armado === 'rev' + c.id ? 'Confirmar' : 'Revogar'}</button>
            </li>
          ))}
        </ul>
      )}
      {k.encerrados.length > 0 && (
        <div className="acn-velhos">
          <button type="button" className="acn-velhos-bt toque" aria-expanded={verVelhos} onClick={() => { tocar(); setVerVelhos(!verVelhos) }}>
            Usados, vencidos ou revogados · {k.encerrados.length}<Ic n={verVelhos ? 'subir' : 'baixo'} t={16} />
          </button>
          {verVelhos && (
            <ul className="acn-lista min">
              {k.encerrados.map((c) => (
                <li key={c.id} className="acn-convite velho">
                  <span className={'acn-tag ' + c.estado}>{{ usado: 'Usado', vencido: 'Vencido', revogado: 'Revogado', aberto: 'Vencido' }[c.estado]}</span>
                  <span className="nv-cresce"><b>{c.nome || 'Sem nome'}</b><small>{c.por ? `Entrou como ${c.por}` : NOME_PERFIL[c.perfil]}</small></span>
                  <button type="button" className="acn-apagar toque" onClick={() => k.apagar(c)} aria-label={`Apagar o convite ${c.nome || 'sem nome'}`}><Ic n="lixo" t={17} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  )
}
function ListaLixo({ k }: { k: KA }) {
  if (k.lixeira.length === 0) return <div className="ajn-vazio"><span aria-hidden="true"><Ic n="lixo" t={26} /></span><b>A lixeira está vazia</b><small>O que for apagado fica aqui por 30 dias.</small></div>
  return (
    <>
      <ul className="acn-lista">
        {k.lixeira.map((x) => (
          <li key={x.id} className="acn-lixo">
            <span className="acn-dias" aria-hidden="true"><b>{x.dias}</b><small>dias</small></span>
            <span className="nv-cresce"><b>{x.t}</b><small>{x.tipo} · some em {x.dias} dias</small></span>
            <button type="button" className="acn-rest toque" onClick={() => k.restaurar(x)}><Ic n="desfazer" t={16} />Restaurar</button>
          </li>
        ))}
      </ul>
      <p className="ajn-fnota">O que vai para a lixeira fica 30 dias e depois some de vez.</p>
    </>
  )
}

// ---------------------------------------------------------------- escolhas em segmentos
function Seg<T extends string | number>({ rot, ops, v, mudar }: { rot: string; ops: [T, string, string?][]; v: T; mudar: (x: T) => void }) {
  return (
    <div className="acn-seg-b">
      <div className="ajn-rot">{rot}</div>
      <div className={'acn-seg' + (ops.length > 2 ? ' tres' : '')} role="radiogroup" aria-label={rot} style={{ ['--n' as string]: ops.length, ['--i' as string]: Math.max(0, ops.findIndex((o) => o[0] === v)) }}>
        <i className="acn-seg-ind" aria-hidden="true" />
        {ops.map(([x, t, d]) => (
          <button key={String(x)} type="button" role="radio" aria-checked={v === x} className={'toque' + (v === x ? ' on' : '')} onClick={() => { if (v !== x) { tocar(); mudar(x) } }}>
            <b>{t}</b>{d && <small>{d}</small>}
          </button>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- folha: novo convite
function NovoConvite({ linha, fechar, criar, aviso }: { linha: Linha; fechar: () => void; criar: (c: Omit<Convite, 'id' | 'criado' | 'expira' | 'estado'>) => Promise<string>; aviso: (t: string) => void }) {
  const [nome, setNome] = useState('')
  const [perfil, setPerfil] = useState<Perfil>('equipe')
  const [horas, setHoras] = useState<48 | 72>(48)
  const [acesso, setAcesso] = useState<Acesso>({})
  const [link, setLink] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const gerar = async () => {
    tocar(); setOcupado(true)
    const t0 = Date.now()
    try {
      const l = await criar({ nome: nome.trim(), perfil, horas, acesso })
      await new Promise((r) => setTimeout(r, Math.max(0, 650 - (Date.now() - t0))))
      setLink(l)
    } catch { aviso('Não deu para gerar o convite. Confira a internet e tente de novo.') }
    finally { setOcupado(false) }
  }
  const texto = () => `Você foi convidado para o Time em Campo${nome.trim() ? `, ${nome.trim().split(' ')[0]}` : ''}. Abra o link para criar seu acesso (vale ${horas} horas e uma vez só): ${link}`
  const copiar = async () => {
    tocar()
    try { await navigator.clipboard.writeText(DEMO ? `Exemplo de convite: ${link}` : link) } catch { /* sem área de transferência */ }
    setCopiado(true); setTimeout(() => setCopiado(false), 2200)
  }
  const mono = linha === 2
  if (link) return (
    <div className="acn-pronto">
      <CabFolha linha={linha} ic="ok" sobre={mono ? 'Uso único' : 'Uso único'} t="Link pronto" fechar={fechar} />
      <div className="acn-link"><span className="nv-mono">{link}</span><small><Ic n="relogio" t={13} />Vale {horas} horas · {NOME_PERFIL[perfil]}{nome.trim() ? ` · ${nome.trim()}` : ''}</small></div>
      <ResumoOnde a={acesso} />
      <p className="acn-uma"><Ic n="olho" t={16} />Este link aparece só agora. Depois, só dá para revogar e gerar outro.</p>
      <div className="acn-acoes">
        <button type="button" className={'ajn-prim toque' + (copiado ? ' feito' : '')} data-foco onClick={() => void copiar()} aria-live="polite"><Ic n={copiado ? 'ok' : 'copiar'} t={18} w={copiado ? 2.6 : 1.8} /><span>{copiado ? 'Copiado' : 'Copiar link'}</span></button>
        <button type="button" className="ajn-sec acn-zap toque" onClick={() => { tocar(); if (DEMO) aviso('No exemplo nada é enviado. No app, abre o WhatsApp com o convite escrito.'); else abrirWhatsApp(texto()) }}><Ic n="whatsapp" t={18} />WhatsApp</button>
      </div>
      <button type="button" className="ajn-link toque" onClick={fechar}>Concluir</button>
    </div>
  )
  return (
    <form onSubmit={(e) => { e.preventDefault(); void gerar() }}>
      <CabFolha linha={linha} ic="compart" sobre={mono ? 'Um link, uma pessoa, uma vez' : 'Um link, uma pessoa, uma vez'} t="Convidar alguém" fechar={fechar} ajuda="convite-novo" />
      <label className="ajn-campo">
        <span>Nome de quem vai entrar <em>opcional</em></span>
        <input data-foco value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" autoCapitalize="words" maxLength={80} placeholder="Ajuda a reconhecer o convite na lista" />
      </label>
      <Seg rot="Perfil" ops={[['equipe', 'Equipe', 'faz vistorias'], ['adm', 'ADM', 'vê e cuida de tudo']]} v={perfil} mudar={setPerfil} />
      <Seg rot="Validade do link" ops={[[48, '48 horas'], [72, '72 horas']]} v={horas} mudar={setHoras} />
      <Onde linha={linha} v={acesso} mudar={setAcesso} />
      <Falta a={acesso} />
      <button type="submit" className="ajn-prim ajn-vai toque" disabled={ocupado || !acessoValido(acesso)}>
        <span>{ocupado ? 'Gerando link…' : 'Gerar link de convite'}</span><span className="ajn-prim-bola" aria-hidden="true"><Ic n={ocupado ? 'relogio' : 'seta'} t={18} w={2.2} /></span>
      </button>
    </form>
  )
}

// ---------------------------------------------------------------- folha: uma pessoa
function EditarPessoa({ linha, p, eu, armado, armar, mudar, fechar, aviso }: {
  linha: Linha; p: Pessoa; eu: boolean; armado: string | null; armar: (id: string, f: () => void) => void
  mudar: (m: Partial<Pessoa>, txt?: string) => void; fechar: () => void; aviso: (t: string) => void
}) {
  const [enviando, setEnviando] = useState(false)
  const [rasc, setRasc] = useState<Acesso>(p.acesso)
  const mudou = !mesmo(rasc, p.acesso)
  const mono = linha === 2
  const travado = eu || !p.ativo
  const redefinir = async () => {
    tocar(); setEnviando(true)
    const pn = p.nome.split(' ')[0]
    if (DEMO) { setTimeout(() => { setEnviando(false); aviso(`No app, ${pn} recebe o e-mail para criar outra senha.`) }, 700); return }
    try { await (await nuvem()).mandarNovaSenha(p.email); aviso(`${pn} recebe agora um e-mail para criar outra senha.`) }
    catch { aviso('Não deu para mandar o e-mail agora. Tente de novo.') }
    finally { setEnviando(false) }
  }
  const sobre = useMemo(() => (mono ? `${p.perfil === 'adm' ? 'ADM' : 'Equipe'} · desde ${p.desde}` : `Desde ${p.desde}`), [p, mono])
  return (
    <div className="acn-pes">
      <div className="ajn-fcab">
        <span className={'acn-av grande' + (p.perfil === 'adm' ? ' adm' : '')} aria-hidden="true"><FotoOu uid={p.id}>{iniciaisDe(p.nome)}</FotoOu></span>
        <div className="nv-cresce"><small className={mono ? 'nv-mono' : ''}>{sobre}</small><h2>{p.nome}</h2><small className="acn-mail">{p.email}</small></div>
        <button type="button" className="ajn-x toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} /></button>
      </div>
      {eu && <p className="acn-uma"><Ic n="cadeado" t={16} />Esta é a sua conta. Seu acesso só outro ADM muda.</p>}
      {!p.ativo && <p className="acn-uma off"><Ic n="cadeado" t={16} />Acesso desativado. A pessoa não entra até você reativar.</p>}
      <fieldset className="acn-fs" disabled={travado}>
        <Seg rot="Perfil" ops={[['equipe', 'Equipe', 'faz vistorias'], ['adm', 'ADM', 'vê e cuida de tudo']]} v={p.perfil} mudar={(x) => mudar({ perfil: x }, `${p.nome.split(' ')[0]} agora é ${x === 'adm' ? 'ADM' : 'da Equipe'}`)} />
        <Onde linha={linha} v={rasc} mudar={setRasc} />
      </fieldset>
      {mudou && !travado && (
        <div className="acn-salvar">
          <Falta a={rasc} />
          <button type="button" className="ajn-prim toque" disabled={!acessoValido(rasc)} onClick={() => { tocar(); mudar({ acesso: rasc }, `Acessos de ${p.nome.split(' ')[0]} salvos`) }}>
            <Ic n="ok" t={18} w={2.4} /><span>Salvar acessos</span>
          </button>
          <button type="button" className="ajn-link toque" onClick={() => { tocar(); setRasc(p.acesso) }}>Desfazer mudanças</button>
        </div>
      )}
      {!eu && (
        <div className="acn-pes-acoes">
          {p.ativo && <button type="button" className="ajn-sec toque" disabled={enviando || !p.email} onClick={() => void redefinir()}><Ic n={enviando ? 'relogio' : 'cadeado'} t={17} />{enviando ? 'Enviando…' : 'Redefinir senha'}</button>}
          {p.ativo
            ? <button type="button" className={'ajn-sec perigo toque' + (armado === 'des' + p.id ? ' armado' : '')} onClick={() => armar('des' + p.id, () => mudar({ ativo: false }, `Acesso de ${p.nome.split(' ')[0]} desativado`))}>
                <Ic n="parar" t={17} />{armado === 'des' + p.id ? 'Toque para desativar' : 'Desativar acesso'}
              </button>
            : <button type="button" className="ajn-prim toque" onClick={() => { tocar(); mudar({ ativo: true }, `${p.nome.split(' ')[0]} pode entrar de novo`) }}><Ic n="desfazer" t={17} /><span>Reativar acesso</span></button>}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- onde a pessoa vai ter acesso
function Onde({ linha, v, mudar }: { linha: Linha; v: Acesso; mudar: (a: Acesso) => void }) {
  const SECS = useSecs()
  const [abertas, setAbertas] = useState<string[]>(() => Object.keys(v).filter((o) => v[o].length === 0))
  const mono = linha === 2
  const escolhidas = SECS.filter((x) => v[x.orgao])
  const todas = escolhidas.length === SECS.length
  const trocarSec = (s: Sec) => {
    tocar()
    if (v[s.orgao]) { const n = { ...v }; delete n[s.orgao]; mudar(n); setAbertas((l) => l.filter((o) => o !== s.orgao)) }
    else { mudar({ ...v, [s.orgao]: [] }); setAbertas((l) => [...l.filter((o) => o !== s.orgao), s.orgao]) }
  }
  const trocarTodas = () => {
    tocar()
    if (todas) { mudar({}); setAbertas([]); return }
    const n = { ...v }
    for (const s of SECS) if (!n[s.orgao]) n[s.orgao] = []
    mudar(n); setAbertas(SECS.filter((s) => !v[s.orgao]).map((s) => s.orgao))
  }
  const trocarVist = (o: string, id: string) => { tocar(); const l = v[o] ?? []; mudar({ ...v, [o]: l.includes(id) ? l.filter((x) => x !== id) : [...l, id] }) }
  const marcarTodas = (s: Sec) => { tocar(); mudar({ ...v, [s.orgao]: (v[s.orgao] ?? []).length === s.vist.length ? [] : s.vist.map((x) => x.id) }) }
  const abrir = (o: string) => { tocar(); setAbertas((l) => (l.includes(o) ? l.filter((x) => x !== o) : [...l, o])) }
  return (
    <section className="acn-onde" aria-label="Onde vai ter acesso">
      <div className="acn-onde-cab">
        <div className="nv-cresce"><div className="ajn-rot">{mono ? 'Onde vai ter acesso' : 'Onde vai ter acesso'}<Ajuda chave="onde-acesso" /></div>
          <small>{escolhidas.length ? `${plural(escolhidas.length, 'secretaria', 'secretarias')} · ${plural(nVist(v), 'vistoria', 'vistorias')}` : 'Escolha as secretarias e, em cada uma, as vistorias.'}</small></div>
        <button type="button" className="acn-todas toque" aria-pressed={todas} onClick={trocarTodas}>{todas ? 'Limpar' : 'Todas'}</button>
      </div>
      <div className="acn-secs">
        {SECS.map((s) => {
          const on = Boolean(v[s.orgao])
          return (
            <button key={s.orgao} type="button" className={'acn-sec toque' + (on ? ' on' : '')} aria-pressed={on} onClick={() => trocarSec(s)}
              style={{ ['--c' as string]: s.cor }} aria-label={`${s.sigla}, ${s.nome}${on ? ', escolhida' : ''}`}>
              <span className="acn-sig" aria-hidden="true"><Ic n={s.icone} t={18} /></span>
              <span className="acn-sec-t"><b>{s.sigla}</b><small>{s.nome}</small></span>
              <i className="acn-chk" aria-hidden="true"><Ic n="ok" t={12} w={3} /></i>
            </button>
          )
        })}
      </div>
      {escolhidas.length > 0 && <div className="ajn-rot acn-rot-v">{mono ? 'Vistorias em cada secretaria' : 'Vistorias em cada secretaria'}</div>}
      {escolhidas.map((s) => {
        const l = v[s.orgao] ?? []
        const aberta = abertas.includes(s.orgao)
        return (
          <div key={s.orgao} className={'acn-vg' + (aberta ? ' aberta' : '') + (l.length ? '' : ' falta')} style={{ ['--c' as string]: s.cor }}>
            <button type="button" className="acn-vg-cab toque" aria-expanded={aberta} onClick={() => abrir(s.orgao)}>
              <span className="acn-sig mini" aria-hidden="true"><Ic n={s.icone} t={15} /></span>
              <span className="nv-cresce"><b>{s.sigla}</b><small>{s.nome}</small></span>
              <span className="acn-cont">{l.length ? `${l.length} de ${s.vist.length}` : 'Escolher'}</span>
              <span className="acn-seta" aria-hidden="true"><Ic n="baixo" t={16} /></span>
            </button>
            {aberta && (
              <div className="acn-vg-corpo">
                <button type="button" className="acn-marcar toque" onClick={() => marcarTodas(s)}>{l.length === s.vist.length ? 'Tirar todas' : 'Marcar todas'}</button>
                {s.vist.map((x) => {
                  const on = l.includes(x.id)
                  return (
                    <button key={x.id} type="button" role="checkbox" aria-checked={on} className={'acn-vrow toque' + (on ? ' on' : '')} onClick={() => trocarVist(s.orgao, x.id)}>
                      <i className="acn-box" aria-hidden="true"><Ic n="ok" t={13} w={3} /></i>
                      <span className="nv-cresce"><b>{x.nome}</b>{x.d && <small>{x.d}</small>}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
function Falta({ a }: { a: Acesso }) {
  const SECS = useSecs()
  const sem = SECS.filter((x) => a[x.orgao] && a[x.orgao].length === 0).map((x) => x.sigla)
  const t = !Object.keys(a).length ? 'Escolha ao menos uma secretaria para gerar o link.' : sem.length ? `Falta escolher as vistorias de ${sem.join(', ')}.` : ''
  return t ? <p className="acn-falta" role="status"><Ic n="alerta" t={15} />{t}</p> : null
}
function ResumoOnde({ a }: { a: Acesso }) {
  const SECS = useSecs()
  return (
    <ul className="acn-onde-res" aria-label="Acesso liberado">
      {SECS.filter((x) => a[x.orgao]).map((s) => (
        <li key={s.orgao} style={{ ['--c' as string]: s.cor }}>
          <span className="acn-sig mini" aria-hidden="true"><Ic n={s.icone} t={14} /></span>
          <span className="nv-cresce"><b>{s.sigla}</b><small>{s.vist.filter((x) => a[s.orgao].includes(x.id)).map((x) => x.nome).join(' · ')}</small></span>
        </li>
      ))}
    </ul>
  )
}
