// Time em Campo · Inspeção — funciona como aplicativo instalado e recebe avisos.
// Sempre busca a versão nova; o que ficou guardado só é usado sem internet.
const CACHE = 'vistoria-v9'
// Chrome/Firefox/Edge do iPhone: a página controlada pelo service worker fica sem microfone. Lá ele se desliga sozinho.
const SAI = /(iPhone|iPad|iPod).*(CriOS|FxiOS|EdgiOS)/.test(self.navigator.userAgent)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  if (SAI) {
    e.waitUntil(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((ws) => ws.forEach((w) => w.navigate(w.url))))
    return
  }
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})

// 27/12 (dono: app instalado abrindo branco): a página vem sempre da rede (com prazo); sem internet, a cópia guardada.
// Os arquivos com nome de versão (assets/...-hash) nunca mudam: vêm da cópia guardada primeiro, então abrir de novo não
// depende de baixar tudo outra vez. Nunca se responde uma página no lugar de um arquivo (era o que deixava a tela branca).
const comPrazo = (p, ms) => new Promise((ok, erro) => { const t = setTimeout(() => erro(new Error('prazo')), ms); p.then((r) => { clearTimeout(t); ok(r) }, (e) => { clearTimeout(t); erro(e) }) })
const guardar = (req, r) => { if (r && r.ok && r.type === 'basic') { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)).catch(() => {}) } return r }
self.addEventListener('fetch', (e) => {
  if (SAI) return
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // banco, fotos e mapas: direto
  if (req.mode === 'navigate') {
    e.respondWith(comPrazo(fetch(new Request(req.url, { cache: 'no-cache', credentials: 'include', redirect: 'manual' })), 10000)
      .then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => Promise.all([x.put(req, c.clone()), x.put(new URL('./', self.registration.scope).href, c)])).catch(() => {}) } return r })
      .catch(() => caches.match(req).then((r) => r || caches.match(new URL('./', self.registration.scope).href)).then((r) => r || fetch(req))))
    return
  }
  if (/\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.[a-z0-9]+$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((c) => c || fetch(req).then((r) => guardar(req, r))))
    return
  }
  e.respondWith(fetch(req).then((r) => guardar(req, r)).catch(() => caches.match(req).then((r) => r || Response.error())))
})

// Alertas com o app fechado (Firebase Cloud Messaging, mensagem só de dados) e aviso de pedido de acesso
self.addEventListener('push', (e) => {
  let d = {}
  try { const j = e.data ? e.data.json() : {}; d = j.data || j } catch { d = { texto: e.data ? e.data.text() : '' } }
  const titulo = d.titulo || d.title || 'Time em Campo · Inspeção'
  const urg = d.urgente === '1'
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.texto || d.body || '',
    icon: 'icones/icone-192.png',
    badge: 'icones/aviso-badge.png',
    data: { url: d.url || './' },
    tag: d.tag || titulo,
    renotify: true,
    requireInteraction: urg,
    vibrate: urg ? [500, 150, 500, 150, 700] : [180],
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const alvo = new URL(e.notification.data?.url || './', self.registration.scope).href
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) { if ('focus' in w) { w.navigate(alvo); return w.focus() } }
    return self.clients.openWindow(alvo)
  }))
})
