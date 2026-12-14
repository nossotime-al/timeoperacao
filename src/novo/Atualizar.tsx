import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './atualizar-anim.css'
import { Ic } from './icones'
import { tocar } from './linha'
import { haVersaoNova } from '../lib/atualizar'
import { DEMO } from '../lib/firebase'

/*
 * Botão de atualizar (dono, 11/12: "Faltou um botão de atualizar a página no Time em Campo").
 * Fica no topo do Início e do Painel, nos três modelos, com a mesma pele do botão ao lado (rascunhos ou pasta).
 * O que ele faz, nesta ordem:
 *   1. sem internet: não mexe em nada e avisa que o que a pessoa fez está salvo no celular;
 *   2. saiu versão nova do app: abre a versão nova (só fora da coleta, que nunca é recarregada);
 *   3. senão: lê de novo vistorias, rascunhos e números da tela, sem recarregar a página (nada se perde).
 * Se a leitura falhar, a tela fica como estava. Estados: parado, girando, feito (vira um ✓), sem internet e erro.
 */
type Estado = 'parado' | 'girando' | 'feito' | 'sem-rede' | 'erro'
type Props = { pele: string; recarregar: () => Promise<void> }

const MINIMO = 1500 // a animação do tema aparece inteira, mesmo quando a leitura é instantânea
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function BotaoAtualizar({ pele, recarregar }: Props) {
  const [estado, setEstado] = useState<Estado>('parado')
  const [balao, setBalao] = useState('')
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  // o balão e o ✓ somem sozinhos
  useEffect(() => {
    if (estado === 'parado' || estado === 'girando') return
    const t = setTimeout(() => { if (vivo.current) { setEstado('parado'); setBalao('') } }, estado === 'feito' ? 1900 : 3600)
    return () => clearTimeout(t)
  }, [estado, balao])

  async function atualizar() {
    if (estado === 'girando') return
    tocar()
    if (!navigator.onLine) { setEstado('sem-rede'); setBalao('Sem internet. O que você fez está salvo no celular.'); return }
    setEstado('girando'); setBalao('')
    const inicio = performance.now()
    try {
      const ocupado = document.body.dataset.ocupado === 'sim'
      if (!DEMO && !ocupado && (await haVersaoNova())) { setBalao('Abrindo a versão nova do app…'); location.reload(); return }
      await recarregar()
      const falta = MINIMO - (performance.now() - inicio)
      if (falta > 0) await espera(falta)
      if (!vivo.current) return
      setEstado('feito'); setBalao(`Atualizado às ${hora()}`)
    } catch {
      if (!vivo.current) return
      setEstado(navigator.onLine ? 'erro' : 'sem-rede')
      setBalao(navigator.onLine ? 'Não deu para atualizar agora. A tela continua como estava.' : 'Sem internet. O que você fez está salvo no celular.')
    }
  }

  // dono 14/12: cada tema tem a sua animação na tela inteira (Claro = onda azul, Cockpit = varredura, Marca = selo dourado)
  const tema = pele.startsWith('ck') ? 'ck' : pele.startsWith('mc') ? 'mc' : 'au'
  const animando = estado === 'girando' || estado === 'feito'
  const rotulo = estado === 'girando' ? 'Atualizando' : 'Atualizar os dados da tela'
  return (
    <span className="nv-atu" data-estado={estado}>
      <button type="button" className={pele + ' toque nv-atu-bt'} aria-label={rotulo} aria-busy={estado === 'girando'} title="Atualizar" onClick={() => void atualizar()}>
        <span className="nv-atu-ic" aria-hidden="true">
          {estado === 'feito' ? <Ic n="ok" t={20} w={2.4} /> : estado === 'sem-rede' ? <Ic n="semRede" t={20} w={2} /> : <Ic n="atualizar" t={20} w={2} />}
        </span>
      </button>
      {balao && estado !== 'feito' && <span className="nv-atu-balao" aria-hidden="true">{balao}</span>}
      {animando && createPortal(<AnimacaoAtualizar tema={tema} estado={estado} texto={balao} />, document.body)}
      <span className="nv-oculto" role="status" aria-live="polite">{balao}</span>
    </span>
  )
}

/** Camada da animação por cima da tela toda (não pega toque). Girando: o efeito do tema. Feito: o aviso do tema. */
function AnimacaoAtualizar({ tema, estado, texto }: { tema: 'au' | 'ck' | 'mc'; estado: Estado; texto: string }) {
  const feito = estado === 'feito'
  const hora = texto.replace('Atualizado às ', '')
  const visto = <svg viewBox="0 0 24 24" aria-hidden="true"><path className="aa-visto" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  return (
    <div className={`aa aa-${tema} ${feito ? 'aa-feito' : 'aa-lendo'}`} aria-hidden="true">
      {tema === 'au' && (<>
        <i className="aa-barra" /><i className="aa-luz" />
        <div className="aa-aviso" key={feito ? 'f' : 'l'}><b>{feito ? visto : <i className="aa-roda" />}</b><span><strong>{feito ? 'Tudo atualizado' : 'Atualizando'}</strong><small>{feito ? `às ${hora}` : 'buscando dados novos'}</small></span></div>
      </>)}
      {tema === 'ck' && (<>
        <i className="aa-grade" /><i className="aa-scan" /><i className="aa-borda" />
        <div className="aa-aviso" key={feito ? 'f' : 'l'}><em /><span>{feito ? 'SINCRONIZADO' : 'LENDO DADOS'}</span><small>{feito ? hora : <i className="aa-pontos"><i /><i /><i /></i>}</small></div>
      </>)}
      {tema === 'mc' && (<>
        <i className="aa-brilho" />
        <div className="aa-selo">
          <svg viewBox="0 0 100 100"><circle className="aa-trilho" cx="50" cy="50" r="44" /><circle className="aa-anel" cx="50" cy="50" r="44" /></svg>
          <b>{feito ? visto : null}</b>
        </div>
        <div className="aa-aviso" key={feito ? 'f' : 'l'}><strong>{feito ? 'Tudo em dia' : 'Atualizando'}</strong><small>{feito ? `atualizado às ${hora}` : 'buscando os dados mais novos'}</small></div>
      </>)}
    </div>
  )
}
