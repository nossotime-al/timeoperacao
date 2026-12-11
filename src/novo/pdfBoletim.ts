import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib'
import marcaUrl from '../assets/marca.png'
import { REGRA_CLASSIFICACAO } from '../lib/analise'
import { trocarTermos } from '../lib/termos'
import { modoDe } from './locais'
import type { Pasta } from './operacao'
import { rotuloPeriodo, type Panorama, type Periodo } from './painel'
import { dataHora, dataHoraSeg, type Usuario } from './relatorio'

/*
 * O consolidado da pasta (etapa 5), no mesmo padrão do relatório da visita (pdfNovo.ts): A4, capa azul com a faixa laranja,
 * seções numeradas, rodapé com página e a marca d'água de quem baixou na borda de TODAS as páginas (pedido do dono, 11/12).
 * Do escopo: o "Boletim Executivo" com Boas, Ruins e Péssimas do recorte (pasta e região).
 * Acima dele: cobertura, ação imediata com a reincidência, manutenção, referência, problemas mais frequentes com o impacto,
 * a situação por região, quem falta vistoriar e todas as visitas do período, cada uma com o número do relatório.
 * Montado no próprio aparelho: nada sai dele.
 */

const A4 = { w: 595.28, h: 841.89 }
const M = 40
const BORDA = 26
const LARG = A4.w - 2 * M - 6
const NAVY = rgb(0.063, 0.212, 0.337), LARANJA = rgb(0.929, 0.537, 0.051), CINZA = rgb(0.31, 0.39, 0.46), LINHA = rgb(0.85, 0.89, 0.92), CLARO = rgb(0.94, 0.96, 0.98)
const BRANCO = rgb(1, 1, 1)
const SIT: Record<string, { fundo: RGB; texto: RGB; ponto: RGB }> = {
  'Péssima': { fundo: rgb(0.99, 0.89, 0.88), texto: rgb(0.49, 0.11, 0.07), ponto: rgb(0.75, 0.22, 0.17) },
  Regular: { fundo: rgb(1, 0.95, 0.81), texto: rgb(0.36, 0.26, 0), ponto: rgb(0.95, 0.72, 0.02) },
  Boa: { fundo: rgb(0.89, 0.96, 0.92), texto: rgb(0.07, 0.35, 0.23), ponto: rgb(0.12, 0.54, 0.33) },
}
const DE_NOTA: Record<string, string> = { 'Péssimo': 'Péssima', Regular: 'Regular', Bom: 'Boa' }

export type EntradaBoletim = {
  pasta: Pasta | null; regiao: string; periodo: Periodo; b: Panorama; numero: string; codigo: string
  extraidoPor: Usuario; agora: string
}
export type Boletim = { bytes: Uint8Array; nome: string; paginas: number }

/** A marca d'água do boletim: a mesma frase da visita, com o número do boletim. */
export function marcaBoletim(u: Usuario, quando: string, numero: string, codigo: string) {
  const quem = u.email ? `${u.nome} (${u.email})` : u.nome
  return `Documento extraído por ${quem} em ${dataHoraSeg(quando)} · Boletim nº ${numero} · Código de conferência ${codigo} · Time em Campo`
}

