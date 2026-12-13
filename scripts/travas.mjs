// Travas contra erros que já foram corrigidos (dono, 11/12: "a cada correção, um robô ou vigia não deixa mais aquele erro voltar").
// Roda depois do build, na Central de robôs e antes de cada publicação; se uma trava falhar, a publicação não acontece.
// Cada trava diz o erro que ela segura e quando ele foi corrigido.
import { readFileSync, readdirSync } from 'node:fs'
import { tendenciaDe } from '../src/novo/tendencia.ts'
import { distanciaM, pontosDaUnidade, referenciaDoLocal } from '../src/lib/referencia.ts'
import { assinaturaValida, cnpjValido, falado, formatarCnpj, juntar, partesDe, situacaoNotif, textoNotificacao } from '../src/novo/notificacaoRegras.ts'

const html = readFileSync('dist/index.html', 'utf8')
const travas = [
  {
    erro: 'Entrada do Time em Campo: a trava de segurança do site (CSP) bloqueava código solto na página (corrigido em 11/12)',
    falhou: () => [...html.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\bsrc=/.test(m[1]) && !/application\/(ld\+)?json/.test(m[1])).length > 0,
  },
  {
    erro: 'Início do Time em Campo: cliente sem vistorias fazia o gráfico de tendência receber números inválidos (corrigido em 11/12)',
    falhou: () => [tendenciaDe([]), tendenciaDe([{ data: '2000-01-01', nota: 'Bom' }]), tendenciaDe([{ data: '2999-01-01', nota: 'Bom' }])].flat().some((n) => !Number.isFinite(n)),
  },
  {
    erro: 'Nova vistoria (todo o Time em Campo): quem estava em outra cidade aparecia "no local", porque o ponto do local vinha de vistorias antigas e não do endereço do cadastro (corrigido em 13/12)',
    falhou: () => {
      const escola = { lat: -9.6498, lng: -35.7089 }, saoPaulo = { lat: -23.5505, lng: -46.6333 }, aoLado = { lat: -9.6501, lng: -35.7091 }
      const vistorias = [
        { unit_id: 7, chegada: { ...saoPaulo, fora: true }, photos: [saoPaulo, saoPaulo] }, // chegada fora: nem ela nem as fotos contam
        { unit_id: 7, chegada: { ...saoPaulo, fora: false }, photos: [] }, // chegada gravada com o ponto errado
        { unit_id: 7, photos: [aoLado] }, // vistoria antiga, sem chegada
      ]
      const pts = pontosDaUnidade(vistorias, 7)
      const comEndereco = referenciaDoLocal(escola, pts)
      const longeDoEndereco = !comEndereco || distanciaM(saoPaulo, comEndereco.ponto) <= 300
      const pertoDoEndereco = !comEndereco || distanciaM(aoLado, comEndereco.ponto) > 300
      const fotosDeFora = pts.length !== 2
      const semNada = referenciaDoLocal(null, []) !== null
      const semEnderecoNaoConfere = referenciaDoLocal(null, [saoPaulo, saoPaulo]) !== null
      return longeDoEndereco || pertoDoEndereco || fotosDeFora || semNada || semEnderecoNaoConfere
    },
  },
  // ---------------------------------------------------------------- Notificação da Vigilância Sanitária (13/12)
  {
    erro: 'Notificação da Vigilância: o app nunca dá a notificação por assinada sem o traço feito pela própria pessoa no aparelho (13/12)',
    falhou: () => {
      const png = 'data:image/png;base64,' + 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      const base = { numero: '1/2026', campos: { razao: 'Empresa Exemplo Ltda', cnpj: '11.222.333/0001-81', endereco: 'Rua A, 1' }, quando: '2026-12-13T17:52:00Z', legislacao: 'RDC 216/2004', motivo: 'Lixeira sem tampa na cozinha.', senhoria: 'Fulano de Tal', prazo: '15', localCiencia: 'Maceió', anexos: [], criada: '', mudada: '' }
      const ass = (x) => ({ nome: 'Fulano de Tal', png, em: '2026-12-13T18:00:00Z', ...x })
      const casos = [
        situacaoNotif(base).pronta, // sem assinatura nenhuma
        situacaoNotif({ ...base, tecnico: ass() }).pronta, // falta a ciência do notificado
        situacaoNotif({ ...base, tecnico: ass({ png: '' }), notificado: ass() }).pronta, // técnico sem traço
        situacaoNotif({ ...base, tecnico: ass({ png: 'https://exemplo/assinatura.png' }), notificado: ass() }).pronta, // imagem que não veio do aparelho
        situacaoNotif({ ...base, tecnico: ass(), notificado: ass({ nome: ' ' }) }).pronta, // sem o nome de quem assinou
        assinaturaValida(undefined), assinaturaValida(null),
      ]
      const fonte = readFileSync('src/novo/Notificacao.tsx', 'utf8')
      const nova = fonte.slice(fonte.indexOf('export function novaNotificacao'), fonte.indexOf('\n}\n', fonte.indexOf('export function novaNotificacao')))
      const preencheAssinatura = /\b(tecnico|notificado|recusa)\s*:/.test(nova)
      const valeComAsDuas = situacaoNotif({ ...base, tecnico: ass(), notificado: ass() }).pronta
      const valeComRecusa = situacaoNotif({ ...base, tecnico: ass(), recusa: '2026-12-13T18:01:00Z' }).pronta
      return casos.some(Boolean) || preencheAssinatura || !valeComAsDuas || !valeComRecusa
    },
  },
  {
    erro: 'Notificação da Vigilância: os comandos falados do ditado ("vírgula", "ponto final", "dois pontos", "nova linha", "próximo campo") viram pontuação e não ficam escritos (13/12)',
    falhou: () => {
      const a = falado('ferrugem nas prateleiras vírgula alimentos sem rótulo ponto final nova linha lixeira sem tampa', true)
      const b = falado('RDC 216 dois pontos item 4 ponto final', false)
      const c = falado('Maria da Silva próximo campo', false)
      const d = falado('primeira nova linha segunda', false)
      return a.texto !== 'ferrugem nas prateleiras, alimentos sem rótulo.\nLixeira sem tampa' || a.proximo
        || b.texto !== 'RDC 216: item 4.' || !c.proximo || c.texto !== 'Maria da Silva'
        || d.texto.includes('\n') || /linha/.test(d.texto)
        || juntar('', 'texto') !== 'Texto' || juntar('Fim.', 'outro') !== 'Fim. Outro' || juntar('a', ', b') !== 'a, b'
    },
  },
  {
    erro: 'Notificação da Vigilância: CNPJ conferido pelos dígitos da Receita e escrito no formato 00.000.000/0000-00 (13/12)',
    falhou: () => !cnpjValido('11.222.333/0001-81') || cnpjValido('11.222.333/0001-82') || cnpjValido('00.000.000/0000-00') || cnpjValido('123')
      || formatarCnpj('11222333000181') !== '11.222.333/0001-81' || formatarCnpj('1122') !== '1122',
  },
  {
    erro: 'Notificação da Vigilância: dia, mês, ano e hora saem no horário de Maceió, e não no do servidor ou do aparelho (13/12)',
    falhou: () => {
      const p = partesDe('2026-12-13T02:30:00Z') // 23h30 do dia 12 em Maceió
      const q = partesDe('2026-01-01T12:05:00Z')
      return p.dia !== '12' || p.mes !== 'dezembro' || p.ano !== '2026' || p.hora !== '23:30' || p.data !== '12/12/2026' || q.mes !== 'janeiro' || q.hora !== '09:05'
    },
  },
  {
    erro: 'Notificação da Vigilância: o texto oficial do formulário sai inteiro, com espaço em branco onde falta e nunca "undefined" (13/12)',
    falhou: () => {
      const vazio = textoNotificacao({ numero: '', campos: {}, quando: '2026-12-13T17:52:00Z', legislacao: '', motivo: '', senhoria: '', prazo: '', localCiencia: '', anexos: [], criada: '', mudada: '' })
      const t = [vazio.abertura, vazio.motivo, vazio.fecho].join(' ')
      return /undefined|null|NaN/.test(t) || !t.includes('FISCALIZAÇÃO E CONTROLE SANITÁRIO') || !t.includes('03 (três) vias')
        || !t.includes('Processo Administrativo Sanitário') || !t.includes('NOTIFICAMOS v. senhoria') || !t.includes('às 14h52')
    },
  },
  {
    erro: 'Notificação da Vigilância: o PDF no formato oficial está no site publicado (13/12)',
    falhou: () => !readdirSync('dist/assets').some((f) => /^pdfNotificacao-.+\.js$/.test(f)),
  },
]
let ruim = 0
for (const t of travas) {
  if (t.falhou()) { ruim++; console.error(`TRAVA: o erro voltou — ${t.erro}`) } else console.log(`ok — ${t.erro}`)
}
process.exit(ruim ? 1 : 0)
