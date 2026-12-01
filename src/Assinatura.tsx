import { useEffect, useRef, useState } from 'react'

/** Assinatura na tela do celular: o responsável desenha com o dedo ou o mouse. Sem IA, sem envio externo. */
export function Assinatura({ nomeInicial = '', salvar }: { nomeInicial?: string; salvar: (a: { nome: string; png: string; em: string }) => void }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const [nome, setNome] = useState(nomeInicial)
  const [temTraco, setTemTraco] = useState(false)
  const desenhando = useRef(false)

  useEffect(() => {
    const c = tela.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (ctx) { ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.strokeStyle = '#0A2540' }
  }, [])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = tela.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * tela.current!.width, y: ((e.clientY - r.top) / r.height) * tela.current!.height }
  }
  const ini = (e: React.PointerEvent<HTMLCanvasElement>) => {
    desenhando.current = true
    tela.current?.setPointerCapture(e.pointerId)
    const p = pos(e); const ctx = tela.current?.getContext('2d'); ctx?.beginPath(); ctx?.moveTo(p.x, p.y)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!desenhando.current) return
    const p = pos(e); const ctx = tela.current?.getContext('2d'); ctx?.lineTo(p.x, p.y); ctx?.stroke()
    setTemTraco(true)
  }
  const fim = () => { desenhando.current = false }
  const limpar = () => {
    const c = tela.current; if (!c) return
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height); setTemTraco(false)
  }
  const confirmar = () => {
    if (!temTraco || !nome.trim() || !tela.current) return
    salvar({ nome: nome.trim(), png: tela.current.toDataURL('image/png'), em: new Date().toISOString() })
  }

  return (
    <section className="assinatura">
      <h3>Assinatura do responsável pela unidade</h3>
      <label>Nome e matrícula<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Maria Silva, mat. 123" /></label>
      <canvas ref={tela} width={600} height={220} className="assinatura-tela"
        onPointerDown={ini} onPointerMove={move} onPointerUp={fim} onPointerLeave={fim} onPointerCancel={fim} />
      <div className="linha-botoes">
        <button type="button" onClick={limpar}>Limpar</button>
        <button type="button" className="primario" disabled={!temTraco || !nome.trim()} onClick={confirmar}>Salvar assinatura</button>
      </div>
    </section>
  )
}

/** Opcional por vistoria: o relatório sai com ou sem assinatura. Só aparece o campo quando o inspetor pede. */
export function ColetarAssinatura({ salvar }: { salvar: (a: { nome: string; png: string; em: string }) => void }) {
  const [aberto, setAberto] = useState(false)
  if (!aberto) return <div className="no-print linha-botoes"><button type="button" onClick={() => setAberto(true)}>✍️ Coletar assinatura</button></div>
  return (
    <div className="no-print">
      <Assinatura salvar={(a) => { salvar(a); setAberto(false) }} />
      <div className="linha-botoes"><button type="button" onClick={() => setAberto(false)}>Cancelar</button></div>
    </div>
  )
}
