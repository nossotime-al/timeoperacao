import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib'
import marcaUrl from '../assets/marca.png'
import { REGRA_CLASSIFICACAO } from '../lib/analise'
import { db, DEMO } from '../lib/firebase'
import { arquivoDaColeta } from './nuvem'
import { textoDistancia } from '../lib/geo'
import { trocarTermos } from '../lib/termos'
import { get, ref } from 'firebase/database'
import { PARCEIRAS, contar, fichaDo, type Arquivo, type ColetaDados, type Pergunta } from './coleta'
import { modoDe, nomeDoLocal, type Local } from './locais'
import type { Pasta } from './operacao'
import { roteiroDe } from './roteiros'
import { comparar, diaBR, emOrdem, fraseComparacao } from './comparar'
import { blocoDe, dataHora, parecer, rotuloCodigo, textoMarca, type Usuario, type Veredito } from './relatorio'

/*
 * O documento oficial da visita (etapa 4), no padrão do relatório de hoje (lib/pdf.ts): A4, capa azul com a faixa laranja,
 * seções numeradas, tabela por item, alerta crítico, assinaturas e rodapé com página.
 * O que muda, a pedido do dono (11/12):
 *   • todas as fotos vão juntas, no Anexo I, numeradas, cada uma com o carimbo e o item a que pertencem;
 *   • os PDFs anexados na visita entram inteiros no Anexo II (páginas copiadas), não só o nome;
 *   • marca d'água na borda de TODAS as páginas, como nos processos judiciais: quem baixou, e-mail, data e hora com segundos,
 *     número do relatório e o código de conferência. Cada download gera a sua.
 * Montado no próprio aparelho: nada sai dele para montar o PDF.
 */

const A4 = { w: 595.28, h: 841.89 }
const M = 40
const BORDA = 26 // faixa da marca d'água, à direita
const LARG = A4.w - 2 * M - 6
const NAVY = rgb(0.063, 0.212, 0.337), LARANJA = rgb(0.929, 0.537, 0.051), CINZA = rgb(0.31, 0.39, 0.46), LINHA = rgb(0.85, 0.89, 0.92), CLARO = rgb(0.94, 0.96, 0.98)
const BRANCO = rgb(1, 1, 1)
const COR_SIT: Record<string, { fundo: RGB; texto: RGB; ponto: RGB }> = {
  'Péssimo': { fundo: rgb(0.99, 0.89, 0.88), texto: rgb(0.49, 0.11, 0.07), ponto: rgb(0.75, 0.22, 0.17) },
  Regular: { fundo: rgb(1, 0.95, 0.81), texto: rgb(0.36, 0.26, 0), ponto: rgb(0.95, 0.72, 0.02) },
  Bom: { fundo: rgb(0.89, 0.96, 0.92), texto: rgb(0.07, 0.35, 0.23), ponto: rgb(0.12, 0.54, 0.33) },
}
const COR_RESP: Record<string, RGB> = { 'Sim': COR_SIT.Bom.ponto, 'Não': COR_SIT['Péssimo'].ponto, 'Não se aplica': CINZA }

function limpar(fonte: PDFFont, t: string): string {
  let s = ''
  for (const c of trocarTermos(t ?? '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}️]/gu, '')) {
    try { fonte.encodeText(c); s += c } catch { /* símbolo sem suporte */ }
  }
  return s.replace(/[ \t]+/g, ' ').trim()
}

async function fotoParaJpeg(blob: Blob, max = 1500): Promise<Uint8Array | null> {
  try {
    const img = await createImageBitmap(blob)
    const esc = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.74))
    return b ? new Uint8Array(await b.arrayBuffer()) : null
  } catch { return null }
}

async function logoDoCliente(orgao: string): Promise<string> {
  if (DEMO) return ''
  try { return String((await get(ref(db, `orgaos/${orgao}/config/logo_url`))).val() || '') } catch { return '' }
}

export type Entrada = {
  d: ColetaDados; pasta: Pasta; local: Local; perguntas: Pergunta[]; v: Veredito; numero: string; codigo: string
  /** quem fez a visita (vai na identificação e na assinatura) */
  vistoriador: Usuario
  /** quem está baixando agora (vai na marca d'água) */
  extraidoPor: Usuario; agora: string
}
export type Documento = { bytes: Uint8Array; nome: string; paginas: number; fotos: number; fotosSemArquivo: number; anexos: number; anexosFora: string[] }

/** Uma foto do anexo: de qual item, o número e o carimbo. */
type FotoAnexo = { arq: Arquivo; onde: string; situacao?: string }

