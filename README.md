# Time em Campo · Inspeção (SEMED Maceió)

Plataforma de campo do ecossistema Nosso Time, Fase 1: inspeção das escolas da rede municipal de ensino de Maceió (Modelo 3, secretaria única). Segue o Manual Definitivo de Execução v17.1 (TRAVADA). **Zero IA no produto:** todo o código é determinístico e roda no navegador.

Base: cópia limpa da arquitetura do Vistoria Saúde (React, TypeScript e Vite, PWA mobile-first no GitHub Pages), sem os dados, o banco Supabase e o Google Drive de lá. O banco, as contas e os arquivos passam a ser do Firebase (Authentication, Realtime Database e Storage).

## Andamento por blocos

Cada bloco só começa com a autorização do dono do projeto.

| Bloco | Conteúdo | Situação |
| --- | --- | --- |
| 1 | Cópia limpa, identidade Time em Campo · SEMED Maceió, publicação no Pages | Feito |
| 2 | Firebase e tela de entrada (E-mail, Senha, Entrar, Esqueci a senha), logo por `config/logo_url` | A fazer |
| 3 | Convites de uso único, regra de senha, perfis, Redefinir senha | A fazer |
| 4 | Aba Unidades / Escolas: PDF (pdf.js), lista colada e cadastro manual | A fazer |
| 5 | Checklist escolar e regra do Péssimo (`categoria_problema`, `reincidencia_pendente`) | A fazer |
| 6 | Carimbo da foto no canvas, Storage, PDF e resumo WhatsApp | A fazer |
| 7 | Ativar Alertas, domínio timeemcampo.site (antes timeoperacao.site) e 301 de timefiscaliza.site | A fazer |

## Como está agora (Bloco 1)

O app abre só em **modo de demonstração**: as inspeções ficam no navegador e as fotos no aparelho. A base de escolas começa vazia, como pede o manual; o cadastro de escolas chega no Bloco 4. As funções que vão falar com o Firebase estão em `src/lib/armazenamento.ts` e `src/lib/drive.ts`, hoje sem servidor.

## Teste local

```bash
npm ci
npm run dev
```

## Publicação

O workflow **Publicar interface** gera o site e publica no GitHub Pages a cada mudança em `main`. A identidade (nomes, cores, endereço) fica toda em `modelo.config.json`; `scripts/aplicar_config.py` a aplica no ícone, no título e no `package.json`.
