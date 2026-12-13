import { onDisconnect, ref, serverTimestamp, set, update } from 'firebase/database'
import { ORGAO, db } from './firebase'
import { emEspelho } from './espelho'

/*
 * Presença: o Time ADM (dono) vê quem está com o app aberto agora e quando a pessoa foi vista por último.
 * Grava só { online, visto_em } em orgaos/{orgao}/presenca/{uid}. Nada de localização ou conteúdo.
 */
export function ligarPresenca(uid: string): () => void {
  if (emEspelho()) return () => undefined // entrada do dono como outra pessoa: ela não aparece online por isso
  const r = ref(db, `orgaos/${ORGAO}/presenca/${uid}`)
  const marcar = (online: boolean) => set(r, { online, visto_em: serverTimestamp() }).catch(() => undefined)
  void onDisconnect(r).update({ online: false, visto_em: serverTimestamp() }).catch(() => undefined)
  void marcar(true)
  const vis = () => void marcar(document.visibilityState === 'visible')
  document.addEventListener('visibilitychange', vis)
  const t = setInterval(() => { if (document.visibilityState === 'visible') void update(r, { online: true, visto_em: serverTimestamp() }).catch(() => undefined) }, 120e3)
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); void marcar(false) }
}
