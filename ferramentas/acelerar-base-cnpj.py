#!/usr/bin/env python3
"""Planeja, filtra e consolida a base CNPJ em runners independentes."""
import argparse
import csv
from html.parser import HTMLParser
import importlib.util
import io
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from zipfile import BadZipFile, ZipFile

spec = importlib.util.spec_from_file_location("gerador", Path(__file__).with_name("gerar-base-cnpj.py"))
gerador = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gerador)
ESPELHO = "https://dados-abertos-rf-cnpj.casadosdados.com.br/arquivos/"


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.pastas = set()

    def handle_starttag(self, tag, attrs):
        href = dict(attrs).get("href") or ""
        if tag == "a" and re.fullmatch(r"\d{4}-\d{2}-\d{2}/", href):
            self.pastas.add(href)


def planejar(fonte, espelho):
    mes, oficial = gerador.mes_recente(fonte)
    tamanhos = {}
    gerador.listar(oficial, tamanhos)
    faltantes = gerador.OBRIGATORIOS - tamanhos.keys()
    if faltantes:
        raise ValueError(f"Receita sem metadados de tamanho em {mes}: {', '.join(sorted(faltantes))}")
    pasta_espelho = None
    try:
        pagina = subprocess.check_output(
            ["curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "25", espelho],
            text=True, timeout=30,
        )
        links = Links()
        links.feed(pagina)
        pastas = sorted(p for p in links.pastas if p[:7] == mes)
        if pastas:
            pasta_espelho = urljoin(espelho, pastas[-1])
    except (OSError, ValueError, subprocess.SubprocessError) as erro:
        print(f"Índice do espelho indisponível: {erro}", flush=True)
    print(f"Competência {mes}. Espelho: {pasta_espelho or 'indisponível'}", flush=True)
    return {"referencia": mes, "receita": oficial, "espelho": pasta_espelho, "tamanhos": tamanhos}


def origem_compativel(url, tamanho):
    pedido = Request(url, headers={"Range": "bytes=0-0", "Accept-Encoding": "identity", "User-Agent": "curl/8.0"})
    with urlopen(pedido, timeout=25) as resposta:
        if resposta.status == 206:
            return resposta.headers.get("Content-Range") == f"bytes 0-0/{tamanho}"
        return resposta.status == 200 and resposta.headers.get("Content-Length") == str(tamanho)


def download(plano, arquivo, local):
    tamanho = plano["tamanhos"][arquivo]
    espelho = plano["espelho"]
    if espelho:
        try:
            url = urljoin(espelho, arquivo)
            if origem_compativel(url, tamanho):
                transferir(url, local, tamanho)
                return
            print(f"{arquivo}: tamanho do espelho diverge da Receita.", flush=True)
        except (OSError, ValueError, subprocess.SubprocessError, BadZipFile) as erro:
            print(f"{arquivo}: espelho indisponível ({erro}). Usando Receita.", flush=True)
    transferir(urljoin(plano["receita"], arquivo), local, tamanho)


def transferir(url, local, tamanho):
    for caminho in (local, local.with_suffix(local.suffix + ".aria2")):
        caminho.unlink(missing_ok=True)
    print(f"Baixando {url} ({tamanho} bytes)", flush=True)
    subprocess.run([
        "aria2c", "--max-tries=3", "--retry-wait=5", "--timeout=30", "--connect-timeout=20",
        "--max-download-limit=0", "--lowest-speed-limit=16K", "--split=8",
        "--max-connection-per-server=8", "--min-split-size=4M", "--summary-interval=30",
        "--console-log-level=warn", "--file-allocation=none", "--auto-file-renaming=false",
        "--dir", str(local.parent.resolve()), "--out", local.name, url
    ], check=True, timeout=600)
    if local.stat().st_size != tamanho:
        raise ValueError(f"Tamanho recebido não corresponde à Receita: {local.name}")
    with ZipFile(local) as zipado:
        if not zipado.namelist():
            raise BadZipFile(f"ZIP vazio: {local.name}")


def filtrar(plano, arquivo, diretorio, largura, manter, colunas=None):
    diretorio.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        local = Path(tmp) / arquivo
        download(plano, arquivo, local)
        with ZipFile(local) as zipado:
            membros = [m for m in zipado.infolist() if not m.is_dir()]
            if len(membros) != 1:
                raise ValueError(f"Esperado um CSV em {arquivo}")
            with zipado.open(membros[0]) as membro, (diretorio / (arquivo + ".jsonl")).open("w", encoding="utf-8") as saida:
                linhas = csv.reader(io.TextIOWrapper(membro, encoding="latin-1", newline=""), delimiter=";", strict=True)
                for numero, row in enumerate(linhas, 1):
                    if len(row) != largura:
                        raise ValueError(f"Layout inesperado: {arquivo}, linha {numero}")
                    if manter(row):
                        if colunas is not None:
                            row = [valor if i in colunas else "" for i, valor in enumerate(row)]
                        saida.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")


def ler_linhas(caminho):
    with caminho.open(encoding="utf-8") as arquivo:
        for linha in arquivo:
            yield json.loads(linha)


def estabelecimentos(plano, parte, diretorio, destino=gerador.DESTINO):
    for nome in gerador.AUXILIARES if parte == 0 else ("Municipios",):
        filtrar(plano, nome + ".zip", diretorio, 2, lambda _: True)
    codigos = [codigo for codigo, nome in ler_linhas(diretorio / "Municipios.zip.jsonl")
               if gerador.normalizar(nome) == "FLORIANOPOLIS"]
    if len(codigos) != 1:
        raise ValueError("Código de Florianópolis ausente ou duplicado.")
    ids = gerador.ids_prioridade(gerador.ler_prioridade(destino))
    filtrar(plano, f"Estabelecimentos{parte}.zip", diretorio, len(gerador.EST),
            lambda row: row[5] == "02" and (
                row[20] == codigos[0] or gerador.prioritario("".join(row[:3]), ids)
            ), {0, 1, 2, 3, 4, 5, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 27} if ids else {0, 1, 2, 4, 5, 17, 20})
    if parte != 0:
        (diretorio / "Municipios.zip.jsonl").unlink()


def complementos(plano, parte, diretorio, entrada):
    bases = {row[0] for caminho in entrada.glob("Estabelecimentos*.zip.jsonl") for row in ler_linhas(caminho)}
    if not bases:
        raise ValueError("Nenhuma base de CNPJ recebida dos estabelecimentos.")
    for grupo, campos in (("Empresas", gerador.EMP), ("Socios", gerador.SOC)):
        colunas = {0, 1} if grupo == "Empresas" else {0}
        filtrar(plano, f"{grupo}{parte}.zip", diretorio, len(campos), lambda row: row[0] in bases, colunas)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("etapa", choices=["planejar", "estabelecimentos", "complementos", "consolidar"])
    parser.add_argument("--plano", type=Path, default=Path("plano-cnpj.json"))
    parser.add_argument("--parte", type=int, choices=range(10))
    parser.add_argument("--entrada", type=Path, default=Path("partes"))
    parser.add_argument("--saida", type=Path, default=Path("resultado"))
    args = parser.parse_args()
    if args.etapa == "planejar":
        plano = planejar(gerador.FONTE, ESPELHO)
        args.plano.write_text(json.dumps(plano), encoding="utf-8")
        return
    plano = json.loads(args.plano.read_bytes())
    if args.etapa == "estabelecimentos":
        estabelecimentos(plano, args.parte, args.saida)
    elif args.etapa == "complementos":
        complementos(plano, args.parte, args.saida, args.entrada)
    else:
        gerador.gerar(None, gerador.DESTINO, partes={"referencia": plano["referencia"], "diretorio": args.entrada})


if __name__ == "__main__":
    main()
