import { useRef, useState, type FormEvent } from 'react'
import { FERRAMENTAS, TODAS, type Ferramenta } from './coleta'
import type { K } from './Coleta'
import { Ic, type NomeIcone } from './icones'
import { tocar } from './linha'
import { itensDoModo } from './locais'
import { comTransicao } from './movimento'

/*
 * Vistoria em branco (dono 11/12): uma fábrica. O vistoriador dá o nome, cria os assuntos na hora,
 * liga as ferramentas que quer (câmera com carimbo, fala, texto, anexos) e, se quiser, as próprias perguntas de Sim ou Não.
 * Aqui ficam o estado e as peças; as telas das três propostas estão em FabricaNova.tsx.
 */
export const ICONE: Record<Ferramenta, NomeIcone> = { foto: 'camera', fala: 'microfone', texto: 'lapis', anexo: 'clipe' }
const GERAIS = ['Entrada / Fachada', 'Área externa', 'Sanitários', 'Cozinha / Copa', 'Depósito', 'Acessibilidade', 'Segurança e extintores']

export function useFabrica(k: K) {
  const [titulo, setTitulo] = useState('')
  const [assuntos, setAssuntos] = useState<string[]>([])
  const [ferr, setFerr] = useState<Ferramenta[]>([...TODAS])
  const [perguntas, setPerguntas] = useState<string[]>([])
  const sugestoes = [...new Set([...itensDoModo('vistoria', k.pasta.sigla), ...GERAIS])].filter((s) => !assuntos.includes(s))
  const pode = assuntos.length > 0 && ferr.length > 0
  return {
    titulo, setTitulo, assuntos, ferr, perguntas, sugestoes, pode,
    pôr: (n: string) => { const t = n.trim().replace(/\s+/g, ' '); if (t.length < 2 || assuntos.includes(t)) return false; tocar(); setAssuntos((x) => [...x, t]); return true },
    tirar: (n: string) => { tocar(); setAssuntos((x) => x.filter((y) => y !== n)) },
    subir: (i: number) => { if (i < 1) return; tocar(); setAssuntos((x) => { const y = [...x]; [y[i - 1], y[i]] = [y[i], y[i - 1]]; return y }) },
    alternar: (f: Ferramenta) => { tocar(); setFerr((x) => (x.includes(f) ? (x.length > 1 ? x.filter((y) => y !== f) : x) : TODAS.filter((y) => y === f || x.includes(y)))) },
    perguntar: (t: string) => { const p = t.trim(); if (p.length < 4) return false; tocar(); setPerguntas((x) => [...x, p.endsWith('?') ? p : p + '?']); return true },
    tirarPergunta: (i: number) => { tocar(); setPerguntas((x) => x.filter((_, j) => j !== i)) },
    começar: () => {
      if (!pode) return
      tocar()
      comTransicao(() => k.c.montar({ titulo: titulo || 'Vistoria em branco', assuntos, ferramentas: ferr, perguntas }))
      scrollTo({ top: 0 })
    },
  }
}
export type F = ReturnType<typeof useFabrica>

/** Campo de uma linha com botão de pôr; Enter também põe. */
export function Pôr({ rotulo, dica, aoPor, classe, max = 60 }: { rotulo: string; dica: string; aoPor: (t: string) => boolean; classe: string; max?: number }) {
  const [t, setT] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const enviar = (e: FormEvent) => { e.preventDefault(); if (aoPor(t)) { setT(''); ref.current?.focus() } }
  return (
    <form className={classe} onSubmit={enviar}>
      <input ref={ref} value={t} onChange={(e) => setT(e.target.value)} placeholder={dica} aria-label={rotulo} maxLength={max} enterKeyHint="done" />
      <button type="submit" className="toque" disabled={t.trim().length < 2} aria-label={rotulo}><Ic n="somar" t={20} w={2.2} /></button>
    </form>
  )
}

export function Ferramentas({ f, classe }: { f: F; classe: string }) {
  return (
    <div className={classe} role="group" aria-label="Ferramentas da coleta">
      {FERRAMENTAS.map((x) => {
        const on = f.ferr.includes(x.id)
        return (
          <button type="button" key={x.id} className="toque" aria-pressed={on} onClick={() => f.alternar(x.id)}
            aria-label={`${x.nome}: ${on ? 'ligada' : 'desligada'}${on && f.ferr.length === 1 ? ' (precisa ficar ao menos uma)' : ''}`}>
            <span className="nv-fb-ic"><Ic n={ICONE[x.id]} t={22} /></span>
            <span className="nv-fb-t"><b>{x.nome}</b><small>{x.desc}</small></span>
            <span className="nv-fb-chave" aria-hidden="true"><i /></span>
          </button>
        )
      })}
    </div>
  )
}

export function Assuntos({ f, classe }: { f: F; classe: string }) {
  return (
    <ol className={classe}>
      {f.assuntos.map((a, i) => (
        <li key={a}>
          <span className="nv-mono">{String(i + 1).padStart(2, '0')}</span>
          <b>{a}</b>
          {i > 0 && <button type="button" className="toque" onClick={() => f.subir(i)} aria-label={`Subir ${a}`}><Ic n="baixo" t={16} /></button>}
          <button type="button" className="toque" onClick={() => f.tirar(a)} aria-label={`Tirar ${a}`}><Ic n="fechar" t={16} /></button>
        </li>
      ))}
    </ol>
  )
}

export function Sugestoes({ f, classe, max = 8 }: { f: F; classe: string; max?: number }) {
  if (!f.sugestoes.length) return null
  return (
    <div className={classe} role="group" aria-label="Sugestões de assunto">
      {f.sugestoes.slice(0, max).map((s) => <button type="button" key={s} className="toque" onClick={() => f.pôr(s)}><Ic n="somar" t={14} w={2.2} />{s}</button>)}
    </div>
  )
}

export function Perguntas({ f, classe }: { f: F; classe: string }) {
  if (!f.perguntas.length) return null
  return (
    <ul className={classe}>
      {f.perguntas.map((p, i) => (
        <li key={i}><span>{p}</span><small>Sim · Não · Não se aplica</small>
          <button type="button" className="toque" onClick={() => f.tirarPergunta(i)} aria-label={`Tirar a pergunta ${p}`}><Ic n="fechar" t={16} /></button>
        </li>
      ))}
    </ul>
  )
}

export const resumo = (f: F) => {
  const n = f.assuntos.length
  return n ? `Começar com ${n} ${n === 1 ? 'assunto' : 'assuntos'}` : 'Crie ao menos 1 assunto'
}
