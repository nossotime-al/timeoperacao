// Sugestão 35: teste de verdade do borrão de rostos, no navegador (Chromium do robô), com a mesma trava de
// segurança (CSP) do site. Foto de teste: retrato oficial de domínio público, reduzido.
import { acharRostos, borrarRostos } from '../../src/lib/rostos'
import foto from './rosto.jpg?url'

const saida = document.getElementById('saida')!
const carregar = (u: string) => new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = u })
/** Variação dos pixels numa área (borrado = variação baixa). */
function variacao(c: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const d = c.getContext('2d')!.getImageData(x, y, w, h).data
  let s = 0, s2 = 0, n = 0
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; s += v; s2 += v * v; n++ }
  return s2 / n - (s / n) ** 2
}
async function rodar() {
  const img = await carregar(foto)
  const r: Record<string, unknown> = {}
  // 1) rosto de perto
  const a = document.createElement('canvas'); a.width = img.width; a.height = img.height
  a.getContext('2d')!.drawImage(img, 0, 0)
  const caixas = (await acharRostos(a)) ?? []
  const b = caixas[0]
  const antes = b ? variacao(a, b.x, b.y, b.w, b.h) : 0
  r.perto = await borrarRostos(a)
  r.perto_borrou = b ? variacao(a, b.x, b.y, b.w, b.h) < antes * 0.35 : false
  // 2) rosto pequeno ao fundo, numa foto grande (só os pedaços acham)
  const g = document.createElement('canvas'); g.width = 1600; g.height = 1200
  const gg = g.getContext('2d')!; gg.fillStyle = '#8a9'; gg.fillRect(0, 0, 1600, 1200)
  gg.drawImage(img, 1200, 820, img.width * 0.42, img.height * 0.42)
  const t0 = performance.now()
  r.longe = await borrarRostos(g)
  r.ms_1600 = Math.round(performance.now() - t0)
  // 3) foto sem ninguém
  const v = document.createElement('canvas'); v.width = 1200; v.height = 900
  const vg = v.getContext('2d')!; const gr = vg.createLinearGradient(0, 0, 1200, 900); gr.addColorStop(0, '#234'); gr.addColorStop(1, '#cba')
  vg.fillStyle = gr; vg.fillRect(0, 0, 1200, 900)
  r.vazio = await borrarRostos(v)
  saida.textContent = JSON.stringify(r)
}
rodar().catch((e) => { saida.textContent = 'ERRO ' + String(e && e.message) })
