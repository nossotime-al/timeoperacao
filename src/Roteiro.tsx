import { Ajuda } from './Ajuda'
import { useState } from 'react'
import type { Unidade } from './lib/modelo'

/** Uma parada do roteiro do dia. Fica neste aparelho (localStorage), por enquanto. */
export type Parada = { unit_id: number; tipo: 'agendada' | 'surpresa'; previsto: string; chegada?: number; saida?: number }

const chaveDia = () => 'roteiro-' + new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
const lerDia = (): Parada[] => { try { return JSON.parse(localStorage.getItem(chaveDia()) || '[]') } catch { return [] } }
const gravarDia = (l: Parada[]) => { try { localStorage.setItem(chaveDia(), JSON.stringify(l)) } catch { /* */ } }
const hora = (t?: number) => (t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' }) : '—')

/** Roteiro de visitas do dia: ordem das escolas, horário previsto, chegada e saída marcadas à mão. */
export function Roteiro({ unidades }: { unidades: Unidade[] }) {
  const [paradas, setParadas] = useState<Parada[]>(lerDia)
  const [escola, setEscola] = useState('')
  const [tipo, setTipo] = useState<'agendada' | 'surpresa'>('agendada')
  const [previsto, setPrevisto] = useState('08:00')
  const nome = (id: number) => unidades.find((u) => u.id === id)?.name ?? 'Escola'
  const mudar = (l: Parada[]) => { setParadas(l); gravarDia(l) }
  const mover = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= paradas.length) return; const l = [...paradas]; [l[i], l[j]] = [l[j], l[i]]; mudar(l) }
  const atualizar = (i: number, campos: Partial<Parada>) => mudar(paradas.map((p, k) => (k === i ? { ...p, ...campos } : p)))

  return (
    <section className="roteiro">
      <h2>Roteiro de hoje<Ajuda chave="roteiro" /></h2>
      <p className="dica">Ordem das escolas e horários previstos. Chegada e saída são marcadas por você, neste aparelho.</p>
      <ol className="roteiro-lista">
        {paradas.length === 0 && <li>Nenhuma escola no roteiro ainda.</li>}
        {paradas.map((p, i) => (
          <li key={p.unit_id + '-' + i} className={p.tipo}>
            <strong>{i + 1}. {nome(p.unit_id)}</strong>
            <small>{p.previsto} previsto · {p.tipo === 'agendada' ? 'agendada' : 'surpresa'}</small>
            <small>Chegada {hora(p.chegada)} · Saída {hora(p.saida)}</small>
            <div className="linha-botoes">
              <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
              <button type="button" onClick={() => mover(i, 1)} disabled={i === paradas.length - 1} aria-label="Descer">↓</button>
              {!p.chegada && <button type="button" onClick={() => atualizar(i, { chegada: Date.now() })}>Marcar chegada</button>}
              {p.chegada && !p.saida && <button type="button" onClick={() => atualizar(i, { saida: Date.now() })}>Marcar saída</button>}
              <button type="button" onClick={() => mudar(paradas.filter((_, k) => k !== i))}>Remover</button>
            </div>
          </li>
        ))}
      </ol>
      <div className="campos-col">
        <label>Escola
          <select value={escola} onChange={(e) => setEscola(e.target.value)}>
            <option value="">Escolha uma escola</option>
            {unidades.filter((u) => !u.arquivada).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label>Tipo de visita
          <select value={tipo} onChange={(e) => setTipo(e.target.value as 'agendada' | 'surpresa')}>
            <option value="agendada">Agendada</option>
            <option value="surpresa">Surpresa</option>
          </select>
        </label>
        <label>Horário previsto<input type="time" value={previsto} onChange={(e) => setPrevisto(e.target.value)} /></label>
        <button type="button" className="primario" disabled={!escola} onClick={() => { mudar([...paradas, { unit_id: Number(escola), tipo, previsto }]); setEscola('') }}>Adicionar ao roteiro</button>
      </div>
    </section>
  )
}
