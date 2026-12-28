import { equalTo, get, orderByChild, query, ref, serverTimestamp, set, update } from 'firebase/database'
import { ref as refArq, uploadBytes } from 'firebase/storage'
import { enderecoSemChave } from '../lib/anexoSeguro' // dono 27/12: anexo sem chave, aberto só pelo servidor
import { chavePendencia, midiaDemo } from '../lib/armazenamento'
import { auth, db, DEMO, limpo, storage } from '../lib/firebase'
import { comTempo, ehFalhaDeRede, semInternet } from '../lib/offline'
import { hoje, type Ambiente, type Fala, type Midia, type Situacao, type Vistoria } from '../lib/modelo'
import type { AmbienteC, ColetaDados, NotaIA } from './coleta'
import type { Local } from './locais'
import { anteriorDe, type Anterior } from './comparar'

/*
 * A coleta nova no banco, do mesmo jeito que o app de hoje grava (lib/armazenamento.salvarVistoria):
 *  - a visita vira uma inspeção em orgaos/{secretaria}/inspecoes/{id}: rascunho (draft) enquanto está aberta,
 *    concluída (completed) quando o documento sai; ambientes em rooms, falas em rooms[].falas, fotos em photos;
 *  - o que só a tela nova tem (tipo de visita, conferência, ficha, apoios, montagem, cargo de quem assinou)
 *    vai junto, em "coleta", sem mudar o que o app de hoje e o painel já leem;
 *  - cada foto sobe para a nuvem assim que é anexada (mesmo caminho das fotos de hoje); áudio fica no aparelho,
 *    como hoje (a nuvem só aceita foto e PDF), e vai para a IA quando ela dá a nota;
 *  - a nota é da IA do servidor (função "ia", tipo "vistoria"), só quando o vistoriador pede.
 * Nada disso roda na prévia (?demo).
 */
const URL_IA = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/ia'
const FOTOS_POR_AMBIENTE = 4
const FOTOS_NO_TOTAL = 40
const no = (orgao: string, ...p: string[]) => ref(db, ['orgaos', orgao, ...p].join('/'))
const caminho = (orgao: string, ...p: string[]) => ['orgaos', orgao, ...p].join('/')

export type Nuvem = { vid: string; estado: 'rascunho' | 'concluida'; em: string }
export type EstadoNuvem = 'na-nuvem' | 'enviando' | 'so-aqui' | 'travada'

/** A coleta como inspeção do app de hoje. Péssimo leva a marca de reincidência, igual hoje. */
export function paraVistoria(d: ColetaDados, local: Local, vid: string, uid: string, vistoriador: string): Vistoria {
  const rooms: Ambiente[] = d.ambientes.map((a) => {
    const falas: Fala[] = a.registros.map((r) => limpo({ id: r.id, tipo: r.tipo, texto: r.texto, em: r.em, dur: r.dur, quem: r.quem }) as Fala)
    const s = a.ia?.situacao
    return limpo({
      id: a.id, name: a.nome, situacao: s, descricao: a.ia?.descricao || undefined,
      categoria_problema: s === 'Péssimo' ? a.ia?.categoria : undefined, reincidencia_pendente: s === 'Péssimo' ? true : undefined,
      falas: falas.length ? falas : undefined,
    }) as Ambiente
  })
  const photos: Midia[] = d.ambientes.flatMap((a) => a.arquivos.filter((x) => !x.doc).map((x) => limpo({
    id: x.id, type: x.tipo || 'image/jpeg', name: x.nome, caption: a.nome, room: a.id, drive: x.url, lat: x.lat, lng: x.lng, tirada_em: x.em,
  }) as Midia))
  return limpo({
    id: vid, unit_id: local.unidade.id, owner: uid, inspector: vistoriador,
    inspected_on: d.iniciada ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date(d.iniciada)) : hoje(),
    status: d.concluida ? 'completed' : 'draft', rooms, photos, general_reason: '', general_by: '',
    assinatura: d.assinatura ? { nome: d.assinatura.nome, png: d.assinatura.png, em: d.assinatura.em } : undefined,
    chegada: d.chegada ? { lat: d.chegada.lat, lng: d.chegada.lng, em: d.chegada.em, fora: d.chegada.fora, distancia_m: d.chegada.distancia_m } : undefined,
    ia: d.iaEm ? { em: d.iaEm, modelo: d.iaModelo } : undefined,
    coleta: {
      versao: 1, modo: d.modo, local: d.localId, local_nome: d.localNome, iniciada: d.iniciada, concluida: d.concluida,
      conferencia: d.conferencia, ficha: d.ficha, apoios: d.apoios, montagem: d.montagem, cargo: d.assinatura?.cargo,
      docs: d.ambientes.flatMap((a) => a.arquivos.filter((x) => x.doc).map((x) => ({ id: x.id, nome: x.nome, room: a.id, url: x.url }))),
      extracoes: d.extracoes,
      anterior: d.anterior ?? undefined,
      notificacao: d.notificacao ? {
        ...d.notificacao,
        anexos: d.notificacao.anexos.map((x) => limpo({ id: x.id, nome: x.nome, tipo: x.tipo, em: x.em, url: x.url, lat: x.lat, lng: x.lng, doc: x.doc })),
      } : undefined,
    },
  }) as Vistoria
}

