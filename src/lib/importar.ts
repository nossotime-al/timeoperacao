/*
 * Importação de escolas sem IA (Manual v17.1): regras fixas de quebra de linha.
 *  a) PDF com texto selecionável, lido por pdf.js no próprio navegador;
 *  b) lista colada (uma escola por linha; colunas separadas por ; ou tabulação);
 *  c) cadastro manual (na tela).
 * Sempre vira uma prévia editável antes de salvar.
 */
export type Linha = { nome: string; regiao: string; tipo: string; endereco: string; inep: string; email: string }

const INICIO = /^(ESCOLA|CMEI|C\.M\.E\.I|CRECHE|CENTRO|GIN[AÁ]SIO|PARQUE|N[UÚ]CLEO|E\.?\s?M\.?\s)/i
const CABECALHO = /SECRETARIA|COORDENA[CÇ][AÃ]O|DIRETORIA|RELA[CÇ][AÃ]O DAS|EMAIL\/CONTATO|^N[°º]\s|ENDERE[CÇ]O\s*\/?\s*PONTO/i
const REGIAO = /^\s*RA\s*0?(\d+)\s*[-–]/i

export function tipoPeloNome(nome: string) {
  const n = nome.toUpperCase()
  return /^(CMEI|C\.M\.E\.I|CRECHE)/.test(n) ? 'CMEI' : n.startsWith('ESCOLA') || /^E\.?\s?M/.test(n) ? 'Escola' : /^(CENTRO|GIN)/.test(n) ? 'Centro esportivo' : 'Escola'
}
const limpar = (t: string) => t.replace(/\s+/g, ' ').trim()

/** b) Lista colada: "Nome; Endereço; Região; INEP" (só o nome é obrigatório). Linhas "RA 1 - ..." mudam a região das seguintes. */
export function lerLista(texto: string): Linha[] {
  let regiao = ''
  const out: Linha[] = []
  for (const bruta of texto.split(/\r?\n/)) {
    const l = limpar(bruta)
    if (!l) continue
    const r = l.match(REGIAO)
    if (r) { regiao = 'RA ' + r[1]; continue }
    const partes = l.split(/\s*[;\t|]\s*/)
    const nome = limpar(partes[0].replace(/^\d{1,3}[\s.)-]+/, ''))
    if (!nome || CABECALHO.test(nome)) continue
    out.push({ nome, endereco: partes[1] ?? '', regiao: partes[2] || regiao, inep: (partes[3] ?? '').replace(/\D/g, ''), tipo: tipoPeloNome(nome), email: '' })
  }
  return out
}

type Item = { str: string; x: number; y: number }

/** a) PDF: lê o texto com pdf.js e monta as linhas por posição (coluna do nome à esquerda, endereço à direita). */
export async function lerPdf(arquivo: File, progresso: (t: string) => void): Promise<Linha[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) }).promise
  const escolas: (Linha & { fechado: boolean })[] = []
  let regiao = ''
  for (let p = 1; p <= doc.numPages; p++) {
    progresso(`Lendo a página ${p} de ${doc.numPages}…`)
    const pag = await doc.getPage(p)
    const larg = pag.getViewport({ scale: 1 }).width
    const tc = await pag.getTextContent()
    const itens: Item[] = (tc.items as { str: string; transform: number[] }[]).filter((i) => i.str?.trim()).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5] }))
    // agrupa por linha (mesma altura, tolerância de 3 pt), de cima para baixo
    const linhas = new Map<number, Item[]>()
    for (const i of itens) {
      const k = [...linhas.keys()].find((y) => Math.abs(y - i.y) < 3) ?? i.y
      linhas.set(k, [...(linhas.get(k) ?? []), i])
    }
    const ordem = [...linhas.entries()].sort((a, b) => b[0] - a[0])
    const corte = larg * 0.42
    // primeiro os nomes (para saber onde cada escola começa), depois os endereços
    const inicios: { y: number; e: Linha & { fechado: boolean } }[] = []
    const enderecos: { y: number; t: string }[] = []
    for (const [y, l] of ordem) {
      l.sort((a, b) => a.x - b.x)
      const tudo = limpar(l.map((i) => i.str).join(' '))
      const r = tudo.match(REGIAO)
      if (r) { regiao = 'RA ' + r[1]; continue }
      if (CABECALHO.test(tudo)) continue
      const esq = limpar(l.filter((i) => i.x < corte && !/^\d{1,3}$|^[IVXL]{1,6}$/.test(i.str.trim())).map((i) => i.str).join(' '))
      const dir = limpar(l.filter((i) => i.x >= corte).map((i) => i.str).join(' '))
      if (esq) {
        if (INICIO.test(esq)) {
          const e = { nome: esq, regiao, tipo: tipoPeloNome(esq), endereco: '', inep: '', email: '', fechado: false }
          escolas.push(e); inicios.push({ y, e })
        } else if (escolas.length) {
          const e = escolas[escolas.length - 1]
          if (esq.includes('@')) { e.email = esq.split(/\s/).find((t) => t.includes('@')) ?? ''; e.fechado = true }
          else if (/\d{4}-?\d{4}/.test(esq)) e.fechado = true
          else if (!e.fechado) e.nome = limpar(e.nome + ' ' + esq)
        }
      }
      if (dir) enderecos.push({ y, t: dir })
    }
    for (const { y, t } of enderecos) {
      // o endereço pertence à última escola que começou até 30 pt abaixo dele (no PDF, y cresce para cima)
      const dono = inicios.filter((s) => s.y >= y - 30).sort((a, b) => a.y - b.y)[0]?.e ?? (inicios.length ? null : escolas[escolas.length - 1])
      if (dono) dono.endereco = limpar(dono.endereco + ' ' + t)
    }
  }
  return escolas.map(({ fechado: _, ...e }) => ({
    ...e,
    nome: limpar(e.nome.replace(/\s+(e mail|REDE PARCEIRA)$/i, '').replace(/\s*\.$/, '')),
    endereco: limpar(e.endereco.split(/P\.?\s*REFER[ÊE]NCIA/i)[0]).replace(/[\s,–-]+$/, ''),
  }))
}
