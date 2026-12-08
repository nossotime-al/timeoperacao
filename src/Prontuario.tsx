import { Ajuda } from './Ajuda'
import { prontuarioDaUnidade, reincidenciasDaUnidade, tempoMedioResposta } from './lib/prontuario'
import type { Chamado } from './lib/chamados'
import type { Unidade, Vistoria } from './lib/modelo'

/** Prontuário da unidade: só leitura. Mostra a história da escola a partir do que já existe no sistema. */
export function Prontuario({ unidade, vistorias, chamados }: { unidade: Unidade; vistorias: Vistoria[]; chamados: Chamado[] }) {
  const fatos = prontuarioDaUnidade(unidade.id, vistorias, chamados)
  const media = tempoMedioResposta(unidade.id, chamados)
  const reinc = reincidenciasDaUnidade(unidade.id, chamados)
  return (
    <section className="prontuario">
      <h2>Prontuário · {unidade.name}<Ajuda chave="prontuario" /></h2>
      {chamados.length > 0 && <p className="dica">
        {media !== null ? `Tempo médio de resposta: ${media} dia(s)` : ''}{reinc ? ` · ${reinc} reincidência(s)` : ''}
      </p>}
      <ol className="linha-tempo">
        {fatos.length === 0 && <li>Nenhum registro ainda.</li>}
        {fatos.map((f) => (
          <li key={f.tipo + f.ref + f.em} className={f.tipo}>
            <small>{f.em ? new Date(f.em).toLocaleDateString('pt-BR') : '—'}</small> {f.texto}
          </li>
        ))}
      </ol>
    </section>
  )
}
