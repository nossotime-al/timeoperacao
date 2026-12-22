import { useEffect, useRef, useState } from 'react'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { useEsc } from './movimento'
import { apagarVistoria, criarSenha, formatoPin, jaTemSenha, trocarSenhaEsqueci, type Alvo } from './apagar'
import { emEspelho } from '../lib/espelho'
import './apagar.css'

/*
 * Janela de apagar uma vistoria com a senha de 6 dígitos (pedido do dono, 11/12). Mesma senha do Nosso Time e do
 * Time ADM; quem ainda não tem cria aqui mesmo, digitando duas vezes. Fica dentro da raiz da linha (au / ck / mc),
 * então herda as cores dela. No celular sobe de baixo; no tablet fica no meio. Esc ou tocar fora fecha.
 */
type Fase = 'checando' | 'digitar' | 'criar' | 'enviando' | 'feito'

function Caixas({ valor, mudar, desligado, foco, rotulo }: { valor: string; mudar: (v: string) => void; desligado?: boolean; foco?: boolean; rotulo: string }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (foco && !desligado) setTimeout(() => ref.current?.focus(), 80) }, [foco, desligado])
  return (
    <label className="ap-caixas">
      <input ref={ref} type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={valor} disabled={desligado} aria-label={rotulo}
        onChange={(e) => mudar(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <span className="ap-desenho" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => <i key={i} className={i < valor.length ? 'on' : i === valor.length && !desligado ? 'cur' : ''} />)}
      </span>
    </label>
  )
}

