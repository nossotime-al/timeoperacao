import { Ajuda } from './Ajuda'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Unidade, Vistoria } from './lib/modelo'
import { ouvirChamados, type Chamado } from './lib/chamados'
import { DEMO } from './lib/firebase'
import { Prontuario } from './Prontuario'

/*
 * Mapa de calor (aprovado pelo dono com 3 modelos; cada pessoa escolhe o seu, padrão A):
 *  A · Mapa da cidade (manchas no mapa, posição pelo GPS das fotos)
 *  B · Mapa das regiões (um bloco por região, do verde ao vermelho)
 *  C · Grade de calor (regiões × tipo de problema)
 * Tocar em qualquer mancha, bloco ou quadrado abre a lista das escolas por trás dele.
 */
export type ModeloMapa = 'A' | 'B' | 'C'
const MODELOS: { id: ModeloMapa; t: string }[] = [{ id: 'A', t: '🗺️ Cidade' }, { id: 'B', t: '🧱 Regiões' }, { id: 'C', t: '▦ Grade' }]
const CHAVE = 'op-modelo-mapa'
const lerModelo = (): ModeloMapa => { try { const v = localStorage.getItem(CHAVE); return v === 'B' || v === 'C' ? v : 'A' } catch { return 'A' } }

type Fonte = 'chamados' | 'inspecoes'
type PorEscola = { u: Unidade; n: number; cats: Map<string, number>; lat?: number; lng?: number; vistoria?: string }
const DIA = 86400e3

function cor(t: number) { return t <= 0 ? '#e5ebf1' : t < 0.25 ? '#4fe3a1' : t < 0.5 ? '#f3d27a' : t < 0.75 ? '#f59e42' : '#ef4444' }

