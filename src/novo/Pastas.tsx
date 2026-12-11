import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Ic } from './icones'
import { tocar } from './linha'
import { useEsc } from './movimento'
import { curtoDe, haQuanto, type Operacao, type Pasta } from './operacao'

/*
 * Aba Pastas da linha 3 (etapa 6). O Hoje mostra as pastas em blocos pequenos; aqui fica o diretório completo:
 * busca, três ordens (o que precisa de você primeiro, conformidade, A a Z), a nota de cada pasta em anel,
 * a barra boa / regular / péssima e a última vistoria. Tocar entra na pasta, nas abas Nova vistoria e Ranking; ao sair da pasta, volta para cá.
 */
type Ordem = 'precisa' | 'conf' | 'az'
const ORDENS: [Ordem, string][] = [['precisa', 'Precisa de você'], ['conf', 'Conformidade'], ['az', 'A a Z']]
const pct = (p: Pasta) => (p.vistorias ? Math.round((p.bom / p.vistorias) * 100) : 0)
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function Pastas({ op, entrar, sair }: { op: Operacao; entrar: (p: Pasta) => void; sair: () => void }) {
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('precisa')
  useEffect(() => {
    // ao voltar de dentro de uma pasta, a entrada desta tela já está no histórico
    try { if ((history.state as { nv?: string } | null)?.nv !== 'pastas') history.pushState({ nv: 'pastas' }, '') } catch { /* sem histórico */ }
    const f = () => sair()
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [])
  const voltar = () => { tocar(); try { history.back() } catch { sair() } }
  useEsc(voltar)
  const entrando = useRef(false)
  const abrir = (p: Pasta) => { if (entrando.current) return; entrando.current = true; tocar(); entrar(p) }

  const lista = useMemo(() => {
    const q = sem(busca.trim())
    const l = op.pastas.filter((p) => !q || sem(`${p.sigla} ${p.nome} ${p.tipos}`).includes(q))
    const comp: Record<Ordem, (a: Pasta, z: Pasta) => number> = {
      precisa: (a, z) => z.pessimo - a.pessimo || z.regular - a.regular || pct(a) - pct(z) || a.sigla.localeCompare(z.sigla),
      conf: (a, z) => pct(z) - pct(a) || z.vistorias - a.vistorias,
      az: (a, z) => a.sigla.localeCompare(z.sigla),
    }
    return [...l].sort(comp[ordem])
  }, [op.pastas, busca, ordem])
  const criticas = op.pastas.filter((p) => p.pessimo > 0).length
  const locais = op.pastas.reduce((s, p) => s + p.locais, 0)

  return (
    <div className="nv-ps">
      <header className="nv-ps-cab">
        <div className="nv-ps-a">
          <button type="button" className="nv-c3-redondo toque" onClick={voltar} aria-label="Voltar para Hoje"><Ic n="voltar" /></button>
          <small>{op.pastas.length} {op.pastas.length === 1 ? 'pasta' : 'pastas'} · {locais} locais</small>
        </div>
        <h1>Pastas</h1>
        <p>{criticas ? <><b>{criticas}</b> {criticas === 1 ? 'pasta tem' : 'pastas têm'} local péssimo agora</> : 'Nenhuma pasta com local péssimo agora'}</p>
      </header>
      <div className="nv-ps-corpo">
        <label className="nv-p-busca nv-ps-busca">
          <Ic n="busca" t={18} />
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Sigla, secretaria ou tipo de local" aria-label="Buscar pasta" enterKeyHint="search" />
          {busca && <button type="button" className="toque" aria-label="Limpar busca" onClick={() => { tocar(); setBusca('') }}><Ic n="fechar" t={16} /></button>}
        </label>
        <div className="nv-ps-ordem" role="radiogroup" aria-label="Ordem">
          {ORDENS.map(([id, t]) => (
            <button key={id} type="button" role="radio" aria-checked={ordem === id} className={'nv-p-chip toque' + (ordem === id ? ' on' : '')} onClick={() => { tocar(); setOrdem(id) }}>{t}</button>
          ))}
        </div>
        {lista.length === 0 && <p className="nv-vazio">Nenhuma pasta com “{busca}”.</p>}
        <ol className="nv-ps-lista">
          {lista.map((p, i) => {
            const c = pct(p), tot = p.vistorias || 1
            return (
              <li key={p.orgao} style={{ '--c': p.cor, animationDelay: `${i * 35}ms` } as CSSProperties}>
                <button type="button" className="nv-ps-item toque" onClick={() => abrir(p)} aria-label={`Entrar em ${p.sigla}, ${curtoDe(p.nome)}: ${p.vistorias ? c + '% conformes' : 'sem vistorias'}${p.pessimo ? `, ${p.pessimo} péssima` + (p.pessimo > 1 ? 's' : '') : ''}`}>
                  <span className="nv-ps-ic" aria-hidden="true"><Ic n={p.icone} t={22} /></span>
                  <span className="nv-cresce">
                    <span className="nv-ps-t"><b>{p.sigla}</b>{p.pessimo > 0 && <em>{p.pessimo} péssima{p.pessimo > 1 ? 's' : ''}</em>}</span>
                    <small className="nv-ps-nome">{curtoDe(p.nome)}</small>
                    <span className="nv-ps-barra" aria-hidden="true">
                      {p.vistorias ? <><i className="b" style={{ flex: p.bom / tot }} /><i className="r" style={{ flex: p.regular / tot }} /><i className="p" style={{ flex: p.pessimo / tot }} /></> : <i className="z" />}
                    </span>
                    <small>{p.locais} locais · {p.vistorias} {p.vistorias === 1 ? 'vistoria' : 'vistorias'}{p.ultima ? ` · última ${haQuanto(p.ultima)}` : ''}</small>
                  </span>
                  <Anel pct={c} vazio={!p.vistorias} />
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
function Anel({ pct: v, vazio }: { pct: number; vazio: boolean }) {
  const r = 20, c = 2 * Math.PI * r
  const cor = vazio ? 'var(--line)' : v >= 75 ? '#12b76a' : v >= 50 ? '#f79009' : '#f04438'
  return (
    <svg className="nv-ps-anel" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="5" />
      {!vazio && <circle cx="26" cy="26" r={r} fill="none" stroke={cor} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} transform="rotate(-90 26 26)" className="nv-ps-arco" />}
      <text x="26" y="30" textAnchor="middle" fontSize="12.5" fontWeight="750" fill="currentColor">{vazio ? '·' : `${v}%`}</text>
    </svg>
  )
}