export async function gerarDocumento(e: Entrada): Promise<Documento> {
  const { d, pasta, local, v, numero } = e
  const m = modoDe(d.modo)
  const titulo = d.montagem?.titulo || m.nome
  const roteiro = roteiroDe(d.modo)
  const [umBloco, blocos] = blocoDe(m.blocos)
  const nomeLocal = nomeDoLocal(local, pasta.sigla)

  const doc = await PDFDocument.create()
  doc.setTitle(`Relatório ${numero} · ${nomeLocal} · ${titulo}`)
  doc.setAuthor(`${e.vistoriador.nome} · ${pasta.nome} (${pasta.sigla})`)
  doc.setSubject(`Extraído por ${e.extraidoPor.nome} em ${dataHora(e.agora)} · código ${e.codigo}`)
  doc.setCreator('Time em Campo'); doc.setProducer('Time em Campo')
  doc.setKeywords([numero, e.codigo, pasta.sigla, titulo])
  const f = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)

  let logo: PDFImage | null = null
  const embutir = async (url: string) => { const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); return b[0] === 0x89 ? doc.embedPng(b) : doc.embedJpg(b) }
  const logoCliente = await logoDoCliente(pasta.orgao)
  if (logoCliente) { try { logo = await embutir(logoCliente) } catch { /* sem acesso: usa a marca */ } }
  if (!logo) { try { logo = await embutir(marcaUrl) } catch { /* sem logo */ } }

  let pag: PDFPage = doc.addPage([A4.w, A4.h])
  let y = A4.h - M
  const paginas: PDFPage[] = [pag]
  /** páginas que vieram dos PDFs anexados: recebem só a marca d'água, sem rodapé */
  const copiadas = new Set<PDFPage>()
  const novaPagina = () => { pag = doc.addPage([A4.w, A4.h]); paginas.push(pag); y = A4.h - M }
  const espaco = (h: number) => { if (y - h < M + 24) novaPagina() }

  const quebrar = (t: string, fonte: PDFFont, tam: number, larg: number): string[] => {
    const linhas: string[] = []
    for (const par of (t ?? '').split('\n')) {
      let atual = ''
      for (const p of limpar(fonte, par).split(' ')) {
        const tenta = atual ? atual + ' ' + p : p
        if (fonte.widthOfTextAtSize(tenta, tam) <= larg) atual = tenta
        else { if (atual) linhas.push(atual); atual = p }
      }
      linhas.push(atual)
    }
    return linhas
  }
  const texto = (t: string, o: { x?: number; tam?: number; fonte?: PDFFont; cor?: RGB; larg?: number; entre?: number } = {}) => {
    const tam = o.tam ?? 10, fonte = o.fonte ?? f, larg = o.larg ?? LARG, x = o.x ?? M, entre = o.entre ?? tam * 1.38
    for (const l of quebrar(t, fonte, tam, larg)) {
      espaco(entre)
      pag.drawText(l, { x, y: y - tam, size: tam, font: fonte, color: o.cor ?? NAVY })
      y -= entre
    }
  }
  let sec = 0
  const titulo_ = (t: string, numerar = true) => {
    espaco(48); y -= 10
    pag.drawText(limpar(fb, numerar ? `${++sec}. ${t}` : t), { x: M, y: y - 13, size: 13, font: fb, color: NAVY })
    y -= 19
    pag.drawRectangle({ x: M, y: y - 2, width: LARG, height: 1.6, color: LARANJA })
    y -= 10
  }
  /** Ficha de duas colunas (rótulo à esquerda, valor à direita), como a identificação do relatório de hoje. */
  const ficha = (linhas: [string, string, PDFFont?][]) => {
    for (const [k, val, fonte] of linhas) {
      const fv = fonte ?? f
      const ls = quebrar(val || '-', fv, 10, LARG - 132)
      const h = Math.max(1, ls.length) * 13.5 + 7
      espaco(h)
      pag.drawRectangle({ x: M, y: y - h, width: 124, height: h, color: CLARO })
      pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, borderColor: LINHA, borderWidth: 0.6 })
      quebrar(k, fb, 9, 116).slice(0, 2).forEach((l, i) => pag.drawText(l, { x: M + 6, y: y - 14 - i * 11, size: 9, font: fb, color: CINZA }))
      ls.forEach((l, i) => pag.drawText(l, { x: M + 132, y: y - 14 - i * 13.5, size: 10, font: fv, color: NAVY }))
      y -= h
    }
  }

  /* ---- capa ---- */
  const capaH = 96
  pag.drawRectangle({ x: 0, y: A4.h - capaH, width: A4.w, height: capaH, color: NAVY })
  pag.drawRectangle({ x: 0, y: A4.h - capaH - 4, width: A4.w, height: 4, color: LARANJA })
  let xt = M
  if (logo) {
    const lh = 40, lw = Math.min(120, (logo.width / logo.height) * lh)
    const lh2 = lw / (logo.width / logo.height)
    pag.drawRectangle({ x: M - 6, y: A4.h - 24 - lh2 - 6, width: lw + 12, height: lh2 + 12, color: BRANCO })
    pag.drawImage(logo, { x: M, y: A4.h - 24 - lh2, width: lw, height: lh2 })
    xt = M + lw + 26
  }
  pag.drawText(limpar(fb, `${pasta.nome} (${pasta.sigla})`.toUpperCase()), { x: xt, y: A4.h - 30, size: 7.5, font: fb, color: LARANJA })
  pag.drawText('Relatório de Visita Técnica', { x: xt, y: A4.h - 52, size: 19, font: fb, color: BRANCO })
  const sub = quebrar(`${titulo} · nº ${numero} · visita de ${dataHora(d.iniciada)}`, f, 9, A4.w - xt - M)
  sub.slice(0, 2).forEach((l, i) => pag.drawText(l, { x: xt, y: A4.h - 70 - i * 11, size: 9, font: f, color: rgb(0.85, 0.9, 0.95) }))
  y = A4.h - capaH - 22

  /* ---- identificação ---- */
  titulo_('Identificação')
  const fim = d.concluida ?? e.agora
  ficha([
    ['Local', nomeLocal, fb],
    ...(local.tipo || local.regiao ? [['Tipo · Região', [local.tipo, local.regiao].filter(Boolean).join(' · ')] as [string, string]] : []),
    ['Endereço', local.unidade.address || local.endereco],
    ...(local.codigo ? [[rotuloCodigo(d.modo, pasta), local.codigo] as [string, string]] : []),
    ['Tipo de visita', titulo],
    ['Início · fim', `${dataHora(d.iniciada)} · ${dataHora(fim)}`],
    ['Vistoriador(a)', `${e.vistoriador.nome} · ${pasta.nome} (${pasta.sigla})`],
  ])

  if (d.chegada) {
    const c = d.chegada
    y -= 8
    texto('Chegada ao local', { tam: 11, fonte: fb })
    texto(`${dataHora(c.em)} · GPS ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, { tam: 8.5, cor: CINZA })
    if (c.fora && c.distancia_m != null) texto(`Chegada registrada fora do local · ${textoDistancia(c.distancia_m)} do ponto de referência.`, { tam: 9.5, fonte: fb, cor: COR_SIT['Péssimo'].texto })
    else if (c.distancia_m != null) texto(`No local (${textoDistancia(c.distancia_m)} do ponto de referência).`, { tam: 8.5, cor: CINZA })
  }

  /* ---- classificação ---- */
  titulo_('Classificação da visita')
  const cn = COR_SIT[v.situacao]
  espaco(64)
  pag.drawRectangle({ x: M, y: y - 58, width: LARG, height: 58, color: cn.fundo })
  pag.drawCircle({ x: M + 30, y: y - 29, size: 15, color: cn.ponto })
  pag.drawText('CLASSIFICAÇÃO DO TIME', { x: M + 56, y: y - 22, size: 7.5, font: fb, color: cn.texto })
  pag.drawText(limpar(fb, `${local.avulso ? 'Local' : titulo.split(' · ')[0]} ${v.nome.toLowerCase()}`), { x: M + 56, y: y - 44, size: 18, font: fb, color: cn.texto })
  const ind = String(v.pontos)
  pag.drawText('ÍNDICE', { x: M + LARG - 70, y: y - 18, size: 7.5, font: fb, color: cn.texto })
  pag.drawText(ind, { x: M + LARG - 70, y: y - 42, size: 22, font: fb, color: cn.texto })
  pag.drawText('de 100', { x: M + LARG - 70 + fb.widthOfTextAtSize(ind, 22) + 4, y: y - 42, size: 8, font: f, color: cn.texto })
  y -= 68
  const kpis: [string, string, RGB][] = [
    [String(v.avaliados), `${blocos} avaliados`.length > 18 ? 'avaliados' : `${blocos} avaliados`, NAVY], [String(v.pessimos), 'péssimos', COR_SIT['Péssimo'].ponto],
    [String(v.regulares), 'regulares', rgb(0.6, 0.42, 0)], [String(v.bons), 'bons', COR_SIT.Bom.ponto],
    [String(v.fotos), 'fotos', NAVY], [String(v.audios + v.textos), 'relatos', NAVY],
  ]
  const kw = (LARG - 5 * 6) / 6
  espaco(46)
  kpis.forEach(([n, t, cor], i) => {
    const x = M + i * (kw + 6)
    pag.drawRectangle({ x, y: y - 42, width: kw, height: 42, color: CLARO })
    pag.drawText(n, { x: x + kw / 2 - fb.widthOfTextAtSize(n, 16) / 2, y: y - 22, size: 16, font: fb, color: cor })
    const tt = limpar(f, t).length > 18 ? limpar(f, t).slice(0, 17) + '.' : limpar(f, t)
    pag.drawText(tt, { x: x + kw / 2 - f.widthOfTextAtSize(tt, 7.5) / 2, y: y - 35, size: 7.5, font: f, color: CINZA })
  })
  y -= 52
  texto('Parecer: ' + parecer(d, v, m.blocos), { tam: 10 })
  texto(`Critério: ${REGRA_CLASSIFICACAO.replace(/ambientes/g, blocos)} Índice: 0 = tudo bom; 100 = tudo péssimo. A nota de cada ${umBloco} é da análise do time, a partir das falas, textos e fotos da visita${d.iaModelo ? ` (${d.iaModelo})` : ''}.`, { tam: 7.5, cor: CINZA })

  if (v.criticos.length) {
    const linhasAlerta = v.criticos.flatMap((a) => quebrar(`• ${a.nome}${a.categoria ? ' · ' + a.categoria : ''}`, fb, 9.5, LARG - 24))
    const h = 30 + linhasAlerta.length * 13
    espaco(h + 10)
    y -= 8
    pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, color: COR_SIT['Péssimo'].fundo, borderColor: COR_SIT['Péssimo'].ponto, borderWidth: 1.5 })
    pag.drawText(limpar(fb, `ALERTA CRÍTICO · ${v.criticos.length} ${v.criticos.length === 1 ? umBloco.toUpperCase() + ' PÉSSIMO' : blocos.toUpperCase() + ' PÉSSIMOS'}`), { x: M + 12, y: y - 18, size: 10.5, font: fb, color: COR_SIT['Péssimo'].ponto })
    linhasAlerta.forEach((l, i) => pag.drawText(l, { x: M + 12, y: y - 34 - i * 13, size: 9.5, font: fb, color: COR_SIT['Péssimo'].texto }))
    y -= h
  }

  /* ---- fotos numeradas na ordem do anexo (a tabela já aponta "fotos 3 a 5") ---- */
  const ordem: Record<string, number> = { 'Péssimo': 0, Regular: 1, Bom: 2 }
  const itens = [...d.ambientes].sort((a, b) => (ordem[a.ia?.situacao ?? ''] ?? 3) - (ordem[b.ia?.situacao ?? ''] ?? 3))
  const fotosAnexo: FotoAnexo[] = []
  const faixaDe = new Map<string, string>()
  for (const a of itens) {
    const fs = a.arquivos.filter((x) => !x.doc)
    if (!fs.length) continue
    const ini = fotosAnexo.length + 1
    fs.forEach((arq) => fotosAnexo.push({ arq, onde: a.nome, situacao: a.ia?.situacao }))
    faixaDe.set(a.id, fs.length === 1 ? `foto ${ini}` : `fotos ${ini} a ${ini + fs.length - 1}`)
  }
  for (const ap of d.apoios) for (const id of ap.fotos ?? []) fotosAnexo.push({ arq: { id, nome: 'apoio', tipo: 'image/jpeg', em: ap.em }, onde: `Apoio · ${ap.para}` })

  /* ---- situação de cada item ---- */
  titulo_(`Situação de cada ${umBloco}`)
  const c1 = 128, c2 = 74, c3 = LARG - c1 - c2
  const cabecalho = () => {
    espaco(22)
    pag.drawRectangle({ x: M, y: y - 18, width: LARG, height: 18, color: NAVY })
    ;([[umBloco.charAt(0).toUpperCase() + umBloco.slice(1), 0], ['Situação', c1], ['O que foi observado', c1 + c2]] as [string, number][]).forEach(([t, dx]) =>
      pag.drawText(limpar(fb, t), { x: M + 6 + dx, y: y - 13, size: 8.5, font: fb, color: BRANCO }))
    y -= 18
  }
  cabecalho()
  for (const a of itens) {
    const s = a.ia?.situacao
    const cat = s === 'Péssimo' && a.ia?.categoria ? `[${a.ia.categoria}] ` : ''
    const desc = quebrar(cat + (a.ia?.descricao || (s === 'Bom' ? 'Sem problemas.' : '-')), f, 9, c3 - 12)
    const relatos = a.registros.map((r) => (r.texto || r.ouvido || '').trim()).filter(Boolean)
    const relL = relatos.length ? quebrar(`Relato${relatos.length > 1 ? 's' : ''}: ${relatos.join(' / ')}`, f, 7.5, c3 - 12).slice(0, 6) : []
    const c = contar(a)
    const prova = [faixaDe.get(a.id) ? `Ver ${faixaDe.get(a.id)} no Anexo I` : '', c.audios ? `${c.audios} áudio(s)` : '', c.docs ? `${c.docs} documento(s) no Anexo II` : ''].filter(Boolean).join(' · ')
    const provL = prova ? quebrar(prova, fb, 7.5, c3 - 12) : []
    const nomeL = quebrar(a.nome, fb, 9, c1 - 12)
    const h = Math.max(nomeL.length * 12, desc.length * 12 + relL.length * 10 + provL.length * 10) + 10
    if (y - h < M + 24) { novaPagina(); cabecalho() }
    const cs = s ? COR_SIT[s] : null
    if (s === 'Péssimo') pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, color: COR_SIT['Péssimo'].fundo })
    else if (cs) pag.drawRectangle({ x: M + c1, y: y - h, width: c2, height: h, color: cs.fundo })
    pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, borderColor: LINHA, borderWidth: 0.6 })
    nomeL.forEach((l, i) => pag.drawText(l, { x: M + 6, y: y - 15 - i * 12, size: 9, font: fb, color: NAVY }))
    if (cs && s) {
      pag.drawCircle({ x: M + c1 + 11, y: y - 12, size: 4, color: cs.ponto })
      pag.drawText(limpar(fb, s), { x: M + c1 + 19, y: y - 15, size: 9, font: fb, color: cs.texto })
    } else pag.drawText('-', { x: M + c1 + 8, y: y - 15, size: 9, font: f, color: CINZA })
    let yy = y - 15
    desc.forEach((l) => { pag.drawText(l, { x: M + c1 + c2 + 6, y: yy, size: 9, font: f, color: NAVY }); yy -= 12 })
    relL.forEach((l) => { pag.drawText(l, { x: M + c1 + c2 + 6, y: yy + 2, size: 7.5, font: f, color: CINZA }); yy -= 10 })
    provL.forEach((l) => { pag.drawText(l, { x: M + c1 + c2 + 6, y: yy + 2, size: 7.5, font: fb, color: LARANJA }); yy -= 10 })
    y -= h
  }

  /* ---- sugestão 30: comparação com a visita anterior do mesmo local (a que ficou guardada na visita) ---- */
  if (d.anterior) {
    const cmp = comparar(d, e.perguntas, d.anterior)
    titulo_('Comparação com a visita anterior')
    texto(fraseComparacao(cmp), { tam: 9.5 })
    texto(`Índice: ${cmp.pontosAntes} na visita de ${diaBR(cmp.anterior.dia)} (${cmp.anterior.por}) e ${cmp.pontosAgora} nesta. 0 é tudo bom.`, { tam: 8.5, cor: CINZA })
    y -= 4
    const k1 = 160, k2 = 92, k3 = 92
    const MUD: Record<string, { t: string; cor: RGB }> = {
      melhorou: { t: 'Melhorou', cor: COR_SIT.Bom.ponto }, piorou: { t: 'Piorou', cor: COR_SIT['Péssimo'].ponto },
      igual: { t: 'Igual', cor: CINZA }, novo: { t: 'Novo nesta visita', cor: NAVY },
    }
    const cab = () => {
      espaco(22)
      pag.drawRectangle({ x: M, y: y - 18, width: LARG, height: 18, color: NAVY })
      ;([[umBloco.charAt(0).toUpperCase() + umBloco.slice(1), 0], [diaBR(cmp.anterior.dia), k1], ['Nesta visita', k1 + k2], ['Mudou', k1 + k2 + k3]] as [string, number][]).forEach(([t, dx]) =>
        pag.drawText(limpar(fb, t), { x: M + 6 + dx, y: y - 13, size: 8.5, font: fb, color: BRANCO }))
      y -= 18
    }
    const celSit = (sit: string | undefined, x: number, w: number, h: number) => {
      const cs = sit ? COR_SIT[sit] : null
      if (!cs) { pag.drawText(limpar(f, sit ? sit : 'não avaliado'), { x: x + 8, y: y - 15, size: 8.5, font: f, color: CINZA }); return }
      pag.drawRectangle({ x, y: y - h, width: w, height: h, color: cs.fundo })
      pag.drawCircle({ x: x + 11, y: y - 12, size: 4, color: cs.ponto })
      pag.drawText(limpar(fb, sit!), { x: x + 19, y: y - 15, size: 9, font: fb, color: cs.texto })
    }
    espaco(18 + 32) // o cabeçalho da tabela não fica sozinho no fim da página
    cab()
    const linhas = [...emOrdem(cmp).map((x) => ({ nome: x.nome, antes: x.antes as string | undefined, agora: x.agora as string | undefined, m: MUD[x.mudanca] })),
      ...cmp.saiu.map((x) => ({ nome: x.nome, antes: x.situacao as string | undefined, agora: 'não visto', m: { t: 'Não visto agora', cor: CINZA } }))]
    for (const l of linhas) {
      const nomeL = quebrar(l.nome, fb, 9, k1 - 12)
      const h = nomeL.length * 12 + 10
      if (y - h < M + 24) { novaPagina(); cab() }
      pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, borderColor: LINHA, borderWidth: 0.6 })
      nomeL.forEach((t, i) => pag.drawText(t, { x: M + 6, y: y - 15 - i * 12, size: 9, font: fb, color: NAVY }))
      celSit(l.antes, M + k1, k2, h)
      celSit(l.agora, M + k1 + k2, k3, h)
      pag.drawText(limpar(fb, l.m.t), { x: M + k1 + k2 + k3 + 6, y: y - 15, size: 9, font: fb, color: l.m.cor })
      y -= h
    }
    const confMud = cmp.conferencia.filter((x) => x.mudanca === 'melhorou' || x.mudanca === 'piorou')
    if (confMud.length) {
      y -= 4
      texto('Conferência que mudou: ' + confMud.map((x) => `${x.t} (era ${x.antes}, agora ${x.agora})`).join('; ') + '.', { tam: 8.5, cor: CINZA })
    }
  }

  /* ---- conferência do roteiro ---- */
  if (e.perguntas.length) {
    titulo_('Conferência')
    if (roteiro?.fonte) texto(`Conferido em: ${roteiro.fonte}.`, { tam: 8.5, cor: CINZA })
    y -= 2
    const cr = 96
    for (const [i, p] of e.perguntas.entries()) {
      const r = d.conferencia[p.id]
      const ls = quebrar(`${i + 1}. ${p.t}`, f, 9.5, LARG - cr - 14)
      const h = ls.length * 12.5 + 9
      espaco(h)
      if (r === 'Não') pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, color: COR_SIT['Péssimo'].fundo })
      pag.drawRectangle({ x: M, y: y - h, width: LARG, height: h, borderColor: LINHA, borderWidth: 0.6 })
      ls.forEach((l, k) => pag.drawText(l, { x: M + 6, y: y - 15 - k * 12.5, size: 9.5, font: f, color: NAVY }))
      const rt = limpar(fb, r ?? 'Sem resposta')
      pag.drawText(rt, { x: M + LARG - 8 - fb.widthOfTextAtSize(rt, 9.5), y: y - 15, size: 9.5, font: fb, color: r ? COR_RESP[r] : CINZA })
      y -= h
    }
  }

  /* ---- ficha / termo ---- */
  const fc = fichaDo(d.modo)
  if (fc && fc.campos.some((c) => d.ficha[c.id] != null && d.ficha[c.id] !== '')) {
    titulo_(fc.titulo)
    ficha(fc.campos.filter((c) => d.ficha[c.id] != null && d.ficha[c.id] !== '').map((c) => {
      const val = d.ficha[c.id]
      return [c.rotulo, c.tipo === 'escala' ? `${val}${c.sufixo}` : String(val), c.tipo === 'opcoes' && c.ruim?.includes(String(val)) ? fb : undefined] as [string, string, PDFFont?]
    }))
  }

  /* ---- notificação da Vigilância Sanitária (documento próprio, no formato oficial) ---- */
  if (d.notificacao) {
    const nt = d.notificacao
    const assin = [nt.notificado ? `notificado: ${nt.notificado.nome}` : nt.recusa ? 'notificado recusou-se a assinar' : '', nt.tecnico ? `técnico: ${nt.tecnico.nome}` : ''].filter(Boolean).join(' · ')
    titulo_('Notificação')
    ficha([
      ['Número', nt.numero || '-'] as [string, string],
      ['Fiscalização', dataHora(nt.quando)] as [string, string],
      ['Legislação infringida', nt.legislacao || '-'] as [string, string],
      ['Prazo para sanar', nt.prazo ? `${nt.prazo} dias` : '-', fb] as [string, string, PDFFont],
      ['Assinaturas', assin || 'Sem assinaturas'] as [string, string],
    ])
    texto('A notificação sai em documento próprio, no formato do formulário oficial, com os seus anexos.', { tam: 8, cor: CINZA })
  }

  /* ---- apoio de outras secretarias ---- */
  if (d.apoios.length) {
    titulo_('Apoio de outras secretarias')
    for (const [i, a] of d.apoios.entries()) {
      const faz = PARCEIRAS.find((p) => p.sigla === a.para)?.faz
      espaco(40)
      texto(`${i + 1}. ${a.para}${faz ? ' · ' + faz : ''}${a.prioridade && a.prioridade !== 'normal' ? ' · prioridade ' + a.prioridade : ''}`, { tam: 10, fonte: fb })
      if (a.tipo) texto(a.tipo, { tam: 9, cor: CINZA })
      if (a.texto) texto(a.texto, { tam: 10 })
      texto([`Pedido em ${dataHora(a.em)}`, a.onde ? `onde: ${a.onde}` : '', a.pessoa ? `quem: ${a.pessoa}` : '', a.ponto ? `GPS ${a.ponto.lat.toFixed(5)}, ${a.ponto.lng.toFixed(5)}` : '',
        a.resolvido ? `resolvido em ${dataHora(a.resolvido)}` : a.recusado ? `recusado em ${dataHora(a.recusado)}${a.motivo ? `: ${a.motivo}` : ''}` : a.recebido ? `recebido em ${dataHora(a.recebido)}` : 'aguardando a secretaria'].filter(Boolean).join(' · '), { tam: 8, cor: CINZA })
      y -= 4
    }
  }

  /* ---- assinaturas ---- */
  espaco(96); y -= 54
  const aw = (LARG - 40) / 2
  if (d.assinatura?.png) {
    try {
      const b64 = d.assinatura.png.split(',')[1] ?? ''
      const img = await doc.embedPng(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)))
      const largura = Math.min(170, aw), altura = Math.min(50, largura * (img.height / img.width))
      const lg = altura / (img.height / img.width)
      pag.drawImage(img, { x: M + aw + 40 + aw / 2 - lg / 2, y: y + 3, width: lg, height: altura })
    } catch { /* assinatura ilegível: sai sem o traço */ }
  }
  const resp = d.assinatura ? [d.assinatura.nome, [d.assinatura.cargo, `assinado em ${dataHora(d.assinatura.em)}`].filter(Boolean).join(' · ')] : ['Responsável pelo local', 'Sem assinatura nesta visita']
  ;[[e.vistoriador.nome || 'Vistoriador(a)', `Vistoriador(a) · ${pasta.sigla}`], resp].forEach(([nome, papel], i) => {
    const x = M + i * (aw + 40)
    pag.drawLine({ start: { x, y }, end: { x: x + aw, y }, thickness: 0.8, color: NAVY })
    const n = limpar(fb, nome).slice(0, 48), p = quebrar(papel, f, 8, aw)
    pag.drawText(n, { x: x + aw / 2 - fb.widthOfTextAtSize(n, 9.5) / 2, y: y - 13, size: 9.5, font: fb, color: NAVY })
    p.slice(0, 2).forEach((l, k) => pag.drawText(l, { x: x + aw / 2 - f.widthOfTextAtSize(l, 8) / 2, y: y - 25 - k * 10, size: 8, font: f, color: CINZA }))
  })
  y -= 40

  /* ---- Anexo I: todas as fotos ---- */
  let semArquivo = 0
  if (fotosAnexo.length) {
    novaPagina()
    titulo_(`Anexo I · Registro fotográfico (${fotosAnexo.length} ${fotosAnexo.length === 1 ? 'foto' : 'fotos'})`, false)
    texto('Todas as fotos da visita, com o carimbo de data, hora e lugar feito na hora da foto.', { tam: 8.5, cor: CINZA })
    y -= 4
    const imgs: { fa: FotoAnexo; img: PDFImage | null }[] = []
    for (const fa of fotosAnexo) {
      const blob = await arquivoDaColeta(fa.arq.id, fa.arq.url).catch(() => null)
      const bytes = blob ? await fotoParaJpeg(blob) : null
      if (!bytes) semArquivo++
      let img: PDFImage | null = null
      if (bytes) { try { img = await doc.embedJpg(bytes) } catch { semArquivo++ } }
      imgs.push({ fa, img })
    }
    let num = 0
    for (let i = 0; i < imgs.length; i += 2) {
      const par = imgs.slice(i, i + 2)
      const sozinha = par.length === 1
      const w = sozinha ? LARG : (LARG - 12) / 2
      const alturas = par.map(({ img }) => (img ? Math.min(sozinha ? 330 : 205, (img.height / img.width) * w) : 90))
      const legendas = par.map(({ fa }) => {
        const a = fa.arq
        const onde = [dataHora(a.em), a.galeria ? 'foto da galeria' : '', a.lat != null && a.lng != null ? `GPS ${a.lat.toFixed(5)}, ${a.lng.toFixed(5)}` : ''].filter(Boolean).join(' · ')
        return { t: quebrar(fa.onde + (fa.situacao ? ` · ${fa.situacao}` : ''), fb, 9, w - 4), s: quebrar([onde, a.endereco ?? ''].filter(Boolean).join(' · '), f, 7.5, w - 4) }
      })
      const h = Math.max(...alturas) + Math.max(...legendas.map((l) => l.t.length * 11 + l.s.length * 9.5)) + 22
      espaco(h)
      par.forEach(({ img }, j) => {
        const x = M + j * (w + 12), ah = alturas[j]
        num++
        if (img) {
          const iw = Math.min(w, (img.width / img.height) * ah)
          pag.drawImage(img, { x: x + (w - iw) / 2, y: y - ah, width: iw, height: ah })
        } else {
          pag.drawRectangle({ x, y: y - ah, width: w, height: ah, color: CLARO })
          pag.drawText('Foto não disponível neste aparelho', { x: x + 8, y: y - ah / 2, size: 8, font: f, color: CINZA })
        }
        const rot = `Foto ${num}`
        pag.drawRectangle({ x, y: y - 14, width: fb.widthOfTextAtSize(rot, 7.5) + 10, height: 14, color: NAVY })
        pag.drawText(rot, { x: x + 5, y: y - 10, size: 7.5, font: fb, color: BRANCO })
        let yy = y - ah - 12
        legendas[j].t.forEach((l) => { pag.drawText(l, { x: x + 2, y: yy, size: 9, font: fb, color: NAVY }); yy -= 11 })
        legendas[j].s.forEach((l) => { pag.drawText(l, { x: x + 2, y: yy, size: 7.5, font: f, color: CINZA }); yy -= 9.5 })
      })
      y -= h
    }
  }

  /* ---- Anexo II: os PDFs anexados, inteiros ---- */
  const docsAnexo = d.ambientes.flatMap((a) => a.arquivos.filter((x) => x.doc).map((arq) => ({ arq, onde: a.nome })))
  const anexosFora: string[] = []
  let anexos = 0
  if (docsAnexo.length) {
    novaPagina()
    titulo_(`Anexo II · Documentos anexados (${docsAnexo.length})`, false)
    const capas: { pg: PDFPage; nome: string }[] = []
    for (const [i, { arq, onde }] of docsAnexo.entries()) {
      texto(`${i + 1}. ${arq.nome} · ${onde} · anexado em ${dataHora(arq.em)}`, { tam: 9.5 })
      capas.push({ pg: pag, nome: arq.nome })
    }
    for (const { arq } of docsAnexo) {
      try {
        const blob = await arquivoDaColeta(arq.id, arq.url)
        if (!blob) throw new Error('sem arquivo')
        const outro = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()), { ignoreEncryption: false })
        const trazidas = await doc.copyPages(outro, outro.getPageIndices())
        for (const cp of trazidas) { doc.addPage(cp); paginas.push(cp); copiadas.add(cp) }
        anexos++
      } catch { anexosFora.push(arq.nome) }
    }
    if (anexosFora.length) {
      pag = paginas[paginas.indexOf(capas[0].pg)]
      texto(`Não entraram neste PDF (protegidos ou fora deste aparelho): ${anexosFora.join(', ')}.`, { tam: 8.5, cor: COR_SIT['Péssimo'].texto })
    }
  }

  /* ---- rodapé e marca d'água em todas as páginas (as do Anexo II também) ---- */
  const rod = limpar(f, `${pasta.nome} (${pasta.sigla}) · Time em Campo · Relatório nº ${numero} · ${nomeLocal}`)
  const marca = limpar(f, textoMarca(e.extraidoPor, e.agora, numero, e.codigo))
  const total = paginas.length
  paginas.forEach((p, i) => {
    const { width: W, height: H } = p.getSize()
    const nossa = !copiadas.has(p)
    // rodapé só nas páginas do relatório; as dos PDFs anexados ficam como vieram
    if (nossa) {
      p.drawLine({ start: { x: M, y: 30 }, end: { x: W - M - 6, y: 30 }, thickness: 0.5, color: LINHA })
      p.drawText(rod.length > 112 ? rod.slice(0, 109) + '...' : rod, { x: M, y: 18, size: 6.8, font: f, color: CINZA })
      const pg = `${i + 1}/${total}`
      p.drawText(pg, { x: W - M - 6 - f.widthOfTextAtSize(pg, 7.5), y: 18, size: 7.5, font: f, color: CINZA })
    }
    // marca d'água na borda direita, de baixo para cima, como nos processos judiciais (em todas, inclusive nas anexadas)
    p.drawRectangle({ x: W - BORDA, y: 0, width: BORDA, height: H, color: rgb(0.965, 0.973, 0.984), opacity: nossa ? 1 : 0.9 })
    p.drawLine({ start: { x: W - BORDA, y: 0 }, end: { x: W - BORDA, y: H }, thickness: 0.4, color: LINHA })
    let tam = 6.6
    const linha = `${marca} · Pág. ${i + 1}/${total}`
    while (tam > 3.8 && f.widthOfTextAtSize(linha, tam) > H - 24) tam -= 0.2
    const larg = f.widthOfTextAtSize(linha, tam)
    p.drawText(linha, { x: W - BORDA / 2 + tam / 3, y: Math.max(12, (H - larg) / 2), size: tam, font: f, color: rgb(0.42, 0.48, 0.55), rotate: degrees(90) })
  })

  const base = `Relatorio ${numero} ${nomeLocal}`.replace(/[^\p{L}\p{N} -]/gu, '').replace(/\s+/g, ' ').slice(0, 80).trim()
  return { bytes: await doc.save(), nome: `${base}.pdf`, paginas: total, fotos: fotosAnexo.length, fotosSemArquivo: semArquivo, anexos, anexosFora }
}
