import { useEffect, useState } from 'react'
import { get, ref, serverTimestamp, set } from 'firebase/database'
import { auth, db } from '../lib/firebase'
import { emEspelho } from '../lib/espelho'
import { sair } from '../lib/armazenamento'
import { exigirAceite, instalarPermissoes, ligarRotaDoTermo } from './termo-app'

/** O termo no Time em Campo: aviso antes de cada permissão, o endereço #termo e o aceite depois do login (cópia de nossotime/src/termo). */
const banco = {
  ler: async (c: string) => (await get(ref(db, c))).val() as unknown,
  gravar: (c: string, d: Record<string, unknown>) => set(ref(db, c), { ...d, em: serverTimestamp() }),
}
const uid = () => auth.currentUser?.uid ?? null
export function ligarTermo() {
  instalarPermissoes({ app: 'timeemcampo', uid, espelho: emEspelho, gravar: banco.gravar })
  ligarRotaDoTermo('timeemcampo', uid, banco)
}
/** true quando a pessoa já aceitou a versão atual (ou não precisa: Entrar como e modo de exemplo). Enquanto false, o app não abre. */
export function useAceiteDoTermo(u?: string): boolean {
  const [ok, setOk] = useState<string | null>(null)
  useEffect(() => {
    if (!u) return
    let vivo = true
    void exigirAceite({ ...banco, app: 'timeemcampo', uid: u, espelho: emEspelho(), sair: () => { void sair() } }).then(() => { if (vivo) setOk(u) })
    return () => { vivo = false }
  }, [u])
  return Boolean(u) && ok === u
}
