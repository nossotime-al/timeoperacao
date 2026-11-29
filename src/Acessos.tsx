import { useEffect, useState } from 'react'
import { set } from 'firebase/database'
import { carregarLixeira, carregarUsuarios, mudarUsuario, restaurarDaLixeira, type NaLixeira } from './lib/armazenamento'
import { apagarConvite, carregarConvites, conviteValido, criarConvite, redefinirSenha, revogarConvite, type Convite } from './lib/acesso'
import { no, traduzirErro } from './lib/firebase'
import { PAPEIS, type Papel, type Perfil } from './lib/modelo'

const nomePapel = (p: Papel) => PAPEIS.find((x) => x.p === p)?.t ?? p
const quando = (n?: number) => (n ? new Date(n).toLocaleString('pt-BR', { timeZone: 'America/Maceio', dateStyle: 'short', timeStyle: 'short' }) : '')

/** ADM: convites de uso único, perfis, desativação e redefinição de senha. Ninguém vê senha nenhuma. */
export function Acessos({ euId, logoAtual, aoMudarLogo }: { euId: string; logoAtual: string; aoMudarLogo: (url: string) => void }) {
  const [usuarios, setUsuarios] = useState<Perfil[]>([])
  const [convites, setConvites] = useState<Convite[]>([])
  const [papel, setPapel] = useState<Papel>('inspetor')
  const [horas, setHoras] = useState<48 | 72>(48)
  const [nomeConvidado, setNomeConvidado] = useState('')
  const [link, setLink] = useState('')
  const [logo, setLogo] = useState(logoAtual)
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
  const texto = `Você foi convidado(a) para o Time Operação · Inspeção. Crie seu acesso por este link (vale uma vez só, até ${quando(Date.now() + horas * 3600e3)}): ${link}`
  return (
    <>
      <div className="heading"><div><p className="eyebrow">ADMINISTRAÇÃO</p><h1>Acessos</h1>
        <p>A entrada no app é só por convite. Cada link vale uma vez e vence sozinho.</p></div></div>
      {erro && <div role="alert" className="error">{erro}</div>}
      {aviso && <div role="status" className="notice">{aviso}</div>}

      <section className="panel">
        <h2>➕ Novo convite</h2>
        <div className="grid">
          <label className="field">Nome da pessoa (opcional)<input value={nomeConvidado} onChange={(e) => setNomeConvidado(e.target.value)} placeholder="Já aparece preenchido no cadastro" /></label>
          <label className="field">Perfil<select value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>
            {PAPEIS.filter((x) => x.p !== 'operador_chamados').map((x) => <option key={x.p} value={x.p}>{x.t}</option>)}
          </select></label>
          <label className="field">Validade<select value={horas} onChange={(e) => setHoras(Number(e.target.value) as 48 | 72)}>
            <option value={48}>48 horas</option><option value={72}>72 horas</option>
          </select></label>
        </div>
        <button className="primary" disabled={ocupado} onClick={() => void executar(async () => {
          setLink(await criarConvite(papel, horas, nomeConvidado.trim())); setNomeConvidado(''); await carregar()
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
            <div><strong>{c.nome_sugerido || 'Convite'}</strong> · {nomePapel(c.role)}<small>Vence em {quando(c.expira_em)}</small></div>
            <button className="excluir" disabled={ocupado} onClick={() => void executar(async () => { await revogarConvite(c.hash); await carregar(); setAviso('Convite revogado.') })}>Revogar</button>
          </div>
        ))}
        {convites.length > abertos.length && (
          <details><summary>Usados, vencidos ou revogados ({convites.length - abertos.length})</summary>
            {convites.filter((c) => !conviteValido(c)).map((c) => (
              <div className="linha" key={c.hash}>
                <div>{c.nome_sugerido || 'Convite'} · {nomePapel(c.role)}<small>{c.usado ? `Usado em ${quando(c.usado_em)}` : c.revogado ? 'Revogado' : `Venceu em ${quando(c.expira_em)}`}</small></div>
                <button className="quiet" disabled={ocupado} onClick={() => void executar(async () => { await apagarConvite(c.hash); await carregar() })}>Apagar</button>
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
            <select aria-label="Perfil" value={u.role} disabled={ocupado || u.id === euId}
              onChange={(e) => void executar(async () => { await mudarUsuario(u.id, { role: e.target.value as Papel, escopo_tela: e.target.value === 'operador_chamados' ? 'chamados' : e.target.value === 'adm_operacao' ? 'ambos' : 'inspecao' }); await carregar() })}>
              {PAPEIS.map((x) => <option key={x.p} value={x.p}>{x.t}</option>)}
            </select>
            <button disabled={ocupado} onClick={() => void executar(async () => { await redefinirSenha(u.email); setAviso(`Link de nova senha enviado para ${u.email}.`) })}>🔑 Redefinir senha</button>
            {u.id !== euId && <button className={u.ativo ? 'excluir' : ''} disabled={ocupado}
              onClick={() => { if (!u.ativo || confirm(`Desativar o acesso de ${u.name || u.email}? As inspeções dela continuam no app.`)) void executar(async () => { await mudarUsuario(u.id, { ativo: !u.ativo }); await carregar() }) }}>
              {u.ativo ? 'Desativar' : 'Reativar'}</button>}
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>🗑️ Lixeira ({lixeira.length})</h2>
        <p className="dica">Rascunho excluído fica aqui por 30 dias. Restaure se foi engano. O banco inteiro também tem cópia automática todo dia.</p>
        {lixeira.map((x) => (
          <article key={x.id} className="linha-usuario">
            <div><b>{x.titulo}</b><small> · excluído por {x.excluido_nome || '—'} em {quando(x.excluido_em)}</small></div>
            <button className="quiet" disabled={ocupado} onClick={() => void executar(async () => { await restaurarDaLixeira(x); await carregar(); setAviso('Restaurado.') })}>↩️ Restaurar</button>
          </article>
        ))}
        {!lixeira.length && <p className="dica">Lixeira vazia.</p>}
      </section>

      <section className="panel">
        <h2>Brasão no cabeçalho</h2>
        <p className="dica">O brasão é cadastrado só pelo dono, no Time ADM (timeadm.site). Assim a identidade oficial fica travada.</p>
        {logoAtual && <img src={logoAtual} alt="Brasão atual" style={{ maxHeight: 64 }} />}
      </section>
    </>
  )
}
