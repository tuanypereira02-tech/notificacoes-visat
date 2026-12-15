#!/usr/bin/env python3
"""Gera portal/fichas/ a partir de site-visat/v2/ (Notifica VISAT – Ficha Digital v2).

Uso: python3 ferramentas/preparar-replica.py [--check]
A mesma cópia atende ao Google Sites (GitHub Pages, ?modo=oficial) e à réplica do Posit Connect.
O envio só fica ativo no endereço oficial; na réplica, a ficha informa que não envia.
Não edite portal/fichas/ diretamente. --check não escreve arquivos.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

RAIZ = Path(__file__).resolve().parent.parent
FONTE = RAIZ / "site-visat"
DESTINO = RAIZ / "portal" / "fichas"
V2 = ("como-notificar.html", "ficha.html", "ficha.css", "config.js", "validacoes.js",
      "fichas.js", "motor.js", "regras.js", "localizador-empregador.js", "localizador-empregador.css", "causas-acidente-dados.js", "pdf-lib.min.js", "fontkit-1.1.1.min.js", "LICENCA-fontkit.txt", "pdf-ficha.js",
      "fontes/OpenSans-Regular.ttf", "fontes/OpenSans-Bold.ttf", "fontes/LICENCA-OpenSans.txt")
DADOS = ("cbo-ocupacoes.json", "cnae-sinan.json", "cnae-subclasses.json", "cnes-atendimento.json", "municipios.json",
         "cid-at.json", "cid-dart.json", "empresas-visat.json", "cnae-correspondencias.json", "cnes-florianopolis.json")
# Estilos e fontes compartilhados com as páginas do portal (portal/conteudo usa ../fichas/assets/)
ASSETS = ("assets/tema-pmf.css", "assets/rodape-portal.css", "assets/identidade-portal.css",
          "assets/fontes/Montserrat-latin.woff2", "assets/fontes/LICENCA-Montserrat.txt",
          "assets/fontes/Roboto-latin-400.woff2", "assets/fontes/Roboto-latin-500.woff2",
          "assets/fontes/Roboto-latin-700.woff2", "assets/fontes/LICENCA-Roboto.txt")
IGNORAR = ("data/cnpj-floripa/",)  # incluída pelo fluxo de publicação, fora do Git
CPF_NO_NOME = re.compile(r"(?<!\d)\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}(?!\d)")


class Erro(RuntimeError):
    pass


def sha(dados: bytes) -> str:
    return hashlib.sha256(dados).hexdigest()


def ler_fontes() -> dict[str, bytes]:
    rastreados = set(subprocess.check_output(["git", "ls-files", "-z", "--", "site-visat/"], cwd=RAIZ).decode().split("\0"))
    fontes = {}
    for nome in [f"v2/{n}" for n in V2] + [f"data/{n}" for n in DADOS] + list(ASSETS):
        arq = FONTE / nome
        if f"site-visat/{nome}" not in rastreados or not arq.is_file() or arq.is_symlink():
            raise Erro(f"Fonte obrigatória ausente ou não rastreada: site-visat/{nome}")
        fontes[nome] = arq.read_bytes()
    for nome, dados in fontes.items():
        if nome.endswith(".json"):
            json.loads(dados)
    empresas = json.loads(fontes["data/empresas-visat.json"])
    if any(CPF_NO_NOME.search(str(linha[c])) for linha in empresas for c in (1, 2, 3)):
        raise Erro("A tabela empresarial contém padrão de CPF no nome/razão social; nenhuma cópia foi gerada.")
    return fontes


def substituir(texto: str, antigo: str, novo: str, onde: str) -> str:
    if texto.count(antigo) != 1:
        raise Erro(f"A fonte mudou em {onde}; revise a transformação antes de publicar.")
    return texto.replace(antigo, novo, 1)


def cabecalho_portal() -> str:
    """Menu da réplica e das fichas oficiais abertas diretamente, sem o menu do Sites."""
    inicio = (RAIZ / "portal/conteudo/index.html").read_text(encoding="utf-8")
    m = re.search(r'<div data-visat-moldura="cabecalho">.*?</template></div>', inicio, re.S)
    if not m:
        raise Erro("Cabeçalho do portal ausente na página inicial.")
    html = re.sub(r'<p class="notice">.*?</p>', "", m.group(), count=1, flags=re.S)
    html = html.replace('href="../fichas/assets/tema-pmf.css"', 'href="assets/tema-pmf.css"')
    html = re.sub(r'(<a\b[^>]*?\bhref=")([a-z-]+\.html")', r'\1../conteudo/\2', html)
    html = substituir(html, 'href="../conteudo/index.html" aria-current="page"', 'href="../conteudo/index.html"', "página ativa no menu")
    return substituir(html, 'href="../conteudo/como-notificar.html"', 'href="../conteudo/como-notificar.html" aria-current="page"', "menu das fichas")


def rodape_portal() -> str:
    inicio = (RAIZ / "portal/conteudo/index.html").read_text(encoding="utf-8")
    rodape = re.search(r'<div data-visat-moldura="rodape">.*?</template></div>', inicio, re.S)
    if not rodape:
        raise Erro("Rodapé do portal ausente na página inicial.")
    return re.sub(r'(<a\b[^>]*?\bhref=")([a-z-]+\.html")', r'\1../conteudo/\2', rodape.group())


def com_moldura(html: str, menu: str, onde: str) -> str:
    modo = sha((RAIZ / "portal/assets/modo-visat.js").read_bytes())[:12]
    moldura = sha((RAIZ / "portal/assets/moldura-visat.js").read_bytes())[:12]
    cab = (f'<script defer src="../assets/modo-visat.js?v={modo}"></script>\n<script src="../assets/moldura-visat.js?v={moldura}" defer></script>\n'
           '<script data-so-replica-src="../assets/observacoes.js"></script>\n'
           '<style>html:not([data-modo="replica"]):not([data-menu-ficha]) [data-visat-moldura="cabecalho"]{display:none}</style>\n</head>')
    html = substituir(html, "</head>", cab, f"{onde} (cabeçalho)")
    html = html.replace('href="../assets/identidade-portal.css?', 'href="assets/identidade-portal.css?')
    return substituir(html, "<body>", "<body>\n" + menu, f"{onde} (menu)")


def enderecos_regionais(empresas: bytes) -> bytes:
    """Cruza por CNPJ exato a cada atualização da base, sem duplicar nomes ou contatos."""
    chaves = {r[0] for r in json.loads(empresas)}
    pasta = FONTE / "data" / "cnpj-floripa"
    indice = json.loads((pasta / "indice.json").read_bytes())
    encontrados = {}
    for arquivo in sorted(set(indice["registros"].values())):
        with (pasta / arquivo).open(encoding="utf8") as registros:
            for linha in registros:
                cnpj, _, _, bairro, municipio, tipo, cnae, cep, rua, numero = json.loads(linha)
                if cnpj in chaves:
                    if cnpj in encontrados:
                        raise Erro("CNPJ repetido no cadastro regional")
                    encontrados[cnpj] = [bairro, municipio, tipo, cnae, cep, rua, numero]
    if not encontrados:
        raise Erro("Nenhuma correspondência encontrada na base regional")
    return (json.dumps(encontrados, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode()


def montar(fontes: dict[str, bytes]) -> dict[str, bytes]:
    saida: dict[str, bytes] = {}
    for nome in V2:
        saida[nome] = fontes[f"v2/{nome}"]
    # A página de entrada conserva o endereço já incorporado no Google Sites.
    saida["consulta-sites.html"] = saida.pop("como-notificar.html")
    ficha = saida["ficha.html"].decode()
    menu = cabecalho_portal()
    saida["ficha.html"] = com_moldura(ficha, menu, "ficha.html").encode()
    consulta = com_moldura(saida["consulta-sites.html"].decode(), menu, "consulta-sites.html")
    consulta = substituir(consulta, 'data-so-replica-src="../assets/observacoes.js"',
                          'data-so-replica-src="../assets/observacoes.js?v=20261208-8"', "consulta-sites.html (observações)")
    consulta = substituir(consulta, "</main>", "</main>\n" + rodape_portal(), "consulta-sites.html (rodapé)")
    saida["consulta-sites.html"] = consulta.encode()
    config = saida["config.js"].decode()
    config = substituir(config, 'dados: "../data"', 'dados: "data"', "config.js (dados)")
    # A base regional da Receita (57 MB, em partes) fica só na pasta fonte publicada no GitHub Pages.
    config = substituir(config, 'receita: "../data/cnpj-floripa"',
                        'receita: /\\.github\\.io$/.test(location.hostname) ? "../../site-visat/data/cnpj-floripa" : '
                        '"https://tuanypereira02-tech.github.io/notificacoes-visat/site-visat/data/cnpj-floripa"', "config.js (receita)")
    saida["config.js"] = config.encode()
    for nome in DADOS:
        saida[f"data/{nome}"] = fontes[f"data/{nome}"]
    saida["data/empresas-regiao.json"] = enderecos_regionais(fontes["data/empresas-visat.json"])
    for nome in ASSETS:
        saida[nome] = fontes[nome]
    saida["README.md"] = (
        "# Fichas do portal (cópia gerada)\n\n"
        "Gerada por `ferramentas/preparar-replica.py` a partir de `site-visat/v2/` e `site-visat/data/`.\n"
        "Não editar diretamente. O envio fica ativo somente no endereço oficial (`?modo=oficial`).\n"
    ).encode()
    manifesto = {"formato": 2, "origem": "site-visat/v2/",
                 "fontes_sha256": {f"site-visat/{n}": sha(d) for n, d in sorted(fontes.items())},
                 "saida_sha256": {n: sha(d) for n, d in sorted(saida.items())}}
    saida["manifesto-replica.json"] = (json.dumps(manifesto, ensure_ascii=False, indent=2) + "\n").encode()
    return saida


def existentes() -> dict[str, Path]:
    if not DESTINO.exists():
        return {}
    return {p.relative_to(DESTINO).as_posix(): p for p in DESTINO.rglob("*")
            if p.is_file() and not p.relative_to(DESTINO).as_posix().startswith(IGNORAR)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    try:
        saida = montar(ler_fontes())
    except Erro as e:
        print(f"ERRO: {e}", file=sys.stderr)
        return 1
    atuais = existentes()
    if args.check:
        diferentes = [n for n, d in saida.items() if n not in atuais or atuais[n].read_bytes() != d]
        sobras = sorted(set(atuais) - set(saida))
        if diferentes or sobras:
            print("ERRO: portal/fichas/ não corresponde à fonte. Execute ferramentas/preparar-replica.py.", file=sys.stderr)
            for n in diferentes[:20]: print(f"  diferente: {n}", file=sys.stderr)
            for n in sobras[:20]: print(f"  sobra: {n}", file=sys.stderr)
            return 1
        print(f"OK: {len(saida)} arquivos da réplica correspondem à fonte (Ficha Digital v2).")
        return 0
    for nome, caminho in atuais.items():
        if nome not in saida:
            caminho.unlink()
    for nome, dados in saida.items():
        alvo = DESTINO / nome
        alvo.parent.mkdir(parents=True, exist_ok=True)
        if not alvo.exists() or alvo.read_bytes() != dados:
            alvo.write_bytes(dados)
    for pasta in sorted((p for p in DESTINO.rglob("*") if p.is_dir()), key=lambda p: -len(p.parts)):
        if not any(pasta.iterdir()) and not pasta.relative_to(DESTINO).as_posix().startswith(IGNORAR[0].rstrip("/")):
            pasta.rmdir()
    print(f"OK: {len(saida)} arquivos gerados em portal/fichas/ a partir de site-visat/v2/.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
