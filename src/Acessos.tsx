import { Ajuda } from './Ajuda'
import { useEffect, useState } from 'react'
import { carregarLixeira, carregarUsuarios, mudarUsuario, restaurarDaLixeira, type NaLixeira } from './lib/armazenamento'
import { apagarConvite, carregarConvites, conviteValido, criarConvite, redefinirSenha, revogarConvite, type Convite } from './lib/acesso'
import { traduzirErro, ORGAO } from './lib/firebase'
import { RESOLVE } from './lib/app'
import { MODULOS, modulosDe, nomeModulos, papelDosModulos, PAPEIS, ORGAO_ESCOLHE_TELA, TELAS_INSPECAO, telaInspecaoDe, type Modulos, type Papel, type Perfil, type TelaInspecao } from './lib/modelo'

const nomePapel = (p: Papel) => PAPEIS.find((x) => x.p === p)?.t ?? p
const nomeConvite = (c: Convite) => (c.role === 'adm_operacao' ? nomePapel(c.role) : RESOLVE ? nomeModulos(modulosDe(c)) : (modulosDe(c).inspecao ? 'Inspeção' : 'Sem inspeção'))
/** Dono 08/12: o Time em Campo não tem chamado nenhum (abrir e resolver ficam só no Time Resolve). O acesso guardado da pessoa não muda. */
const MODULOS_APP = RESOLVE ? MODULOS : MODULOS.filter((x) => x.m === 'inspecao')

/** As 3 permissões em botões grandes de liga/desliga (pode marcar 1, 2 ou as 3). */
function EscolherModulos({ valor, mudar, desligado }: { valor: Modulos; mudar: (m: Modulos) => void; desligado?: boolean }) {
  return (
    <div className="modulos-escolha" role="group" aria-label="Módulos">
      {MODULOS_APP.map((x) => (
        <button key={x.m} type="button" disabled={desligado} aria-pressed={Boolean(valor[x.m])} className={'modulo-tg' + (valor[x.m] ? ' on' : '')}
          onClick={() => mudar({ ...valor, [x.m]: !valor[x.m] })}>
          <span>{valor[x.m] ? '☑️' : '⬜'} {x.ic} <b>{x.t}</b></span><small>{x.d}</small>
        </button>
      ))}
    </div>
  )
}
/** Só na SEMED: qual tela de inspeção a pessoa vê (nova, antiga ou as duas). Os outros clientes usam sempre a nova. */
function EscolherTela({ valor, mudar, desligado }: { valor: TelaInspecao; mudar: (t: TelaInspecao) => void; desligado?: boolean }) {
  return (
    <div className="tela-insp-escolha" role="radiogroup" aria-label="Tela de inspeção">
      {TELAS_INSPECAO.map((x) => (
        <button key={x.t} type="button" role="radio" disabled={desligado} aria-checked={valor === x.t} className={'tela-insp-op' + (valor === x.t ? ' on' : '')} onClick={() => mudar(x.t)}>
          <b>{x.nome}</b><small>{x.d}</small>
        </button>
      ))}
    </div>
  )
}
const escolheTela = ORGAO === ORGAO_ESCOLHE_TELA
const quando = (n?: number) => (n ? new Date(n).toLocaleString('pt-BR', { timeZone: 'America/Maceio', dateStyle: 'short', timeStyle: 'short' }) : '')

