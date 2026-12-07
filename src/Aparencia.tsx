import { useEffect, useState } from 'react'
import { guardarModeloResolucao, lerModeloResolucao, MODELOS_RESOLUCAO } from './Resolucao'
import { guardarModeloInicio, guardarModeloVistoria, lerModeloInicio, lerModeloVistoria, MODELOS_INICIO, type ModeloInicio } from './InicioModelos'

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

/** Lista das aparências para usar dentro do menu ☰. */
export function AparenciaLista({ aoEscolher }: { aoEscolher?: () => void }) {
  const [tema, setTema] = useState<Tema>(lerTema)
  const escolher = (t: Tema) => { setTema(t); aplicarTema(t); try { localStorage.setItem('tema', t) } catch { /* sem armazenamento */ } aoEscolher?.() }
  return (
    <div className="aparencia-menu embutido" role="group" aria-label="Aparência">
      {TEMAS.map((t) => (
        <button key={t.id} role="menuitemradio" aria-checked={tema === t.id} className={tema === t.id ? 'ativo' : ''} onClick={() => escolher(t.id)}>
          <span className={'amostra amostra-' + t.id} aria-hidden="true" /> <span><b>{t.nome}</b><small>{t.desc}</small></span>
        </button>
      ))}
      <ModeloTelaLista titulo="Tela inicial" ler={lerModeloInicio} guardar={guardarModeloInicio} />
      <ModeloTelaLista titulo="Tela da vistoria" ler={lerModeloVistoria} guardar={guardarModeloVistoria} />
      <ModeloResolucaoLista />
    </div>
  )
}

/** Tela inicial e tela da vistoria do Time em Campo: padrão + 4 modelos aprovados em 07/12. */
function ModeloTelaLista({ titulo, ler, guardar }: { titulo: string; ler: () => ModeloInicio; guardar: (m: ModeloInicio) => void }) {
  const [m, setM] = useState(ler)
  return (
    <>
      <strong className="aparencia-sub">{titulo}</strong>
      {MODELOS_INICIO.map((x) => (
        <button key={x.id || 'padrao'} role="menuitemradio" aria-checked={m === x.id} className={m === x.id ? 'ativo' : ''} onClick={() => { setM(x.id); guardar(x.id) }}>
          <span className="amostra-letra" aria-hidden="true">{x.id || '•'}</span> <span><b>{x.nome}</b><small>{x.desc}</small></span>
        </button>
      ))}
    </>
  )
}

/** Painel de Resolução: os 3 modelos aprovados (A padrão). */
function ModeloResolucaoLista() {
  const [m, setM] = useState(lerModeloResolucao)
  return (
    <>
      <strong className="aparencia-sub">Painel de Resolução</strong>
      {MODELOS_RESOLUCAO.map((x) => (
        <button key={x.id} role="menuitemradio" aria-checked={m === x.id} className={m === x.id ? 'ativo' : ''} onClick={() => { setM(x.id); guardarModeloResolucao(x.id) }}>
          <span className="amostra-letra" aria-hidden="true">{x.id}</span> <span><b>{x.nome}</b><small>{x.desc}</small></span>
        </button>
      ))}
    </>
  )
}

/** O modelo Clássico usa as telas anteriores (Início com a lista de escolas); os outros 3 usam a Mesa de trabalho. */
export const ehClassico = () => (document.documentElement.dataset.tema || lerTema()) === 'classico'
export function useClassico() {
  const [c, setC] = useState(ehClassico)
  useEffect(() => { const f = () => setC(ehClassico()); addEventListener('tema-mudou', f); return () => removeEventListener('tema-mudou', f) }, [])
  return c
}
