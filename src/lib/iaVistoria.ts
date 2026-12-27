import { ref as refArq, uploadBytes } from 'firebase/storage'
import { enderecoSemChave } from './anexoSeguro' // dono 27/12: anexo sem chave, aberto só pelo servidor
import { auth, caminho, DEMO, ORGAO, storage } from './firebase'
import { midiaDemo } from './armazenamento'
import { baixarFoto } from './drive'
import { fotosDoAmbiente, type Fala, type Situacao, type Vistoria } from './modelo'

/*
 * B3-02 (dono 07/12): a IA (Gemini, função "ia" do servidor, tipo "vistoria") dá a nota de cada ambiente
 * só quando o vistoriador aperta "Gerar relatório". Rascunho nunca gasta crédito. O gasto respeita o limite
 * do cliente no Time ADM. A nota do time é a que vale (o vistoriador não troca).
 */
const URL_IA = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/ia'
const FOTOS_POR_AMBIENTE = 4
const FOTOS_NO_TOTAL = 40

/** Guarda o áudio no aparelho e manda para a nuvem (pasta da inspeção). Devolve o endereço na nuvem, se subiu. */
export async function guardarAudioNaNuvem(vid: string, roomId: string, fala: Fala, blob: Blob): Promise<string | null> {
  await midiaDemo(fala.id, blob)
  if (DEMO) return null
  try {
    const ext = blob.type.includes('mp4') ? 'm4a' : 'webm'
    const r = refArq(storage, caminho('inspecoes', vid, roomId, `audio-${fala.id}.${ext}`))
    await uploadBytes(r, blob, { contentType: blob.type.split(';')[0] || 'audio/webm' })
    return enderecoSemChave(r.fullPath)
  } catch { return null }
}

/** Endereço para ouvir o áudio: do aparelho, ou da nuvem. */
export async function enderecoAudio(f: Fala): Promise<string | null> {
  const b = await midiaDemo(f.id).catch(() => undefined)
  return b ? URL.createObjectURL(b) : f.url ?? null
}

/** Foto pequena (768 px, JPEG) em base64: o suficiente para a IA ver, sem pesar no pedido. */
async function fotoPequena(b: Blob): Promise<string | null> {
  try {
    const img = await createImageBitmap(b)
    const k = Math.min(1, 768 / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.7).split(',')[1] ?? null
  } catch { return null }
}
const base64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = erro; r.readAsDataURL(b) })

/** Áudio da fala: do aparelho ou da nuvem (até 3 MB). */
async function audioDaFala(f: Fala): Promise<Blob | null> {
  const b = (await midiaDemo(f.id).catch(() => undefined)) ?? (f.url ? await fetch(f.url).then((r) => r.blob()).catch(() => undefined) : undefined)
  return b && b.size < 3 * 1024 * 1024 ? b : null
}

export type NotaIA = { id: string; situacao: Situacao; descricao: string; categoria_problema?: string }

/** Pede à IA as notas da vistoria (já salva no servidor). Manda as fotos e, quando a fala não virou texto, o áudio. */
export async function avaliarComIA(v: Vistoria, progresso: (t: string) => void): Promise<{ notas: NotaIA[]; modelo?: string; transcricoes: { fala: string; texto: string }[] }> {
  const midias: { room: string; tipo: 'foto' | 'audio'; mime: string; b64: string; fala?: string }[] = []
  let total = 0
  for (const amb of v.rooms) {
    progresso(`Preparando ${amb.name}…`)
    for (const m of fotosDoAmbiente(v, amb.id).slice(0, FOTOS_POR_AMBIENTE)) {
      if (total >= FOTOS_NO_TOTAL) break
      const b = (await midiaDemo(m.id).catch(() => undefined)) ?? (m.drive ? await baixarFoto(m.drive) : null)
      const b64 = b ? await fotoPequena(b) : null
      if (b64) { midias.push({ room: amb.id, tipo: 'foto', mime: 'image/jpeg', b64 }); total++ }
    }
    // a fala que não virou texto neste aparelho vai como áudio (até 2 MB cada)
    for (const f of (amb.falas ?? []).filter((x) => x.tipo === 'audio' && !x.texto.trim())) {
      const b = await audioDaFala(f)
      if (b) midias.push({ room: amb.id, tipo: 'audio', fala: f.id, mime: (b.type || 'audio/mp4').split(';')[0], b64: await base64(b) })
    }
  }
  for (const o of v.observacoes ?? []) {
    for (const f of (o.falas ?? []).filter((x) => !x.texto.trim())) {
      const b = await audioDaFala(f)
      if (b) midias.push({ room: o.id, tipo: 'audio', fala: f.id, mime: (b.type || 'audio/mp4').split(';')[0], b64: await base64(b) })
    }
  }
  progresso('Ouvindo os áudios e avaliando os ambientes…')
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Entre de novo no app.')
  const r = await fetch(URL_IA, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'vistoria', org: ORGAO, id: v.id, midias }) })
  const j = (await r.json().catch(() => ({}))) as { erro?: string; notas?: NotaIA[]; modelo?: string; transcricoes?: { fala: string; texto: string }[] }
  if (!r.ok || !j.notas) throw new Error(j.erro || 'Não foi possível gerar a nota agora. A vistoria continua salva; tente de novo em instantes.')
  return { notas: j.notas, modelo: j.modelo, transcricoes: j.transcricoes ?? [] }
}
