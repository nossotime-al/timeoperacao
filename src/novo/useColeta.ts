import { useEffect, useMemo, useRef, useState } from 'react'
import type { DadosChegada } from '../Chegada'
import { midiaDemo } from '../lib/armazenamento'
import { DEMO } from '../lib/firebase'
import { carimbarComDados, localizacao } from '../lib/imagem'
import { prepararRostos } from '../lib/rostos'
import { novoId } from '../lib/modelo'
import {
  apagarColeta, chaveDe, conferenciaDo, contar, falaExemplo, fichaDo, gravarColeta, lerColeta, nomeLivre, notaSimulada,
  pesosContra, prontoAmb, quemDo, TODAS, type AmbienteC, type Apoio, type NovoApoio, type Arquivo, type ColetaDados, type Ferramenta, type Pergunta, type Registro, type Resposta, type Notificacao,
} from './coleta'
import { itensDoModo, type Local, type ModoId } from './locais'
import type { Pasta } from './operacao'
import type { AssinaturaResp, Extracao } from './relatorio'
import { anteriorDoBanco, aplicarNotas, enviarArquivo, gravarNaNuvem, notaDaIA, type EstadoNuvem } from './nuvem'
import { anteriorValida, type Anterior } from './comparar'
import { cancelarPedido, destinosDe, enviarPedido, ouvirPedido, pessoasDe, type Destino } from './pedidos'

/*
 * Estado da coleta (etapa 3), o mesmo para as três linhas. Só a disposição da tela muda de uma linha para outra.
 * Guarda sozinho neste aparelho a cada mudança (o rascunho volta igual se a pessoa sair e entrar de novo).
 */
const agora = () => new Date().toISOString()
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const semRede = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** O rascunho mais recente deste local (qualquer tipo de visita), para retomar do Início ou da ficha. */
export function acharColeta(orgao: string, localId: string): ColetaDados | null {
  const prefixo = chaveDe(orgao, localId) + ':'
  let melhor: ColetaDados | null = null
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(prefixo)) continue
      const d = lerColeta(k)
      if (d && (!melhor || d.salva > melhor.salva)) melhor = d
    }
  } catch { /* sem armazenamento */ }
  return melhor
}

function nova(pasta: Pasta, local: Local, modo: ModoId): ColetaDados {
  const ambientes: AmbienteC[] = itensDoModo(modo, pasta.sigla).map((nome) => ({ id: novoId(), nome, registros: [], arquivos: [] }))
  // só na prévia: o rascunho de exemplo do Início (1 de 5 feitos) abre com o primeiro ambiente pronto
  if (DEMO && local.rascunho && modo === 'vistoria' && ambientes[0]) {
    const em = new Date(Date.now() - 50 * 60000).toISOString()
    ambientes[0] = { ...ambientes[0], feito: true, registros: [{ id: novoId(), tipo: 'audio', texto: '', em, dur: 9, exemplo: true, ouvido: falaExemplo(modo, ambientes[0].nome, 4) }] }
  }
  return {
    versao: 1, orgao: pasta.orgao, localId: local.id, localNome: local.nome, modo, iniciada: agora(), salva: agora(),
    ambientes, ativo: ambientes.findIndex((a) => !prontoAmb(a)) >= 0 ? ambientes.findIndex((a) => !prontoAmb(a)) : 0,
    conferencia: {}, ficha: modo === 'fiscalizacao' ? { avanco: 40 } : {}, apoios: [],
    ...(DEMO ? {} : { nuvem: { vid: novoId(), estado: 'rascunho' as const, em: '' } }),
    ...(modo === 'livre' ? { montagem: { titulo: '', ferramentas: [...TODAS], perguntas: [], pronta: false } } : {}),
  }
}

/** Só na prévia (?demo): uma visita anterior de exemplo, sempre igual para o mesmo local, para a comparação aparecer. */
function anteriorDeExemplo(d: ColetaDados): Anterior | null {
  const sits = ['Regular', 'Bom', 'Péssimo', 'Bom', 'Regular', 'Regular', 'Bom'] as const
  const itens = d.ambientes.slice(0, 6).map((a, i) => ({ nome: a.nome, situacao: sits[(i + d.localId.length) % sits.length] }))
  if (!itens.length) return null
  const dia = new Date(Date.parse(d.iniciada) - 56 * 86400000).toISOString().slice(0, 10)
  return { vid: 'exemplo-' + d.localId, dia, por: 'Vistoriador(a) de exemplo', modo: d.modo, itens, conferencia: {} }
}

type Entrada = { pasta: Pasta; local: Local; modo: ModoId; chegada?: DadosChegada | null; vistoriador?: string }

