// Travas contra erros que já foram corrigidos (dono, 11/12: "a cada correção, um robô ou vigia não deixa mais aquele erro voltar").
// Roda depois do build, na Central de robôs e antes de cada publicação; se uma trava falhar, a publicação não acontece.
// Cada trava diz o erro que ela segura e quando ele foi corrigido.
import { readFileSync } from 'node:fs'
import { tendenciaDe } from '../src/novo/tendencia.ts'
import { distanciaM, pontosDaUnidade, referenciaDoLocal } from '../src/lib/referencia.ts'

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
]
let ruim = 0
for (const t of travas) {
  if (t.falhou()) { ruim++; console.error(`TRAVA: o erro voltou — ${t.erro}`) } else console.log(`ok — ${t.erro}`)
}
process.exit(ruim ? 1 : 0)