export function MapaCalor({ unidades, vistorias, distrito, abrirRelatorio }: { unidades: Unidade[]; vistorias: Vistoria[]; distrito: string; abrirRelatorio: (id: string) => void }) {
  const [modelo, setModelo] = useState<ModeloMapa>(lerModelo)
  const [fonte, setFonte] = useState<Fonte>('chamados')
  const [dias, setDias] = useState<30 | 90 | 0>(90)
  const [chamados, setChamados] = useState<Chamado[]>([])
  const [ver, setVer] = useState<{ titulo: string; lista: PorEscola[] } | null>(null)
  // radar de campo: o prontuário da escola abre ao lado da lista, sem sair do mapa
  const [pront, setPront] = useState<Unidade | null>(null)
  useEffect(() => (DEMO ? undefined : ouvirChamados(setChamados)), [])
  const trocar = (m: ModeloMapa) => { setModelo(m); try { localStorage.setItem(CHAVE, m) } catch { /* */ } }

  const dados = useMemo(() => {
    const desde = dias ? Date.now() - dias * DIA : 0
    const mapa = new Map<number, PorEscola>()
    const pega = (u: Unidade) => { let x = mapa.get(u.id); if (!x) { x = { u, n: 0, cats: new Map() }; mapa.set(u.id, x) } return x }
    const geo = new Map<number, { la: number; ln: number; k: number }>()
    const ponto = (id: number, lat?: number, lng?: number) => { if (lat == null || lng == null || !isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return; const g = geo.get(id) ?? { la: 0, ln: 0, k: 0 }; g.la += lat; g.ln += lng; g.k++; geo.set(id, g) }
    const us = new Map(unidades.map((u) => [u.id, u]))
    // posição da escola: média do GPS das fotos (inspeções e chamados), de qualquer época
    for (const v of vistorias) for (const f of v.photos ?? []) ponto(v.unit_id, f.lat, f.lng)
    for (const c of chamados) { ponto(c.unidade_id, c.foto_antes?.lat, c.foto_antes?.lng); ponto(c.unidade_id, c.foto_depois?.lat, c.foto_depois?.lng) }
    if (fonte === 'chamados') {
      for (const c of chamados) {
        const u = us.get(c.unidade_id); if (!u || c.status === 'cancelado' || c.aberto_em < desde) continue
        if (distrito && u.district !== distrito) continue
        const x = pega(u); const peso = 1 + Object.keys(c.reincidencias ?? {}).length
        x.n += peso; x.cats.set(c.categoria_problema || 'Outros', (x.cats.get(c.categoria_problema || 'Outros') ?? 0) + peso)
      }
    } else {
      const ultima = new Map<number, Vistoria>()
      for (const v of vistorias) if (v.status === 'completed' && (!desde || new Date(v.inspected_on).getTime() >= desde)) { const a = ultima.get(v.unit_id); if (!a || v.inspected_on > a.inspected_on) ultima.set(v.unit_id, v) }
      for (const v of ultima.values()) {
        const u = us.get(v.unit_id); if (!u || (distrito && u.district !== distrito)) continue
        for (const r of v.rooms) {
          const peso = r.situacao === 'Péssimo' ? 2 : r.situacao === 'Regular' ? 1 : 0
          if (!peso) continue
          const x = pega(u); x.vistoria = v.id; x.n += peso
          const cat = r.categoria_problema || r.name
          x.cats.set(cat, (x.cats.get(cat) ?? 0) + peso)
        }
      }
    }
    const escolas = [...mapa.values()].filter((x) => x.n > 0).map((x) => { const g = geo.get(x.u.id); return g ? { ...x, lat: g.la / g.k, lng: g.ln / g.k } : x }).sort((a, b) => b.n - a.n)
    const regioes = [...new Set(unidades.filter((u) => !distrito || u.district === distrito).map((u) => u.district || 'Sem região'))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
    const porRegiao = new Map(regioes.map((r) => [r, escolas.filter((e) => (e.u.district || 'Sem região') === r)]))
    const totalCat = new Map<string, number>()
    for (const e of escolas) for (const [c, n] of e.cats) totalCat.set(c, (totalCat.get(c) ?? 0) + n)
    const cats = [...totalCat].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c)
    return { escolas, regioes, porRegiao, cats }
  }, [unidades, vistorias, chamados, fonte, dias, distrito])

  const somaReg = (r: string) => (dados.porRegiao.get(r) ?? []).reduce((s, e) => s + e.n, 0)
  const maxReg = Math.max(1, ...dados.regioes.map(somaReg))
  const rotulo = fonte === 'chamados' ? 'chamados' : 'problemas'

  return (
    <section className="panel mapa-calor">
      <div className="mc-cab">
        <h2>🔥 Mapa de calor<Ajuda chave="mapa" /></h2>
        <div className="chips" role="group" aria-label="Modelo">{MODELOS.map((m) => <button key={m.id} className={'chip' + (modelo === m.id ? ' ativo' : '')} aria-pressed={modelo === m.id} onClick={() => trocar(m.id)}>{m.t}</button>)}</div>
      </div>
      <div className="chips" role="group" aria-label="O que mostrar">
        <button className={'chip' + (fonte === 'chamados' ? ' ativo' : '')} onClick={() => setFonte('chamados')}>🛠️ Chamados</button>
        <button className={'chip' + (fonte === 'inspecoes' ? ' ativo' : '')} onClick={() => setFonte('inspecoes')}>📝 Inspeções</button>
        {([30, 90, 0] as const).map((d) => <button key={d} className={'chip' + (dias === d ? ' ativo' : '')} onClick={() => setDias(d)}>{d ? `${d} dias` : 'Tudo'}</button>)}
      </div>
      {!dados.escolas.length && <p className="dica">Nada neste recorte ainda. O mapa se monta sozinho com os {rotulo} das escolas.</p>}

      <div className="mc-corpo">
        <div className="mc-vis">
          {modelo === 'A' && <MapaCidade escolas={dados.escolas} abrir={(e) => setVer({ titulo: e.u.name, lista: [e] })} />}
          {modelo === 'B' && (
            <div className="mc-blocos">
              {dados.regioes.map((r) => { const n = somaReg(r); const l = dados.porRegiao.get(r) ?? []; return (
                <button key={r} className="mc-bloco" style={{ background: cor(n / maxReg) }} onClick={() => setVer({ titulo: r, lista: l })}>
                  <b>{r}</b><span>{n}</span><small>{rotulo} · {l.length} {l.length === 1 ? 'escola' : 'escolas'}</small>
                </button>) })}
            </div>
          )}
          {modelo === 'C' && (
            <div className="mc-grade-rola">
              <table className="mc-grade">
                <thead><tr><th />{dados.cats.map((c) => <th key={c} title={c}>{c}</th>)}</tr></thead>
                <tbody>{dados.regioes.map((r) => {
                  const l = dados.porRegiao.get(r) ?? []
                  const maxC = Math.max(1, ...dados.regioes.flatMap((rr) => dados.cats.map((c) => (dados.porRegiao.get(rr) ?? []).reduce((s, e) => s + (e.cats.get(c) ?? 0), 0))))
                  return <tr key={r}><th>{r}</th>{dados.cats.map((c) => { const n = l.reduce((s, e) => s + (e.cats.get(c) ?? 0), 0); return (
                    <td key={c}><button style={{ background: cor(n / maxC) }} disabled={!n} onClick={() => setVer({ titulo: `${r} · ${c}`, lista: l.filter((e) => e.cats.get(c)) })}>{n || ''}</button></td>) })}</tr>
                })}</tbody>
              </table>
            </div>
          )}
          <div className="mc-leg">poucos <i style={{ background: '#4fe3a1' }} /><i style={{ background: '#f3d27a' }} /><i style={{ background: '#f59e42' }} /><i style={{ background: '#ef4444' }} /> muitos</div>
        </div>
        <aside className="mc-lado">
          <h3>{ver ? ver.titulo : 'Escolas com mais ' + rotulo}</h3>
          {ver && <button className="quiet" onClick={() => setVer(null)}>← ver todas</button>}
          {(ver ? ver.lista : dados.escolas.slice(0, 12)).map((e) => (
            <div key={e.u.id} className="mc-linha-par">
              <button className="mc-linha" onClick={() => (fonte === 'inspecoes' && e.vistoria ? abrirRelatorio(e.vistoria) : (location.hash = 'chamados'))}>
                <span><b>{e.u.name}</b><small>{e.u.district} · {[...e.cats].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c, n]) => `${c} (${n})`).join(', ')}</small></span>
                <i style={{ color: cor(e.n / Math.max(1, dados.escolas[0]?.n ?? 1)) === '#e5ebf1' ? undefined : cor(e.n / Math.max(1, dados.escolas[0]?.n ?? 1)) }}>{e.n}</i>
              </button>
              <button className="quiet mc-pront" onClick={() => setPront(pront?.id === e.u.id ? null : e.u)}>{pront?.id === e.u.id ? 'Fechar' : 'Prontuário'}</button>
            </div>
          ))}
          {pront && <div className="mc-pront-caixa"><Prontuario unidade={pront} vistorias={vistorias} chamados={chamados} /></div>}
        </aside>
      </div>
    </section>
  )
}

