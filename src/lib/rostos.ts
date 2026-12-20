/**
 * Sugestão 35 (dono 20/12): rostos borrados nas fotos, no próprio celular, antes de guardar ou enviar (LGPD: nas
 * escolas são crianças). Detector de rostos do Google (MediaPipe, BlazeFace) rodando no aparelho, sem mandar a foto
 * para fora. Os arquivos ficam no próprio site (nada de servidor de terceiros) e só baixam na primeira foto.
 *
 * Rosto pequeno ao fundo também conta: além da foto inteira, procura em janelas quadradas menores (ver pedacos),
 * porque o detector enxerga rosto de até uns 2 m na foto inteira. O borrão é mosaico suavizado sobre uma elipse com
 * folga para cabelo e queixo: não dá para desfazer, porque a foto original não é guardada.
 */
import carregador from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import binario from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import modelo from './rostos-blaze.tflite?url'
import type { FaceDetector } from '@mediapipe/tasks-vision'

export type Caixa = { x: number; y: number; w: number; h: number }
let pronto: Promise<FaceDetector | null> | null = null

/** Começa a baixar o detector (chamar ao abrir a vistoria, para a primeira foto não esperar). */
export function prepararRostos(): Promise<FaceDetector | null> {
  pronto ??= (async () => {
    try {
      const { FaceDetector } = await import('@mediapipe/tasks-vision')
      const arquivos = { wasmLoaderPath: new URL(carregador, location.href).href, wasmBinaryPath: new URL(binario, location.href).href }
      return await FaceDetector.createFromOptions(arquivos, {
        baseOptions: { modelAssetPath: new URL(modelo, location.href).href, delegate: 'CPU' },
        runningMode: 'IMAGE', minDetectionConfidence: 0.45, minSuppressionThreshold: 0.3,
      })
    } catch { pronto = null; return null }
  })()
  return pronto
}

/**
 * Pedaços onde procurar: a foto inteira e janelas quadradas de 50%, 30% e 20% do lado menor, andando meia janela
 * (o detector vê melhor rosto que ocupa boa parte do quadro; 20% acha rosto de criança a uns 5 m numa foto de 1600 px).
 */
export function pedacos(w: number, h: number): Caixa[] {
  const lista: Caixa[] = [{ x: 0, y: 0, w, h }]
  const menor = Math.min(w, h)
  for (const f of [0.5, 0.3, 0.2]) {
    const lado = Math.round(menor * f), passo = Math.round(lado / 2)
    const xs = Math.max(1, Math.ceil((w - lado) / passo) + 1), ys = Math.max(1, Math.ceil((h - lado) / passo) + 1)
    for (let i = 0; i < xs; i++) for (let j = 0; j < ys; j++) {
      const x = Math.min(i * passo, w - lado), y = Math.min(j * passo, h - lado)
      lista.push({ x, y, w: lado, h: lado })
    }
  }
  return lista
}

/** Caixa do rosto aumentada (cabelo, orelhas e queixo) e presa dentro da foto. */
export function folga(b: Caixa, w: number, h: number): Caixa {
  const x = Math.max(0, b.x - b.w * 0.25), y = Math.max(0, b.y - b.h * 0.45)
  return { x, y, w: Math.min(w, b.x + b.w * 1.25) - x, h: Math.min(h, b.y + b.h * 1.3) - y }
}

/** Acha os rostos no desenho. null = o detector não abriu neste aparelho. */
export async function acharRostos(c: HTMLCanvasElement): Promise<Caixa[] | null> {
  const det = await prepararRostos()
  if (!det) return null
  const achados: Caixa[] = []
  const tela = document.createElement('canvas')
  for (const p of pedacos(c.width, c.height)) {
    tela.width = Math.round(p.w); tela.height = Math.round(p.h)
    tela.getContext('2d')!.drawImage(c, p.x, p.y, p.w, p.h, 0, 0, tela.width, tela.height)
    for (const d of det.detect(tela).detections) {
      const b = d.boundingBox
      if (b) achados.push({ x: p.x + b.originX, y: p.y + b.originY, w: b.width, h: b.height })
    }
  }
  return achados
}

/** Borra cada rosto: mosaico suavizado numa elipse (funciona em qualquer navegador, sem depender de filtro de desenho). */
export function borrar(c: HTMLCanvasElement, caixas: Caixa[]) {
  const g = c.getContext('2d')!
  const mini = document.createElement('canvas')
  for (const r of caixas.map((b) => folga(b, c.width, c.height))) {
    if (r.w < 2 || r.h < 2) continue
    mini.width = Math.max(2, Math.round(r.w / 14)); mini.height = Math.max(2, Math.round(r.h / 14))
    const m = mini.getContext('2d')!
    m.imageSmoothingEnabled = true; m.imageSmoothingQuality = 'low'
    m.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, mini.width, mini.height)
    g.save()
    g.beginPath(); g.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2); g.clip()
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'
    g.drawImage(mini, 0, 0, mini.width, mini.height, r.x, r.y, r.w, r.h)
    g.restore()
  }
}

/** Acha e borra. Devolve quantos rostos borrou, ou null se o detector não abriu (a foto segue como antes). */
export async function borrarRostos(c: HTMLCanvasElement): Promise<number | null> {
  try {
    const caixas = await acharRostos(c)
    if (caixas) borrar(c, caixas)
    return caixas ? caixas.length : null
  } catch { return null }
}
