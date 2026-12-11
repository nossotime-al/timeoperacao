import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Ic } from './icones'
import { tocar, type Linha } from './linha'
import { useEsc } from './movimento'
import { agendar, cancelar, choque, diaFalado, horaCurta, lerAgenda, porNaAgenda, proximas, proximosDias, quandoFalado, restaurar, useAgenda, type Agendada, type Alvo, type TipoVisita } from './agenda'

/*
 * Agendar revisita (etapa 6). Folha que sobe do Início (linha 3, local regular) e da Agenda nos Ajustes.
 * Dia num trilho que rola, horário em fichas (ou outro), avisada ou surpresa, aviso de choque com outro
 * agendamento, e depois de agendar: pôr na agenda do celular, desfazer ou remarcar. Tudo neste aparelho.
 */
const HORAS = ['08:00', '09:30', '11:00', '14:00', '15:30']

export function FolhaAgendar({ linha, alvo, fechar, aviso }: { linha: Linha; alvo: Alvo; fechar: () => void; aviso?: (t: string) => void }) {
  const lista = useAgenda()
  const atual = useMemo(() => proximas(lista).find((a) => a.orgao === alvo.orgao && a.local === alvo.local) ?? null, [lista, alvo])
  const dias = useMemo(() => proximosDias(14), [])
  const primeiroUtil = dias.find((d) => !d.fimDeSemana)?.iso ?? dias[0].iso
  const [dia, setDia] = useState(atual?.quando.slice(0, 10) ?? primeiroUtil)
  const [hora, setHora] = useState(atual?.quando.slice(11, 16) ?? '09:30')
  const [outra, setOutra] = useState(Boolean(atual && !HORAS.includes(atual.quando.slice(11, 16))))
  const [tipo, setTipo] = useState<TipoVisita>(atual?.tipo ?? 'avisada')
  const [feito, setFeito] = useState<Agendada | null>(null)
  const [antes, setAntes] = useState<Agendada[] | null>(null)
  const [remarcando, setRemarcando] = useState(!atual)
  const [ocupado, setOcupado] = useState(false)
  useEsc(fechar)

  const quando = `${dia}T${hora}`
  const bate = choque(lista, quando, atual?.id)
  const trilho = useRef<HTMLDivElement>(null)
  useEffect(() => { trilho.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [remarcando])

  const confirmar = () => {
    tocar(); setAntes(lerAgenda())
    const a = agendar(alvo, quando, tipo)
    setFeito(a); setRemarcando(false)
  }
  const desfazer = () => { tocar(); if (antes) restaurar(antes); setFeito(null); setAntes(null); setRemarcando(true) }
  const agenda = async (a: Agendada) => {
    tocar(); setOcupado(true)
    try { const r = await porNaAgenda(a); aviso?.(r === 'baixado' ? 'Arquivo da agenda baixado. Abra para salvar no calendário.' : 'Enviado para a agenda do celular') }
    finally { setOcupado(false) }
  }
  const desmarcar = (a: Agendada) => { tocar(); setAntes(lerAgenda()); cancelar(a.id); setFeito(null); setRemarcando(true); aviso?.('Agendamento cancelado') }
  const teclasDia = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = dias.findIndex((d) => d.iso === dia), j = Math.min(dias.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)))
    setDia(dias[j].iso); trilho.current?.querySelectorAll<HTMLElement>('[role=radio]')[j]?.focus()
  }

  const mostrado = feito ?? (!remarcando ? atual : null)
  return (
    <div className="nv-folha-fundo" onClick={fechar}>
      <section className={`nv-folha nv-ag nv-ag${linha}`} role="dialog" aria-modal="true" aria-label={`Agendar revisita em ${alvo.local}`} onClick={(e) => e.stopPropagation()}>
        <span className="nv-folha-alca" aria-hidden="true" />
        <div className="nv-ag-cab">
          <span className="nv-ag-ic" aria-hidden="true"><Ic n="relogio" t={22} /></span>
          <div className="nv-cresce"><small>{alvo.sigla} · revisita</small><h2>{alvo.local}</h2></div>
          <button type="button" className="nv-ag-x toque" aria-label="Fechar" onClick={fechar}><Ic n="fechar" t={18} /></button>
        </div>
        <p className="nv-ag-motivo"><i aria-hidden="true" />{alvo.motivo}</p>

        {mostrado ? (
          <div className="nv-ag-ok" role="status">
            <div className="nv-ag-selo" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg></div>
            <b>{feito ? 'Agendado' : 'Já agendado'} para {quandoFalado(mostrado)}</b>
            <small>{mostrado.tipo === 'surpresa' ? 'Visita surpresa: ninguém é avisado.' : 'Visita avisada: a unidade sabe do dia.'}</small>
            <div className="nv-ag-acoes">
              <button type="button" className="nv-ag-prim toque" disabled={ocupado} onClick={() => void agenda(mostrado)}><Ic n="baixar" t={18} />Pôr na agenda do celular</button>
              {feito && antes ? <button type="button" className="nv-ag-sec toque" onClick={desfazer}><Ic n="desfazer" t={17} />Desfazer</button>
                : <button type="button" className="nv-ag-sec toque" onClick={() => { tocar(); setRemarcando(true) }}><Ic n="lapis" t={17} />Remarcar</button>}
            </div>
            {!feito && <button type="button" className="nv-ag-cancela toque" onClick={() => desmarcar(mostrado)}>Cancelar agendamento</button>}
          </div>
        ) : <>
          <div className="nv-ag-rot" id="nv-ag-dia">Dia</div>
          <div className="nv-ag-dias" ref={trilho} role="radiogroup" aria-labelledby="nv-ag-dia" onKeyDown={teclasDia}>
            {dias.map((d) => (
              <button key={d.iso} type="button" role="radio" aria-checked={dia === d.iso} tabIndex={dia === d.iso ? 0 : -1} aria-label={`${diaFalado(d.iso)}${d.fimDeSemana ? ', fim de semana' : ''}`}
                className={'nv-ag-dia toque' + (dia === d.iso ? ' on' : '') + (d.fimDeSemana ? ' fds' : '')} onClick={() => { tocar(); setDia(d.iso) }}>
                <small>{d.sem}</small><b>{d.dia}</b><small>{d.mes}</small>
              </button>
            ))}
          </div>
          <div className="nv-ag-rot" id="nv-ag-hora">Horário</div>
          <div className="nv-ag-horas" role="radiogroup" aria-labelledby="nv-ag-hora">
            {HORAS.map((h) => (
              <button key={h} type="button" role="radio" aria-checked={!outra && hora === h} className={'nv-ag-hora toque' + (!outra && hora === h ? ' on' : '')} onClick={() => { tocar(); setOutra(false); setHora(h) }}>{horaCurta(h)}</button>
            ))}
            {outra ? <input type="time" className="nv-ag-hora on" aria-label="Outro horário" value={hora} min="06:00" max="20:00" step={900} onChange={(e) => e.target.value && setHora(e.target.value)} autoFocus />
              : <button type="button" role="radio" aria-checked={false} className="nv-ag-hora toque" onClick={() => { tocar(); setOutra(true) }}>Outro</button>}
          </div>
          <div className="nv-ag-rot" id="nv-ag-tipo">Tipo de visita</div>
          <div className="nv-ag-tipos" role="radiogroup" aria-labelledby="nv-ag-tipo">
            {([['avisada', 'Avisada', 'A unidade sabe do dia'], ['surpresa', 'Surpresa', 'Ninguém é avisado']] as const).map(([id, t, d]) => (
              <button key={id} type="button" role="radio" aria-checked={tipo === id} className={'nv-ag-tipo toque' + (tipo === id ? ' on' : '')} onClick={() => { tocar(); setTipo(id) }}>
                <b>{t}</b><small>{d}</small>
              </button>
            ))}
          </div>
          {bate && <p className="nv-ag-choque" role="status"><Ic n="alerta" t={16} />Você já tem {bate.local} às {horaCurta(bate.quando.slice(11, 16))} neste dia.</p>}
          <button type="button" className="nv-ag-prim nv-ag-vai toque" onClick={confirmar}>
            {atual ? 'Remarcar' : 'Agendar'} para {diaFalado(dia)} às {horaCurta(hora)}<Ic n="direita" t={18} />
          </button>
          {atual && <button type="button" className="nv-ag-cancela toque" onClick={() => { tocar(); setRemarcando(false) }}>Manter {quandoFalado(atual)}</button>}
        </>}
      </section>
    </div>
  )
}

/** Lista da agenda (nos Ajustes): toque num agendamento para remarcar ou cancelar. */
export function ListaAgenda({ abrir }: { abrir: (a: Agendada) => void }) {
  const l = proximas(useAgenda())
  if (!l.length) return <p className="nv-ag-vazio"><Ic n="relogio" t={20} />Nenhuma revisita agendada. No Início, use Agendar num local regular.</p>
  return (
    <ol className="nv-ag-lista">
      {l.map((a) => (
        <li key={a.id}>
          <button type="button" className="nv-ag-item toque" onClick={() => { tocar(); abrir(a) }}>
            <span className="nv-ag-data" aria-hidden="true"><small>{diaFalado(a.quando).split(',')[0]}</small><b>{horaCurta(a.quando.slice(11, 16))}</b></span>
            <span className="nv-cresce"><b>{a.local}</b><small>{a.sigla} · {diaFalado(a.quando)} · {a.tipo === 'surpresa' ? 'surpresa' : 'avisada'}</small></span>
            <Ic n="direita" t={18} />
          </button>
        </li>
      ))}
    </ol>
  )
}
