#!/usr/bin/env python3
"""Gera o índice estático de estabelecimentos ativos em Florianópolis."""
import argparse
from collections import defaultdict, deque
import csv
from datetime import datetime, timezone
import io
import json
import os
from pathlib import Path
import re
import shutil
import sys
from tempfile import TemporaryDirectory
from time import sleep
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

FONTE = "https://arquivos.receitafederal.gov.br/public.php/dav/files/YggdBLfdninEJX9/"
DESTINO = Path(__file__).resolve().parents[1] / "site-visat/data/cnpj-floripa"
LIMITE = 10_000_000
EST = dict(zip(
    "b o dv mf nf st ds ms ce px di cp cs tl l n co ba cep uf cm d1 t1 d2 t2 df fax em se de".split(),
    ("CNPJ básico,CNPJ ordem,CNPJ DV,matriz/filial,nome fantasia,situação cadastral,"
     "data da situação,motivo da situação,nome da cidade no exterior,país,data de início,"
     "CNAE principal,CNAEs secundários,tipo de logradouro,logradouro,número,complemento,"
     "bairro,CEP,UF,código do município,DDD 1,telefone 1,DDD 2,telefone 2,DDD fax,fax,"
     "e-mail,situação especial,data da situação especial").split(","),
))
EMP = dict(zip("b rs nj qr ca po en".split(),
               "CNPJ básico,razão social,natureza jurídica,qualificação do responsável,capital social,porte,ente federativo responsável".split(",")))
SOC = dict(zip("b ti ns id qs dt ps rl nr ql fe".split(),
               ("CNPJ básico,tipo de sócio,nome do sócio,CPF/CNPJ publicado,qualificação do sócio,"
                "data de entrada,país,CPF do representante legal,nome do representante legal,"
                "qualificação do representante legal,faixa etária").split(",")))


AUXILIARES = ("Municipios", "Cnaes", "Naturezas", "Qualificacoes")
GRUPOS = ("Estabelecimentos", "Empresas", "Socios")
OBRIGATORIOS = {nome + ".zip" for nome in AUXILIARES} | {
    f"{grupo}{i}.zip" for grupo in GRUPOS for i in range(10)
}
MES = re.compile(r"\d{4}-(0[1-9]|1[0-2])")


def listar(pasta, tamanhos=None):
    pedido = Request(pasta, method="PROPFIND", headers={"Depth": "1", "Content-Type": "application/xml"},
                     data=b'<propfind xmlns="DAV:"><prop><resourcetype/><getcontentlength/></prop></propfind>')
    with urlopen(pedido, timeout=60) as resposta:
        xml = ElementTree.fromstring(resposta.read())
    if xml.tag != "{DAV:}multistatus":
        raise ValueError("A resposta não é uma listagem WebDAV.")
    raiz = unquote(urlsplit(pasta).path).rstrip("/")
    entradas = {}
    for item in xml.findall("{DAV:}response"):
        href = item.findtext("{DAV:}href", "")
        caminho = unquote(urlsplit(urljoin(pasta, href)).path).rstrip("/")
        pai, _, nome = caminho.rpartition("/")
        if pai == raiz and nome and nome not in {".", ".."}:
            entradas[nome] = item.find(".//{DAV:}resourcetype/{DAV:}collection") is not None
            if tamanhos is not None:
                tamanho = item.findtext(".//{DAV:}getcontentlength", "")
                if tamanho.isdecimal() and int(tamanho) > 0:
                    tamanhos[nome] = int(tamanho)
    return entradas


