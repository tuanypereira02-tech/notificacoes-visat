#!/usr/bin/env python3
"""Gera o índice estático de estabelecimentos ativos nos nove municípios da Grande Florianópolis."""
import argparse
from bisect import bisect_right
from collections import Counter, defaultdict, deque
import csv
from datetime import datetime, timezone
from itertools import groupby, pairwise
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


# Tabela de códigos municipais do IBGE; o dicionário Municipios.zip da Receita
# usa códigos distintos. Homônimos em outros estados são eliminados pela UF.
REGIAO = {
    "FLORIANOPOLIS": "4205407", "SAO JOSE": "4216602", "PALHOCA": "4211900",
    "BIGUACU": "4202305", "SANTO AMARO DA IMPERATRIZ": "4215703",
    "GOVERNADOR CELSO RAMOS": "4206009", "ANTONIO CARLOS": "4201208",
    "AGUAS MORNAS": "4200606", "SAO PEDRO DE ALCANTARA": "4217253",
}
CPF_NO_NOME = re.compile(r"(?<!\d)\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}(?!\d)")


def nome_publico(nome):
    return " ".join(CPF_NO_NOME.sub(" ", nome).split())


def codigos_regionais(municipios):
    codigos = {codigo: REGIAO[normalizar(nome)] for codigo, nome in municipios
               if normalizar(nome) in REGIAO}
    if set(codigos.values()) != set(REGIAO.values()):
        raise ValueError("Dicionário de municípios da Receita incompleto para a região.")
    return codigos


# Os limites dos prefixos são fixos e independem da quantidade de resultados.
# A faixa 40–69 concentra a maior parte dos cadastros desta região.
def arquivo_registro(cnpj):
    prefixo = cnpj[:2].lower()
    if "40" <= prefixo <= "69" and prefixo.isdecimal():
        digito = cnpj[2].lower()
        grupo = "0368"[bisect_right("368", digito)]
        return cnpj[:3].lower(), f"registros/{prefixo}-{grupo}.jsonl"
    return prefixo, f"registros/{prefixo}.jsonl"


def arquivo_palavra(termo):
    prefixo = termo[:2].lower()
    segunda = prefixo[1:]
    grupo = next((limite for limite in ("d", "i", "n", "r") if segunda <= limite), "z")
    return prefixo, f"palavras/{prefixo[0]}-{grupo}.jsonl"


def base36(numero):
    alfabeto = "0123456789abcdefghijklmnopqrstuvwxyz"
    digitos = []
    while numero:
        numero, resto = divmod(numero, 36)
        digitos.append(alfabeto[resto])
    return "".join(reversed(digitos)) or "0"


def linha_palavra(termo, cnpjs, literais):
    anterior = 0
    referencias = []
    for cnpj in cnpjs:
        if cnpj.isdecimal() and cnpj[:12] not in literais:
            numero = int(cnpj[:12])
            referencias.append(base36(numero - anterior))
            anterior = numero
        else:
            referencias.append("!" + cnpj)
    return [termo, " ".join(referencias)]


def linhas_palavra(termo, cnpjs, literais):
    # Identidade estável (CNPJ) e deltas locais: a inserção de um resultado só
    # altera sua palavra e os deltas vizinhos. Reiniciar por prefixo para termos
    # muito comuns limita a extensão de uma linha alterada em um diff.
    if len(cnpjs) <= 256:
        yield linha_palavra(termo, cnpjs, literais)
        return
    largura = 3 if len(cnpjs) > 8192 else 1
    for _, grupo in groupby(cnpjs, key=lambda cnpj: cnpj[:largura]):
        yield linha_palavra(termo, grupo, literais)


def gravar_linhas(saida, arquivo, linhas):
    # JSON Lines UTF-8, uma linha por registro e LF final, sem datas embutidas.
    with (saida / arquivo).open("wb") as destino:
        for linha in linhas:
            destino.write(json_bytes(linha) + b"\n")
        tamanho = destino.tell()
    if tamanho > LIMITE:
        raise ValueError(f"Arquivo excede o limite de 10 MB: {arquivo}")
    return tamanho


