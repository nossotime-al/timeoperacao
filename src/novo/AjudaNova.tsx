import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { AJUDA, type ChaveAjuda, type TextoAjuda } from './ajudaNova'
import { tocar } from './linha'

/*
 * O "?" das explicações, como no Nosso Time (Modelo A, dono 07/12), levado ao Time em Campo (dono 11/12):
 * toque abre um balão ao lado do "?" (no celular, embaixo ou em cima); toque fora, Esc, rolar a tela ou "Entendi" fecha.
 * Acima do de lá:
 *  - a pele segue a linha do aparelho (Aurora vidro claro, Cockpit painel escuro, Marca cor do cliente com o dourado);
 *  - um "?" pode explicar uma fileira inteira de botões (título, frase e um item por botão), sem pôr um "?" em cada um;
 *  - um balão aberto de cada vez; área de toque de 44 px com o desenho pequeno; vibração curta ao abrir;
 *  - teclado e leitor de tela: abre com Enter ou Espaço, o foco vai para "Entendi" e volta ao "?" ao fechar;
 *    Esc fecha só o balão, não a folha que está atrás dele.
 * É um span com papel de botão: pode ficar dentro de títulos e rótulos sem acionar o que está em volta.
 */
const ABRIU = 'nv-aj-abriu'
type Pos = { left: number; top: number; seta: number; lado: 'baixo' | 'cima' | 'dir' | 'esq' }

export function Ajuda({ chave, className = '' }: { chave: ChaveAjuda; className?: string }) {
  const a: TextoAjuda = AJUDA[chave]
  const id = useId()
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState<Pos | null>(null)
  const btn = useRef<HTMLSpanElement>(null)
  const bal = useRef<HTMLDivElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  const peloTeclado = useRef(false)

  const abrir = (teclado: boolean) => {
    peloTeclado.current = teclado
    setPos(null)
    if (!aberto) { tocar(); dispatchEvent(new CustomEvent(ABRIU, { detail: id })) }
    setAberto(!aberto)
  }
  const fechar = (devolver = false) => {
    setAberto(false)
    if (devolver || bal.current?.contains(document.activeElement)) btn.current?.focus({ preventScroll: true })
  }

  // onde o balão cabe: ao lado no tablet e no computador; no celular, embaixo do "?" (ou em cima, se não couber)
  useLayoutEffect(() => {
    if (!aberto || !btn.current || !bal.current) return
    // offsetWidth/Height: o tamanho real, sem a escala da animação de entrada
    const r = btn.current.getBoundingClientRect(), b = { width: bal.current.offsetWidth, height: bal.current.offsetHeight }
    const W = document.documentElement.clientWidth, H = innerHeight, m = 12, g = 12
    let left: number, top: number, lado: Pos['lado']
    if (W >= 700 && r.right + g + b.width <= W - m) { lado = 'dir'; left = r.right + g; top = r.top + r.height / 2 - 30 }
    else if (W >= 700 && r.left - g - b.width >= m) { lado = 'esq'; left = r.left - g - b.width; top = r.top + r.height / 2 - 30 }
    else {
      lado = 'baixo'
      left = Math.min(Math.max(m, r.left + r.width / 2 - b.width / 2), W - b.width - m)
      top = r.bottom + g
      if (top + b.height > H - m && r.top - g - b.height >= m) { lado = 'cima'; top = r.top - g - b.height }
    }
    top = Math.min(Math.max(m, top), Math.max(m, H - b.height - m))
    const meio = lado === 'baixo' || lado === 'cima' ? r.left + r.width / 2 - left : r.top + r.height / 2 - top
    setPos({ left, top, lado, seta: Math.min(Math.max(18, meio), (lado === 'baixo' || lado === 'cima' ? b.width : b.height) - 18) })
  }, [aberto])

  useEffect(() => {
    if (!aberto) return
    if (peloTeclado.current) ok.current?.focus({ preventScroll: true })
    const fora = (e: PointerEvent) => { const el = e.target as Node; if (!bal.current?.contains(el) && !btn.current?.contains(el)) fechar() }
    // Esc na captura: fecha o balão e não deixa a folha de trás fechar junto
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); fechar(true) } }
    const rolou = (e: Event) => { if (!bal.current?.contains(e.target as Node)) fechar() }
    const outro = (e: Event) => { if ((e as CustomEvent).detail !== id) setAberto(false) }
    const sai = () => fechar()
    addEventListener('pointerdown', fora, true); addEventListener('keydown', esc, true); addEventListener('scroll', rolou, true)
    addEventListener('resize', sai); addEventListener(ABRIU, outro)
    return () => {
      removeEventListener('pointerdown', fora, true); removeEventListener('keydown', esc, true); removeEventListener('scroll', rolou, true)
      removeEventListener('resize', sai); removeEventListener(ABRIU, outro)
    }
  }, [aberto])

  if (!a) return null
  const rotulo = a.t ? `O que é ${a.t.toLowerCase()}?` : 'O que é isto?'
  return (
    <>
      <span ref={btn} role="button" tabIndex={0} className={'nv-aj ' + className + (aberto ? ' on' : '')} aria-label={rotulo}
        aria-haspopup="dialog" aria-expanded={aberto} aria-controls={aberto ? id : undefined}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); abrir(e.detail === 0) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); abrir(true) } }}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.6 7.4a2.5 2.5 0 0 1 4.85.85c0 1.66-2.45 2.1-2.45 3.55" /><circle cx="10" cy="14.6" r=".95" /></svg>
      </span>
      {aberto && createPortal(
        <div ref={bal} id={id} className={'nv-aj-balao ' + (pos?.lado ?? 'baixo') + (a.itens ? ' lista' : '')} role="dialog" aria-label={a.t ?? 'Explicação'}
          style={pos ? ({ left: pos.left, top: pos.top, '--seta': pos.seta + 'px' } as CSSProperties) : { left: 0, top: 0, visibility: 'hidden' }}
          onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          {a.t && <b className="nv-aj-t">{a.t}</b>}
          <p>{a.p}</p>
          {a.itens && (
            <dl className="nv-aj-itens">
              {a.itens.map(([n, d]) => <div key={n}><dt>{n}</dt><dd>{d}</dd></div>)}
            </dl>
          )}
          <button ref={ok} type="button" className="nv-aj-ok" onClick={() => fechar(true)}>Entendi</button>
        </div>,
        document.body,
      )}
    </>
  )
}

/** Texto com o "?" colado na última palavra: se o título quebrar de linha, o "?" desce junto e nunca fica sozinho. */
export function ComAjuda({ texto, chave }: { texto: string; chave: ChaveAjuda }) {
  const i = texto.trimEnd().lastIndexOf(' ')
  return <>{i > 0 ? texto.slice(0, i + 1) : ''}<span className="nv-aj-cola">{i > 0 ? texto.slice(i + 1) : texto}<Ajuda chave={chave} /></span></>
}
