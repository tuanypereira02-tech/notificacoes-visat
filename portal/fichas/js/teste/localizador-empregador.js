/*
 * localizador-empregador.js — Localizador cruzado da empresa/empregador (VISAT/SMS Florianópolis)
 *
 * Qualquer dado já conhecido, em qualquer ordem, filtra os demais:
 *   CNPJ (completo ou raiz) · nome · CNAE (código da TB_CNAE do Sinan) · município · CEP · bairro · endereço · número.
 * A busca usa as bases estáticas VISAT e Receita Federal. O preenchimento
 * cadastral pelo CNPJ é compartilhado com autopreenchimento.js.
 */
(function () {
  'use strict';

  // Resolve os arquivos de apoio a partir da URL deste próprio script.
  // Isso preserva os caminhos em GitHub Pages, Posit Connect e incorporações.
  var VISAT_SCRIPT_SRC = document.currentScript && document.currentScript.src || '';
  function visatCarregarJsonApoio(arquivo, versao, remoto) {
    var urls = [];
    if (remoto && window.VISAT_REPLICA_SEM_ENVIO) {
      // Uma revisão imutável permite homologar o índice antes de atualizar o Pages.
      var revisaoPrevia = new URLSearchParams(location.search).get('baseCnpjPrevia');
      if (/^[a-f0-9]{40}$/.test(revisaoPrevia || '')) {
        urls.push(new URL(arquivo, 'https://raw.githubusercontent.com/tuanypereira02-tech/notificacoes-visat/' + revisaoPrevia + '/site-visat/data/').href);
      } else {
        urls.push(new URL(arquivo, 'https://tuanypereira02-tech.github.io/notificacoes-visat/site-visat/data/').href);
      }
    }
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
            cache: 'no-cache',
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

  var MAX_LISTA = 4;
    var ALIAS = {
    cnpj: ['cnpj'], nome: ['empresa', 'empresaNome', 'razao'], cnae: ['cnae'],
    mun: ['munEmp'], ibge: ['ibgeEmp'], uf: ['ufEmp'], cep: ['cepEmp'],
    bairro: ['bairroEmp', 'bairro'], end: ['endEmp', 'endereco'], num: ['numEmp', 'numero'], comp: ['compEmp']
  };
  var ROTULO = { uf: 'UF', mun: 'Município', cnpj: 'CNPJ', nome: 'Nome', cnae: 'CNAE', cep: 'CEP', bairro: 'Bairro', end: 'Endereço', num: 'Número' };
  var TIPOS_LOG = /^(RUA|R|AVENIDA|AV|RODOVIA|ROD|SERVIDAO|SERV|TRAVESSA|TV|ESTRADA|EST|ALAMEDA|AL|PRACA|PC|VIA|BECO|LARGO|CAMINHO|GENERAL|DOUTOR|DR|PROFESSOR|PROF)$/;

  /* ---------- utilidades ---------- */
  function norm(t) {
    return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  }
  function digitos(v) { return String(v || '').replace(/\D/g, ''); }
  function normalizarCnpj(t) { return String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function titulo(t) { return window.visatTitulo ? window.visatTitulo(t) : t; }
  function fmtCnpj(n) { return n.replace(/^([A-Z0-9]{2})([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]{4})(\d{2})$/, '$1.$2.$3/$4-$5'); }
  function fmtCep(n) { return n && n.length === 8 ? n.slice(0, 5) + '-' + n.slice(5) : n; }
  function campo(raiz, chaves) {
    for (var i = 0; i < chaves.length; i++) {
      var el = raiz.querySelector('[data-key="' + chaves[i] + '"]');
      if (el) return el;
    }
    return null;
  }
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function disparar(c) {
    c.dispatchEvent(new Event('input', { bubbles: true }));
    c.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function escrever(c, v) {
    if (!c) return;
    c.value = v == null ? '' : String(v);
    disparar(c);
  }

  /* ---------- atividade: palavras do dia a dia -> descrição da TB_CNAE ---------- */
  var SINONIMOS = {
    PANIF: ['PADARIA'], PADAR: ['PADARIA'], CONFEI: ['CONFEITARIA'], ACADEM: ['CONDICIONAMENTO FISICO', 'FISICO CORPORAL', 'DESPORTIV', 'GINASTICA'],
    GINAS: ['DESPORTIV', 'CONDICIONAMENTO FISICO', 'FISICO CORPORAL'], SUPERM: ['SUPERMERCADO', 'MERCADORIAS EM GERAL'], MERCAD: ['MERCADORIAS EM GERAL', 'MINIMERCADO', 'SUPERMERCADO'],
    CONSTRU: ['CONSTRUCAO', 'EDIFICACOES', 'OBRAS'], OBRA: ['OBRAS', 'EDIFICACOES'], HOSPIT: ['HOSPITALAR'], CLINIC: ['AMBULATORIAL', 'CLINICA'],
    RESTAU: ['RESTAURANTE'], LANCHO: ['LANCHONETE'], FARMAC: ['FARMACEUTIC'], DROGAR: ['FARMACEUTIC'], OFICIN: ['MANUTENCAO E REPARACAO'],
    MECANI: ['MANUTENCAO E REPARACAO'], POSTO: ['COMBUSTIVE'], COMBUS: ['COMBUSTIVE'], ESCOLA: ['ENSINO', 'EDUCACAO'], COLEGI: ['ENSINO'],
    CRECHE: ['CRECHE', 'EDUCACAO INFANTIL'], CONDOM: ['CONDOMINIO'], TRANSP: ['TRANSPORTE'], LIMPEZ: ['LIMPEZA'], FAXIN: ['LIMPEZA'],
    SEGURA: ['VIGILANCIA', 'SEGURANCA'], VIGIL: ['VIGILANCIA'], ACOUG: ['CARNES'], SALAO: ['CABELEIREIRO'], CABELE: ['CABELEIREIRO'],
    HOTEL: ['HOTEIS', 'ALOJAMENTO'], POUSAD: ['ALOJAMENTO', 'HOTEIS'], BANCO: ['BANCOS', 'BANCARI'], LABORA: ['LABORATORI'],
    PREFEI: ['ADMINISTRACAO PUBLICA'], ODONT: ['ODONTOLOG'], DENTIS: ['ODONTOLOG'], FRIGOR: ['ABATE', 'FRIGORIFIC'], PESCA: ['PESCA'],
    ELETRIC: ['ELETRIC'], CALL: ['TELEATENDIMENTO'], TELEMA: ['TELEATENDIMENTO'], LAVAND: ['LAVANDERIA'], GRAFIC: ['IMPRESSAO', 'GRAFIC']
  };
  var VAZIAS = { DE: 1, DA: 1, DO: 1, DAS: 1, DOS: 1, E: 1, LTDA: 1, ME: 1, EPP: 1, SA: 1, EIRELI: 1 };
  function alternativas(p) {
    var r = p.length >= 6 ? p.slice(0, 5) : p;
    var alt = [r];
    Object.keys(SINONIMOS).forEach(function (k) { if (p.indexOf(k) === 0 || (k.length >= 5 && k.indexOf(p) === 0 && p.length >= 4)) alt = alt.concat(SINONIMOS[k]); });
    return alt;
  }
  // Texto livre (ex.: "panificadora") combina com a descrição da atividade (ex.: "...PRODUTOS DE PADARIA...").
  function atividadeCombina(texto, descricao) {
    var palavras = norm(texto).split(' ').filter(function (p) { return p.length >= 3 && !VAZIAS[p]; });
    if (!palavras.length) return false;
    descricao = norm(descricao);
    return palavras.every(function (p) { return alternativas(p).some(function (a) { return descricao.indexOf(a) >= 0; }); });
  }
  window.visatAtividadeCombina = atividadeCombina;
  function classesPorTexto(texto) {
    if (!tabelaCnae) return null;
    var cods = {};
    var n = 0;
    tabelaCnae.classes.forEach(function (x) { if (atividadeCombina(texto, x[2])) { cods[x[0]] = 1; n++; } });
    return n && n <= 40 ? cods : null;
  }

  /* ---------- base: empresas já cadastradas pela VISAT (data/empresas-visat.json) ---------- */
  var baseUnica = null;

  function carregarBase() {
    if (!baseUnica) {
      baseUnica = Promise.all([
        visatCarregarJsonApoio('empresas-visat.json', '20261127-cnpj-assets-1'),
        visatCarregarJsonApoio('cnae-correspondencias.json', '20261117-ibge')
          .catch(function () { return { subclasses: {} }; })
      ]).then(function (res) { return preparar(res[0], res[1].subclasses || {}); })
        .catch(function () {
          // A base da Receita continua disponível se faltar a lista da VISAT.
          baseUnica = preparar([], {});
          return baseUnica;
        });
    }
    return baseUnica;
  }
  // Registro de origem: [cnpj, fantasia, razão, -, município, UF, Matriz/Filial, CNAE, logradouro, número, complemento, bairro, CEP, divergente]
  function preparar(lista, corr) {
    // Map preserva a ordem de inserção (objeto ordenaria chaves numéricas, como os códigos CNAE).
    var cnaes = new Map(), bairros = new Map(), logs = new Map(), muns = new Map();
    function idx(d, v) { if (!d.has(v)) d.set(v, d.size); return d.get(v); }
    var regs = lista.map(function (x) {
      return [String(x[0]), x[1] && x[1] !== x[2] ? x[1] : '', x[2] || x[1] || '', idx(cnaes, String(x[7] || '')), [],
        digitos(x[12]), idx(bairros, x[11] || ''), idx(logs, x[8] || ''), x[9] || '', x[10] || '',
        /filial/i.test(x[6]) ? 2 : 1, '', idx(muns, (x[4] || '') + '|' + (x[5] || ''))];
    });
    var d = { registros: regs, cnaes: Array.from(cnaes.keys()), bairros: Array.from(bairros.keys()), logradouros: Array.from(logs.keys()),
      municipios: Array.from(muns.keys()).map(function (m) { return m.split('|'); }),
      situacoes: { A: 'Ativa', S: 'Suspensa', I: 'Inapta', B: 'Baixada', N: 'Nula' } };
    d.cnaeSinan = d.cnaes.map(function (sub) { return ((corr[sub.padStart(7, '0')] || {}).codigos) || []; });
    d.nomes = regs.map(function (r) { return norm(r[1] + ' ' + r[2]); });
    d.bairrosN = d.bairros.map(norm);
    d.logsN = d.logradouros.map(norm);
    d.munsN = d.municipios.map(function (m) { return norm(m[0]); });
    return d;
  }
  var arquivosReceita = new Map();
  function carregarReceita(nome, versao) {
    if (!arquivosReceita.has(nome)) {
      arquivosReceita.set(nome, visatCarregarJsonApoio('cnpj-floripa/' + nome, versao, true)
        .catch(function (erro) { arquivosReceita.delete(nome); throw erro; }));
    }
    return arquivosReceita.get(nome);
  }

  function carregarPrioridade() {
    return carregarReceita('prioridade.json').catch(function () { return { ordem: [], cadastro: {} }; });
  }

  window.visatCadastroPrioritario = async function (cnpj) {
    return (await carregarPrioridade()).cadastro[cnpj];
  };

  function ordenarEmpresas(prioridade, locais, receita, f) {
    var termo = f.nome.join(' ');
    var porCnpj = new Map();
    var ranks = new Map();
    var aliases = new Map();
    prioridade.ordem.forEach(function (grupo, posicao) {
      grupo.ids.forEach(function (id, desempate) {
        if (!ranks.has(id)) ranks.set(id, [posicao, desempate]);
        if (grupo.termos.some(function (alias) { return norm(alias).includes(termo); })) {
          if (!aliases.has(id)) aliases.set(id, [posicao, desempate]);
        }
      });
    });

    locais.concat(receita).forEach(function (item) { if (!porCnpj.has(item.c)) porCnpj.set(item.c, item); });
    Object.entries(prioridade.cadastro).forEach(function ([cnpj, r]) {
      if (f.cnpj && !cnpj.startsWith(f.cnpj) || f.bairro && !norm(r.ba).includes(f.bairro) ||
          f.mun && norm(r.mu) !== f.mun || f.uf && norm(r.uf) !== f.uf) return;
      if (aliases.has(cnpj) || aliases.has(cnpj.slice(0, 8)) ||
          norm(r.rs).includes(termo) || norm(r.nf).includes(termo)) {
        if (!porCnpj.has(cnpj)) porCnpj.set(cnpj, { c: cnpj, rs: r.rs, nf: r.nf, ba: r.ba });
      }
    });

    function posicao(item) {
      var raiz = item.c.slice(0, 8);
      return aliases.get(item.c) || ranks.get(raiz) || ranks.get(item.c) || [Infinity, 0];
    }
    return Array.from(porCnpj.values()).sort(function (a, b) {
      const orgao = orgaoBuscado(termo);
      if (orgao) {
        const rank = item => item.c === orgao[3] ? 0 : item.c.startsWith(orgao[2]) ? 1 : 2;
        if (rank(a) !== rank(b)) return rank(a)-rank(b);
      }
      var pa = posicao(a), pb = posicao(b);
      return pa[0] - pb[0] || pa[1] - pb[1] || a.rs.localeCompare(b.rs, 'pt-BR') || a.c.localeCompare(b.c);
    });
  }

  const orgaos = [
    [['SECRETARIA MUNICIPAL DE SAUDE','SECRETARIA MUNICIPAL SAUDE','SMS','PREFEITURA','PMF'],'MUNICIPIO DE FLORIANOPOLIS','82892282','82892282000739'],
    [['SECRETARIA MUNICIPAL DE EDUCACAO','SECRETARIA MUNICIPAL EDUCACAO'],'MUNICIPIO DE FLORIANOPOLIS','82892282','82892282000909'],
    [['SES','SECRETARIA DE ESTADO DA SAUDE'],'SECRETARIA DE ESTADO DA SAUDE','82951245'],
    [['SED'],'SECRETARIA DE ESTADO DA EDUCACAO','82951328'],
    [['PMSC','POLICIA MILITAR'],'POLICIA MILITAR DO ESTADO DE SANTA CATARINA','83931550'],
    [['UFSC'],'UNIVERSIDADE FEDERAL DE SANTA CATARINA','83899526'],
    [['HU','EBSERH'],'EMPRESA BRASILEIRA DE SERVICOS HOSPITALARES','15126437','15126437003401']
  ];
  function orgaoBuscado(termo) { return orgaos.find(orgao => orgao[0].includes(termo)); }

  async function buscarReceita(f) {
    var termo = f.nome.join(' ');
    var orgao = orgaoBuscado(termo);
    if (orgao) termo = orgao[1];
    var indice = await carregarReceita('indice.json');
    if ((f.mun && f.mun !== 'FLORIANOPOLIS') || (f.uf && f.uf !== 'SC')) return [];
    var registros;
    if (indice.busca) {
      var caminho = indice.busca[termo.slice(0, 2).trim().toLowerCase()];
      if (!caminho) return [];
      registros = await carregarReceita(caminho, indice.gerado_em);
    } else {
      // Durante a primeira publicação, o Pages ainda pode servir o índice anterior.
      var letra = /^[0-9]/.test(termo) ? '0-9' : termo[0].toLowerCase();
      var prefixo = termo.slice(0, 2).trim().toLowerCase();
      var caminhos = (indice.nomes[letra] || []).filter(function (nome) {
        return nome === letra + '.json' || nome === letra + '-' + prefixo + '.json';
      });
      var partes = await Promise.all(caminhos.map(function (nome) { return carregarReceita(nome, indice.gerado_em); }));
      registros = Object.values(Object.assign({}, ...partes));
    }
    return registros.filter(function (r) {
      var nomes = r.n || [norm(r.rs), norm(r.nf)];
      return nomes.some(function (n) { return n.includes(termo); }) &&
        (!f.cnpj || r.c.startsWith(f.cnpj)) && (!f.bairro || norm(r.ba).includes(f.bairro));
    });
  }

  var tabelaCnae = null;
  function descricaoCnae(cod) {
    if (!tabelaCnae) return '';
    var it = tabelaCnae.classes.find(function (x) { return x[0] === cod; });
    return it ? it[2] : '';
  }

  /* ---------- filtros a partir dos campos ---------- */
  function lerFiltros(c) {
    var f = {};
    var cnpj = normalizarCnpj(c.cnpj && c.cnpj.value);
    if (cnpj) f.cnpj = cnpj;
    var nome = norm(c.nome && c.nome.value);
    if (nome) f.nome = nome.split(' ');
    var cnae = String(c.cnae && c.cnae.value || '').match(/^\s*(\d{2})\.?(\d{2})-?(\d)(\d{2})?/);
    if (cnae) f.cnae = cnae[4] ? cnae.slice(1, 5).join('') : cnae.slice(1, 4).join('');
    else if (norm(c.cnae && c.cnae.value).replace(/[^A-Z]/g, '').length >= 4) f.cnae = 'T:' + (c.cnae.value || '');
    var cep = digitos(c.cep && c.cep.value);
    if (cep) f.cep = cep;
    var bairro = norm(c.bairro && c.bairro.value);
    if (bairro) f.bairro = bairro;
    var end = norm(c.end && c.end.value).split(' ').filter(function (p) { return p && !TIPOS_LOG.test(p); });
    if (end.length) f.end = end;
    var num = norm(c.num && c.num.value);
    if (num) f.num = num;
    var mun = norm(String(c.mun && c.mun.value || '').split('/')[0]);
    if (mun.length >= 3) f.mun = mun;
    if (c.uf?.value) f.uf = norm(c.uf.value);
    return f;
  }
  function filtrar(d, f, ignorar, livre) {
    var regs = d.registros, out = [];
    var usa = function (k) { return f[k] && k !== ignorar; };
    var bairros = null, logs = null, cnaesOk = null;
    if (usa('bairro')) bairros = d.bairrosN.map(function (b) { return b.indexOf(f.bairro) >= 0; });
    if (usa('end')) logs = d.logsN.map(function (l) { return f.end.every(function (p) { return l.indexOf(p) >= 0; }); });
    if (usa('cnae')) {
      var porTexto = f.cnae.indexOf('T:') === 0 ? classesPorTexto(f.cnae.slice(2)) : null;
      if (f.cnae.indexOf('T:') === 0 && !porTexto) cnaesOk = null; // texto ainda sem atividade reconhecida
      else cnaesOk = d.cnaes.map(function (sub, i) {
        if (porTexto) return (d.cnaeSinan[i] || []).some(function (s2) { return porTexto[s2]; });
        return f.cnae.length === 7 ? sub === f.cnae : (d.cnaeSinan[i] || []).indexOf(f.cnae) >= 0;
      });
    }
    // Nome com palavra de atividade (ex.: "panificadora") também encontra empresas por essa atividade.
    var nomeAtiv = null;
    if (usa('nome')) {
      var cl = classesPorTexto(f.nome.join(' '));
      if (cl) nomeAtiv = d.cnaes.map(function (sub, i) { return (d.cnaeSinan[i] || []).some(function (s2) { return cl[s2]; }); });
    }
    // Município e número sozinhos não bastam para listar empresas.
    if (!livre && !Object.keys(f).some(function (k) { return k !== 'num' && k !== 'uf' && k !== 'mun' && k !== ignorar; })) return [];
    var munsOk = usa('mun') ? d.munsN.map(function (m) { return m === f.mun || f.mun.indexOf(m) === 0; }) : null;
    for (var i = 0; i < regs.length; i++) {
      var r = regs[i];
      if (munsOk && !munsOk[r[12]] || f.uf && norm(d.municipios[r[12]][1]) !== f.uf) continue;
      if (usa('cnpj') && r[0].indexOf(f.cnpj) !== 0) continue;
      if (usa('cep') && r[5].indexOf(f.cep) !== 0) continue;
      if (bairros && !bairros[r[6]]) continue;
      if (logs && !logs[r[7]]) continue;
      if (usa('num') && norm(r[8]) !== f.num) continue;
      var sec = false;
      if (cnaesOk && !cnaesOk[r[3]]) {
        sec = r[4].some(function (s) { return cnaesOk[s]; });
        if (!sec) continue;
      }
      var pont = 1;
      if (usa('nome')) {
        var n = d.nomes[i];
        var alvo = f.nome.join(' ');
        if (f.nome.every(function (p) { return n.indexOf(p) >= 0; })) {
          pont = (norm(r[1]) === alvo || norm(r[2]) === alvo) ? 4 : (norm(r[1]).indexOf(alvo) === 0 || norm(r[2]).indexOf(alvo) === 0) ? 3 : 2;
        } else if (nomeAtiv && (nomeAtiv[r[3]] || r[4].some(function (s2) { return nomeAtiv[s2]; }))) {
          pont = 1; // encontrada pela atividade
        } else continue;
      }
      if (sec) pont -= 0.25;
      out.push({ i: i, p: pont, sec: sec, ativ: pont === 1 && usa('nome') });
    }
    out.sort(function (a, b) { return b.p - a.p; });
    return out;
  }

  /* ---------- painel ---------- */
  function configurar(raiz, principal = false) {
    const aliases = principal ? {
      cnpj: ['cnpjPrincipal', 'cnpjPrinc'], nome: ['empresaPrincipal','razaoPrincipal','razaoPrinc'],
      cnae: ['cnaePrincipal','cnaePrinc']
    } : ALIAS;
    var c = {};
    Object.keys(aliases).forEach(function (k) { c[k] = campo(raiz, aliases[k]); });
    if (!c.cnpj || (!principal && !c.nome) || c.cnpj.dataset.visatLocalizador) return;
    c.cnpj.dataset.visatLocalizador = '1';

    var lista = el('ul', 'visat-loc-lista');
    lista.setAttribute('aria-label', 'Empresas encontradas');
    var mais = el('button', 'visat-loc-mais', 'Mostrar mais');
    mais.type = 'button';
    mais.hidden = true;
    var sugestoes = el('div', 'visat-lista-apoio visat-loc-sugestoes');
    sugestoes.dataset.visatSemJanela = '1';
    sugestoes.hidden = true;
    sugestoes.append(lista, mais);
    var avisoMunicipio = el('small', 'visat-loc-aviso-municipio');
    avisoMunicipio.setAttribute('role', 'status');
    c.cnpj.after(avisoMunicipio);

    var pesquisaExterna = el('div', 'visat-loc-pesquisa-externa');
    pesquisaExterna.hidden = true;
    var termoPesquisa = '';
    var orientacao = el('p', null, 'Empresa não encontrada na base de Florianópolis. Pesquise o CNPJ e cole no campo CNPJ:');
    orientacao.setAttribute('role', 'status');
    var botoesPesquisa = el('div', 'visat-loc-pesquisa-botoes');
    function linkPesquisa(rotulo, href) {
      var link = el('a', 'btn', rotulo);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.dataset.variant = 'outline';
      return link;
    }
    var google = linkPesquisa('Pesquisar no Google', 'https://www.google.com/search');
    var casa = linkPesquisa('Pesquisar na Casa dos Dados', 'https://casadosdados.com.br/solucao/cnpj/pesquisa-avancada');
    var avisoCopia = el('p', 'visat-loc-aviso-municipio');
    avisoCopia.setAttribute('role', 'status');
    botoesPesquisa.append(google, casa);
    pesquisaExterna.append(orientacao, botoesPesquisa, avisoCopia);
    if (c.nome) c.nome.after(pesquisaExterna);
    casa.addEventListener('click', function () {
      avisoCopia.textContent = '';
      var nome = c.nome.value.trim();
      if (!nome || !navigator.clipboard?.writeText) return;
      navigator.clipboard.writeText(nome).then(function () {
        if (!pesquisaExterna.hidden && c.nome.value.trim() === nome) {
          avisoCopia.textContent = 'Nome copiado – cole no campo de busca do site';
        }
      }).catch(function () {});
    });

    var base = null, escolhido = null, limite = MAX_LISTA, espera = null, aplicando = false;
    var campoAtivo = null, revisao = 0;

    function fecharSugestoes() {
      campoAtivo = null;
      sugestoes.hidden = true;
    }

    function abrirNoCampo(input) {
      campoAtivo = input;
      input.after(sugestoes);
      sugestoes.hidden = true;
    }

    function garantirBase() {
      if (base) return Promise.resolve(base);
      var carga = window.visatCarregarCnae ? window.visatCarregarCnae().then(function (t) { tabelaCnae = t; }).catch(function () {}) : Promise.resolve();
      return Promise.all([carregarBase(), carga]).then(function (res) {
        base = res[0] || preparar([], {});
        return base;
      });
    }

    function limparLista() {
      sugestoes.hidden = true;
      lista.replaceChildren();
      mais.hidden = true;
      pesquisaExterna.hidden = true;
      avisoCopia.textContent = '';
    }

    function atualizar(evento) {
      if (aplicando) return;
      if (evento?.isTrusted && evento.type === 'input') {
        limite = MAX_LISTA;
        if (evento.target === c.nome) escolhido = null;
      }
      revisao++;
      pesquisaExterna.hidden = true;
      sugestoes.hidden = true;
      clearTimeout(espera);
      espera = setTimeout(executar, 180);
    }

    async function executar() {
      var consulta = ++revisao;
      var f = lerFiltros(c);
      if (escolhido && normalizarCnpj(c.cnpj.value) === escolhido) return;
      escolhido = null;
      avisoMunicipio.textContent = '';
      limparLista();
      if (!Object.keys(f).length || f.cnpj?.length === 14) return;
      if (campoAtivo === c.nome && (!f.nome || f.nome.join('').length < 3 && !orgaoBuscado(f.nome.join(' ')))) return;
      var d = await garantirBase();
      if (consulta !== revisao || !c.cnpj.isConnected) return;
      var res = filtrar(d, f);
      if (campoAtivo !== c.nome || !f.nome) {
        if (res.length) desenhar(d, res);
        return;
      }
      var locais = res.map(function (item) {
        var r = d.registros[item.i];
        return { c: r[0], rs: r[2], nf: r[1], ba: d.bairros[r[6]], registro: r };
      });
      var falhaIndice = false;
      var [prioridade, receita] = await Promise.all([
        carregarPrioridade(),
        buscarReceita(f).catch(function () { falhaIndice = true; return []; })
      ]);
      if (consulta !== revisao || campoAtivo !== c.nome) return;
      ordenarEmpresas(prioridade, locais, receita, f).slice(0, 10).forEach(function (r) {
        var li = el('li');
        var texto = r.rs + (r.nf && r.nf !== r.rs ? ' (' + r.nf + ')' : '');
        var botao = el('button', 'visat-loc-item', [texto, fmtCnpj(r.c), r.ba].filter(Boolean).join(' – '));
        botao.type = 'button';
        botao.addEventListener('pointerdown', function (evento) { evento.preventDefault(); });
        botao.addEventListener('click', function () {
          if (r.registro) selecionar(d, r.registro, texto);
          else if (escolherCnpj(r.c, texto) && r.ba) c.cnpj.dispatchEvent(new CustomEvent('visat:bairro-sugerido', { detail: r.ba }));
        });
        li.append(botao);
        lista.append(li);
      });
      sugestoes.hidden = !lista.childElementCount;
      if (!lista.childElementCount) {
        if (falhaIndice) avisoMunicipio.textContent = 'Base de Florianópolis indisponível. Informe o CNPJ para buscar os dados.';
        else {
          termoPesquisa = c.nome.value.trim();
          google.href = 'https://www.google.com/search?q=CNPJ+' + encodeURIComponent(termoPesquisa);
          pesquisaExterna.hidden = false;
        }
      }
    }

    function selos(d, r, x) {
      var s = [];
      if (r[11]) s.push([d.situacoes[r[11]] || r[11], r[11] === 'A' ? 'ok' : 'alerta']);
      if (r[10]) s.push([r[10] === 1 ? 'Matriz' : 'Filial', '']);
      if (x.sec) s.push(['CNAE secundário', 'alerta']);
      if (x.ativ) s.push(['Pela atividade', '']);
      if (window.visatCnpjValido && !window.visatCnpjValido(r[0])) s.push(['CNPJ a conferir', 'alerta']);
      return s;
    }

    function desenhar(d, res) {
      res.slice(0, campoAtivo === c.nome ? 10 : limite).forEach(function (x) {
        var r = d.registros[x.i];
        var li = el('li');
        var b = el('button', 'visat-loc-item');
        b.type = 'button';
        b.addEventListener('pointerdown', function (evento) { evento.preventDefault(); });
        var porNome = campoAtivo === c.nome;
        var rotulo = r[2] + (r[1] && r[1] !== r[2] ? ' (' + r[1] + ')' : '');
        var nome = el('span', 'visat-loc-nome', porNome ? [rotulo, fmtCnpj(r[0]), d.bairros[r[6]]].filter(Boolean).join(' – ') : titulo(r[1] || r[2]));
        var subs = d.cnaeSinan[r[3]] || [];
        var cnaeTxt = subs.length === 1 ? subs[0] + ' – ' + titulo(descricaoCnae(subs[0])) : d.cnaes[r[3]] ? 'CNAE ' + d.cnaes[r[3]] : '';
        var m = d.municipios[r[12]] || [];
        var local = [titulo(d.bairros[r[6]]), m[0] ? titulo(m[0]) + '/' + m[1] : ''].filter(Boolean).join(' · ');
        var linha2 = el('span', 'visat-loc-linha', 'CNPJ ' + fmtCnpj(r[0]));
        var end = [titulo(d.logradouros[r[7]]), r[8], r[9] && titulo(r[9]), fmtCep(r[5])].filter(Boolean).join(', ');
        var linha3 = el('span', 'visat-loc-linha', [cnaeTxt, end].filter(Boolean).join(' · '));
        var sel = el('span', 'visat-loc-selos');
        selos(d, r, x).forEach(function (s) { sel.append(el('span', 'visat-loc-selo ' + s[1], s[0])); });
        if (local) nome.append(el('span', 'visat-loc-local', local));
        b.append(nome);
        if (!porNome) b.append(sel, linha2, linha3);
        b.addEventListener('click', function () { selecionar(d, r, rotulo); });
        li.append(b);
        lista.append(li);
      });
      sugestoes.hidden = !campoAtivo || !lista.childElementCount;
      mais.hidden = campoAtivo === c.nome || res.length <= limite;
      mais.textContent = 'Mostrar mais (' + Math.min(MAX_LISTA, res.length - limite) + ' de ' + (res.length - limite).toLocaleString('pt-BR') + ' restantes)';
    }

    function escolherCnpj(cnpj, nome) {
      var atual = normalizarCnpj(c.cnpj.value);
      if (atual && !cnpj.startsWith(atual)) {
        avisoMunicipio.textContent = 'Confira o CNPJ já informado antes de selecionar outra empresa.';
        return false;
      }
      aplicando = true;
      try {
        escolhido = cnpj;
        if (c.nome && nome) escrever(c.nome, nome);
        escrever(c.cnpj, fmtCnpj(cnpj));
      } finally {
        aplicando = false;
      }
      fecharSugestoes();
      limparLista();
      avisoMunicipio.textContent = '';
      c.cnpj.focus();
      return true;
    }

    function selecionar(d, r, nome) {
      if (!escolherCnpj(r[0], nome)) return;
      var subs = d.cnaeSinan[r[3]] || [];
      var m = d.municipios[r[12]] || [];
      var valores = {
        cnae: subs.length === 1 ? subs[0] + ' – ' + descricaoCnae(subs[0]) : '',
        cep: fmtCep(r[5]), bairro: titulo(d.bairros[r[6]]), end: titulo(d.logradouros[r[7]]),
        num: r[8], comp: titulo(r[9]), mun: titulo(m[0]), uf: m[1],
        nome: titulo(r[2] || r[1])
      };
      Object.keys(valores).forEach(function (chave) {
        if (c[chave] && !c[chave].value.trim() && valores[chave]) escrever(c[chave], valores[chave]);
      });
    }

    // Lista do CNAE restrita pelos demais dados (lógica conjunta de preenchimento).
    if (c.cnae) contextos.set(c.cnae, function () {
      var f = lerFiltros(c);
      delete f.cnae;
      if (!Object.keys(f).some(function (k) { return k !== 'num' && k !== 'uf' && k !== 'mun'; })) return null;
      return garantirBase().then(function (d) {
        if (!d) return null;
        var contagem = {}, total = 0;
        filtrar(d, f).forEach(function (x) {
          total++;
          var r = d.registros[x.i];
          [r[3]].concat(r[4]).forEach(function (ci) { (d.cnaeSinan[ci] || []).forEach(function (s) { contagem[s] = (contagem[s] || 0) + 1; }); });
        });
        return { total: total, contagem: contagem, rotulo: Object.keys(f).map(function (k) { return ROTULO[k].toLowerCase(); }).join(', ') };
      });
    });

    // Bairro: lista ao digitar as primeiras letras, só com bairros que têm empresas compatíveis com os outros dados.
    if (c.bairro) (function () {
      var listaB = null, esperaB = null;
      function fechar() { if (listaB) listaB.remove(); listaB = null; }
      function abrir() {
        var termo = norm(c.bairro.value);
        if (!termo) { fechar(); return; }
        garantirBase().then(function (d) {
          if (!d || norm(c.bairro.value) !== termo) return;
          var f = lerFiltros(c);
          delete f.bairro;
          var cont = {};
          filtrar(d, f, null, true).forEach(function (x) {
            var bi = d.registros[x.i][6], b = d.bairros[bi];
            if (!b) return;
            var n = d.bairrosN[bi];
            if (n.indexOf(termo) === 0 || n.indexOf(' ' + termo) >= 0) cont[b] = (cont[b] || 0) + 1;
          });
          var itens = Object.keys(cont).sort(function (a, b) {
            var pa = norm(a).indexOf(termo) === 0 ? 0 : 1, pb = norm(b).indexOf(termo) === 0 ? 0 : 1;
            return pa - pb || cont[b] - cont[a];
          }).slice(0, 12);
          fechar();
          if (!itens.length) return;
          listaB = el('div', 'visat-lista-apoio');
          var p = el('p', null, 'Bairros com empresas compatíveis' + (f.mun ? ' em ' + titulo(String(c.mun.value).split(/[\/–-]/)[0].trim()) : '') + '.');
          p.setAttribute('role', 'status');
          var ul = el('ul');
          itens.forEach(function (b) {
            var li = el('li');
            var bt = el('button', 'btn', titulo(b) + ' · ' + cont[b] + (cont[b] === 1 ? ' empresa' : ' empresas'));
            bt.type = 'button';
            bt.dataset.variant = 'outline';
            bt.addEventListener('pointerdown', function (e) { e.preventDefault(); });
            bt.addEventListener('click', function () { fechar(); escrever(c.bairro, titulo(b)); c.bairro.focus(); });
            li.append(bt);
            ul.append(li);
          });
          listaB.append(p, ul);
          listaB.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); fechar(); c.bairro.focus(); } });
          c.bairro.after(listaB);
        });
      }
      c.bairro.setAttribute('autocomplete', 'visat-sem-preenchimento');
      c.bairro.addEventListener('input', function (e) { if (!e.isTrusted) return; clearTimeout(esperaB); esperaB = setTimeout(abrir, 150); });
      c.bairro.addEventListener('focus', function () { if (norm(c.bairro.value) && !escolhido) abrir(); });
      c.bairro.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') fechar();
        if (e.key === 'ArrowDown' && listaB) { e.preventDefault(); var b = listaB.querySelector('button'); if (b) b.focus(); }
      });
      c.bairro.parentElement.addEventListener('focusout', function (e) { if (!c.bairro.parentElement.contains(e.relatedTarget)) fechar(); });
    })();

    mais.addEventListener('pointerdown', function (evento) { evento.preventDefault(); });
    mais.addEventListener('click', function () { limite += MAX_LISTA; executar(); });
    ['cnpj', 'nome', 'cnae', 'mun', 'cep', 'bairro', 'end', 'num'].forEach(function (k) {
      if (!c[k]) return;
      var input = c[k];
      input.addEventListener('input', function (evento) {
        if (evento.isTrusted && document.activeElement === input) abrirNoCampo(input);
        atualizar(evento);
      });
      input.addEventListener('change', function (evento) {
        if (input === c.nome && !pesquisaExterna.hidden && input.value.trim() === termoPesquisa) return;
        atualizar(evento);
      });
      input.addEventListener('keydown', function (evento) {
        if (evento.key === 'Escape' && campoAtivo === input) {
          fecharSugestoes();
          pesquisaExterna.hidden = true;
        }
      });
      input.parentElement.addEventListener('focusout', function (evento) {
        if (campoAtivo === input && !input.parentElement.contains(evento.relatedTarget)) fecharSugestoes();
      });
    });
    // Carrega a base ao primeiro foco no bloco, antes da digitação.
    c.cnpj.addEventListener('focus', garantirBase, { once: true });
    if (c.nome) c.nome.addEventListener('focus', function () {
      if (c.mun?.value && c.cnae?.value || principal && c.cnae?.value) {
        abrirNoCampo(c.nome);
        executar();
      } else garantirBase();
    });
    ['nome', 'cnae', 'cep', 'bairro', 'end'].forEach(function (k) { if (c[k]) c[k].addEventListener('input', function () { limite = MAX_LISTA; }); });
  }

  var contextos = new WeakMap();
  window.visatCnaesCompativeis = function (input) {
    var fn = contextos.get(input);
    return fn ? fn() : null;
  };

  /* ---------- montagem ---------- */
  var agendado = null;
  function examinar() {
    clearTimeout(agendado);
    agendado = setTimeout(function () {
      document.querySelectorAll('[data-key="cnpj"]:not([data-visat-localizador])').forEach(function (cnpj) {
        var raiz = cnpj.closest('.acidente-inline, form, [class*="inline"]') || cnpj.closest('.screen') || document;
        configurar(raiz);
        configurar(raiz, true);
      });
    }, 400);
  }
  function iniciar() {
    new MutationObserver(examinar).observe(document.body, { childList: true, subtree: true });
    examinar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
