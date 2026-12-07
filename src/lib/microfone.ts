/*
 * Um só microfone aberto enquanto a pessoa está na vistoria (dono 07/12): o Chrome mostra o aviso
 * "Acesso permitido ao microfone" a cada novo pedido. Pedimos uma vez e reaproveitamos; o microfone
 * só é solto depois de 5 minutos sem gravar ou quando a pessoa sai da página.
 */
let fluxo: MediaStream | null = null
let soltar: ReturnType<typeof setTimeout> | undefined
const vivo = (m: MediaStream | null) => !!m && m.getAudioTracks().some((t) => t.readyState === 'live')
export async function pegarFluxo(): Promise<MediaStream> {
  clearTimeout(soltar)
  if (vivo(fluxo)) return fluxo!
  fluxo = await navigator.mediaDevices.getUserMedia({ audio: true })
  return fluxo
}
export function soltarAgora() { clearTimeout(soltar); fluxo?.getTracks().forEach((t) => t.stop()); fluxo = null }
export function soltarDepois() { clearTimeout(soltar); soltar = setTimeout(soltarAgora, 5 * 60 * 1000) }
if (typeof window !== 'undefined') window.addEventListener('pagehide', soltarAgora)

