#!/usr/bin/env python3
"""Valida a geração com um compartilhamento WebDAV sintético local."""
import csv
import importlib.util
import io
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch
from xml.etree import ElementTree
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location("gerador", Path(__file__).with_name("gerar-base-cnpj.py"))
gerador = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gerador)
spec_paralelo = importlib.util.spec_from_file_location("acelerador", Path(__file__).with_name("acelerar-base-cnpj.py"))
acelerador = importlib.util.module_from_spec(spec_paralelo)
spec_paralelo.loader.exec_module(acelerador)


def zip_csv(registros):
    csv_buffer = io.StringIO()
    csv.writer(csv_buffer, delimiter=";", quoting=csv.QUOTE_ALL).writerows(registros)
    zip_buffer = io.BytesIO()
    with ZipFile(zip_buffer, "w") as arquivo:
        arquivo.writestr("dados.csv", csv_buffer.getvalue().encode("latin-1"))
    return zip_buffer.getvalue()


def estabelecimento(raiz, dv, fantasia, situacao="02", municipio="1234", uf="SC"):
    return [raiz, "0001", dv, "1", fantasia, situacao, "", "", "", "", "20260101",
            "3811400", "", "RUA", "DAS FLORES", "25", "SALA 2", "CENTRO", "88010000",
            uf, municipio, "48", "33334444", "", "", "", "", "contato@example.invalid", "", ""]


