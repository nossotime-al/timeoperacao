import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from './Mesa'

/*
 * B3-02 (dono 07/12): muita gente não sabe liberar o microfone.
 * 1) Logo depois do login, se o microfone ainda não está liberado, o app pede (PedidoMicrofone).
 * 2) Ao tocar em Falar sem permissão, abre o passo a passo do aparelho da pessoa (AjudaMicrofone) com "Tentar de novo".
 * Pelo navegador não dá para abrir os Ajustes do celular direto: por isso o passo a passo curto.
 */

type Estado = 'liberado' | 'perguntar' | 'negado' | 'sem-microfone'

export async function estadoMicrofone(): Promise<Estado> {
  if (!navigator.mediaDevices?.getUserMedia) return 'sem-microfone'
  try {
    const p = await navigator.permissions?.query({ name: 'microphone' as PermissionName })
    if (p?.state === 'granted') return 'liberado'
    if (p?.state === 'denied') return 'negado'
  } catch { /* navegador não informa: trata como "perguntar" */ }
  return 'perguntar'
}

/** Pede o microfone (abre o aviso do próprio celular) e já solta. */
export async function pedirMicrofone(): Promise<Estado> {
  if (!navigator.mediaDevices?.getUserMedia) return 'sem-microfone'
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true })
    s.getTracks().forEach((t) => t.stop())
    return 'liberado'
  } catch (e) {
    const n = (e as { name?: string }).name
    return n === 'NotAllowedError' || n === 'SecurityError' ? 'negado' : 'sem-microfone'
  }
}

