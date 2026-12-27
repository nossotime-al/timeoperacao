import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { registrarAplicativo } from './lib/pwa'
import { aplicarTema } from './Aparencia'
import { vigiarAtualizacoes } from './lib/atualizar'
import { enviandoAgora } from './lib/drive'
import { fotosSoNaMemoria } from './lib/armazenamento'
import { auth, db, ORGAO } from './lib/firebase'
import { entregarArquivo } from './lib/entregarArquivo'
import { ligarAnexoSeguro } from './lib/anexoSeguro'
import { ligarSentinela } from './lib/sentinela'
import { Protecao } from './Protecao'
import { sairPorInatividade } from './lib/inatividade'
import { entrarComPasse } from './lib/passe'
import './estilo.css'
import './visual.css'
import './premium.css'
import './operacao.css'
import './foco.css'
import './insp-nova.css'
import './estilos.css'

// dono 27/12: anexo só abre para quem pode ver (o servidor confere o crachá antes de entregar)
ligarAnexoSeguro(async () => { await auth.authStateReady(); return auth.currentUser ? auth.currentUser.getIdToken() : null }, { baixar: (b, nome) => entregarArquivo(b, nome) })
ligarSentinela({ app: 'OP', db, auth, org: () => ORGAO })
registrarAplicativo()
aplicarTema()
void entrarComPasse()
sairPorInatividade(auth, 8, false, () => document.querySelector('[data-pendente="sim"]') !== null || enviandoAgora() || fotosSoNaMemoria())
// só recarrega sozinho se não houver vistoria com alteração ainda não salva
vigiarAtualizacoes(() => document.querySelector('[data-pendente="sim"]') !== null || enviandoAgora() || fotosSoNaMemoria() || document.body.dataset.ocupado === 'sim')
createRoot(document.getElementById('root')!).render(<StrictMode><Protecao><App /></Protecao></StrictMode>)
