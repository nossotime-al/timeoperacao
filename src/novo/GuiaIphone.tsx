/*
 * Guia do iPhone (o mesmo passo a passo do Nosso Time, no tema do Time em Campo).
 * Dono 27/12: "O time em campo tbm tem que ter a opção de instalar app no Android e iOS e notificações".
 * A Apple só deixa o site mandar alertas quando ele está instalado na Tela de Início (iOS 16.4 ou mais novo)
 * e aberto pelo ícone. Fora disso, o toque em Alertas ou em Instalar mostra estes passos. Trava: scripts/travas.mjs.
 */
import type { ReactNode } from 'react'
import { ehIos, instalado } from '../lib/pwa'
export { precisaGuiaIphone } from '../GuiaIphone' // a mesma regra da tela antiga: iPhone em que os alertas ainda não existem

const ua = navigator.userAgent
const versao = (() => { const m = ua.match(/OS (\d+)_(\d+)/); return m ? Number(m[1]) + Number(m[2]) / 100 : 99 })()
/** iPhone ou iPad fora do app instalado: o Instalar mostra os passos da Apple. */
export const instalarNoIphone = () => ehIos && !instalado()

export function PassosIphone({ nome }: { nome: string }) {
  const passo1 = /CriOS/.test(ua) ? 'No Chrome, toque em Compartilhar (o quadrado com a seta ⬆️, ao lado do endereço).'
    : /FxiOS/.test(ua) ? 'No Firefox, toque no menu ☰ e depois em Compartilhar.'
    : 'No Safari, toque em Compartilhar: o quadrado com a seta ⬆️ na barra de baixo.'
  let intro: ReactNode, passos: ReactNode[] = []
  if (versao < 16.04) intro = <>Este iPhone está com o sistema antigo. Para receber alertas, atualize em <b>Ajustes › Geral › Atualização de Software</b> (precisa ser iOS 16.4 ou mais novo). Depois volte aqui.</>
  else if (instalado()) {
    intro = 'O app está instalado, mas o iPhone não liberou os alertas para ele. Isso acontece quando o ícone foi criado antes desta atualização. Para resolver:'
    passos = [
      <>Segure o dedo no ícone do app na tela do iPhone e toque em <b>Remover app</b> › <b>Apagar da Tela de Início</b>. Seus dados não se perdem.</>,
      'Abra o Safari e entre de novo no endereço do app.',
      <>Toque em Compartilhar ⬆️ › <b>“Adicionar à Tela de Início”</b> › <b>Adicionar</b>.</>,
      <>Abra pelo ícone novo e toque em <b>Alertas</b> › <b>Permitir</b>.</>,
    ]
  } else {
    intro = 'No iPhone, a Apple só deixa os alertas funcionarem com o app instalado. Leva 30 segundos:'
    passos = [
      passo1,
      <>Role a lista e toque em <b>“Adicionar à Tela de Início”</b>, depois em <b>Adicionar</b>.</>,
      <>Feche o navegador e abra o <b>{nome}</b> pelo ícone novo na tela do iPhone.</>,
      <>Entre em Ajustes e toque em <b>Alertas</b>. Quando o iPhone perguntar, toque em <b>Permitir</b>.</>,
    ]
  }
  return (
    <div className="ajn-guia">
      <p>{intro}</p>
      {passos.length > 0 && <ol>{passos.map((p, i) => <li key={i}>{p}</li>)}</ol>}
    </div>
  )
}