export async function gerarBoletim(e: EntradaBoletim): Promise<Boletim> {
  const { pasta, regiao, periodo, b, numero } = e
  const nomePasta = pasta ? `${pasta.nome} (${pasta.sigla})` : 'Todas as pastas'
  const escopo = regiao || 'Geral Maceió'
  const doc = await PDFDocument.create()
  doc.setTitle(`Boletim ${numero} · ${nomePasta} · ${escopo}`)
  doc.setSubject(`Extraído por ${e.extraidoPor.nome} em ${dataHora(e.agora)} · código ${e.codigo}`)
  doc.setCreator('Time em Campo'); doc.setProducer('Time em Campo')
  doc.setKeywords([numero, e.codigo, pasta?.sigla ?? 'REDE'])
  const f = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)
  let logo: PDFImage | null = null
  try { const by = new Uint8Array(await (await fetch(marcaUrl)).arrayBuffer()); logo = by[0] === 0x89 ? await doc.embedPng(by) : await doc.embedJpg(by) } catch { /* sem logo */ }

  const limpar = (fonte: PDFFont, t: string) => {
    let s = ''
    for (const c of trocarTermos(t ?? '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}️]/gu, '')) { try { fonte.encodeText(c); s += c } catch { /* sem suporte */ } }
    return s.replace(/[ \t]+/g, ' ').trim()
  }
  const quebrar = (t: string, fonte: PDFFont, tam: number, larg: number): string[] => {
    const out: string[] = []
    for (const par of (t ?? '').split('\n')) {
      let atual = ''
      for (const p of limpar(fonte, par).split(' ')) {
        const tenta = atual ? atual + ' ' + p : p
        if (fonte.widthOfTextAtSize(tenta, tam) <= larg) atual = tenta
        else {
          if (atual) out.push(atual)
          atual = p
          // palavra sem espaço maior que a coluna (número do relatório): quebra no hífen ou no caractere
          while (fonte.widthOfTextAtSize(atual, tam) > larg && atual.length > 1) {
            let k = atual.length - 1
            while (k > 1 && fonte.widthOfTextAtSize(atual.slice(0, k), tam) > larg) k--
            const h = atual.lastIndexOf('-', k - 1)
            const corte = h > 0 ? h + 1 : k
            out.push(atual.slice(0, corte)); atual = atual.slice(corte)
          }
        }
      }
      out.push(atual)
    }
    return out
  }

  let pag: PDFPage = doc.addPage([A4.w, A4.h])
  const paginas: PDFPage[] = [pag]
  let y = A4.h - M
  const novaPagina = () => { pag = doc.addPage([A4.w, A4.h]); paginas.push(pag); y = A4.h - M }
  const espaco = (h: number) => { if (y - h < M + 24) novaPagina() }
  const texto = (t: string, o: { tam?: number; fonte?: PDFFont; cor?: RGB } = {}) => {
    const tam = o.tam ?? 10, fonte = o.fonte ?? f
    for (const l of quebrar(t, fonte, tam, LARG)) { espaco(tam * 1.4); pag.drawText(l, { x: M, y: y - tam, size: tam, font: fonte, color: o.cor ?? NAVY }); y -= tam * 1.4 }
  }
  let sec = 0
  const titulo = (t: string) => {
    espaco(56); y -= 10
    pag.drawText(limpar(fb, `${++sec}. ${t}`), { x: M, y: y - 13, size: 13, font: fb, color: NAVY })
    y -= 19
    pag.drawRectangle({ x: M, y: y - 2, width: LARG, height: 1.6, color: LARANJA })
    y -= 10
  }
  /** Tabela com cabeçalho azul; a coluna "nota" pinta a célula com a cor da situação; a linha péssima fica rosada. */
  type Col = { t: string; w: number; nota?: boolean; forte?: boolean; dir?: boolean }
  const tabela = (cols: Col[], linhas: string[][], vazio: string) => {
    const tot = cols.reduce((s, c) => s + c.w, 0)
    const ws = cols.map((c) => (c.w / tot) * LARG)
    const cab = () => {
      espaco(40)
      pag.drawRectangle({ x: M, y: y - 18, width: LARG, height: 18, color: NAVY })
      let x = M
      cols.forEach((c, i) => { pag.drawText(limpar(fb, c.t), { x: x + 5, y: y - 13, size: 8, font: fb, color: BRANCO }); x += ws[i] })
      y -= 18
    }
    if (!linhas.length) { texto(vazio, { tam: 9.5, cor: CINZA }); return }
    cab()
    for (const ln of linhas) {
      const partes = ln.map((v, i) => quebrar(v || '-', cols[i].forte ? fb : f, 8.5, ws[i] - 10))
      const h = Math.max(...partes.map((p) => p.length)) * 11 + 8
      if (y - h < M + 24) { novaPagina(); cab() }
      const ni = cols.findIndex((c) => c.nota)
      const s = ni >= 0 ? SIT[DE_NOTA[ln[ni]] ?? ln[ni]] : undefined
      if (s && (DE_NOTA[ln[ni]] ?? ln[ni]) === 'Péssima') pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, color: s.fundo })
      pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, borderColor: LINHA, borderWidth: 0.6 })
      let x = M
      partes.forEach((p, i) => {
        if (cols[i].nota && s) {
          pag.drawRectangle({ x, y: y - h, width: ws[i], height: h, color: s.fundo })
          pag.drawCircle({ x: x + 9, y: y - 11, size: 3.5, color: s.ponto })
          pag.drawText(limpar(fb, ln[i]), { x: x + 16, y: y - 14, size: 8.5, font: fb, color: s.texto })
        } else p.forEach((l, j) => {
          const fonte = cols[i].forte ? fb : f
          const lx = cols[i].dir ? x + ws[i] - 5 - fonte.widthOfTextAtSize(l, 8.5) : x + 5
          pag.drawText(l, { x: lx, y: y - 14 - j * 11, size: 8.5, font: fonte, color: NAVY })
        })
        x += ws[i]
      })
      y -= h
    }
  }
  const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`

  /* ---- capa ---- */
  const capaH = 96
  pag.drawRectangle({ x: 0, y: A4.h - capaH, width: A4.w, height: capaH, color: NAVY })
  pag.drawRectangle({ x: 0, y: A4.h - capaH - 4, width: A4.w, height: 4, color: LARANJA })
  let xt = M
  if (logo) {
    const lh = 40, lw = Math.min(120, (logo.width / logo.height) * lh), lh2 = lw / (logo.width / logo.height)
    pag.drawRectangle({ x: M - 6, y: A4.h - 24 - lh2 - 6, width: lw + 12, height: lh2 + 12, color: BRANCO })
    pag.drawImage(logo, { x: M, y: A4.h - 24 - lh2, width: lw, height: lh2 })
    xt = M + lw + 26
  }
  pag.drawText(limpar(fb, nomePasta.toUpperCase()), { x: xt, y: A4.h - 30, size: 7.5, font: fb, color: LARANJA })
  pag.drawText('Boletim consolidado', { x: xt, y: A4.h - 52, size: 19, font: fb, color: BRANCO })
  quebrar(`${escopo} · ${rotuloPeriodo(periodo)} · nº ${numero} · situação em ${dataHora(e.agora)}`, f, 9, A4.w - xt - M).slice(0, 2)
    .forEach((l, i) => pag.drawText(l, { x: xt, y: A4.h - 70 - i * 11, size: 9, font: f, color: rgb(0.85, 0.9, 0.95) }))
  y = A4.h - capaH - 22

  /* ---- panorama ---- */
  titulo('Panorama')
  const kpis: [string, string, RGB][] = [
    [`${b.vistoriados}/${b.locaisTotal}`, 'locais vistoriados', NAVY], [`${b.conformidade}%`, 'conformidade', NAVY],
    [String(b.boas), 'boas', SIT.Boa.ponto], [String(b.regulares), 'regulares', rgb(0.6, 0.42, 0)],
    [String(b.pessimas), 'péssimas', SIT['Péssima'].ponto], [String(b.visitas.length), 'visitas', NAVY],
  ]
  const kw = (LARG - 5 * 6) / 6
  espaco(48)
  kpis.forEach(([n, t, cor], i) => {
    const x = M + i * (kw + 6)
    pag.drawRectangle({ x, y: y - 42, width: kw, height: 42, color: CLARO })
    pag.drawText(n, { x: x + kw / 2 - fb.widthOfTextAtSize(n, 16) / 2, y: y - 22, size: 16, font: fb, color: cor })
    pag.drawText(limpar(f, t), { x: x + kw / 2 - f.widthOfTextAtSize(limpar(f, t), 7.5) / 2, y: y - 35, size: 7.5, font: f, color: CINZA })
  })
  y -= 54
  // barra empilhada: a situação dos locais pela última visita
  const total = b.boas + b.regulares + b.pessimas
  if (total) {
    espaco(34)
    let x = M
    for (const [n, k] of [[b.boas, 'Boa'], [b.regulares, 'Regular'], [b.pessimas, 'Péssima']] as [number, string][]) {
      if (!n) continue
      const w = (n / total) * LARG
      pag.drawRectangle({ x, y: y - 14, width: w, height: 14, color: SIT[k].ponto })
      const r = `${k === 'Boa' ? 'Boas' : k === 'Regular' ? 'Regulares' : 'Péssimas'} ${Math.round((n / total) * 100)}%`
      if (fb.widthOfTextAtSize(r, 7.5) < w - 8) pag.drawText(limpar(fb, r), { x: x + 5, y: y - 10.5, size: 7.5, font: fb, color: BRANCO })
      x += w
    }
    y -= 24
  }
  texto(`A situação de cada local é a da última visita concluída. Critério: ${REGRA_CLASSIFICACAO} Índice: 0 = tudo bom; 100 = tudo péssimo.`, { tam: 7.5, cor: CINZA })

  /* ---- ação imediata, manutenção e referência ---- */
  const linhaLocal = (x: Panorama['linhas'][number], prob = true) => [
    x.v.local.nome, x.v.local.regiao || x.v.sigla, x.v.nivel, String(x.v.pontos),
    ...(prob ? [[x.v.problemas.slice(0, 2).map((p) => p.item + (p.categoria ? ` (${p.categoria})` : '')).join(', '), x.reincidente > 1 ? `reincidente: ${x.reincidente} vezes péssima em 90 dias` : ''].filter(Boolean).join(' · ')] : []),
    dia(x.v.data), x.v.id,
  ]
  const colsLocal = (prob = true): Col[] => [
    { t: 'Local', w: 114, forte: true }, { t: 'Região', w: 52 }, { t: 'Situação', w: 62, nota: true }, { t: 'Índice', w: 34, dir: true },
    ...(prob ? [{ t: 'Principal problema', w: 126 }] : []), { t: 'Última visita', w: 56 }, { t: 'Relatório nº', w: 104 },
  ]
  const pess = b.criticas.filter((x) => x.v.nivel === 'Péssima'), regs = b.criticas.filter((x) => x.v.nivel === 'Regular')
  titulo(`Ação imediata (${pess.length})`)
  tabela(colsLocal(), pess.map((x) => linhaLocal(x)), 'Nenhum local péssimo neste recorte.')
  titulo(`Manutenção (${regs.length})`)
  tabela(colsLocal(), regs.map((x) => linhaLocal(x)), 'Nenhum local regular neste recorte.')
  titulo(`Referência: locais bons (${b.melhores.length})`)
  tabela(colsLocal(false), b.melhores.map((x) => linhaLocal(x, false)), 'Nenhum local bom neste recorte ainda.')

  /* ---- ocorrências ---- */
  titulo('Problemas mais frequentes')
  const causa = b.ocorrencias.some((o) => o.impacto)
  texto('Cada local conta uma vez por tipo de item, pela última visita.', { tam: 8, cor: CINZA })
  tabela(
    [{ t: 'Item', w: 120, forte: true }, { t: 'Locais', w: 40, dir: true }, { t: 'Péssimo', w: 44, dir: true }, { t: 'Regular', w: 44, dir: true }, { t: 'Categoria', w: 80 }, ...(causa ? [{ t: 'O que causa', w: 200 }] : [])],
    b.ocorrencias.map((o) => [o.item, String(o.locais), String(o.pessimo), String(o.regular), o.categoria ?? '-', ...(causa ? [o.impacto || '-'] : [])]),
    'Nenhum problema nas últimas visitas deste recorte.',
  )

  /* ---- por região (pasta inteira) ---- */
  if (pasta && !regiao && b.regioes.length > 1) {
    titulo('Por região')
    const linhas = b.regioes.map((rg) => {
      const ls = b.linhas.filter((x) => x.v.local.regiao === rg)
      const media = ls.length ? Math.round(ls.reduce((s, x) => s + x.v.pontos, 0) / ls.length) : -1
      return { rg, ls, media }
    }).sort((a, z) => z.media - a.media)
    tabela(
      [{ t: 'Região', w: 110, forte: true }, { t: 'Vistoriados', w: 70, dir: true }, { t: 'Péssimas', w: 60, dir: true }, { t: 'Regulares', w: 60, dir: true }, { t: 'Boas', w: 50, dir: true }, { t: 'Índice médio', w: 70, dir: true }],
      linhas.map(({ rg, ls, media }) => [rg, String(ls.length), String(ls.filter((x) => x.v.nivel === 'Péssima').length), String(ls.filter((x) => x.v.nivel === 'Regular').length), String(ls.filter((x) => x.v.nivel === 'Boa').length), media < 0 ? '-' : String(media)]),
      '',
    )
  }

  /* ---- faltam ---- */
  if (b.faltam.length) {
    titulo(`Faltam vistoriar (${b.faltam.length})`)
    tabela([{ t: 'Local', w: 200, forte: true }, { t: 'Região', w: 90 }, { t: 'Código', w: 110 }], b.faltam.map((l) => [l.nome, l.regiao, l.codigo]), '')
  }

  /* ---- visitas do período ---- */
  titulo(`Visitas do período (${b.visitas.length})`)
  tabela(
    [{ t: 'Data', w: 52 }, { t: 'Relatório nº', w: 104 }, { t: 'Local', w: 118, forte: true }, { t: 'Tipo de visita', w: 90 }, { t: 'Nota', w: 60, nota: true }, { t: 'Vistoriador(a)', w: 84 }],
    b.visitas.map((v) => [dia(v.data), v.id, v.local.nome, modoDe(v.modo).curto, v.nivel, v.vistoriador]),
    'Nenhuma visita neste período.',
  )

  /* ---- rodapé e marca d'água em todas as páginas ---- */
  const rod = limpar(f, `${nomePasta} · Time em Campo · Boletim nº ${numero} · ${escopo}`)
  const marca = limpar(f, marcaBoletim(e.extraidoPor, e.agora, numero, e.codigo))
  const n = paginas.length
  paginas.forEach((p, i) => {
    const { width: W, height: H } = p.getSize()
    p.drawLine({ start: { x: M, y: 30 }, end: { x: W - M - 6, y: 30 }, thickness: 0.5, color: LINHA })
    p.drawText(rod.length > 112 ? rod.slice(0, 109) + '...' : rod, { x: M, y: 18, size: 6.8, font: f, color: CINZA })
    const pg = `${i + 1}/${n}`
    p.drawText(pg, { x: W - M - 6 - f.widthOfTextAtSize(pg, 7.5), y: 18, size: 7.5, font: f, color: CINZA })
    p.drawRectangle({ x: W - BORDA, y: 0, width: BORDA, height: H, color: rgb(0.965, 0.973, 0.984) })
    p.drawLine({ start: { x: W - BORDA, y: 0 }, end: { x: W - BORDA, y: H }, thickness: 0.4, color: LINHA })
    let tam = 6.6
    const linha = `${marca} · Pág. ${i + 1}/${n}`
    while (tam > 3.8 && f.widthOfTextAtSize(linha, tam) > H - 24) tam -= 0.2
    const larg = f.widthOfTextAtSize(linha, tam)
    p.drawText(linha, { x: W - BORDA / 2 + tam / 3, y: Math.max(12, (H - larg) / 2), size: tam, font: f, color: rgb(0.42, 0.48, 0.55), rotate: degrees(90) })
  })
  const base = `Boletim ${numero} ${pasta?.sigla ?? 'Rede'} ${regiao}`.replace(/[^\p{L}\p{N} -]/gu, '').replace(/\s+/g, ' ').slice(0, 80).trim()
  return { bytes: await doc.save(), nome: `${base}.pdf`, paginas: n }
}
