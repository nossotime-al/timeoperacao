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

function lerTema(): Tema {
  try { const t = localStorage.getItem('tema'); return TEMAS.some((x) => x.id === t) ? (t as Tema) : 'classico' } catch { return 'classico' }
}
export function aplicarTema(t: Tema = lerTema()) {
  document.documentElement.dataset.tema = t
  const m = t === 'classico' ? modeloDoEstilo() : ''
  document.documentElement.dataset.estilo = m
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'classico' ? '#103656' : t === 'grafite' ? '#111418' : t === 'papel' ? '#F7F5F0' : '#FFFFFF')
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

/** Dono 07/12: UMA lista só, numerada. Cada estilo muda o app inteiro (Início, vistoria e telas internas).
 *  1 a 4 = estilos novos (aprovados 07/12); 5 = o de hoje (padrão); 6 a 8 = os que já existiam. */
export const ESTILOS = [
  { n: 1, nome: 'Cockpit de campo', desc: 'Marinho e dourado. Anel do mês e próxima parada sugerida', tema: 'classico', modelo: 'A', cor: ['#061630', '#e8b64a'] },
  { n: 2, nome: 'Missão do dia', desc: 'Claro, azul royal e amarelo. O dia vira um roteiro', tema: 'classico', modelo: 'B', cor: ['#2a5bd7', '#ffcf5c'] },
  { n: 3, nome: 'Placar de campo', desc: 'Petróleo e turquesa. Placar e cartões das unidades', tema: 'classico', modelo: 'C', cor: ['#04232b', '#21d4d0'] },
  { n: 4, nome: 'Agenda da semana', desc: 'Noite, violeta e ciano. Semana sugerida', tema: 'classico', modelo: 'D', cor: ['#1a1240', '#7b6cff'] },
  { n: 5, nome: 'Clássico', desc: 'O de hoje: faixa azul e lista de escolas (padrão)', tema: 'classico', modelo: '', cor: ['#103656', '#ed890d'] },
  { n: 6, nome: 'Institucional', desc: 'Claro, azul-marinho, linhas finas, Mesa de trabalho', tema: 'institucional', modelo: '', cor: ['#ffffff', '#1b2a55'] },
  { n: 7, nome: 'Grafite', desc: 'Escuro neutro, Mesa de trabalho', tema: 'grafite', modelo: '', cor: ['#111418', '#e8ebf0'] },
  { n: 8, nome: 'Papel e tinta', desc: 'Marfim, títulos com serifa, Mesa de trabalho', tema: 'papel', modelo: '', cor: ['#f7f5f0', '#1f4a33'] },
] as const
export type Estilo = (typeof ESTILOS)[number]['n']

/** Estilo guardado; quem ainda não escolheu fica no que já tinha (nada se perde). */
export function lerEstilo(): Estilo {
  try {
    const e = Number(localStorage.getItem('estilo'))
    if (ESTILOS.some((x) => x.n === e)) return e as Estilo
    const t = lerTema()
    if (t !== 'classico') return t === 'institucional' ? 6 : t === 'grafite' ? 7 : 8
    const m = localStorage.getItem('inicio-modelo') ?? ''
    return m === 'A' ? 1 : m === 'B' ? 2 : m === 'C' ? 3 : m === 'D' ? 4 : 5
  } catch { return 5 }
}
/** Modelo de tela (A a D) do estilo escolhido; '' = telas de antes. */
export const modeloDoEstilo = (e: Estilo = lerEstilo()) => ESTILOS.find((x) => x.n === e)?.modelo ?? ''
export function useModeloEstilo() {
  const [m, setM] = useState(() => modeloDoEstilo())
  useEffect(() => { const f = () => setM(modeloDoEstilo()); addEventListener('tema-mudou', f); return () => removeEventListener('tema-mudou', f) }, [])
  return m
}
export function usarEstilo(e: Estilo) {
  const x = ESTILOS.find((y) => y.n === e)!
  try { localStorage.setItem('estilo', String(e)); localStorage.setItem('tema', x.tema) } catch { /* sem armazenamento */ }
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
