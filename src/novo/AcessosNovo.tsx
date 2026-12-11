import { useEffect, useMemo, useState } from 'react'
import { TELAS_INSPECAO, type TelaInspecao } from '../lib/modelo'
import { CabFolha, FolhaN, useArmado, useAviso, useVoltar } from './AjustesNovo'
import { Ic, type NomeIcone } from './icones'
import { iniciaisDe } from './InicioNovo'
import { tocar, type Linha } from './linha'
import { clsDa } from './PastaNova'

/*
 * Etapa 7 · Acessos (só o ADM), proposta nas três linhas.
 * As mesmas funções da tela de hoje: convite de uso único (nome, perfil, validade de 48 ou 72 horas, Inspeção e,
 * só na SEMED, a tela de inspeção), link mostrado uma vez com Copiar e WhatsApp, convites em aberto com Revogar,
 * convites usados ou vencidos com Apagar, pessoas com perfil, tela, redefinir senha e desativar ou reativar,
 * lixeira de 30 dias e o brasão (que o dono troca no Time ADM).
 * Nesta proposta os dados são de exemplo, guardados só na memória da tela: nada vai para o banco.
 */
type Perfil = 'equipe' | 'adm'
type Pessoa = { id: string; nome: string; email: string; perfil: Perfil; tela: TelaInspecao; ativo: boolean; desde: string }
type Convite = { id: string; nome: string; perfil: Perfil; horas: 48 | 72; tela: TelaInspecao; criado: number; expira: number; estado: 'aberto' | 'usado' | 'vencido' | 'revogado'; por?: string }
type Lixo = { id: string; t: string; tipo: string; dias: number }
type Aba = 'pessoas' | 'convites' | 'lixeira'
type Folha = null | { t: 'convite' } | { t: 'pessoa'; id: string } | { t: 'brasao' }

const H = 3600e3
const agora = Date.now()
const PESSOAS: Pessoa[] = [
  { id: 'u1', nome: 'José Júnior', email: 'jose@exemplo.app', perfil: 'adm', tela: 'ambas', ativo: true, desde: 'mar 2025' },
  { id: 'u2', nome: 'Ana Lima', email: 'ana.lima@exemplo.app', perfil: 'equipe', tela: 'nova', ativo: true, desde: 'jun 2025' },
  { id: 'u3', nome: 'Bruno Costa', email: 'bruno.costa@exemplo.app', perfil: 'equipe', tela: 'antiga', ativo: true, desde: 'ago 2025' },
  { id: 'u4', nome: 'Carla Souza', email: 'carla.souza@exemplo.app', perfil: 'adm', tela: 'ambas', ativo: true, desde: 'abr 2025' },
  { id: 'u5', nome: 'Diego Alves', email: 'diego.alves@exemplo.app', perfil: 'equipe', tela: 'nova', ativo: false, desde: 'jan 2025' },
]
const CONVITES: Convite[] = [
  { id: 'c1', nome: 'Fernanda Rocha', perfil: 'equipe', horas: 48, tela: 'nova', criado: agora - 6 * H, expira: agora + 42 * H, estado: 'aberto' },
  { id: 'c2', nome: 'Gustavo Melo', perfil: 'equipe', horas: 72, tela: 'nova', criado: agora - 61 * H, expira: agora + 11 * H, estado: 'aberto' },
  { id: 'c3', nome: 'Helena Prado', perfil: 'equipe', horas: 48, tela: 'nova', criado: agora - 5 * 24 * H, expira: agora - 3 * 24 * H, estado: 'usado', por: 'Helena Prado' },
  { id: 'c4', nome: '', perfil: 'equipe', horas: 48, tela: 'nova', criado: agora - 9 * 24 * H, expira: agora - 7 * 24 * H, estado: 'vencido' },
]
const LIXEIRA: Lixo[] = [
  { id: 'l1', t: 'E.M. Rui Palmeira', tipo: 'Rascunho de vistoria', dias: 24 },
  { id: 'l2', t: 'CMEI Pajuçara', tipo: 'Unidade', dias: 9 },
]
const NOME_PERFIL: Record<Perfil, string> = { equipe: 'Equipe', adm: 'ADM do Time em Campo' }
const restante = (c: Convite) => Math.max(0, c.expira - Date.now())
const fmtResta = (ms: number) => { const h = Math.floor(ms / H); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h >= 1 ? `${h}h` : `${Math.max(1, Math.round(ms / 60e3))} min` }
const codigo = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('')

