import { useEffect, useState } from 'react'

/** Aparências do app; a escolha fica guardada neste aparelho.
 *  O dono pediu (29/11): o modelo anterior (vindo do Vistoria Saúde, com a lista de escolas no Início) é o 4º e fica como PADRÃO. */
export const TEMAS = [
  { id: 'classico', nome: 'Clássico', desc: 'O modelo anterior, com a lista de escolas no Início (padrão)' },
  { id: 'institucional', nome: 'Institucional', desc: 'Claro, azul-marinho, linhas finas, Mesa de trabalho' },
  { id: 'grafite', nome: 'Grafite', desc: 'Escuro neutro, Mesa de trabalho' },
  { id: 'papel', nome: 'Papel e tinta', desc: 'Marfim, títulos com serifa, Mesa de trabalho' },
] as const
type Tema = (typeof TEMAS)[number]['id']

// dono 08/12: "tire telas diferentes": as telas são as mesmas para todos; só a COR muda com o estilo
// (3 estilos aprovados). Os temas antigos (Institucional, Grafite, Papel) saíram.
function lerTema(): Tema { return 'classico' }
export function aplicarTema(t: Tema = lerTema()) {
  document.documentElement.dataset.tema = t
  const x = ESTILOS.find((y) => y.n === lerEstilo()) ?? ESTILOS[0]
  document.documentElement.dataset.estilo = x.visual
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', x.cor[0])
  dispatchEvent(new Event('tema-mudou'))
  if (!document.getElementById('fontes-premium')) {
    const l = document.createElement('link'); l.id = 'fontes-premium'; l.rel = 'stylesheet'
    l.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap'
    document.head.appendChild(l)
  }
}

export function Aparencia() {
  const [aberto, setAberto] = useState(false)
  const [tema, setTema] = useState<Tema>(lerTema)
  useEffect(() => { aplicarTema(tema); try { localStorage.setItem('tema', tema) } catch { /* sem armazenamento */ } }, [tema])
  return (
    <div className="aparencia no-print">
      <button className="quiet" aria-expanded={aberto} aria-label="Aparência" title="Aparência" onClick={() => setAberto(!aberto)}>🎨</button>
      {aberto && (
        <div className="aparencia-menu" role="menu">
          <strong>Aparência</strong>
          {TEMAS.map((t) => (
            <button key={t.id} role="menuitemradio" aria-checked={tema === t.id} className={tema === t.id ? 'ativo' : ''} onClick={() => { setTema(t.id); setAberto(false) }}>
              <span className={'amostra amostra-' + t.id} aria-hidden="true" /> <span><b>{t.nome}</b><small>{t.desc}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Dono 08/12: 3 estilos aprovados. A entrada e TODAS as telas de dentro mudam de cor juntas
 *  (html[data-estilo] = V, E ou N; cores em src/estilos.css). As telas são as mesmas nos 3. */
export const ESTILOS = [
  { n: 1, nome: 'Azul e violeta', desc: 'Degradês fortes, cartões coloridos lado a lado', tema: 'classico', visual: 'V', cor: ['#3b3fe0', '#8b2fd6'] },
  { n: 2, nome: 'Esmeralda e laranja', desc: 'Verde vivo, cartões largos e botão laranja', tema: 'classico', visual: 'E', cor: ['#059669', '#f97316'] },
  { n: 3, nome: 'Noite e dourado', desc: 'Escuro e elegante, anel de progresso dourado (padrão)', tema: 'classico', visual: 'N', cor: ['#0b1220', '#e9c46a'] },
] as const
export type Estilo = (typeof ESTILOS)[number]['n']
const CHAVE_ESTILO = 'estilo-v2'

/** Estilo guardado neste aparelho; padrão = 3 (Noite e dourado, o primeiro aprovado). */
export function lerEstilo(): Estilo {
  try { const e = Number(localStorage.getItem(CHAVE_ESTILO)); return ESTILOS.some((x) => x.n === e) ? (e as Estilo) : 3 } catch { return 3 }
}
/** As telas A a D antigas saíram: as telas são as mesmas em todos os estilos. */
export const modeloDoEstilo = (_e?: Estilo) => '' as '' | 'A' | 'B' | 'C' | 'D'
export function useModeloEstilo() { return modeloDoEstilo() }
/** Letra do visual do estilo atual (V, E ou N), segue a troca na hora. */
export function useVisual() {
  const [v, setV] = useState(() => document.documentElement.dataset.estilo || 'N')
  useEffect(() => { const f = () => setV(document.documentElement.dataset.estilo || 'N'); addEventListener('tema-mudou', f); return () => removeEventListener('tema-mudou', f) }, [])
  return v
}
export function usarEstilo(e: Estilo) {
  const x = ESTILOS.find((y) => y.n === e)!
  try { localStorage.setItem(CHAVE_ESTILO, String(e)); localStorage.setItem('tema', x.tema) } catch { /* sem armazenamento */ }
  aplicarTema(x.tema)
}

/** Lista dos estilos para usar dentro do menu ☰. */
export function AparenciaLista({ aoEscolher }: { aoEscolher?: () => void }) {
  const [e, setE] = useState<Estilo>(lerEstilo)
  const escolher = (n: Estilo) => { setE(n); usarEstilo(n); aoEscolher?.() }
  return (
    <div className="aparencia-menu embutido" role="group" aria-label="Estilo do app">
      {ESTILOS.map((x) => (
        <button key={x.n} role="menuitemradio" aria-checked={e === x.n} className={e === x.n ? 'ativo' : ''} onClick={() => escolher(x.n)}>
          <span className="amostra-estilo" aria-hidden="true" style={{ background: `linear-gradient(135deg, ${x.cor[0]} 50%, ${x.cor[1]} 50%)` }} />
          <span><b>Estilo {x.n} · {x.nome}</b><small>{x.desc}</small></span>
        </button>
      ))}
    </div>
  )
}

/** O modelo Clássico usa as telas anteriores (Início com a lista de escolas); os outros 3 usam a Mesa de trabalho. */
export const ehClassico = () => (document.documentElement.dataset.tema || lerTema()) === 'classico'
export function useClassico() {
  const [c, setC] = useState(ehClassico)
  useEffect(() => { const f = () => setC(ehClassico()); addEventListener('tema-mudou', f); return () => removeEventListener('tema-mudou', f) }, [])
  return c
}
