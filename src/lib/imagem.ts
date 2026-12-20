import { borrarRostos } from './rostos'
import { lerExif } from './exif'
import { enderecoDe } from './geo'
/** Diminui fotos grandes antes de enviar: sobe mais rápido no 4G e ocupa menos espaço (máx. 1600 px, JPEG). */
export async function reduzirImagem(arq: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(arq.type) || arq.size < 600_000) return arq
  try {
    const img = await createImageBitmap(arq)
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * escala)
    c.height = Math.round(img.height * escala)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
    if (!blob || blob.size >= arq.size) return arq
    return new File([blob], arq.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch { return arq }
}

/** Localização do aparelho, uma vez por foto (até 8 s). Sem permissão ou sem sinal: segue sem. */
export function localizacao(): Promise<{ lat: number; lng: number } | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null)
  return new Promise((ok) => {
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 })
  })
}

/**
 * Carimbo fotográfico (Manual v17.1): data, hora, unidade e geolocalização desenhados na própria foto
 * com <canvas>, antes de guardar ou enviar. Também reduz a foto (máx. 1600 px, JPEG).
 */
export async function carimbar(arq: File, unidade: string, ambiente: string, onde: { lat: number; lng: number } | null, quando = new Date()): Promise<File> {
  return (await carimbarComDados(arq, unidade, ambiente, onde, quando)).arq
}

/**
 * Dono 07/12: TODA foto leva o carimbo (data, hora, GPS), inclusive a anexada da galeria.
 * Foto da galeria (arquivo com mais de 2 min): usa a data e o GPS do EXIF da própria foto; sem EXIF, usa o momento
 * de anexar. Nos dois casos o carimbo diz "da galeria", para não enganar.
 */
export async function carimbarComDados(arq: File, unidade: string, ambiente: string, ondeAgora: { lat: number; lng: number } | null, agora = new Date()):
  Promise<{ arq: File; onde: { lat: number; lng: number } | null; quando: Date; galeria: boolean; endereco: string | null }> {
  const galeria = !!arq.lastModified && agora.getTime() - arq.lastModified > 2 * 60 * 1000
  const ex = galeria ? await lerExif(arq) : {}
  const quando = ex.data ?? agora
  const onde = ex.gps ?? ondeAgora
  const extra = galeria ? `Foto da galeria · anexada em ${agora.toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${ex.gps ? '' : ' (GPS do momento de anexar)'}` : ''
  const endereco = await enderecoDe(onde)
  return { arq: await desenharCarimbo(arq, unidade, ambiente, onde, quando, extra, endereco), onde, quando, galeria, endereco }
}

async function desenharCarimbo(arq: File, unidade: string, ambiente: string, onde: { lat: number; lng: number } | null, quando: Date, extra: string, endereco: string | null): Promise<File> {
  try {
    const img = await createImageBitmap(arq)
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * escala)
    c.height = Math.round(img.height * escala)
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0, c.width, c.height)
    // sugestão 35 (dono 20/12): rostos borrados aqui, antes do carimbo e antes de guardar ou enviar
    await borrarRostos(c)
    const data = quando.toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const linhas = [
      `${data} · ${ambiente}`,
      ...(endereco ? [`Local: ${endereco}`] : []),
      onde ? `GPS ${onde.lat.toFixed(5)}, ${onde.lng.toFixed(5)}` : 'GPS indisponível',
      ...(unidade ? [`Unidade: ${unidade}`] : []),
      ...(extra ? [extra] : []),
    ]
    const fonte = Math.max(14, Math.round(c.width / 42))
    g.font = `600 ${fonte}px system-ui, sans-serif`
    const alt = fonte * 1.35
    const larg = Math.min(c.width, Math.max(...linhas.map((l) => g.measureText(l).width)) + fonte * 1.2)
    const y0 = c.height - alt * linhas.length - fonte * 0.6
    g.fillStyle = 'rgba(0,0,0,0.6)'
    g.fillRect(0, y0, larg, c.height - y0)
    g.fillStyle = '#fff'
    g.textBaseline = 'top'
    linhas.forEach((l, i) => g.fillText(l, fonte * 0.6, y0 + fonte * 0.3 + i * alt, c.width - fonte * 1.2))
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
    if (!blob) return arq
    return new File([blob], arq.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch { return reduzirImagem(arq) }
}
