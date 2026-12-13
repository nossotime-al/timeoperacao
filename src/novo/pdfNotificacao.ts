import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib'
import { get, ref } from 'firebase/database'
import marcaUrl from '../assets/marca.png'
import { db, DEMO } from '../lib/firebase'
import { trocarTermos } from '../lib/termos'
import type { ColetaDados, Notificacao } from './coleta'
import type { Local } from './locais'
import { arquivoDaColeta } from './nuvem'
import type { Pasta } from './operacao'
import { partesDe, situacaoNotif, textoNotificacao } from './notificacaoRegras'
import { dataHoraSeg, type Usuario } from './relatorio'

/*
 * A NOTIFICAÇÃO da Vigilância Sanitária no formato do formulário em papel (foto do dono, 13/12):
 * cabeçalho com o brasão, o título e o Nº; DADOS DO NOTIFICADO com os campos 1 a 3 numerados como no papel;
 * o texto da fiscalização com os valores em negrito; "em virtude de" sobre linhas pautadas; o prazo e as 03 vias;
 * a CIÊNCIA com a data, o lugar e as assinaturas do Notificado e do Técnico (o traço que cada um fez no aparelho).
 * Depois vêm os anexos: as fotos com o carimbo e os PDFs inteiros. Sem as assinaturas, sai marcada como RASCUNHO.
 * Na borda de todas as páginas, quem baixou e quando, como no relatório da visita. Montado no próprio aparelho.
 */

const A4 = { w: 595.28, h: 841.89 }
const M = 38
const BORDA = 24
const LARG = A4.w - 2 * M - BORDA + 8
const TINTA = rgb(0.06, 0.1, 0.16), NAVY = rgb(0.063, 0.212, 0.337), CINZA = rgb(0.36, 0.42, 0.48), LINHA = rgb(0.78, 0.82, 0.86)
const PAUTA = rgb(0.86, 0.89, 0.92), CLARO = rgb(0.955, 0.965, 0.975), VERDE = rgb(0.055, 0.576, 0.518), BRANCO = rgb(1, 1, 1), VERMELHO = rgb(0.75, 0.22, 0.17)

function limpar(fonte: PDFFont, t: string): string {
  let s = ''
  for (const c of trocarTermos(t ?? '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}️]/gu, '')) {
    try { fonte.encodeText(c); s += c } catch { /* símbolo sem suporte */ }
  }
  return s.replace(/[ \t]+/g, ' ')
}
async function fotoParaJpeg(blob: Blob, max = 1500): Promise<Uint8Array | null> {
  try {
    const img = await createImageBitmap(blob)
    const esc = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc)
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.76))
    return b ? new Uint8Array(await b.arrayBuffer()) : null
  } catch { return null }
}
async function logoDoCliente(orgao: string): Promise<string> {
  if (DEMO) return ''
  try { return String((await get(ref(db, `orgaos/${orgao}/config/logo_url`))).val() || '') } catch { return '' }
}

export type EntradaNotif = { n: Notificacao; d: ColetaDados; pasta: Pasta; local: Local; quem: Usuario; agora: string; passo?: (t: string) => void }
type Seg = { t: string; b?: boolean }

