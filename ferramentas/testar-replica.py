#!/usr/bin/env python3
"""Regressões locais: cópia íntegra, isolamento do fluxo oficial, PDF e configuração do protocolo."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("preparar_replica", ROOT / "ferramentas/preparar-replica.py")
replica = importlib.util.module_from_spec(spec)
spec.loader.exec_module(replica)


class ReplicaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = {name: (ROOT / "site-visat" / name).read_bytes() for name in replica.FILES}
        cls.bundle = replica.prepare_bundle(ROOT)

    @classmethod
    def tearDownClass(cls):
        after = {name: (ROOT / "site-visat" / name).read_bytes() for name in replica.FILES}
        if cls.before != after:
            raise AssertionError("As fontes oficiais foram alteradas durante o teste.")

    def test_manifesto_e_urls_identificam_os_arquivos_finais(self):
        manifesto = json.loads(self.bundle["manifesto-replica.json"])
        self.assertEqual(manifesto["arquivos_sha256"], {
            nome: replica.sha(dados) for nome, dados in self.bundle.items()
            if nome != "manifesto-replica.json"
        })
        html = self.bundle["consulta-sites.html"].decode()
        for recurso in ("assets/estilos-ficha.css", "js/teste/inicio-ficha.js"):
            self.assertIn(f'{recurso}?v={replica.sha(self.bundle[recurso])[:12]}"', html)
        self.assertTrue(self.bundle["assets/estilos-ficha.css"].rstrip().endswith(
            self.bundle[replica.CSS_FINAL].rstrip()))

    def test_sem_exportacao_da_ficha(self):
        js = self.bundle["js/teste/formulario-acidente.js"] + self.bundle["js/envio-ficha.js"] + self.bundle["js/teste/protocolo-replica.js"]
        for recurso in (b"createObjectURL", b".download =", b"window.print(", b"VisatEnvio.baixar"):
            self.assertNotIn(recurso, js)
        for nome in ("consulta-sites.html", "formularios-inline-teste.html"):
            self.assertNotIn(b'id="btnImprimir"', self.bundle[nome])
        self.assertIn(b'VisatPdfProtocolo.gerar', js)

    def test_local_dependencies_and_no_delivery_code(self):
        replica.validate_bundle(self.bundle)
        module = self.bundle["js/envio-ficha.js"].decode()
        self.assertNotIn("fetch(", module)
        self.assertNotIn("async function enviar", module)
        self.assertNotIn(".onsubmit", module)
        self.assertNotIn("mailto:", self.bundle["formularios-inline-teste.html"].decode())
        self.assertNotIn("sites.google.com/view/visat-sms-pmf", self.bundle["assets/portal-search.js"].decode())
        self.assertIn('../conteudo/index.html', self.bundle["consulta-sites.html"].decode())
        self.assertEqual(self.bundle["data/empresas-visat.json"], self.before["data/empresas-visat.json"])

    def test_missing_dependency_is_rejected(self):
        broken = dict(self.bundle)
        del broken["js/teste/inicio-ficha.js"]
        with self.assertRaisesRegex(replica.ReplicaError, "Recurso local ausente"):
            replica.validate_bundle(broken)

    def test_delivery_endpoint_is_rejected(self):
        broken = dict(self.bundle)
        broken["js/envio-ficha.js"] += b"\nconst ENVIO_CHAVE = 'nao-publicar';"
        with self.assertRaisesRegex(replica.ReplicaError, "proibido"):
            replica.validate_bundle(broken)

    def test_protocol_allows_only_the_configured_deployment(self):
        sources = dict(self.before)
        url = "https://script.google.com/macros/s/IMPLANTACAO_FICTICIA/exec"
        sources[replica.CONFIG_PROTOCOLO] = json.dumps({"exec": url}).encode()
        with patch.object(replica, "read_sources", return_value=sources):
            bundle = replica.prepare_bundle(ROOT)
        html = bundle["consulta-sites.html"].decode()
        self.assertIn("connect-src 'self' " + url + " https://script.googleusercontent.com ", html)
        self.assertIn('data-envio-protocolo="' + url + '"', html)
        self.assertNotIn(url.encode(), bundle["js/envio-ficha.js"])
        self.assertNotIn("data-envio-protocolo=", self.before["consulta-sites.html"].decode())
        bundle["consulta-sites.html"] += b"<!-- https://script.google.com/macros/s/OUTRO/exec -->"
        with self.assertRaisesRegex(replica.ReplicaError, "proibido"):
            replica.validate_bundle(bundle)
        for invalido in ("http://example.invalid", url + "?destino=outro", url.replace("/exec", "/dev")):
            with self.subTest(url=invalido), self.assertRaises(replica.ReplicaError):
                replica.endpoint_protocolo(json.dumps({"exec": invalido}).encode())

    def test_observacoes_usam_apenas_o_script_e_o_servico_da_replica(self):
        html = self.bundle["consulta-sites.html"]
        marcador = f'<script data-so-replica-src="{replica.OBSERVACOES_SCRIPT}"></script>'.encode()
        self.assertIn(marcador, html)
        self.assertIn(replica.OBSERVACOES_EXEC.encode(), html)
        self.assertNotIn(marcador, self.before["consulta-sites.html"])
        self.assertNotIn(replica.OBSERVACOES_EXEC.encode(), self.before["consulta-sites.html"])

        adulteracoes = (
            html.replace(marcador, marcador.replace(b"data-so-replica-src", b"src")),
            html.replace(marcador, b'<script data-so-replica-src="../assets/outro.js"></script>'),
            html.replace(b"connect-src 'self' ", b"connect-src 'self' https://script.google.com "),
        )
        for adulterado in adulteracoes:
            with self.assertRaises(replica.ReplicaError):
                replica.validate_bundle({**self.bundle, "consulta-sites.html": adulterado})

    def test_company_cpf_is_rejected_without_revealing_it(self):
        row = ["", "EMPRESA 00000000000", "", ""] + [""] * 10
        with self.assertRaises(replica.ReplicaError) as error:
            replica.validate_company_data(json.dumps([row]).encode())
        self.assertNotIn("00000000000", str(error.exception))

    def test_install_check_and_failed_install_rollback(self):
        with tempfile.TemporaryDirectory() as temporary:
            destination = Path(temporary) / "fichas"
            replica.install_bundle(destination, self.bundle)
            replica.check_directory(destination, self.bundle)
            (destination / "preservar.txt").write_text("cópia anterior")
            original_rename = Path.rename

            def fail_staging(path, target):
                if path.name.startswith(".fichas-stage-"):
                    raise OSError("falha de instalação simulada")
                return original_rename(path, target)

            with patch.object(Path, "rename", fail_staging):
                with self.assertRaisesRegex(OSError, "simulada"):
                    replica.install_bundle(destination, self.bundle)
            self.assertEqual((destination / "preservar.txt").read_text(), "cópia anterior")
            with self.assertRaisesRegex(replica.ReplicaError, "divergente"):
                replica.check_directory(destination, self.bundle)

    def test_invalid_source_does_not_touch_existing_output(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            destination = root / "portal" / "fichas"
            destination.mkdir(parents=True)
            marker = destination / "preservar.txt"
            marker.write_text("manter")
            with self.assertRaisesRegex(replica.ReplicaError, "Fonte obrigatória"):
                bundle = replica.prepare_bundle(root)
                replica.install_bundle(destination, bundle)
            self.assertEqual(marker.read_text(), "manter")

    @unittest.skipUnless(shutil.which("node"), "Node.js necessário para verificar execução do módulo local")
    def test_bootstrap_pdf_and_no_email_in_node(self):
        with tempfile.TemporaryDirectory() as temporary:
            destination = Path(temporary) / "fichas"
            replica.install_bundle(destination, self.bundle)
            script = r"""
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const root = process.argv[1];
const bootstrap = fs.readFileSync(path.join(root, 'assets/replica-fichas.js'), 'utf8');
for (const query of ['', '?homologacao=0&escopo=outro&agravo=1-a', '?homologacao=1&escopo=visat']) {
  const location = {href:'https://replica.example/portal/fichas/consulta-sites.html'+query,
    replace(url) { this.href = url; }};
  const window = {location, history:{replaceState(state,title,url){location.href=url;}}};
  vm.runInNewContext(bootstrap, {window,URL});
  const result = new URL(location.href);
  assert.equal(result.searchParams.get('homologacao'),'1');
  assert.equal(result.searchParams.get('escopo'),'visat');
  if(query.includes('agravo')) assert.equal(result.searchParams.get('agravo'),'1-a');
  assert.equal(window.VISAT_REPLICA_SEM_ENVIO,true);
}
{
  let redirects = 0;
  const location = {href:'https://replica.example/portal/fichas/consulta-sites.html?homologacao=0',
    replace(url){redirects++;this.href=url;}};
  const window = {location,history:{replaceState(){throw new Error('histórico bloqueado');}}};
  vm.runInNewContext(bootstrap,{window,URL});
  vm.runInNewContext(bootstrap,{window,URL});
  assert.equal(redirects,1,'O fallback não pode entrar em loop de redirecionamento');
}
const posit = 'https://01a21622-b3d6-40e8-d434-347e3a615066.share.connect.posit.cloud';
const pathFicha = '/fichas/consulta-sites.html';
for (const [href, ativo] of [
  [posit + pathFicha, true], [posit + pathFicha + '?modo=oficial', false],
  [posit + pathFicha + '?modo=outro&modo=oficial', false], [posit + '/conteudo/contatos.html', false],
  ['https://tuanypereira02-tech.github.io/notificacoes-visat/portal' + pathFicha, false]
]) {
  const window = {location:{href}, history:{replaceState(){}}};
  const document = {documentElement:{dataset:{}}};
  vm.runInNewContext(bootstrap, {window,document,URL});
  assert.equal(document.documentElement.dataset.envioProtocolo === 'replica', ativo);
}
const oficial = 'https://tuanypereira02-tech.github.io/notificacoes-visat/portal' + pathFicha;
for (const [href, ativo] of [[oficial + '?modo=oficial', true], [oficial, false],
     [posit + pathFicha + '?modo=oficial', false], [oficial.replace('github.io','example.org') + '?modo=oficial', false]]) {
  const window = {location:{href}, history:{replaceState(){}}};
  const document = {documentElement:{dataset:{}}};
  vm.runInNewContext(bootstrap, {window,document,URL});
  assert.equal(document.documentElement.dataset.envioProtocolo === 'oficial', ativo);
}
(async()=>{
  let networkCalls = 0, sent = false;
  const window = {
    fetch(){networkCalls++;throw new Error('A réplica tentou enviar dados');},
    XMLHttpRequest(){networkCalls++;throw new Error('A réplica tentou enviar dados');}
  };
  window.window = window;
  vm.createContext(window);
  vm.runInContext(fs.readFileSync(path.join(root,'js/vendor/pdf-lib.min.js'),'utf8'), window);
  vm.runInContext(fs.readFileSync(path.join(root,'js/envio-ficha.js'),'utf8'), window);
  const status = {hidden:true};
  const response = window.VisatEnvio.abrirJanela({retorno:status,aoEnviar(){sent=true;}});
  assert.equal(response,false); assert.equal(networkCalls,0); assert.equal(sent,false);
  assert.equal(status.hidden,false); assert.match(status.textContent,/não envia/);
  const area = {dataset:{},querySelector(selector){
    return selector==='.pf-title'?{textContent:'Ficha fictícia de teste'}:null;
  },querySelectorAll(){return []}};
  const bytes = await window.VisatEnvio.gerarPdf(area,'rodapé que não afirma homologação');
  assert(bytes.length>100); assert.equal(networkCalls,0);
  const pdf = await window.PDFLib.PDFDocument.load(bytes);
  assert.match(pdf.getTitle(),/^HOMOLOGAÇÃO/); assert(pdf.getPageCount()>0);
  window.VisatProtocolo = {};
  const gerarReplica = () => window.VisatEnvio.gerarPdf(area,'homologação');
  const primeiro = Buffer.from(await gerarReplica());
  await new Promise(resolve=>setTimeout(resolve,1100));
  const mesmo = Buffer.from(await gerarReplica());
  assert(primeiro.equals(mesmo),'Corrigir sem modificar e retornar à revisão deve conservar o hash');
  // Executar também o mesmo gerador usado no anexo institucional, com fontes locais e sem rede.
  global.window = {
    PDFLib:require(path.join(root,'js/vendor/pdf-lib.min.js')),
    fontkit:require(path.join(root,'js/vendor/fontkit-1.1.1.min.js'))
  };
  require(path.join(root,'js/teste/pdf-protocolo.js'));
  global.fetch = async recurso => {
    assert.match(recurso,/^assets\/fontes\/OpenSans-(Regular|Bold)\.ttf$/);
    const bytes = fs.readFileSync(path.join(root,recurso));
    return {ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
  };
  const campo = (nome,valor) => ({dataset:{},querySelector:s=>({textContent:s==='h4'?nome:valor})});
  const bloco = {querySelector:()=>({textContent:'Empresa ou empregador'}),querySelectorAll:()=>[
    campo('Empresa ou empregador','Unidade municipal com nome extenso para preencher a largura da folha'),
    campo('Descrição','Texto para teste de paginação. '.repeat(600)+'Fim.')]};
  const areaAnexo = {querySelector:()=>({textContent:'03/12/2026'}),querySelectorAll:()=>[bloco]};
  const anexo = () => global.window.VisatPdfProtocolo.gerar(areaAnexo,'LER/DORT','Z57.9');
  const primeiraVia = await anexo();
  await new Promise(resolve=>setTimeout(resolve,1100));
  assert(Buffer.from(primeiraVia).equals(Buffer.from(await anexo())));
  const documento = await global.window.PDFLib.PDFDocument.load(primeiraVia);
  assert.equal(documento.getTitle(),'NOTIFICAÇÃO INDIVIDUAL – LER/DORT (CID-10 Z57.9)');
  assert(documento.getPageCount()>1);
  console.log('OK: modelos de PDF, paginação, hash no reenvio e isolamento do envio oficial.');
})().catch(error=>{console.error(error);process.exit(1);});
"""
            result = subprocess.run(["node", "-e", script, str(destination)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
