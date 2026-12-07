#!/usr/bin/env python3
"""Gera portal/fichas/ a partir de site-visat/, com PDF de teste e protocolo exclusivo da réplica.

Uso: python3 ferramentas/preparar-replica.py [--check]
Copia os arquivos rastreados abaixo. O fluxo de publicação inclui a base CNPJ da mesma versão. Não edite a saída:
as fichas continuam tendo site-visat/ como fonte. --check não escreve arquivos.
"""
from __future__ import annotations

import argparse
import hashlib
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import unquote, urlsplit
import uuid


ROOT = Path(__file__).resolve().parent.parent
CSS_FINAL = "assets/ajustes-finais-ficha.css"
FILES = (
    "consulta-sites.html", "formularios-inline-teste.html", CSS_FINAL,
    "assets/moldura-visat.css", "assets/pagina-visat.css", "assets/rodape-portal.css", "assets/ponte.png", "assets/pmf-rodape.png",
    "assets/identidade-portal.css", "assets/tema-pmf.css", "assets/fontes/Montserrat-latin.woff2", "assets/fontes/LICENCA-Montserrat.txt", "assets/fontes/Roboto-latin-400.woff2", "assets/fontes/Roboto-latin-500.woff2", "assets/fontes/Roboto-latin-700.woff2", "assets/fontes/LICENCA-Roboto.txt",
    "assets/portal-search.css", "assets/portal-search.js", "assets/rotulos-de-duracao.js",
    "css/teste/compacto-homologacao.css", "css/teste/ficha.css",
    "css/teste/localizador-empregador.css", "css/teste/modelo-final.css",
    "data/agravos.json", "data/cbo-ocupacoes.json", "data/cbo-datasus-adicional.json", "data/cid-at.json",
    "data/cid-dart.json", "data/cnae-correspondencias.json", "data/cnae-sinan.json",
    "data/cnae-subclasses.json", "data/bairros.json",
    "data/cnes-atendimento.json", "data/cnes-rede-publica.json", "data/cnes-florianopolis.json", "data/direcionamentos.json",
    "data/empresas-visat.json", "data/municipios.json", "data/municipios-fonte.json",
    "js/envio-ficha.js", "js/carregar-pdf.js", "js/vendor/pdf-lib.min.js", "js/vendor/fontkit-1.1.1.min.js",
    "assets/fontes/OpenSans-Regular.ttf", "assets/fontes/OpenSans-Bold.ttf",
    "assets/fontes/LICENCA-OpenSans.txt", "js/vendor/LICENCA-fontkit.txt", "js/teste/pdf-protocolo.js",
    "data/protocolo-replica.json", "js/teste/protocolo-replica.js", "css/teste/protocolo-replica.css",
    "js/teste/ajustes-replica.js", "js/teste/app.js",
    "js/teste/autopreenchimento-listas.js", "js/teste/autopreenchimento.js",
    "js/teste/balanceador-linhas.js", "js/teste/causas-acidente-dados.js",
    "js/teste/cid-qualificado.js", "js/teste/coerencia-ficha.js", "js/teste/datas-limite.js",
    "js/teste/formulario-acidente.js", "js/teste/layout-ficha.js",
    "js/teste/localizador-empregador.js", "js/teste/teclado-listas.js",
    "js/teste/bloco-empregador.js", "css/bloco-empregador.css",
)
ROUTES = {
    "inicio": "index.html", "como-notificar": "como-notificar.html",
    "acidentes-de-trabalho": "acidentes.html", "doencas-do-trabalho": "doencas.html",
    "denúncias": "denuncias.html", "inspecoes": "inspecoes.html",
    "legislacao": "legislacao.html", "materiais-e-cursos": "materiais.html",
    "contatos": "contatos.html", "dados-e-indicadores": "dados.html",
    "conheça-a-visat": "conheca.html",
}
EXTERNAL = [
    "raw.githubusercontent.com: consulta genérica de CID-10.",
    "ViaCEP: consulta opcional de CEP/endereço.",
    "BrasilAPI e Minha Receita: consultas cadastrais opcionais de empresas.",
    "Links de referência (SINAN, CELK e demais serviços) abrem serviços externos.",
]
FORBIDDEN = re.compile(
    rb"script\.google\.com|(?:apps-script\.)?script\.googleusercontent\.com|"
    rb"apps-script\.googleusercontent\.com|ENVIO_(?:URL|CHAVE)|"
    rb"observacoes\.js|melhorias\.html", re.I
)
CPF_IN_NAME = re.compile(r"(?<!\d)\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}(?!\d)")
CONFIG_PROTOCOLO = "data/protocolo-replica.json"
REDIRECT_APPS_SCRIPT = "https://script.googleusercontent.com"
OBSERVACOES_SCRIPT = "../assets/observacoes.js"
OBSERVACOES_EXEC = "https://script.google.com/macros/s/AKfycbxuPlbBKq-vBFRcdhX5B3IH2SE1Jv6W-pa_-nnUuk2D4RsyjL4FQzPfUe6mB2qqcEEc/exec"
PADRAO_EXEC = re.compile(r"https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec")

