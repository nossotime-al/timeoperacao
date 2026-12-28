// Travas contra erros que já foram corrigidos (dono, 11/12: "a cada correção, um robô ou vigia não deixa mais aquele erro voltar").
// Roda depois do build, na Central de robôs e antes de cada publicação; se uma trava falhar, a publicação não acontece.
// Cada trava diz o erro que ela segura e quando ele foi corrigido.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
process.removeAllListeners('warning') // o aviso de "recurso experimental" do Node não é falha
// se o arquivo que uma trava confere sumiu ou mudou de forma, a conferência quebra: isso também barra a publicação
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { console.error(`TRAVA: não deu para conferir (${e && e.message}): a publicação não acontece.`); process.exit(1) })
import { tendenciaDe } from '../src/novo/tendencia.ts'
import { distanciaM, pontosDaUnidade, referenciaDoLocal } from '../src/lib/referencia.ts'
import { conferirEntrega } from './trava-entrega.mjs'
import { anteriorDe, anteriorValida, comparar, emOrdem, fraseComparacao } from '../src/novo/comparar.ts'
import { assinaturaValida, cnpjValido, falado, formatarCnpj, juntar, partesDe, situacaoNotif, textoNotificacao } from '../src/novo/notificacaoRegras.ts'

const html = readFileSync('dist/index.html', 'utf8')
// Lê um arquivo do código (vazio se sumiu: aí a trava falha, em vez de quebrar).
const ler = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
// Pega um trecho do código (de "inicio" até a primeira linha que começa com "}") e devolve como função pronta para testar.
const trecho = (f, inicio) => { const t = ler(f), i = t.indexOf(inicio); if (i < 0) return ''; const fim = t.indexOf('\n}', i); return fim < 0 ? '' : t.slice(i, fim + 2) }
const linha = (f, inicio) => { const t = ler(f), i = t.indexOf(inicio); return i < 0 ? '' : t.slice(i, t.indexOf('\n', i)) }
const montar = (ts, nome, ctx = {}) => {
  try { return new Function(...Object.keys(ctx), stripTypeScriptTypes(ts.replace(/^export /gm, '')) + `\nreturn ${nome}`)(...Object.values(ctx)) } catch { return null }
}
const usos = (f, re) => (ler(f).match(re) ?? []).length
const travas = [
  {
    // dono 27/12 ("vem 2, 3 vezes a mesma notificação"): o aviso de inspeção sai uma vez só por aparelho
    erro: 'Aviso de inspeção voltou a repetir (app aberto e servidor juntos, ou "Inspeção começou" ao reabrir o app; corrigido em 27/12)',
    falhou: async () => {
      const pwa = ler('src/lib/pwa.ts'), app = ler('src/App.tsx'), push = ler('src/lib/push.ts')
      return !(/if \(!novo\(v\) \|\| servidorAvisa\(\)\) return/.test(pwa) && /criadaAgora\(v\) && primeiraVezNoAparelho\('insp-' \+ v\.id\)/.test(pwa)
        && /primeiraVezNoAparelho\('insp-ok-' \+ v\.id\)/.test(pwa) && /perfil\.role === 'adm_operacao' && pushNesteAparelho\(perfil\.id\)/.test(app) && /localStorage\.setItem\(CHAVE_PUSH, uid\)/.test(push))
    },
  },
  {
    // dono 27/12 ("Publicar e corrigir"): anexo de um cliente não abre para outro (scripts/trava-anexo.mjs)
    erro: 'Anexo do Time em Campo voltou a abrir por link com chave, para qualquer pessoa (corrigido em 27/12)',
    falhou: async () => { const { conferirAnexo } = await import('./trava-anexo.mjs'); const p = conferirAnexo(new URL('..', import.meta.url).pathname, { modulo: 'src/lib/anexoSeguro.ts', mains: ['src/main.tsx', 'src/novo/main.tsx'], permitidos: ['src/lib/fotoPerfil.tsx'] }); if (p.length) console.error(p.join('\n')); return p.length > 0 },
  },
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
    // o Time Resolve (VITE_APP=resolve) só tem chamados: não leva a notificação, então lá esta conferência não vale
    falhou: () => process.env.VITE_APP !== 'resolve' && !readdirSync('dist/assets').some((f) => /^pdfNotificacao-.+\.js$/.test(f)),
  },
  {
    erro: 'Sigla da Saúde (Início e barra da tarefa): a cidade do fim do nome entrava nas iniciais e a Saúde virava SMSM em vez de SMS (corrigido em 13/12)',
    falhou: () => {
      const f = 'src/novo/operacao.ts'
      const siglaDe = montar([linha(f, 'const escapar'), linha(f, 'const CIDADE_NO_FIM'), trecho(f, 'export function siglaDe')].join('\n'), 'siglaDe', { CFG: { cidade: 'Maceió', uf: 'AL' } })
      if (!siglaDe) return true
      const certo = siglaDe('Secretaria Municipal de Saúde de Maceió') === 'SMS' && siglaDe('Secretaria Municipal de Saúde de Maceió - AL') === 'SMS' &&
        siglaDe('Secretaria Municipal de Educação (SEMED)') === 'SEMED'
      const barraUsaAMesma = /export const sigla = \(nome: string\) => siglaDe\(nome\)/.test(ler('src/Foco.tsx'))
      return !certo || !barraUsaAMesma
    },
  },
  {
    erro: 'Cartão da secretaria (Cockpit, celular): o selo de críticas cobria o "X de Y" em vez de descer para baixo da sigla (corrigido em 13/12)',
    falhou: () => !/\.mx-pasta-tx > b \{[^}]*flex-wrap: wrap/.test(ler('src/novo/mesa.css')),
  },
  {
    erro: 'Tudo que mostra informação abre o detalhe, nas três aparências (Início, Painel, ficha do local, nota da visita e Acessos; corrigido em 13/12): nenhum toque pode sumir',
    falhou: () => {
      const n = 'src/novo/', alvo = /<Alvo\b|<Toque\b/g, bloco = /nv-clica/g
      const minimo = { InicioNovo: [6, 11], PainelNovo: [24, 13], PastaNova: [3, 0], RelNova: [2, 1], AcessosNovo: [1, 1] }
      const faltou = Object.entries(minimo).some(([t, [a, b]]) => usos(n + t + '.tsx', alvo) < a || usos(n + t + '.tsx', bloco) < b)
      const css = ler(n + 'clicavel.css')
      return faltou || !/import '\.\/clicavel\.css'/.test(ler(n + 'main.tsx')) || !/\.nv-clica > \.nv-alvo/.test(css) || !/\.nv-tbt::before/.test(css) || !/:focus-visible/.test(css)
    },
  },
  {
    erro: 'Cockpit: textos em caixa alta (PASTA, CANAL DIRETO, ATIVOS · CONVITES, PÉSSIMO · REGULAR, RAIO N M, + FOTO) voltaram (corrigidos em 13/12)',
    falhou: () => {
      const n = 'src/novo/'
      const voltou = [
        [n + 'PainelNovo.tsx', /rot="PASTA"|PÉSSIMO · \{|REGULAR\{|\.toUpperCase\(\)\}` : ''\}/],
        [n + 'AjustesNovo.tsx', /CANAL DIRETO|ATIVOS · \{|CONVITES</],
        [n + 'PastaNova.tsx', />RAIO \{/],
        [n + 'ColetaNova.tsx', /"\+ FOTO"/],
      ]
      return voltou.some(([f, re]) => !ler(f) || re.test(ler(f)))
    },
  },
  {
    erro: 'Painel e Início: vistorias de locais que não são da área da secretaria (ponto avulso, local da hora, Vigilância) entravam na contagem (corrigido em 11/12)',
    falhou: () => {
      const daArea = montar(trecho('src/novo/painel.ts', 'export function daArea'), 'daArea')
      if (!daArea) return true
      const un = new Map([['saude', [{ id: 'u1' }]]])
      const certo = daArea({ orgao: 'saude', local: { id: 'u1' } }, un) && !daArea({ orgao: 'saude', local: { id: 'x' } }, un) &&
        !daArea({ orgao: 'saude', local: { id: 'u1', avulso: true } }, un) && !daArea({ orgao: 'educ', local: { id: 'u1' } }, un)
      const usado = /daArea\(v, unidades\)/.test(ler('src/novo/painel.ts')) && /if \(u && n\) feitas\.push/.test(ler('src/novo/operacao.ts'))
      return !certo || !usado
    },
  },
  {
    erro: 'Time em Campo abria na secretaria principal apagada ou desativada, em vez de uma em que a pessoa está ativa (corrigido em 10/12)',
    falhou: () => {
      const t = ler('src/lib/armazenamento.ts')
      return !/\(await ativaEm\(principal\)\) === false/.test(t) || !/if \(await ativaEm\(x\.orgao\)\) \{ base = x\.orgao; break \}/.test(t) || !/if \(!lista\.some\(\(x\) => x\.orgao === ORGAO\)\) usarOrgao\(base\)/.test(t)
    },
  },
  {
    erro: 'Estilo Noite e dourado / Azul e violeta / Esmeralda e laranja: cartão "Você está em" e topo da vistoria com letra branca sobre fundo claro (corrigido em 10/12)',
    falhou: () => {
      const t = ler('src/estilos.css')
      return !/:root\[data-estilo=N\] \.onde-estou\{background:var\(--acg\);color:var\(--acx\)\}/.test(t) || !/\[data-estilo=V\],\[data-estilo=E\]\) \.insp-nova\{--nv-navy:var\(--ac\)\}/.test(t)
    },
  },
  {
    erro: 'Apagar rascunho e vistoria só com a senha de 6 dígitos: a regra do banco não deixa apagar a vistoria direto (corrigido em 11/12)',
    falhou: () => {
      try {
        const r = JSON.parse(ler('firebase/database.rules.json'))
        const w = r.rules.orgaos.$orgao.inspecoes.$id['.write']
        return !String(w).startsWith('newData.exists() &&') || !/formatoPin/.test(ler('src/lib/pin.ts')) || !/ApagarComSenha/.test(ler('src/novo/InicioNovo.tsx'))
      } catch { return true }
    },
  },
  {
    erro: 'Sentinela de erros e proteção das telas ligadas nas duas entradas do app; aviso de nova versão com a classe que o robô reconhece (corrigidos em 11/12)',
    falhou: () => {
      const ok = (f) => /ligarSentinela\(\{ app: 'OP'/.test(ler(f)) && /<Protecao>/.test(ler(f))
      const sent = ler('src/lib/sentinela.ts')
      return !ok('src/main.tsx') || !ok('src/novo/main.tsx') || !/className="aviso-versao"/.test(ler('src/Atualizar.tsx')) ||
        !/securitypolicyviolation/.test(sent) || !/console\.error/.test(sent)
    },
  },
  // ---------------------------------------------------------------- Segunda etapa sem SMS (13/12)
  // Dono 13/12: "Mude as segundas etapas por sms e coloque todas por WhatsApp nos 3" e "Coloque por código autenticador tbm".
  {
    erro: 'Entrar em 2 etapas: o código voltou a ir por SMS do Firebase, em vez de WhatsApp (todas as contas) ou app autenticador (13/12)',
    falhou: () => {
      const lib = ler('src/lib/duasEtapas.ts')
      return /RecaptchaVerifier|PhoneAuthProvider|verifyPhoneNumber/.test(lib) || !/cloudfunctions\.net\/codigoWhats'/.test(lib) || !/TotpMultiFactorGenerator\.assertionForSignIn/.test(lib)
    },
  },
  {
    erro: 'Tela do código (entrada nova e convite): voltou a falar de SMS ou perdeu a troca entre WhatsApp e app autenticador (13/12)',
    falhou: () => {
      const nova = trecho('src/novo/EntradaNova.tsx', 'function CodigoEntrada(')
      const antiga = ler('src/DuasEtapas.tsx')
      const ajuda = linha('src/novo/ajudaNova.ts', "    p: 'É a segunda etapa da entrada")
      const semSms = (t) => !/por SMS|do SMS|pelo SMS/.test(t)
      const comAsDuas = (t) => /Usar o app autenticador/.test(t) && /Receber pelo WhatsApp/.test(t) && /pelo WhatsApp/.test(t)
      return !nova || !semSms(nova) || !comAsDuas(nova) || !semSms(antiga) || !comAsDuas(antiga) || !semSms(ajuda) || !/app autenticador/.test(ajuda)
        || !/<CodigoEntrada resolvedor=\{resolvedor\} email=\{email\} senha=\{senha\}/.test(ler('src/novo/EntradaNova.tsx'))
        || !/metodosDe\(resolvedor, email, senha\)/.test(ler('src/Entrada.tsx'))
    },
  },
  // ---------------------------------------------------------------- Correções de 14/12 (dono: "deixe uma trava para não voltar")
  {
    erro: 'Time Resolve (timeresolve.site) voltou a abrir o Time em Campo inteiro em vez de só abrir e resolver chamados (corrigido em 14/12, PR 150)',
    falhou: () => {
      const cfg = ler('scripts/aplicar_config.py'), app = ler('src/App.tsx'), idx = ler('index.html')
      const trocaEntrada = /if os\.environ\.get\("VITE_APP"\) == "resolve":\n    editar\("index\.html", \[\(r'src="\/src\/novo\/main\\\.tsx"', 'src="\/src\/main\.tsx"'\)\]\)/.test(cfg)
      // no Time em Campo a entrada é o app novo (é ela que o build do Resolve troca); no build do Resolve já tem de estar trocada
      const entradaNova = process.env.VITE_APP === 'resolve'
        ? /<script type="module" src="\/src\/main\.tsx"><\/script>/.test(idx) && !/src="\/src\/novo\/main\.tsx"/.test(idx)
        : /<script type="module" src="\/src\/novo\/main\.tsx"><\/script>/.test(idx)
      const soChamados = /if \(RESOLVE\) \{ if \(tela !== 'chamados' && tela !== 'acessos'\)/.test(app) && /RESOLVE \? \{ \.\.\.modsReal, inspecao: false \}/.test(app)
        && /RESOLVE \? <EntradaResolve /.test(app) && /export const RESOLVE = import\.meta\.env\.VITE_APP === 'resolve'/.test(ler('src/lib/app.ts'))
      const nome = /"titulo": "Time Resolve · Chamados"/.test(ler('modelo.resolve.json'))
      return !trocaEntrada || !entradaNova || !soChamados || !nome
    },
  },
  {
    erro: 'Modelo claro (Aurora): ambiente feito deixou de ficar com o botão inteiro verde e o visto branco (corrigido em 14/12, PR 151)',
    falhou: () => {
      const css = ler('src/novo/colecn.css')
      return !/\.au-cficha\.ok \{ background: #087A47; border-color: #087A47; color: #fff/.test(css) || !/\.au-cficha\.ok svg, \.au-cficha\.ok \.nv-mono \{ color: #fff \}/.test(css)
    },
  },
  {
    erro: 'Modelo claro (Aurora): alguma tela perdeu o botão de voltar — Rascunhos, Mais, Painel, Vistorias, Nova vistoria, ficha do local, folhas e Ajustes (corrigido em 14/12, PR 151)',
    falhou: () => {
      const ini = ler('src/novo/InicioNovo.tsx'), pasta = ler('src/novo/PastaNova.tsx'), painel = ler('src/novo/Painel.tsx'), pn = ler('src/novo/PainelNovo.tsx'), aj = ler('src/novo/AjustesNovo.tsx')
      const voltaInicio = /<div className="au-folha-cab"><button type="button" className="au-icbt toque" aria-label="Voltar ao Início" onClick=\{fechar\}><Ic n="voltar"/
      const rascunhosEMais = voltaInicio.test(ini) && /<div className="au-folha-cab au-folha-volta"><button type="button" className="au-icbt toque" aria-label="Voltar ao Início" onClick=\{fechar\}><Ic n="voltar"[\s\S]{0,80}<h2>Mais<\/h2>/.test(ini)
      const topoAu = /aria-label=\{x === 'fechar' \? 'Voltar ao Início' : 'Voltar'\} onClick=\{p\.voltar\}><Ic n="voltar"/.test(pasta)
      const ficha = /aria-label="Voltar para a lista" onClick=\{fechar\}><Ic n="voltar"/.test(pasta)
      const folhas = /linha === 1\s*\n?\s*\? <button type="button" className="nv-p-voltar toque"[\s\S]{0,120}Voltar<\/button>/.test(painel)
      const painelTopo = /aria-label="Voltar ao Início" onClick=\{k\.voltar\}><Ic n="voltar"/.test(pn)
      const ajustes = /\{linha === 1 && <button type="button" className="au-icbt ajn-volta toque" aria-label="Voltar"/.test(aj)
      return !(rascunhosEMais && topoAu && ficha && folhas && painelTopo && ajustes)
    },
  },
  {
    erro: 'Atualizar: voltou a ser fraco — tem de ter animação de tela inteira em cada tema (Claro, Cockpit, Marca) e durar pelo menos 2,4 s (corrigido em 14/12, PR 152)',
    falhou: () => {
      const at = ler('src/novo/Atualizar.tsx'), css = ler('src/novo/atualizar-anim.css')
      const minimo = Number((at.match(/const MINIMO = (\d+)/) ?? [])[1])
      return !(minimo >= 2400) || !/import '\.\/atualizar-anim\.css'/.test(at)
        || !/const tema = pele\.startsWith\('ck'\) \? 'ck' : pele\.startsWith\('mc'\) \? 'mc' : 'au'/.test(at)
        || !/createPortal\(<AnimacaoAtualizar tema=\{tema\}/.test(at) || !['.aa-au ', '.aa-ck ', '.aa-mc '].every((c) => css.includes(c))
        || !/<BotaoAtualizar /.test(ler('src/novo/InicioNovo.tsx')) || !/<BotaoAtualizar /.test(ler('src/novo/PainelNovo.tsx'))
    },
  },
  {
    erro: 'Senha de 6 dígitos: o app voltou a gravar ou ler o resumo em pins/{uid} — tem de pedir ao servidor (função senhaSeis) (corrigido em 14/12)',
    falhou: () => {
      const pin = ler('src/lib/pin.ts'), ap = ler('src/novo/apagar.ts')
      return !/cloudfunctions\.net\/senhaSeis'/.test(pin) || !/acao: 'criar'/.test(pin) || !/acao: 'conferir'/.test(pin)
        || /(set|update|remove)\(\s*ref\([^)]*`pins\//.test(pin + ap) || /pins\/\$\{[^}]+\}\/(hash|salt|erros)/.test(pin + ap)
    },
  },
  {
    erro: 'Esqueci a senha de 6 dígitos: tem de pedir a senha de entrar e nunca aparecer no Entrar como (corrigido em 14/12)',
    falhou: () => {
      const ap = ler('src/novo/apagar.ts'), tela = ler('src/novo/ApagarComSenha.tsx')
      return !/reauthenticateWithCredential\(u, EmailAuthProvider\.credential\(u\.email, senhaLogin\)\)/.test(ap) || !/await trocarPin\(null, pin\)/.test(ap)
        || !/if \(emEspelho\(\)\) throw new Error\('Na entrada como outra pessoa não dá para trocar/.test(ap)
        || !/\{!criando && fase !== 'checando' && !emEspelho\(\) && <button/.test(tela) || !/await trocarSenhaEsqueci\(senhaLogin, pin\)/.test(tela)
        || !/\(!esqueci \|\| Boolean\(senhaLogin\)\)/.test(tela)
    },
  },
  {
    erro: 'Foto do perfil (dono 14/12): a pessoa troca a foto em Ajustes > Seu perfil (Time em Campo) e no menu > Meu perfil (Time Resolve); recortada e reduzida no aparelho (512 px) e mostrada no lugar das iniciais',
    falhou: () => {
      const f = ler('src/lib/fotoPerfil.tsx'), aj = ler('src/novo/AjustesNovo.tsx'), app = ler('src/App.tsx'), st = ler('firebase/storage.rules')
      const bloco = st.slice(st.indexOf('match /perfis/{uid}/{arquivo}'), st.indexOf('\n    }', st.indexOf('match /perfis/{uid}/{arquivo}')))
      return !/LADO_FOTO = 512/.test(f) || !/toBlob\(ok, 'image\/jpeg'/.test(f) || !/`perfis\/\$\{uid\}\/\$\{Date\.now\(\)\}\.jpg`/.test(f) || !/ref\(db, `fotos\/\$\{uid\}`\)/.test(f)
        || !/<TrocarFoto uid=\{auth\.currentUser\.uid\}/.test(aj) || usos('src/novo/AjustesNovo.tsx', /<FotoOu uid=\{auth\.currentUser\?\.uid\}>/g) < 3
        || !/<TrocarFoto uid=\{perfil\.id\}/.test(app) || !/<FotoOu uid=\{perfil\.id\}>/.test(app)
        || !/allow create, update: if request\.auth != null && request\.auth\.uid == uid\s+&& request\.resource\.size < 1024 \* 1024/.test(bloco)
    },
  },
  // Revisão de 14/12 (dono: "revise todos os pedidos de salvar ou gerar relatórios... corrija e já crie uma trava")
  {
    erro: 'Salvar PDF/arquivo: todo botão passa por src/lib/entregarArquivo.ts (no iPhone o PDF demorado não abria o Compartilhar e o download não fazia nada) (corrigido em 14/12)',
    falhou: () => {
      const proibidos = []
      const varrer = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const c = `${d}/${f.name}`; if (f.isDirectory()) varrer(c); else if (/\.(ts|tsx)$/.test(f.name) && c !== 'src/lib/entregarArquivo.ts') { const t = ler(c); if (/\.download\s*=/.test(t) || /navigator\.share\(|nav\.share\(/.test(t)) proibidos.push(c) } } }
      varrer('src')
      if (proibidos.length) console.error('   baixam ou compartilham por conta própria:', proibidos.join(', '))
      return proibidos.length > 0 || usos('src/novo/Relatorio.tsx', /entregarArquivo\(/g) < 1 || usos('src/novo/Notificacao.tsx', /entregarArquivo\(/g) < 1
        || usos('src/novo/Painel.tsx', /entregarArquivo\(/g) < 1 || usos('src/App.tsx', /entregarArquivo\(/g) < 2 || usos('src/novo/agenda.ts', /entregarArquivo\(/g) < 1
    },
  },
  {
    erro: 'Salvar PDF no iPhone: se o Compartilhar for recusado, aparece o cartão "Seu arquivo está pronto" com botão (testado com um celular de mentira) (corrigido em 14/12)',
    falhou: async () => { const e = await conferirEntrega(ler('src/lib/entregarArquivo.ts')); e.forEach((x) => console.error('   ' + x)); return e.length > 0 },
  },
  {
    erro: 'Relatório de chamados (Time Resolve): a capa (logo, título, data) sumia do PDF porque era um <header>, que a impressão esconde (corrigido em 14/12)',
    falhou: () => { const f = ler('src/RelatorioGeral.tsx'); return /<header\b/.test(f) || !/<div className="rel-capa">/.test(f) || !/header\s*,|\{header\b|header\{display:none/.test(ler('src/estilo.css') + 'header{display:none') },
  },
  {
    erro: 'Relatório de chamados no estilo Noite: números e tabelas brancos no fundo branco (a folha agora é sempre clara) (corrigido em 14/12)',
    falhou: () => { const c = ler('src/visual.css'); const r = (c.match(/\.rel-overlay \.rel-folha \{([^}]*)\}/) ?? [])[1] ?? ''; return !/--card:#fff/.test(r) || !/--ink:#0f172a/.test(r) || !/--muted:#475569/.test(r) || !/color:#0f172a/.test(r) },
  },
  {
    erro: 'Salvar PDF do relatório de chamados (Time Resolve): no iPhone a impressão não gerava arquivo e a pessoa acabava mandando texto pelo WhatsApp; agora gera o arquivo PDF (src/lib/pdfDaFolha.ts) (corrigido em 14/12)',
    falhou: () => {
      const r = ler('src/RelatorioGeral.tsx'), pf = ler('src/lib/pdfDaFolha.ts')
      return !/onClick=\{\(\) => void pdf\(\)\}[^>]*>Salvar PDF<\/button>/.test(r)
        || !/await entregarArquivo\(await pdfDaFolha\(folha\.current, d\.titulo\), nomeDoPdf\(d\.titulo\), 'application\/pdf'\)/.test(r)
        || !/<article className="rel-folha" ref=\{folha\}>/.test(r) || (r.match(/\bprint\(\)/g) ?? []).length !== 1
        || !/import\('html2canvas-pro'\)/.test(pf) || !/doc\.embedJpg/.test(pf) || !/svgParaPng/.test(pf)
    },
  },
  {
    erro: 'Comparação com a visita anterior (sugestão 30): as contas de melhorou, piorou, igual e novo, a ordem (o que piorou primeiro), o índice e o nome com ou sem acento (feito em 15/12)',
    falhou: () => {
      const ant = { vid: 'v1', dia: '2026-10-14', por: 'A', modo: 'vistoria', conferencia: { p1: 'Não', p2: 'Sim' },
        itens: [{ nome: 'Sala 1', situacao: 'Péssimo' }, { nome: 'Cozinha', situacao: 'Regular' }, { nome: 'Pátio', situacao: 'Bom' }, { nome: 'Banheiro', situacao: 'Bom' }] }
      const amb = (nome, situacao) => ({ nome, ia: { situacao, descricao: '' } })
      const d = { ambientes: [amb('sala 1 ', 'Bom'), amb('Cozinha', 'Péssimo'), amb('PATIO', 'Bom'), amb('Biblioteca', 'Regular'), { nome: 'Sem nota' }], conferencia: { p1: 'Sim', p2: 'Não' } }
      const c = comparar(d, [{ id: 'p1', t: '1' }, { id: 'p2', t: '2' }], ant)
      const o = emOrdem(c).map((x) => x.mudanca).join(',')
      return c.melhorou !== 1 || c.piorou !== 1 || c.igual !== 1 || c.novos !== 1 || c.saiu.length !== 1 || c.saiu[0].nome !== 'Banheiro'
        || o !== 'piorou,melhorou,novo,igual' || c.pontosAntes !== 38 || c.pontosAgora !== 38
        || c.conferencia.find((x) => x.id === 'p1').mudanca !== 'melhorou' || c.conferencia.find((x) => x.id === 'p2').mudanca !== 'piorou'
        || !/14\/10\/2026/.test(fraseComparacao(c)) || !/Cozinha/.test(fraseComparacao(c))
    },
  },
  {
    erro: 'Comparação com a visita anterior (sugestão 30): escolhe a última visita concluída do mesmo local, antes desta, do mesmo tipo quando houver; nunca um rascunho, outra escola ou a própria visita (feito em 15/12)',
    falhou: () => {
      const v = (id, unit_id, dia, status, modo, sit = 'Bom') => ({ id, unit_id, inspected_on: dia, status, inspector: id, rooms: [{ id: 'r', name: 'Sala', situacao: sit }], ...(modo ? { coleta: { modo } } : {}) })
      const lista = [v('velha', 7, '2026-08-01', 'completed', 'vistoria'), v('certa', 7, '2026-11-20', 'completed', null), v('obra', 7, '2026-12-01', 'completed', 'fiscalizacao'),
        v('rascunho', 7, '2026-12-10', 'draft', 'vistoria'), v('outra', 8, '2026-12-12', 'completed', 'vistoria'), v('depois', 7, '2026-12-20', 'completed', 'vistoria'), v('atual', 7, '2026-12-15', 'completed', 'vistoria')]
      const a = anteriorDe(lista, 7, 'vistoria', 'atual', '2026-12-15T09:00:00-03:00')
      const b = anteriorDe(lista, 7, 'auditoria', 'atual', '2026-12-15T09:00:00-03:00')
      return a?.vid !== 'certa' || b?.vid !== 'obra' || anteriorDe(lista, 9, 'vistoria', 'x', '2026-12-15') !== null
        || anteriorValida({ vid: 'x', dia: 'ontem', itens: [] }) !== null || anteriorValida(a)?.vid !== 'certa'
    },
  },
  {
    erro: 'Comparação com a visita anterior (sugestão 30, desenho B): o cartão "Antes e agora" nas três notas, a anterior buscada e guardada na visita, a seção no PDF, a linha no WhatsApp, o código do documento e o índice unit_id nas regras (feito em 15/12)',
    falhou: () => {
      const rel = ler('src/novo/RelNova.tsx'), col = ler('src/novo/useColeta.ts'), nuv = ler('src/novo/nuvem.ts'), pdf = ler('src/novo/pdfNovo.ts'), r = ler('src/novo/relatorio.ts'), cmp = ler('src/novo/Comparacao.tsx')
      const regras = JSON.parse(ler('firebase/database.rules.json') || '{}')
      return usos('src/novo/RelNova.tsx', /<ComparacaoNota k=\{k\} \/>/g) !== 3 || usos('src/novo/RelNova.tsx', /data-cv=\{chaveItem\(a\.nome\)\}/g) !== 3
        || !/return <CartaoB c=\{c\} \/>/.test(cmp) || !/anteriorDoBanco\(d\.orgao, Number\(local\.unidade\?\.id\)/.test(col) || !/x\.concluida \|\| x\.anterior !== undefined \? x/.test(col)
        || !/anterior: d\.anterior \?\? undefined/.test(nuv) || !/orderByChild\('unit_id'\), equalTo\(unitId\)/.test(nuv)
        || !/titulo_\('Comparação com a visita anterior'\)/.test(pdf) || !/\.\.\.\(d\.anterior \? \{ anterior: d\.anterior\.vid \} : \{\}\)/.test(r)
        || !/if \(cmp\) linhas\.push\('', fraseComparacao\(cmp\)\)/.test(r) || !/import '\.\/comparacao\.css'/.test(ler('src/novo/main.tsx')) || !rel
        || JSON.stringify(regras?.rules?.orgaos?.$orgao?.inspecoes?.['.indexOn']) !== '["unit_id"]'
    },
  },
  {
    erro: 'Nenhum texto visível da inspeção fala em IA, Gemini ou crédito: a nota é "nota do time" e a análise é "análise do time" (dono 16/12)',
    falhou: () => {
      const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
      const arqs = ['src/App.tsx', 'src/Conversa.tsx', 'src/Formulario.tsx', 'src/lib/ajuda.ts', 'src/lib/iaVistoria.ts', 'src/novo/Coleta.tsx', 'src/novo/ColetaNova.tsx',
        'src/novo/FabricaNova.tsx', 'src/novo/InicioNovo.tsx', 'src/novo/PastaNova.tsx', 'src/novo/RelNova.tsx', 'src/novo/Relatorio.tsx', 'src/novo/ajudaNova.ts',
        'src/novo/coleta.ts', 'src/novo/nuvem.ts', 'src/novo/pdfNovo.ts', 'src/novo/useColeta.ts']
      return arqs.some((f) => semComentario(ler(f)).split('\n').some((l) => /\bIA\b|\bGemini\b|gasta[m]? cr[eé]dito/.test(l)))
        || !ler('src/novo/ColetaNova.tsx').includes("'Ver a nota do time' : 'Pedir a nota do time'")
    },
  },  {
    erro: 'Rostos borrados em toda foto, no celular, antes do carimbo e antes de guardar ou enviar, com o detector no próprio site e a CSP liberando só o WebAssembly; teste de verdade no navegador na Central (sugestão 35, 20/12)',
    falhou: () => {
      const img = ler('src/lib/imagem.ts'), ro = ler('src/lib/rostos.ts'), csp = ler('seguranca.vite.ts'), cr = ler('.github/workflows/central-robos.yml')
      const carimbo = img.slice(img.indexOf('async function desenharCarimbo'))
      const desenha = carimbo.indexOf('g.drawImage(img, 0, 0, c.width, c.height)'), borra = carimbo.indexOf('await borrarRostos(c)'), texto = carimbo.indexOf('g.fillText(')
      return !(desenha > 0 && borra > desenha && texto > borra) || !/export async function carimbarComDados[\s\S]*?desenharCarimbo\(/.test(img)
        || !/vision_wasm_internal\.wasm\?url/.test(ro) || !/rostos-blaze\.tflite\?url/.test(ro) || /https?:\/\/(storage|cdn|unpkg)/.test(ro) || !existsSync('src/lib/rostos-blaze.tflite')
        || !/script-src 'self' 'wasm-unsafe-eval' /.test(csp) || /'unsafe-eval'/.test(csp)
        || !/prepararRostos\(\)/.test(ler('src/novo/useColeta.ts')) || !/node robo\/teste-rostos\/rodar\.mjs/.test(cr)
    },
  },
  {
    erro: 'Apoio de outra secretaria: só pede quem tem a autoridade dada no Time ADM (Acessos > Cobrar apoio) ou é ADM da secretaria (dono 21/12)',
    falhou: () => {
      const op = ler('src/novo/operacao.ts'), co = ler('src/novo/Coleta.tsx'), cn = ler('src/novo/ColetaNova.tsx'), ap = ler('src/novo/Apoio.tsx')
      const regras = JSON.parse(ler('firebase/database.rules.json') || '{}')?.rules?.orgaos?.$orgao?.usuarios?.$uid?.['.write'] ?? ''
      return !/apoio: dono \|\| eu\?\.role === 'adm_operacao' \|\| eu\?\.cobra_apoio === true/.test(op)
        || !/export const podeApoio = \(k: K\) => k\.pasta\.apoio === true/.test(co) || !/if \(!n && !podeApoio\(k\)\) return null/.test(co)
        || !/\{podeApoio\(k\) && <button type="button" className="nv-c-apoio-bt/.test(co)
        || !/if \(!podeApoio\(k\)\) return n \?/.test(cn)
        || !/const pode = k\.pasta\.apoio === true/.test(ap) || !/if \(!pronto \|\| !pode\) return/.test(ap) || !/\{!novo && pode && /.test(ap)
        || !regras.includes("!newData.child('cobra_apoio').exists()")
    },
  },
  {
    erro: 'Pacotão (dono 21/12): a conta do dono logada direto no Time em Campo virava ADM de qualquer cliente; agora só a entrada do Time ADM (marca adm) dá essa visão',
    falhou: () => {
      const ar = ler('src/lib/armazenamento.ts'), op = ler('src/novo/operacao.ts'), es = ler('src/lib/espelho.ts')
      return /DONO_EMAIL/.test(ar + op) || !/const dono = await visitaAdm\(/.test(ar) || !/const dono = await visitaAdm\(ORGAO\)/.test(op)
        || !/e\.adm === true && e\.app === 'op' && e\.org === org && e\.ate > Date\.now\(\)/.test(es)
    },
  },
  // ---------------------------------------------------------------- layouts novos do Nosso Time (dono 27/12)
  {
    erro: 'Layouts novos (dono 27/12): Aurora, Cockpit e Marca continuam como estão, com o Início de cada um, ao lado dos nove layouts novos',
    falhou: () => {
      const li = ler('src/novo/linha.ts'), ini = ler('src/novo/InicioNovo.tsx')
      const linhas = [...li.matchAll(/\{ n: (\d), nome: '([^']+)'/g)].map((m) => m[1] + m[2]).join('|')
      return linhas !== '1Claro|2Escuro|3Cor do cliente' || !/else if \(linha === 2\) corpo = <Cockpit/.test(ini) || !/else if \(linha === 3\) corpo = <Marca/.test(ini) || !/else corpo = <Aurora/.test(ini)
    },
  },
  {
    erro: 'Layouts novos (dono 27/12): os nove do Nosso Time (Nascente, História, Números, Origem, Mural, Órbita, Degraus, Cidade e Capa) estão na escolha e cada um tem o seu Início',
    falhou: () => {
      const li = ler('src/novo/linha.ts'), it = ler('src/novo/InicioTema.tsx'), ini = ler('src/novo/InicioNovo.tsx'), aj = ler('src/novo/AjustesNovo.tsx')
      const ids = [...li.matchAll(/\{ id: '([a-z]+)', nome:/g)].map((m) => m[1]).join(',')
      const funcoes = ['Nascente', 'Historia', 'Numeros', 'Origem', 'Mural', 'Orbita', 'Degraus', 'Cidade', 'Capa'].every((f) => it.includes(`function ${f}(k: Pedaco)`))
      return ids !== 'nascente,historia,numeros,origem,mural,orbita,degraus,cidade,capa' || !funcoes
        || usos('src/novo/InicioNovo.tsx', /<TemasNovos /g) !== 3 || usos('src/novo/AjustesNovo.tsx', /<TemasNovos /g) !== 3 || !/else if \(tema\) corpo = <InicioTema/.test(ini) || !aj
    },
  },
  {
    erro: 'Layouts novos (dono 27/12 17:24, "não se muda configuração nenhuma, só os layouts"): o Início abre o mesmo que abre hoje, sem botão novo, e o tema só pinta com o layout escolhido',
    falhou: () => {
      const it = ler('src/novo/InicioTema.tsx'), css = ler('src/novo/tema.css'), app = ler('src/novo/NovoApp.tsx')
      const abre = ['ver.painel', 'ver.todas', "ver.nota('Péssima')", "ver.nota('Regular')", 'ver.local(x.local, x.orgao)', 'ver.rede', 'retomar(r)', 'pasta(p)'].every((x) => it.includes(x))
      const novos = /Nova vistoria|pedir apoio|\bIA\b|Gemini/i.test(it)
      // toda regra do tema.css começa no html com data-tema ou nas peças do Início novo (.tm-): Aurora, Cockpit e Marca não mudam
      const fora = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((b) => b.split('{')[0].trim()).filter((sel) => sel && !/^@(media|keyframes)/.test(sel) && !/^(to|from|\d+%)$/.test(sel))
        .flatMap((sel) => sel.replace(/^@media[^{]*/, '').split(/,(?![^(]*\))/)).map((x) => x.trim()).filter((x) => x && !/^html\[data-tema\]/.test(x) && !/^\.tm-/.test(x) && !/^(to|from)$/.test(x))
      return !abre || novos || fora.length > 0 || !/const mudarLinha = \(l: Linha\) => \{ mudarTema\(null\); mudarLinhaBase\(l\) \}/.test(app)
    },
  },
  // Dono 27/12: "Instalar app no Android não está funcionando... Trave tbm". O manifesto feito na memória (blob:) depois do login
  // era recusado pela proteção do site e pelo Android. Confere o código e o site gerado (scripts/trava-instalar.mjs).
  {
    erro: 'o app deixou de instalar no Android, no iPhone ou no computador (manifesto, ícones ou service worker) (27/12)',
    falhou: async () => {
      const { conferirInstalacao } = await import('./trava-instalar.mjs')
      const p = conferirInstalacao(process.cwd())
      if (p.length) console.error('  ' + p.join('\n  '))
      return p.length > 0 || !/<link rel="manifest" href="\.\/manifest\.webmanifest"/.test(html) || !existsSync('dist/manifest.webmanifest') || !existsSync('dist/sw.js')
    },
  },
  // dono 27/12 (print do Android): o aviso aparecia como um quadrado branco na barra de cima; tem de ser a logo em branco, fundo transparente
  {
    erro: 'o aviso no Android voltou a aparecer como quadrado branco na barra de cima (sem a logo) (27/12)',
    falhou: async () => {
      const { conferirAviso } = await import('./trava-instalar.mjs')
      const p = conferirAviso(process.cwd())
      if (p.length) console.error('  ' + p.join('\n  '))
      return p.length > 0 || !existsSync('dist/icones/aviso-badge.png')
    },
  },
  {
    erro: 'Layouts novos (27/12, print do dono no Android): o botão Retomar do "Continue de onde parou" ocupava o cartão inteiro, cobria o texto e saía do cartão, porque pegava a largura cheia do botão do Cockpit',
    falhou: () => {
      const css = ler('src/novo/tema.css'), regra = (css.match(/\.ck \.tm-bt \{[^}]*\}/) ?? [''])[0]
      return !/width: auto/.test(regra) || !/height: 44px/.test(regra) || !/flex: none/.test(regra) || !/className="ck-bt tm-bt toque nv-sobre" onClick=\{\(\) => retomar\(r\)\}>Retomar/.test(ler('src/novo/InicioTema.tsx'))
    },
  },
  {
    erro: 'Layouts novos (27/12): na Cidade, uma secretaria com 155 locais virava um prédio sem fim; cada prédio tem no máximo 20 janelas, na proporção das notas',
    falhou: () => {
      const f = montar(trecho('src/novo/InicioTema.tsx', 'export function janelas('), 'janelas', { MAX_JANELAS: 20 })
      if (!f) return true
      const conta = (j, t) => j.filter((x) => x === t).length
      const grande = f({ bom: 0, regular: 0, pessimo: 0, locais: 155, vistorias: 0 }), misto = f({ bom: 40, regular: 30, pessimo: 1, locais: 155, vistorias: 71 }), demo = f({ bom: 1, regular: 1, pessimo: 1, locais: 10, vistorias: 3 })
      return grande.length !== 20 || conta(grande, 'nada') !== 20 || misto.length !== 20 || conta(misto, 'bad') < 1 || conta(misto, 'ok') + conta(misto, 'warn') + conta(misto, 'bad') > 20
        || demo.length !== 10 || conta(demo, 'ok') !== 1 || conta(demo, 'warn') !== 1 || conta(demo, 'bad') !== 1 || f({ bom: 0, regular: 0, pessimo: 0, locais: 0, vistorias: 0 }).length !== 0
    },
  },
  {
    erro: 'Layouts novos (27/12): na Órbita, as secretarias não se encostam no anel nem umas nas outras (tablet em uma coluna, duas colunas só de 1100px para cima, e mais de 10 secretarias vão para a grade)',
    falhou: () => {
      const css = ler('src/novo/tema.css'), it = ler('src/novo/InicioTema.tsx')
      const tablet = css.slice(css.indexOf('@media (min-width: 700px)'), css.indexOf('@media (min-width: 1100px)')), grande = css.slice(css.indexOf('@media (min-width: 1100px)'))
      return /\.tm-orbita \{ grid-template-columns/.test(tablet) || !/\.tm-orbita \{ grid-template-columns: minmax\(0, 1fr\) 320px/.test(grande)
        || !/export const MAX_EM_VOLTA = 10/.test(it) || !/\{emVolta && k\.op\.pastas\.map/.test(it) || !/\{!emVolta && \(/.test(it)
    },
  },
  {
    erro: 'Layouts novos (27/12): o tema das outras telas não desfoca os cartões (o desfoque prende as barras e janelas fixas dentro do cartão)',
    falhou: () => /:is\(\.ck-pn, \.mx-bloco\)[^{]*\{[^}]*backdrop-filter/.test(ler('src/novo/tema.css')),
  },
  // dono 27/12: "Quando a gente clica no aplicativo baixado, ele fica assim branco, ele não entra"
  {
    erro: 'o app instalado pode ficar com a tela branca (sem o aviso "Tentar de novo" ou service worker trocando arquivo) (27/12)',
    falhou: async () => {
      const { conferirAbrir } = await import('./trava-instalar.mjs')
      const p = conferirAbrir(process.cwd())
      if (p.length) console.error('  ' + p.join('\n  '))
      return p.length > 0 || !existsSync('dist/arranque.js') || !/<script src="\.\/arranque\.js"><\/script>/.test(html)
    },
  },
  // Dono 27/12: "O time em campo tbm tem que ter a opção de instalar app no Android e iOS e notificações".
  // Ajustes (todas as aparências) tem Alertas e Instalar; no iPhone o toque mostra o passo a passo da Apple, igual ao Nosso Time.
  {
    erro: 'Time em Campo sem Instalar ou Alertas nos Ajustes, ou sem o passo a passo do iPhone (27/12)',
    falhou: () => {
      const aj = ler('src/novo/AjustesNovo.tsx'), gi = ler('src/novo/GuiaIphone.tsx')
      const iLiga = aj.indexOf('const ligarAlertas = async'), iGuia = aj.indexOf("if (precisaGuiaIphone()) { tocar(); setFolha({ t: 'iphone' }); return }"), iAtiva = aj.indexOf('ativarAvisos()', iLiga)
      return !(iLiga > 0 && iGuia > iLiga && iAtiva > iGuia)
        || !/folha\.t === 'iphone' \? <GuiaAlertasIphone /.test(aj) || !/\{instalarNoIphone\(\) \? <PassosIphone /.test(aj)
        || (aj.match(/onClick=\{k\.ligarAlertas\}|k\.ligarAlertas[\],]/g) ?? []).length < 3 || (aj.match(/onClick=\{k\.instalar\}|k\.instalar[\],]/g) ?? []).length < 3
        || !/Adicionar à Tela de Início/.test(gi) || !/<b>Permitir<\/b>/.test(gi) || !/export \{ precisaGuiaIphone \} from '\.\.\/GuiaIphone'/.test(gi)
    },
  },
]
// dono 27/12: a ligação de voz e vídeo saiu dos apps e não pode voltar
await import('./trava-sem-ligacao.mjs')
let ruim = 0
for (const t of travas) {
  if (await t.falhou()) { ruim++; console.error(`TRAVA: o erro voltou — ${t.erro}`) } else console.log(`ok — ${t.erro}`)
}
process.exit(ruim ? 1 : 0)