export function useColeta({ pasta, local, modo, chegada, vistoriador = 'Vistoriador(a)' }: Entrada) {
  const chave = `${chaveDe(pasta.orgao, local.id)}:${modo}`
  const [d, setD] = useState<ColetaDados>(() => {
    let salvo = lerColeta(chave) ?? nova(pasta, local, modo)
    if (!DEMO && !salvo.nuvem) salvo = { ...salvo, nuvem: { vid: novoId(), estado: 'rascunho', em: '' } }
    return chegada ? { ...salvo, chegada: { em: chegada.em, lat: chegada.lat, lng: chegada.lng, fora: chegada.fora, distancia_m: chegada.distancia_m } } : salvo
  })
  const [salvoAqui, setSalvoAqui] = useState<'salvo' | 'salvando' | 'sem-espaco'>('salvo')
  const [preparando, setPreparando] = useState(0)
  const [avaliando, setAvaliando] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0)
  const urls = useRef(new Map<string, string>())

  // guarda sozinho (um instante depois da última mudança)
  const primeira = useRef(true)
  // coleta aberta: o app não sai nem recarrega sozinho (main.tsx)
  useEffect(() => { document.body.dataset.ocupado = 'sim'; return () => { delete document.body.dataset.ocupado } }, [])
  // sugestão 35: o detector de rostos começa a baixar ao abrir a vistoria, para a primeira foto não esperar
  useEffect(() => { const t = setTimeout(() => void prepararRostos(), 1500); return () => clearTimeout(t) }, [])
  useEffect(() => {
    if (primeira.current) { primeira.current = false; gravarColeta(chave, d); return }
    setSalvoAqui('salvando')
    const t = setTimeout(() => setSalvoAqui(gravarColeta(chave, d) ? 'salvo' : 'sem-espaco'), 350)
    return () => clearTimeout(t)
  }, [d, chave])

  // ---------------------------------------------------------------- sugestão 30: a visita anterior do local
  // Pega uma vez, enquanto a visita está aberta, e guarda junto dela: o relatório e o PDF saem sempre com a mesma comparação.
  // Visita já concluída não busca mais (o documento dela já saiu). Sem internet, tenta de novo quando a coleta abrir outra vez.
  useEffect(() => {
    if (d.concluida || d.anterior !== undefined || local.avulso) return
    let vivo = true
    const fim = (a: Anterior | null | undefined) => {
      if (!vivo || a === undefined) return
      setD((x) => (x.concluida || x.anterior !== undefined ? x : { ...x, anterior: a ? anteriorValida(a) : null }))
    }
    if (DEMO) fim(anteriorDeExemplo(d))
    else void anteriorDoBanco(d.orgao, Number(local.unidade?.id), d.modo, d.nuvem?.vid, d.iniciada).then(fim)
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.concluida, d.anterior, local.avulso])

  // ---------------------------------------------------------------- no banco (fora da prévia)
  // Um instante depois da última mudança, a visita vai para o banco da secretaria, como o app de hoje grava.
  // Sem internet, fica no aparelho e vai quando a internet voltar. Concluída no banco, só o ADM muda.
  const [nuvem, setNuvem] = useState<EstadoNuvem>(DEMO ? 'na-nuvem' : 'enviando')
  const enviado = useRef('')
  const assinaturaNuvem = (x: ColetaDados) => JSON.stringify({ ...x, salva: '', ativo: 0, nuvem: x.nuvem?.vid })
  async function sincronizar(x: ColetaDados = dRef.current): Promise<boolean> {
    if (DEMO || !x.nuvem) return true
    if (x.nuvem.estado === 'concluida' && enviado.current === assinaturaNuvem(x)) return true
    const marca = assinaturaNuvem(x)
    setNuvem('enviando')
    const r = await gravarNaNuvem(x, local, x.nuvem.vid, vistoriador)
    if (r === 'ok') {
      enviado.current = marca
      setNuvem('na-nuvem')
      if (x.concluida && x.nuvem.estado !== 'concluida') setD((y) => ({ ...y, nuvem: { ...y.nuvem!, estado: 'concluida', em: agora() } }))
      else if (!x.nuvem.em) setD((y) => ({ ...y, nuvem: { ...y.nuvem!, em: agora() } }))
      return true
    }
    // concluída no banco: o que muda depois (um novo download) fica registrado aqui, sem aviso
    if (r === 'travada' && x.nuvem.estado === 'concluida') { enviado.current = marca; setNuvem('na-nuvem'); return true }
    setNuvem(r === 'so-aqui' ? 'so-aqui' : 'travada')
    if (r === 'travada') setErro('O banco não aceitou esta mudança. A visita continua salva neste aparelho.')
    return false
  }
  const dRef = useRef(d)
  dRef.current = d
  useEffect(() => {
    if (DEMO || !d.nuvem || assinaturaNuvem(d) === enviado.current) return
    const t = setTimeout(() => { void sincronizar() }, 1500)
    return () => clearTimeout(t)
  }, [d])
  // fotos e PDFs que ficaram só no aparelho (sem internet na hora) sobem quando a internet volta
  async function subirPendentes() {
    const x = dRef.current
    if (DEMO || !x.nuvem) return
    for (const a of x.ambientes) for (const arq of a.arquivos.filter((y) => !y.url)) {
      const b = await midiaDemo(arq.id).catch(() => undefined)
      const url = b ? await enviarArquivo(x.orgao, x.nuvem.vid, a.id, arq.id, b, !!arq.doc) : null
      if (url) marcarUrl(a.id, arq.id, url)
    }
    for (const arq of (x.notificacao?.anexos ?? []).filter((y) => !y.url)) {
      const b = await midiaDemo(arq.id).catch(() => undefined)
      const url = b ? await enviarArquivo(x.orgao, x.nuvem.vid, 'notificacao', arq.id, b, !!arq.doc) : null
      if (url) marcarUrlNotif(arq.id, url)
    }
  }
  useEffect(() => {
    if (DEMO) return
    void subirPendentes()
    const volta = () => { void subirPendentes(); void sincronizar() }
    addEventListener('online', volta)
    return () => removeEventListener('online', volta)
  }, [])
  /** A foto subiu: guarda o endereço sem mexer na nota (a prova é a mesma). */
  const marcarUrl = (ambId: string, id: string, url: string) =>
    setD((x) => ({ ...x, ambientes: x.ambientes.map((a) => (a.id === ambId ? { ...a, arquivos: a.arquivos.map((y) => (y.id === id ? { ...y, url } : y)) } : a)) }))
  const marcarUrlNotif = (id: string, url: string) =>
    setD((x) => (x.notificacao ? { ...x, notificacao: { ...x.notificacao, anexos: x.notificacao.anexos.map((y) => (y.id === id ? { ...y, url } : y)) } } : x))

  // fotos e áudios voltam do aparelho ao retomar
  useEffect(() => {
    let vivo = true
    const ids = [...d.ambientes.flatMap((a) => a.arquivos.map((x) => x.id)), ...(d.notificacao?.anexos ?? []).map((x) => x.id), ...d.ambientes.flatMap((a) => a.registros.filter((r) => r.tipo === 'audio' && !r.exemplo).map((r) => r.id))]
    void Promise.all(ids.filter((id) => !urls.current.has(id)).map(async (id) => {
      const b = await midiaDemo(id).catch(() => undefined)
      if (b && vivo) urls.current.set(id, URL.createObjectURL(b))
    })).then(() => { if (vivo) setVersao((n) => n + 1) })
    return () => { vivo = false }
  }, [])
  useEffect(() => () => { for (const u of urls.current.values()) URL.revokeObjectURL(u) }, [])

  /** Uma miniatura que o aparelho não conseguiu abrir: lê a foto de novo do armazenamento e refaz o endereço. */
  async function refazerUrl(id: string): Promise<boolean> {
    const b = await midiaDemo(id).catch(() => undefined)
    if (!b || !b.size) return false
    const u = urls.current.get(id); if (u) URL.revokeObjectURL(u)
    urls.current.set(id, URL.createObjectURL(b)); setVersao((n) => n + 1)
    return true
  }
  const mudar = (f: (x: ColetaDados) => ColetaDados) => setD((x) => ({ ...f(x), salva: agora() }))
  /** Mudou a prova de um ambiente: a nota antiga da IA deixa de valer para ele. */
  const mudarAmb = (id: string, f: (a: AmbienteC) => AmbienteC) =>
    mudar((x) => ({ ...x, concluida: undefined, ambientes: x.ambientes.map((a) => (a.id === id ? { ...f(a), ia: undefined } : a)) }))

  const atual = d.ambientes[Math.min(d.ativo, d.ambientes.length - 1)]
  const perguntas = useMemo(() => d.montagem ? d.montagem.perguntas : conferenciaDo(d.modo), [d.modo, d.montagem])
  /** As ferramentas desta visita: todas, menos na vistoria em branco, onde o vistoriador escolhe. */
  const ferramentas = useMemo(() => new Set<Ferramenta>(d.montagem?.pronta ? d.montagem.ferramentas : TODAS), [d.montagem])
  const montando = !!d.montagem && !d.montagem.pronta
  /** Fecha a montagem da vistoria em branco: os assuntos viram os blocos da coleta. */
  function montar(m: { titulo: string; assuntos: string[]; ferramentas: Ferramenta[]; perguntas: string[] }) {
    const qualquer = !m.ferramentas.includes('foto') && !m.ferramentas.includes('fala')
    mudar((x) => {
      const nomes: string[] = []
      for (const n of m.assuntos) if (n.trim()) nomes.push(nomeLivre(n, nomes))
      const ambientes: AmbienteC[] = nomes.map((nome) => ({ id: novoId(), nome, registros: [], arquivos: [], ...(qualquer ? { qualquer } : {}) }))
      const perguntas: Pergunta[] = m.perguntas.filter((t) => t.trim()).map((t) => ({ id: novoId(), t: t.trim() }))
      return { ...x, ambientes, ativo: 0, montagem: { titulo: m.titulo.trim(), ferramentas: m.ferramentas, perguntas, pronta: true } }
    })
  }
  const ficha = useMemo(() => fichaDo(d.modo), [d.modo])
  const quem = useMemo(() => quemDo(d.modo, pasta.sigla), [d.modo, pasta.sigla])
  const prontos = d.ambientes.filter(prontoAmb).length
  const faltam = d.ambientes.filter((a) => !prontoAmb(a))
  const respondidas = perguntas.filter((p) => d.conferencia[p.id]).length
  const podeAvaliar = d.ambientes.length > 0 && !faltam.length && !preparando
  const notasEmDia = d.ambientes.length > 0 && d.ambientes.every((a) => a.ia)

  // ---------------------------------------------------------------- ambientes
  function irPara(i: number) { mudar((x) => ({ ...x, ativo: Math.max(0, Math.min(i, x.ambientes.length - 1)) })) }
  /** Fecha o ambiente aberto e vai para o próximo que ainda falta. Devolve o índice de destino (ou -1 se todos estão prontos). */
  function concluir(): number {
    let destino = -1
    mudar((x) => {
      const ambs = x.ambientes.map((a, i) => (i === x.ativo ? { ...a, feito: true } : a))
      const depois = ambs.findIndex((a, i) => i > x.ativo && !prontoAmb(a))
      destino = depois >= 0 ? depois : ambs.findIndex((a) => !prontoAmb(a))
      return { ...x, ambientes: ambs, ativo: destino >= 0 ? destino : x.ativo }
    })
    return destino
  }
  function adicionar(nome: string) {
    if (!nome.trim()) return
    mudar((x) => {
      const qualquer = !!x.montagem && !x.montagem.ferramentas.includes('foto') && !x.montagem.ferramentas.includes('fala')
      const a: AmbienteC = { id: novoId(), nome: nomeLivre(nome, x.ambientes.map((y) => y.nome)), registros: [], arquivos: [], extra: true, ...(qualquer ? { qualquer } : {}) }
      return { ...x, ambientes: [...x.ambientes, a], ativo: x.ambientes.length }
    })
  }
  /** Apaga o ambiente da visita. Devolve o que saiu, para o "Desfazer" pôr de volta no mesmo lugar. */
  function tirar(id: string): { a: AmbienteC; i: number } | null {
    const i0 = d.ambientes.findIndex((a) => a.id === id)
    if (i0 < 0 || d.ambientes.length < 2) return null
    const saiu = { a: d.ambientes[i0], i: i0 }
    mudar((x) => {
      const i = x.ambientes.findIndex((a) => a.id === id)
      const ambs = x.ambientes.filter((a) => a.id !== id)
      return { ...x, ambientes: ambs, ativo: Math.max(0, Math.min(x.ativo > i ? x.ativo - 1 : x.ativo, ambs.length - 1)) }
    })
    return saiu
  }
  function devolver(a: AmbienteC, i: number) {
    mudar((x) => {
      if (x.ambientes.some((y) => y.id === a.id)) return x
      const ambs = [...x.ambientes]; ambs.splice(Math.min(i, ambs.length), 0, a)
      return { ...x, ambientes: ambs, ativo: Math.min(i, ambs.length - 1) }
    })
  }

  // ---------------------------------------------------------------- fala, texto, fotos e anexos
  function gravarAudio(ambId: string, blob: Blob | null, dur: number) {
    const r: Registro = { id: novoId(), tipo: 'audio', texto: '', em: agora(), dur: Math.round(dur) }
    if (blob) { urls.current.set(r.id, URL.createObjectURL(blob)); void midiaDemo(r.id, blob) }
    mudarAmb(ambId, (a) => ({ ...a, registros: [...a.registros, r] }))
  }
  function escrever(ambId: string, texto: string, quemDisse?: string) {
    if (!texto.trim()) return
    const r: Registro = { id: novoId(), tipo: 'texto', texto: texto.trim(), em: agora(), quem: quemDisse || undefined }
    mudarAmb(ambId, (a) => ({ ...a, registros: [...a.registros, r] }))
  }
  function mudarRegistro(ambId: string, r: Registro) { mudarAmb(ambId, (a) => ({ ...a, registros: a.registros.map((x) => (x.id === r.id ? r : x)) })) }
  function apagarRegistro(ambId: string, id: string) {
    mudarAmb(ambId, (a) => ({ ...a, registros: a.registros.filter((x) => x.id !== id) }))
    const u = urls.current.get(id); if (u) { URL.revokeObjectURL(u); urls.current.delete(id) }
  }
  /** Fotos ganham o carimbo de hoje (data, hora, ambiente, endereço e GPS; da galeria, o aviso). PDF entra como anexo. */
  async function anexar(ambId: string, lista: File[]): Promise<string[]> {
    const feitos: string[] = []
    if (!lista.length) return feitos
    const amb = d.ambientes.find((a) => a.id === ambId)
    if (!amb) return feitos
    const ruins = lista.filter((f) => !f.type.startsWith('image/') && f.type !== 'application/pdf')
    if (ruins.length) setErro('Só fotos e PDF entram como anexo.')
    const bons = lista.filter((f) => !ruins.includes(f))
    if (!bons.length) return feitos
    setPreparando((n) => n + bons.length)
    const onde = (bons.some((f) => f.type.startsWith('image/')) ? await localizacao() : null) ?? (d.chegada ? { lat: d.chegada.lat, lng: d.chegada.lng } : null)
    for (const f of bons) {
      try {
        let arq: Arquivo
        let blob: Blob = f
        if (f.type === 'application/pdf') {
          arq = { id: novoId(), nome: f.name, tipo: f.type, em: agora(), doc: true }
        } else {
          const c = await carimbarComDados(f, local.unidade.name, amb.nome, onde, new Date())
          blob = c.arq
          arq = { id: novoId(), nome: c.arq.name, tipo: c.arq.type, em: c.quando.toISOString(), lat: c.onde?.lat, lng: c.onde?.lng, galeria: c.galeria, endereco: c.endereco }
        }
        urls.current.set(arq.id, URL.createObjectURL(blob))
        void midiaDemo(arq.id, blob)
        mudarAmb(ambId, (a) => ({ ...a, arquivos: [...a.arquivos, arq] }))
        // cada foto sobe para a nuvem assim que é anexada (como hoje); sem internet, sobe depois
        if (!DEMO && d.nuvem) { const id = arq.id, pdf = !!arq.doc; void enviarArquivo(d.orgao, d.nuvem.vid, ambId, id, blob, pdf).then((url) => { if (url) marcarUrl(ambId, id, url) }) }
        feitos.push(arq.id)
      } catch { setErro('Não deu para preparar um dos arquivos. Tente de novo.') }
      finally { setPreparando((n) => Math.max(0, n - 1)) }
    }
    return feitos
  }
  // ---------------------------------------------------------------- notificação da Vigilância (formulário oficial)
  /** Muda a notificação; cada mudança fica salva no aparelho e vai para o banco junto com a visita. */
  const notificar = (f: (n: Notificacao | undefined) => Notificacao | undefined) =>
    mudar((x) => { const n = f(x.notificacao); return { ...x, notificacao: n ? { ...n, mudada: agora() } : undefined } })
  /** Fotos (com o carimbo de hoje) e PDFs da notificação. Sobem para a nuvem como as da visita, na pasta "notificacao". */
  async function anexarNotif(lista: File[]): Promise<number> {
    if (!lista.length || !dRef.current.notificacao) return 0
    const ruins = lista.filter((f) => !f.type.startsWith('image/') && f.type !== 'application/pdf')
    if (ruins.length) setErro('Só fotos e PDF entram como anexo.')
    const bons = lista.filter((f) => !ruins.includes(f) && f.size <= 15 * 1024 * 1024)
    if (bons.length < lista.length - ruins.length) setErro('Arquivos acima de 15 MB não entram como anexo.')
    if (!bons.length) return 0
    setPreparando((n) => n + bons.length)
    const onde = (bons.some((f) => f.type.startsWith('image/')) ? await localizacao() : null) ?? (d.chegada ? { lat: d.chegada.lat, lng: d.chegada.lng } : null)
    let feitos = 0
    for (const f of bons) {
      try {
        let arq: Arquivo
        let blob: Blob = f
        if (f.type === 'application/pdf') arq = { id: novoId(), nome: f.name, tipo: f.type, em: agora(), doc: true }
        else {
          const c = await carimbarComDados(f, local.unidade.name, 'Notificação', onde, new Date())
          blob = c.arq
          arq = { id: novoId(), nome: c.arq.name, tipo: c.arq.type, em: c.quando.toISOString(), lat: c.onde?.lat, lng: c.onde?.lng, galeria: c.galeria, endereco: c.endereco }
        }
        urls.current.set(arq.id, URL.createObjectURL(blob))
        void midiaDemo(arq.id, blob)
        notificar((n) => (n ? { ...n, anexos: [...n.anexos, arq] } : n))
        if (!DEMO && d.nuvem) { const id = arq.id; void enviarArquivo(d.orgao, d.nuvem.vid, 'notificacao', id, blob, !!arq.doc).then((url) => { if (url) marcarUrlNotif(id, url) }) }
        feitos++
      } catch { setErro('Não deu para preparar um dos arquivos. Tente de novo.') }
      finally { setPreparando((n) => Math.max(0, n - 1)) }
    }
    return feitos
  }
  function apagarAnexoNotif(id: string) {
    notificar((n) => (n ? { ...n, anexos: n.anexos.filter((x) => x.id !== id) } : n))
    const u = urls.current.get(id); if (u) { URL.revokeObjectURL(u); urls.current.delete(id) }
  }

  function apagarArquivo(ambId: string, id: string) {
    mudarAmb(ambId, (a) => ({ ...a, arquivos: a.arquivos.filter((x) => x.id !== id) }))
    const u = urls.current.get(id); if (u) { URL.revokeObjectURL(u); urls.current.delete(id) }
  }

  // ---------------------------------------------------------------- conferência, ficha e apoio
  const responder = (id: string, r: Resposta) => mudar((x) => {
    const c = { ...x.conferencia }
    if (c[id] === r) delete c[id]; else c[id] = r
    return { ...x, conferencia: c }
  })
  const mudarFicha = (id: string, v: string | number) => mudar((x) => ({ ...x, ficha: { ...x.ficha, [id]: v } }))
  const pedirApoio = (n: NovoApoio) => mudar((x) => ({ ...x, apoios: [...x.apoios, { ...n, texto: n.texto.trim(), onde: n.onde || undefined, pessoa: n.pessoa?.trim() || undefined, pessoaId: n.pessoa?.trim() ? n.pessoaId : undefined, id: novoId(), em: agora() }] }))
  // pedidos que estão saindo agora (para não tirar no meio do envio)
  const enviando = useRef(new Set<string>())
  /**
   * Tira o pedido da visita. Já enviado: cancela lá enquanto ninguém aceitou. Aceito ou recusado lá, o pedido fica
   * (a outra secretaria já respondeu) e devolve o motivo para o aviso.
   */
  async function tirarApoio(id: string): Promise<string | null> {
    const a = dRef.current.apoios.find((x) => x.id === id)
    if (!a) return null
    if (enviando.current.has(id)) return `O pedido para ${a.para} está saindo agora. Tente tirar de novo em instantes.`
    if (a.enviado && (a.recebido || a.recusado) && !DEMO) return a.recusado ? `A ${a.para} já respondeu a este pedido; ele fica no relatório.` : `A ${a.para} já aceitou este pedido; ele segue lá.`
    if (a.enviado && !(await cancelarPedido(a, inst.current))) return `Não deu para cancelar agora: a ${a.para} pode ter respondido. Tente de novo em instantes.`
    if (a.audio) { const u = urls.current.get(a.audio.id); if (u) { URL.revokeObjectURL(u); urls.current.delete(a.audio.id) } }
    mudar((x) => ({ ...x, apoios: x.apoios.filter((y) => y.id !== id) }))
    return null
  }
  /** T6: quem pediu ou quem foi marcado pode dar o pedido por resolvido (e desfazer). */
  const resolverApoio = (id: string) => mudar((x) => ({ ...x, apoios: x.apoios.map((a) => (a.id === id ? (a.resolvido ? { ...a, resolvido: undefined, resolvidoPor: undefined } : { ...a, recebido: a.recebido ?? agora(), resolvido: agora(), resolvidoPor: 'Você' }) : a)) }))

  // ---------------------------------------------------------------- pedidos de verdade (fora da prévia; pedidos.ts)
  // Para quem pedir: a lista da instituição no banco (guardada no aparelho para funcionar sem internet).
  const [destinos, setDestinos] = useState<Destino[] | null>(null)
  const inst = useRef('')
  const deNome = useRef('')
  useEffect(() => {
    let vivo = true
    void destinosDe(pasta.orgao).then((r) => { if (!vivo) return; inst.current = r.inst; deNome.current = r.de; setDestinos(r.lista) })
    return () => { vivo = false }
  }, [pasta.orgao])
  // Cada pedido sai assim que é feito; sem internet, sai quando ela voltar. O banco recusar fica avisado uma vez.
  const avisouRecusa = useRef(false)
  async function enviarPendentes() {
    const x = dRef.current
    if (DEMO || !inst.current) return
    const fotos: Record<string, string> = {}
    for (const a of x.ambientes) for (const arq of a.arquivos) if (arq.url) fotos[arq.id] = arq.url
    for (const a of x.apoios.filter((y) => y.destino && !y.enviado && !enviando.current.has(y.id))) {
      enviando.current.add(a.id)
      const r = await enviarPedido(a, inst.current, { orgao: x.orgao, deNome: deNome.current || pasta.nome, vistoriador, localNome: x.localNome, vid: x.nuvem?.vid, fotos })
      enviando.current.delete(a.id)
      if (r === 'ok') mudar((y) => ({ ...y, apoios: y.apoios.map((b) => (b.id === a.id ? { ...b, enviado: agora() } : b)) }))
      else if (r === 'recusado' && !avisouRecusa.current) { avisouRecusa.current = true; setErro(`O pedido para ${a.para} ficou nesta visita: o banco ainda não aceitou o envio. Ele sai sozinho quando for liberado.`) }
    }
  }
  const pendentes = d.apoios.filter((a) => a.destino && !a.enviado).map((a) => a.id).join()
  useEffect(() => {
    if (DEMO || !pendentes) return
    void enviarPendentes()
    const volta = () => { void enviarPendentes() }
    addEventListener('online', volta)
    const t = setInterval(volta, 60000)
    return () => { removeEventListener('online', volta); clearInterval(t) }
  }, [pendentes, destinos])
  // A resposta de lá: aceito vira Recebido; recusado traz a justificativa; o Chamado fechado no Nosso Time vira Resolvido.
  const enviados = d.apoios.filter((a) => a.enviado && a.destino).map((a) => `${a.id}:${a.destino}`).join()
  useEffect(() => {
    if (DEMO || !enviados || !inst.current) return
    const fins = dRef.current.apoios.filter((a) => a.enviado && a.destino).map((a) => ouvirPedido(a, inst.current, (r) => {
      if (!r) return
      const aplicar = (b: Apoio): Apoio => {
        let n = { ...b }
        if (r.status === 'aceito' && !n.recebido) n = { ...n, recebido: r.em ?? agora(), recebidoPor: r.por }
        if (r.status === 'recusado' && !n.recusado) n = { ...n, recebido: n.recebido ?? r.em ?? agora(), recusado: r.em ?? agora(), recebidoPor: r.por, motivo: r.motivo }
        // resolvido lá: vale uma vez (se quem pediu reabrir aqui, a reabertura fica)
        if (r.resolvido && n.resolvidoLa !== r.resolvido) n = { ...n, resolvidoLa: r.resolvido, resolvido: r.resolvido, resolvidoPor: r.resolvidoPor || b.para }
        // reaberto lá: some o resolvido que veio de lá (o que a pessoa marcou aqui fica)
        if (!r.resolvido && n.resolvidoLa) n = { ...n, resolvidoLa: undefined, ...(n.resolvido === n.resolvidoLa ? { resolvido: undefined, resolvidoPor: undefined } : {}) }
        return n
      }
      const atual = dRef.current.apoios.find((b) => b.id === a.id)
      if (!atual || JSON.stringify(aplicar(atual)) === JSON.stringify(atual)) return
      mudar((x) => ({ ...x, apoios: x.apoios.map((b) => (b.id === a.id ? aplicar(b) : b)) }))
    }))
    return () => fins.forEach((f) => f())
  }, [enviados, destinos])
  /** Pessoas da secretaria de destino, para marcar quem vai receber o pedido. */
  const pessoasDa = (orgao: string) => pessoasDe(inst.current, orgao)
  /** Áudio gravado dentro do pedido de apoio: fica no aparelho, como os outros. */
  function guardarAudio(blob: Blob | null, dur: number) {
    if (!blob) return null
    const id = novoId()
    urls.current.set(id, URL.createObjectURL(blob)); void midiaDemo(id, blob)
    setVersao((n) => n + 1)
    return { id, dur: Math.round(dur) }
  }
  /** Ponto do pedido: o GPS do aparelho; sem sinal, o da chegada; sem chegada, o do cadastro. */
  async function pontoAgora(): Promise<Apoio['ponto'] | null> {
    const p = await localizacao()
    if (p) return { ...p, origem: 'aparelho' }
    if (d.chegada) return { lat: d.chegada.lat, lng: d.chegada.lng, origem: 'chegada' }
    return local.referencia ? { ...local.referencia, origem: 'cadastro' } : null
  }
  // Na prévia, a secretaria de destino "recebe" o pedido uns segundos depois (simulado). Fora dela, só quando o painel responder.
  useEffect(() => {
    if (!DEMO) return
    const falta = d.apoios.filter((a) => !a.recebido)
    if (!falta.length) return
    const t = setTimeout(() => mudar((x) => ({ ...x, apoios: x.apoios.map((a) => (a.recebido ? a : { ...a, recebido: agora() })) })), 6000)
    return () => clearTimeout(t)
  }, [d.apoios])

  // ---------------------------------------------------------------- nota do time
  async function avaliar(): Promise<boolean> {
    if (!podeAvaliar) return false
    if (!DEMO) return avaliarNoServidor()
    const t = d.ambientes.reduce((s, a) => { const c = contar(a); return { f: s.f + c.fotos, a: s.a + c.audios } }, { f: 0, a: 0 })
    setAvaliando(t.a ? `Ouvindo ${t.a} ${t.a === 1 ? 'áudio' : 'áudios'}…` : 'Lendo o que foi escrito…'); await espera(750)
    setAvaliando(t.f ? `Olhando ${t.f} ${t.f === 1 ? 'foto' : 'fotos'}…` : 'Cruzando a conferência…'); await espera(750)
    setAvaliando(`Dando a nota de ${d.ambientes.length === 1 ? '1 ambiente' : `${d.ambientes.length} ambientes`}…`); await espera(650)
    mudar((x) => {
      const contra = pesosContra(x.modo, x.conferencia, x.ficha)
      return {
        ...x, iaEm: agora(), iaModelo: 'simulada na prévia',
        ambientes: x.ambientes.map((a) => {
          // a IA escreve o que foi dito em cada áudio (no app ligado, a transcrição volta do avaliarComIA)
          const registros = a.registros.map((r) => (r.tipo === 'audio' && !r.texto
            ? { ...r, texto: r.ouvido || 'Áudio gravado na prévia: no app ligado, o que foi dito aparece aqui.' } : r))
          return { ...a, registros, ia: notaSimulada({ ...a, registros }, contra) }
        }),
      }
    })
    setAvaliando(null)
    return true
  }

  /** Fora da prévia: grava a visita, manda fotos e áudios para a IA do servidor e guarda a nota que voltou. */
  async function avaliarNoServidor(): Promise<boolean> {
    const x = dRef.current
    if (!x.nuvem) return false
    if (semRede()) { setErro('Sem internet agora. A nota do time sai quando a internet voltar.'); return false }
    try {
      setAvaliando('Salvando a visita…')
      if (!(await sincronizar(x))) { setAvaliando(null); setErro('Não deu para salvar a visita agora. Tente de novo em instantes.'); return false }
      const r = await notaDaIA(x, x.nuvem.vid, setAvaliando)
      mudar((y) => ({ ...y, iaEm: agora(), iaModelo: r.modelo, ambientes: aplicarNotas(y.ambientes, r.notas, r.transcricoes) }))
      setAvaliando(null)
      return true
    } catch (e) {
      setAvaliando(null)
      setErro(e instanceof Error && e.message ? e.message : 'Não foi possível gerar a nota agora. A visita continua salva; tente de novo em instantes.')
      return false
    }
  }

  // ---------------------------------------------------------------- só na prévia
  function falaDeExemplo(ambId: string) {
    const amb = d.ambientes.find((a) => a.id === ambId)
    if (!amb) return
    const n = amb.registros.length
    const r: Registro = { id: novoId(), tipo: 'audio', texto: '', em: agora(), dur: 7 + ((amb.nome.length + n) % 9), exemplo: true, ouvido: falaExemplo(d.modo, amb.nome, n) }
    mudarAmb(ambId, (a) => ({ ...a, registros: [...a.registros, r] }))
  }
  async function fotoDeExemplo(ambId: string) {
    const amb = d.ambientes.find((a) => a.id === ambId)
    if (amb) await anexar(ambId, [await desenharAmbiente(amb.nome, amb.arquivos.length)])
  }

  // etapa 4: o relatório
  /** Assinatura do responsável pelo local (opcional). null tira. Mexer na assinatura reabre a visita, porque o documento muda. */
  const assinar = (a: AssinaturaResp | null) => mudar((x) => ({ ...x, assinatura: a ?? undefined, concluida: undefined }))
  /** Fecha a visita: o documento passa a valer com esta hora. */
  const fecharVisita = (em: string = agora()) => mudar((x) => ({ ...x, concluida: x.concluida ?? em }))
  /** Cada download fica registrado: quem, quando e com que código. */
  const registrarExtracao = (e: Extracao) => mudar((x) => ({ ...x, extracoes: [...(x.extracoes ?? []), e].slice(-50) }))

  function descartar() {
    apagarColeta(chave)
    for (const u of urls.current.values()) URL.revokeObjectURL(u)
    urls.current.clear()
  }

  return {
    d, atual, versao, nuvem, url: (id: string) => urls.current.get(id), refazerUrl, salvoAqui, preparando, avaliando, erro, limparErro: () => setErro(''),
    perguntas, ficha, quem, prontos, faltam, respondidas, podeAvaliar, notasEmDia, ferramentas, montando, montar,
    irPara, concluir, adicionar, tirar, devolver, gravarAudio, escrever, mudarRegistro, apagarRegistro, anexar, apagarArquivo,
    responder, mudarFicha, pedirApoio, tirarApoio, resolverApoio, guardarAudio, pontoAgora, avaliar, descartar, destinos, pessoasDa,
    assinar, fecharVisita, registrarExtracao, notificar, anexarNotif, apagarAnexoNotif, vistoriador,
    previa: DEMO, falaDeExemplo, fotoDeExemplo,
  }
}
export type Coleta = ReturnType<typeof useColeta>