def mes_recente(fonte):
    filas = deque([fonte])
    candidatos = []
    observacoes = []
    try:
        while filas:
            pasta = filas.popleft()
            entradas = listar(pasta)
            observacoes.append(f"{urlsplit(pasta).path}: " + (", ".join(sorted(entradas)) or "vazia"))
            for nome, diretorio in entradas.items():
                if not diretorio:
                    continue
                filha = urljoin(pasta, quote(nome, safe="") + "/")
                if MES.fullmatch(nome):
                    candidatos.append((nome, filha))
                else:
                    filas.append(filha)
        for mes, pasta in sorted(candidatos, reverse=True):
            entradas = listar(pasta)
            faltam = OBRIGATORIOS - {nome for nome, diretorio in entradas.items() if not diretorio}
            if not faltam:
                return mes, pasta
            observacoes.append(f"{mes} ({urlsplit(pasta).path}): faltam " + ", ".join(sorted(faltam)))
    except (OSError, ValueError, ElementTree.ParseError) as erro:
        observacoes.append(f"falha ao listar {pasta}: {erro}")
    raise ValueError(f"Nenhum mês completo encontrado em {fonte}. Encontrado: " + " | ".join(observacoes))


def baixar(url, local):
    for tentativa in range(3):
        try:
            with urlopen(url, timeout=120) as resposta, local.open("wb") as saida:
                shutil.copyfileobj(resposta, saida, length=1024 * 1024)
            return
        except (OSError, URLError) as erro:
            if tentativa == 2 or isinstance(erro, HTTPError) and erro.code not in {429, 500, 502, 503, 504}:
                raise
            print(f"Download interrompido ({erro}); repetindo {local.name}.", flush=True)
            sleep(2 ** (tentativa + 1))


def ler(pasta, temporario, arquivo, largura):
    url = urljoin(pasta, arquivo)
    local = temporario / arquivo
    print(f"Lendo {arquivo}", flush=True)
    try:
        baixar(url, local)
        with ZipFile(local) as zipado:
            membros = [m for m in zipado.infolist() if not m.is_dir()]
            if len(membros) != 1:
                raise ValueError(f"Esperado um CSV em {arquivo}")
            with zipado.open(membros[0]) as csv_zip:
                for numero, row in enumerate(csv.reader(io.TextIOWrapper(csv_zip, encoding="latin-1", newline=""),
                                                        delimiter=";", strict=True), 1):
                    if len(row) != largura:
                        raise ValueError(f"Layout inesperado: {arquivo}, linha {numero}")
                    yield row
    except (OSError, BadZipFile, csv.Error) as erro:
        raise ValueError(f"Falha ao ler {url}: {erro}") from erro
    finally:
        local.unlink(missing_ok=True)


def normalizar(nome):
    sem_acento = "".join(c for c in unicodedata.normalize("NFD", nome) if not unicodedata.combining(c))
    return re.sub("[^A-Z0-9]+", " ", sem_acento.upper()).strip()


def indice_busca(registros, saida):
    grupos = defaultdict(list)
    for cnpj, r in sorted(registros.items()):
        nomes = sorted({normalizar(r["rs"]), normalizar(r["nf"])} - {""})
        for prefixo in sorted({nome[:2].strip().lower() for nome in nomes}):
            grupos[prefixo].append({"n": [n for n in nomes if n[:2].strip().lower() == prefixo],
                                    "rs": r["rs"], "nf": r["nf"], "c": cnpj, "ba": r["ba"]})
    arquivos = {}
    for prefixo, linhas in sorted(grupos.items()):
        nome = f"busca/{prefixo}.json"
        dados = json_bytes(linhas)
        if len(dados) >= LIMITE:
            raise ValueError(f"Arquivo excede o limite de 10 MB: {nome}")
        path = saida / nome
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(dados)
        arquivos[nome] = len(dados)
    return arquivos


