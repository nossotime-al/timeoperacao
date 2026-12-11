import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { onAuthStateChanged } from 'firebase/auth'
import { Entrada } from './Entrada'
import { aplicarTema } from './Aparencia'
import { auth, db, ORGAO } from './lib/firebase'
import { ligarSentinela } from './lib/sentinela'
import { Protecao } from './Protecao'
import './estilo.css'
import './visual.css'
import './premium.css'
import './operacao.css'
import './foco.css'
import './estilos.css'

/*
 * Criar a conta pelo link de convite (ou o primeiro acesso do dono): a mesma tela e as mesmas regras de antes.
 * Ao terminar, abre o Time em Campo (index.html) já com a pessoa dentro. Sem convite no endereço, vai direto para o app.
 */
const q = new URLSearchParams(location.search)
const temConvite = q.has('convite')
if (!temConvite && !q.has('primeiro-acesso')) location.replace('./')

ligarSentinela({ app: 'OP', db, auth, org: () => ORGAO })
aplicarTema()
const abrirApp = () => location.replace('./')

function Convite() {
  const [sessao, setSessao] = useState<boolean | null>(null)
  useEffect(() => onAuthStateChanged(auth, (u) => setSessao(Boolean(u))), [])
  if (sessao === null) return null
  // no convite a tela fica aberta até a conta ficar pronta, mesmo que a entrada aconteça no meio do caminho
  return (
    <div className="shell">
      <div className="layout"><main><Entrada sessao={temConvite ? false : sessao} perfil={null} aoMudar={abrirApp} /></main></div>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><Protecao><Convite /></Protecao></StrictMode>)
