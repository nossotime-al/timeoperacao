// 13/12 (dono): trava da "Entrar como" no Time em Campo (o dono entrando como um usuário pelo Time ADM).
// Cada linha confere que uma proteção continua no código; se alguma sumir, a publicação para.
import { readFileSync } from 'node:fs'

const ler = (f) => { try { return readFileSync(new URL('../' + f, import.meta.url), 'utf8') } catch { return '' } }
const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
const tem = (f, ...re) => { const t = ler(f); return Boolean(t) && re.every((r) => r.test(t)) }

trava('A marca da aba roda antes de tudo (primeiro import)', /^(?:\/\/.*\n)*import '\.\.\/lib\/espelhoAba'/.test(ler('src/novo/main.tsx')) && /montarFaixaEspelho\(\)/.test(ler('src/novo/main.tsx')))
trava('Login da entrada fica só na aba (não mexe no login do dono)', tem('src/lib/firebase.ts', /ABA_ESPELHO \? initializeAuth\(app, \{ persistence: browserSessionPersistence/))
trava('Escolhas feitas na entrada não mudam o aparelho do dono', tem('src/lib/espelhoAba.ts', /defineProperty\(window, 'localStorage'/))
trava('Fila sem internet da entrada não se mistura com a do aparelho', tem('src/lib/offline.ts', /function abrir\(\): Promise<IDBDatabase \| null> \{\n(?:\s*\/\/.*\n)?\s*if \(ABA_ESPELHO\) return Promise\.resolve\(null\)/))
trava('Na entrada a pessoa não aparece online', tem('src/lib/presenca.ts', /ligarPresenca\(uid: string\): \(\) => void \{\n\s*if \(emEspelho\(\)\) return/))
trava('Na entrada os avisos da pessoa não vão para o aparelho do dono', tem('src/lib/push.ts', /registrarPush\(uid: string\) \{\n\s*if \(emEspelho\(\)\) return/))
trava('Senha de 6 dígitos na entrada: a do dono; nunca cria para a pessoa', tem('src/novo/apagar.ts', /if \(emEspelho\(\)\) return true/, /if \(emEspelho\(\)\) throw new Error\(/))
trava('Sair, na entrada, fecha a entrada (e não o login da pessoa)', tem('src/lib/armazenamento.ts', /export const sair = async \(\) => \{ if \(emEspelho\(\)\) return sairDoEspelho\(\)/))
trava('Ir para o Nosso Time de dentro da entrada continua na entrada', tem('src/lib/passe.ts', /\(emEspelho\(\) \? '&espelho=1' : ''\)/))
trava('Faixa da entrada sempre visível, com Sair e prazo', tem('src/novo/FaixaEspelho.tsx', /sairDoEspelho\('botao'\)/, /fecha em \{falta\(restam\)\}/) && tem('src/lib/espelho.ts', /sairDoEspelho\('prazo'\)/))

// Dono 22/12: a cápsula do Time ADM no alto cobria os controles; fica embaixo, no meio, acima da barra do celular.
trava('Cápsula da entrada fica embaixo, sem cobrir os controles do alto', tem('src/novo/faixaEspelho.css', /\.fe-capsula \{ bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 14px\)/, /@media \(max-width: 760px\) \{ \.fe-capsula \{ bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 84px\)/) && !/\.fe-capsula \{[^}]*\btop:/.test(ler('src/novo/faixaEspelho.css')))

// dono 22/12: "No time Adm entra sem senha em tudo, sem exceção": na entrada pelo Time ADM, apagar não pede senha
trava('Na entrada pelo Time ADM, apagar não pede a senha de 6 dígitos', tem('src/novo/ApagarComSenha.tsx', /const semSenha = emEspelho\(\)/, /const pronto = semSenha \|\|/, /\{!semSenha && <div className=\{'ap-senha'/))

// dono 22/12: "tentei entrar pela secretaria do estado não consegui" (vale para todos os perfis ativos): pelo Time ADM, a lista
// de secretarias é só a escolhida no Time ADM (nunca a guardada no aparelho do dono) e o app fica nela
trava('Entrada pelo Time ADM abre e fica na secretaria escolhida (lista só com ela)', tem('src/lib/armazenamento.ts', /if \(dono && ORGAO_DO_LINK\) \{[\s\S]{0,300}guardarSecretarias\(u\.uid, \[\{ orgao: ORGAO_DO_LINK, nome: nomeV \}\]\)[\s\S]{0,80}usarOrgao\(ORGAO_DO_LINK\)/, /const dono = await visitaAdm\(ORGAO_DO_LINK \|\| ORGAO\)/))

if (falhas.length) { console.error(`\n${falhas.length} trava(s) da "Entrar como" falharam: uma proteção sumiu do código.`); process.exit(1) }
console.log('\nTravas da "Entrar como": todas ok.')
