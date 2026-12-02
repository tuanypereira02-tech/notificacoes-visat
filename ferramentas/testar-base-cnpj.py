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
from xml.etree import ElementTree
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location("gerador", Path(__file__).with_name("gerar-base-cnpj.py"))
gerador = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gerador)


def zip_csv(registros):
    csv_buffer = io.StringIO()
    csv.writer(csv_buffer, delimiter=";", quoting=csv.QUOTE_ALL).writerows(registros)
    zip_buffer = io.BytesIO()
    with ZipFile(zip_buffer, "w") as arquivo:
        arquivo.writestr("dados.csv", csv_buffer.getvalue().encode("latin-1"))
    return zip_buffer.getvalue()


def estabelecimento(raiz, dv, fantasia, situacao="02", municipio="1234"):
    return [raiz, "0001", dv, "1", fantasia, situacao, "", "", "", "", "20260101",
            "3811400", "", "RUA", "DAS FLORES", "25", "SALA 2", "CENTRO", "88010000",
            "SC", municipio, "48", "33334444", "", "", "", "", "contato@example.invalid", "", ""]


class WebDavTest(unittest.TestCase):
    def test_competencia_completa_em_pasta_aninhada(self):
        raiz = "/public.php/dav/files/compartilhamento/"
        pasta = raiz + "Dados%20Abertos/CNPJ/"
        completa = pasta + "2026-10/"
        incompleta = pasta + "2026-11/"
        arquivos = {nome: zip_csv([]) for nome in gerador.OBRIGATORIOS}
        arquivos.update({
            "Municipios.zip": zip_csv([("1234", "FLORIANÓPOLIS"), ("5678", "OUTRO")]),
            "Cnaes.zip": zip_csv([("3811400", "Coleta de resíduos não perigosos")]),
            "Naturezas.zip": zip_csv([("2135", "Empresário Individual")]),
            "Qualificacoes.zip": zip_csv([("49", "Sócio-Administrador")]),
            "Estabelecimentos0.zip": zip_csv([
                estabelecimento("99123456", "06", "COMCAP TESTE"),
                estabelecimento("AB234567", "01", "BRIKS TESTE"),
                estabelecimento("99345678", "42", "INATIVA", situacao="08"),
                estabelecimento("99456789", "33", "OUTRO MUNICÍPIO", municipio="5678"),
            ]),
            "Empresas0.zip": zip_csv([
                ("99123456", "COMPANHIA SINTÉTICA", "2135", "49", "900,00", "01", ""),
                ("AB234567", "CONSTRUÇÃO EXEMPLO", "2135", "49", "1000,00", "01", ""),
            ]),
            "Socios0.zip": zip_csv([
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
                self.responder(207, ElementTree.tostring(xml))

            def do_GET(self):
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
                self.assertEqual(indice["nomes"], {"b": ["b.json"], "c": ["c.json"]})
                comcap = json.loads((destino / "c.json").read_bytes())["99123456000106"]
                self.assertEqual((comcap["rs"], comcap["nf"], comcap["nj"], comcap["em"]),
                                 ("COMPANHIA SINTÉTICA", "COMCAP TESTE", "2135", "contato@example.invalid"))
                alfanumericos = json.loads((destino / "cnpj/AB.json").read_bytes())
                self.assertIn("AB234567000101", alfanumericos)
                socios = json.loads((destino / "socios/99.json").read_bytes())
                self.assertEqual(socios["99123456"][0]["id"], "***123456**")
                self.assertEqual(set(socios), {"99123456"})
                self.assertTrue(all((destino / nome).stat().st_size < gerador.LIMITE for nome in indice["arquivos"]))
            finally:
                server.shutdown()
                worker.join()


if __name__ == "__main__":
    unittest.main(verbosity=2)
