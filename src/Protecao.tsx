import { Component, type ReactNode } from 'react'
import { relatar } from './lib/sentinela'

/* Proteção do app inteiro (11/12, igual à do Nosso Time):
   1) se uma publicação nova trocou os arquivos com o app aberto, recarrega sozinho (uma vez);
   2) se a tela quebrar, tenta desenhar de novo sozinha, em silêncio (a pessoa nem percebe);
   3) só se quebrar de novo mostra o aviso com o botão Recarregar. Todo erro vai para a sentinela. */
const CHAVE = 'app-recarregou'
addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  try { if (sessionStorage.getItem(CHAVE)) return; sessionStorage.setItem(CHAVE, '1') } catch { /* sem armazenamento */ }
  location.reload()
})
setTimeout(() => { try { sessionStorage.removeItem(CHAVE) } catch { /* */ } }, 15000)

let ultimaTentativa = 0
export class Protecao extends Component<{ children: ReactNode }, { erro: string | null; aviso: boolean }> {
  state = { erro: null as string | null, aviso: false }
  static getDerivedStateFromError(e: unknown) { return { erro: e instanceof Error ? e.message : String(e) } }
  componentDidCatch(e: unknown) {
    relatar('tela', e)
    // 1ª quebra em 10 s: tenta de novo sozinha; se quebrar de novo logo depois, mostra o aviso
    if (Date.now() - ultimaTentativa > 10000) { ultimaTentativa = Date.now(); setTimeout(() => this.setState({ erro: null }), 250) }
    else this.setState({ aviso: true })
  }
  componentDidMount() { addEventListener('hashchange', this.limpar); addEventListener('popstate', this.limpar) }
  componentWillUnmount() { removeEventListener('hashchange', this.limpar); removeEventListener('popstate', this.limpar) }
  limpar = () => { if (this.state.erro) this.setState({ erro: null, aviso: false }) }
  render() {
    if (!this.state.erro) return this.props.children
    if (!this.state.aviso) return null // tentando de novo, em silêncio
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'Inter,system-ui,sans-serif', background: '#061630', color: '#E8EEF8', textAlign: 'center' }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>A tela não abriu direito</h1>
          <p style={{ color: '#A8B8D0', margin: '0 0 18px' }}>Toque em Recarregar. O erro já foi avisado ao suporte.</p>
          <button onClick={() => location.reload()} style={{ minHeight: 48, padding: '0 28px', borderRadius: 14, border: 0, background: '#4FB3F2', color: '#061630', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>Recarregar</button>
        </div>
      </div>
    )
  }
}