type Aparelho = 'ios-safari' | 'ios-app' | 'ios-chrome' | 'ios-outro' | 'android' | 'computador'
function aparelho(): Aparelho {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (ios) {
    if ((navigator as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches) return 'ios-app'
    if (/CriOS/.test(ua)) return 'ios-chrome'
    if (/FxiOS|EdgiOS|OPiOS/.test(ua)) return 'ios-outro'
    return 'ios-safari'
  }
  return /Android/.test(ua) ? 'android' : 'computador'
}

function passos(a: Aparelho): ReactNode[] {
  if (a === 'ios-safari') return [
    <>Toque em <b>aA</b> (ao lado do endereço) e em <b>Ajustes do Site</b>.</>,
    <>Em <b>Microfone</b>, escolha <b>Permitir</b>.</>,
    <>Toque em <b>Tentar de novo</b> aqui embaixo.</>,
  ]
  if (a === 'ios-app') return [
    <>Abra <b>Ajustes</b> do iPhone &gt; <b>Apps</b> &gt; <b>Safari</b>.</>,
    <>Em <b>Microfone</b>, escolha <b>Permitir</b>.</>,
    <>Volte e toque em <b>Tentar de novo</b>.</>,
  ]
  if (a === 'ios-chrome') return [
    <>Em <b>Ajustes</b> do iPhone &gt; <b>Apps</b> &gt; <b>Chrome</b>, deixe o <b>Microfone</b> ligado.</>,
    <>Toque em <b>Tentar de novo</b>. Quando o Chrome perguntar se o site pode usar o microfone, toque em <b>Permitir</b>.</>,
    <>Se o Chrome não perguntar: toque no <b>ícone do microfone</b> ao lado do endereço e ligue. Ou salve a vistoria e recarregue a página.</>,
  ]
  if (a === 'ios-outro') return [
    <>Em <b>Ajustes</b> do iPhone &gt; <b>Apps</b> &gt; <b>seu navegador</b>, ligue o <b>Microfone</b>.</>,
    <>Toque em <b>Tentar de novo</b> e depois em <b>Permitir</b>.</>,
    <>Se não perguntar, salve a vistoria e recarregue a página.</>,
  ]
  if (a === 'android') return [
    <>Toque no <b>cadeado</b> ao lado do endereço &gt; <b>Permissões</b>.</>,
    <>Em <b>Microfone</b>, escolha <b>Permitir</b>.</>,
    <>Toque em <b>Tentar de novo</b>.</>,
  ]
  return [
    <>Clique no <b>cadeado</b> ao lado do endereço.</>,
    <>Em <b>Microfone</b>, escolha <b>Permitir</b>.</>,
    <>Clique em <b>Tentar de novo</b>.</>,
  ]
}

/** Janela sempre por cima de tudo (fora das barras fixas da vistoria). */
const naFrente = (n: ReactNode) => createPortal(n, document.body)

/** Passo a passo para liberar o microfone neste aparelho, com "Tentar de novo". */
export function AjudaMicrofone({ fechar, liberado, motivo }: { fechar: () => void; liberado?: () => void; motivo?: string }) {
  const [tentando, setTentando] = useState(false)
  const [msg, setMsg] = useState('')
  const [falhou, setFalhou] = useState(0)
  // microfone ocupado (ligação, outro app gravando) não é bloqueio
  const ocupado = motivo === 'NotReadableError' || motivo === 'AbortError'
  const lista = passos(aparelho())
  async function tentar() {
    setTentando(true); setMsg('')
    const e = await pedirMicrofone()
    setTentando(false)
    if (e === 'liberado') { liberado?.(); fechar(); return }
    setFalhou((n) => n + 1)
    setMsg(e === 'sem-microfone' ? 'Este navegador não deixou gravar áudio. Abra o site no Safari para falar, ou use Escrever.' : 'O navegador ainda não deixou. Toque em Salvar na vistoria e depois em Recarregar a página: ao voltar, toque em Falar e em Permitir.')
  }
  return naFrente(
    <div className="modal-fundo no-print mic-fundo" role="dialog" aria-modal="true" aria-labelledby="mic-tit">
      <div className="modal mic-ajuda">
        <p className="eyebrow">{ocupado ? 'MICROFONE OCUPADO' : 'MICROFONE BLOQUEADO'}</p>
        <h2 id="mic-tit">{ocupado ? 'Outro app está usando o microfone' : 'Libere o microfone'}</h2>
        {ocupado && <p>Termine a ligação ou feche o app que está gravando e toque em <b>Tentar de novo</b>.</p>}
        <ol className="mic-passos">
          {!ocupado && lista.map((p, i) => <li key={i}><b>{i + 1}</b><span>{p}</span></li>)}
        </ol>
        {msg && <p className="falta-msg">{msg}</p>}
        {falhou > 0 && <button className="mic-recarregar" onClick={() => location.reload()}>Recarregar a página</button>}
        {motivo && <small className="mic-codigo">Código: {motivo}</small>}
        <div className="modal-botoes">
          <button onClick={fechar}>Agora não</button>
          <button className="primary" disabled={tentando} onClick={() => void tentar()}><Icone n="microfone" t={16} />{tentando ? 'Pedindo…' : 'Tentar de novo'}</button>
        </div>
      </div>
    </div>
  )
}

/** Logo depois do login (uma vez por abertura do app): se o microfone não está liberado, pede. */
export function PedidoMicrofone({ ativo }: { ativo: boolean }) {
  const [ver, setVer] = useState<'pedido' | 'ajuda' | null>(null)
  const [pedindo, setPedindo] = useState(false)
  useEffect(() => {
    if (!ativo) return
    try { if (sessionStorage.getItem('mic-pedido')) return } catch { /* */ }
    let vivo = true
    void estadoMicrofone().then((e) => { if (vivo && (e === 'perguntar' || e === 'negado')) setVer(e === 'negado' ? 'ajuda' : 'pedido') })
    return () => { vivo = false }
  }, [ativo])
  const fechar = () => { try { sessionStorage.setItem('mic-pedido', '1') } catch { /* */ } setVer(null) }
  async function liberar() {
    setPedindo(true)
    const e = await pedirMicrofone()
    setPedindo(false)
    if (e === 'negado') setVer('ajuda'); else fechar()
  }
  if (ver === 'ajuda') return <AjudaMicrofone fechar={fechar} />
  if (ver !== 'pedido') return null
  return naFrente(
    <div className="modal-fundo no-print mic-fundo" role="dialog" aria-modal="true" aria-labelledby="mic-ped">
      <div className="modal mic-ajuda">
        <p className="eyebrow">ANTES DE COMEÇAR</p>
        <h2 id="mic-ped">Libere o microfone</h2>
        <p>Na vistoria você conta por voz como está cada ambiente. Toque em "Liberar o microfone" e, quando o celular perguntar, toque em <b>Permitir</b>.</p>
        <div className="modal-botoes">
          <button onClick={fechar}>Agora não</button>
          <button className="primary" disabled={pedindo} onClick={() => void liberar()}><Icone n="microfone" t={16} />{pedindo ? 'Pedindo…' : 'Liberar o microfone'}</button>
        </div>
      </div>
    </div>
  )
}
