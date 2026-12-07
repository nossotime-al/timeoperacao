import { Ajuda } from './Ajuda'
import { useEffect, useState, type ReactNode } from 'react'
import { Icone } from './Mesa'
import {
  AMBIENTES_SUGERIDOS, CATEGORIAS_PROBLEMA, SITUACOES, TIPOS_ACEITOS, fotosDaObservacao, fotosDoAmbiente, linkMapa, novoId, precisaFoto,
  type Ambiente, type Fala, type Midia, type Observacao, type Unidade, type Vistoria,
} from './lib/modelo'
import { Campo, Selo, VerMidia } from './ui'
import { urlFotoDrive } from './lib/drive'
import { ConversaAmbiente, Gravador } from './Conversa'

export type Destino = { roomId?: string; obsId?: string }
type Props = {
  v: Vistoria; u: Unidade; ocupado: boolean; bloqueada: boolean; pendente: boolean
  mudar: (v: Vistoria) => void
  anexar: (destino: Destino, arquivos: File[]) => void
  salvar: () => void; concluir: () => void; excluir?: () => void; faltas?: string[]
  /** Tela nova (30/11): mesmos comandos, visual novo, sem emoji. */
  nova?: boolean
  /** B3-02: guarda o áudio gravado (aparelho + nuvem) e devolve o endereço para ouvir */
  guardarAudio?: (roomId: string, fala: Fala, blob: Blob) => void
  ouvir?: (fala: Fala) => Promise<string | null>
}

const QUEM = ['Diretor(a)', 'Professor(a)', 'Funcionário(a)', 'Merendeira', 'Vigilante', 'Inspetor(a)']
const COR: Record<string, string> = { Bom: '🟢', Regular: '🟡', 'Péssimo': '🔴' }

/** O que ainda falta num ambiente para poder concluir (vazio = pronto). */
export function faltasDoAmbiente(v: Vistoria, amb: Ambiente): string[] {
  const f: string[] = []
  // B3-02: na vistoria nova a nota é da IA; o ambiente só precisa de 1 áudio ou 1 foto
  if (v.modo_ia) {
    if (!(amb.falas ?? []).some((x) => x.tipo === 'audio') && !fotosDoAmbiente(v, amb.id).length) f.push('m:' + amb.id)
    return f
  }
  if (!amb.situacao) f.push('s:' + amb.id)
  // Péssimo pede a categoria do problema (prepara o cruzamento de reincidência da Fase 3)
  if (amb.situacao === 'Péssimo' && !amb.categoria_problema) f.push('c:' + amb.id)
  // Fotos, descrições e comentário são opcionais.
  return f
}
/** Observação é toda opcional (texto e fotos). */
export function faltasDaObservacao(_v: Vistoria, _o: Observacao): string[] {
  return []
}

