// Travas contra erros que já foram corrigidos (dono, 11/12: "a cada correção, um robô ou vigia não deixa mais aquele erro voltar").
// Roda depois do build, na Central de robôs e antes de cada publicação; se uma trava falhar, a publicação não acontece.
// Cada trava diz o erro que ela segura e quando ele foi corrigido.
import { readFileSync } from 'node:fs'

const html = readFileSync('dist/index.html', 'utf8')
const travas = [
  {
    erro: 'Entrada do Time em Campo: a trava de segurança do site (CSP) bloqueava código solto na página (corrigido em 11/12)',
    falhou: () => [...html.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\bsrc=/.test(m[1]) && !/application\/(ld\+)?json/.test(m[1])).length > 0,
  },
]
let ruim = 0
for (const t of travas) {
  if (t.falhou()) { ruim++; console.error(`TRAVA: o erro voltou — ${t.erro}`) } else console.log(`ok — ${t.erro}`)
}
process.exit(ruim ? 1 : 0)