export function ApagarComSenha({ linha, alvo, fechar, apagou }: { linha: Linha; alvo: Alvo; fechar: () => void; apagou: () => void }) {
  const [fase, setFase] = useState<Fase>('checando')
  const [pin, setPin] = useState('')
  const [rep, setRep] = useState('')
  const [erro, setErro] = useState('')
  const [treme, setTreme] = useState(0)
  // "Esqueci a senha de 6 dígitos" (dono 14/12): a senha de entrar no lugar da antiga
  const [esqueci, setEsqueci] = useState(false)
  const [senhaLogin, setSenhaLogin] = useState('')
  const ocupado = fase === 'enviando' || fase === 'feito' || fase === 'checando'
  useEsc(() => { if (fase !== 'enviando') fechar() })

  useEffect(() => {
    let vivo = true
    jaTemSenha().then((t) => { if (vivo) setFase(t ? 'digitar' : 'criar') }).catch((e) => { if (vivo) { setFase('digitar'); setErro((e as Error).message) } })
    return () => { vivo = false }
  }, [])

  const criando = fase === 'criar' || (fase === 'enviando' && rep !== '' && !esqueci)
  const novaSenha = criando || esqueci
  // dono 22/12: "No time Adm entra sem senha em tudo, sem exceção": na entrada pelo Time ADM, apagar não pede senha
  const semSenha = emEspelho()
  const pronto = semSenha || (formatoPin(pin) && (!novaSenha || formatoPin(rep)) && (!esqueci || Boolean(senhaLogin)))

  async function confirmar() {
    if (!pronto || fase === 'enviando' || fase === 'feito') return
    tocar()
    const eraCriar = fase === 'criar'
    setErro(''); setFase('enviando')
    try {
      if (eraCriar) {
        if (pin !== rep) throw new Error('As duas senhas não são iguais. Digite de novo.')
        await criarSenha(pin)
      } else if (esqueci) {
        if (pin !== rep) throw new Error('As duas senhas não são iguais. Digite de novo.')
        await trocarSenhaEsqueci(senhaLogin, pin)
        setEsqueci(false); setSenhaLogin('')
      }
      await apagarVistoria(alvo, pin)
      setFase('feito')
      try { navigator.vibrate?.([12, 40, 12]) } catch { /* sem vibração */ }
      setTimeout(apagou, 900)
    } catch (e) {
      setErro((e as Error).message)
      setPin(''); setRep('')
      setTreme((n) => n + 1)
      setFase(eraCriar ? 'criar' : 'digitar')
    }
  }

  const cls = ['', 'au', 'ck', 'mc'][linha]
  const nome = alvo.tipo === 'rascunho' ? 'rascunho' : 'vistoria'
  const titulo = fase === 'feito' ? (alvo.tipo === 'rascunho' ? 'Rascunho apagado' : 'Vistoria apagada') : alvo.tipo === 'rascunho' ? 'Apagar este rascunho?' : 'Apagar esta vistoria?'
  return (
    <div className={`ap-fundo ap-${cls}`} onClick={() => { if (fase !== 'enviando') fechar() }}>
      <form className={'ap-janela' + (fase === 'feito' ? ' feito' : '')} role="alertdialog" aria-modal="true" aria-labelledby="ap-t" aria-describedby="ap-d"
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void confirmar() }}>
        <span className="ap-alca" aria-hidden="true" />
        <span className="ap-selo" aria-hidden="true"><Ic n={fase === 'feito' ? 'ok' : 'lixo'} t={26} w={2} /></span>
        <h2 id="ap-t" className="ap-t">{titulo}</h2>
        <div className="ap-alvo">
          <b>{alvo.titulo}</b>
          <small>{alvo.detalhe}</small>
        </div>
        {fase === 'feito'
          ? <p id="ap-d" className="ap-nota" role="status">Fica 30 dias na lixeira dos Acessos. O ADM pode restaurar.</p>
          : <>
            <p id="ap-d" className="ap-nota">{alvo.tipo === 'rascunho'
              ? 'Sai deste aparelho e da nuvem. Fica 30 dias na lixeira, e o ADM pode restaurar.'
              : 'Só o ADM apaga uma vistoria publicada. Ela fica 30 dias na lixeira e pode ser restaurada.'}</p>
            {!semSenha && <div className={'ap-senha' + (treme ? ' treme' : '')} key={treme}>
              {esqueci && <>
                <span className="ap-rot">Digite a sua senha de entrar no app</span>
                <input className="ap-login" type="password" autoComplete="current-password" value={senhaLogin} onChange={(e) => { setSenhaLogin(e.target.value); if (erro) setErro('') }} disabled={ocupado} aria-label="Senha de entrar" />
              </>}
              <span className="ap-rot"><Ic n="cadeado" t={16} w={2} />{criando ? 'Crie sua senha de 6 dígitos' : esqueci ? 'Nova senha de 6 dígitos' : 'Sua senha de 6 dígitos'}</span>
              {fase === 'checando'
                ? <span className="ap-desenho ap-esq" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</span>
                : <Caixas valor={pin} mudar={(v) => { setPin(v); if (erro) setErro('') }} desligado={ocupado} foco rotulo={criando ? 'Nova senha de 6 dígitos' : 'Senha de 6 dígitos'} />}
              {novaSenha && <>
                <span className="ap-rot">Digite de novo para confirmar</span>
                <Caixas valor={rep} mudar={(v) => { setRep(v); if (erro) setErro('') }} desligado={ocupado} rotulo="Repita a senha de 6 dígitos" />
                <small className="ap-dica">É diferente da senha de entrar. Vale no Time em Campo, no Nosso Time e no Time ADM.</small>
              </>}
              {!criando && fase !== 'checando' && !emEspelho() && <button type="button" className="ap-esqueci toque" disabled={ocupado}
                onClick={() => { setEsqueci(!esqueci); setErro(''); setPin(''); setRep('') }}>{esqueci ? 'Lembrei a senha de 6 dígitos' : 'Esqueci a senha de 6 dígitos'}</button>}
            </div>}
            <p className="ap-erro" role="alert" aria-live="assertive">{erro && <><Ic n="alerta" t={16} w={2} />{erro}</>}</p>
            <div className="ap-botoes">
              <button type="button" className="ap-bt ap-cancelar toque" onClick={() => { tocar(); fechar() }} disabled={fase === 'enviando'}>Cancelar</button>
              <button type="submit" className="ap-bt ap-apagar toque" disabled={!pronto || ocupado} aria-busy={fase === 'enviando'}>
                {fase === 'enviando' ? <><span className="ap-gira" aria-hidden="true" />{semSenha ? 'Apagando' : 'Conferindo a senha'}</> : <><Ic n="lixo" t={18} w={2} />Apagar {nome}</>}
              </button>
            </div>
          </>}
      </form>
    </div>
  )
}
