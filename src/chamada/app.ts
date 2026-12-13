/** Chamada no Time em Campo: liga o núcleo ao banco. No modo demonstração (?demo) o outro lado é simulado. */
import { auth, db, DEMO, ORGAO } from '../lib/firebase'
import { mandarSuporte } from '../lib/suporte'
import { configurar, escutarToques, quandoTerminar } from './nucleo'

const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** No exemplo (?demo) e no cliente de teste do robô a chamada é simulada: ninguém recebe ligação de verdade. */
const SIMULADA = DEMO || ORGAO === 'robo-teste'

export function ligarChamadas(nome: string) {
  configurar({ db, uid: () => auth.currentUser?.uid ?? null, token: async () => (await auth.currentUser?.getIdToken()) ?? null, nome: () => nome, app: 'OP', simulado: SIMULADA })
  quandoTerminar((c, status) => {
    if (SIMULADA || !c.souQuemLigou || status !== 'perdida' || c.destino?.origem !== 'suporte') return
    void mandarSuporte(`Liguei por ${c.tipo === 'video' ? 'vídeo' : 'voz'} às ${hora()} e ninguém atendeu.`, { de_nome: nome, app: 'Time em Campo', orgao: ORGAO }).catch(() => undefined)
  })
  const fim = escutarToques()
  return () => { fim(); quandoTerminar(null) }
}
