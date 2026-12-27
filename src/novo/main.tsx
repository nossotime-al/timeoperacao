// primeiro de tudo: aba aberta pelo Time ADM como outra pessoa (login e escolhas só desta aba)
import '../lib/espelhoAba'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { NovoApp } from './NovoApp'
import { registrarAplicativo } from '../lib/pwa'
import { vigiarAtualizacoes } from '../lib/atualizar'
import { auth, db, ORGAO } from '../lib/firebase'
import { entregarArquivo } from '../lib/entregarArquivo'
import { ligarAnexoSeguro } from '../lib/anexoSeguro'
import { ligarSentinela } from '../lib/sentinela'
import { sairPorInatividade } from '../lib/inatividade'
import { entrarComPasse } from '../lib/passe'
import { Protecao } from '../Protecao'
import { montarFaixaEspelho } from './FaixaEspelho'
import { ligarTermo } from '../termo/ligar'
import { CamadaChamada } from '../chamada/Chamada'
import '../chamada/chamada.css'
import './novo.css'
import './vistoria.css'
import './coleta.css'
import './aurora.css'
import './cockpit.css'
import './marca.css'
import './pasta.css'
import './paineln.css'
import './colecn.css'
import './notarel.css'
import './comparacao.css'
import './fabnova.css'
import './relatorio.css'
import './painel.css'
import './ajnovo.css'
import './atualizar.css'
import './agrupar.css'
import './ajudanova.css'
import './mesa.css'
import './clicavel.css'
import './notificacao.css'
import './tema.css'

// O Time em Campo nos três modelos (Aurora, Cockpit e Marca). Só o CSS novo entra aqui.
// Mesma proteção do app de antes: sentinela de erros, entrada pelo passe do Nosso Time, saída por inatividade e atualização sozinha.
// dono 27/12: anexo só abre para quem pode ver (o servidor confere o crachá antes de entregar)
ligarAnexoSeguro(async () => { await auth.authStateReady(); return auth.currentUser ? auth.currentUser.getIdToken() : null }, { baixar: (b, nome) => entregarArquivo(b, nome) })
ligarSentinela({ app: 'OP', db, auth, org: () => ORGAO })
// dono 27/12: antes de o aparelho pedir câmera, microfone, localização, notificações ou a tela, o app explica para que serve
ligarTermo()
registrarAplicativo()
void entrarComPasse()
// enquanto uma coleta está aberta (body data-ocupado), não sai nem recarrega sozinho
const ocupado = () => document.body.dataset.ocupado === 'sim'
sairPorInatividade(auth, 8, false, ocupado)
vigiarAtualizacoes(ocupado)
createRoot(document.getElementById('root')!).render(<StrictMode><Protecao><NovoApp /><CamadaChamada /></Protecao></StrictMode>)
montarFaixaEspelho()
