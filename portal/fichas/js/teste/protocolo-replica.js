/* Incluído exclusivamente no pacote gerado para a réplica. */
(() => {
  'use strict';
  const url = new URL(window.location.href);
  const script = document.currentScript;
  if (!script?.hasAttribute('data-envio-protocolo') ||
      url.origin !== 'https://01a21622-b3d6-40e8-d434-347e3a615066.share.connect.posit.cloud' ||
      url.pathname !== '/fichas/consulta-sites.html' ||
      url.searchParams.getAll('modo').includes('oficial')) return;

  const endpoint = script.dataset.envioProtocolo;
  document.documentElement.dataset.envioProtocolo = 'replica';
  const faixa = document.querySelector('.visat-aviso-replica p');
  if (faixa) faixa.textContent = endpoint
    ? 'Use somente dados fictícios. O comprovante de teste é enviado por e-mail.'
    : 'Use somente dados fictícios. A revisão está disponível. O envio aguarda a configuração do serviço de protocolos.';

  function base64(bytes) {
    const partes = [];
    for (let i = 0; i < bytes.length; i += 8192) {
      partes.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    }
    return btoa(partes.join(''));
  }

  function abrir({ raiz, areaPdf, tipo, nomePdf, unidade, cnes, concluir, voltar }) {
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
        <button type="button" class="protocolo-baixar" disabled>Baixar PDF da ficha completa</button>
        <fieldset><legend>Recebimento do protocolo</legend>
          <label>E-mail do profissional ou da unidade notificadora<input name="email" required maxlength="254" type="email" autocomplete="off" spellcheck="false"></label>
          <label>Digite o e-mail novamente<input name="confirmacao" required maxlength="254" type="email" autocomplete="off" spellcheck="false"></label>
        </fieldset>
        <p class="protocolo-lgpd">Os dados desta ficha são enviados somente à VISAT/SMS Florianópolis, para fins de vigilância em saúde (notificação compulsória – Lei nº 6.259/1975 e LGPD, art. 7º, II, e art. 11, II, b). O endereço informado recebe um comprovante por e-mail com o número do protocolo, sem a ficha em anexo.</p>
        <p class="protocolo-estado" role="status" aria-live="polite"></p>
        <div class="protocolo-acoes"><button type="button" class="protocolo-secundario">Corrigir</button>
        <button type="submit">Confirmar envio</button></div>
      </form>`;
    const form = dialogo.querySelector('form');
    const email = form.elements.email;
    const confirmacao = form.elements.confirmacao;
    const confirmar = form.querySelector('[type=submit]');
    const corrigir = form.querySelector('.protocolo-secundario');
    const baixar = form.querySelector('.protocolo-baixar');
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
      email.value = confirmacao.value = '';
      dialogo.replaceChildren();
    }
    function corrigirFicha() {
      if (enviando) return;
      fechar();
      if (acionador?.isConnected) acionador.focus();
    }
    corrigir.onclick = corrigirFicha;
    dialogo.oncancel = evento => { evento.preventDefault(); corrigirFicha(); };
    form.onsubmit = async evento => {
      evento.preventDefault();
      if (!endpoint || !pdf || enviando || !dialogo.open) return;
      const endereco = email.value.trim();
      email.setCustomValidity(/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(endereco)
        ? '' : 'Informe um endereço de e-mail válido.');
      const iguais = endereco.toLowerCase() === confirmacao.value.trim().toLowerCase();
      confirmacao.setCustomValidity(iguais ? '' : 'Os e-mails devem ser iguais.');
      if (!form.reportValidity()) return;
      enviando = true;
      confirmar.disabled = corrigir.disabled = email.disabled = confirmacao.disabled = true;
      status.textContent = 'Enviando a notificação. Aguarde.';
      const controle = new AbortController();
      const tempo = setTimeout(() => controle.abort(), 90000);
      let dados;
      let motivo = '';
      try {
        const resposta = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controle.signal,
          body: JSON.stringify({ acao: 'enviarProtocolo', tipo, unidade, cnes,
            email: email.value.trim(), confirmacaoEmail: confirmacao.value.trim(), pdf: base64(pdf) })
        });
        dados = await resposta.json();
        if (dados.ok === false && typeof dados.erro === 'string') motivo = dados.erro;
        if (!resposta.ok || dados.ok !== true || !/^VISAT-\d{4}-\d{6}-\d$/.test(dados.protocolo) ||
            typeof dados.emailMascarado !== 'string' || !dados.emailMascarado.includes('*')) throw Error();
      } catch {
        status.textContent = (motivo || 'O envio ainda não foi confirmado.') + ' Os dados estão preservados. Tente confirmar o envio novamente.';
        enviando = false;
        confirmar.disabled = corrigir.disabled = email.disabled = confirmacao.disabled = false;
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
      recibo.querySelector('p').textContent = 'Protocolo ' + dados.protocolo + '. O comprovante foi enviado para ' + dados.emailMascarado + '.';
      recibo.querySelector('button').onclick = voltar;
      raiz.replaceChildren(recibo);
      recibo.querySelector('h2').focus();
    };
    email.oninput = () => email.setCustomValidity('');
    confirmacao.oninput = () => confirmacao.setCustomValidity('');
    document.body.append(dialogo);
    document.documentElement.classList.add('protocolo-aberto');
    dialogo.showModal();
    baixar.onclick = () => window.VisatEnvio.baixar(pdf, nomePdf);
    window.VisatEnvio.gerarPdf(areaPdf, 'HOMOLOGAÇÃO — RÉPLICA PARA TESTES').then(bytes => {
      if (!dialogo.open) return;
      pdf = bytes;
      baixar.disabled = false;
      confirmar.disabled = !endpoint;
    }).catch(() => {
      status.textContent = 'Não foi possível gerar a ficha em PDF. Clique em Corrigir e abra a revisão novamente.';
    });
    form.querySelector('h2').focus();
  }

  window.VisatProtocolo = Object.freeze({ abrir });
})();
