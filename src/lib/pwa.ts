import { onChildAdded, onChildChanged } from 'firebase/database'
import { no } from './firebase'
import type { Vistoria } from './modelo'

/* ---------------------------------------------------------------- instalação como aplicativo */
type ConviteInstalacao = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let convite: ConviteInstalacao | null = null
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

export function registrarAplicativo() {
  // Chrome/Firefox/Edge do iPhone (aba, não app instalado): a página controlada pelo service worker
  // fica sem navigator.mediaDevices (sem microfone). Nesses navegadores não usamos o service worker.
  if ('serviceWorker' in navigator && ehIos && /CriOS|FxiOS|EdgiOS/.test(ua) && !instalado()) {
    void navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))).then(() => {
      try {
        if (navigator.serviceWorker.controller && !navigator.mediaDevices && !sessionStorage.getItem('sw-fora')) { sessionStorage.setItem('sw-fora', '1'); location.reload() }
      } catch { /* */ }
    }).catch(() => {})
    return ligarInstalacao()
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
  ligarInstalacao()
}
function ligarInstalacao() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e as ConviteInstalacao; avisar() })
  window.addEventListener('appinstalled', () => { convite = null; avisar() })
}
export function aoMudarInstalacao(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }

const ua = navigator.userAgent
export const ehIos = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
export const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
export const temConvite = () => Boolean(convite)

/** Abre o convite do navegador (Android, Chrome, Edge). Devolve false se o navegador não tiver convite. */
export async function instalarAgora(): Promise<boolean> {
  if (!convite) return false
  const c = convite
  convite = null
  await c.prompt()
  await c.userChoice.catch(() => null)
  avisar()
  return true
}

/** Passo a passo para quem o navegador não deixa instalar com um toque. */
export function passosInstalacao(): string {
  if (ehIos && /CriOS/.test(ua)) return 'No Chrome do iPhone, toque em Compartilhar (o quadrado com a seta, ao lado do endereço) e depois em “Adicionar à Tela de Início”.'
  if (ehIos && /FxiOS/.test(ua)) return 'No Firefox do iPhone, toque no menu ☰, depois em Compartilhar e em “Adicionar à Tela de Início”.'
  if (ehIos) return 'No Safari, toque em Compartilhar (o quadrado com a seta para cima) e depois em “Adicionar à Tela de Início”.'
  if (/android/i.test(ua) && /SamsungBrowser/.test(ua)) return 'No navegador Samsung, toque no menu ☰ e depois em “Adicionar página a” › “Tela inicial”.'
  if (/android/i.test(ua) && /Firefox/.test(ua)) return 'No Firefox, toque nos três pontinhos ⋮ e depois em “Instalar”.'
  if (/android/i.test(ua)) return 'Toque nos três pontinhos ⋮ do navegador e depois em “Instalar app” ou “Adicionar à tela inicial”.'
  if (/Edg\//.test(ua)) return 'No Edge, clique nos três pontinhos … › Aplicativos › “Instalar este site como aplicativo”.'
  if (/Chrome\//.test(ua)) return 'No Chrome, clique no ícone de instalar na barra de endereço ou em ⋮ › Transmitir, salvar e compartilhar › “Instalar página como app”.'
  if (/Safari\//.test(ua)) return 'No Safari do Mac, abra o menu Arquivo › “Adicionar ao Dock”.'
  return 'Abra o endereço no Chrome, no Edge ou no Safari e use a opção “Instalar” ou “Adicionar à tela inicial” do menu.'
}

/* ---------------------------------------------------------------- Ativar Alertas (Manual v17.1) */
/*
 * Sem bloqueio de tela nem vibração em loop. O pedido de permissão só acontece no toque do usuário
 * no botão "Ativar Alertas" (regra da Apple para o iPhone). Os avisos aparecem pelo service worker
 * quando uma inspeção começa ou é concluída, enquanto o app estiver aberto ou em segundo plano.
 */
export const avisosSuportados = () => 'Notification' in window && 'serviceWorker' in navigator
export const avisosAtivos = async () => avisosSuportados() && Notification.permission === 'granted'
export const avisosBloqueados = () => avisosSuportados() && Notification.permission === 'denied'

/** Chamado direto no clique do botão. */
export async function ativarAvisos() {
  if (!avisosSuportados()) throw new Error(ehIos && !instalado()
    ? 'No iPhone, os alertas só funcionam com o app instalado na Tela de Início. Instale e abra pelo ícone.'
    : 'Este navegador não mostra alertas.')
  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') throw new Error('Os alertas foram bloqueados. Libere as notificações deste site nos ajustes do celular.')
  await mostrar('Alertas ativados', 'Você vai ser avisado quando uma inspeção começar ou for concluída.')
}

async function mostrar(titulo: string, corpo: string, tag = titulo + corpo) {
  const reg = await navigator.serviceWorker.ready
  await reg.showNotification(titulo, { body: corpo, icon: './icones/icone-192.png', badge: './icones/aviso-badge.png', tag })
}
/* Dono 27/12 (avisos repetidos): o mesmo aviso de inspeção não aparece de novo neste aparelho (outra aba, ou o app reaberto). */
const CHAVE_VISTOS = 'op-avisos-vistos'
function primeiraVezNoAparelho(id: string): boolean {
  try {
    const l: string[] = JSON.parse(localStorage.getItem(CHAVE_VISTOS) || '[]')
    if (l.includes(id)) return false
    localStorage.setItem(CHAVE_VISTOS, JSON.stringify([...l, id].slice(-100)))
    return true
  } catch { return true }
}

/**
 * Escuta as inspeções e avisa sobre as de outras pessoas. Devolve a função que para de escutar.
 * Dono 27/12 (avisos repetidos): quem já recebe este aviso pelo servidor neste aparelho (servidorAvisa) não recebe outro
 * do app; "Inspeção começou" só para a inspeção criada depois que o app abriu (antes voltava a cada vez que o app abria);
 * a etiqueta é a mesma do servidor, então o aparelho mostra um só.
 */
export function vigiarInspecoes(euId: string, nomeDaUnidade: (id: number) => string, servidorAvisa: () => boolean = () => false): () => void {
  const inicio = Date.now()
  const novo = (v: Vistoria) => Date.parse(v.updated_at ?? '') > inicio
  const criadaAgora = (v: Vistoria) => Date.parse(v.created_at ?? '') > inicio - 5000
  const visto = new Map<string, string>()
  const tratar = (v: Vistoria) => {
    if (!v || v.owner === euId || Notification.permission !== 'granted') return
    const antes = visto.get(v.id); visto.set(v.id, v.status)
    if (!novo(v) || servidorAvisa()) return
    if (v.status === 'draft' && !antes && criadaAgora(v) && primeiraVezNoAparelho('insp-' + v.id)) void mostrar('Inspeção começou', `${v.inspector || 'Inspetor(a)'} · ${nomeDaUnidade(v.unit_id)}`, 'insp-' + v.id)
    if (v.status === 'completed' && antes !== 'completed' && primeiraVezNoAparelho('insp-ok-' + v.id)) void mostrar('Inspeção concluída', `${v.inspector || 'Inspetor(a)'} · ${nomeDaUnidade(v.unit_id)}`, 'insp-ok-' + v.id)
  }
  const a = onChildAdded(no('inspecoes'), (s) => tratar(s.val() as Vistoria))
  const b = onChildChanged(no('inspecoes'), (s) => tratar(s.val() as Vistoria))
  return () => { a(); b() }
}