/** ADM: convites de uso único, perfis, desativação e redefinição de senha. Ninguém vê senha nenhuma. */
export function Acessos({ euId, logoAtual }: { euId: string; logoAtual: string }) {
  const [usuarios, setUsuarios] = useState<Perfil[]>([])
  const [convites, setConvites] = useState<Convite[]>([])
  const [papel, setPapel] = useState<'equipe' | 'adm_operacao'>('equipe')
  const [mods, setMods] = useState<Modulos>({ inspecao: true })
  const [tela, setTela] = useState<TelaInspecao>('nova')
  const [horas, setHoras] = useState<48 | 72>(48)
  const [nomeConvidado, setNomeConvidado] = useState('')
  const [link, setLink] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function executar(f: () => Promise<void>) {
    setOcupado(true); setErro(''); setAviso('')
    try { await f() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  const [lixeira, setLixeira] = useState<NaLixeira[]>([])
  async function carregar() { const [u, c, l] = await Promise.all([carregarUsuarios(), carregarConvites(), carregarLixeira().catch(() => [])]); setUsuarios(u); setConvites(c); setLixeira(l) }
  useEffect(() => { void executar(carregar) }, [])

  const abertos = convites.filter(conviteValido)
  const texto = `Você foi convidado(a) para o Time em Campo · Inspeção. Crie seu acesso por este link (vale uma vez só, até ${quando(Date.now() + horas * 3600e3)}): ${link}`
  return (
    <>
      <div className="heading"><div><p className="eyebrow">ADMINISTRAÇÃO</p><h1>Acessos</h1>
        <p>A entrada no app é só por convite. Cada link vale uma vez e vence sozinho.</p></div></div>
      {erro && <div role="alert" className="error">{erro}</div>}
      {aviso && <div role="status" className="notice">{aviso}</div>}

      <section className="panel">
        <h2>Novo convite<Ajuda chave="acessos" /></h2>
        <div className="grid">
          <label className="field">Nome da pessoa (opcional)<input value={nomeConvidado} onChange={(e) => setNomeConvidado(e.target.value)} placeholder="Já aparece preenchido no cadastro" /></label>
          <label className="field">Perfil<select value={papel} onChange={(e) => setPapel(e.target.value as 'equipe' | 'adm_operacao')}>
            <option value="equipe">Equipe (escolha os módulos)</option><option value="adm_operacao">ADM do Time em Campo (vê tudo)</option>
          </select></label>
          <label className="field">Validade<select value={horas} onChange={(e) => setHoras(Number(e.target.value) as 48 | 72)}>
            <option value={48}>48 horas</option><option value={72}>72 horas</option>
          </select></label>
        </div>
        {papel === 'equipe' && <><p className="rot">{RESOLVE ? 'O que essa pessoa vai usar? (pode marcar mais de um)' : 'O que essa pessoa vai usar?'}</p><EscolherModulos valor={mods} mudar={setMods} /></>}
        {escolheTela && (papel === 'adm_operacao' || mods.inspecao) && <><p className="rot">Tela de inspeção que essa pessoa vai ver</p><EscolherTela valor={tela} mudar={setTela} /></>}
        <button className="primary" disabled={ocupado || (papel === 'equipe' && !Object.values(mods).some(Boolean))} onClick={() => void executar(async () => {
          const t = escolheTela && (papel === 'adm_operacao' || mods.inspecao) ? tela : undefined
          setLink(papel === 'adm_operacao' ? await criarConvite('adm_operacao', horas, nomeConvidado.trim(), undefined, t) : await criarConvite(papelDosModulos(mods).role, horas, nomeConvidado.trim(), mods, t)); setNomeConvidado(''); await carregar()
        })}>Gerar link de convite</button>
        {link && (
          <div className="convite-pronto">
            <p><b>Link pronto.</b> Mande só para a pessoa convidada. Ele não aparece de novo depois que você sair desta tela.</p>
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
            <div className="row">
              <button onClick={() => void navigator.clipboard.writeText(link).then(() => setAviso('Link copiado.'))}>📋 Copiar</button>
              <a className="btn primary" href={'https://wa.me/?text=' + encodeURIComponent(texto)} target="_blank" rel="noopener noreferrer">Enviar pelo WhatsApp</a>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Convites em aberto <small>{abertos.length}</small></h2>
        {!abertos.length && <p className="dica">Nenhum convite esperando uso.</p>}
        {abertos.map((c) => (
          <div className="linha" key={c.hash}>
            <div><strong>{c.nome_sugerido || 'Convite'}</strong> · {nomeConvite(c)}<small>Vence em {quando(c.expira_em)}</small></div>
            <button className="excluir" disabled={ocupado} onClick={() => void executar(async () => { await revogarConvite(c.hash); await carregar(); setAviso('Convite revogado.') })}>Revogar</button>
          </div>
        ))}
        {convites.length > abertos.length && (
          <details><summary>Usados, vencidos ou revogados ({convites.length - abertos.length})</summary>
            {convites.filter((c) => !conviteValido(c)).map((c) => (
              <div className="linha" key={c.hash}>
                <div>{c.nome_sugerido || 'Convite'} · {nomeConvite(c)}<small>{c.usado ? `Usado em ${quando(c.usado_em)}` : c.revogado ? 'Revogado' : `Venceu em ${quando(c.expira_em)}`}</small></div>
                <button className="quiet" disabled={ocupado} onClick={() => void executar(async () => { await apagarConvite(c); await carregar() })}>Apagar</button>
              </div>
            ))}
          </details>
        )}
      </section>

      <section className="panel">
        <h2>Pessoas com acesso <small>{usuarios.filter((u) => u.ativo).length}</small></h2>
        {usuarios.map((u) => (
          <article className={'linha usuario' + (u.ativo ? '' : ' inativo')} key={u.id}>
            <div><strong>{u.name || u.email}</strong>{u.id === euId && ' (você)'}<small>{u.email}{u.ativo ? '' : ' · desativado'}</small></div>
            <select aria-label="Perfil" value={u.role === 'adm_operacao' ? 'adm_operacao' : 'equipe'} disabled={ocupado || u.id === euId}
              onChange={(e) => void executar(async () => { const m = modulosDe(u); await mudarUsuario(u.id, e.target.value === 'adm_operacao' ? { role: 'adm_operacao', escopo_tela: 'ambos' } : { ...papelDosModulos(m), modulos: m }); await carregar() })}>
              <option value="equipe">Equipe</option><option value="adm_operacao">ADM (vê tudo)</option>
            </select>
            {u.role !== 'adm_operacao' && <EscolherModulos valor={modulosDe(u)} desligado={ocupado || u.id === euId}
              mudar={(m) => void executar(async () => { if (!Object.values(m).some(Boolean)) throw new Error('Deixe pelo menos um módulo marcado (ou desative a pessoa).'); await mudarUsuario(u.id, { ...papelDosModulos(m), modulos: m }); await carregar() })} />}
            {escolheTela && modulosDe(u).inspecao && <div className="tela-insp-pessoa"><p className="rot">Tela de inspeção</p>
              <EscolherTela valor={telaInspecaoDe(u, ORGAO)} desligado={ocupado}
                mudar={(t) => void executar(async () => { await mudarUsuario(u.id, { tela_inspecao: t }); await carregar(); setAviso('Tela de inspeção atualizada. Vale na próxima vez que a pessoa abrir o app.') })} /></div>}
            <button disabled={ocupado} onClick={() => void executar(async () => { await redefinirSenha(u.email); setAviso(`Link de nova senha enviado para ${u.email}.`) })}>🔑 Redefinir senha</button>
            {u.id !== euId && <button className={u.ativo ? 'excluir' : ''} disabled={ocupado}
              onClick={() => { if (!u.ativo || confirm(`Desativar o acesso de ${u.name || u.email}? As inspeções dela continuam no app.`)) void executar(async () => { await mudarUsuario(u.id, { ativo: !u.ativo }); await carregar() }) }}>
              {u.ativo ? 'Desativar' : 'Reativar'}</button>}
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>Lixeira ({lixeira.length})</h2>
        <p className="dica">Rascunho ou unidade excluída fica aqui por 30 dias. Restaure se foi engano. Depois de 30 dias é apagado de vez. O banco inteiro também tem cópia automática todo dia.</p>
        {lixeira.map((x) => (
          <article key={x.id} className="linha-usuario">
            <div><b>{x.titulo}</b><small> · excluído por {x.excluido_nome || '—'} em {quando(x.excluido_em)}</small></div>
            <button className="quiet" disabled={ocupado} onClick={() => void executar(async () => { await restaurarDaLixeira(x); await carregar(); setAviso('Restaurado.') })}>↩️ Restaurar</button>
          </article>
        ))}
        {!lixeira.length && <p className="dica">Lixeira vazia.</p>}
      </section>

      <section className="panel">
        <h2>Brasão no cabeçalho<Ajuda chave="brasao" /></h2>
        <p className="dica">O brasão é cadastrado só pelo dono, no Time ADM (timeadm.site). Assim a identidade oficial fica travada.</p>
        {logoAtual && <img src={logoAtual} alt="Brasão atual" style={{ maxHeight: 64 }} />}
      </section>
    </>
  )
}
