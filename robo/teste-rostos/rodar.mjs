// Sugestão 35: abre a página de teste no Chromium e confere: rosto de perto borrado, rosto pequeno ao fundo achado,
// foto sem ninguém sem borrão. Sai com 1 se algo falhar (a Central dos robôs barra o PR).
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const srv = spawn('npx', ['vite', 'preview', '--config', 'robo/teste-rostos/vite.config.mjs', '--port', '4179', '--strictPort'], { stdio: 'ignore' })
await new Promise((ok) => setTimeout(ok, 4000))
const browser = await chromium.launch()
const page = await browser.newPage()
const erros = []
page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()) })
page.on('pageerror', (e) => erros.push(e.message))
let r = null
try {
  await page.goto('http://localhost:4179/', { waitUntil: 'load' })
  await page.waitForFunction(() => document.getElementById('saida').textContent !== 'rodando', null, { timeout: 120000 })
  const t = await page.locator('#saida').textContent()
  console.log('resultado:', t)
  r = t.startsWith('{') ? JSON.parse(t) : null
} catch (e) { console.log('falhou:', e.message.split('\n')[0]) }
await browser.close(); srv.kill()
const casos = [
  ['rosto de perto achado', r?.perto >= 1], ['rosto de perto ficou borrado', r?.perto_borrou === true],
  ['rosto pequeno ao fundo achado', r?.longe >= 1], ['foto sem ninguém sem borrão', r?.vazio === 0],
]
for (const [n, ok] of casos) console.log(ok ? 'ok   ' : 'FALHA', n)
if (erros.length) console.log('erros na página:', erros.slice(0, 5).join(' | '))
process.exit(casos.every(([, ok]) => ok) ? 0 : 1)
