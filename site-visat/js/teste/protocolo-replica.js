/* Incluído exclusivamente no pacote gerado para a réplica. */
(() => {
  'use strict';
  const modo = document.documentElement.dataset.envioProtocolo;
  const script = document.currentScript;
  if (!['replica', 'oficial'].includes(modo) || !script?.hasAttribute('data-envio-protocolo')) return;

  const endpoint = script.dataset.envioProtocolo;
  // Faixa "Rascunho para testes" retirada (05/12/2026).
  if (modo === 'oficial') document.title = 'Notificação individual | VISAT';

  function base64(bytes) {
    const partes = [];
    for (let i = 0; i < bytes.length; i += 8192) {
      partes.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    }
    return btoa(partes.join(''));
  }

  function abrir({ raiz, areaPdf, tipo, cid, unidade, cnes, dataNotificacao, ibgeResidencia, residenciaExterior, concluir, voltar }) {
    if (document.querySelector('.protocolo-revisao[open]')) return;
    const dialogo = document.createElement('dialog');
    dialogo.className = 'protocolo-revisao';
    dialogo.setAttribute('aria-labelledby', 'protocolo-titulo');
    dialogo.innerHTML = `
      <form novalidate autocomplete="off">
        <h2 id="protocolo-titulo" tabindex="-1">Revisar notificação</h2>
        <p class="protocolo-tipo"></p>
        <section class="protocolo-respostas" aria-label="Dados da ficha para conferência"></section>
        <p>A ficha completa em PDF será enviada à VISAT (saudetrab.sms.pmf@gmail.com).</p>
        <fieldset><legend>Recebimento do protocolo</legend>
          <label>E-mail do profissional ou da unidade notificadora<input name="email" required maxlength="254" type="email" autocomplete="off" spellcheck="false"></label>
          <label>Repita o e-mail<input name="email2" required maxlength="254" type="email" autocomplete="off" spellcheck="false"></label>
        </fieldset>
        <p class="protocolo-lgpd">Os dados desta ficha são enviados somente à VISAT/SMS Florianópolis, para fins de vigilância em saúde (notificação compulsória – Lei nº 6.259/1975 e LGPD, art. 7º, II, e art. 11, II, b). O endereço informado recebe um comprovante por e-mail com o número do protocolo, sem a ficha em anexo.</p>
        <p class="protocolo-estado" role="status" aria-live="polite"></p>
        <div class="protocolo-acoes"><button type="button" class="protocolo-secundario">Corrigir</button>
        <button type="submit">Confirmar envio</button></div>
      </form>`;
    const form = dialogo.querySelector('form');
    if (modo === 'oficial') {
      form.querySelector('.protocolo-lgpd').textContent =
        'Neste rascunho, use somente dados fictícios. A VISAT recebe a ficha em PDF. O protocolo, a unidade, o tipo de ficha e o e-mail informado ficam na planilha de controle, acessível a quem tiver o link. O profissional recebe o comprovante por e-mail.';
    }
    const email = form.elements.email;
    const email2 = form.elements.email2;
    const confirmar = form.querySelector('[type=submit]');
    const corrigir = form.querySelector('.protocolo-secundario');
    const status = form.querySelector('[role=status]');
    form.querySelector('.protocolo-tipo').textContent = tipo;
    const respostas = form.querySelector('.protocolo-respostas');
    for (const bloco of areaPdf.querySelectorAll('.pf-block')) {
      const secao = document.createElement('section');
      const titulo = document.createElement('h3');
      titulo.textContent = bloco.querySelector('h3').textContent;
      const lista = document.createElement('dl');
      for (const campo of bloco.querySelectorAll('.pf-field')) {
        const nome = document.createElement('dt');
        nome.textContent = campo.querySelector('h4').textContent;
        const resposta = document.createElement('dd');
        resposta.textContent = campo.querySelector('.pf-answer').textContent;
        lista.append(nome, resposta);
      }
      if (lista.children.length) {
        secao.append(titulo, lista);
        respostas.append(secao);
      }
    }
    let enviando = false;
    let pdf = null;
    const acionador = document.activeElement;
    confirmar.disabled = true;
    if (!endpoint) {
      status.textContent = 'Envio indisponível. A configuração do serviço de protocolos está pendente.';
    }
    function fechar() {
      dialogo.close();
      dialogo.remove();
      document.documentElement.classList.remove('protocolo-aberto');
      if (pdf) pdf.fill(0);
      pdf = null;
      email.value = email2.value = '';
      dialogo.replaceChildren();
    }
    function corrigirFicha() {
      if (enviando || email.disabled) return;
      fechar();
      if (acionador?.isConnected) acionador.focus();
    }
    corrigir.onclick = corrigirFicha;
    dialogo.oncancel = evento => { evento.preventDefault(); corrigirFicha(); };
    form.onsubmit = async evento => {
      evento.preventDefault();
      if (!endpoint || !pdf || enviando || !dialogo.open) return;
      const endereco = email.value.trim();
      const repeticao = email2.value.trim();
      email.setCustomValidity(/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(endereco)
        ? '' : 'Informe um endereço de e-mail válido.');
      email2.setCustomValidity(repeticao.toLowerCase() === endereco.toLowerCase()
        ? '' : 'Os dois endereços de e-mail não são iguais. Confira a digitação.');
      if (!form.reportValidity()) return;
      enviando = true;
      confirmar.disabled = corrigir.disabled = email.disabled = email2.disabled = true;
      status.textContent = 'Enviando a notificação. Aguarde.';
      const controle = new AbortController();
      const tempo = setTimeout(() => controle.abort(), 90000);
      let dados;
      try {
        const resposta = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controle.signal,
          body: JSON.stringify({ acao: 'enviarProtocolo', tipo, unidade, cnes, dataNotificacao, ibgeResidencia, residenciaExterior,
            email: endereco, confirmacaoEmail: endereco, formatoPdf: window.VisatPdfProtocolo.formato, pdf: base64(pdf) })
        });
        dados = await resposta.json();
        if (!resposta.ok || dados.ok !== true || typeof dados.protocolo !== 'string' || !/^(?:\d{16,20}|VISAT-\d{4}-\d{6}-\d)$/.test(dados.protocolo) ||
            typeof dados.emailMascarado !== 'string' || !dados.emailMascarado.includes('*')) throw Error();
      } catch {
        status.textContent = 'O envio à VISAT não foi confirmado. Não feche esta tela; tente novamente.';
        enviando = false;
        confirmar.disabled = false;
        confirmar.textContent = 'Tentar novamente';
        confirmar.focus();
        return;
      } finally {
        clearTimeout(tempo);
      }
      fechar();
      concluir();
      const recibo = document.createElement('section');
      recibo.className = 'protocolo-recibo';
      recibo.innerHTML = '<h2 tabindex="-1">Notificação enviada</h2><p role="status"></p><button type="button">Voltar à consulta</button>';
      recibo.querySelector('p').textContent = 'Protocolo ' + dados.protocolo + '. O comprovante foi enviado para ' + endereco + '.';
      recibo.querySelector('button').onclick = voltar;
      raiz.replaceChildren(recibo);
      recibo.querySelector('h2').focus();
    };
    email.oninput = () => email.setCustomValidity('');
    email2.oninput = () => email2.setCustomValidity('');
    document.body.append(dialogo);
    document.documentElement.classList.add('protocolo-aberto');
    dialogo.showModal();
    window.VisatPdfProtocolo.gerar(areaPdf, tipo, cid).then(bytes => {
      if (!dialogo.open) return;
      pdf = bytes;
      confirmar.disabled = !endpoint;
    }).catch(() => {
      status.textContent = 'Não foi possível gerar a ficha em PDF. Clique em Corrigir e abra a revisão novamente.';
    });
    form.querySelector('h2').focus();
  }

  window.VisatProtocolo = Object.freeze({ abrir });
})();
