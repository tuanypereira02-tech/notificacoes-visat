/* VISAT — navegação compartilhada entre a réplica e a incorporação no Sites.
 * O modo oficial depende de ?modo=oficial. Estar num iframe não identifica o Sites.
 * O modo controla a apresentação; não é autenticação nem proteção de dados.
 *
 * API: VisatPortal.mode, pages, url(arquivoOuSlug, fragmento), resolve(href, base),
 * prepareLink(elemento), refresh(raiz) e ready (Promise após preparar o documento).
 * A navegação na mesma aba depende do sandbox do contêiner. O clique primário ou Enter
 * em um link gera um evento click nativo. Sem modificadores, tenta-se navegar no topo. Se o Sites
 * bloquear essa ação, abre-se uma nova aba dentro do mesmo gesto. Se ela também
 * for bloqueada, aparece um link explícito. Nunca há navegação no carregamento.
 */
(function () {
  'use strict';
  if (window.VisatPortal) return;
  var entrada = new URL(window.location.href);
  // Os dois endereços do GitHub Pages servem o mesmo portal; o segundo é o divulgado.
  var HOSPEDAGENS = ['https://tuanypereira02-tech.github.io', 'https://visat-floripa.github.io'];
  var hospedagem = HOSPEDAGENS.indexOf(entrada.origin) >= 0 ? entrada.origin : HOSPEDAGENS[0];
  if (HOSPEDAGENS.indexOf(entrada.origin) >= 0 &&
      entrada.pathname === '/notificacoes-visat/site-visat/consulta-sites.html' &&
      entrada.searchParams.get('escopo') === 'visat') {
    entrada.pathname = '/notificacoes-visat/portal/fichas/consulta-sites.html';
    entrada.searchParams.set('modo', 'oficial');
    window.location.replace(entrada.href);
    return;
  }

  var SITES = new URL('https://sites.google.com/view/visat-sms-pmf/');
  // Reconhecer links de prévia antigos, mas sempre encaminhar para a página publicada.
  var SITES_DRAFT = new URL('/u/0/d/1V1gEo73Bk9LNYbjAY5AKdMRVWlR7cj3n/p/', SITES);
  var draftPageIds = {
    'inicio': '1S7yfstIbTEoF7MuW1fDOD5bt21o6SZrL',
    'como-notificar': '1G94v6XSVJmFaTRP-6ZZBI5WKEKoMx14v',
    'acidentes-de-trabalho': '1oAiKqmNxUwE8MrJ7uTjZKcVz8stBODjS',
    'doencas-do-trabalho': '1hjY6lqj2ndxeYJNzk2CYEW1NJPuHJhpV',
    'denúncias': '1Zv6XH1cJz5vcyFoQi1PUDHocOkGArU2B',
    'inspecoes': '1Tu4QG9yNCQm2ZgkbcSLi3XVRv4pNAaDz',
    'legislacao': '1Kd1-Juf82OFxcTiPmk4KOMtktKwyrtJr',
    'materiais-e-cursos': '1QiX3vw4XXCkkaygaEb8lZVzXYvcIhru3',
    'contatos': '1sj_2v_q6hB6tR4JyFePkqbfq0cTbi1p0',
    'dados-e-indicadores': '1l0uN6umvE2kRK3MjDPP1kWESAuETfZox',
    'conheça-a-visat': '1L6HQRUqbuAmKeK_Y0xYApoaCY1WxZDoH'
  };
  var PAGES_BASE = new URL('/notificacoes-visat/', hospedagem);
  // Endereço oficial também usado no menu do Google Sites. A entrada direta
  // permite ao perfil receber o teclado sem atravessar os quadros do Sites.
  var notifica = new URL('/notificacoes-visat/portal/fichas/consulta-sites.html?modo=oficial', HOSPEDAGENS[1]);
  var pages = [
    ['index.html', 'inicio', 'Início', 'portal saúde trabalhador'],
    ['como-notificar.html', 'como-notificar', 'Notifica Floripa – Saúde do Trabalhador', 'como notificar notificação ficha sinan celk cievs formulário'],
    ['acidentes.html', 'acidentes-de-trabalho', 'Acidentes de trabalho', 'acidente material biológico perfurocortante pep pack cat óbito'],
    ['doencas.html', 'doencas-do-trabalho', 'Doenças do trabalho', 'doença câncer dermatose voz ler dort pair pneumoconiose transtorno mental'],
    ['denuncias.html', 'denúncias', 'Denúncias', 'denúncia saúde trabalhador risco ambiente trabalho'],
    ['inspecoes.html', 'inspecoes', 'Inspeções', 'inspeção fiscalização risco ambiente'],
    ['legislacao.html', 'legislacao', 'Legislação', 'lei norma portaria protocolo'],
    ['materiais.html', 'materiais-e-cursos', 'Materiais e cursos', 'material curso capacitação guia'],
    ['contatos.html', 'contatos', 'Contatos', 'contato telefone email equipe'],
    ['dados.html', 'dados-e-indicadores', 'Dados e indicadores', 'dado indicador observatório estatística'],
    ['conheca.html', 'conheça-a-visat', 'Conheça a VISAT', 'visat vigilância missão atuação']
  ].map(function (p) {
    return Object.freeze({ file: p[0], slug: p[1], title: p[2], terms: p[3] });
  });
  Object.freeze(pages);

  var ownScript = document.currentScript;
  var routesOnly = ownScript && ownScript.hasAttribute('data-visat-apenas-rotas');
  var mode = routesOnly || new URLSearchParams(window.location.search).get('modo') === 'oficial'
    ? 'oficial' : 'replica';
  var menuDaFicha = !routesOnly && mode === 'oficial' && window.parent === window &&
    HOSPEDAGENS.indexOf(entrada.origin) >= 0 &&
    (entrada.pathname === notifica.pathname || entrada.pathname === new URL('ficha.html', notifica).pathname);
  var scriptURL = ownScript && ownScript.src ? new URL(ownScript.src, window.location.href) : null;
  // A raiz do próprio asset preserva subdiretórios do Pages e a raiz do Connect.
  var fallbackBase = new URL('./', window.location.href);
  if (/\/conteudo\/$/.test(fallbackBase.pathname)) fallbackBase = new URL('../', fallbackBase);
  var portalBase = scriptURL ? new URL('../', scriptURL) : fallbackBase;
  var localPaths = new Map();
  var officialPaths = new Map();
  var pageKeys = new Map();
  var legacyForms = new Set([
    new URL('../site-visat/consulta-sites.html', portalBase).href,
    new URL('site-visat/consulta-sites.html', PAGES_BASE).href
  ]);
  pages.forEach(function (page) {
    localPaths.set(new URL('conteudo/' + page.file, portalBase).pathname, page);
    officialPaths.set(SITES.pathname + page.slug, page);
    officialPaths.set(SITES_DRAFT.pathname + draftPageIds[page.slug] + '/preview', page);
    pageKeys.set(page.file, page);
    pageKeys.set(page.slug, page);
  });
  localPaths.set(new URL('index.html', portalBase).pathname, pages[0]);
  localPaths.set(portalBase.pathname, pages[0]);
  officialPaths.set(SITES.pathname.slice(0, -1), pages[0]);
  if (!routesOnly) {
    document.documentElement.setAttribute('data-modo', mode);
    if (menuDaFicha) document.documentElement.setAttribute('data-menu-ficha', '');
    window.VisatModo = mode;
  }

  function decodedPath(path) {
    try { return decodeURIComponent(path); } catch (e) { return path; }
  }

  function destination(page, hash, search) {
    var url = new URL('conteudo/' + page.file, portalBase);
    if (mode === 'oficial') url = new URL(encodeURIComponent(page.slug), SITES);
    var params = new URLSearchParams(search || '');
    if (page.slug === 'como-notificar') {
      if (hash === '#6e118d68a9ad5e2e_0') hash = ''; // marcador da incorporação antiga
      if (mode === 'oficial') {
        url = new URL(notifica.href);
        ['ficha', 'agravo', 'perfil'].forEach(function (nome) {
          if (params.get(nome)) url.searchParams.set(nome, params.get(nome));
        });
        url.hash = hash || '';
        return url.href;
      }
    }
    params.delete('modo');
    // Parâmetros da ficha legada não pertencem às páginas do portal.
    ['escopo', 'homologacao', 'paginaInteira', 'rotulosExames', 'authuser'].forEach(function (key) {
      params.delete(key);
    });
    url.search = params.toString();
    url.hash = hash || '';
    return url.href;
  }

  function pageURL(key, hash) {
    var page = pageKeys.get(key);
    return page ? destination(page, hash) : null;
  }

  function resolve(href, base) {
    if (typeof href !== 'string' || !href.trim() || href.trim().charAt(0) === '#') return null;
    var url;
    try { url = new URL(href, base || window.location.href); } catch (e) { return null; }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    var page = null;
    if (HOSPEDAGENS.indexOf(url.origin) >= 0 && url.pathname === notifica.pathname &&
        url.searchParams.get('modo') === 'oficial') page = pageKeys.get('como-notificar');
    if (!page && url.origin === portalBase.origin) page = localPaths.get(url.pathname);
    if (!page && url.origin === SITES.origin) {
      page = officialPaths.get(decodedPath(url.pathname).replace(/\/$/, ''));
    }
    // Caminhos completos, nunca apenas o nome final de uma URL externa.
    if (!page && legacyForms.has(url.origin + url.pathname)) page = pageKeys.get('como-notificar.html');
    if (!page) return null;
    return { page: page, href: destination(page, url.hash, url.search), target: mode === 'oficial' ? '_top' : '_self' };
  }

  function prepareLink(anchor) {
    if (!anchor || !anchor.getAttribute || anchor.hasAttribute('download')) return false;
    if (!anchor.matches || !anchor.matches('a[href]')) return false;
    // As saídas operacionais da rota Como notificar não podem voltar para ela.
    if (anchor.hasAttribute('data-visat-destino-direto') ||
        anchor.hasAttribute('data-fichas-replica') || anchor.hasAttribute('data-fichas-oficial') ||
        anchor.hasAttribute('data-fichas-operacionais')) return false;
    var result = resolve(anchor.getAttribute('href'));
    if (!result) return false;
    if (anchor.getAttribute('href') !== result.href) anchor.setAttribute('href', result.href);
    if (anchor.getAttribute('target') !== result.target) anchor.setAttribute('target', result.target);
    return true;
  }

  var observedRoots = new WeakSet();
  var styledRoots = new WeakSet();
  var loadedScripts = new Set();
  var pendingRoots = new Set();
  var refreshQueued = false;
  var resolveReady;
  var ready = new Promise(function (resolvePromise) { resolveReady = resolvePromise; });

  function styleRoot(root) {
    if (styledRoots.has(root)) return;
    styledRoots.add(root);
    var style = document.createElement('style');
    style.setAttribute('data-visat-modo-style', '');
    style.textContent = mode === 'oficial'
      ? (menuDaFicha ? '' : '[data-visat-moldura="cabecalho"],') + '[data-visat-navegacao],.so-replica{display:none!important}'
      : '.so-oficial{display:none!important}';
    (root === document ? (document.head || document.documentElement) : root).appendChild(style);
  }

  function queueRefresh(root) {
    pendingRoots.add(root);
    if (refreshQueued) return;
    refreshQueued = true;
    Promise.resolve().then(function () {
      refreshQueued = false;
      var roots = Array.from(pendingRoots);
      pendingRoots.clear();
      roots.forEach(refresh);
    });
  }

  function observe(root) {
    if (observedRoots.has(root)) return;
    observedRoots.add(root);
    if (typeof MutationObserver !== 'function') return;
    new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        if (mutation.type === 'attributes') {
          prepareLink(mutation.target);
          return;
        }
        Array.prototype.forEach.call(mutation.addedNodes, function (node) {
          if (node.nodeType === 1) queueRefresh(node);
        });
      });
    }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  }

  function hydrateTemplates(root) {
    if (!root.querySelectorAll) return;
    var templates = Array.from(root.querySelectorAll('template[shadowrootmode="open"]'));
    if (root.matches && root.matches('template[shadowrootmode="open"]')) templates.unshift(root);
    templates.forEach(function (template) {
      var host = template.parentElement;
      if (!host || host.shadowRoot || typeof host.attachShadow !== 'function') return;
      try {
        var shadow = host.attachShadow({ mode: 'open' });
        shadow.appendChild(template.content);
        template.remove();
      } catch (e) { /* Um elemento não compatível não impede os demais links. */ }
    });
  }

  function loadReplicaScripts(root) {
    if (mode !== 'replica' || !document.body || !root.querySelectorAll) return;
    var placeholders = Array.from(root.querySelectorAll('script[data-so-replica-src]'));
    if (root.matches && root.matches('script[data-so-replica-src]')) placeholders.unshift(root);
    placeholders.forEach(function (placeholder) {
      var source;
      try { source = new URL(placeholder.getAttribute('data-so-replica-src'), window.location.href); } catch (e) { return; }
      // Os scripts da réplica são assets locais conhecidos do portal.
      if (source.origin !== portalBase.origin || source.pathname.indexOf(portalBase.pathname + 'assets/') !== 0) return;
      if (loadedScripts.has(source.href)) return;
      loadedScripts.add(source.href);
      var alreadyLoaded = Array.from(document.querySelectorAll('script[src]')).some(function (script) {
        return script.src === source.href;
      });
      if (alreadyLoaded) return;
      var script = document.createElement('script');
      script.src = source.href;
      script.async = false;
      script.setAttribute('data-visat-replica-script', '');
      script.addEventListener('load', function () {
        refresh(document);
        document.dispatchEvent(new CustomEvent('visat:menu-ready', { detail: { mode: mode } }));
      }, { once: true });
      script.addEventListener('error', function () {
        placeholder.setAttribute('data-visat-load-error', '');
        document.dispatchEvent(new CustomEvent('visat:menu-error', { detail: { source: source.href } }));
      }, { once: true });
      document.body.appendChild(script);
    });
  }

  function refresh(root) {
    root = root || document;
    if (!root.querySelectorAll) return;
    hydrateTemplates(root);
    if (root === document || root.nodeType === 11) {
      styleRoot(root);
      observe(root);
    }
    if (root.matches && root.matches('a[href]')) { prepareLink(root); ocultarEndereco(root); }
    Array.prototype.forEach.call(root.querySelectorAll('a[href]'), function (link) {
      prepareLink(link);
      ocultarEndereco(link);
    });
    if (root.shadowRoot) refresh(root.shadowRoot);
    Array.prototype.forEach.call(root.querySelectorAll('*'), function (element) {
      if (element.shadowRoot) refresh(element.shadowRoot);
    });
    loadReplicaScripts(root);
  }

  window.VisatPortal = Object.freeze({
    mode: mode, pages: pages, url: pageURL, resolve: resolve,
    prepareLink: prepareLink, refresh: refresh, ready: ready
  });

  function showNavigationFallback(href) {
    var previous = document.querySelector('.visat-navegacao-aviso');
    if (previous) previous.remove();
    var notice = document.createElement('div');
    notice.className = 'visat-navegacao-aviso';
    notice.setAttribute('role', 'alert');
    notice.setAttribute('style', 'position:fixed;z-index:10000;bottom:16px;left:16px;right:16px;' +
      'max-width:40rem;margin:auto;padding:16px;background:#E6F6FD;color:#0A1F5C;' +
      'border:1px solid #0079B8;border-radius:6px;box-shadow:0 2px 12px #112c4533');
    var message = document.createElement('p');
    message.textContent = 'O navegador bloqueou a abertura da nova aba. Use o link abaixo para continuar.';
    var link = document.createElement('a');
    link.href = href;
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.setAttribute('data-visat-destino-direto', '');
    link.textContent = 'Abrir página em nova aba';
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Fechar aviso';
    close.setAttribute('style', 'margin-left:16px');
    close.addEventListener('click', function () { notice.remove(); });
    notice.append(message, link, close);
    document.body.appendChild(notice);
    link.focus();
  }

  function navegarPorClique(event, anchor) {
    if (mode !== 'oficial' || !event.isTrusted || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    if (window.self === window.top) return; // Fora de um quadro, a navegação nativa basta.
    event.preventDefault();
    irAoTopo(anchor.href);
  }

  function irAoTopo(href) {
    try {
      window.top.location.href = href;
      return;
    } catch (error) { /* O sandbox do Sites pode impedir a navegação do quadro pai. */ }
    var popup;
    try {
      // Com noopener em window.open, o retorno também é null quando a abertura
      // funciona. Abrir vazio e remover opener antes de navegar permite detectar
      // bloqueio sem conceder à página de destino acesso à janela original.
      popup = window.open('about:blank', '_blank');
      if (popup) {
        popup.opener = null;
        popup.location.href = href;
        return;
      }
    } catch (error) {
      if (popup) popup.close();
    }
    showNavigationFallback(href);
  }

  // Sem href, o navegador não exibe o endereço da hospedagem ao passar o mouse ou focar o item.
  // Vale para as entradas do Notifica Floripa e os arquivos do portal; os demais links não mudam.
  function ocultarEndereco(anchor) {
    if (!anchor.closest || !anchor.closest('main') || anchor.hasAttribute('data-visat-destino-direto')) return;
    var endereco = anchor.href;
    var url;
    try { url = new URL(endereco); } catch (e) { return; }
    if (!/^https?:$/.test(url.protocol) || anchor.getAttribute('href').charAt(0) === '#') return;
    var interna = resolve(endereco);
    if (interna ? interna.page.slug !== 'como-notificar' :
        url.origin !== portalBase.origin && url.origin !== PAGES_BASE.origin) return;
    // Os guias que abrem em outra aba usam o endereço divulgado; o download precisa da mesma origem.
    if (!interna && mode === 'oficial' && HOSPEDAGENS.indexOf(url.origin) >= 0 && !anchor.hasAttribute('download')) {
      endereco = HOSPEDAGENS[1] + url.pathname + url.search + url.hash;
    }
    anchor.removeAttribute('href');
    anchor.setAttribute('role', 'link');
    anchor.tabIndex = 0;
    anchor.style.cursor = 'pointer';
    function abrir(event, novaAba) {
      event.preventDefault();
      if (interna && !novaAba && mode === 'oficial' && window.self !== window.top) {
        irAoTopo(endereco);
        return;
      }
      // Um link temporário conserva a aba de destino e o download do link original.
      var link = document.createElement('a');
      link.href = endereco;
      if (anchor.hasAttribute('download')) link.download = anchor.getAttribute('download');
      link.target = novaAba ? '_blank' : anchor.target;
      link.rel = novaAba ? 'noopener' : anchor.rel;
      link.setAttribute('data-visat-destino-direto', '');
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    anchor.addEventListener('click', function (event) { abrir(event, event.ctrlKey || event.metaKey || event.shiftKey); });
    anchor.addEventListener('auxclick', function (event) { if (event.button === 1) abrir(event, true); });
    anchor.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.repeat) abrir(event, event.ctrlKey || event.metaKey);
    });
  }

  // Inclui links acrescentados depois do carregamento e dentro de shadow roots.
  // A fase de propagação respeita preventDefault dos controles da própria página.
  document.addEventListener('click', function (event) {
    var path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
    for (var i = 0; i < path.length; i++) {
      var node = path[i];
      if (node && node.matches && node.matches('a[href]')) {
        if (prepareLink(node)) navegarPorClique(event, node);
        break;
      }
    }
  });

  // Controles dos cartões, listas e fichas. Os campos de texto e seletores têm teclado próprio.
  function iniciarTeclado() {
    const principal = document.querySelector('main');
    if (!principal) return;
    const ficha = !!document.getElementById('ficha');
    const notifica = !!principal.querySelector('.perfis [data-perfil]');
    const opcoes = 'summary, a:is([href],[role="link"]), button';
    const horizontal = principal.hasAttribute('data-setas-horizontais');
    const sequencia = opcoes + ', :is(h2,h3)[tabindex="-1"]';
    const titulos = 'details > summary, .pack-item[open] > .pack-body > .pack-faixa > .pack-recolher';
    const cartoes = titulos + ', a.atalho-inicial, a.cartao-visat, .canais a.canal, .channels > a';
    const buscaPortal = '.visat-pesquisa input';
    const buscaNrs = '#legislacao-nrs-busca';
    const resultados = '#visat-pesquisa-resultados';
    const normas = '#legislacao-nrs-lista';
    function filtrar(el) {
      if (!el || el.disabled || el.closest('[hidden], [inert], [aria-hidden="true"], dialog:not([open])')) return false;
      // O título de uma seção fechada continua visível, mas o conteúdo dela não.
      const contexto = el.matches('details > summary') ? el.parentElement.parentElement : el;
      return !contexto?.closest('details:not([open])') && el.getClientRects().length &&
        getComputedStyle(el).visibility === 'visible';
    }
    const lista = (raiz, seletor) => raiz ? Array.from(raiz.querySelectorAll(seletor)).filter(filtrar) : [];
    const caixa = el => el.closest('.chip') || el;
    function focar(el) {
      el.focus({preventScroll:true});
      // Na sequência horizontal, mantenha o foco longe das barras fixas do portal.
      const bloco = horizontal && principal.contains(el) ? 'center' : 'nearest';
      caixa(el).scrollIntoView({block:bloco, inline:'nearest'});
    }

    function expandir(painel, abrir) {
      if (painel.open === abrir) return;
      painel.open = abrir;
      // Quando o PACK abre, o botão de recolher substitui a miniatura.
      const recolher = abrir && painel.matches('.pack-item') && painel.querySelector('.pack-faixa > .pack-recolher');
      focar(recolher || painel.querySelector(':scope > summary'));
    }

    function navegarTitulo(e, el) {
      // A grade de riscos usa o eixo horizontal para seleção. Listas usam o vertical.
      const [abrir, fechar] = el.closest('.riscos-cartoes') ?
        ['ArrowDown', 'ArrowUp'] : ['ArrowRight', 'ArrowLeft'];
      if (e.key === abrir || e.key === fechar) {
        e.preventDefault();
        expandir(el.closest('details'), e.key === abrir);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.repeat) e.preventDefault();
        return;
      }
      // Percorre também os subtítulos que ficaram visíveis, sem intercalar links.
      const itens = lista(principal,titulos);
      const i = itens.indexOf(el);
      if (i < 0) return;
      e.preventDefault();
      const passo = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      const indice = e.key === 'Home' ? 0 : e.key === 'End' ? itens.length - 1 :
        (i + passo + itens.length) % itens.length;
      focar(itens[indice]);
    }

    // Considera as posições atuais, inclusive quando filtros ou painéis mudam a grade.
    function destino(itens, atual, tecla, origem) {
      const i = itens.indexOf(atual);
      if (i < 0 || !itens.length) return;
      if (tecla === 'Home') return itens[0];
      if (tecla === 'End') return itens[itens.length - 1];
      if (tecla === 'ArrowRight' || tecla === 'ArrowLeft') {
        const delta = tecla === 'ArrowRight' ? 1 : -1;
        return itens[(i + delta + itens.length) % itens.length];
      }
      const direcao = tecla === 'ArrowDown' ? 1 : -1;
      const r = caixa(atual).getBoundingClientRect();
      let proximo, melhor = Infinity;
      for (const el of itens) {
        const p = caixa(el).getBoundingClientRect();
        const dy = (p.top - r.top) * direcao;
        if (dy < Math.max(5, Math.min(r.height, p.height) / 2)) continue;
        const dx = Math.abs((p.left + p.width / 2) - (r.left + r.width / 2));
        const custo = dy + dx * 0.45;
        if (custo < melhor) { proximo = el; melhor = custo; }
      }
      if (proximo) return proximo;
      if (direcao < 0 && filtrar(origem)) return origem;
      return itens[i + direcao];
    }

    const estilo = document.createElement('style');
    estilo.textContent = `
      main :is(a:is([href],[role="link"]),button):focus-visible, .visat-pesquisa a:focus-visible,
      .indice-blocos button:focus-visible {
        outline: 3px solid #0079b8 !important;
        outline-offset: 2px;
      }
      @layer cartoes-visat {
        html body main :is(a.atalho-inicial,a.cartao-visat,details > summary,.channels > a),
        .visat-pesquisa a, .indice-blocos button, main .canais a.canal {
          scroll-margin-block: 12px;
        }
        /* O foco e o mouse realçam o cartão inteiro, sem uma moldura no texto. */
        html body .replica-conteudo main :is(a.atalho-inicial,a.cartao-visat,details > summary):is(:hover,:focus-visible),
        main[data-setas-horizontais]:not([data-foco-teclado]) :is(button,a):hover,
        main[data-setas-horizontais]:is([data-foco-teclado],:not(:has(:is(button,a):hover))) :is(button,a):focus-visible,
        html body .visat-pesquisa a:focus-visible,
        html body .indice-blocos .indice-lista button:focus-visible,
        html body .grade-chips .chip:has(input:focus-visible) {
          background-color: #e5f3fc !important;
          color: #0a1f5c !important;
          border-color: #0079b8 !important;
          box-shadow: inset 0 3px #0079b8 !important;
          outline: none !important;
        }
        html body .replica-conteudo main details:has(> summary:is(:hover,:focus-visible)) {
          border-color: #0079b8 !important;
        }
        html body .replica-conteudo main :is(a.atalho-inicial,a.cartao-visat,summary):is(:hover,:focus-visible) > :is(.icone-atalho,.ag-ic) {
          color: white !important;
          background: #0a1f5c !important;
        }
        html body main .canais a.canal:is(:hover,:focus-visible) {
          color: white !important;
          background: #005884 !important;
          box-shadow: inset 0 3px #52c5f5 !important;
          outline: none !important;
        }
        /* A própria expansão do details determina a direção do indicador. */
        html body .replica-conteudo main details:not(.pack-ref-lista) > summary {
          list-style: none !important;
          position: relative !important;
        }
        html body .replica-conteudo main details:not(.pack-ref-lista) > summary::-webkit-details-marker {
          display: none !important;
        }
        html body .replica-conteudo main details:not(.pack-ref-lista,.pack-item) > summary {
          padding-right: 38px !important;
        }
        html body .replica-conteudo main details:not(.pack-ref-lista) > summary::after,
        html body .replica-conteudo main .pack-item[open] .pack-faixa > .pack-name::before {
          content: "" !important;
          display: inline-block !important;
          width: 8px !important;
          height: 8px !important;
          box-sizing: content-box !important;
          border: solid #0079b8 !important;
          border-width: 0 2px 2px 0 !important;
          transform: rotate(-45deg) !important;
          position: absolute !important;
          inset: calc(50% - 5px) 18px auto auto !important;
          margin: 0 !important;
          background: none !important;
          pointer-events: none;
        }
        html body .replica-conteudo main details[open]:not(.pack-ref-lista) > summary::after,
        html body .replica-conteudo main .pack-item[open] .pack-faixa > .pack-name::before {
          transform: translateY(-2px) rotate(45deg) !important;
        }
        html body .replica-conteudo main .pack-item:not([open]) > summary::after {
          inset: auto 12px 12px auto !important;
        }
        html body .replica-conteudo main .pack-item[open] .pack-faixa > .pack-name::before {
          position: static !important;
          margin-right: 10px !important;
        }
        html body .replica-conteudo main details:has(> summary:focus-visible),
        html body .replica-conteudo main a:is(.atalho-inicial,.cartao-visat):focus-visible {
          box-shadow: 0 0 0 1px #0079b8 !important;
        }
        @media (forced-colors: active) {
          html body .replica-conteudo main :is(a:is([href],[role="link"]),button,details > summary):focus-visible,
          html body .grade-chips .chip:has(input:focus-visible), html body .visat-pesquisa a:focus-visible {
            outline: 3px solid Highlight !important;
            outline-offset: -3px;
          }
        }
      }
    `;
    if (!notifica) document.head.append(estilo);

    // Em Denúncias, o ponteiro parado não deve manter uma segunda caixa realçada.
    if (horizontal) {
      document.addEventListener('keydown', e => {
        if (['Tab','ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(e.key)) {
          principal.toggleAttribute('data-foco-teclado', true);
        }
      }, true);
      const usarMouse = () => principal.removeAttribute('data-foco-teclado');
      principal.addEventListener('pointermove', usarMouse);
      principal.addEventListener('pointerdown', usarMouse);
    }

    function opcoesIniciais() {
      if (horizontal) return lista(principal,sequencia);
      const grupo = lista(principal,cartoes);
      return grupo.length ? grupo : lista(principal,opcoes);
    }

    // Quando o Sites exibe o quadro depois do carregamento, aguardar o primeiro desenho visível.
    const inicial = notifica ? principal.querySelector('.perfis button.ativo') :
      ficha ? null : opcoesIniciais()[0];
    if (inicial && !location.hash && document.activeElement === document.body) {
      const observador = new IntersectionObserver(entradas => {
        if (!entradas.some(e => e.isIntersecting)) return;
        observador.disconnect();
        if (document.activeElement === document.body && window.scrollY < 2 && !document.querySelector('dialog[open]')) {
          inicial.focus({preventScroll:true});
        }
      });
      observador.observe(inicial);
      for (const evento of ['pointerdown','keydown','focusin']) {
        document.addEventListener(evento, () => observador.disconnect(), {once:true,capture:true});
      }
    }

    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing ||
          !['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End',' ','Enter','Escape'].includes(e.key)) return;
      const el = e.composedPath()[0];
      if (!(el instanceof HTMLElement) || el.isContentEditable) return;
      // Os links e as referências do PACK só são ativados por clique ou Enter.
      if (el.matches('a:is([href],[role="link"]), .pack-ref-link, .pack-ref-alvo') && (e.key === ' ' || e.key === 'Enter')) {
        if (e.key === ' ' || e.repeat) e.preventDefault();
        return;
      }
      if (el.closest('dialog,.pack-lupa-area,[role="dialog"]') || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        if (ficha || notifica || e.repeat || !el.matches(opcoes)) return;
        const painel = principal.contains(el) && el.closest('details[open]');
        const busca = el.closest(resultados) ? document.querySelector(buscaPortal) :
          el.closest(normas) ? document.querySelector(buscaNrs) : null;
        if (painel) { e.preventDefault(); expandir(painel,false); }
        else if (filtrar(busca)) { e.preventDefault(); focar(busca); }
        return;
      }
      let itens, origem;
      const menu = el.closest('.nav');
      const grade = el.closest('.grade-chips');
      const listaNrs = el.closest(normas);
      if (menu && menu.getRootNode().host?.hasAttribute('data-visat-moldura')) {
        if (e.key === 'ArrowDown' && el.matches('button[aria-expanded="false"]')) el.click();
        itens = lista(menu,'a:is([href],[role="link"]),button');
      } else if (notifica) {
        return; // Perfis e agravos já usam a ordem das etapas.
      } else if (grade && el.matches('.chip input')) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) el.closest('label.chip').click();
          return;
        }
        itens = lista(grade,'.chip input');
      } else if (el.closest('.indice-blocos')) {
        itens = lista(el.closest('.indice-blocos'),'button');
      } else if (ficha) {
        return;
      } else if (el.matches(buscaPortal + ',' + buscaNrs)) {
        if (e.key !== 'ArrowDown') return;
        const grupo = document.querySelector(el.matches(buscaPortal) ? resultados : normas);
        const primeiro = lista(grupo,'a:is([href],[role="link"])')[0];
        if (primeiro) { e.preventDefault(); focar(primeiro); }
        return;
      } else if (el.closest(resultados)) {
        itens = lista(el.closest(resultados),'a:is([href],[role="link"])');
        origem = document.querySelector(buscaPortal);
      } else if (horizontal && principal.contains(el) && el.matches(sequencia)) {
        // Em Denúncias, percorra títulos e ações na ordem do texto. ↑ e ↓ apenas rolam.
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') return;
        itens = opcoesIniciais();
      } else if (el === document.body || el === document.documentElement) {
        if (horizontal) {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        } else if (!e.key.startsWith('Arrow') || window.scrollY > 1 || location.hash) return;
        const escolhas = opcoesIniciais();
        if (escolhas.length) {
          e.preventDefault();
          focar(escolhas[e.key === 'ArrowLeft' ? escolhas.length - 1 : 0]);
        }
        return;
      } else if (principal.contains(el) && el.matches(opcoes)) {
        if (el.matches(titulos)) return navegarTitulo(e,el);
        if (listaNrs) {
          itens = lista(listaNrs,'a:is([href],[role="link"])');
          origem = document.querySelector(buscaNrs);
        } else if (el.matches(cartoes)) {
          itens = lista(el.parentElement,'a:is([href],[role="link"])');
          if (el.closest('.atalhos-iniciais')) origem = document.querySelector(buscaPortal);
        } else itens = lista(principal,opcoes);
      } else return;

      // O índice apenas desloca a ficha até o bloco escolhido.
      if (e.key === 'ArrowDown' && el.matches('.indice-lista button')) {
        e.preventDefault();
        if (!e.repeat) el.click();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.repeat && el.matches('.indice-lista button')) e.preventDefault();
        return;
      }
      const proximo = destino(itens,el,e.key,origem);
      if (proximo && proximo !== el) {
        e.preventDefault();
        focar(proximo);
      }
    });
  }

  function start() {
    if (!routesOnly) refresh(document);
    var footer = document.querySelector('[data-visat-moldura="rodape"]');
    var credit = footer && footer.shadowRoot && footer.shadowRoot.querySelector('p.credito');
    if (credit) {
      var creditos = [
        'Equipe VISAT',
        'Construção e validação técnica:',
        'Flávia Soares da Cruz; Kenny Del Hoyo; Luana Camargo Vieira; Mariana Dal Ri; Milena Godinho Sabino; Patrícia Vieira Marques; Ricardo Camargo Vieira.',
        'Concepção e desenvolvimento: Tuany Flesch Pereira.',
        '',
        'Obs.: A concepção do Portal VISAT é de Tuany Flesch Pereira. Para reproduzir ou adaptar o projeto, solicite autorização prévia.'
      ].join('\n');
      var details = document.createElement('details');
      details.className = 'credito';
      var summary = document.createElement('summary');
      summary.setAttribute('aria-label', 'Créditos de desenvolvimento');
      summary.setAttribute('data-autoria', creditos);
      var icone = document.createElement('span');
      icone.setAttribute('aria-hidden', 'true');
      icone.textContent = 'i';
      summary.append(icone);
      var name = document.createElement('span');
      name.textContent = creditos;
      details.append(summary, name);
      credit.replaceWith(details);
    }
    if (!routesOnly) iniciarTeclado();
    resolveReady(window.VisatPortal);
    document.dispatchEvent(new CustomEvent('visat:ready', { detail: { mode: mode } }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
