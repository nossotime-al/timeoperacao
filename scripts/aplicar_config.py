"""Aplica o modelo.config.json em todos os arquivos que não conseguem ler o JSON sozinhos
(ícone do celular, título, avisos, package.json). Roda sozinho no GitHub Actions antes de
publicar; pode rodar à mão também:  python scripts/aplicar_config.py
"""
from __future__ import annotations

import json
import os
import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parent.parent
C = json.loads((RAIZ / "modelo.config.json").read_text(encoding="utf-8"))
# Time Resolve (timeresolve.site): mesmo código, só chamados; troca nome e site
if os.environ.get("VITE_APP") == "resolve":
    C.update({k: v for k, v in json.loads((RAIZ / "modelo.resolve.json").read_text(encoding="utf-8")).items() if not k.startswith("_")})
NOME = C["titulo"]


def editar(rel: str, pares: list[tuple[str, str]]):
    p = RAIZ / rel
    s = p.read_text(encoding="utf-8")
    for padrao, novo in pares:
        s, n = re.subn(padrao, lambda _m: novo, s)
        if not n:
            raise SystemExit(f"{rel}: não achei {padrao!r}")
    p.write_text(s, encoding="utf-8")


# ícone/instalação no celular
m = json.loads((RAIZ / "public/manifest.webmanifest").read_text(encoding="utf-8"))
m.update(name=NOME, short_name=C["nome_curto"], theme_color=C["cor"],
         description=(f"{C['titulo']} · {C['secretaria']}: abrir e resolver chamados." if os.environ.get("VITE_APP") == "resolve"
                      else f"{C['titulo']} · {C['secretaria']}: inspeção das escolas da {C['rede']} de {C['cidade']}."))
(RAIZ / "public/manifest.webmanifest").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

editar("index.html", [(r'<meta name="theme-color" content="[^"]*">', f'<meta name="theme-color" content="{C["cor"]}">'),
                      (r'<meta name="apple-mobile-web-app-title" content="[^"]*">', f'<meta name="apple-mobile-web-app-title" content="{C["nome_curto"]}">'),
                      (r"<title>[^<]*</title>", f"<title>{NOME}</title>")])
# Time Resolve: o index.html abre o app de chamados (src/main.tsx), não o Time em Campo novo (src/novo/main.tsx)
if os.environ.get("VITE_APP") == "resolve":
    editar("index.html", [(r'src="/src/novo/main\.tsx"', 'src="/src/main.tsx"')])
editar("public/sw.js", [(r"d\.title \|\| '[^']*'", f"d.title || '{NOME}'")])

pk = json.loads((RAIZ / "package.json").read_text(encoding="utf-8"))
pk["name"] = C["pacote"]
pk["description"] = f"{NOME} ({C['secretaria']}): checklist de inspeção das escolas, com fotos e relatório em PDF."
(RAIZ / "package.json").write_text(json.dumps(pk, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

print(f"Modelo aplicado: {NOME} · site {C['site_url']}")