def migrar_busca(destino):
    caminho = destino / "indice.json"
    indice = json.loads(caminho.read_bytes())
    if "cnpj" not in indice:
        raise ValueError("A base existente já contém somente o índice leve.")
    if "busca" not in indice:
        registros = {}
        for nomes in indice["cnpj"].values():
            for nome in nomes:
                registros.update(json.loads((destino / nome).read_bytes()))
        if len(registros) != indice["total_estabelecimentos"]:
            raise ValueError("Total de estabelecimentos da base existente diverge do índice.")
        arquivos = indice_busca(registros, destino)
        indice["busca"] = {Path(nome).stem: nome for nome in arquivos}
    antigos = set(indice["arquivos"]) - set(indice["busca"].values()) - {"indice.json"}
    for chave in ("nomes", "cnpj", "socios", "legenda"):
        indice.pop(chave, None)
    indice["arquivos"] = sorted(["indice.json", *indice["busca"].values()])
    indice["gerado_em"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    caminho.write_bytes(json_bytes(indice))
    for nome in antigos:
        (destino / nome).unlink()
    for nome in ("cnpj", "socios"):
        (destino / nome).rmdir()
    print(f"Índice leve gerado com {len(indice['busca'])} arquivos.")

def json_bytes(valor):
    return json.dumps(valor, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def ler_prioridade(destino):
    caminho = destino / "prioridade.json"
    if not caminho.is_file():
        return None
    dados = json.loads(caminho.read_bytes())
    validar_prioridade(dados)
    return dados


CAMPOS_PRIORIDADE = {
    "rs", "nf", "cp", "tl", "l", "n", "co", "ba", "cep", "mu", "uf", "d1", "t1", "em", "mf",
}


def validar_prioridade(dados):
    if set(dados) != {"ordem", "cadastro"}:
        raise ValueError("Estrutura inválida da prioridade.")
    for grupo in dados["ordem"]:
        if set(grupo) != {"ids", "termos"} or not grupo["ids"] or not grupo["termos"]:
            raise ValueError("Grupo inválido na prioridade.")
        if not all(re.fullmatch(r"(?:[A-Z0-9]{8}|[A-Z0-9]{12}[0-9]{2})", i) for i in grupo["ids"]):
            raise ValueError("Identificador inválido na prioridade.")
    ids = ids_prioridade(dados)
    for cnpj, registro in dados["cadastro"].items():
        if not re.fullmatch(r"[A-Z0-9]{12}[0-9]{2}", cnpj) or not prioritario(cnpj, ids):
            raise ValueError("CNPJ fora da ordem de prioridade.")
        if set(registro) != CAMPOS_PRIORIDADE or not all(isinstance(v, str) for v in registro.values()):
            raise ValueError("Campos cadastrais inválidos na prioridade.")


def ids_prioridade(prioridade):
    return {i for grupo in prioridade["ordem"] for i in grupo["ids"]} if prioridade else set()


def prioritario(cnpj, ids):
    return cnpj in ids or cnpj[:8] in ids


def gerar(fonte, destino, *, partes=None):
    if partes is None:
        mes, pasta = mes_recente(fonte)
        linhas = ler
    else:
        mes = partes["referencia"]
        pasta = ""
        pasta_partes = Path(partes["diretorio"])

        def linhas(_pasta, _tmp, arquivo, largura):
            with (pasta_partes / (arquivo + ".jsonl")).open(encoding="utf-8") as arquivo_linhas:
                for linha in arquivo_linhas:
                    row = json.loads(linha)
                    if len(row) != largura:
                        raise ValueError(f"Layout inesperado: {arquivo}")
                    yield row

    prioridade = ler_prioridade(destino)
    ids = ids_prioridade(prioridade)
    destino.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".cnpj-", dir=destino.parent) as tmp:
        tmp = Path(tmp)
        tabelas = {nome: dict(linhas(pasta, tmp, nome + ".zip", 2))
                   for nome in AUXILIARES}
        municipios = tabelas["Municipios"]
        codigos = [cod for cod, nome in municipios.items() if normalizar(nome) == "FLORIANOPOLIS"]
        if len(codigos) != 1:
            raise ValueError(f"Esperado um código de Florianópolis em Municipios.zip, encontrados {len(codigos)}")
        estabelecimentos = {}
        prioritarios = {}
        for i in range(10):
            for row in linhas(pasta, tmp, f"Estabelecimentos{i}.zip", len(EST)):
                if row[5] != "02":
                    continue
                cnpj = "".join(row[:3])
                if row[20] == codigos[0]:
                    estabelecimentos[cnpj] = dict(zip(EST, row))
                if prioritario(cnpj, ids):
                    prioritarios[cnpj] = dict(zip(EST, row))
        if not estabelecimentos:
            raise ValueError("Nenhum estabelecimento ativo de Florianópolis foi encontrado.")
        bases = {r["b"] for r in estabelecimentos.values()}
        bases_cadastro = bases | {c[:8] for c in prioritarios}
        empresas = {}
        for i in range(10):
            for row in linhas(pasta, tmp, f"Empresas{i}.zip", len(EMP)):
                if row[0] in bases_cadastro:
                    empresas[row[0]] = dict(zip(EMP, row))
        if bases_cadastro - empresas.keys():
            raise ValueError("Há estabelecimentos sem empresa correspondente no mês selecionado.")

        for registro in estabelecimentos.values():
            registro["rs"] = empresas[registro["b"]]["rs"]

        total_socios = sum(
            row[0] in bases
            for i in range(10)
            for row in linhas(pasta, tmp, f"Socios{i}.zip", len(SOC))
        )
        saida = tmp / "nova"
        saida.mkdir()

        busca = indice_busca(estabelecimentos, saida)
        arquivos = dict(busca)
        if prioridade:
            cadastro = {}
            for cnpj, registro in sorted(prioritarios.items()):
                registro["rs"] = empresas[registro["b"]]["rs"]
                registro["mu"] = municipios.get(registro["cm"], "")
                cadastro[cnpj] = {campo: registro[campo] for campo in sorted(CAMPOS_PRIORIDADE)}
            faltantes = sorted(i for i in ids if not any(
                c == i or (len(i) == 8 and c.startswith(i)) for c in cadastro
            ))
            if faltantes:
                raise ValueError("Prioridades sem cadastro ativo na competência: " + ", ".join(faltantes))
            prioridade["cadastro"] = cadastro
            validar_prioridade(prioridade)
            dados_prioridade = json_bytes(prioridade)
            (saida / "prioridade.json").write_bytes(dados_prioridade)
            arquivos["prioridade.json"] = len(dados_prioridade)
        indice = {
            "fonte": "Dados Abertos do CNPJ – Receita Federal",
            "finalidade": "identificação do empregador em notificações da VISAT/SMS Florianópolis",
            "referencia": mes, "gerado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "total_empresas": len(bases), "total_estabelecimentos": len(estabelecimentos),
            "total_socios": total_socios,
            "busca": {Path(nome).stem: nome for nome in busca},
            "arquivos": sorted([*arquivos, "indice.json"]),
        }
        anterior = destino / "indice.json"
        if anterior.is_file():
            antigo = json.loads(anterior.read_bytes())
            if indice | {"gerado_em": antigo.get("gerado_em")} == antigo and all(
                (destino / nome).is_file() and (destino / nome).read_bytes() == (saida / nome).read_bytes()
                for nome in arquivos
            ):
                indice["gerado_em"] = antigo["gerado_em"]
        dados_indice = json_bytes(indice)
        (saida / "indice.json").write_bytes(dados_indice)
        arquivos["indice.json"] = len(dados_indice)
        backup = tmp / "anterior"
        if destino.exists():
            destino.rename(backup)
        try:
            saida.rename(destino)
        except OSError:
            if backup.exists():
                backup.rename(destino)
            raise
        for nome, tamanho in sorted(arquivos.items()):
            print(f"{nome}: {tamanho / 1_000_000:.3f} MB")
        print(f"Referência {mes}: {len(bases)} empresas, {len(estabelecimentos)} estabelecimentos, "
              f"{total_socios} sócios; {sum(arquivos.values()) / 1_000_000:.3f} MB no total.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fonte", default=os.environ.get("RECEITA_SHARE_URL", FONTE))
    parser.add_argument("--destino", type=Path, default=DESTINO)
    parser.add_argument("--migrar-busca", action="store_true")
    args = parser.parse_args()
    try:
        if args.migrar_busca:
            migrar_busca(args.destino)
        else:
            gerar(args.fonte.rstrip("/") + "/", args.destino)
    except (OSError, ValueError) as erro:
        print(f"ERRO: {erro}", file=sys.stderr)
        sys.exit(1)