def endpoint_protocolo(config: bytes) -> str:
    dados = json.loads(config)
    if not isinstance(dados, dict) or set(dados) != {"exec"}:
        raise ReplicaError("Configuração inválida do serviço de protocolo.")
    url = dados["exec"]
    if not isinstance(url, str) or (url and not PADRAO_EXEC.fullmatch(url)):
        raise ReplicaError("O endereço do protocolo deve corresponder à implantação /exec do Apps Script.")
    return url

def csp_conexoes(protocolo: str) -> str:
    destinos = [protocolo] if protocolo else []
    destinos.extend([REDIRECT_APPS_SCRIPT, OBSERVACOES_EXEC])
    return "connect-src 'self' " + " ".join(destinos) + " "


MESSAGE = "Esta réplica não envia fichas por e-mail. Use somente dados fictícios; o PDF é de homologação."
BOOTSTRAP = """/* Gerado: modo de teste obrigatório, antes dos demais scripts. */
(function () {
  'use strict';
  window.VISAT_REPLICA_SEM_ENVIO = true;
  window.VISAT_MODELO_FINAL_TODAS = true;
  var url = new URL(window.location.href);
  if (url.origin === 'https://01a21622-b3d6-40e8-d434-347e3a615066.share.connect.posit.cloud' &&
      url.pathname === '/fichas/consulta-sites.html' && !url.searchParams.getAll('modo').includes('oficial')) {
    document.documentElement.dataset.envioProtocolo = 'replica';
  } else if (url.origin === 'https://tuanypereira02-tech.github.io' &&
      url.pathname === '/notificacoes-visat/portal/fichas/consulta-sites.html' &&
      url.searchParams.get('modo') === 'oficial') {
    document.documentElement.dataset.envioProtocolo = 'oficial';
  }
  url.searchParams.set('escopo', 'visat');
  url.searchParams.set('homologacao', '1');
  if (url.href === window.location.href) return;
  try { window.history.replaceState(null, '', url.href); }
  catch (erro) { window.location.replace(url.href); }
})();
"""
REPLICA_CSS = """.visat-aviso-replica{box-sizing:border-box;padding:12px 18px;background:#fff0df;color:#283747;border-bottom:2px solid #cc6a00;font:16px/1.45 Roboto,Arial,sans-serif}
.visat-aviso-replica p{margin:4px 0}.visat-aviso-replica a{color:#112c45;font-weight:700}
html:not([data-modo="replica"]) [data-visat-moldura="cabecalho"]{display:none}
@media print{.visat-aviso-replica{display:none}}
"""


class ReplicaError(RuntimeError):
    pass


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def replace_once(text: str, old: str, new: str, label: str) -> str:
    if text.count(old) != 1:
        raise ReplicaError(f"A fonte mudou em {label}; revise a transformação antes de publicar.")
    return text.replace(old, new, 1)