export async function gerarNotificacao(e: EntradaNotif): Promise<{ bytes: Uint8Array; nome: string; paginas: number }> {
  const { n, pasta, quem } = e
  const sit = situacaoNotif(n)
  const doc = await PDFDocument.create()
  doc.setTitle(`Notificação${n.numero ? ' nº ' + n.numero : ''} · Vigilância Sanitária`)
  doc.setSubject(n.campos.fantasia || n.campos.razao || '')
  doc.setCreator('Time em Campo'); doc.setProducer('Time em Campo')
  const f = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)
  const paginas: PDFPage[] = []
  const copiadas = new Set<PDFPage>()
  let pag!: PDFPage
  let y = 0
  const novaPagina = () => { pag = doc.addPage([A4.w, A4.h]); paginas.push(pag); y = A4.h - M }
  const espaco = (h: number) => { if (y - h < M + 26) { novaPagina(); return true } return false }
  const quebrar = (t: string, fonte: PDFFont, tam: number, larg: number): string[] => {
    const linhas: string[] = []
    for (const par of (t ?? '').split('\n')) {
      let atual = ''
      for (const p of limpar(fonte, par).trim().split(' ')) {
        const tenta = atual ? atual + ' ' + p : p
        if (fonte.widthOfTextAtSize(tenta, tam) <= larg) atual = tenta
        else { if (atual) linhas.push(atual); atual = p }
      }
      linhas.push(atual)
    }
    return linhas
  }
  /** parágrafo com trechos em negrito (os valores preenchidos), quebrado palavra por palavra e justificado */
  const paragrafo = (segs: Seg[], x: number, larg: number, tam = 10.2, entre = 14.6) => {
    const palavras = segs.flatMap((s) => limpar(s.b ? fb : f, s.t).split(/(?<= )/).filter(Boolean).map((p) => ({ p, fonte: s.b ? fb : f })))
    const linhas: { p: string; fonte: PDFFont }[][] = [[]]
    let w = 0
    for (const pw of palavras) {
      const lw = pw.fonte.widthOfTextAtSize(pw.p.trimEnd(), tam)
      if (w + lw > larg && linhas[linhas.length - 1].length) { linhas.push([]); w = 0 }
      linhas[linhas.length - 1].push(pw); w += pw.fonte.widthOfTextAtSize(pw.p, tam)
    }
    linhas.forEach((l, i) => {
      espaco(entre)
      const ultima = i === linhas.length - 1
      const larguras = l.map((pw) => pw.fonte.widthOfTextAtSize(pw.p.trimEnd(), tam))
      const total = larguras.reduce((a, b) => a + b, 0)
      const vaos = Math.max(1, l.length - 1)
      const vao = ultima ? f.widthOfTextAtSize(' ', tam) : Math.min(f.widthOfTextAtSize(' ', tam) * 3, (larg - total) / vaos)
      let xx = x
      l.forEach((pw, j) => {
        const t = pw.p.trimEnd()
        pag.drawText(t, { x: xx, y: y - tam, size: tam, font: pw.fonte, color: TINTA })
        // o valor preenchido fica sublinhado de ponta a ponta, como a linha do papel (sem falhas entre as palavras)
        const segue = l[j + 1]?.fonte === fb && pw.p.endsWith(' ')
        if (pw.fonte === fb) pag.drawLine({ start: { x: xx, y: y - tam - 1.8 }, end: { x: xx + larguras[j] + (segue ? vao : 0), y: y - tam - 1.8 }, thickness: 0.35, color: CINZA })
        xx += larguras[j] + vao
      })
      y -= entre
    })
  }

  // ---------------------------------------------------------------- logo
  let logo: PDFImage | null = null
  const embutir = async (url: string) => { const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); return b[0] === 0x89 ? doc.embedPng(b) : doc.embedJpg(b) }
  const lc = await logoDoCliente(pasta.orgao)
  if (lc) { try { logo = await embutir(lc) } catch { /* sem acesso: usa a marca */ } }
  if (!logo) { try { logo = await embutir(marcaUrl) } catch { /* sem logo */ } }

  // ---------------------------------------------------------------- cabeçalho (como no papel)
  e.passo?.('Montando o formulário')
  novaPagina()
  const hC = 74, cL = 96, cR = 118
  pag.drawRectangle({ x: M, y: y - hC, width: LARG, height: hC, borderColor: TINTA, borderWidth: 1 })
  pag.drawLine({ start: { x: M + cL, y }, end: { x: M + cL, y: y - hC }, thickness: 1, color: TINTA })
  pag.drawLine({ start: { x: M + LARG - cR, y }, end: { x: M + LARG - cR, y: y - hC }, thickness: 1, color: TINTA })
  if (logo) {
    const lh = Math.min(56, ((cL - 16) * logo.height) / logo.width), lw = (lh * logo.width) / logo.height
    pag.drawImage(logo, { x: M + cL / 2 - lw / 2, y: y - hC / 2 - lh / 2, width: lw, height: lh })
  }
  const cx = M + cL + (LARG - cL - cR) / 2
  const t1 = 'VIGILÂNCIA SANITÁRIA', t2 = 'NOTIFICAÇÃO'
  pag.drawText(t1, { x: cx - fb.widthOfTextAtSize(t1, 14) / 2, y: y - 30, size: 14, font: fb, color: TINTA })
  pag.drawText(t2, { x: cx - fb.widthOfTextAtSize(t2, 16) / 2, y: y - 52, size: 16, font: fb, color: TINTA })
  const sec = limpar(f, `${pasta.nome} · ${n.campos.cidade || ''}${n.campos.uf ? '/' + n.campos.uf : ''}`).trim()
  const secT = f.widthOfTextAtSize(sec, 7.5) > LARG - cL - cR - 12 ? sec.slice(0, 70) + '…' : sec
  pag.drawText(secT, { x: cx - f.widthOfTextAtSize(secT, 7.5) / 2, y: y - 66, size: 7.5, font: f, color: CINZA })
  pag.drawText('Nº', { x: M + LARG - cR + 10, y: y - 22, size: 9, font: fb, color: CINZA })
  const num = limpar(fb, n.numero || '') || ' '
  let tn = 15
  while (tn > 8 && fb.widthOfTextAtSize(num, tn) > cR - 20) tn -= 0.5
  pag.drawText(num, { x: M + LARG - cR / 2 - fb.widthOfTextAtSize(num, tn) / 2, y: y - 50, size: tn, font: fb, color: TINTA })
  pag.drawLine({ start: { x: M + LARG - cR + 10, y: y - 56 }, end: { x: M + LARG - 10, y: y - 56 }, thickness: 0.5, color: LINHA })
  y -= hC + 12

  // ---------------------------------------------------------------- dados do notificado (1 a 3)
  const faixa = (t: string) => {
    espaco(26)
    pag.drawRectangle({ x: M, y: y - 17, width: LARG, height: 17, color: TINTA })
    pag.drawText(t, { x: M + 8, y: y - 12, size: 9, font: fb, color: BRANCO })
    y -= 17
  }
  faixa('DADOS DO NOTIFICADO')
  const c = n.campos
  const linhasGrade: [string, string, number][][] = [
    [['1. Razão social', c.razao, 1]],
    [['1.1 Denominação do estabelecimento (nome fantasia)', c.fantasia, 1]],
    [['1.2 Ramo de atividade', c.ramo, 0.58], ['1.3 CNPJ', c.cnpj, 0.42]],
    [['1.4 Alvará Sanitário nº', c.alvara, 0.58], ['1.4.1 Expedido em', c.alvaraEm ? c.alvaraEm.split('-').reverse().join('/') : '', 0.42]],
    [['1.5 Endereço', c.endereco, 1]],
    [['1.6 Cidade', c.cidade, 0.44], ['1.7 Estado', c.uf, 0.14], ['1.8 Tel.', c.tel, 0.42]],
    [['1.9 Fax', c.fax, 0.36], ['1.10 E-mail', c.email, 0.64]],
    [['2. Representante legal', c.representante, 1]],
    [['3. Responsável técnico', c.responsavel, 1]],
  ]
  for (const lin of linhasGrade) {
    const ls = lin.map(([, v, p]) => quebrar(v?.trim() || '', f, 10, LARG * p - 14))
    const h = 11 + Math.max(...ls.map((x) => x.length)) * 12.5 + 3
    espaco(h)
    let x = M
    lin.forEach(([rot, , p], i) => {
      const w = LARG * p
      pag.drawRectangle({ x, y: y - h, width: w, height: h, borderColor: TINTA, borderWidth: 0.7 })
      pag.drawText(limpar(f, rot.toUpperCase()), { x: x + 5, y: y - 9, size: 6.6, font: f, color: CINZA })
      ls[i].forEach((l, k) => pag.drawText(l, { x: x + 7, y: y - 20 - k * 12.5, size: 10, font: fb, color: TINTA }))
      x += w
    })
    y -= h
  }
  y -= 10

  // ---------------------------------------------------------------- o texto da fiscalização
  const p = partesDe(n.quando)
  const v = (t: string, vazio = '________') => (t?.trim() ? t.trim() : vazio)
  const X = M + 10, LT = LARG - 20
  const topoBloco = y
  const inicio = paginas.length
  y -= 12
  paragrafo([
    { t: 'Ao(s) ' }, { t: p.dia, b: true }, { t: ' dia(s) do mês de ' }, { t: p.mes, b: true }, { t: ' do ano ' }, { t: p.ano, b: true },
    { t: ' às ' }, { t: p.hora.replace(':', 'h'), b: true }, { t: ' no exercício de FISCALIZAÇÃO E CONTROLE SANITÁRIO, verifiquei(amos) que o estabelecimento acima citado, Infringiu a legislação em vigor ' },
    { t: v(n.legislacao), b: true },
  ], X, LT)
  y -= 4
  espaco(18)
  pag.drawText('em virtude de:', { x: X, y: y - 10, size: 10.2, font: fb, color: TINTA })
  y -= 16
  // "em virtude de" sobre linhas pautadas, como no papel (pelo menos 4 linhas)
  const ml = quebrar(n.motivo.trim(), f, 10.4, LT)
  const total = Math.max(4, ml.length)
  for (let i = 0; i < total; i++) {
    espaco(17)
    pag.drawLine({ start: { x: X, y: y - 14 }, end: { x: X + LT, y: y - 14 }, thickness: 0.5, color: PAUTA })
    if (ml[i]) pag.drawText(ml[i], { x: X + 2, y: y - 11.5, size: 10.4, font: f, color: TINTA })
    y -= 17
  }
  y -= 8
  paragrafo([
    { t: 'Pelo qual NOTIFICAMOS v. senhoria ' }, { t: v(n.senhoria), b: true },
    { t: ' (proprietário e representante legal da empresa) a tudo presente, a fim de sanar as irregularidades acima citadas, no prazo de ' },
    { t: v(n.prazo, '___'), b: true }, { t: ' dias, sob pena de iniciarmos o Processo Administrativo Sanitário competente, para aplicação das sanções legais previstas. Para tanto, extraímos o presente documento em 03 (três) vias, assinadas por mim (nós), inspetor(es) da Vigilância Sanitária, cientificando-o do teor.' },
  ], X, LT)
  y -= 8
  // moldura do texto (na página em que ele começou; se passou de página, cada página ganha a sua linha lateral)
  if (paginas.length === inicio) pag.drawRectangle({ x: M, y, width: LARG, height: topoBloco - y, borderColor: TINTA, borderWidth: 0.7 })
  y -= 12

  // ---------------------------------------------------------------- ciência
  espaco(140)
  faixa('CIÊNCIA')
  y -= 14
  const dc = n.notificado ? partesDe(n.notificado.em) : n.recusa ? partesDe(n.recusa) : null
  pag.drawText('Em', { x: M + 8, y: y - 10, size: 10, font: f, color: TINTA })
  pag.drawText(dc ? dc.data : '____/____/________', { x: M + 26, y: y - 10, size: 10, font: fb, color: TINTA })
  const lugar = limpar(f, `${v(n.localCiencia, '________________')}, ${dc ? `${dc.dia} de ${dc.mes} de ${dc.ano}` : '____ de ______________ de ______'}`).trim()
  pag.drawText(lugar, { x: M + LARG - 8 - f.widthOfTextAtSize(lugar, 10), y: y - 10, size: 10, font: f, color: TINTA })
  y -= 64
  const aw = (LARG - 48) / 2
  const assinatura = async (a: Notificacao['notificado'], x: number, papel: string, recusa?: string) => {
    if (a?.png) {
      try {
        const img = await doc.embedPng(Uint8Array.from(atob(a.png.split(',')[1] ?? ''), (ch) => ch.charCodeAt(0)))
        const alt = Math.min(52, (Math.min(190, aw) * img.height) / img.width), lg = (alt * img.width) / img.height
        pag.drawImage(img, { x: x + aw / 2 - lg / 2, y: y + 3, width: lg, height: alt })
      } catch { /* traço ilegível */ }
    }
    if (recusa) {
      const t = 'RECUSOU-SE A ASSINAR'
      pag.drawText(t, { x: x + aw / 2 - fb.widthOfTextAtSize(t, 9.5) / 2, y: y + 18, size: 9.5, font: fb, color: VERMELHO })
    }
    pag.drawLine({ start: { x, y }, end: { x: x + aw, y }, thickness: 0.8, color: TINTA })
    pag.drawText(papel, { x: x + aw / 2 - fb.widthOfTextAtSize(papel, 10) / 2, y: y - 13, size: 10, font: fb, color: TINTA })
    const linhas = [a?.nome, a?.doc ? (papel === 'Técnico' ? 'Matrícula ' : 'Doc. ') + a.doc : '', a ? `assinou no aparelho em ${dataHoraSeg(a.em)}` : recusa ? `recusa registrada pelo técnico em ${dataHoraSeg(recusa)}` : ''].filter(Boolean) as string[]
    linhas.forEach((l, i) => { const t = limpar(i === 0 ? fb : f, l).trim().slice(0, 60); pag.drawText(t, { x: x + aw / 2 - (i === 0 ? fb : f).widthOfTextAtSize(t, i === 0 ? 8.6 : 7.4) / 2, y: y - 26 - i * 10.5, size: i === 0 ? 8.6 : 7.4, font: i === 0 ? fb : f, color: i === 0 ? TINTA : CINZA }) })
  }
  await assinatura(n.notificado, M + 8, 'Notificado', n.recusa)
  await assinatura(n.tecnico, M + 8 + aw + 32, 'Técnico')
  y -= 52
  // a linha dos anexos só entra se couber: nunca leva a ciência (nem ela) para outra folha; as fotos vêm nas folhas seguintes
  if (e.n.anexos.length && y - 16 >= M + 26) {
    const fotos = e.n.anexos.filter((a) => !a.doc).length, pdfs = e.n.anexos.length - fotos
    pag.drawText(limpar(f, `Anexos: ${[fotos ? `${fotos} ${fotos === 1 ? 'foto' : 'fotos'}` : '', pdfs ? `${pdfs} ${pdfs === 1 ? 'documento' : 'documentos'}` : ''].filter(Boolean).join(' e ')}, nas páginas seguintes.`), { x: M, y: y - 10, size: 8.5, font: f, color: CINZA })
    y -= 16
  }
  const primeiraPagina = paginas[0]

  // ---------------------------------------------------------------- anexo: fotos
  const fotos = n.anexos.filter((a) => !a.doc)
  if (fotos.length) {
    e.passo?.(`Juntando ${fotos.length === 1 ? 'a foto' : `as ${fotos.length} fotos`}`)
    novaPagina()
    pag.drawText(limpar(fb, `Anexo · Registro fotográfico (${fotos.length})`), { x: M, y: y - 14, size: 13, font: fb, color: NAVY })
    pag.drawText('Fotos com o carimbo de data, hora e lugar feito na hora da foto.', { x: M, y: y - 28, size: 8.5, font: f, color: CINZA })
    y -= 40
    const imgs: (PDFImage | null)[] = []
    for (const a of fotos) {
      const blob = await arquivoDaColeta(a.id, a.url).catch(() => null)
      const bytes = blob ? await fotoParaJpeg(blob) : null
      let img: PDFImage | null = null
      if (bytes) { try { img = await doc.embedJpg(bytes) } catch { /* foto ilegível */ } }
      imgs.push(img)
    }
    for (let i = 0; i < fotos.length; i += 2) {
      const par = [0, 1].map((j) => i + j).filter((j) => j < fotos.length)
      const w = par.length === 1 ? LARG : (LARG - 12) / 2
      const alt = par.map((j) => (imgs[j] ? Math.min(par.length === 1 ? 340 : 220, (imgs[j]!.height / imgs[j]!.width) * w) : 90))
      const h = Math.max(...alt) + 34
      espaco(h)
      par.forEach((j, q) => {
        const x = M + q * (w + 12), ah = alt[q], img = imgs[j], a = fotos[j]
        if (img) { const iw = Math.min(w, (img.width / img.height) * ah); pag.drawImage(img, { x: x + (w - iw) / 2, y: y - ah, width: iw, height: ah }) }
        else { pag.drawRectangle({ x, y: y - ah, width: w, height: ah, color: CLARO }); pag.drawText('Foto não disponível neste aparelho', { x: x + 8, y: y - ah / 2, size: 8, font: f, color: CINZA }) }
        const rot = `Foto ${j + 1}`
        pag.drawRectangle({ x, y: y - 14, width: fb.widthOfTextAtSize(rot, 7.5) + 10, height: 14, color: VERDE })
        pag.drawText(rot, { x: x + 5, y: y - 10, size: 7.5, font: fb, color: BRANCO })
        const leg = quebrar([dataHoraSeg(a.em), a.galeria ? 'foto da galeria' : '', a.lat != null && a.lng != null ? `GPS ${a.lat.toFixed(5)}, ${a.lng.toFixed(5)}` : '', a.endereco ?? ''].filter(Boolean).join(' · '), f, 7.5, w - 4).slice(0, 2)
        leg.forEach((l, k) => pag.drawText(l, { x: x + 2, y: y - ah - 11 - k * 9.5, size: 7.5, font: f, color: CINZA }))
      })
      y -= h
    }
  }

  // ---------------------------------------------------------------- anexo: PDFs inteiros
  const pdfs = n.anexos.filter((a) => a.doc)
  const fora: string[] = []
  for (const a of pdfs) {
    e.passo?.('Juntando os documentos')
    try {
      const blob = await arquivoDaColeta(a.id, a.url)
      if (!blob) throw new Error('sem arquivo')
      const outro = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()))
      for (const cp of await doc.copyPages(outro, outro.getPageIndices())) { doc.addPage(cp); paginas.push(cp); copiadas.add(cp) }
    } catch { fora.push(a.nome) }
  }
  if (fora.length) {
    pag = primeiraPagina
    pag.drawText(limpar(f, `Não entraram (protegidos ou fora deste aparelho): ${fora.join(', ')}`).slice(0, 120), { x: M, y: M + 30, size: 7.5, font: f, color: VERMELHO })
  }

  // ---------------------------------------------------------------- rascunho, rodapé e marca d'água em todas as páginas
  const nomeEst = (c.fantasia || c.razao || '').trim()
  const rod = limpar(f, `Vigilância Sanitária · Notificação${n.numero ? ' nº ' + n.numero : ''}${nomeEst ? ' · ' + nomeEst : ''} · Time em Campo`).trim()
  const marca = limpar(f, `Documento extraído por ${quem.email ? `${quem.nome} (${quem.email})` : quem.nome} em ${dataHoraSeg(e.agora)} · Notificação${n.numero ? ' nº ' + n.numero : ''} · Time em Campo`).trim()
  const tot = paginas.length
  paginas.forEach((pg, i) => {
    const { width: W, height: H } = pg.getSize()
    const nossa = !copiadas.has(pg)
    if (nossa) {
      if (!sit.pronta) {
        const t = 'RASCUNHO'
        pg.drawText(t, { x: W / 2 - 150, y: H / 2 - 120, size: 84, font: fb, color: rgb(0.85, 0.2, 0.15), opacity: 0.07, rotate: degrees(40) })
      }
      pg.drawLine({ start: { x: M, y: 28 }, end: { x: W - M - BORDA + 8, y: 28 }, thickness: 0.5, color: LINHA })
      pg.drawText(rod.length > 110 ? rod.slice(0, 107) + '...' : rod, { x: M, y: 17, size: 6.8, font: f, color: CINZA })
      const pn = `${i + 1}/${tot}`
      pg.drawText(pn, { x: W - M - BORDA + 8 - f.widthOfTextAtSize(pn, 7.5), y: 17, size: 7.5, font: f, color: CINZA })
    }
    pg.drawRectangle({ x: W - BORDA, y: 0, width: BORDA, height: H, color: rgb(0.965, 0.973, 0.984) })
    pg.drawLine({ start: { x: W - BORDA, y: 0 }, end: { x: W - BORDA, y: H }, thickness: 0.4, color: LINHA })
    let tam = 6.4
    const lin = `${marca} · Pág. ${i + 1}/${tot}`
    while (tam > 3.8 && f.widthOfTextAtSize(lin, tam) > H - 24) tam -= 0.2
    pg.drawText(lin, { x: W - BORDA / 2 + tam / 3, y: Math.max(12, (H - f.widthOfTextAtSize(lin, tam)) / 2), size: tam, font: f, color: rgb(0.42, 0.48, 0.55), rotate: degrees(90) })
  })

  const base = `Notificacao ${n.numero || ''} ${nomeEst}`.replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').slice(0, 80).trim()
  return { bytes: await doc.save(), nome: `${base || 'Notificacao'}${sit.pronta ? '' : ' (rascunho)'}.pdf`, paginas: tot }
}