/**
 * Grava a visita no banco da secretaria dela. Devolve o que aconteceu:
 * ok (gravou), so-aqui (sem internet: fica no aparelho e vai depois) ou travada (o banco não aceitou:
 * por exemplo, uma visita já concluída, que só o ADM muda).
 */
export async function gravarNaNuvem(d: ColetaDados, local: Local, vid: string, vistoriador: string): Promise<'ok' | 'so-aqui' | 'travada'> {
  if (DEMO) return 'ok'
  const u = auth.currentUser
  if (!u) return 'so-aqui'
  if (semInternet()) return 'so-aqui'
  const v = paraVistoria(d, local, vid, u.uid, vistoriador)
  try {
    const antes = await get(no(d.orgao, 'inspecoes', vid)).catch(() => null)
    const remoto = antes?.exists() ? (antes.val() as Vistoria) : null
    const agora = new Date().toISOString()
    await set(no(d.orgao, 'inspecoes', vid), limpo({ ...v, owner: remoto?.owner ?? u.uid, created_at: remoto?.created_at ?? agora, updated_at: agora }))
    if (v.status === 'completed' && remoto?.status !== 'completed') {
      // pendências para o cruzamento de reincidência (como hoje: só o ADM grava; para os outros, o banco recusa e segue)
      const p: Record<string, unknown> = {}
      for (const r of v.rooms.filter((x) => x.situacao === 'Péssimo' && x.categoria_problema)) {
        p[`${v.unit_id}/${chavePendencia(r.name, r.categoria_problema!)}`] = { unidade_id: v.unit_id, ambiente: r.name, categoria_problema: r.categoria_problema, status: 'aberto', inspecao_id: vid, desde: serverTimestamp() }
      }
      if (Object.keys(p).length) await update(no(d.orgao, 'pendencias'), p).catch(() => undefined)
    }
    return 'ok'
  } catch (e) {
    return ehFalhaDeRede(e) ? 'so-aqui' : 'travada'
  }
}

/** Sobe uma foto (ou PDF anexado) para a pasta da visita, no mesmo caminho das fotos de hoje. Devolve o endereço. */
export async function enviarArquivo(orgao: string, vid: string, room: string, id: string, blob: Blob, pdf = false): Promise<string | null> {
  if (DEMO || !auth.currentUser || semInternet()) return null
  try {
    const r = refArq(storage, caminho(orgao, 'inspecoes', vid, room, id + (pdf ? '.pdf' : '.jpg')))
    await uploadBytes(r, blob, { contentType: blob.type || (pdf ? 'application/pdf' : 'image/jpeg') })
    return enderecoSemChave(r.fullPath)
  } catch { return null }
}

/** Foto ou áudio: do aparelho; sem ele, da nuvem (até o limite). */
async function blobDe(id: string, url?: string, max = Infinity): Promise<Blob | null> {
  const b = (await midiaDemo(id).catch(() => undefined)) ?? (url ? await fetch(url).then((r) => (r.ok ? r.blob() : undefined)).catch(() => undefined) : undefined)
  return b && b.size < max ? b : null
}
export { blobDe as arquivoDaColeta }

async function fotoPequena(b: Blob): Promise<string | null> {
  try {
    const img = await createImageBitmap(b)
    const k = Math.min(1, 768 / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.7).split(',')[1] ?? null
  } catch { return null }
}
const base64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = erro; r.readAsDataURL(b) })

type NotaServidor = { id: string; situacao: Situacao; descricao: string; categoria_problema?: string }

