// Travas contra erros que já foram corrigidos (dono, 11/12: "a cada correção, um robô ou vigia não deixa mais aquele erro voltar").
// Roda depois do build, na Central de robôs e antes de cada publicação; se uma trava falhar, a publicação não acontece.
// Cada trava diz o erro que ela segura e quando ele foi corrigido.
import { readFileSync } from 'node:fs'
import { tendenciaDe } from '../src/novo/tendencia.ts'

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
]
let ruim = 0
for (const t of travas) {
  if (t.falhou()) { ruim++; console.error(`TRAVA: o erro voltou — ${t.erro}`) } else console.log(`ok — ${t.erro}`)
}
process.exit(ruim ? 1 : 0)