class WebDavTest(unittest.TestCase):
    def test_postings_cnpj_numerico_e_literal_na_mesma_linha(self):
        cnpjs = ["00123456000101", "00123458000138", "00123458000139", "AB234567000101"]
        termo, referencias = gerador.linha_palavra("EMPRESA", cnpjs, {"001234580001"})
        numero, primeiro, segundo, alfanumerico = referencias.split()
        self.assertEqual(termo, "EMPRESA")
        self.assertEqual(str(int(numero, 36)).zfill(12), "001234560001")
        self.assertEqual([primeiro, segundo, alfanumerico], ["!" + c for c in cnpjs[1:]])

    def test_insercao_antes_de_outros_cnpjs_preserva_blocos_independentes(self):
        def linha(cnpj, razao):
            return [cnpj, razao, "", "", "4217253", "1", "", "", "", ""]

        existentes = {"40110000000100": linha("40110000000100", "COLETA"),
                      "99800000000100": linha("99800000000100", "RESTAURANTE")}
        novas = {"00001000000100": linha("00001000000100", "ANGULO"), **existentes}
        with TemporaryDirectory() as temporario:
            antes = Path(temporario) / "antes"
            depois = Path(temporario) / "depois"
            for destino, dados in ((antes, existentes), (depois, novas)):
                destino.mkdir()
                empresas = {c[:8]: row[1] for c, row in dados.items()}
                gerador.indice_regional(dados, empresas, destino)
            for arquivo in antes.glob("*/*.jsonl"):
                atualizado = depois / arquivo.relative_to(antes)
                self.assertEqual(arquivo.read_bytes(), atualizado.read_bytes())

    def test_competencia_completa_em_pasta_aninhada(self):
        raiz = "/public.php/dav/files/compartilhamento/"
        pasta = raiz + "Dados%20Abertos/CNPJ/"
        completa = pasta + "2026-10/"
        incompleta = pasta + "2026-11/"
        arquivos = {nome: zip_csv([]) for nome in gerador.OBRIGATORIOS}
        arquivos.update({
            "Municipios.zip": zip_csv([
                ("1234", "FLORIANÓPOLIS"), ("5678", "OUTRO"), ("1235", "PALHOÇA"),
                ("1236", "SÃO JOSÉ"), ("1237", "BIGUAÇU"), ("1238", "SANTO AMARO DA IMPERATRIZ"),
                ("1239", "GOVERNADOR CELSO RAMOS"), ("1240", "ANTÔNIO CARLOS"),
                ("1241", "ÁGUAS MORNAS"), ("1242", "SÃO PEDRO DE ALCÂNTARA"),
                ("1243", "ANTÔNIO CARLOS"),
            ]),
            "Cnaes.zip": zip_csv([("3811400", "Coleta de resíduos não perigosos")]),
            "Naturezas.zip": zip_csv([("2135", "Empresário Individual")]),
            "Qualificacoes.zip": zip_csv([("49", "Sócio-Administrador")]),
            "Estabelecimentos0.zip": zip_csv([
                estabelecimento("99123456", "06", "COMCAP TESTE"),
                estabelecimento("AB234567", "01", "BRIKS TESTE 000.000.000-00", municipio="1242"),
                estabelecimento("99234567", "02", "HOMÔNIMO MINEIRO", municipio="1243", uf="MG"),
                estabelecimento("99345678", "42", "INATIVA", situacao="08"),
                estabelecimento("99456789", "33", "OUTRO MUNICÍPIO", municipio="5678"),
            ]),
            "Empresas6.zip": zip_csv([
                ("99123456", "COMPANHIA SINTÉTICA", "2135", "49", "900,00", "01", ""),
                ("AB234567", "CONSTRUÇÃO EXEMPLO", "2135", "49", "1000,00", "01", ""),
            ]),
            "Socios9.zip": zip_csv([
                ("99123456", "2", "SÓCIO SINTÉTICO", "***123456**", "49", "20260101", "",
                 "***000000**", "REPRESENTANTE FICTÍCIO", "49", "4"),
                ("99456789", "2", "FORA DO MUNICÍPIO", "", "", "", "", "", "", "", ""),
            ]),
        })
        listagens = {
            raiz: [raiz + "Dados%20Abertos/"],
            raiz + "Dados%20Abertos/": [pasta],
            pasta: [incompleta, completa],
            incompleta: [incompleta + "Municipios.zip"],
            completa: [completa + nome for nome in arquivos],
        }
        acessos = []

        class DAV(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def responder(self, status, conteudo):
                self.send_response(status)
                self.send_header("Content-Length", str(len(conteudo)))
                self.end_headers()
                self.wfile.write(conteudo)

            def do_PROPFIND(self):
                if self.headers.get("Depth") != "1" or self.path not in listagens:
                    self.send_error(400)
                    return
                acessos.append(self.path)
                xml = ElementTree.Element("{DAV:}multistatus")
                for href in [self.path, *listagens[self.path]]:
                    item = ElementTree.SubElement(xml, "{DAV:}response")
                    ElementTree.SubElement(item, "{DAV:}href").text = href
                    propstat = ElementTree.SubElement(item, "{DAV:}propstat")
                    prop = ElementTree.SubElement(propstat, "{DAV:}prop")
                    tipo = ElementTree.SubElement(prop, "{DAV:}resourcetype")
                    if href.endswith("/"):
                        ElementTree.SubElement(tipo, "{DAV:}collection")
                    elif (nome := href.rsplit("/", 1)[-1]) in arquivos:
                        ElementTree.SubElement(prop, "{DAV:}getcontentlength").text = str(len(arquivos[nome]))
                self.responder(207, ElementTree.tostring(xml))

            def do_GET(self):
                if self.path == "/espelho/":
                    self.responder(200, b'<a href="2026-10-16/">Outubro</a><a href="2026-11-16/">Novembro</a>')
                    return
                prefixo = "/espelho/2026-10-16/"
                if self.path.startswith(prefixo) and (nome := self.path.removeprefix(prefixo)) in arquivos:
                    acessos.append(self.path)
                    dado = arquivos[nome]
                    self.responder(200, dado + (b"x" if nome == "Socios9.zip" else b""))
                    return
                if self.path.startswith(completa) and (nome := self.path.removeprefix(completa)) in arquivos:
                    self.responder(200, arquivos[nome])
                else:
                    self.send_error(404)

        with ThreadingHTTPServer(("127.0.0.1", 0), DAV) as server, TemporaryDirectory() as tmp:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                destino = Path(tmp) / "cnpj"
                gerador.gerar(f"http://127.0.0.1:{server.server_port}{raiz}", destino)
                indice = json.loads((destino / "indice.json").read_bytes())
                self.assertEqual(indice["referencia"], "2026-10")
                self.assertLess(acessos.index(incompleta), acessos.index(completa))
                self.assertEqual((indice["total_empresas"], indice["total_estabelecimentos"], indice["total_socios"]),
                                 (2, 2, 1))
                self.assertEqual(indice["formato"], 3)
                self.assertEqual(indice["municipios"], {"4205407": 1, "4217253": 1})
                self.assertEqual(set(indice["registros"]), {"99", "ab"})

                def bloco(nome):
                    return [json.loads(linha) for linha in (destino / nome).read_bytes().splitlines()]

                self.assertEqual(bloco(indice["registros"]["99"]), [[
                    "99123456000106", "COMPANHIA SINTÉTICA", "COMCAP TESTE", "CENTRO",
                    "4205407", "1", "3811400", "88010000", "RUA DAS FLORES", "25",
                ]])
                self.assertEqual(bloco(indice["registros"]["ab"])[0][:3],
                                 ["AB234567000101", "CONSTRUÇÃO EXEMPLO", "BRIKS TESTE"])
                palavras_si = dict(bloco(indice["palavras"]["si"]))
                self.assertEqual(int(palavras_si["SINTETICA"], 36), 991234560001)
                palavras_te = dict(bloco(indice["palavras"]["te"]))
                numero, literal = palavras_te["TESTE"].split()
                self.assertEqual((int(numero, 36), literal), (991234560001, "!AB234567000101"))
                self.assertNotIn("00", indice["palavras"])
                self.assertFalse((destino / "cnpj").exists())
                self.assertFalse((destino / "socios").exists())
                self.assertTrue(all((destino / nome).stat().st_size < gerador.LIMITE for nome in indice["arquivos"]))
                host = f"http://127.0.0.1:{server.server_port}"
                plano = acelerador.planejar(host + raiz, host + "/espelho/")
                self.assertEqual(plano["espelho"], host + "/espelho/2026-10-16/")
                fontes_usadas = []

                def transferir(url, local, tamanho):
                    fontes_usadas.append(url)
                    gerador.baixar(url, local)
                    self.assertEqual(local.stat().st_size, tamanho)

                partes = Path(tmp) / "partes"
                with patch.object(acelerador, "transferir", transferir):
                    for i in range(10):
                        resultado = Path(tmp) / f"estabelecimentos-{i}"
                        acelerador.estabelecimentos(plano, i, resultado)
                        partes.mkdir(exist_ok=True)
                        for arquivo in resultado.iterdir():
                            arquivo.rename(partes / arquivo.name)
                    for i in range(10):
                        acelerador.complementos(plano, i, partes, partes)
                self.assertIn(host + completa + "Socios9.zip", fontes_usadas)
                self.assertIn(host + "/espelho/2026-10-16/Estabelecimentos0.zip", fontes_usadas)
                paralelo = Path(tmp) / "paralelo"
                acelerador.gerador.gerar(None, paralelo, partes={"referencia": "2026-10", "diretorio": partes})
                for nome in indice["arquivos"]:
                    if nome != "indice.json":
                        self.assertEqual((destino / nome).read_bytes(), (paralelo / nome).read_bytes())

            finally:
                server.shutdown()
                worker.join()


if __name__ == "__main__":
    unittest.main(verbosity=2)
