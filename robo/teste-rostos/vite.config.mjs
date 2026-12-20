// Sugestão 35: monta só a página de teste dos rostos, com a mesma CSP do site (precisa de 'wasm-unsafe-eval').
import { defineConfig } from 'vite'
import { seguranca } from '../../seguranca.vite'
export default defineConfig({ root: import.meta.dirname, base: './', build: { outDir: '../../.teste-rostos', emptyOutDir: true }, plugins: [seguranca()] })