def read_sources(root: Path) -> dict[str, bytes]:
    tracked = set(subprocess.check_output(
        ["git", "ls-files", "-z", "--", "site-visat/"], cwd=root
    ).decode().split("\0"))
    result = {}
    source = root / "site-visat"
    for name in FILES:
        file = source / name
        if f"site-visat/{name}" not in tracked or not file.is_file():
            raise ReplicaError(f"Fonte obrigatória ausente ou não rastreada: site-visat/{name}")
        if file.is_symlink() or file.resolve() != source.resolve() / name:
            raise ReplicaError(f"Link simbólico não permitido na fonte: {name}")
        result[name] = file.read_bytes()
    # Não misturar versões caso outro processo edite as fontes durante a leitura.
    if any((source / name).read_bytes() != data for name, data in result.items()):
        raise ReplicaError("A fonte mudou durante a leitura. Execute novamente após concluir a edição.")
    validate_company_data(result["data/empresas-visat.json"])
    for name, data in result.items():
        if name.endswith(".json"):
            json.loads(data)
    return result


def validate_company_data(data: bytes) -> None:
    records = json.loads(data)
    if not isinstance(records, list) or any(not isinstance(row, list) or len(row) < 13 for row in records):
        raise ReplicaError("Formato inesperado da tabela empresarial; a cópia foi interrompida.")
    if any(CPF_IN_NAME.search(str(row[col])) for row in records for col in (1, 2, 3)):
        raise ReplicaError("A tabela empresarial contém padrão de CPF no nome/razão social; nenhuma cópia foi publicada.")


def safe_pdf_module(source: str) -> str:
    # Só dois trechos com responsabilidade local são reaproveitados. Nunca copiar
    # o cabeçalho, a função enviar() nem a janela de envio da implementação oficial.
    pdf = re.search(r"  async function gerarPdf\(area, rodape\) \{.*?(?=  function baixar\()", source, re.S)
    subject = re.search(r"  function montarAssunto\(agravo, unidade, cnes\) \{.*?(?=  let janela;)", source, re.S)
    if not pdf or not subject:
        raise ReplicaError("A estrutura de envio-ficha.js mudou; revise a extração segura do PDF.")
    local = replace_once(pdf.group(), "  async function gerarPdf(area, rodape) {",
                         "  async function gerarPdf(area, rodape) {\n    rodape = 'HOMOLOGAÇÃO — RÉPLICA PARA TESTES';", "gerarPdf")
    local = replace_once(local, "pdf.setTitle(titulo);", "pdf.setTitle('HOMOLOGAÇÃO — ' + titulo);", "título do PDF")
    # O mesmo documento deve conservar o hash após fechar e reabrir a revisão.
    local = replace_once(local, "PDFDocument.create();",
                         "PDFDocument.create({ updateMetadata: !window.VisatProtocolo });", "metadados do PDF")
    code = (
        "/* Gerado de site-visat/js/envio-ficha.js: somente PDF local; envio indisponível. */\n"
        "(function () {\n  'use strict';\n"
        "  const DESTINO_EXIBIDO = 'Envio desativado na réplica';\n"
        "  const PREFIXO_ASSUNTO = '[HOMOLOGAÇÃO VISAT]';\n" + local + subject.group() +
        "  function abrirJanela({ retorno } = {}) {\n"
        f"    const mensagem = {json.dumps(MESSAGE, ensure_ascii=False)};\n"
        "    if (retorno) { retorno.textContent = mensagem; retorno.hidden = false; }\n"
        "    return false;\n  }\n"
        "  window.VisatEnvio = { gerarPdf, abrirJanela, montarAssunto, DESTINO_EXIBIDO, PREFIXO_ASSUNTO };\n"
        "})();\n"
    )
    if re.search(r"\b(fetch|XMLHttpRequest|sendBeacon|WebSocket)\b|https?://", code):
        raise ReplicaError("O módulo local de PDF contém acesso de rede inesperado.")
    return code


def local_search(source: str) -> str:
    old = "a.href=window.VisatPortal.url(slug);a.target='_top';"
    new = "a.href='../conteudo/'+" + json.dumps(ROUTES, ensure_ascii=False, separators=(",", ":")) + "[slug];a.target='_self';"
    return replace_once(source, old, new, "navegação da pesquisa")