export function AcessosNovo({ linha, voltar: sairDaTela, euId = 'u1', semed = true }: { linha: Linha; voltar: () => void; euId?: string; semed?: boolean }) {
  const [pessoas, setPessoas] = useState(PESSOAS)
  const [convites, setConvites] = useState(CONVITES)
  const [lixeira, setLixeira] = useState(LIXEIRA)
  const [aba, setAba] = useState<Aba>('pessoas')
  const [folha, setFolha] = useState<Folha>(null)
  const [aviso, setAviso] = useAviso()
  const [armado, armar] = useArmado()
  const [, pulsar] = useState(0)
  useEffect(() => { const t = setInterval(() => pulsar((n) => n + 1), 60e3); return () => clearInterval(t) }, [])
  const voltar = useVoltar('acessos', Boolean(folha), () => setFolha(null), sairDaTela)

  const abertos = convites.filter((c) => c.estado === 'aberto' && restante(c) > 0)
  const encerrados = convites.filter((c) => !abertos.includes(c))
  const ativos = pessoas.filter((p) => p.ativo)
  const mudarPessoa = (id: string, m: Partial<Pessoa>) => setPessoas((l) => l.map((p) => (p.id === id ? { ...p, ...m } : p)))
  const pessoa = folha?.t === 'pessoa' ? pessoas.find((p) => p.id === folha.id) ?? null : null

  const k: KA = {
    linha, pessoas, abertos, encerrados, lixeira, ativos: ativos.length, aba, euId, armado,
    voltar, convidar: () => { tocar(); setFolha({ t: 'convite' }) }, brasao: () => { tocar(); setFolha({ t: 'brasao' }) },
    trocarAba: (a) => { if (a !== aba) { tocar(); setAba(a) } }, abrirPessoa: (id) => { tocar(); setFolha({ t: 'pessoa', id }) },
    revogar: (c) => armar('rev' + c.id, () => { setConvites((l) => l.map((x) => (x.id === c.id ? { ...x, estado: 'revogado' } : x))); setAviso('Convite revogado. O link não abre mais.') }),
    apagar: (c) => { tocar(); setConvites((l) => l.filter((x) => x.id !== c.id)); setAviso('Convite apagado da lista') },
    restaurar: (x) => { tocar(); setLixeira((l) => l.filter((y) => y.id !== x.id)); setAviso(`${x.t} voltou para o lugar`) },
  }
  return (
    <div className={`${clsDa(linha)} ajn-raiz`}>
      <TelaAcessos k={k} />
      {folha?.t === 'convite' && (
        <FolhaN linha={linha} rotulo="Novo convite" fechar={() => setFolha(null)}>
          <NovoConvite linha={linha} semed={semed} fechar={() => setFolha(null)} aviso={setAviso}
            criar={(c) => { setConvites((l) => [c, ...l]); setAba('convites') }} />
        </FolhaN>
      )}
      {pessoa && (
        <FolhaN linha={linha} rotulo={pessoa.nome} fechar={() => setFolha(null)}>
          <EditarPessoa linha={linha} p={pessoa} eu={pessoa.id === euId} semed={semed} armado={armado} armar={armar} fechar={() => setFolha(null)}
            mudar={(m, txt) => { mudarPessoa(pessoa.id, m); if (txt) setAviso(txt) }} aviso={setAviso} />
        </FolhaN>
      )}
      {folha?.t === 'brasao' && (
        <FolhaN linha={linha} rotulo="Brasão do órgão" fechar={() => setFolha(null)}>
          <CabFolha linha={linha} ic="escudo" sobre={linha === 2 ? 'IDENTIDADE · RELATÓRIOS' : 'Aparece nos relatórios'} t="Brasão do órgão" fechar={() => setFolha(null)} />
          <div className="acn-brasao-prev" aria-hidden="true"><span><Ic n="escudo" t={34} /></span><i /><i /><i /></div>
          <p className="ajn-fnota acn-brasao-t">O brasão sai no topo de cada relatório em PDF. Quem troca é o dono da conta, no Time ADM. Aqui você só confere.</p>
          <button type="button" className="ajn-prim toque" data-foco onClick={() => setFolha(null)}><span>Entendi</span></button>
        </FolhaN>
      )}
      {aviso}
    </div>
  )
}
type KA = {
  linha: Linha; pessoas: Pessoa[]; abertos: Convite[]; encerrados: Convite[]; lixeira: Lixo[]; ativos: number; aba: Aba; euId: string; armado: string | null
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
        <div className="ck-ctit"><p className="ck-hud">ADMINISTRAÇÃO · ACESSOS</p><h1>Acessos</h1></div>
      </header>
      <div className="acn-ck-kpis">
        {kpis.map(([t, n, , a]) => (
          <button key={t} type="button" className={'ck-pn toque' + (k.aba === a ? ' glow' : '')} onClick={() => k.trocarAba(a)} aria-label={`${t}: ${n}`}>
            <span className="ck-lbl">{t.toUpperCase()}</span><b className="nv-mono">{String(n).padStart(2, '0')}</b>
          </button>
        ))}
      </div>
      <button type="button" className="ck-bt lime acn-cta toque" onClick={k.convidar}><Ic n="somar" t={18} w={2.2} /><span className="nv-mono">GERAR CONVITE</span></button>
    </>
  ) : k.linha === 3 ? (
    <>
      <div className="mc-chero" aria-hidden="true" />
      <header className="mc-ctopo">
        <button type="button" className="mc-ib toque" onClick={k.voltar} aria-label="Voltar aos Ajustes"><Ic n="voltar" /></button>
        <div className="mc-ctit"><span>Administração</span><h1>Acessos</h1></div>
      </header>
      <div className="acn-mc-hero">
        <div><b>{k.ativos}</b><span>pessoas com acesso ao Time em Campo</span></div>
        <div className="acn-mc-faces" aria-hidden="true">{k.pessoas.filter((p) => p.ativo).slice(0, 4).map((p) => <i key={p.id}>{iniciaisDe(p.nome)}</i>)}</div>
      </div>
      <button type="button" className="mc-bt ouro acn-cta toque" onClick={k.convidar}>Convidar alguém<span className="mc-cir"><Ic n="somar" t={20} w={2.4} /></span></button>
    </>
  ) : (
    <>
      <div className="au-aurora" aria-hidden="true" />
      <header className="au-ctopo">
        <button type="button" className="au-icbt toque" onClick={k.voltar} aria-label="Voltar aos Ajustes"><Ic n="voltar" /></button>
        <div className="au-ctit"><span>Administração</span><h1>Acessos</h1></div>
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
            {k.linha === 2 ? t.toUpperCase() : t}<small>{n}</small>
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
  const ordem = [...k.pessoas].sort((a, b) => Number(b.ativo) - Number(a.ativo) || Number(b.id === k.euId) - Number(a.id === k.euId))
  return (
    <ul className="acn-lista">
      {ordem.map((p) => (
        <li key={p.id}>
          <button type="button" className={'acn-pessoa toque' + (p.ativo ? '' : ' off')} onClick={() => k.abrirPessoa(p.id)} aria-label={`${p.nome}, ${NOME_PERFIL[p.perfil]}${p.ativo ? '' : ', desativado'}. Abrir`}>
            <span className={'acn-av' + (p.perfil === 'adm' ? ' adm' : '')} aria-hidden="true">{iniciaisDe(p.nome)}</span>
            <span className="nv-cresce"><b>{p.nome}{p.id === k.euId && <em>você</em>}</b><small>{p.email}</small></span>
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
              <span className="nv-cresce"><b>{c.nome || 'Sem nome'}</b><small>{NOME_PERFIL[c.perfil]} · vence em {fmtResta(restante(c))}</small></span>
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
const OPS_TELA = TELAS_INSPECAO.map((x) => [x.t, x.nome, x.d] as [TelaInspecao, string, string])

// ---------------------------------------------------------------- folha: novo convite
function NovoConvite({ linha, semed, fechar, criar, aviso }: { linha: Linha; semed: boolean; fechar: () => void; criar: (c: Convite) => void; aviso: (t: string) => void }) {
  const [nome, setNome] = useState('')
  const [perfil, setPerfil] = useState<Perfil>('equipe')
  const [horas, setHoras] = useState<48 | 72>(48)
  const [tela, setTela] = useState<TelaInspecao>('nova')
  const [link, setLink] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const gerar = () => {
    tocar(); setOcupado(true)
    setTimeout(() => {
      const cod = codigo()
      setLink(`timeemcampo/convite/${cod.slice(0, 3)}-${cod.slice(3)}`)
      criar({ id: 'n' + cod, nome: nome.trim(), perfil, horas, tela: perfil === 'adm' ? 'ambas' : tela, criado: Date.now(), expira: Date.now() + horas * H, estado: 'aberto' })
      setOcupado(false)
    }, 650)
  }
  const copiar = async () => {
    tocar()
    try { await navigator.clipboard.writeText(`Exemplo de convite (rascunho): ${link}`) } catch { /* sem área de transferência */ }
    setCopiado(true); setTimeout(() => setCopiado(false), 2200)
  }
  const mono = linha === 2
  if (link) return (
    <div className="acn-pronto">
      <CabFolha linha={linha} ic="ok" sobre={mono ? 'CONVITE · USO ÚNICO' : 'Uso único'} t="Link pronto" fechar={fechar} />
      <div className="acn-link"><span className="nv-mono">{link}</span><small><Ic n="relogio" t={13} />Vale {horas} horas · {NOME_PERFIL[perfil]}{nome.trim() ? ` · ${nome.trim()}` : ''}</small></div>
      <p className="acn-uma"><Ic n="olho" t={16} />Este link aparece só agora. Depois, só dá para revogar e gerar outro.</p>
      <div className="acn-acoes">
        <button type="button" className={'ajn-prim toque' + (copiado ? ' feito' : '')} data-foco onClick={() => void copiar()} aria-live="polite"><Ic n={copiado ? 'ok' : 'copiar'} t={18} w={copiado ? 2.6 : 1.8} /><span>{copiado ? 'Copiado' : 'Copiar link'}</span></button>
        <button type="button" className="ajn-sec acn-zap toque" onClick={() => { tocar(); aviso('No rascunho nada é enviado. No app, abre o WhatsApp com o convite escrito.') }}><Ic n="whatsapp" t={18} />WhatsApp</button>
      </div>
      <button type="button" className="ajn-link toque" onClick={fechar}>Concluir</button>
    </div>
  )
  return (
    <form onSubmit={(e) => { e.preventDefault(); gerar() }}>
      <CabFolha linha={linha} ic="compart" sobre={mono ? 'NOVO CONVITE' : 'Um link, uma pessoa, uma vez'} t="Convidar alguém" fechar={fechar} />
      <label className="ajn-campo">
        <span>Nome de quem vai entrar <em>opcional</em></span>
        <input data-foco value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" autoCapitalize="words" maxLength={80} placeholder="Ajuda a reconhecer o convite na lista" />
      </label>
      <Seg rot="Perfil" ops={[['equipe', 'Equipe', 'faz vistorias'], ['adm', 'ADM', 'vê e cuida de tudo']]} v={perfil} mudar={setPerfil} />
      <Seg rot="Validade do link" ops={[[48, '48 horas'], [72, '72 horas']]} v={horas} mudar={setHoras} />
      <div className="acn-mod"><span aria-hidden="true"><Ic n="vistoria" t={18} /></span><span className="nv-cresce"><b>Inspeção</b><small>O módulo do Time em Campo, sempre incluído</small></span><Ic n="ok" t={16} w={2.6} /></div>
      {semed && perfil === 'equipe' && <Seg rot="Tela de inspeção (SEMED)" ops={OPS_TELA} v={tela} mudar={setTela} />}
      <button type="submit" className="ajn-prim ajn-vai toque" disabled={ocupado}>
        <span>{ocupado ? 'Gerando link…' : 'Gerar link de convite'}</span><span className="ajn-prim-bola" aria-hidden="true"><Ic n={ocupado ? 'relogio' : 'seta'} t={18} w={2.2} /></span>
      </button>
    </form>
  )
}

// ---------------------------------------------------------------- folha: uma pessoa
function EditarPessoa({ linha, p, eu, semed, armado, armar, mudar, fechar, aviso }: {
  linha: Linha; p: Pessoa; eu: boolean; semed: boolean; armado: string | null; armar: (id: string, f: () => void) => void
  mudar: (m: Partial<Pessoa>, txt?: string) => void; fechar: () => void; aviso: (t: string) => void
}) {
  const [enviando, setEnviando] = useState(false)
  const mono = linha === 2
  const travado = eu || !p.ativo
  const redefinir = () => { tocar(); setEnviando(true); setTimeout(() => { setEnviando(false); aviso(`No app, ${p.nome.split(' ')[0]} recebe o e-mail para criar outra senha. No rascunho, nada sai.`) }, 700) }
  const sobre = useMemo(() => (mono ? `${p.perfil === 'adm' ? 'ADM' : 'EQUIPE'} · DESDE ${p.desde.toUpperCase()}` : `Desde ${p.desde}`), [p, mono])
  return (
    <div className="acn-pes">
      <div className="ajn-fcab">
        <span className={'acn-av grande' + (p.perfil === 'adm' ? ' adm' : '')} aria-hidden="true">{iniciaisDe(p.nome)}</span>
        <div className="nv-cresce"><small className={mono ? 'nv-mono' : ''}>{sobre}</small><h2>{p.nome}</h2><small className="acn-mail">{p.email}</small></div>
        <button type="button" className="ajn-x toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} /></button>
      </div>
      {eu && <p className="acn-uma"><Ic n="cadeado" t={16} />Esta é a sua conta. Seu acesso só outro ADM muda.</p>}
      {!p.ativo && <p className="acn-uma off"><Ic n="cadeado" t={16} />Acesso desativado. A pessoa não entra até você reativar.</p>}
      <fieldset className="acn-fs" disabled={travado}>
        <Seg rot="Perfil" ops={[['equipe', 'Equipe', 'faz vistorias'], ['adm', 'ADM', 'vê e cuida de tudo']]} v={p.perfil} mudar={(x) => mudar({ perfil: x }, `${p.nome.split(' ')[0]} agora é ${x === 'adm' ? 'ADM' : 'da Equipe'}`)} />
        {semed && p.perfil === 'equipe' && <Seg rot="Tela de inspeção (SEMED)" ops={OPS_TELA} v={p.tela} mudar={(x) => mudar({ tela: x }, 'Tela de inspeção trocada')} />}
      </fieldset>
      {!eu && (
        <div className="acn-pes-acoes">
          {p.ativo && <button type="button" className="ajn-sec toque" disabled={enviando} onClick={redefinir}><Ic n={enviando ? 'relogio' : 'cadeado'} t={17} />{enviando ? 'Enviando…' : 'Redefinir senha'}</button>}
          {p.ativo
            ? <button type="button" className={'ajn-sec perigo toque' + (armado === 'des' + p.id ? ' armado' : '')} onClick={() => armar('des' + p.id, () => mudar({ ativo: false }, `${p.nome.split(' ')[0]} foi desativado`))}>
                <Ic n="parar" t={17} />{armado === 'des' + p.id ? 'Toque para desativar' : 'Desativar acesso'}
              </button>
            : <button type="button" className="ajn-prim toque" onClick={() => { tocar(); mudar({ ativo: true }, `${p.nome.split(' ')[0]} pode entrar de novo`) }}><Ic n="desfazer" t={17} /><span>Reativar acesso</span></button>}
        </div>
      )}
    </div>
  )
}
