import { Ajuda } from './Ajuda'
import { useEffect, useState } from 'react'
import { carregarUnidades, excluirUnidade, salvarUnidades } from './lib/armazenamento'
import { traduzirErro } from './lib/firebase'
import { lerLista, lerPdf, tipoPeloNome, type Linha } from './lib/importar'
import { semAcento, type Unidade } from './lib/modelo'
import escolasSemed from './data/escolas-semed.json'

const vazia = (): Linha => ({ nome: '', regiao: '', tipo: 'Escola', endereco: '', inep: '', email: '' })

/** Aba Unidades / Escolas (só ADM): importa por PDF, lista colada ou cadastro manual, sempre com prévia editável. */
export function Unidades({ aoMudar }: { aoMudar: (us: Unidade[]) => void }) {
  const [todas, setTodas] = useState<Unidade[]>([])
  const [previa, setPrevia] = useState<(Linha & { incluir: boolean; origem: Unidade['origem'] })[]>([])
  const [texto, setTexto] = useState('')
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState<Unidade | null>(null)
  const [verArquivadas, setVerArquivadas] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function executar(f: () => Promise<void>) {
    setOcupado(true); setErro(''); setAviso('')
    try { await f() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  async function recarregar() { const us = await carregarUnidades(true); setTodas(us); aoMudar(us.filter((u) => !u.arquivada)) }
  useEffect(() => { void executar(recarregar) }, [])

  const jaTem = (nome: string) => todas.some((u) => semAcento(u.name) === semAcento(nome))
  const paraPrevia = (l: Linha[], origem: Unidade['origem']) => {
    setPrevia(l.map((x) => ({ ...x, incluir: !jaTem(x.nome), origem })))
    setAviso(l.length ? `${l.length} escola(s) na prévia. Confira, corrija e toque em Salvar.` : 'Nenhuma escola encontrada.')
  }
  function salvarPrevia() {
    void executar(async () => {
      let id = Math.max(0, ...todas.map((u) => u.id))
      const novas: Unidade[] = previa.filter((x) => x.incluir && x.nome.trim()).map((x) => ({
        id: ++id, name: x.nome.trim(), district: x.regiao.trim(), kind: x.tipo || tipoPeloNome(x.nome), address: x.endereco.trim(),
        cnes: x.inep.trim(), status: '', email: x.email || undefined, origem: x.origem,
      }))
      if (!novas.length) throw new Error('Marque pelo menos uma escola.')
      await salvarUnidades(novas); setPrevia([]); setTexto(''); await recarregar()
      setAviso(`${novas.length} escola(s) salvas.`)
    })
  }
  const trocar = (i: number, campo: keyof Linha | 'incluir', valor: string | boolean) => setPrevia((p) => p.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))

  const visiveis = todas.filter((u) => (verArquivadas ? u.arquivada : !u.arquivada) && semAcento(`${u.name} ${u.district} ${u.address} ${u.cnes}`).includes(semAcento(busca)))
  return (
    <>
      <div className="heading"><div><p className="eyebrow">ADMINISTRAÇÃO</p><h1>Unidades / Escolas</h1>
        <p>{todas.filter((u) => !u.arquivada).length} ativas · {todas.filter((u) => u.arquivada).length} arquivadas</p></div></div>
      {erro && <div role="alert" className="error">{erro}</div>}
      {aviso && <div role="status" className="notice">{aviso}</div>}

      <section className="panel">
        <h2>Adicionar escolas<Ajuda chave="add-unidades" /></h2>
        <div className="grid tres-caminhos">
          <div>
            <h3>a) PDF</h3>
            <p className="dica">PDF com texto selecionável, como a relação de unidades da SEMED.</p>
            <label className="btn-arquivo">📄 Escolher PDF<input type="file" accept="application/pdf" disabled={ocupado}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void executar(async () => paraPrevia(await lerPdf(f, setAviso), 'pdf')) }} /></label>
            <button className="quiet" disabled={ocupado} onClick={() => paraPrevia((escolasSemed as Unidade[]).map((u) => ({ nome: u.name, regiao: u.district, tipo: u.kind, endereco: u.address, inep: '', email: u.email ?? '' })), 'semed')}>
              Usar a relação da SEMED já lida ({escolasSemed.length})</button>
          </div>
          <div>
            <h3>b) Colar lista</h3>
            <p className="dica">Uma escola por linha. Opcional: <code>Nome; Endereço; Região; INEP</code>. Uma linha "RA 3 - ..." vale para as de baixo.</p>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={5} placeholder={'ESCOLA MUNICIPAL EXEMPLO; Rua A, 10 - Centro; RA 2\nCMEI EXEMPLO'} />
            <button disabled={ocupado || !texto.trim()} onClick={() => paraPrevia(lerLista(texto), 'lista')}>Ver prévia</button>
          </div>
          <div>
            <h3>c) Manual</h3>
            <p className="dica">Cadastre uma escola por vez.</p>
            <button onClick={() => setPrevia((p) => [...p, { ...vazia(), incluir: true, origem: 'manual' }])}>＋ Nova escola</button>
          </div>
        </div>
      </section>

      {previa.length > 0 && (
        <section className="panel previa">
          <h2>Prévia <small>{previa.filter((x) => x.incluir).length} marcadas de {previa.length}</small></h2>
          <p className="dica">Edite o que precisar. As que já existem com o mesmo nome vêm desmarcadas.</p>
          <div className="tabela-rolagem">
            <table>
              <thead><tr><th>Salvar</th><th>Nome</th><th>Região</th><th>Tipo</th><th>Endereço</th><th>INEP</th><th /></tr></thead>
              <tbody>{previa.map((x, i) => (
                <tr key={i} className={x.incluir ? '' : 'apagada'}>
                  <td><input type="checkbox" checked={x.incluir} onChange={(e) => trocar(i, 'incluir', e.target.checked)} aria-label="Salvar esta escola" /></td>
                  <td><input value={x.nome} onChange={(e) => trocar(i, 'nome', e.target.value)} />{jaTem(x.nome) && <small className="dica">já cadastrada</small>}</td>
                  <td><input value={x.regiao} onChange={(e) => trocar(i, 'regiao', e.target.value)} size={6} /></td>
                  <td><select value={x.tipo} onChange={(e) => trocar(i, 'tipo', e.target.value)}>{['Escola', 'CMEI', 'Centro esportivo', 'Parque biblioteca', 'Unidade'].map((t) => <option key={t}>{t}</option>)}</select></td>
                  <td><input value={x.endereco} onChange={(e) => trocar(i, 'endereco', e.target.value)} /></td>
                  <td><input value={x.inep} onChange={(e) => trocar(i, 'inep', e.target.value.replace(/\D/g, ''))} size={9} inputMode="numeric" /></td>
                  <td><button className="quiet" onClick={() => setPrevia((p) => p.filter((_, j) => j !== i))} aria-label="Tirar da prévia">✕</button></td>
                </tr>))}</tbody>
            </table>
          </div>
          <div className="row">
            <button className="primary" disabled={ocupado} onClick={salvarPrevia}>Salvar escolas marcadas</button>
            <button onClick={() => setPrevia([])}>Descartar prévia</button>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="grupo-topo">
          <h2>{verArquivadas ? 'Arquivadas' : 'Escolas cadastradas'}<Ajuda chave="unidades" /> <small>{visiveis.length}</small></h2>
          <button className="quiet" onClick={() => setVerArquivadas(!verArquivadas)}>{verArquivadas ? 'Ver ativas' : 'Ver arquivadas'}</button>
        </div>
        <input type="search" className="busca-campo" placeholder="🔎 Buscar por nome, região, endereço ou INEP" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {!todas.length && <p>A base de escolas está vazia. Use um dos três caminhos acima.</p>}
        {visiveis.map((u) => editando?.id === u.id ? (
          <div className="linha editando" key={u.id}>
            <div className="grid">
              <label className="field">Nome<input value={editando.name} onChange={(e) => setEditando({ ...editando, name: e.target.value })} /></label>
              <label className="field">Região<input value={editando.district} onChange={(e) => setEditando({ ...editando, district: e.target.value })} /></label>
              <label className="field">Tipo<input value={editando.kind} onChange={(e) => setEditando({ ...editando, kind: e.target.value })} /></label>
              <label className="field">Endereço<input value={editando.address} onChange={(e) => setEditando({ ...editando, address: e.target.value })} /></label>
              <label className="field">INEP<input value={editando.cnes} onChange={(e) => setEditando({ ...editando, cnes: e.target.value.replace(/\D/g, '') })} /></label>
            </div>
            <div className="row">
              <button className="primary" disabled={ocupado} onClick={() => void executar(async () => { await salvarUnidades([editando]); setEditando(null); await recarregar(); setAviso('Escola salva.') })}>Salvar</button>
              <button onClick={() => setEditando(null)}>Cancelar</button>
            </div>
          </div>
        ) : (
          <div className="linha" key={u.id}>
            <div><strong>{u.name}</strong><small>{[u.district, u.kind, u.address, u.cnes && 'INEP ' + u.cnes].filter(Boolean).join(' · ')}</small></div>
            <button onClick={() => setEditando(u)}>✏️ Editar</button>
            <button disabled={ocupado} onClick={() => void executar(async () => { await salvarUnidades([{ ...u, arquivada: !u.arquivada }]); await recarregar() })}>{u.arquivada ? 'Reativar' : '🗄️ Arquivar'}</button>
            {u.arquivada && <button className="excluir" disabled={ocupado} onClick={() => {
              if (confirm(`Excluir de vez "${u.name}"? As inspeções feitas nela continuam, mas sem o nome da escola. Prefira arquivar.`)) void executar(async () => { await excluirUnidade(u); await recarregar() })
            }}>Excluir</button>}
          </div>
        ))}
      </section>
    </>
  )
}
