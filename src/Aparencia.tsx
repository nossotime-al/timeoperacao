import { useEffect, useState } from 'react'
import { guardarModeloResolucao, lerModeloResolucao, MODELOS_RESOLUCAO } from './Resolucao'

/** Aparências do app; a escolha fica guardada neste aparelho. */
export const TEMAS = [
  { id: 'noite', nome: 'Noite premium', desc: 'Escuro e elegante, igual à Sala de Comando (padrão)' },
  { id: 'cartao', nome: 'Cartão premium', desc: 'Claro, com cartão azul em destaque' },
  { id: 'briefing', nome: 'Briefing', desc: 'Marfim e dourado, letras de revista' },
  { id: 'padrao', nome: 'Institucional', desc: 'Azul da Prefeitura, menu lateral escuro' },
  { id: 'moderno', nome: 'Moderno', desc: 'Claro e arejado, cartões com sombra suave' },
  { id: 'sol', nome: 'Sol forte', desc: 'Alto contraste e letras maiores, para usar na rua' },
] as const
type Tema = (typeof TEMAS)[number]['id']

function lerTema(): Tema {
  try { return (localStorage.getItem('tema') as Tema) || 'noite' } catch { return 'noite' }
}
export function aplicarTema(t: Tema = lerTema()) {
  document.documentElement.dataset.tema = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'noite' ? '#061630' : t === 'cartao' ? '#F3F6FB' : t === 'briefing' ? '#FBFAF7' : '#103656')
  if (['noite', 'cartao', 'briefing'].includes(t) && !document.getElementById('fontes-premium')) {
    const l = document.createElement('link'); l.id = 'fontes-premium'; l.rel = 'stylesheet'
    l.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700&display=swap'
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
      <ModeloResolucaoLista />
    </div>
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