/** Só na prévia: um ambiente desenhado (parede, piso, janela, luminária), para mostrar o carimbo de verdade sem câmera. */
async function desenharAmbiente(nome: string, n: number): Promise<File> {
  const c = document.createElement('canvas')
  c.width = 1200; c.height = 900
  const g = c.getContext('2d')!
  let h = n * 7
  for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const paredes = ['#e8e1d3', '#dfe7ea', '#ece4e0', '#e3e8dc']
  g.fillStyle = paredes[h % paredes.length]; g.fillRect(0, 0, 1200, 620)
  const piso = g.createLinearGradient(0, 620, 0, 900)
  piso.addColorStop(0, '#b9aa92'); piso.addColorStop(1, '#8d7f69')
  g.fillStyle = piso; g.fillRect(0, 620, 1200, 280)
  g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 3
  for (let x = -600; x < 1800; x += 120) { g.beginPath(); g.moveTo(600 + (x - 600) * 0.35, 620); g.lineTo(x, 900); g.stroke() }
  const jx = 140 + (h % 5) * 120
  g.fillStyle = '#cfe6f6'; g.fillRect(jx, 150, 300, 220)
  g.strokeStyle = '#f7f7f5'; g.lineWidth = 14; g.strokeRect(jx, 150, 300, 220)
  g.beginPath(); g.moveTo(jx + 150, 150); g.lineTo(jx + 150, 370); g.stroke()
  g.fillStyle = '#fafaf7'; g.fillRect(760, 60, 260, 22)
  g.fillStyle = 'rgba(255,255,230,.5)'; g.beginPath(); g.ellipse(890, 120, 210, 50, 0, 0, Math.PI * 2); g.fill()
  if (h % 3 === 0) { g.fillStyle = 'rgba(92,74,40,.22)'; g.beginPath(); g.ellipse(940, 210, 120, 70, 0.3, 0, Math.PI * 2); g.fill() }
  g.fillStyle = '#7a5c43'; g.fillRect(700, 500, 330, 24); g.fillRect(720, 524, 18, 120); g.fillRect(990, 524, 18, 120)
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.86))
  return new File([blob ?? new Blob()], `ambiente-exemplo-${n + 1}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
}