def test_only_copy(text: str) -> str:
    text = re.sub(r'<a\b[^>]*href=[\"\']mailto:[^\"\']+[\"\'][^>]*>.*?</a>',
                  'envio desativado na réplica', text, flags=re.I | re.S)
    text = re.sub(r'<p>Ao concluir, baixe o arquivo em PDF e encaminhe-o para o e-mail .*?</p>',
                  '<p>Confira os dados na tela de revisão.</p>', text, flags=re.S)
    replacements = {
        "Os dados ficam neste navegador. Baixe o PDF e encaminhe para o e-mail indicado.":
            "Use dados fictícios. O PDF é de homologação e não deve ser encaminhado como notificação.",
        "Os dados ficam somente neste navegador · O encaminhamento é feito pelo e-mail institucional da VISAT":
            "",
        "O PDF e o e-mail saem marcados como HOMOLOGAÇÃO.":
            "O PDF sai marcado como HOMOLOGAÇÃO. O envio por e-mail está desativado.",
        "enviarEmail.textContent = 'Enviar por e-mail';":
            "enviarEmail.textContent = 'Envio desativado na réplica';",
        "titulo.textContent = 'Enviar ou baixar a ficha';":
            "titulo.textContent = 'Baixar ficha de homologação';",
        "O PDF é anexado automaticamente ao abrir a janela de e-mail.": MESSAGE,
        "'Cada campo mostra somente o valor informado. Encaminhar este PDF ao e-mail institucional ' + VISAT_EMAIL + '.'":
            "'Cada campo mostra somente o valor informado. PDF de homologação; não encaminhar como notificação.'",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    return text


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script":
            self.scripts.append(values)
        if tag in {"script", "img", "iframe", "source", "video", "audio", "object", "link"}:
            value = values.get("src") or values.get("data-so-replica-src") or values.get("data-imagem-rodape") or values.get("data") or (values.get("href") if tag == "link" else None)
            if value:
                self.refs.append(value)


def assert_local_resource(bundle: dict[str, bytes], origin: str, value: str) -> None:
    parsed = urlsplit(value)
    if parsed.scheme or parsed.netloc or not parsed.path:
        return
    path = PurePosixPath(origin).parent / unquote(parsed.path)
    # O modo e o painel de observações usam os mesmos assets das páginas da réplica.
    if origin == "consulta-sites.html" and value in {
        "../assets/modo-visat.js", "../assets/moldura-visat.js",
        "../assets/moldura-visat.css", OBSERVACOES_SCRIPT,
    }:
        return
    # Recursos executáveis/mídia nunca devem sair da cópia; links de navegação
    # são verificados pelo portal, não entram nesta lista de recursos.
    if path.is_absolute() or ".." in path.parts or str(path) not in bundle:
        raise ReplicaError(f"Recurso local ausente ou fora da cópia: {origin} → {value}")


def validate_bundle(bundle: dict[str, bytes]) -> None:
    endpoint = endpoint_protocolo(bundle[CONFIG_PROTOCOLO])
    for name, data in bundle.items():
        if name.endswith((".js", ".html", ".css", ".json", ".md")):
            examinar = data
            if endpoint and name == CONFIG_PROTOCOLO:
                examinar = examinar.replace(endpoint.encode(), b"")
            if name == "consulta-sites.html":
                examinar = examinar.replace(csp_conexoes(endpoint).encode(), b"connect-src 'self' ", 1)
                marcador = f'<script data-so-replica-src="{OBSERVACOES_SCRIPT}"></script>'
                examinar = examinar.replace(marcador.encode(), b"", 1)
                if endpoint:
                    examinar = examinar.replace(('data-envio-protocolo="' + endpoint + '"').encode(), b'data-envio-protocolo=""', 1)
            if FORBIDDEN.search(examinar):
                raise ReplicaError(f"Destino de envio ou recurso interno proibido na réplica: {name}")
        if name.endswith(".html"):
            parser = Resources()
            parser.feed(data.decode())
            scripts = [item for item in parser.scripts if not (
                name == "consulta-sites.html" and item == {"data-so-replica-src": OBSERVACOES_SCRIPT}
            )]
            if any(not item.get("src") for item in scripts):
                raise ReplicaError(f"Script inline inesperado: {name}")
            if any(urlsplit(item["src"]).scheme or urlsplit(item["src"]).netloc for item in scripts):
                raise ReplicaError(f"Script externo inesperado: {name}")
            for value in parser.refs:
                assert_local_resource(bundle, name, value)
        if name.endswith(".css"):
            for value in re.findall(r"url\(\s*['\"]?([^)'\"]+)", data.decode()):
                assert_local_resource(bundle, name, value)
        if name.endswith(".js") and "vendor/" not in name:
            # fetch/carregarJSON resolvem relativamente à página, não ao arquivo JS.
            for _, value in re.findall(r"(?:fetch|carregarJSON)\(\s*(['\"])(.*?)\1", data.decode()):
                if value.startswith(("data/", "formularios-")):
                    if value == "data/cid-":  # concatenação controlada: at e dart
                        for variant in ("data/cid-at.json", "data/cid-dart.json"):
                            assert_local_resource(bundle, "consulta-sites.html", variant)
                    else:
                        assert_local_resource(bundle, "consulta-sites.html", value)
    validate_company_data(bundle["data/empresas-visat.json"])
    parser = Resources()
    parser.feed(bundle["consulta-sites.html"].decode())
    if not parser.scripts or parser.scripts[0] != {"src": "assets/replica-fichas.js", "defer": None}:
        raise ReplicaError("O modo de teste deve executar antes de todos os demais scripts.")
    module = bundle["js/envio-ficha.js"].decode()
    if re.search(r"\b(fetch|XMLHttpRequest|sendBeacon|WebSocket)\b|https?://", module):
        raise ReplicaError("O módulo de PDF da réplica não pode enviar dados pela rede.")


def agrupar_recursos(html: str, bundle: dict[str, bytes], endpoint: str) -> str:
    """Agrupa os recursos críticos mantendo a ordem de execução e da cascata."""
    cabeca, corpo = html.split("</head>", 1)
    css = re.compile(r'<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?">')
    folhas = css.findall(cabeca)
    # As regras finais também vêm depois das folhas injetadas para a réplica.
    folhas.remove(CSS_FINAL)
    folhas.append(CSS_FINAL)
    # Recursos relativos continuam válidos quando a folha e o pacote estão em assets/.
    for nome in folhas:
        if re.search(rb"@import", bundle[nome], re.I) or (
            PurePosixPath(nome).parent != PurePosixPath("assets") and re.search(rb"url\(", bundle[nome], re.I)
        ):
            raise ReplicaError(f"Revise a resolução de URLs antes de agrupar a folha {nome}.")
    nome_css = "assets/estilos-ficha.css"
    bundle[nome_css] = b"\n".join(bundle[nome] for nome in folhas)
    cabeca = css.sub("", cabeca)

    # modo-visat depende da URL do próprio script na pasta irmã. Os módulos da
    # ficha resolvem ../../data/ a partir de js/teste/ e mantêm essa localização.
    html = cabeca + "</head>" + corpo
    scripts = re.compile(r'<script\b(?=[^>]*\bdefer\b)[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"[^>]*></script>')
    nomes = [nome for nome in scripts.findall(html) if nome.startswith(("js/", "assets/")) and nome != "assets/replica-fichas.js"]
    nome_js = "js/teste/inicio-ficha.js"
    bundle[nome_js] = b"\n;\n".join(bundle[nome] for nome in nomes)
    html = scripts.sub(lambda m: "" if m.group(1) in nomes else m.group(0), html)
    recursos = (f'<link rel="stylesheet" href="{nome_css}?v=VERSAO_CSS_FICHA">\n'
                f'<script src="{nome_js}?v=VERSAO_JS_FICHA" '
                f'data-envio-protocolo="{escape(endpoint, quote=True)}" defer></script>\n')
    return replace_once(html, "</head>", recursos + "</head>", "recursos de abertura")


def cabecalho_replica(root: Path) -> str:
    inicio = (root / "portal/conteudo/index.html").read_text(encoding="utf-8")
    moldura = re.search(r'<div data-visat-moldura="cabecalho">.*?</template></div>', inicio, re.S)
    if not moldura:
        raise ReplicaError("Cabeçalho do portal ausente na página inicial.")
    html = moldura.group()
    html = re.sub(r'<p class="notice">.*?</p>', "", html, count=1, flags=re.S)
    html = html.replace('href="../fichas/assets/tema-pmf.css"', 'href="assets/tema-pmf.css"')
    html = re.sub(r'(<a\b[^>]*?\bhref=")([a-z-]+\.html")', r'\1../conteudo/\2', html)
    html = replace_once(html, 'href="../conteudo/index.html" aria-current="page"',
                        'href="../conteudo/index.html"', "página ativa no menu")
    return replace_once(html, 'href="../conteudo/como-notificar.html"',
                        'href="../conteudo/como-notificar.html" aria-current="page"', "menu das fichas")


def prepare_bundle(root: Path = ROOT) -> dict[str, bytes]:
    sources = read_sources(root)
    bundle = dict(sources)
    bundle["js/envio-ficha.js"] = safe_pdf_module(sources["js/envio-ficha.js"].decode()).encode()
    bundle["assets/portal-search.js"] = local_search(sources["assets/portal-search.js"].decode()).encode()
    for name in ("consulta-sites.html", "formularios-inline-teste.html", "js/teste/formulario-acidente.js"):
        bundle[name] = test_only_copy(bundle[name].decode()).encode()
    for nome in ("consulta-sites.html", "formularios-inline-teste.html"):
        texto = bundle[nome].decode()
        texto = re.sub(r'<p>Ao concluir, clique em <strong>1\. Enviar por e-mail</strong>.*?</p>',
                       '<p>Confira os dados na tela de revisão.</p>', texto, flags=re.S)
        texto = re.sub(r'<button\b[^>]*id="btnImprimir"[^>]*>.*?</button>', '', texto, flags=re.S)
        bundle[nome] = texto.encode()
    # Exclui da cópia os controles e manipuladores de exportação do formulário oficial.
    nome = "js/teste/formulario-acidente.js"
    formulario = bundle[nome].decode()
    for inicio, fim in [
        ("const btnPdfConferencia =", "if (usarProtocolo)"),
        ("let retornoEnvio;", "function rotuloResumo("),
        ("const imprimir = root.querySelector('#btnImprimir');", "const marcados ="),
    ]:
        a = formulario.index(inicio)
        formulario = formulario[:a] + formulario[formulario.index(fim,a):]
    formulario = re.sub(r'^.*btnPdfConferencia.*\n', '', formulario, flags=re.M)
    bundle[nome] = formulario.encode()
    html = bundle["consulta-sites.html"].decode()
    # Na cópia em portal/fichas, as páginas do rodapé ficam na pasta irmã conteudo.
    html = html.replace('href="../portal/conteudo/', 'href="../conteudo/')
    # Mantém as APIs cadastrais, remove todos os destinos de envio da CSP.
    html = re.sub(r"https://(?:script\.google\.com|(?:apps-script\.)?script\.googleusercontent\.com|apps-script\.googleusercontent\.com)/?[^\s;\"]*\s*", "", html)
    csp = re.search(r'<meta\s+http-equiv="Content-Security-Policy"[^>]*>', html, re.I)
    if not csp:
        raise ReplicaError("A fonte não contém a política de segurança esperada.")
    endpoint = endpoint_protocolo(sources[CONFIG_PROTOCOLO])
    if OBSERVACOES_EXEC.encode() not in (root / "portal/assets/observacoes.js").read_bytes():
        raise ReplicaError("A CSP da réplica precisa acompanhar a implantação de observações.")
    html = replace_once(html, "connect-src 'self' ", csp_conexoes(endpoint), "CSP da réplica")
    csp = re.search(r'<meta\s+http-equiv="Content-Security-Policy"[^>]*>', html, re.I)
    html = html[:csp.end()] + '\n  <script src="assets/replica-fichas.js" defer></script>' + html[csp.end():]
    # Na réplica, a navegação usa o modo-visat da própria cópia (portal/assets) e as rotas locais.
    html = re.sub(r'src="\.\./portal/assets/modo-visat\.js(\?[^"]*)?" data-visat-apenas-rotas', 'src="../assets/modo-visat.js"', html)
    inline_styles = re.findall(r"<style\b[^>]*>(.*?)</style>", html, re.S | re.I)
    html = re.sub(r"<style\b[^>]*>.*?</style>", "", html, flags=re.S | re.I)
    html = replace_once(html, "</head>", '<meta name="robots" content="noindex,nofollow">\n<link rel="stylesheet" href="assets/replica-fichas.css">\n</head>', "cabeçalho")
    html = replace_once(html, "</head>",
        f'<link rel="stylesheet" href="css/teste/protocolo-replica.css">\n'
        '<script src="js/teste/pdf-protocolo.js?v=20261203-quadro-exames" defer></script>\n'
        f'<script src="js/teste/protocolo-replica.js?v=20261203-protocolo-branco" data-envio-protocolo="{escape(endpoint, quote=True)}" defer></script>\n</head>',
        "protocolo da réplica")
    html = replace_once(html, "<title>", "<title>RÉPLICA PARA TESTES · ", "título")
    # Faixa "Réplica para testes" retirada da tela (05/12/2026).
    banner = '<p class="protocolo-impressao">A ficha é enviada diretamente à VISAT. Guarde o número do protocolo.</p>'
    html = replace_once(html, "<body>", "<body>\n" + banner + "\n" + cabecalho_replica(root),
                        "início da página")
    html = replace_once(html, "</head>", '<script src="../assets/moldura-visat.js" defer></script>\n</head>',
                        "menu das fichas")
    # Os modelos e os dois pequenos catálogos viajam na primeira resposta HTML.
    modelos = bundle["formularios-inline-teste.html"].decode()
    for nome in ("data/agravos.json", "data/direcionamentos.json"):
        dados = json.dumps(json.loads(bundle[nome]), ensure_ascii=False, separators=(",", ":"))
        modelos += f'<template id="{nome}">{escape(dados, quote=False)}</template>\n'
    observacoes = f'<script data-so-replica-src="{OBSERVACOES_SCRIPT}"></script>\n'
    html = replace_once(html, "</body>", observacoes + modelos + "</body>", "modelos de ficha")
    bundle["assets/replica-fichas.js"] = BOOTSTRAP.encode()
    bundle["assets/replica-fichas.css"] = (REPLICA_CSS + "\n".join(inline_styles)).encode()
    bundle["consulta-sites.html"] = agrupar_recursos(html, bundle, endpoint).encode()
    bundle["README.md"] = (
        "# Fichas da réplica VISAT\n\n"
        "Saída gerada por `python3 ferramentas/preparar-replica.py`. Não editar aqui. "
        "A fonte dos formulários e tabelas continua em `site-visat/`.\n\n"
        "Preenchimento, validações e PDF funcionam nesta cópia. O modo de homologação "
        "é obrigatório. O fluxo de protocolo só está ativo no endereço da réplica do Posit. "
        "Configure a implantação em site-visat/data/protocolo-replica.json e gere novamente a cópia. "
        "O código de envio oficial, a chave e seu "
        "endereço não são copiados. O anexo do protocolo usa o modelo institucional em duas colunas.\n\n"
        "Os arquivos de execução locais estão incluídos; isto não é uma aplicação "
        "totalmente offline. Dependências externas preservadas:\n\n" +
        "".join(f"- {item}\n" for item in EXTERNAL) +
        "\nA tabela empresarial rastreada é preservada; a geração recusa padrão de CPF "
        "nos campos de nome/razão social. Não incluir fichas preenchidas nesta pasta.\n\n"
        "Verificação sem alterar arquivos: `python3 ferramentas/preparar-replica.py --check`.\n"
    ).encode()
    # Normaliza apenas espaços de formatação da cópia de código, sem alterar
    # tabelas JSON ou imagens. A fonte oficial permanece byte a byte intacta.
    for name, data in list(bundle.items()):
        if name.endswith((".html", ".js", ".css")):
            lines = [line.rstrip(" \t\r") for line in data.decode().split("\n")]
            bundle[name] = ("\n".join(lines).rstrip("\n") + "\n").encode()
    # A URL e os manifestos identificam os bytes finais, já com a paleta da réplica.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from cores_pmf import recolorir
    for nome in list(bundle):
        if nome.endswith((".css", ".html")) or nome in ("js/teste/formulario-acidente.js", "js/teste/app.js", "assets/portal-search.js"):
            bundle[nome] = recolorir(bundle[nome].decode()).encode()
    html = bundle["consulta-sites.html"].decode()
    for marcador, arquivo in (("VERSAO_CSS_FICHA", "assets/estilos-ficha.css"),
                              ("VERSAO_JS_FICHA", "js/teste/inicio-ficha.js")):
        html = replace_once(html, marcador, sha(bundle[arquivo])[:12], arquivo)
    bundle["consulta-sites.html"] = html.encode()
    manifest = {
        "formato": 1, "origem": "site-visat/", "modo": "replica-protocolo",
        "fontes_sha256": {f"site-visat/{name}": sha(data) for name, data in sorted(sources.items())},
        "arquivos_sha256": {name: sha(data) for name, data in sorted(bundle.items())},
        "dependencias_externas": EXTERNAL,
    }
    bundle["manifesto-replica.json"] = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()
    validate_bundle(bundle)
    return bundle


def check_directory(destination: Path, expected: dict[str, bytes]) -> None:
    if destination.is_symlink() or not destination.is_dir():
        raise ReplicaError("A cópia portal/fichas/ ainda não existe ou não é um diretório regular.")
    actual = {}
    for file in destination.rglob("*"):
        if file.is_symlink():
            raise ReplicaError("Link simbólico inesperado na cópia das fichas.")
        if file.is_file():
            actual[file.relative_to(destination).as_posix()] = file.read_bytes()
    validate_bundle(actual)
    changed = sorted(name for name in set(actual) | set(expected) if actual.get(name) != expected.get(name))
    if changed:
        raise ReplicaError("Cópia desatualizada ou divergente: " + ", ".join(changed[:12]))


def install_bundle(destination: Path, bundle: dict[str, bytes]) -> None:
    """Valida antes de substituir. Se a instalação falhar, restaura a cópia anterior."""
    validate_bundle(bundle)
    if destination.is_symlink() or (destination.exists() and not destination.is_dir()):
        raise ReplicaError("O destino deve ser um diretório regular.")
    destination.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".fichas-stage-", dir=destination.parent))
    backup = destination.with_name(".fichas-backup-" + uuid.uuid4().hex)
    installed = False
    try:
        for name, data in bundle.items():
            file = staging / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(data)
        check_directory(staging, bundle)
        if destination.exists():
            destination.rename(backup)
        try:
            staging.rename(destination)
            installed = True
        except BaseException:
            if backup.exists() and not destination.exists():
                backup.rename(destination)
            raise
    finally:
        if staging.exists():
            shutil.rmtree(staging)
        if installed and backup.exists():
            shutil.rmtree(backup)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="confere a cópia sem escrever")
    args = parser.parse_args()
    try:
        bundle = prepare_bundle()
        destination = ROOT / "portal" / "fichas"
        if args.check:
            check_directory(destination, bundle)
            print(f"OK: {len(bundle)} arquivos da réplica correspondem à fonte; canal oficial isolado.")
        else:
            install_bundle(destination, bundle)
            size = sum(map(len, bundle.values()))
            print(f"OK: portal/fichas/ gerado ({len(bundle)} arquivos, {size:,} bytes); site-visat/ preservado.")
        return 0
    except (ReplicaError, OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        print(f"ERRO: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
