/*
 * autopreenchimento.js — Preenchimento automático dos formulários de notificação
 * VISAT / SMS Florianópolis
 *
 * Arquivo independente: não altera os demais scripts. Incluir em
 *   - notificacao.html  (formulários e link direto para o agravo)
 *   - index.html        (repassa ?agravo= e ?perfil= ao quadro da aplicação)
 *
 * Consulta dados de apoio na ficha em uso.
 *   3. Calcula a idade a partir da data de nascimento.
 *   4. CEP de residência -> logradouro, bairro, município, UF e IBGE (ViaCEP).
 *   5. CNPJ do empregador / da empresa principal -> razão social, CNAE no código do Sinan e endereço (prioridades, índice regional, BrasilAPI e Minha Receita).
 *   6. Link direto: ?agravo=1-a&perfil=municipal já seleciona o agravo e o perfil; ?homologacao=1 marca o ambiente de teste.
 */
(function () {
  'use strict';

  // Resolve os arquivos de apoio a partir da URL deste próprio script.
  // Isso preserva os caminhos em GitHub Pages, Posit Connect e incorporações.
  var VISAT_SCRIPT_SRC = document.currentScript && document.currentScript.src || '';
  function visatCarregarJsonApoio(arquivo, versao) {
    var urls = [];
    if (VISAT_SCRIPT_SRC) {
      var peloScript = new URL('../../data/' + arquivo, VISAT_SCRIPT_SRC);
      if (versao) peloScript.searchParams.set('v', versao);
      urls.push(peloScript.href);
    }
    var pelaPagina = new URL('data/' + arquivo, document.baseURI);
    if (versao) pelaPagina.searchParams.set('v', versao);
    if (urls.indexOf(pelaPagina.href) < 0) urls.push(pelaPagina.href);

    return (async function () {
      var ultimoErro = null;
      for (var i = 0; i < urls.length; i++) {
        try {
          var resposta = await fetch(urls[i], {
            cache: 'no-store',
            credentials: 'same-origin'
          });
          if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
          return await resposta.json();
        } catch (erro) {
          ultimoErro = erro;
        }
      }
      throw ultimoErro || new Error('Arquivo de apoio indisponível: ' + arquivo);
    })();
  }

  var PADRAO = { uf: 'SC', municipio: 'Florianópolis', ibge: '420540' }; // Sinan: código IBGE com 6 dígitos

  // Correspondências oficiais por subclasse, com revisão dos casos ambíguos.
  var correspondenciasCnae = null;
  var consultaCorrespondencias = null;
  function carregarCorrespondencias() {
    if (!consultaCorrespondencias) {
      consultaCorrespondencias = visatCarregarJsonApoio('cnae-correspondencias.json', '20261117-ibge')
        .then(function (t) { correspondenciasCnae = t.subclasses; return t; })
        .catch(function (erro) { consultaCorrespondencias = null; throw erro; });
    }
    return consultaCorrespondencias;
  }

  var tabelaCnae = null;
  var consultaTabelaCnae = null;
  window.visatCarregarCnae = function () {
    if (!consultaTabelaCnae) {
      consultaTabelaCnae = visatCarregarJsonApoio('cnae-sinan.json', '20261117-tb-cnae')
        .then(function (tabela) {
          tabelaCnae = tabela;
          return tabela;
        })
        .catch(function (erro) { consultaTabelaCnae = null; throw erro; });
    }
    return consultaTabelaCnae;
  };

  function correspondenciaCnae(subclasse) {
    var texto = String(subclasse == null ? '' : subclasse).trim();
    if (!/^[0-9./-]+$/.test(texto)) return null;
    var numero = texto.replace(/\D/g, '');
    if (!/^\d{6,7}$/.test(numero) || !tabelaCnae || !correspondenciasCnae) return null;
    return correspondenciasCnae[numero.padStart(7, '0')] || null;
  }

  function candidatosCnae(subclasse) {
    var registro = correspondenciaCnae(subclasse);
    return registro ? registro.codigos.filter(function (codigo) {
      return tabelaCnae.classes.some(function (item) { return item[0] === codigo; });
    }) : [];
  }

  function cnaeSinan(subclasse) {
    var registro = correspondenciaCnae(subclasse);
    var candidatos = candidatosCnae(subclasse);
    return registro && registro.automatico && candidatos.length === 1 ? candidatos[0] : '';
  }

  window.visatCnaeLegado = function (codigo) {
    return !!tabelaCnae && tabelaCnae.classes.some(function (item) { return item[0] === codigo; });
  };

  function ibgeSinan(codigo) { return String(codigo || '').replace(/\D/g, '').slice(0, 6); }

  /* ---------- utilidades ---------- */

  function campo(raiz, chaves) {
    for (var i = 0; i < chaves.length; i++) {
      var el = raiz.querySelector('[data-key="' + chaves[i] + '"]');
      if (el) return el;
    }
    return null;
  }

  function vazio(el) {
    if (!el) return false;
    if (el.tagName === 'SELECT') return !el.value || /^selecione/i.test(el.options[el.selectedIndex] ? el.options[el.selectedIndex].text : '');
    return !String(el.value || '').trim();
  }

  function definir(el, valor, forcar) {
    if (!el || valor === undefined || valor === null || valor === '') return false;
    if (!forcar && !vazio(el)) return false;
    valor = String(valor);
    if (el.tagName === 'SELECT') {
      var alvo = valor.toLowerCase();
      var opcao = Array.prototype.find.call(el.options, function (o) {
        return o.value.toLowerCase() === alvo || o.text.trim().toLowerCase() === alvo;
      });
      if (!opcao) return false;
      el.value = opcao.value;
    } else {
      el.value = valor;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function digitos(v) { return String(v || '').replace(/\D/g, ''); }

  function aviso(el, texto, erro) {
    if (!el) return;
    var id = (el.dataset.key || 'campo') + '-autopreenchimento';
    const host = el.closest('.visat-documento-armazenado') ? el.closest('[data-bloco-empregador]').querySelector('[data-busca-unificada]') : el;
    var span = host.parentNode.querySelector('[data-autopreenchimento-aviso="' + id + '"]');
    if (!span && !texto) return;
    if (!span) {
      span = document.createElement('small');
      span.setAttribute('data-autopreenchimento-aviso', id);
      span.setAttribute('aria-live', 'polite');
      span.style.display = 'block';
      span.style.marginTop = '4px';
      span.style.fontSize = '12px';
      host.insertAdjacentElement('afterend', span);
    }
    span.style.color = erro ? '#B3261E' : '#112C45';
    span.textContent = texto;
  }

  /* ---------- 3. idade a partir da data de nascimento ---------- */

  function configurarIdade(raiz) {
    var nasc = campo(raiz, ['nascimento']);
    var idade = campo(raiz, ['idade']);
    var unidade = campo(raiz, ['idadeUnidade']);
    if (!nasc || !idade || nasc.dataset.autopreenchimentoIdade) return;
    nasc.dataset.autopreenchimentoIdade = '1';

    // Decisão VISAT 27/11/2026: a ficha tem um único campo de idade, "Idade atual", calculado pela data
    // de nascimento e impresso no PDF. A idade na data do acidente, do diagnóstico ou dos sintomas não é exibida.
    function dataValida(el) {
      return el && !el.validity.badInput && !el.validity.rangeUnderflow && !el.validity.rangeOverflow && /^\d{4}-\d{2}-\d{2}$/.test(el.value);
    }

    const rotuloIdade = idade.labels[0];

    function idadeEntre(inicio, fim) {
      const n = new Date(inicio + 'T00:00:00Z');
      const ref = new Date(fim + 'T00:00:00Z');
      const anos = ref.getUTCFullYear() - n.getUTCFullYear() - Number(fim.slice(5) < inicio.slice(5));
      if (anos >= 1) return [anos, 'Ano'];
      const meses = (ref.getUTCFullYear() - n.getUTCFullYear()) * 12 +
        ref.getUTCMonth() - n.getUTCMonth() - Number(ref.getUTCDate() < n.getUTCDate());
      return meses >= 1 ? [meses, 'Mês'] : [Math.floor((ref - n) / 86400000), 'Dia'];
    }
    const calendario = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
    });
    const obito = raiz.querySelector('[data-key="dataObito"]');
    function calcular() {
      const hoje = calendario.format(new Date());
      const evolucao = raiz.querySelector('[data-chips="evolucao"] .selected')?.dataset.value || '';
      const rotulo = obito?.value || /óbito/i.test(evolucao) ? 'Idade que teria hoje' : 'Idade atual';
      if (rotuloIdade) {
        rotuloIdade.textContent = rotulo;
        rotuloIdade.dataset.visatRotuloPdf = rotulo;
      }
      idade.readOnly = !!nasc.value;
      if (unidade) unidade.disabled = !!nasc.value;
      if (!dataValida(nasc) || nasc.value > hoje) {
        if (nasc.value || idade.dataset.autopreenchido === '1') {
          limparCampo(idade);
          if (unidade) definir(unidade, 'Ano', true);
          delete idade.dataset.autopreenchido;
        }
        return;
      }
      const [valor, un] = idadeEntre(nasc.value, hoje);
      definir(idade, valor, true);
      idade.dataset.autopreenchido = '1';
      if (unidade) definir(unidade, un, true);
    }
    [nasc, obito].filter(Boolean).forEach(function (data) {
      data.addEventListener('input', calcular);
      data.addEventListener('change', calcular);
      data.addEventListener('blur', calcular);
    });
    raiz.querySelector('[data-chips="evolucao"]')?.addEventListener('click', calcular);
    raiz.addEventListener('visat:restaurado', calcular);
    calcular();
  }
  window.visatConfigurarIdade = configurarIdade;

  /* ---------- 4. CEP de residência (ViaCEP) ---------- */

  function limparCampo(el) {
    if (!el || !el.value) return;
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const TEMPO_CONSULTA = 8000;
  const MSG_CONSULTANDO = 'Consultando…';
  const MSG_DEMORA = 'A consulta demorou. Confira e preencha manualmente.';

  function comPrazo(operacao, milissegundos = TEMPO_CONSULTA, sinalAnterior) {
    if (sinalAnterior?.aborted) return Promise.reject(sinalAnterior.reason);
    const controle = new AbortController();
    const cancelar = () => controle.abort(sinalAnterior.reason);
    sinalAnterior?.addEventListener('abort', cancelar, {once: true});
    const timer = setTimeout(() => controle.abort(new DOMException(MSG_DEMORA, 'TimeoutError')), milissegundos);
    // A leitura de dados locais em cache pode não aceitar AbortSignal. Ainda assim
    // o formulário deve liberar a digitação ao fim do prazo total da operação.
    return new Promise((resolver, rejeitar) => {
      controle.signal.addEventListener('abort', () => rejeitar(controle.signal.reason), {once: true});
      Promise.resolve().then(() => operacao(controle.signal)).then(resolver, rejeitar);
    }).finally(() => {
      clearTimeout(timer);
      sinalAnterior?.removeEventListener('abort', cancelar);
    });
  }

  async function consultarViaCep(caminho, signal) {
    const resposta = await fetch('https://viacep.com.br/ws/' + caminho + '/json/', {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal
    });
    if (!resposta.ok) throw new Error('Consulta indisponível');
    return resposta.json();
  }

  function mensagemFalha(erro) {
    return erro?.name === 'TimeoutError' ? MSG_DEMORA : 'Consulta indisponível. Confira e preencha manualmente.';
  }

  function configurarCep(raiz, chaveCep, destinos) {
    const cep = campo(raiz, [chaveCep]);
    if (!cep || cep.dataset.autopreenchimentoCep) return;
    cep.dataset.autopreenchimentoCep = '1';
    const gerenciado = !!cep.closest('[data-bloco-empregador]');
    cep.inputMode = 'numeric';
    cep.maxLength = 9;
    cep.placeholder = '00000-000';

    const ajuda = document.createElement('p');
    ajuda.id = cep.id + '-ajuda';
    ajuda.className = 'field-help';
    ajuda.textContent = 'Sem CEP? Preencha o endereço e escolha na lista.';
    // Explicação só para leitores de tela: a lista de CEPs aparece sozinha.
    ajuda.setAttribute('data-visat-oculto', '');
    cep.setAttribute('aria-describedby', ajuda.id);
    cep.after(ajuda);

    const preenchidosPeloCep = new Map();
    const normalizar = texto => String(texto || '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
    const dadosEndereco = Object.fromEntries(Object.entries(destinos).map(([chave, chaves]) => [chave, campo(raiz, chaves)]));
    const editados = new Set();
    for (const el of Object.values(dadosEndereco).filter(Boolean)) {
      const preservar = () => {
        editados.add(el);
        preenchidosPeloCep.delete(el);
      };
      el.addEventListener('input', evento => { if (evento.isTrusted) preservar(); });
      el.addEventListener('change', evento => { if (evento.isTrusted) preservar(); });
      el.addEventListener('visat:escolha-manual', preservar);
    }
    const buscarEndereco = document.createElement('button');
    buscarEndereco.type = 'button';
    buscarEndereco.className = 'btn';
    buscarEndereco.dataset.variant = 'outline';
    buscarEndereco.dataset.visatBuscarCep = chaveCep;
    buscarEndereco.textContent = 'Buscar CEP pelo endereço';
    const resultados = document.createElement('div');
    resultados.className = 'visat-lista-apoio';
    resultados.hidden = true;
    ajuda.after(resultados);

    let consultaEndereco = 0;
    let buscandoEndereco = false;
    function fecharResultados() {
      consultaEndereco++;
      if (buscandoEndereco) aviso(cep, '');
      buscandoEndereco = false;
      resultados.replaceChildren();
      resultados.hidden = true;
    }
    function enderecoInformado() {
      return ['uf', 'localidade', 'logradouro', 'bairro'].map(chave => dadosEndereco[chave]?.value.trim() || '');
    }
    const numeroEndereco = (gerenciado && raiz.querySelector('[data-endereco-numero]')) || campo(raiz, chaveCep === 'cep' ? ['numRes'] : ['numEmp', 'numero']);
    let ultimoCep = '';
    let consulta = 0;

    function reiniciarEndereco(origem) {
      fecharResultados();
      consulta++;
      ultimoCep = '';
      for (const [el, valor] of preenchidosPeloCep) {
        if (el !== origem && el !== dadosEndereco.uf && el !== dadosEndereco.localidade &&
            el.value === valor) limparCampo(el);
      }
      preenchidosPeloCep.clear();
      limparCampo(cep);
      aviso(cep, '');
    }

    if (chaveCep === 'cep' || gerenciado) {
      for (const el of [...Object.values(dadosEndereco), numeroEndereco, cep].filter(Boolean)) {
        el.addEventListener('input', evento => { if (evento.isTrusted) fecharResultados(); });
        el.addEventListener('change', evento => { if (evento.isTrusted) fecharResultados(); });
        el.addEventListener('visat:escolha-manual', fecharResultados);
      }
    } else {
      for (const el of Object.values(dadosEndereco).filter(Boolean)) {
        const enderecoBase = el !== dadosEndereco.ibge && el !== dadosEndereco.complemento;
        let anterior = normalizar(el.value);
        el.addEventListener('input', evento => {
          const atual = normalizar(el.value);
          const mudou = anterior !== atual;
          anterior = atual;
          if (!evento.isTrusted || !mudou) return;
          if (enderecoBase && cep.value) reiniciarEndereco(el);
          else fecharResultados();
        });
        el.addEventListener('visat:escolha-manual', () => {
          if (enderecoBase && cep.value) reiniciarEndereco(el);
          else fecharResultados();
        });
      }
      numeroEndereco?.addEventListener('input', evento => { if (evento.isTrusted) fecharResultados(); });
      cep.addEventListener('input', evento => { if (evento.isTrusted) fecharResultados(); });
    }

    cep.addEventListener('visat:trocar-empresa', function () {
      consulta++;
      ultimoCep = '';
      preenchidosPeloCep.clear();
      editados.clear();
      fecharResultados();
      aviso(cep, '');
    });

    function aplicarEndereco(endereco) {
      const conflitantes = [];
      for (const [origem, el] of Object.entries(dadosEndereco)) {
        if (!el) continue;
        if (origem === 'ibge' &&
            (normalizar(dadosEndereco.localidade?.value) !== normalizar(endereco.localidade) ||
             normalizar(dadosEndereco.uf?.value) !== normalizar(endereco.uf))) continue;
        const valor = origem === 'ibge' ? ibgeSinan(endereco.ibge) : endereco[origem];
        if (valor == null || valor === '') continue;
        const exemplo = el.dataset.visatValorTeste === el.value;
        const padrao = el.dataset.visatPadrao === '1' && !editados.has(el);
        if ((!editados.has(el) || !el.value) && definir(el, valor, exemplo || padrao)) {
          delete el.dataset.visatValorTeste;
          delete el.dataset.visatPadrao;
          preenchidosPeloCep.set(el, el.value);
        } else if (normalizar(el.value) !== normalizar(valor)) {
          conflitantes.push(valor);
        }
      }
      cep.dispatchEvent(new CustomEvent('visat:cep-localizado', { bubbles: true, detail: endereco }));
      aviso(cep, conflitantes.length
        ? 'CEP localizado. Dados digitados mantidos; endereço do CEP: ' +
          [endereco.logradouro, endereco.bairro, [endereco.localidade, endereco.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ') + '.'
        : 'CEP localizado.');
    }

    // Endereço residencial válido: com logradouro e sem "unidade" (agências e caixas postais dos Correios,
    // grandes usuários, CPC), que o ViaCEP devolve junto nas cidades pequenas.
    function enderecoDeRua(endereco) {
      return /^\d{8}$/.test(digitos(endereco.cep)) && String(endereco.logradouro || '').trim() && !String(endereco.unidade || '').trim();
    }
    // Município com CEP único (sem CEP por logradouro): o ViaCEP devolve o CEP geral quando a rua não é encontrada.
    const consultasDeRua = new Map();
    function consultarRuas(uf, municipio, rua, bairro, procurarGeral) {
      const chave = JSON.stringify([uf, municipio, rua, bairro, procurarGeral]);
      if (consultasDeRua.has(chave)) return consultasDeRua.get(chave);
      const prefixo = [uf, municipio].map(encodeURIComponent).join('/') + '/';
      const consulta = comPrazo(async signal => {
        const lista = await consultarViaCep(prefixo + encodeURIComponent(rua), signal);
        const unicos = new Map();
        for (const endereco of lista) {
          if (enderecoDeRua(endereco) && (!bairro || normalizar(endereco.bairro).includes(normalizar(bairro))))
            unicos.set(endereco.cep, endereco);
        }
        let geral;
        if (!unicos.size && procurarGeral) {
          const alternativas = await consultarViaCep(prefixo + 'zzzz', signal);
          geral = alternativas.find(e => /^\d{8}$/.test(digitos(e.cep)) && !e.logradouro?.trim() && !e.unidade?.trim());
        }
        return {opcoes: [...unicos.values()], geral};
      }).finally(() => consultasDeRua.delete(chave));
      consultasDeRua.set(chave, consulta);
      return consulta;
    }
    function usarCepGeral(geral) {
      ultimoCep = digitos(geral.cep);
      definir(cep, geral.cep, true);
      aviso(cep, 'Município com CEP único: CEP geral preenchido.');
    }

    async function pesquisarEndereco() {
      fecharResultados();
      const dados = enderecoInformado();
      const [uf, municipio, logradouro, bairro] = dados;
      if (!/^[A-Z]{2}$/.test(uf) || municipio.length < 3 || logradouro.length < 3) {
        aviso(cep, 'Informe UF, município e logradouro.', true);
        return;
      }
      const atual = consultaEndereco;
      consulta++;
      ultimoCep = '';
      buscandoEndereco = true;
      aviso(cep, MSG_CONSULTANDO);
      try {
        const {opcoes, geral} = await consultarRuas(uf, municipio, logradouro, bairro, true);
        if (atual !== consultaEndereco || !cep.isConnected || enderecoInformado().some((valor, i) => valor !== dados[i])) return;
        buscandoEndereco = false;
        if (!opcoes.length) {
          if (geral) usarCepGeral(geral);
          else aviso(cep, 'Nenhum CEP para este endereço.', true);
          return;
        }
        function selecionar(endereco) {
          fecharResultados();
          ultimoCep = digitos(endereco.cep);
          definir(cep, endereco.cep, true);
          aplicarEndereco(endereco);
          cep.focus();
        }
        if (opcoes.length === 1) {
          selecionar(opcoes[0]);
          return;
        }
        aviso(cep, 'Escolha o CEP na lista.');
        const lista = document.createElement('ul');
        for (const endereco of opcoes) {
          const item = document.createElement('li');
          const botao = document.createElement('button');
          botao.type = 'button';
          botao.className = 'btn';
          botao.dataset.variant = 'outline';
          botao.textContent = [endereco.cep, titulo(endereco.logradouro), titulo(endereco.bairro), titulo(endereco.complemento)].filter(Boolean).join(' · ');
          botao.addEventListener('click', () => selecionar(endereco));
          item.append(botao);
          lista.append(item);
        }
        resultados.append(lista);
        resultados.hidden = false;
      } catch (erro) {
        if (atual === consultaEndereco && cep.isConnected) {
          buscandoEndereco = false;
          aviso(cep, mensagemFalha(erro), true);
        }
      }
    }

    buscarEndereco.addEventListener('click', pesquisarEndereco);

    // Busca automática do CEP pelo endereço: dispara ao chegar ao CEP vazio ou ao alterar o endereço.
    let ultimaBuscaAutomatica = '';
    let esperaAutomatica;
    function buscarCepAutomatico() {
      clearTimeout(esperaAutomatica);
      esperaAutomatica = setTimeout(() => {
        if (!cep.isConnected || digitos(cep.value).length) return;
        const [uf, municipio, logradouro, bairro] = enderecoInformado();
        if (!/^[A-Z]{2}$/.test(uf) || municipio.length < 3 || logradouro.length < 3) return;
        const chave = [uf, municipio, logradouro, bairro].join('|');
        if (chave === ultimaBuscaAutomatica && !resultados.hidden) return;
        ultimaBuscaAutomatica = chave;
        pesquisarEndereco();
      }, 350);
    }
    cep.addEventListener('focus', buscarCepAutomatico);
    for (const el of Object.values(dadosEndereco).filter(Boolean)) {
      el.addEventListener('change', evento => { if (evento.isTrusted || evento.detail === 'visat') buscarCepAutomatico(); });
    }

    // Sugestões de rua ao digitar o logradouro (ViaCEP): escolher preenche rua, bairro e CEP.
    const campoRua = dadosEndereco.logradouro;
    if (campoRua) {
      // O logradouro usa a busca do VISAT, sem sugestões de endereços salvos.
      campoRua.type = 'search';
      campoRua.setAttribute('autocomplete', 'visat-sem-preenchimento');
      const sugestoes = document.createElement('ul');
      sugestoes.className = 'empresa-resultados visat-ruas-resultados';
      sugestoes.setAttribute('aria-label', 'Ruas encontradas');
      sugestoes.hidden = true;
      campoRua.after(sugestoes);
      let esperaRua;
      let consultaRua = 0;
      const fecharRuas = () => {
        consultaRua++;
        clearTimeout(esperaRua);
        sugestoes.replaceChildren();
        sugestoes.hidden = true;
        aviso(campoRua, '');
      };
      campoRua.addEventListener('input', evento => {
        if (!evento.isTrusted) return;
        fecharRuas();
        const [uf, municipio, rua] = enderecoInformado();
        if (!/^[A-Z]{2}$/.test(uf) || municipio.length < 3 || rua.length < 3) return;
        const atual = consultaRua;
        esperaRua = setTimeout(async () => {
          aviso(campoRua, MSG_CONSULTANDO);
          try {
            const {opcoes, geral} = await consultarRuas(uf, municipio, rua, '', !digitos(cep.value));
            if (atual !== consultaRua || !campoRua.isConnected) return;
            aviso(campoRua, '');
            for (const endereco of opcoes.slice(0, 15)) {
              const item = document.createElement('li');
              const botao = document.createElement('button');
              botao.type = 'button';
              botao.className = 'btn';
              botao.dataset.variant = 'outline';
              botao.textContent = [titulo(endereco.logradouro), titulo(endereco.bairro), titulo(endereco.complemento), endereco.cep].filter(Boolean).join(' · ');
              botao.addEventListener('pointerdown', ev => ev.preventDefault());
              botao.addEventListener('click', () => {
                fecharRuas();
                definir(campoRua, endereco.logradouro, true);
                ultimoCep = digitos(endereco.cep);
                definir(cep, endereco.cep, true);
                aplicarEndereco(endereco);
                campoRua.focus();
              });
              item.append(botao);
              sugestoes.append(item);
            }
            sugestoes.hidden = !sugestoes.childElementCount;
            if (geral && !digitos(cep.value)) usarCepGeral(geral);
          } catch (erro) {
            if (atual === consultaRua && campoRua.isConnected) aviso(campoRua, mensagemFalha(erro), true);
          }
        }, 500);
      });
      if (chaveCep !== 'cep') [cep, dadosEndereco.uf, dadosEndereco.localidade, dadosEndereco.bairro].filter(Boolean).forEach(el => {
        el.addEventListener('input', evento => { if (evento.isTrusted) fecharRuas(); });
        el.addEventListener('visat:escolha-manual', fecharRuas);
      });
      cep.addEventListener('visat:trocar-empresa', fecharRuas);
      campoRua.addEventListener('blur', () => setTimeout(fecharRuas, 200));
    }
    numeroEndereco?.addEventListener('change', evento => {
      const [uf, municipio, logradouro] = enderecoInformado();
      if (evento.isTrusted && numeroEndereco.value.trim() && !cep.value.trim() && uf && municipio.length >= 3 && logradouro.length >= 3) {
        pesquisarEndereco();
      }
    });

    async function buscar() {
      const numero = digitos(cep.value);
      if (numero === ultimoCep) return;
      const cepMudou = numero !== ultimoCep;
      ultimoCep = numero;
      const atual = ++consulta;
      if (cepMudou) {
        for (const [el, valor] of preenchidosPeloCep) {
          if (el.value === valor) limparCampo(el);
        }
        preenchidosPeloCep.clear();
      }
      if (numero.length !== 8) {
        aviso(cep, '');
        return;
      }

      aviso(cep, MSG_CONSULTANDO);
      try {
        const endereco = await comPrazo(signal => consultarViaCep(numero, signal));
        if (atual !== consulta || !cep.isConnected || digitos(cep.value) !== numero) return;
        if (endereco.erro) {
          aviso(cep, 'CEP não encontrado.', true);
          return;
        }
        aplicarEndereco(endereco);
      } catch (erro) {
        if (atual !== consulta || !cep.isConnected || digitos(cep.value) !== numero) return;
        ultimoCep = '';
        aviso(cep, mensagemFalha(erro), true);
      }
    }

    cep.addEventListener('input', evento => {
      if (evento.isTrusted || !cep.value) buscar();
    });
    cep.addEventListener('change', evento => { if (evento.isTrusted) buscar(); });
    // Colagem, preenchimento do navegador e ferramentas assistivas podem produzir
    // eventos diferentes. Ao sair da residência, confira o valor efetivamente exibido.
    if (chaveCep === 'cep' || gerenciado) cep.addEventListener('blur', buscar);
  }

  window.visatConfigurarCep = configurarCep;

  /* ---------- 5. CNPJ ---------- */

  function titulo(t) {
    var texto = String(t || '').trim().replace(/\s+/g, ' ');
    if (!texto || /\p{Ll}/u.test(texto)) return texto;
    var conectivos = new Set(['a', 'as', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos', 'ou', 'para', 'por', 'com']);
    var siglas = new Set('CS UBS USF ESF UPA CAPS CEO CNES SUS CRAS CREAS SESC SESI SENAI SENAC SAMU CIATOX HEMOSC HU UFSC UDESC IFSC SMS PMF LTDA ME EPP EIRELI CNAE CBO CID LDRT HIV AIDS COVID DORT LER ECG DNA RNA UTI SC'.split(' '));
    return texto.replace(/\p{L}+(?:\d+\p{L}*)?/gu, function (palavra, posicao) {
      if (siglas.has(palavra) || /\d|^[IVXLCDM]{2,4}$/.test(palavra)) return palavra;
      var inferior = palavra.toLocaleLowerCase('pt-BR');
      return posicao > 0 && conectivos.has(inferior) ? inferior :
        inferior.charAt(0).toLocaleUpperCase('pt-BR') + inferior.slice(1);
    });
  }
  window.visatTitulo = titulo;

  let catalogoMunicipios;
  async function ibgeDoCadastro(d) {
    if (d.ibge || !d.municipio || !d.uf) return d;
    if (!catalogoMunicipios) catalogoMunicipios = visatCarregarJsonApoio('municipios.json')
      .catch(() => { catalogoMunicipios = null; return []; });
    const normalizar = s => String(s || '').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
    const linha = (await catalogoMunicipios).find(m => m[2] === d.uf && normalizar(m[1]) === normalizar(d.municipio));
    if (linha) d.ibge = linha[0];
    return d;
  }

  async function consultarCnpj(valor, signal, soOnline = false) {
    const n = normalizarCnpj(valor);
    if (!cnpjValido(n)) throw new Error('CNPJ inválido');
    async function consultar(url, signal) {
      var resposta = await fetch(url + n, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
      var dados = await resposta.json();
      if (!dados.razao_social) throw new Error('Cadastro indisponível');
      return dados;
    }

    const prioritario = !soOnline && await window.visatCadastroPrioritario?.(n);
    const local = prioritario || (!soOnline && await window.visatCadastroReceitaLocal?.(n).catch(() => null));
    if (local) {
      return ibgeDoCadastro({ local: true, prioridade: !!prioritario, cnpj: n, nome: local.rs, fantasia: local.nf, cnae: local.cp, cep: local.cep,
        matrizFilial: String(local.mf) === '1' ? 'Matriz' : String(local.mf) === '2' ? 'Filial' : '',
        uf: local.uf, municipio: local.mu, ibge: local.ibge, bairro: local.ba,
        tipoLogradouro: local.tl, logradouro: local.l, numero: local.n, complemento: local.co,
        telefone: local.t1 && (local.d1 ? '(' + local.d1 + ') ' : '') + local.t1, email: local.em });
    }
    if (signal.aborted) throw signal.reason;
    var d;
    try {
      // Reserve parte do prazo compartilhado para a segunda fonte, mesmo que a primeira trave.
      d = await comPrazo(sinal => consultar('https://brasilapi.com.br/api/cnpj/v1/', sinal), 5000, signal);
    } catch (erro) {
      if (signal.aborted) throw signal.reason;
      d = await consultar('https://minhareceita.org/', signal);
    }
    var telefone = String(d.ddd_telefone_1 || '');
    return ibgeDoCadastro({
      cnpj: n, cnaeDescricao: d.cnae_fiscal_descricao, nome: d.razao_social, fantasia: d.nome_fantasia, cnae: d.cnae_fiscal, secundarios: d.cnaes_secundarios,
      cep: d.cep, situacao: d.descricao_situacao_cadastral, matrizFilial: d.descricao_identificador_matriz_filial,
      uf: d.uf, municipio: d.municipio, ibge: d.codigo_municipio_ibge, bairro: d.bairro,
      tipoLogradouro: d.descricao_tipo_de_logradouro, logradouro: d.logradouro, numero: d.numero,
      complemento: d.complemento, email: d.email,
      telefone: /^\d{10,11}$/.test(telefone) ? '(' + telefone.slice(0, 2) + ') ' + telefone.slice(2) : telefone
    });
  }
  window.visatConsultarCnpj = valor => comPrazo(signal => consultarCnpj(valor, signal));

  var empresasConsultadas = new WeakMap();

  window.visatConferirEmpresas = function (raiz) {
    var avisos = [];
    raiz.querySelectorAll('[data-autopreenchimento-cnpj]').forEach(function (el) {
      var registro = empresasConsultadas.get(el);
      if (!registro || normalizarCnpj(el.value) !== registro.cnpj) return;
      var dados = registro.dados;
      var destino = registro.destino;
      var cnae = destino.cnae && campo(raiz, destino.cnae);
      var uf = destino.uf && campo(raiz, destino.uf);
      var municipio = destino.municipio && campo(raiz, destino.municipio);
      function normalizar(v) {
        return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      }
      var codigo = cnae && cnae.value.match(/^\s*(\d{2})\.?(\d{2})-?(\d)(?=\s|$)/);
      var cadastrados = [dados.cnae].concat((dados.secundarios || []).map(function (x) { return x.codigo; }));
      if (codigo && cadastrados.some(function (x) { return candidatosCnae(x).length > 0; }) && !cadastrados.some(function (x) {
        return candidatosCnae(x).includes(codigo.slice(1).join(''));
      })) avisos.push({ campo: cnae, mensagem: 'O CNAE informado difere das atividades retornadas para este CNPJ. Confira a atividade pertinente ao caso.' });
      if (uf && uf.value && dados.uf && normalizar(uf.value) !== normalizar(dados.uf)) {
        avisos.push({ campo: uf, mensagem: 'A UF informada difere do cadastro consultado pelo CNPJ.' });
      }
      if (municipio && municipio.value && dados.municipio && normalizar(municipio.value) !== normalizar(dados.municipio)) {
        avisos.push({ campo: municipio, mensagem: 'O município informado difere do cadastro consultado pelo CNPJ.' });
      }
    });
    return avisos;
  };

  function normalizarCnpj(valor) {
    return String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // Receita Federal, CNPJ alfanumérico: https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/cadastros/cnpj/cnpj-alfanumerico
  function cnpjValido(c) {
    if (!/^[A-Z0-9]{12}\d{2}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
    function dv(base) {
      var pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      var soma = 0;
      for (var i = 0; i < base.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i];
      var resto = soma % 11;
      return resto < 2 ? 0 : 11 - resto;
    }
    return dv(c.slice(0, 12)) === +c[12] && dv(c.slice(0, 13)) === +c[13];
  }

  window.visatCnpjValido = cnpjValido;

  function configurarCnpj(raiz, chavesCnpj, destino) {
    var el = campo(raiz, chavesCnpj);
    if (!el || el.dataset.autopreenchimentoCnpj) return;
    el.dataset.autopreenchimentoCnpj = '1';
    var preenchidos = new Map();
    for (const tipo of ['input', 'change', 'visat:escolha-manual']) {
      raiz.addEventListener(tipo, evento => {
        if (evento.isTrusted || tipo === 'visat:escolha-manual') preenchidos.delete(evento.target);
      }, true);
    }
    var consulta = 0;
    var opcoesCnae = null;
    const nomeEmpresa = destino.nome && campo(raiz,destino.nome);
    let divergencia;
    let documentoPeloNome = '';
    el.addEventListener('visat:empresa-selecionada', () => {
      documentoPeloNome = normalizarCnpj(el.value);
      if (nomeEmpresa?.value) preenchidos.set(nomeEmpresa, nomeEmpresa.value);
    });
    function fecharDivergencia() { divergencia?.remove(); divergencia = null; }
    nomeEmpresa?.addEventListener('input', evento => {
      fecharDivergencia();
      if (!evento.isTrusted || !documentoPeloNome || normalizarCnpj(el.value) !== documentoPeloNome) return;
      documentoPeloNome = '';
      limparCampo(el);
    });
    function conferirNome(d) {
      if (!nomeEmpresa || !nomeEmpresa.value.trim()) return;
      const normalizar = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
      if ([d.nome,d.fantasia,d.nome+' ('+(d.fantasia || '')+')'].some(s => normalizar(s) === normalizar(nomeEmpresa.value))) return;
      fecharDivergencia();
      divergencia = document.createElement('div');
      divergencia.className = 'visat-divergencia';
      divergencia.setAttribute('role','group');
      const aviso = document.createElement('p');
      aviso.textContent = 'O CNPJ informado pertence a '+d.nome+'. Atualizar?';
      divergencia.append(aviso);
      for (const rotulo of ['Atualizar','Manter']) {
        const botao = document.createElement('button');
        botao.type = 'button'; botao.className = 'btn'; botao.textContent = rotulo;
        botao.onclick = () => {
          if (rotulo === 'Atualizar') definir(nomeEmpresa,d.nome,true);
          fecharDivergencia();
        };
        divergencia.append(botao);
      }
      const busca = el.closest('[data-bloco-empregador]')?.querySelector('[data-busca-unificada]');
      (busca || nomeEmpresa).after(divergencia);
    }
    nomeEmpresa?.addEventListener('change', evento => {
      const registro = empresasConsultadas.get(el);
      if (evento.isTrusted && registro && !divergencia && normalizarCnpj(el.value) === registro.cnpj) conferirNome(registro.dados);
    });
    function removerOpcoes() {
      if (opcoesCnae) opcoesCnae.remove();
      opcoesCnae = null;
    }
    function preencher(chaves, valor) {
      var destino = campo(raiz, chaves);
      if (definir(destino, valor, destino?.dataset.visatPadrao === '1')) {
        delete destino.dataset.visatPadrao;
        preenchidos.set(destino, destino.value);
      }
    }
    let complementoOnline;
    function exibirSecundarias(d, atividade) {
      var selSecundario = destino.cnaeSecundario && campo(raiz, destino.cnaeSecundario);
      if (selSecundario && selSecundario.tagName === 'SELECT') {
        var primeira = selSecundario.options[0];
        selSecundario.replaceChildren(primeira);
        var vistos = {};
        (d.secundarios || []).forEach(function (x) {
          if (el.closest('[data-bloco-empregador]')) {
            const codigo = String(x.codigo || '').padStart(7,'0');
            if (!x.codigo || vistos[codigo] || codigo === String(d.cnae).padStart(7,'0')) return;
            vistos[codigo] = true;
            selSecundario.add(new Option(codigo + ' – ' + titulo(x.descricao || ''), codigo));
            return;
          }
          var cod = cnaeSinan(x.codigo);
          var item = cod && !vistos[cod] && tabelaCnae.classes.find(function (c) { return c[0] === cod; });
          if (!item || (atividade && item[0] === atividade[0])) return;
          vistos[cod] = 1;
          selSecundario.add(new Option(item[0] + ' – ' + titulo(item[2]), item[0] + ' – ' + titulo(item[2])));
        });
        selSecundario.disabled = selSecundario.options.length < 2;
        if (!selSecundario.dataset.visatSecundario) {
          selSecundario.dataset.visatSecundario = '1';
          selSecundario.addEventListener('change', function () {
            if (el.closest('[data-bloco-empregador]')) {
              if (selSecundario.value) el.dispatchEvent(new CustomEvent('visat:atividade-secundaria', {detail:selSecundario.value}));
              return;
            }
            var alvo = campo(raiz, destino.cnae);
            if (selSecundario.value && alvo) { definir(alvo, selSecundario.value, true); }
          });
        }
      }
    }
    function limparCnaeSecundario() {
      var lista = destino.cnaeSecundario && campo(raiz, destino.cnaeSecundario);
      if (!lista || lista.tagName !== 'SELECT') return;
      lista.replaceChildren(lista.options[0]);
      lista.disabled = true;
    }
    // A seleção explícita de outra empresa invalida consultas e dados anteriores.
    el.addEventListener('visat:bairro-sugerido', function (evento) {
      if (destino.bairro) preencher(destino.bairro, titulo(evento.detail));
    });
    function invalidarCadastro() {
      complementoOnline?.abort();
      consulta++;
      fecharDivergencia();
      removerOpcoes();
      empresasConsultadas.delete(el);
      delete el.dataset.ultimoCnpj;
      delete el.dataset.cnpjConsultado;
      documentoPeloNome = '';
      // Limpe todos os campos ainda automáticos antes de notificar seus dependentes.
      // Assim um município antigo não restaura a UF durante a mudança de empresa.
      const limpar = [...preenchidos].filter(([controle, valor]) => controle.value === valor).map(([controle]) => controle);
      preenchidos.clear();
      for (const controle of limpar) controle.value = '';
      for (const controle of limpar) controle.dispatchEvent(new Event('input', { bubbles: true }));
      const uf = destino.uf && campo(raiz, destino.uf);
      if (uf && limpar.includes(uf) && !uf.value && uf.closest('[data-bloco-empregador]')) {
        uf.dataset.visatPadrao = '1';
        definir(uf, 'SC');
      }
      limparCnaeSecundario();
      aviso(el, '');
    }
    el.addEventListener('visat:trocar-empresa', invalidarCadastro);
    el.addEventListener('input', function (evento) {
      if (evento.isTrusted) documentoPeloNome = '';
      if (normalizarCnpj(el.value) !== el.dataset.ultimoCnpj) invalidarCadastro();
    });

    function buscar() {
      var n = normalizarCnpj(el.value);
      if (['cpf','caepf'].includes(el.dataset.tipoDocumento) || n.length !== 14 || el.dataset.ultimoCnpj === n) return; // CPF não entra na consulta de CNPJ.
      // Dígito verificador incorreto impede a consulta.
      if (!cnpjValido(n)) {
        aviso(el, 'CNPJ inválido. Confira o número informado.', true);
        return;
      }
      el.dataset.ultimoCnpj = n;
      var atual = ++consulta;
      aviso(el, MSG_CONSULTANDO);
      comPrazo(signal => Promise.all([
        consultarCnpj(n, signal), window.visatCarregarCnae().catch(() => null), carregarCorrespondencias().catch(() => null)
      ]))
        .then(function (respostas) {
          if (!el.isConnected || atual !== consulta || normalizarCnpj(el.value) !== n) return;
          var d = respostas[0];
          el.dataset.cnpjConsultado = n;
          empresasConsultadas.set(el, { cnpj: n, dados: d, destino: destino });
          var codSinan = cnaeSinan(d.cnae);
          var atividade = codSinan && tabelaCnae.classes.find(function (item) { return item[0] === codSinan; });
          var cnae = atividade ? atividade[0] + ' – ' + titulo(atividade[2]) : '';
          var logradouro = [d.tipoLogradouro, d.logradouro].filter(Boolean).join(' ');
          var mun = ibgeSinan(d.ibge) === PADRAO.ibge || String(d.municipio).toUpperCase() === 'FLORIANOPOLIS' ? PADRAO.municipio : titulo(d.municipio);
          conferirNome(d);
          if (destino.nome) preencher(destino.nome, titulo(d.nome));
          if (destino.cnae) preencher(destino.cnae, cnae);
          const munDigitado = destino.municipio && campo(raiz, destino.municipio)?.value.trim();
          const ibgeDigitado = destino.ibge && campo(raiz, destino.ibge)?.value.trim();
          if (destino.uf && !(munDigitado && ibgeDigitado && ibgeSinan(d.ibge) !== ibgeDigitado))
            preencher(destino.uf, d.uf);
          if (destino.municipio) preencher(destino.municipio, mun);
          const normalizarLocal = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase();
          const municipioAtual = destino.municipio && campo(raiz, destino.municipio)?.value;
          const ufAtual = destino.uf && campo(raiz, destino.uf)?.value;
          if (destino.ibge && normalizarLocal(municipioAtual) === normalizarLocal(mun) && normalizarLocal(ufAtual) === normalizarLocal(d.uf))
            preencher(destino.ibge, ibgeSinan(d.ibge));
          if (destino.bairro) preencher(destino.bairro, titulo(d.bairro));
          if (destino.endereco) preencher(destino.endereco, titulo(logradouro));
          if (destino.numero) preencher(destino.numero, d.numero);
          if (destino.complemento) preencher(destino.complemento, d.complemento);
          if (destino.telefone) preencher(destino.telefone, d.telefone);
          if (destino.email) preencher(destino.email, d.email);
          if (destino.cep) preencher(destino.cep, d.cep);
          if (destino.situacao) preencher(destino.situacao, titulo(d.situacao || ''));
          if (destino.matrizFilial) preencher(destino.matrizFilial, titulo(d.matrizFilial || ''));
          el.dispatchEvent(new CustomEvent('visat:cadastro-empregador', { bubbles: true, detail: d }));
          exibirSecundarias(d, atividade);
          if (d.local && destino.cnaeSecundario) {
            // O índice leve não possui os CNAEs secundários. O cartão local já está disponível.
            const controle = new AbortController();
            complementoOnline = controle;
            comPrazo(sinal => consultarCnpj(n, sinal, true), 8000, controle.signal).then(extra => {
              if (atual !== consulta || !el.isConnected || el.dataset.tipoDocumento !== 'cnpj') return;
              empresasConsultadas.set(el, {cnpj:n, dados:{...d, secundarios:extra.secundarios}, destino});
              exibirSecundarias(extra, atividade);
              if (destino.telefone) preencher(destino.telefone, extra.telefone);
            }).catch(() => { /* Os dados locais continuam disponíveis. */ });
          }
          var mensagem = 'Confira os dados da empresa preenchidos.';
          if (destino.cnae) {
            var registro = correspondenciaCnae(d.cnae);
            var candidatos = candidatosCnae(d.cnae);
            mensagem = cnae ? 'Confira o CNAE.' :
              'Escolha o CNAE na lista.';
            removerOpcoes();
            if (!cnae && candidatos.length && !el.closest('[data-bloco-empregador]')) {
              var campoCnae = campo(raiz, destino.cnae);
              if (campoCnae) {
                opcoesCnae = document.createElement('div');
                opcoesCnae.className = 'visat-lista-apoio';
                opcoesCnae.setAttribute('role', 'group');
                opcoesCnae.setAttribute('aria-label', 'Correspondências CNAE para conferir');
                var explicacao = document.createElement('p');
                explicacao.className = 'field-help';
                explicacao.textContent = 'Escolha a atividade:';
                opcoesCnae.appendChild(explicacao);
                candidatos.forEach(function (codigo) {
                  var item = tabelaCnae.classes.find(function (x) { return x[0] === codigo; });
                  var botao = document.createElement('button');
                  botao.type = 'button';
                  botao.className = 'btn';
                  botao.textContent = item[0] + ' – ' + titulo(item[2]);
                  botao.addEventListener('click', function () {
                    if (atual !== consulta || normalizarCnpj(el.value) !== n) return;
                    definir(campoCnae, item[0] + ' – ' + titulo(item[2]), true);
                    preenchidos.set(campoCnae, campoCnae.value);
                    removerOpcoes();
                    campoCnae.focus();
                    aviso(el, 'Atividade selecionada.');
                  });
                  opcoesCnae.appendChild(botao);
                });
                campoCnae.after(opcoesCnae);
              }
            }
            if (registro && registro.ausentes.length) {
              mensagem += ' Há correspondência oficial ausente da tabela fornecida. Não foi substituída por outro código.';
            }
          }
          aviso(el, (d.prioridade ? 'Cadastro público prioritário. ' : '') + mensagem);
        })
        .catch(function (erro) {
          if (!el.isConnected || atual !== consulta || normalizarCnpj(el.value) !== n) return;
          delete el.dataset.ultimoCnpj;
          aviso(el, mensagemFalha(erro), true);
        });
    }
    el.addEventListener('input', buscar);
    el.addEventListener('change', buscar);
    el.addEventListener('blur', buscar);
  }

  function configurarEmpresas(raiz) {
    configurarCnpj(raiz, ['cnpj'], {
      nome: ['empresa', 'empresaNome', 'razao'],
      cnae: ['cnae'],
      uf: ['ufEmp'],
      municipio: ['munEmp'],
      ibge: ['ibgeEmp'],
      bairro: ['bairroEmp', 'bairro'],
      endereco: ['endEmp', 'endereco'],
      numero: ['numEmp', 'numero'],
      complemento: ['compEmp'],
      telefone: ['telEmp', 'telefone'],
      email: ['emailEmp', 'emailEmpresa', 'emailEmpregador'],
      cep: ['cepEmp'],
      situacao: ['situacaoCadastral'],
      matrizFilial: ['matrizFilial'],
      cnaeSecundario: ['cnaeSecundario']
    });
    configurarCnpj(raiz, ['cnpjPrincipal', 'cnpjPrinc'], {
      nome: ['empresaPrincipal', 'razaoPrincipal', 'razaoPrinc'], cnae: ['cnaePrincipal', 'cnaePrinc'],
      uf: ['ufPrincipal'], municipio: ['munPrincipal'], ibge: ['ibgePrincipal'],
      bairro: ['bairroPrincipal'], endereco: ['endPrincipal'], numero: ['numPrincipal'], cep: ['cepPrincipal'],
      telefone: ['telPrincipal']
    });
  }

  window.visatMontarCadastroEmpregador = configurarEmpresas;

  /* ---------- aplicação nos formulários montados ---------- */

  function raizDoFormulario(el) {
    var r = el.closest('[class*="inline"]') || el.closest('form') || el.closest('section');
    return r || document;
  }

  function aplicar(raiz) {
    if (!raiz.querySelector('[data-key]')) return;
    configurarIdade(raiz);
    configurarCep(raiz, 'cep', {
      logradouro: ['logRes'], bairro: ['bairroRes'], uf: ['ufRes'],
      localidade: ['munRes'], ibge: ['ibgeRes']
    });
    if (!campo(raiz, ['cepEmp'])?.closest('[data-bloco-empregador]')) configurarCep(raiz, 'cepEmp', {
      logradouro: ['endEmp', 'endereco'], bairro: ['bairroEmp', 'bairro'],
      uf: ['ufEmp'], localidade: ['munEmp'], ibge: ['ibgeEmp']
    });
    configurarEmpresas(raiz);
  }

  var agendado = null;
  function examinar() {
    clearTimeout(agendado);
    // Aguarda a montagem dos campos do formulário.
    agendado = setTimeout(function () {
      var raizes = new Set();
      document.querySelectorAll('[data-key]').forEach(function (el) { raizes.add(raizDoFormulario(el)); });
      raizes.forEach(aplicar);
    }, 80);
  }

  /* ---------- 6. link direto para agravo e perfil ---------- */

  function parametros() {
    var p = new URLSearchParams(window.location.search);
    return { agravo: p.get('agravo'), perfil: p.get('perfil'), homologacao: p.has('homologacao'), escopo: p.get('escopo') };
  }

  function repassarAoQuadro() {
    var quadro = document.getElementById('aplicacao-notificacao');
    if (!quadro) return;
    var p = parametros();
    if (!p.agravo && !p.perfil && !p.homologacao && !p.escopo) return;
    var base = (quadro.getAttribute('src') || 'notificacao.html').split('?')[0];
    quadro.setAttribute('src', base + window.location.search);
  }

  function selecionarPorLink() {
    var p = parametros();
    if (!p.agravo && !p.perfil) return;
    var tentativas = 0;
    var timer = setInterval(function () {
      tentativas++;
      var botao = null;
      if (p.agravo) {
        var id = p.agravo.toLowerCase();
        botao = document.querySelector('.item-agravo[data-id="' + id + '"]') ||
                document.querySelector('.item-agravo[data-id^="' + id + '-"]');
      }
      var perfil = p.perfil ? document.querySelector('input[name="perfil"][value="' + p.perfil + '"]') : null;
      var prontoAgravo = !p.agravo || botao;
      var prontoPerfil = !p.perfil || perfil;
      if ((prontoAgravo && prontoPerfil) || tentativas > 50) {
        clearInterval(timer);
        if (botao && botao.getAttribute('aria-pressed') !== 'true') botao.click();
        if (perfil && !perfil.checked) perfil.click();
        if (botao) botao.scrollIntoView({ block: 'center' });
      }
    }, 200);
  }

  function iniciar() {
    repassarAoQuadro();
    selecionarPorLink();
    if (document.querySelector('template[id^="form-"]') || document.getElementById('busca')) {
      new MutationObserver(examinar).observe(document.body, { childList: true, subtree: true });
      examinar();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();


