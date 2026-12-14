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

const MINIMO = 2400 // a animação do tema aparece inteira, mesmo quando a leitura é instantânea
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

/** Contador de 0 a 100: sobe devagar até 92 enquanto lê e fecha em 100 quando termina. */
function usePorcento(feito: boolean) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (feito) { setV(100); return }
    let raf = 0; const t0 = performance.now()
    const passo = (t: number) => { const k = Math.min(1, (t - t0) / MINIMO); setV(Math.round(92 * (1 - Math.pow(1 - k, 2.2)))); if (k < 1) raf = requestAnimationFrame(passo) }
    raf = requestAnimationFrame(passo); return () => cancelAnimationFrame(raf)
  }, [feito])
  return v
}

const ETAPAS = ['Vistorias', 'Rascunhos', 'Números da rede']
const PONTOS = [28, 58, 86]

/*
 * Camada da animação por cima da tela toda (dono 14/12: "tá muito fraco"). A tela some atrás de um véu do tema,
 * um anel grande conta de 0 a 100% e as 3 coisas que o app lê ganham o visto uma por uma. No fim, a explosão do
 * tema, a camada sai e a tela volta entrando.
 *  Claro   · vidro claro, anel azul-violeta girando, ondas saindo do centro; fim com visto verde e raios.
 *  Cockpit · radar: grade, varredura girando dentro do anel, texto de terminal; fim com clarão verde e SINCRONIZADO.
 *  Marca   · cortina azul-marinho desce com o selo nt.; anel dourado enche; fim com selo dourado e a cortina sobe.
 */
function AnimacaoAtualizar({ tema, estado, texto }: { tema: 'au' | 'ck' | 'mc'; estado: Estado; texto: string }) {
  const feito = estado === 'feito'
  const pct = usePorcento(feito)
  const hora = texto.replace('Atualizado às ', '')
  useEffect(() => {
    document.body.dataset.atu = feito ? 'feito' : 'lendo'
    return () => { delete document.body.dataset.atu }
  }, [feito])
  const visto = <svg viewBox="0 0 24 24" aria-hidden="true"><path className="aa-visto" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  const titulo = feito ? (tema === 'ck' ? 'SINCRONIZADO' : tema === 'mc' ? 'Tudo em dia' : 'Tudo atualizado') : (tema === 'ck' ? 'LENDO DADOS' : 'Atualizando')
  return (
    <div className={`aa aa-${tema} ${feito ? 'aa-feito' : 'aa-lendo'}`} aria-hidden="true">
      <i className="aa-fundo" />
      {tema === 'ck' && <><i className="aa-grade" /><i className="aa-scan" /></>}
      {tema === 'mc' && <i className="aa-brilho" />}
      <div className="aa-centro">
        <div className="aa-roda">
          {tema === 'au' && <><i className="aa-onda" /><i className="aa-onda o2" /><i className="aa-onda o3" /></>}
          <svg viewBox="0 0 120 120">
            <defs><linearGradient id={`aa-g-${tema}`} x1="0" y1="0" x2="1" y2="1">
              {tema === 'au' ? <><stop offset="0" stopColor="#22C3EE" /><stop offset=".5" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C6CF2" /></>
                : tema === 'ck' ? <><stop offset="0" stopColor="#38DCFF" /><stop offset="1" stopColor="#7DF9FF" /></>
                : <><stop offset="0" stopColor="#FFE09A" /><stop offset="1" stopColor="#F4A62A" /></>}
            </linearGradient></defs>
            <circle className="aa-trilho" cx="60" cy="60" r="52" />
            <circle className="aa-anel" cx="60" cy="60" r="52" stroke={`url(#aa-g-${tema})`} style={{ strokeDashoffset: 327 * (1 - pct / 100) }} />
          </svg>
          {tema === 'ck' && <i className="aa-radar" />}
          {feito && <i className="aa-raios">{Array.from({ length: 12 }, (_, i) => <b key={i} style={{ transform: `rotate(${i * 30}deg)` }} />)}</i>}
          <div className="aa-meio">{feito ? <span className="aa-ok">{visto}</span> : tema === 'mc' ? <span className="aa-nt">nt<em>.</em></span> : <span className="aa-pct">{pct}<small>%</small></span>}</div>
        </div>
        <strong className="aa-tit" key={titulo}>{titulo}</strong>
        <ul className="aa-etapas">
          {ETAPAS.map((e, i) => {
            const ok = feito || pct >= PONTOS[i]
            return <li key={e} className={ok ? 'ok' : pct >= PONTOS[i] - 26 ? 'lendo' : ''}>
              <i>{ok ? visto : null}</i><span>{tema === 'ck' ? e.toUpperCase() : e}</span>{tema === 'ck' && <em>{ok ? 'OK' : '...'}</em>}
            </li>
          })}
        </ul>
        <small className="aa-hora">{feito ? `atualizado às ${hora}` : tema === 'mc' ? `${pct}%` : 'buscando dados novos'}</small>
      </div>
    </div>
  )
}
