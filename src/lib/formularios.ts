import { onValue, query, ref, limitToLast, set } from 'firebase/database'
import { ref as refArq, uploadBytes } from 'firebase/storage'
import { enderecoSemChave } from './anexoSeguro' // dono 27/12: anexo sem chave, aberto só pelo servidor
import { auth, caminho, db, limpo, no, storage } from './firebase'
import type { Entrada, ModeloFormulario, Resposta } from './formulariosCatalogo'

/* B3-04: formulários das equipes técnicas. Modelos próprios do cliente em orgaos/{org}/formularios_modelos;
 * respostas em orgaos/{org}/formularios_respostas/{form}/{id}; fotos e áudios no Storage em orgaos/{org}/formularios/. */

export function escutarModelosProprios(cb: (l: ModeloFormulario[]) => void) {
  return onValue(no('formularios_modelos'), (s) => {
    const v = (s.val() ?? {}) as Record<string, ModeloFormulario>
    cb(Object.entries(v).filter(([, f]) => f && Array.isArray(f.perguntas) && f.perguntas.length).map(([id, f]) => ({ ...f, id })))
  }, () => cb([]))
}

/** Últimas respostas do formulário (para "enviados hoje"). */
export function escutarRespostas(form: string, cb: (l: Resposta[]) => void) {
  return onValue(query(ref(db, caminho('formularios_respostas', form)), limitToLast(200)), (s) => {
    const v = (s.val() ?? {}) as Record<string, Resposta>
    cb(Object.entries(v).map(([id, r]) => ({ ...r, id })))
  }, () => cb([]))
}

async function subir(caminhoArq: string, blob: Blob) {
  const r = refArq(storage, caminhoArq)
  await uploadBytes(r, blob, { contentType: blob.type.split(';')[0] || 'application/octet-stream' })
  return { url: enderecoSemChave(r.fullPath), path: caminhoArq }
}

export async function enviarResposta(r: Omit<Resposta, 'fotos' | 'audios' | 'por' | 'entrada'>, entrada: Omit<Entrada, 'foto'> & { arq: Blob }, fotos: File[], audios: { blob: Blob; dur: number }[]) {
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo.')
  const base = caminho('formularios', r.form, r.id)
  const { arq, ...ent } = entrada
  const fotoEntrada = await subir(`${base}/entrada.jpg`, arq)
  const fs = await Promise.all(fotos.map((f, i) => subir(`${base}/foto-${i + 1}.jpg`, f)))
  const as = await Promise.all(audios.map(async (a, i) => {
    const ext = /mp4|m4a|aac/.test(a.blob.type) ? 'm4a' : /wav/.test(a.blob.type) ? 'wav' : 'webm'
    return { ...(await subir(`${base}/audio-${i + 1}.${ext}`, a.blob)), dur: Math.round(a.dur) }
  }))
  const final: Resposta = limpo({ ...r, por: u.uid, entrada: { ...ent, foto: fotoEntrada }, ...(fs.length ? { fotos: fs } : {}), ...(as.length ? { audios: as } : {}) })
  await set(no('formularios_respostas', r.form, r.id), final)
  return final
}
