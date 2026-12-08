#!/usr/bin/env python3
"""Testes da cópia gerada das fichas (Ficha Digital v2). Uso: python3 ferramentas/testar-replica.py"""
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("preparar_replica", ROOT / "ferramentas" / "preparar-replica.py")
replica = importlib.util.module_from_spec(spec)
spec.loader.exec_module(replica)


class ReplicaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.saida = replica.montar(replica.ler_fontes())

    def test_entrada_conserva_endereco_do_sites(self):
        self.assertIn("consulta-sites.html", self.saida)
        self.assertNotIn("como-notificar.html", self.saida)

    def test_ficha_tem_link_como_notificar_no_menu(self):
        ficha = self.saida["ficha.html"]
        self.assertIn(b'href="../conteudo/como-notificar.html" aria-current="page"', ficha)
        self.assertNotIn("← Como notificar".encode(), ficha)

    def test_dados_locais(self):
        self.assertIn(b'dados: "data"', self.saida["config.js"])
        for nome in replica.DADOS:
            self.assertIn(f"data/{nome}", self.saida)

    def test_envio_restrito_ao_endereco_oficial(self):
        motor = self.saida["motor.js"]
        self.assertIn(b'params.get("modo") === "oficial"', motor)
        self.assertIn(b'share.connect.posit.cloud', motor)
        self.assertIn(b'CFG.urlEnvio = ""', motor)

    def test_paginas_sem_indexacao(self):
        for nome in ("consulta-sites.html", "ficha.html"):
            self.assertIn(b"noindex", self.saida[nome])

    def test_copia_em_disco_igual_a_fonte(self):
        atuais = replica.existentes()
        self.assertEqual(sorted(atuais), sorted(self.saida))
        for nome, dados in self.saida.items():
            self.assertEqual(atuais[nome].read_bytes(), dados, nome)


if __name__ == "__main__":
    unittest.main(verbosity=2)