def indice_regional(estabelecimentos, empresas, saida):
    (saida / "registros").mkdir()
    (saida / "palavras").mkdir()
    registros = {}
    palavras = {}
    arquivos = {}
    termos = defaultdict(list)
    ordenados = sorted(estabelecimentos)
    # A referência curta aponta para o CNPJ básico + ordem. O registro contém
    # os dois DVs originais. Em caso de ambiguidade, publicar o CNPJ integral.
    literais = {a[:12] for a, b in pairwise(ordenados) if a[:12] == b[:12]}
    for arquivo, grupo in groupby(ordenados, key=lambda cnpj: arquivo_registro(cnpj)[1]):
        linhas = []
        for cnpj in grupo:
            prefixo, _ = arquivo_registro(cnpj)
            registros[prefixo] = arquivo
            linha = estabelecimentos[cnpj]
            linha[1] = empresas[cnpj[:8]]
            linhas.append(linha)
            for termo in set(normalizar(linha[1] + " " + linha[2]).split()):
                termos[termo].append(cnpj)
        arquivos[arquivo] = gravar_linhas(saida, arquivo, linhas)
    def linhas_do_indice(grupo):
        for termo in grupo:
            prefixo, arquivo = arquivo_palavra(termo)
            palavras[prefixo] = arquivo
            yield from linhas_palavra(termo, termos[termo], literais)

    for arquivo, grupo in groupby(sorted(termos), key=lambda termo: arquivo_palavra(termo)[1]):
        arquivos[arquivo] = gravar_linhas(saida, arquivo, linhas_do_indice(grupo))
    return registros, palavras, arquivos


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
        codigos = codigos_regionais(municipios.items())
        estabelecimentos = {}
        prioritarios = {}
        for i in range(10):
            for row in linhas(pasta, tmp, f"Estabelecimentos{i}.zip", len(EST)):
                if row[5] != "02":
                    continue
                cnpj = "".join(row[:3])
                if row[19] == "SC" and row[20] in codigos:
                    estabelecimentos[cnpj] = [
                        cnpj, "", nome_publico(row[4]), row[17], codigos[row[20]], row[3],
                        row[11], row[18], " ".join(x for x in (row[13], row[14]) if x), row[15],
                    ]
                if prioritario(cnpj, ids):
                    prioritarios[cnpj] = dict(zip(EST, row))
        if not estabelecimentos:
            raise ValueError("Nenhum estabelecimento ativo da região foi encontrado.")
        bases = {c[:8] for c in estabelecimentos}
        bases_cadastro = bases | {c[:8] for c in prioritarios}
        empresas = {}
        for i in range(10):
            for row in linhas(pasta, tmp, f"Empresas{i}.zip", len(EMP)):
                if row[0] in bases_cadastro:
                    empresas[row[0]] = nome_publico(row[1])
        if bases_cadastro - empresas.keys():
            raise ValueError("Há estabelecimentos sem empresa correspondente no mês selecionado.")

        total_socios = sum(
            row[0] in bases
            for i in range(10)
            for row in linhas(pasta, tmp, f"Socios{i}.zip", len(SOC))
        )
        saida = tmp / "nova"
        saida.mkdir()

        registros, palavras, arquivos = indice_regional(estabelecimentos, empresas, saida)
        if prioridade:
            cadastro = {}
            for cnpj, registro in sorted(prioritarios.items()):
                registro["rs"] = empresas[registro["b"]]
                registro["nf"] = nome_publico(registro["nf"])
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
            "formato": 3, "url_fonte": FONTE, "situacao": "02",
            "municipios": dict(sorted(Counter(linha[4] for linha in estabelecimentos.values()).items())),
            "campos": ["cnpj", "razao_social", "nome_fantasia", "bairro", "ibge",
                       "matriz_filial", "cnae", "cep", "logradouro", "numero"],
            "registros": registros, "palavras": palavras,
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
        dados_indice = (json.dumps(indice, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        (saida / "indice.json").write_bytes(dados_indice)
        arquivos["indice.json"] = len(dados_indice)
        if sum(arquivos.values()) >= 60_000_000:
            raise ValueError("Índice regional ultrapassa a meta de 60 MB.")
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
    args = parser.parse_args()
    try:
        gerar(args.fonte.rstrip("/") + "/", args.destino)
    except (OSError, ValueError) as erro:
        print(f"ERRO: {erro}", file=sys.stderr)
        sys.exit(1)