/** Pede à IA a nota de cada ambiente (a visita já gravada no banco). Mesmo pedido do app de hoje (avaliarComIA). */
export async function notaDaIA(d: ColetaDados, vid: string, progresso: (t: string) => void): Promise<{ notas: Map<string, NotaIA>; modelo?: string; transcricoes: Map<string, string> }> {
  const midias: { room: string; tipo: 'foto' | 'audio'; mime: string; b64: string; fala?: string }[] = []
  let total = 0
  for (const a of d.ambientes) {
    progresso(`Preparando ${a.nome}…`)
    for (const x of a.arquivos.filter((y) => !y.doc).slice(0, FOTOS_POR_AMBIENTE)) {
      if (total >= FOTOS_NO_TOTAL) break
      const b = await blobDe(x.id, x.url)
      const b64 = b ? await fotoPequena(b) : null
      if (b64) { midias.push({ room: a.id, tipo: 'foto', mime: 'image/jpeg', b64 }); total++ }
    }
    for (const r of a.registros.filter((y) => y.tipo === 'audio' && !y.texto.trim())) {
      const b = await blobDe(r.id, undefined, 3 * 1024 * 1024)
      if (b) midias.push({ room: a.id, tipo: 'audio', fala: r.id, mime: (b.type || 'audio/mp4').split(';')[0], b64: await base64(b) })
    }
  }
  progresso('Ouvindo os áudios e avaliando…')
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Entre de novo no app.')
  const r = await fetch(URL_IA, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'vistoria', org: d.orgao, id: vid, midias }) })
  const j = (await r.json().catch(() => ({}))) as { erro?: string; notas?: NotaServidor[]; modelo?: string; transcricoes?: { fala: string; texto: string }[] }
  if (!r.ok || !j.notas) throw new Error(j.erro || 'Não foi possível gerar a nota agora. A visita continua salva; tente de novo em instantes.')
  return {
    notas: new Map(j.notas.map((n) => [n.id, { situacao: n.situacao, descricao: n.descricao, categoria: n.categoria_problema }])),
    modelo: j.modelo,
    transcricoes: new Map((j.transcricoes ?? []).map((t) => [t.fala, t.texto])),
  }
}

/** Ambientes com a nota que voltou e as falas transcritas. */
export function aplicarNotas(ambs: AmbienteC[], notas: Map<string, NotaIA>, transcricoes: Map<string, string>): AmbienteC[] {
  return ambs.map((a) => ({
    ...a,
    registros: a.registros.map((r) => (r.tipo === 'audio' && !r.texto && transcricoes.get(r.id) ? { ...r, texto: transcricoes.get(r.id)! } : r)),
    ia: notas.get(a.id) ?? a.ia,
  }))
}

/** O documento concluído vai para a nuvem (relatorios/{id}.pdf), como hoje; os links ficam em relatorios/{id} quando o banco aceita. */
export async function enviarDocumento(d: ColetaDados, bytes: Uint8Array, nome: string): Promise<void> {
  if (DEMO || !d.nuvem || !auth.currentUser || semInternet()) return
  try {
    const vid = d.nuvem.vid
    const r = refArq(storage, caminho(d.orgao, 'relatorios', vid + '.pdf'))
    await uploadBytes(r, new Blob([bytes as BlobPart], { type: 'application/pdf' }), { contentType: 'application/pdf', contentDisposition: `inline; filename="${nome}"` })
    const pdf_url = enderecoSemChave(r.fullPath)
    const fotos: Record<string, string> = {}
    for (const a of d.ambientes) for (const x of a.arquivos) if (x.url && !x.doc) fotos[x.id] = x.url
    await set(no(d.orgao, 'relatorios', vid), limpo({ inspection_id: vid, pasta_url: '', pdf_url, pdf_id: r.fullPath, fotos })).catch(() => undefined)
  } catch { /* fica no aparelho; o documento pode ser baixado de novo */ }
}

/**
 * Sugestão 30: a última visita concluída do mesmo local, para comparar item por item.
 * Lê só as inspeções desse local (índice unit_id). Sem internet ou com erro, volta undefined e tenta de novo na próxima vez que abrir;
 * null quer dizer que o local não tem visita anterior.
 */
export async function anteriorDoBanco(orgao: string, unitId: number, modo: string, vidAtual: string | undefined, iniciada: string): Promise<Anterior | null | undefined> {
  if (!Number.isFinite(unitId)) return null
  try {
    const s = await comTempo(get(query(ref(db, `orgaos/${orgao}/inspecoes`), orderByChild('unit_id'), equalTo(unitId))), 12000)
    const v = (s.val() ?? {}) as Record<string, Vistoria>
    return anteriorDe(Object.entries(v).map(([id, x]) => ({ ...x, id: x?.id || id })), unitId, modo, vidAtual, iniciada)
  } catch { return undefined }
}