/** Modelo A: mapa de verdade (OpenStreetMap) com manchas de calor; o mapa só carrega quando é aberto. */
function MapaCidade({ escolas, abrir }: { escolas: PorEscola[]; abrir: (e: PorEscola) => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const comGps = escolas.filter((e) => e.lat != null)
  useEffect(() => {
    let vivo = true
    let mapa: import('leaflet').Map | null = null
    void Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([L]) => {
      if (!vivo || !caixa.current) return
      mapa = L.map(caixa.current, { zoomControl: true, attributionControl: true }).setView([-9.6498, -35.7089], 12)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa)
      mapa.createPane('calor'); const p = mapa.getPane('calor')!; p.style.filter = 'blur(10px)'; p.style.zIndex = '410'; p.style.pointerEvents = 'none'
      const max = Math.max(1, ...comGps.map((e) => e.n))
      const pts: [number, number][] = []
      for (const e of comGps) {
        const t = e.n / max, ll: [number, number] = [e.lat!, e.lng!]
        pts.push(ll)
        L.circleMarker(ll, { pane: 'calor', radius: 18 + t * 34, stroke: false, fillColor: cor(t), fillOpacity: 0.55 }).addTo(mapa)
        L.circleMarker(ll, { radius: 9, color: '#0a2540', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(mapa)
          .bindTooltip(`${e.u.name}: ${e.n}`).on('click', () => abrir(e))
      }
      if (pts.length > 1) mapa.fitBounds(pts, { padding: [30, 30], maxZoom: 15 })
      else if (pts.length === 1) mapa.setView(pts[0], 15)
    })
    return () => { vivo = false; mapa?.remove() }
  }, [comGps.map((e) => `${e.u.id}:${e.n}`).join(',')])
  return (
    <>
      <div ref={caixa} className="mc-mapa" role="application" aria-label="Mapa de calor da cidade" />
      {escolas.length > comGps.length && <p className="dica">{escolas.length - comGps.length} {escolas.length - comGps.length === 1 ? 'escola ainda não tem' : 'escolas ainda não têm'} localização (vem do GPS das fotos). Veja na lista ao lado ou no modelo "Regiões".</p>}
    </>
  )
}
