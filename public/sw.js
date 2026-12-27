// Time em Campo · Inspeção — funciona como aplicativo instalado e recebe avisos.
// Sempre busca a versão nova; o que ficou guardado só é usado sem internet.
const CACHE = 'vistoria-v8'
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

self.addEventListener('fetch', (e) => {
  if (SAI) return
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return // banco, fotos e mapas: direto
  // página principal: sempre confere a versão nova no servidor (não usa a cópia guardada do navegador)
  const pedido = req.mode === 'navigate' ? new Request(req, { cache: 'no-cache' }) : req
  e.respondWith(
    fetch(pedido)
      .then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)) } return r })
      .catch(() => caches.match(req).then((r) => r || caches.match('./')))
  )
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