/** Formulário de vistoria feito para o celular: cada ambiente é Bom, Regular ou Péssimo, com fotos descritas. */
export function Formulario({ v, u, ocupado, bloqueada, pendente, mudar, anexar, salvar, concluir, excluir, faltas = [], nova = false, guardarAudio, ouvir }: Props) {
  // na tela nova os emojis saem (ícones de traço no lugar); os comandos são os mesmos
  const e = (x: string) => (nova ? '' : x)
  const ic = (n: string, t = 18) => (nova ? <Icone n={n} t={t} /> : null)
  const sitCls = (x?: string) => (nova && x ? ' s-' + (x === 'Bom' ? 'bom' : x === 'Regular' ? 'regular' : 'pessimo') : '')
  const [outro, setOutro] = useState('')
  const [abertoAmb, setAbertoAmb] = useState<string>(v.rooms.at(-1)?.id ?? '')
  // só fica vermelho o que continua faltando
  const pendentes = new Set([...v.rooms.flatMap((r) => faltasDoAmbiente(v, r)), ...(v.observacoes ?? []).flatMap((o) => faltasDaObservacao(v, o))])
  const falta = (k: string) => faltas.includes(k) && (
    k === 'data' ? !v.inspected_on : k === 'vistoriador' ? !v.inspector.trim() : k === 'conteudo' ? !v.rooms.length : pendentes.has(k))
  const faltasComObs = (amb: Ambiente) => [...faltasDoAmbiente(v, amb), ...(v.observacoes ?? []).filter((o) => o.room === amb.id).flatMap((o) => faltasDaObservacao(v, o))]
  const ambFalta = (amb: Ambiente) => faltas.length > 0 && faltasComObs(amb).some((k) => faltas.includes(k))

  // ao tentar concluir com falta: abre o primeiro ambiente com pendência e rola até o campo em vermelho
  useEffect(() => {
    if (!faltas.length) return
    const amb = v.rooms.find((r) => faltasComObs(r).some((k) => faltas.includes(k)))
    if (amb) setAbertoAmb(amb.id)
    setTimeout(() => document.querySelector('.form-vistoria .falta')?.scrollIntoView({ block: 'center' }), 350)
  }, [faltas])

  const atual = v.rooms.find((r) => r.id === abertoAmb)
  const sugeridos = AMBIENTES_SUGERIDOS
  const fotos = v.photos ?? []
  const observacoes = v.observacoes ?? []

  // trocar de ambiente sempre leva ao topo do ambiente, para o vistoriador ver onde está
  function irPara(id: string) {
    setAbertoAmb(id)
    setTimeout(() => document.querySelector(id ? '.ambiente.aberto' : '.ambientes-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  function trocarAmbiente(a: Ambiente) { mudar({ ...v, rooms: v.rooms.map((r) => (r.id === a.id ? a : r)) }) }
  function adicionarAmbiente(nome: string) {
    let final = nome.trim()
    if (!final) return
    // "Sala de Aula 01" repetida vira "Sala de Aula 02", "03"...
    const base = final.replace(/\s*\d+$/, '')
    if (v.rooms.some((r) => r.name === final)) {
      const n = v.rooms.filter((r) => r.name.replace(/\s*\d+$/, '') === base).length + 1
      final = `${base} ${String(n).padStart(2, '0')}`
    }
    const novo: Ambiente = { id: novoId(), name: final }
    mudar({ ...v, rooms: [...v.rooms, novo] })
    irPara(novo.id)
    setOutro('')
  }
  function trocarFoto(m: Midia) { mudar({ ...v, photos: fotos.map((x) => (x.id === m.id ? m : x)) }) }
  function tirarFoto(m: Midia) { if (confirm('Tirar esta foto?')) mudar({ ...v, photos: fotos.filter((x) => x.id !== m.id) }) }
  function trocarObs(o: Observacao) { mudar({ ...v, observacoes: observacoes.map((x) => (x.id === o.id ? o : x)) }) }
  function novaObs(room?: string) {
    const o: Observacao = { id: novoId(), quem: '', texto: '', room }
    mudar({ ...v, observacoes: [...observacoes, o] })
    setTimeout(() => document.getElementById('obs-' + o.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80)
  }

  const botaoFoto = (destino: Destino, texto: ReactNode, classe = '') => (
    <label className={'btn-arquivo ' + classe}>{texto}<input type="file" multiple accept={TIPOS_ACEITOS.join(',')}
      onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; anexar(destino, l) }} /></label>
  )
  const listaFotos = (lista: Midia[], dica: string) => lista.length > 0 && (
    <div className="fotos-desc">
      {lista.map((m, n) => (
        <div className={'foto-desc' + (falta('l:' + m.id) ? ' falta' : '')} key={m.id}>
          <VerMidia media={m} remoto={m.drive ? urlFotoDrive(m.drive) : undefined} />
          <div className="foto-desc-campos">
            <label>Foto {n + 1}: o que ela mostra?{' '}
              <small className="opc">(opcional)</small>
              <textarea value={m.caption} placeholder={dica} onChange={(e) => trocarFoto({ ...m, caption: e.target.value })} />
            </label>
            {falta('l:' + m.id) && <em className="falta-msg">Descreva pelo menos esta foto para concluir</em>}
            <button className="quiet" onClick={() => tirarFoto(m)}>{ic('lixo', 16)}{e('🗑️ ')}Tirar foto</button>
          </div>
        </div>
      ))}
    </div>
  )

  /** Lista de observações (de um ambiente ou gerais): opcionais, quantas quiser, cada uma removível. */
  const listaObs = (lista: Observacao[], titulo: string) => lista.map((o, n) => {
    const fotosObs = fotosDaObservacao(v, o.id)
    return (
      <article className="obs" key={o.id} id={'obs-' + o.id}>
        <div className="grupo-topo">
          <h3>{titulo} {n + 1}</h3>
          <button className="quiet" onClick={() => {
            if ((o.texto.trim() || fotosObs.length) && !confirm('Remover esta observação e as fotos dela?')) return
            mudar({ ...v, observacoes: observacoes.filter((x) => x.id !== o.id), photos: fotos.filter((m) => m.obs !== o.id) })
          }}>{ic('lixo', 16)}{e('🗑️ ')}Remover</button>
        </div>
        <p className="rotulo">Quem relatou <small>(opcional)</small></p>
        <div className="chips quebra">
          {QUEM.map((q) => <button key={q} className={'chip' + (o.quem === q ? ' ativo' : '')} onClick={() => trocarObs({ ...o, quem: o.quem === q ? '' : q })}>{q}</button>)}
        </div>
        <Campo label="Nome ou função (opcional)"><input value={QUEM.includes(o.quem) ? '' : o.quem} placeholder="Ex.: Maria, coordenadora" onChange={(e) => trocarObs({ ...o, quem: e.target.value })} /></Campo>
        <Campo label="Observação">
          <textarea value={o.texto} placeholder="Ex.: falta água à tarde; o ventilador da sala 3 parou há duas semanas" onChange={(e) => trocarObs({ ...o, texto: e.target.value })} />
        </Campo>
        <div className="row obs-botoes">
          {/* B3-02 (dono 07/12): a observação geral também aceita áudio; a fala vira texto no campo acima */}
          <Gravador aoTerminar={(_t, blob, dur) => {
            if (!blob) return
            const f: Fala = { id: novoId(), tipo: 'audio', texto: '', dur: Math.round(dur), em: new Date().toISOString() }
            trocarObs({ ...o, falas: [...(o.falas ?? []), f] })
            guardarAudio?.(o.id, f, blob)
          }} />
          {botaoFoto({ obsId: o.id, roomId: o.room }, <>{ic('clipe', 16)}{e('📎 ')}Anexar foto</>)}
        </div>
        {(o.falas ?? []).length > 0 && (
          <ul className="obs-audios">
            {(o.falas ?? []).map((f, i) => (
              <li key={f.id}>
                <button type="button" onClick={() => void ouvir?.(f).then((u) => { if (u) void new Audio(u).play() })}>{ic('play', 14)}Áudio {i + 1} · {Math.floor((f.dur ?? 0) / 60)}:{String((f.dur ?? 0) % 60).padStart(2, '0')}</button>
                <span>{f.texto || 'a IA escreve ao gerar o relatório'}</span>
                <button type="button" className="cv-x" aria-label="Apagar áudio" onClick={() => { if (confirm('Apagar este áudio?')) trocarObs({ ...o, falas: (o.falas ?? []).filter((x) => x.id !== f.id) }) }}>{ic('lixo', 14)}</button>
              </li>
            ))}
          </ul>
        )}
        {listaFotos(fotosObs, 'Ex.: caixa d’água sem tampa')}
      </article>
    )
  })

  return (
    <div className={'form-vistoria' + (nova ? ' insp-nova nv-form' : '')} data-pendente={pendente ? 'sim' : 'nao'}>
      {nova ? ((feitos) => (
        <div className="nv-topo nv-topo-form">
          <div className="nv-topo-l1">
            <p className="nv-eyebrow">Inspeção · Região {u.district}</p>
            <span className={'nv-selo' + (v.status === 'completed' ? ' ok' : pendente ? ' salvando' : '')}>{v.status === 'completed' ? 'Concluída' : pendente ? 'Salvando…' : 'Rascunho salvo'}</span>
          </div>
          <h1>{u.name}</h1>
          <p className="nv-sub">{u.address} <a className="nv-mapa" href={linkMapa(u)} target="_blank" rel="noopener noreferrer"><Icone n="pin" t={15} />Ver no mapa</a></p>
          <div className="nv-avanco nv-avanco-form">
            <span className="nv-avanco-t"><b>{feitos}</b> de {v.rooms.length} {v.rooms.length === 1 ? 'ambiente avaliado' : 'ambientes avaliados'}
              {excluir && <button className="nv-excluir" disabled={ocupado} onClick={excluir}><Icone n="lixo" t={15} />{v.status === 'completed' ? 'Excluir relatório' : 'Excluir rascunho'}</button>}</span>
            <span className="nv-barra"><i style={{ width: (v.rooms.length ? Math.round((feitos / v.rooms.length) * 100) : 0) + '%' }} /></span>
          </div>
        </div>
      ))(v.rooms.filter((r) => r.situacao).length) : (
      <div className="heading">
        <div>
          <p className="eyebrow">INSPEÇÃO · REGIÃO {u.district}</p>
          <h1>{u.name}</h1>
          <p>{u.address} <a className="btn-mapa" href={linkMapa(u)} target="_blank" rel="noopener noreferrer">📍 Ver no mapa</a></p>
        </div>
        <div className="topo-acoes">
          <Selo value={v.status === 'completed' ? 'Concluída' : pendente ? 'Salvando…' : 'Rascunho salvo'} />
          {excluir && <button className="excluir" disabled={ocupado} onClick={excluir}>🗑️ {v.status === 'completed' ? 'Excluir relatório' : 'Excluir rascunho'}</button>}
        </div>
      </div>)}
      {bloqueada && <div className="banner">Vistoria concluída: só a administração pode alterar.</div>}

      <fieldset disabled={ocupado || bloqueada} className="plain">
        <div className="panel grid dados-visita">
          <Campo label="Data" falta={falta('data')}><input type="date" value={v.inspected_on} onChange={(e) => mudar({ ...v, inspected_on: e.target.value })} /></Campo>
          <Campo label="Vistoriador(a)" falta={falta('vistoriador')}><input value={v.inspector} onChange={(e) => mudar({ ...v, inspector: e.target.value })} /></Campo>
        </div>

        {/* Ambientes: um por vez. Os botões de cima trocam de ambiente; "+ Ambiente" cria outro. */}
        <div className={'panel ambientes-bar' + (falta('conteudo') ? ' falta' : '')}>
          <h2 className="passo">Ambientes desta vistoria</h2>
          {falta('conteudo') && <p className="falta-msg">Adicione pelo menos um ambiente para concluir.</p>}
          <p className="dica">Toque em cada ambiente e diga como ele está. Todos precisam ter situação para concluir.</p>
          <div className="chips amb-chips">
            {v.rooms.map((r) => {
              const pronto = !faltasDoAmbiente(v, r).length
              return (
                <button key={r.id} className={'chip amb-chip' + sitCls(r.situacao) + (abertoAmb === r.id ? ' ativo' : '') + (pronto ? ' completo' : '') + (ambFalta(r) ? ' chip-falta' : '')}
                  onClick={() => irPara(r.id)} aria-current={abertoAmb === r.id || undefined}>
                  <span>{abertoAmb === r.id ? e('📍 ') : ''}{r.name}</span>
                  <small>{abertoAmb === r.id ? 'você está aqui' : v.modo_ia ? (pronto ? `${(r.falas ?? []).length + fotosDoAmbiente(v, r.id).length} na conversa` : 'falta áudio ou foto') : r.situacao ? `${e(COR[r.situacao] + ' ')}${r.situacao}${pronto ? '' : ' · falta'}` : e('⚪ ') + 'sem situação'}</small>
                </button>
              )
            })}
            <button className={'chip amb-novo' + (!atual ? ' ativo' : '')} onClick={() => irPara('')}>＋ Ambiente</button>
          </div>
        </div>

        {!atual ? (
          <div className="panel">
            <h2 className="passo">Em que ambiente você está?</h2>
            <p className="dica">Toque no ambiente. Se ele não estiver na lista, crie com o nome que é usado na escola.</p>
            <div className="chips quebra">
              {sugeridos.filter((a) => !v.rooms.some((r) => r.name === a)).map((a) => <button key={a} className="chip" onClick={() => adicionarAmbiente(a)}>{a}</button>)}
            </div>
            <div className="criar-amb">
              <label htmlFor="novo-amb"><b>{e('➕ ')}Criar ambiente</b></label>
              <div className="row outro">
                <input id="novo-amb" value={outro} placeholder="Ex.: Sala de vídeo, Brinquedoteca, Berçário" onChange={(e) => setOutro(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') adicionarAmbiente(outro) }} />
                <button className="primary" disabled={!outro.trim()} onClick={() => adicionarAmbiente(outro)}>Criar</button>
              </div>
            </div>
          </div>
        ) : (() => {
          const amb = atual
          const i = v.rooms.findIndex((r) => r.id === amb.id)
          const proximo = v.rooms[i + 1]
          const anterior = v.rooms[i - 1]
          const fotosAmb = fotosDoAmbiente(v, amb.id)
          const ruim = precisaFoto(amb.situacao)
          const pronto = !faltasDoAmbiente(v, amb).length
          return (
            <section className={'panel ambiente aberto' + sitCls(amb.situacao)} key={amb.id}>
              {/* Fica preso no topo enquanto rola: o vistoriador sempre vê em que ambiente está */}
              <div className="onde-estou" role="status" aria-live="polite">
                <button className="seta" disabled={!anterior} onClick={() => anterior && irPara(anterior.id)} aria-label={anterior ? `Voltar para ${anterior.name}` : 'Primeiro ambiente'}>{nova ? ic('volta', 20) : '◀'}</button>
                <div className="onde-texto">
                  <small>{e('📍 ')}Você está em · ambiente {i + 1} de {v.rooms.length}</small>
                  <strong>{amb.name}</strong>
                  <small>{amb.situacao ? `${e(COR[amb.situacao] + ' ')}${amb.situacao}` : e('⚪ ') + 'Diga como está'} · {fotosAmb.length} {fotosAmb.length === 1 ? 'foto' : 'fotos'}{pronto ? (nova ? ' · pronto' : ' · ✅ pronto') : ''}</small>
                </div>
                <button className="seta" onClick={() => irPara(proximo ? proximo.id : '')} aria-label={proximo ? `Ir para ${proximo.name}` : 'Outro ambiente'}>{proximo ? (nova ? ic('seta', 20) : '▶') : '＋'}</button>
              </div>
              <details className="amb-opcoes">
                <summary>Renomear ou remover este ambiente</summary>
                <div className="row renomear">
                  <Campo label="Nome do ambiente"><input value={amb.name} onChange={(e) => trocarAmbiente({ ...amb, name: e.target.value })} /></Campo>
                  <button className="quiet" onClick={() => {
                    if (!confirm(`Tirar "${amb.name}" desta vistoria? As fotos dele também saem.`)) return
                    const obsDele = new Set(observacoes.filter((o) => o.room === amb.id).map((o) => o.id))
                    mudar({ ...v, rooms: v.rooms.filter((r) => r.id !== amb.id), observacoes: observacoes.filter((o) => !obsDele.has(o.id)),
                      photos: fotos.filter((m) => (m.obs ? !obsDele.has(m.obs) : m.room !== amb.id)) }); setAbertoAmb('')
                  }}>Remover ambiente</button>
                </div>
              </details>

              {v.modo_ia ? (
                <ConversaAmbiente amb={amb} fotos={fotosAmb} trocar={trocarAmbiente} falta={falta('m:' + amb.id)}
                  guardarAudio={(f, blob) => guardarAudio?.(amb.id, f, blob)} ouvir={(f) => (ouvir ? ouvir(f) : Promise.resolve(null))}
                  botaoFoto={(t, c) => botaoFoto({ roomId: amb.id }, t, c)} tirarFoto={tirarFoto} />
              ) : (<>
              <div className={'situacao-bloco' + (falta('s:' + amb.id) ? ' falta' : '')}>
                <h3>Como está {amb.name.toLowerCase().startsWith('área') ? 'a' : 'o ambiente'} {amb.name}?</h3>
                {falta('s:' + amb.id) && <em className="falta-msg">Escolha a situação para concluir</em>}
                <div className="botoes-situacao" role="group" aria-label="Situação do ambiente">
                  {SITUACOES.map((b) => (
                    <button key={b.s} className={`sit ${b.c}${amb.situacao === b.s ? ' marcado' : ''}`} aria-pressed={amb.situacao === b.s}
                      onClick={() => trocarAmbiente({ ...amb, situacao: amb.situacao === b.s ? undefined : b.s })}>{nova ? <><i className="nv-ponto" aria-hidden="true" />{b.s}</> : b.t}</button>
                  ))}
                </div>
                {amb.situacao === 'Péssimo' && (
                  <div className={'categoria-bloco' + (falta('c:' + amb.id) ? ' falta' : '')}>
                    <p className="rotulo">{ic('alerta', 16)}{e('🚨 ')}Qual é o problema principal?</p>
                    {falta('c:' + amb.id) && <em className="falta-msg">Escolha a categoria para concluir</em>}
                    <div className="chips quebra" role="group" aria-label="Categoria do problema">
                      {CATEGORIAS_PROBLEMA.map((c) => <button key={c} className={'chip' + (amb.categoria_problema === c ? ' ativo pessimo' : '')}
                        onClick={() => trocarAmbiente({ ...amb, categoria_problema: amb.categoria_problema === c ? undefined : c })}>{c}</button>)}
                    </div>
                  </div>
                )}
                {ruim && <p className="aviso-obrig">Situação {amb.situacao?.toLowerCase()}: se puder, <b>anexe uma foto</b> e <b>escreva o que está ruim</b>. Ajuda no relatório, mas não é obrigatório.</p>}
              </div>

              {amb.situacao && (
                <Campo label="Comentário sobre o ambiente (opcional)">
                  <textarea value={amb.descricao ?? ''} placeholder={ruim ? 'Ex.: infiltração no teto, mofo na parede, ar-condicionado sem funcionar' : 'Ex.: ambiente limpo e organizado'}
                    onChange={(e) => trocarAmbiente({ ...amb, descricao: e.target.value })} />
                </Campo>
              )}

              <div className={'fotos-amb' + (falta('f:' + amb.id) ? ' falta' : '')}>
                <div className="grupo-topo">
                  <h3>Fotos de {amb.name} <small>{fotosAmb.length}</small></h3>
                  {botaoFoto({ roomId: amb.id }, <>{ic('camera', 16)}{e('📷 ')}Adicionar foto</>, '')}
                </div>
                {falta('f:' + amb.id) && <em className="falta-msg">Anexe pelo menos uma foto para concluir</em>}
                <p className="dica">Fotos opcionais. Cada foto sai com data, hora, escola e GPS. Evite fotografar o rosto de alunos.</p>
                {listaFotos(fotosAmb, 'Ex.: mofo no canto do teto, perto da janela')}
              </div>

              <div className="obs-amb observacoes">
                <div className="grupo-topo">
                  <h3>{e('💬 ')}Observações de {amb.name} <small>{observacoes.filter((o) => o.room === amb.id).length}</small></h3>
                  <button onClick={() => novaObs(amb.id)}>＋ Observação</button>
                </div>
                <p className="dica">Opcional. Ex.: o que um funcionário relatou sobre este ambiente.</p>
                {listaObs(observacoes.filter((o) => o.room === amb.id), 'Observação')}
              </div>

              </>)}

              <div className="amb-fim">
                {proximo
                  ? <button className="primary" onClick={() => irPara(proximo.id)}>✓ Terminei {amb.name} · ir para {proximo.name}</button>
                  : <button className="primary" onClick={() => irPara('')}>✓ Terminei {amb.name} · ir para outro ambiente</button>}
              </div>
            </section>
          )
        })()}

        {/* Observações: o que funcionários, agentes ou gestores relataram na visita */}
        <section className="panel observacoes">
          <div className="grupo-topo">
            <h2 className="passo">{e('💬 ')}Observações gerais da visita <small>{observacoes.filter((o) => !o.room).length}</small></h2>
            <button className="primary" onClick={() => novaObs()}>＋ Observação geral</button><Ajuda chave="observacao" />
          </div>
          <p className="dica">Opcional. Registre outras demandas e situações da escola, relatadas pela direção, professores ou funcionários. Crie quantas quiser e remova quando não precisar mais.</p>
          {listaObs(observacoes.filter((o) => !o.room), 'Observação geral')}
        </section>

        <div className="barra-final no-print">
          <button className="barra-onde" onClick={() => irPara(abertoAmb)}>{ic('pin', 16)}{atual ? <>{e('📍 ')}Você está em <b>{atual.name}</b></> : <>{e('📍 ')}Escolha o ambiente acima</>}</button>
          {atual ? botaoFoto({ roomId: atual.id }, <>{ic('camera', 16)}{e('📷 ')}Foto</>) : <button disabled>{ic('camera', 16)}{e('📷 ')}Foto</button>}
          <button disabled={!pendente} onClick={salvar}>Salvar</button>
          <button className="primary" onClick={concluir}>{nova ? ic('check', 16) : '✓ '}Terminar<span className="so-pc"> vistoria</span></button>
        </div>
      </fieldset>
    </div>
  )
}
