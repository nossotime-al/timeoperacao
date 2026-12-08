import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { atrasado, emAberto, ouvirChamados, type Chamado } from './lib/chamados'
import type { Perfil } from './lib/modelo'
import { DEMO } from './lib/firebase'
import { entrarNoLocal, type Funcao } from './lib/navegacao'
import { ORGAO } from './lib/firebase'
import { exemplos } from './Chamados'
import { useVisual } from './Aparencia'
import './entrada.css'

/*
 * Entrada do Time Resolve (timeresolve.site, dono 08/12): só chamados.
 * Cada pessoa vê só o que tem: quem só abre entra direto em "Abrir chamado"; quem só resolve entra direto
 * em "Resolver chamados"; quem tem as duas (e o ADM) escolhe aqui. Mesmas peças e cores dos 3 estilos do Time em Campo.
 */
const IC = {
  abrir: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 8v8 M8 12h8',
  res: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z',
}
function Ic({ d, t = 22 }: { d: string; t?: number }) {
  return <svg className="i inicio-ic" width={t} height={t} viewBox="0 0 24 24" aria-hidden="true">{d.split(' M').map((p, i) => <path key={i} d={i === 0 ? p : 'M' + p} />)}</svg>
}
const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
const dataHoje = () => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export function EntradaResolve({ perfil, funcoes, nomeOrgao }: { perfil: Perfil | null; funcoes: Funcao[]; nomeOrgao: string }) {
  const visual = useVisual()
  const [lista, setLista] = useState<Chamado[] | null>(DEMO ? exemplos() : null)
  useEffect(() => (DEMO ? undefined : ouvirChamados(setLista)), [])
  const podeAbrir = funcoes.includes('abrir'), podeResolver = funcoes.includes('res')
  // uma função só: entra direto nela, sem tela de escolha
  // (espera o app terminar de montar: o aviso de troca de tarefa só é ouvido depois)
  useEffect(() => { if (funcoes.length !== 1) return; const t = setTimeout(() => entrarNoLocal(funcoes[0], ORGAO), 0); return () => clearTimeout(t) }, [funcoes.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const n = useMemo(() => {
    const l = (lista ?? []).filter((c) => c.status !== 'cancelado')
    const fila = l.filter(emAberto)
    const meus = l.filter((c) => c.aberto_por === perfil?.id || DEMO)
    const hoje = new Date().setHours(0, 0, 0, 0)
    return { fila: fila.length, urgentes: fila.filter((c) => c.prioridade === 'Urgente').length, atrasados: fila.filter(atrasado).length,
      resolvidosHoje: l.filter((c) => c.status === 'resolvido' && (c.resolvido_em ?? 0) > hoje).length,
      meusAbertos: meus.filter(emAberto).length, total: l.length, resolvidos: l.filter((c) => c.status === 'resolvido').length }
  }, [lista, perfil?.id])
  if (funcoes.length === 0) return <div className="panel"><h2>Nada liberado ainda</h2><p>O administrador ainda não liberou abrir nem resolver chamados para você.</p></div>
  if (funcoes.length === 1) return <p className="dica">Abrindo…</p>
  const pct = n.total ? Math.round((n.resolvidos / n.total) * 100) : 0
  const Cartao = ({ cls, ic, titulo, desc, num, rot, f }: { cls: string; ic: string; titulo: string; desc: string; num: number; rot: string; f: Funcao }) => (
    <button type="button" className={'ent-card ' + cls} onClick={() => entrarNoLocal(f, ORGAO)}>
      <span className="ent-ic"><Ic d={ic} /></span>
      <span className="ent-t"><b className="ent-tit">{titulo}</b><small>{desc}</small></span>
      <span className="ent-n"><b>{num}</b><small>{rot}</small></span>
    </button>
  )
  return (
    <div className={'inicio ent ent-resolve ent-' + visual}>
      <div className="ent-hero">
        <p className="ent-data">{dataHoje()} · {nomeOrgao}</p>
        <h2>{saudacao()}{perfil?.name ? <>, <b>{perfil.name.split(' ')[0]}</b></> : ''}</h2>
        <div className="ent-prog"><span><span><b>{n.fila}</b> chamados na fila · <b>{n.urgentes}</b> {n.urgentes === 1 ? 'urgente' : 'urgentes'}</span><b>{pct}%</b></span><i><i style={{ width: pct + '%' }} /></i></div>
        <div className="ent-nums"><span><b>{n.fila}</b>na fila</span><span><b>{n.urgentes}</b>{n.urgentes === 1 ? 'urgente' : 'urgentes'}</span><span><b>{n.resolvidosHoje}</b>resolvidos hoje</span></div>
        <div className="ent-anel"><span className="ent-r" style={{ '--p': pct + '%' } as CSSProperties}><span>{pct}%</span></span><span><b>{n.fila} na fila · {n.urgentes} {n.urgentes === 1 ? 'urgente' : 'urgentes'}</b><small>{n.atrasados} com prazo vencido · {n.resolvidosHoje} resolvidos hoje</small></span></div>
      </div>
      <div className="ent-cards">
        {podeAbrir && <Cartao cls="ent-insp" ic={IC.abrir} titulo="Abrir chamado" desc="Registrar um problema com foto" num={n.meusAbertos} rot="meus abertos" f="abrir" />}
        {podeResolver && <Cartao cls="ent-vist" ic={IC.res} titulo="Resolver chamados" desc="Fila por prioridade e prazo" num={n.fila} rot="na fila" f="res" />}
      </div>
    </div>
  )
}
