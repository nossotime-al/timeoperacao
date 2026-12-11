import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { NovoApp } from './NovoApp'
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
import './fabnova.css'
import './relatorio.css'
import './painel.css'

// Rascunho do novo layout: só o CSS novo entra aqui, para nada do visual de hoje vazar nem mudar.
createRoot(document.getElementById('root')!).render(<StrictMode><NovoApp /></StrictMode>)
