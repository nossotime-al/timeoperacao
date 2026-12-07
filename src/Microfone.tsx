import { useEffect, useState, type ReactNode } from 'react'
import { Icone } from './Mesa'

/*
 * B3-02 (dono 07/12): muita gente não sabe liberar o microfone.
 * 1) Logo depois do login, se o microfone ainda não está liberado, o app pede (PedidoMicrofone).
 * 2) Ao tocar em Falar sem permissão, abre o passo a passo do aparelho da pessoa (AjudaMicrofone) com "Tentar de novo".
 * Pelo navegador não dá para abrir os Ajustes do celular direto: por isso o passo a passo com desenho.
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
    return n === 'NotFoundError' || n === 'OverconstrainedError' ? 'sem-microfone' : 'negado'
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

/** Desenho simples de uma tela de ajustes: linhas e a que a pessoa deve tocar em destaque. */
function Tela({ titulo, linhas, destaque, chave }: { titulo: string; linhas: string[]; destaque: number; chave?: boolean }) {
  return (
    <div className="mic-tela" aria-hidden="true">
      <div className="mic-tela-tit">{titulo}</div>
      {linhas.map((l, i) => (
        <div key={l} className={'mic-linha' + (i === destaque ? ' on' : '')}>
          <span>{l}</span>
          {i === destaque && chave ? <i className="mic-chave" /> : <em>›</em>}
        </div>
      ))}
    </div>
  )
}

type Passo = { t: string; desenho?: ReactNode }
function passos(a: Aparelho): Passo[] {
  const navegador = a === 'ios-chrome' ? 'Chrome' : a === 'ios-outro' ? 'o navegador que você usa' : 'Safari'
  if (a === 'ios-safari') return [
    { t: 'Na barra do endereço, toque no botão de menu da página (aA ou o ícone ao lado do endereço).', desenho: <Tela titulo="timeoperacao.site" linhas={['Ajustes do Site', 'Ocultar barra']} destaque={0} /> },
    { t: 'Toque em "Ajustes do Site", depois em "Microfone" e escolha "Permitir".', desenho: <Tela titulo="Ajustes do Site" linhas={['Câmera', 'Microfone', 'Localização']} destaque={1} /> },
    { t: 'Se não achar: abra o app Ajustes do iPhone, toque em Apps, depois Safari, depois Microfone, e escolha "Permitir".', desenho: <Tela titulo="Ajustes > Apps > Safari" linhas={['Câmera', 'Microfone', 'Localização']} destaque={1} /> },
    { t: 'Volte para cá e toque em "Tentar de novo".' },
  ]
  if (a === 'ios-app') return [
    { t: 'Abra o app Ajustes do iPhone (o ícone cinza de engrenagem).' },
    { t: 'Toque em Apps e depois em Safari.', desenho: <Tela titulo="Ajustes > Apps" linhas={['Mensagens', 'Safari', 'Telefone']} destaque={1} /> },
    { t: 'Toque em "Microfone" e escolha "Permitir" (ou "Perguntar").', desenho: <Tela titulo="Safari > Microfone" linhas={['Perguntar', 'Negar', 'Permitir']} destaque={2} /> },
    { t: 'Volte para o app e toque em "Tentar de novo". Quando o iPhone perguntar, toque em "Permitir".' },
  ]
  if (a === 'ios-chrome' || a === 'ios-outro') return [
    { t: 'Abra o app Ajustes do iPhone (o ícone cinza de engrenagem).' },
    { t: `Toque em Apps e procure ${navegador}.`, desenho: <Tela titulo="Ajustes > Apps" linhas={['Calendário', a === 'ios-chrome' ? 'Chrome' : 'Navegador', 'Contatos']} destaque={1} /> },
    { t: 'Ligue a chave do "Microfone".', desenho: <Tela titulo={a === 'ios-chrome' ? 'Chrome' : 'Navegador'} linhas={['Câmera', 'Microfone', 'Fotos']} destaque={1} chave /> },
    { t: 'Volte para cá e toque em "Tentar de novo". Quando aparecer a pergunta, toque em "Permitir".' },
  ]
  if (a === 'android') return [
    { t: 'Toque no ícone ao lado do endereço do site (cadeado ou ajustes), no alto da tela.', desenho: <Tela titulo="timeoperacao.site" linhas={['Conexão segura', 'Permissões', 'Cookies']} destaque={1} /> },
    { t: 'Toque em "Permissões" (ou "Configurações do site"), depois em "Microfone", e escolha "Permitir".', desenho: <Tela titulo="Permissões" linhas={['Câmera', 'Microfone', 'Local']} destaque={1} chave /> },
    { t: 'Se não der: Configurações do celular > Apps > Chrome > Permissões > Microfone > Permitir.' },
    { t: 'Volte para cá e toque em "Tentar de novo".' },
  ]
  return [
    { t: 'Clique no cadeado (ou ícone de ajustes) ao lado do endereço do site.' },
    { t: 'Em "Microfone", escolha "Permitir".', desenho: <Tela titulo="timeoperacao.site" linhas={['Câmera', 'Microfone', 'Local']} destaque={1} chave /> },
    { t: 'Clique em "Tentar de novo".' },
  ]
}

/** Passo a passo para liberar o microfone neste aparelho, com "Tentar de novo". */
export function AjudaMicrofone({ fechar, liberado }: { fechar: () => void; liberado?: () => void }) {
  const [tentando, setTentando] = useState(false)
  const [msg, setMsg] = useState('')
  const lista = passos(aparelho())
  async function tentar() {
    setTentando(true); setMsg('')
    const e = await pedirMicrofone()
    setTentando(false)
    if (e === 'liberado') { liberado?.(); fechar(); return }
    setMsg(e === 'sem-microfone' ? 'Não achamos um microfone neste aparelho.' : 'Ainda está bloqueado. Confira os passos e tente de novo.')
  }
  return (
    <div className="modal-fundo no-print" role="dialog" aria-modal="true" aria-labelledby="mic-tit">
      <div className="modal mic-ajuda">
        <p className="eyebrow">MICROFONE BLOQUEADO</p>
        <h2 id="mic-tit">Libere o microfone em poucos passos</h2>
        <p className="dica">O celular não deixa o app abrir os ajustes sozinho. Siga os passos abaixo:</p>
        <ol className="mic-passos">
          {lista.map((p, i) => <li key={i}><b>{i + 1}</b><div><span>{p.t}</span>{p.desenho}</div></li>)}
        </ol>
        {msg && <p className="falta-msg">{msg}</p>}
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
  return (
    <div className="modal-fundo no-print" role="dialog" aria-modal="true" aria-labelledby="mic-ped">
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
