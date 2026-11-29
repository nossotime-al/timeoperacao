import { useEffect, useRef, useState } from 'react'
import { enviarFila, useFila } from './lib/offline'

/** Faixa do modo offline: sem internet, o que for salvo fica no celular e sobe sozinho depois. */
export function AvisoOffline({ aoEnviar }: { aoEnviar?: () => void }) {
  const { online, itens } = useFila()
  const [aberto, setAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const antes = useRef(itens.length)
  // a fila esvaziou com internet: avisa a tela para recarregar
  useEffect(() => { if (online && antes.current > 0 && itens.length < antes.current) aoEnviar?.(); antes.current = itens.length }, [itens.length, online])
  if (online && !itens.length) return null
  const comErro = itens.filter((i) => i.erro)
  return (
    <div className={'aviso-offline' + (online ? ' enviando' : '')} role="status">
      <button className="ao-linha" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span>{online ? '⏳' : '📴'}</span>
        <span>{online
          ? <><b>Internet de volta.</b> {itens.length === 1 ? '1 item guardado' : `${itens.length} itens guardados`} neste celular {comErro.length ? '(alguns com problema, toque para ver)' : 'sendo enviados…'}</>
          : <><b>Sem internet.</b> Pode continuar: o que você salvar fica guardado neste celular e é enviado sozinho quando a internet voltar.{itens.length ? ` ${itens.length} aguardando.` : ''}</>}</span>
        {itens.length > 0 && <i>{aberto ? '▲' : '▼'}</i>}
      </button>
      {aberto && itens.length > 0 && (
        <ul className="ao-lista">
          {itens.map((i) => <li key={i.id}><b>{i.rotulo}</b><small>{new Date(i.em).toLocaleString('pt-BR', { timeZone: 'America/Maceio', dateStyle: 'short', timeStyle: 'short' })}{i.erro ? ` · ⚠️ ${i.erro}` : ' · aguardando internet'}</small></li>)}
          {online && <li><button className="primary" disabled={enviando} onClick={() => { setEnviando(true); void enviarFila().finally(() => setEnviando(false)) }}>{enviando ? 'Enviando…' : '⤴ Enviar agora'}</button></li>}
        </ul>
      )}
    </div>
  )
}
