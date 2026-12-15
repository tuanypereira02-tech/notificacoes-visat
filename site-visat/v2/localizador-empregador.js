/*
 * localizador-empregador.js — Localizador cruzado (portado da versão anterior para a ficha v2) da empresa/empregador (VISAT/SMS Florianópolis)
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
  // Bases: dados da ficha (config.js: dados) e base regional da Receita (config.js: receita)
  function visatCarregarJsonApoio(arquivo, versao) {
    var CFG = window.NOTIFICA_CONFIG || {};
    var url = /^cnpj-floripa\//.test(arquivo)
      ? (CFG.receita || ((CFG.dados || 'data') + '/cnpj-floripa')).replace(/\/$/, '') + '/' + arquivo.slice(13)
      : (CFG.dados || 'data') + '/' + arquivo;
    // O cruzamento é gerado na preparação do portal e compartilhado pela ficha original.
    if (arquivo === 'empresas-regiao.json' && CFG.dados === '../data') url = '../../portal/fichas/data/' + arquivo;
    if (versao) url += (url.indexOf('?') < 0 ? '?' : '&') + 'v=' + encodeURIComponent(versao);
    return fetch(url, { cache: versao ? 'default' : 'no-cache', credentials: 'omit' }).then(function (resposta) {
      if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
      if (!arquivo.endsWith('.jsonl')) return resposta.json();
      return resposta.text().then(function (texto) { texto = texto.trimEnd(); return texto ? texto.split('\n').map(function (l) { return JSON.parse(l); }) : []; });
    });
  }

  // Funções de apoio compartilhadas (mesmas da versão anterior)
  function tituloApoio(t) {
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
  window.visatTitulo = window.visatTitulo || tituloApoio;
  function cnpjValidoApoio(c) {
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

  window.visatCnpjValido = window.visatCnpjValido || cnpjValidoApoio;
  var consultaTabelaCnaeApoio = null;
  window.visatCarregarCnae = window.visatCarregarCnae || function () {
    if (!consultaTabelaCnaeApoio) consultaTabelaCnaeApoio = visatCarregarJsonApoio('cnae-sinan.json').catch(function (e) { consultaTabelaCnaeApoio = null; throw e; });
    return consultaTabelaCnaeApoio;
  };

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
    return String(t == null ? '' : t).normalize('NFD').replace(/\p{M}/gu, '')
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
        visatCarregarJsonApoio('empresas-visat.json', '20261127-cnpj-assets-1').catch(() => []),
        visatCarregarJsonApoio('cnae-correspondencias.json', '20261117-ibge').catch(() => ({})),
        carregarPrioridade(),
        visatCarregarJsonApoio('empresas-regiao.json').catch(() => ({}))
      ]).then(([lista, corr, prioridade, sobreposicoes]) => {
        // Uma unidade por CNPJ. A ficha específica prevalece sobre a lista histórica da VISAT.
        const registros = new Map(lista.map(r => [r[0], r]));
        for (const [cnpj, r] of Object.entries(prioridade.cadastro)) {
          registros.set(cnpj, [cnpj, r.nf, r.rs, '', r.mu, r.uf, String(r.mf) === '2' ? 'Filial' : String(r.mf) === '1' ? 'Matriz' : '',
            r.cp, [r.tl, r.l].filter(Boolean).join(' '), r.n, r.co, r.ba, r.cep]);
        }
        // Corrigir antes dos filtros impede que um CEP antigo recupere a filial errada.
        for (const [cnpj, campos] of Object.entries(sobreposicoes || {})) {
          const r = registros.get(cnpj);
          if (!r || !Array.isArray(campos)) continue;
          const [bairro, ibge, tipo, cnae, cep, rua, numero] = campos;
          if (!MUNICIPIOS[ibge]) continue;
          registros.set(cnpj, [cnpj, r[1], r[2], r[3], norm(MUNICIPIOS[ibge]), 'SC',
            String(tipo) === '2' ? 'Filial' : 'Matriz', cnae, rua, numero, '', bairro, cep]);
        }
        const linhas = [...registros.values()];
        const dados = preparar(linhas, corr.subclasses || {});
        dados.linhas = linhas;
        return dados;
      });
    }
    return baseUnica;
  }
  window.visatEmpresasLista = async () => (await carregarBase()).linhas;
  // Registro de origem: [cnpj, fantasia, razão, -, município, UF, Matriz/Filial, CNAE, logradouro, número, complemento, bairro, CEP, divergente]
  function codigosAtividade(sub, corr) {
    if (!/^\d{6,7}$/.test(sub)) return [];
    const codigo = sub.padStart(7, '0');
    return window.VisatCnae?.codigosSinan(codigo, corr) || corr?.[codigo]?.codigos || [];
  }
  function preparar(lista, corr) {
    // Map preserva a ordem de inserção (objeto ordenaria chaves numéricas, como os códigos CNAE).
    var cnaes = new Map(), bairros = new Map(), logs = new Map(), muns = new Map();
    function idx(d, v) { if (!d.has(v)) d.set(v, d.size); return d.get(v); }
    var regs = lista.map(function (x) {
      return [String(x[0]), x[1] && x[1] !== x[2] ? x[1] : '', x[2] || x[1] || '', idx(cnaes, String(x[7] || '')), [],
        digitos(x[12]), idx(bairros, x[11] || ''), idx(logs, x[8] || ''), x[9] || '', x[10] || '',
        /filial/i.test(x[6]) ? 2 : /matriz/i.test(x[6]) ? 1 : 0, '', idx(muns, (x[4] || '') + '|' + (x[5] || ''))];
    });
    var d = { registros: regs, cnaes: Array.from(cnaes.keys()), bairros: Array.from(bairros.keys()), logradouros: Array.from(logs.keys()),
      municipios: Array.from(muns.keys()).map(function (m) { return m.split('|'); }),
      situacoes: { A: 'Ativa', S: 'Suspensa', I: 'Inapta', B: 'Baixada', N: 'Nula' } };
    d.correspondencias = corr;
    d.cnaeSinan = d.cnaes.map(sub => codigosAtividade(sub, corr));
    d.nomes = regs.map(function (r) { return norm(r[1] + ' ' + r[2]); });
    d.bairrosN = d.bairros.map(norm);
    d.logsN = d.logradouros.map(norm);
    d.munsN = d.municipios.map(function (m) { return cidadeNormal(m[0]); });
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

  const MUNICIPIOS = {
    '4205407': 'Florianópolis', '4216602': 'São José', '4211900': 'Palhoça',
    '4202305': 'Biguaçu', '4215703': 'Santo Amaro da Imperatriz',
    '4206009': 'Governador Celso Ramos', '4201208': 'Antônio Carlos',
    '4200606': 'Águas Mornas', '4217253': 'São Pedro de Alcântara'
  };
  const cidadeNormal = v => norm(v).replace(/^BALNEARIO DE PICARRAS$/, 'BALNEARIO PICARRAS');
  const regiao = new Map(Object.values(MUNICIPIOS).map(nome => [norm(nome), nome]));

  function proximidade(item) {
    if (norm(item.uf) !== 'SC') return 3;
    const cidade = norm(item.mu);
    return cidade === 'FLORIANOPOLIS' ? 0 : regiao.has(cidade) ? 1 : 2;
  }
  function atendeEndereco(r, f) {
    if (f.cnpj && !r.c.startsWith(f.cnpj) || f.uf && norm(r.uf) !== f.uf ||
        f.mun && cidadeNormal(r.mu) !== cidadeNormal(f.mun) || f.bairro && !norm(r.ba).includes(f.bairro) ||
        f.cep && !digitos(r.cep).startsWith(f.cep) || f.num && norm(r.n) !== f.num) return false;
    if (f.end && !f.end.every(p => norm(r.l).includes(p))) return false;
    if (!f.cnae) return true;
    const sub = String(r.cp || '').padStart(7, '0');
    if (f.cnae.startsWith('T:') && !f.classes) return true;
    if (f.cnae.length === 7 && !f.classes) return sub === f.cnae;
    return codigosAtividade(sub, f.corr).some(c => f.classes ? f.classes[c] : c === f.cnae);
  }
  function doBloco(row) {
    const [c, rs, nf, ba, ibge, mf, cp, cep, l, n] = row;
    return {c, rs, nf, ba, ibge, mf, cp, cep, l, n, mu: MUNICIPIOS[ibge], uf: 'SC'};
  }
  function doCadastro(d, r) {
    const [mu, uf] = d.municipios[r[12]];
    return { c: r[0], rs: r[2], nf: r[1], ba: d.bairros[r[6]], uf, mu,
      cp: d.cnaes[r[3]], cep: r[5], l: d.logradouros[r[7]], n: r[8], co: r[9], mf: r[10], registro: r };
  }
  function arquivoCnpj(indice, cnpj) {
    const prefixo = cnpj.slice(0, 3).toLowerCase();
    return indice.registros[prefixo] || indice.registros[prefixo.slice(0, 2)];
  }

  // Os registros têm ordem estável por CNPJ. O mesmo limite inferior encontra
  // tanto um documento completo como a primeira unidade de uma raiz.
  function inicioCnpj(linhas, chave) {
    let inicio = 0, fim = linhas.length;
    while (inicio < fim) {
      const meio = Math.floor((inicio + fim) / 2);
      if (linhas[meio][0] < chave) inicio = meio + 1;
      else fim = meio;
    }
    return inicio;
  }

  async function porCnpj(cnpj) {
    const indice = await carregarReceita('indice.json').catch(() => null);
    const arquivo = indice?.formato === 3 && arquivoCnpj(indice, cnpj);
    if (arquivo) {
      const registros = await carregarReceita(arquivo, indice.gerado_em).catch(() => []);
      const linha = registros[inicioCnpj(registros, cnpj)];
      if (linha?.[0] === cnpj) return doBloco(linha);
    }
    const prioritario = await window.visatCadastroPrioritario(cnpj);
    if (prioritario) return { ...prioritario, c: cnpj };
    // A lista pública da VISAT também tem endereços completos no formato anterior.
    const d = await carregarBase();
    const r = d.registros.find(row => row[0] === cnpj);
    return r ? doCadastro(d, r) : null;
  }
  window.visatCadastroReceitaLocal = porCnpj;
  function correspondeAoNome(item, palavras) {
    const nome = norm([item.nf, item.rs].join(' '));
    return palavras.every(palavra => nome.includes(palavra));
  }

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

    receita.concat(locais).forEach(function (item) {
      if (!porCnpj.has(item.c) && window.visatCnpjValido(item.c) && atendeEndereco(item, f)) porCnpj.set(item.c, item);
    });
    Object.entries(prioridade.cadastro).forEach(function ([cnpj, r]) {
      const item = { ...r, c: cnpj };
      if (porCnpj.has(cnpj) || !window.visatCnpjValido(cnpj) || !atendeEndereco(item, f)) return;
      const nome = norm(r.rs + ' ' + r.nf);
      if (aliases.has(cnpj) || aliases.has(cnpj.slice(0, 8)) || f.nome.every(p => nome.includes(p))) {
        porCnpj.set(cnpj, item);
      }
    });

    function posicao(item) {
      var raiz = item.c.slice(0, 8);
      return aliases.get(item.c) || aliases.get(raiz) || ranks.get(raiz) || ranks.get(item.c) || [Infinity, 0];
    }
    function relevancia(item) {
      const fantasia = norm(item.nf), razao = norm(item.rs);
      if (fantasia === termo || razao === termo) return 0;
      if (fantasia.startsWith(termo) || razao.startsWith(termo)) return 1;
      if (fantasia.includes(termo) || razao.includes(termo)) return 2;
      return 3;
    }
    const peloNome = new Set();
    for (const item of porCnpj.values()) {
      if (aliases.has(item.c) || aliases.has(item.c.slice(0, 8)) || correspondeAoNome(item, f.nome)) {
        peloNome.add(item.c);
      }
    }
    const orgao = orgaoBuscado(termo);
    return Array.from(porCnpj.values()).sort(function (a, b) {
      if (orgao) {
        const rank = item => item.c === orgao[3] ? 0 : item.c.startsWith(orgao[2]) ? 1 : 2;
        if (rank(a) !== rank(b)) return rank(a)-rank(b);
      }
      var pa = posicao(a), pb = posicao(b);
      return Number(peloNome.has(b.c)) - Number(peloNome.has(a.c)) ||
        pa[0] - pb[0] || pa[1] - pb[1] ||
        proximidade(a) - proximidade(b) || relevancia(a) - relevancia(b) ||
        Number(String(b.mf) === '1') - Number(String(a.mf) === '1') ||
        a.rs.localeCompare(b.rs, 'pt-BR') || a.c.localeCompare(b.c);
    });
  }

  const orgaos = [
    [['SECRETARIA MUNICIPAL DE SAUDE','SECRETARIA MUNICIPAL SAUDE','SMS','PREFEITURA','PMF'],'MUNICIPIO DE FLORIANOPOLIS','82892282','82892282000739'],
    [['SECRETARIA MUNICIPAL DE EDUCACAO','SECRETARIA MUNICIPAL EDUCACAO'],'MUNICIPIO DE FLORIANOPOLIS','82892282','82892282000909'],
    [['SES','SECRETARIA DE ESTADO DA SAUDE'],'SECRETARIA DE ESTADO DA SAUDE','82951245'],
    [['SED'],'SECRETARIA DE ESTADO DA EDUCACAO','82951328'],
    [['PMSC','POLICIA MILITAR'],'POLICIA MILITAR DO ESTADO DE SANTA CATARINA','83931550'],
    [['UFSC'],'UNIVERSIDADE FEDERAL DE SANTA CATARINA','83899526'],
    [['BANCO DO BRASIL','BB'],'BANCO DO BRASIL','00000000'],
    [['CAIXA ECONOMICA','CAIXA ECONOMICA FEDERAL','CEF'],'CAIXA ECONOMICA FEDERAL','00360305'],
    [['CORREIOS','ECT'],'EMPRESA BRASILEIRA DE CORREIOS E TELEGRAFOS','34028316'],
    [['PRATIQUE','ACADEMIA PRATIQUE'],'REDE PRATIQUE','08072295'],
    [['KOERICH','LOJAS KOERICH'],'EUGENIO RAULINO KOERICH','86184074'],
    [['SAO JOAO','FARMACIAS SAO JOAO','FARMACIA SAO JOAO'],'COMERCIO DE MEDICAMENTOS BRAIR','88212113'],
    [['HU','HU UFSC','EBSERH'],'EMPRESA BRASILEIRA DE SERVICOS HOSPITALARES','15126437','15126437003401']
  ];
  function orgaoBuscado(termo) { return orgaos.find(orgao => orgao[0].includes(termo)); }

  async function candidatosDaPalavra(indice, palavra) {
    const prefixo = palavra.slice(0, 2).toLowerCase();
    const caminhos = prefixo.length === 2
      ? [indice.palavras[prefixo]].filter(Boolean)
      : [...new Set(Object.entries(indice.palavras).filter(([p]) => p.startsWith(prefixo)).map(([, nome]) => nome))];
    const listas = await Promise.all(caminhos.map(nome => carregarReceita(nome, indice.gerado_em)));
    const ids = new Set();
    for (const tabela of listas) for (const [token, deltas] of tabela) {
      if (!token.startsWith(palavra)) continue;
      // A chave numérica tem 12 dígitos (raiz + ordem); os literais incluem o DV.
      let anterior = 0;
      for (const valor of deltas.split(' ')) {
        if (valor.startsWith('!')) ids.add(valor.slice(1));
        else {
          anterior += parseInt(valor, 36);
          ids.add(String(anterior).padStart(12, '0'));
        }
      }
    }
    return ids;
  }

  async function buscarPalavras(indice, palavras, filtros, ativa) {
    const conjuntos = await Promise.all([...new Set(palavras)].map(p => candidatosDaPalavra(indice, p)));
    if (!ativa()) return [];
    conjuntos.sort((a, b) => a.size - b.size);
    const porArquivo = new Map(), frequencias = new Map();
    for (const id of conjuntos[0]) {
      if (!conjuntos.every(c => c.has(id)) || filtros.cnpj && !id.startsWith(filtros.cnpj.slice(0, id.length))) continue;
      const arquivo = arquivoCnpj(indice, id);
      if (!arquivo) continue;
      if (!porArquivo.has(arquivo)) porArquivo.set(arquivo, new Set());
      const raiz = id.slice(0, 8);
      porArquivo.get(arquivo).add(raiz);
      frequencias.set(raiz, (frequencias.get(raiz) || 0) + 1);
    }
    // O limite de resultados não deve favorecer os menores CNPJs em detrimento das redes.
    const tamanho = new Map();
    for (const [nome, raizes] of porArquivo) {
      let maior = 0;
      for (const raiz of raizes) maior = Math.max(maior, frequencias.get(raiz));
      tamanho.set(nome, maior);
    }
    const arquivos = [...porArquivo.keys()].sort((a,b) => tamanho.get(b) - tamanho.get(a) || a.localeCompare(b));
    const encontrados = [];
    // Consultar partições independentes em paralelo, sem baixar o índice
    // regional inteiro quando uma palavra ampla já reúne centenas de opções.
    for (let i = 0; ativa() && i < arquivos.length && encontrados.length < 120; i += 6) {
      const grupos = await Promise.all(arquivos.slice(i, i + 6).map(async nome => {
        const linhas = await carregarReceita(nome, indice.gerado_em);
        const grupo = [];
        for (const raiz of porArquivo.get(nome)) {
          const primeiro = inicioCnpj(linhas, raiz);
          const filiais = [];
          let combina = false;
          for (let j = primeiro; j < linhas.length && linhas[j][0].startsWith(raiz); j++) {
            const empresa = doBloco(linhas[j]);
            if (!atendeEndereco(empresa, filtros)) continue;
            filiais.push(empresa);
            if (conjuntos.every(c => c.has(empresa.c.slice(0, 12)) || c.has(empresa.c))) combina = true;
          }
          if (combina) grupo.push(...filiais);
        }
        return grupo;
      }));
      for (const grupo of grupos) for (const empresa of grupo) encontrados.push(empresa);
    }
    return encontrados;
  }

  // Todas as filiais de uma raiz estão na mesma partição da base regional.
  async function porPrefixo(indice, prefixo, f) {
    const arquivo = arquivoCnpj(indice, prefixo);
    if (!arquivo) return [];
    const linhas = await carregarReceita(arquivo, indice.gerado_em);
    const grupo = [];
    for (let i = inicioCnpj(linhas, prefixo); i < linhas.length && linhas[i][0].startsWith(prefixo); i++) {
      const r = doBloco(linhas[i]);
      if (atendeEndereco(r, f)) grupo.push(r);
    }
    return grupo;
  }
  async function buscarReceita(f, ativa) {
    if (f.mun && !regiao.has(f.mun) || f.uf && f.uf !== 'SC') return [];
    const termo = f.nome.join(' '), orgao = orgaoBuscado(termo);
    const palavras = (orgao ? orgao[1] : termo).split(' ').filter(p => !VAZIAS[p]);
    const indice = await carregarReceita('indice.json');
    if (indice.formato !== 3) throw new Error('Formato do índice regional incompatível.');
    if (!ativa()) return [];
    if (f.cnpj?.length >= 8 || orgao) {
      const filiais = await porPrefixo(indice, f.cnpj?.length >= 8 ? f.cnpj : orgao[2], f);
      if (orgao && filiais.some(r => r.c.startsWith(orgao[2]))) return filiais.filter(r => r.c.startsWith(orgao[2]));
      if (filiais.some(r => correspondeAoNome(r, f.nome))) return filiais;
    }
    return palavras.length && ativa() ? buscarPalavras(indice, palavras, f, ativa) : [];
  }

  async function buscarEmpregadores(termo, filtros = {}, aoEncontrar, ativa = () => true) {
    let nome = norm(termo);
    const prefeitura = nome.match(/^PREFEITURA(?: MUNICIPAL)?(?: (?:DE )?(.+))?$/);
    const cidade = prefeitura && (prefeitura[1] || norm(filtros.mun));
    if (cidade && regiao.has(cidade)) nome = 'MUNICIPIO DE ' + cidade;
    if (nome.length < 3 && !orgaoBuscado(nome)) return { empresas: [], falhaIndice: false };
    const f = { ...filtros, nome: nome.split(' ') };
    let falhaIndice = false;
    const prepararFiltros = f.cnae ? carregarBase().then(d => { f.corr = d.correspondencias;
      if (f.cnae.startsWith('T:')) f.classes = classesPorTexto(f.cnae.slice(2));
    }) : Promise.resolve();
    const consultaReceita = prepararFiltros.then(() => buscarReceita(f, ativa)).catch(() => { falhaIndice = true; return []; });
    const [prioridade, d] = await Promise.all([carregarPrioridade(), carregarBase(), prepararFiltros]);
    const locais = filtrar(d, f).map(item => doCadastro(d, d.registros[item.i]));
    // As primeiras opções são selecionáveis enquanto o restante do índice chega.
    if (aoEncontrar) {
      const primeiras = ordenarEmpresas(prioridade, locais.filter(r => correspondeAoNome(r, f.nome)), [], f);
      if (primeiras.length) aoEncontrar(primeiras);
    }
    const receita = await consultaReceita;
    return { empresas: ordenarEmpresas(prioridade, locais, receita, f), falhaIndice };
  }
  window.visatBuscarEmpregadores = buscarEmpregadores;

  var tabelaCnae = null;
  /* ---------- filtros a partir dos campos ---------- */
  function lerFiltros(c) {
    var f = {};
    var cnpj = normalizarCnpj(c.cnpj && c.cnpj.value);
    if (cnpj) f.cnpj = cnpj;
    var nome = norm(c.nome && c.nome.value);
    if (nome) f.nome = nome.split(' ');
    var atividade = c.cnae?.value || '';
    var cnae = atividade.match(/^\s*(\d{2})\.?(\d{2})-?(\d)(?:\/?(\d{2}))?(?=\s|$)/);
    var selecionado = window.VisatCnae?.codigoSinan(atividade) || atividade.match(/\((\d{5})\)$/)?.[1];
    var fiscal = window.VisatCnae?.subclasseCnae(atividade);
    if (fiscal) f.cnae = fiscal;
    else if (cnae) f.cnae = cnae.slice(1).join('');
    else if (selecionado) f.cnae = selecionado;
    else if (norm(c.cnae && c.cnae.value).replace(/[^A-Z]/g, '').length >= 4) f.cnae = 'T:' + (c.cnae.value || '');
    var cep = digitos(c.cep && c.cep.value);
    if (cep) f.cep = cep;
    var bairro = norm(c.bairro && c.bairro.value);
    if (bairro) f.bairro = bairro;
    var end = norm(c.end && c.end.value).split(' ').filter(function (p) { return p && !TIPOS_LOG.test(p); });
    if (end.length) f.end = end;
    var num = norm(c.num && c.num.value);
    if (num) f.num = num;
    var municipio = String(c.mun?.value || '').replace(/\s*\(\d{6,7}\)\s*$/, '');
    var mun = norm(municipio.replace(/\s*(?:\/|[–—]|\s-\s)\s*[A-Z]{2}\s*$/i, ''));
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
        return f.cnae.length === 7 ? sub.padStart(7, '0') === f.cnae : (d.cnaeSinan[i] || []).indexOf(f.cnae) >= 0;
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
    const municipio = usa('mun') ? cidadeNormal(f.mun) : '';
    const munsOk = municipio ? d.munsN.map(m => m === municipio) : null;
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

  // O visualizador público pesquisa uma cópia nacional dos dados abertos da Receita.
  // Envie somente o nome comercial, após a pessoa acionar a busca ampliada.
  const baseBrasil = 'leorochasf/cnpj-receita';
  async function buscarNoBrasil(nome, signal, filtros) {
    const url = new URL('https://datasets-server.huggingface.co/search');
    url.search = new URLSearchParams({
      dataset: baseBrasil, config: 'default', split: 'train', query: nome, length: '30'
    });
    const resposta = await fetch(url, {signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!resposta.ok) throw new Error('Consulta indisponível');
    const dados = await resposta.json();
    if (!Array.isArray(dados.rows)) throw new Error('Resposta indisponível');
    const palavras = norm(nome).split(' ');
    const empresas = new Map();
    for (const {row} of dados.rows) {
      if (!row || norm(row.situacao) !== 'ATIVA') continue;
      const cnpj = normalizarCnpj(row.cnpj);
      if (!window.visatCnpjValido(cnpj) || empresas.has(cnpj)) continue;
      const empresa = {c: cnpj, rs: String(row.razao_social || '').trim(),
        nf: String(row.nome_fantasia || '').trim(), mu: String(row.municipio || '').trim(), uf: row.uf};
      if (!correspondeAoNome(empresa, palavras) || !atendeEndereco(empresa, {
        cnpj: filtros.cnpj, mun: filtros.mun, uf: filtros.uf
      })) continue;
      empresas.set(cnpj, empresa);
    }
    return [...empresas.values()].sort((a,b) => proximidade(a) - proximidade(b));
  }

  /* ---------- painel ---------- */
  function configurar(raiz, principal = false) {
    const aliases = principal ? {
      cnpj: ['cnpjPrincipal', 'cnpjPrinc'], nome: ['empresaPrincipal','razaoPrincipal','razaoPrinc'],
      cnae: ['cnaePrincipal','cnaePrinc'], mun: ['munPrincipal'], uf: ['ufPrincipal'], ibge: ['ibgePrincipal'],
      cep: ['cepPrincipal'], bairro: ['bairroPrincipal'], end: ['endPrincipal'], num: ['numPrincipal']
    } : ALIAS;
    var c = {};
    Object.keys(aliases).forEach(function (k) { c[k] = campo(raiz, aliases[k]); });
    if (!c.cnpj || (!principal && !c.nome) || c.cnpj.dataset.visatLocalizador) return;
    c.cnpj.dataset.visatLocalizador = '1';
    const nomeRegistro = c.nome;
    const buscaUnificada = c.cnpj.closest('[data-bloco-empregador]')?.querySelector('[data-busca-unificada]');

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
    (buscaUnificada || c.cnpj).after(avisoMunicipio);

    var pesquisaExterna = el('div', 'visat-loc-pesquisa-externa');
    pesquisaExterna.hidden = true;
    var termoPesquisa = '';
    var orientacao = el('p');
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
    const ampliar = el('button', 'btn', 'Buscar no Brasil (índice parcial)');
    ampliar.type = 'button';
    const fonte = el('a', 'visat-loc-fonte-brasil', 'Dados abertos da Receita Federal');
    fonte.href = 'https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj';
    fonte.target = '_blank';
    fonte.rel = 'noopener noreferrer';
    const acoesExternas = el('div', 'visat-loc-pesquisa-botoes');
    acoesExternas.append(google, casa);
    botoesPesquisa.append(ampliar);
    pesquisaExterna.append(orientacao, botoesPesquisa, acoesExternas, fonte, avisoCopia);
    if (c.nome) c.nome.after(pesquisaExterna);
    const emModoManual = () => c.cnpj.dataset.preenchimentoManual === '1';
    let consultaBrasil = null, empresasBrasil = null;
    function cancelarBrasil() {
      consultaBrasil?.abort();
      consultaBrasil = null;
      empresasBrasil = null;
      ampliar.removeAttribute('aria-disabled');
    }
    ampliar.addEventListener('click', async () => {
      const nome = c.nome.value.trim();
      if (consultaBrasil || nome !== termoPesquisa || !nome || ampliar.hidden) return;
      const control = new AbortController();
      consultaBrasil = control;
      const timer = setTimeout(() => control.abort(), 30000);
      ampliar.setAttribute('aria-disabled', 'true');
      orientacao.textContent = 'Buscando no Brasil…';
      fonte.hidden = false;
      avisoCopia.textContent = '';
      const atual = () => consultaBrasil === control && c.nome.isConnected && c.nome.value.trim() === nome;
      try {
        const empresas = await buscarNoBrasil(nome, control.signal, lerFiltros(c));
        if (!atual()) return;
        empresasBrasil = empresas;
        limite = MAX_LISTA;
        mostrarEmpresas(empresas);
        orientacao.textContent = empresas.length
          ? 'Selecione a empresa pelo CNPJ e município.'
          : 'Empresa não encontrada neste índice.';
        acoesExternas.hidden = empresas.length > 0;
        if (document.activeElement === ampliar) {
          const proximo = empresas.length ? lista.querySelector('button') : google;
          proximo.focus({preventScroll: true});
        }
        ampliar.hidden = true;
      } catch {
        if (!atual()) return;
        orientacao.textContent = 'Busca nacional indisponível.';
        acoesExternas.hidden = false;
      } finally {
        clearTimeout(timer);
        if (consultaBrasil === control) {
          consultaBrasil = null;
          ampliar.removeAttribute('aria-disabled');
        }
      }
    });
    casa.addEventListener('click', function () {
      var nome = c.nome.value.trim();
      avisoCopia.textContent = 'Digite ou cole o nome na busca da Casa dos Dados.';
      if (!nome || !navigator.clipboard?.writeText) return;
      navigator.clipboard.writeText(nome).then(function () {
        if (!pesquisaExterna.hidden && c.nome.value.trim() === nome) {
          avisoCopia.textContent = 'Nome copiado. Cole na busca da Casa dos Dados.';
        }
      }).catch(function () {});
    });

    var base = null, escolhido = null, limite = MAX_LISTA, espera = null, aplicando = false;
    var campoAtivo = null, revisao = 0;

    // A seta percorre apenas empresas visíveis, incluindo filiais expandidas.
    let voltandoAoCampo = false;
    function navegarEmpresas(evento) {
      const origem = campoAtivo;
      if (!origem || sugestoes.hidden || evento.defaultPrevented || evento.isComposing ||
          evento.ctrlKey || evento.altKey || evento.metaKey || evento.shiftKey) return;
      const noCampo = evento.target === origem;
      if (noCampo && (origem.getAttribute('aria-expanded') === 'true' || !sugestoes.getClientRects().length)) return;
      const sair = evento.key === 'Escape';
      if (sair && noCampo) return;
      if (!sair && !['ArrowDown','ArrowUp'].includes(evento.key)) return;
      const itens = [...lista.querySelectorAll('button.visat-loc-item')].filter(b => !b.closest('details:not([open])') && b.getClientRects().length && !b.disabled);
      if (!itens.length) return;
      if (mais.getClientRects().length) itens.push(mais);
      const indice = itens.indexOf(evento.target);
      if (!noCampo && indice < 0 && !sair) return;
      evento.preventDefault();
      const proximo = evento.key === 'ArrowDown' ? Math.min(indice+1,itens.length-1)
        : noCampo ? itens.length-1 : indice-1;
      if (sair || proximo < 0) {
        voltandoAoCampo = true;
        try { origem.focus(); } finally { voltandoAoCampo = false; }
        if (sair) { fecharSugestoes(); limparLista(); }
        return;
      }
      // O botão nativo confirma com Enter ou Espaço, como no clique.
      itens[proximo].focus({preventScroll:true});
      itens[proximo].scrollIntoView({block:'nearest',inline:'nearest'});
    }
    sugestoes.addEventListener('keydown', navegarEmpresas);
    for (const entrada of [c.nome,c.cnpj,c.cep,c.end,c.num,c.bairro,c.cnae].filter(Boolean)) {
      entrada.addEventListener('keydown', navegarEmpresas);
    }

    function fecharSugestoes() {
      cancelarBrasil();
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
      var carga = window.VisatCnae?.esus
        ? window.VisatCnae.carregar().then(({pares}) => { tabelaCnae = {classes: pares.map(([,descricao,codigo]) => [codigo, null, descricao])}; })
        : window.visatCarregarCnae().then(function (t) { tabelaCnae = t; }).catch(function () {});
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

    c.cnpj.form?.addEventListener('visat:troca-municipio-empresa', () => {
      clearTimeout(espera);
      revisao++;
      escolhido = null;
      limite = MAX_LISTA;
      termoPesquisa = '';
      avisoMunicipio.textContent = '';
      delete c.cnpj.dataset.preenchimentoManual;
      fecharSugestoes();
      limparLista();
    });

    function atualizar(evento) {
      if (aplicando || emModoManual()) return;
      cancelarBrasil();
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
      if (emModoManual()) return;
      var consulta = ++revisao;
      var f = lerFiltros(c);
      if (escolhido && normalizarCnpj(c.cnpj.value) === escolhido) return;
      escolhido = null;
      avisoMunicipio.textContent = '';
      limparLista();
      if (['cpf','caepf'].includes(c.cnpj.dataset.tipoDocumento) || !Object.keys(f).length || f.cnpj?.length === 14) return;
      if (campoAtivo === c.nome && (!f.nome || f.nome.join('').length < 3 && !orgaoBuscado(f.nome.join(' ')))) return;
      if (campoAtivo !== c.nome || !f.nome) {
        const d = await garantirBase();
        if (consulta !== revisao || !campoAtivo) return;
        const res = filtrar(d, f);
        if (campoAtivo === c.cnpj && f.cnpj?.length >= 8 && !window.Validacoes?.cpfValido(f.cnpj)) {
          const chave = f.cnpj;
          const indice = await carregarReceita('indice.json').catch(() => null);
          f.corr = d.correspondencias;
          if (f.cnae?.startsWith('T:')) f.classes = classesPorTexto(f.cnae.slice(2));
          const regionais = indice && await porPrefixo(indice, chave, f).catch(() => []);
          if (consulta !== revisao || campoAtivo !== c.cnpj) return;
          const locais = res.map(x => doCadastro(d, d.registros[x.i]));
          const itens = ordenarEmpresas({ordem:[], cadastro:{}}, locais, regionais || [], {...f, nome:f.nome || []});
          mostrarEmpresas(itens);
        } else if (res.length) desenhar(d, res);
        return;
      }
      const ativa = () => consulta === revisao && campoAtivo === c.nome && c.nome.isConnected;
      const { empresas, falhaIndice } = await buscarEmpregadores(f.nome.join(' '), f, primeiras => {
        if (ativa() && !sugestoes.contains(document.activeElement)) mostrarEmpresas(primeiras);
      }, ativa);
      if (!ativa()) return;
      // Uma pessoa que já está escolhendo uma filial mantém o foco e a seleção.
      if (!sugestoes.contains(document.activeElement) && !lista.querySelector('details[open]')) {
        mostrarEmpresas(empresas);
      }
      termoPesquisa = c.nome.value.trim();
      // Identificadores pessoais nunca participam da busca externa por nome.
      const nomeComercial = /\p{L}/u.test(termoPesquisa) && !/@|\d(?:[ ./-]*\d){10}/.test(termoPesquisa);
      if (!nomeComercial) return;
      ampliar.hidden = false;
      fonte.hidden = true;
      acoesExternas.hidden = empresas.length > 0;
      orientacao.textContent = empresas.length ? ''
        : falhaIndice ? 'Busca regional indisponível.'
        : 'Empresa não encontrada.';
      google.href = 'https://www.google.com/search?q=' + encodeURIComponent('CNPJ ' + termoPesquisa);
      pesquisaExterna.hidden = false;
    }

    function mostrarEmpresas(empresas) {
      lista.replaceChildren();
      const grupos = new Map();
      for (const item of empresas) {
        const raizCnpj = item.c.slice(0, 8);
        if (!grupos.has(raizCnpj)) grupos.set(raizCnpj, []);
        grupos.get(raizCnpj).push(item);
      }
      function botaoEmpresa(r) {
        const b = el('button', 'visat-loc-item');
        b.type = 'button';
        b.append(el('strong', 'visat-loc-nome', titulo(r.nf || r.rs)));
        if (r.nf && norm(r.nf) !== norm(r.rs)) b.append(el('span', 'visat-loc-linha', titulo(r.rs)));
        const tipo = String(r.mf) === '1' ? 'Matriz' : String(r.mf) === '2' ? 'Filial' : '';
        const rua = [[r.tl, r.l].filter(Boolean).join(' '), r.n].filter(Boolean).join(', ');
        b.append(el('span', 'visat-loc-linha', [tipo, titulo(rua), titulo(r.ba), [regiao.get(norm(r.mu)) || titulo(r.mu), r.uf].filter(Boolean).join(' – '), fmtCnpj(r.c)].filter(Boolean).join(' · ')));
        b.addEventListener('pointerdown', ev => ev.preventDefault());
        b.addEventListener('click', evento => {
          // A lista fica dentro do rótulo. O clique não deve devolver o foco ao nome.
          evento.preventDefault();
          if (escolherCnpj(r.c, titulo(r.rs || r.nf), r) && r.ba)
            c.cnpj.dispatchEvent(new CustomEvent('visat:bairro-sugerido', { detail: r.ba }));
        });
        return b;
      }
      for (const grupo of [...grupos.values()].slice(0, limite)) {
        const li = el('li');
        li.append(botaoEmpresa(grupo[0]));
        if (grupo.length > 1) {
          const detalhes = el('details');
          detalhes.append(el('summary', '', 'Outros estabelecimentos deste CNPJ-base (' + (grupo.length-1) + ')'));
          grupo.slice(1).forEach(item => detalhes.append(botaoEmpresa(item)));
          li.append(detalhes);
        }
        lista.append(li);
      }
      mais.hidden = grupos.size <= limite;
      if (!mais.hidden) mais.textContent = 'Mostrar mais empresas';
      sugestoes.hidden = !lista.childElementCount;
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
        var nome = el('span', 'visat-loc-nome', porNome ? [rotulo, fmtCnpj(r[0]), d.bairros[r[6]]].filter(Boolean).join(' – ') : titulo(rotulo));
        var subs = d.cnaeSinan[r[3]] || [];
        var sub = d.cnaes[r[3]];
        var cnaeTxt = sub ? 'CNAE ' + (window.VisatCnae?.formatarSubclasse(sub.padStart(7, '0')) || sub) : '';
        if (subs.length === 1 && (window.VisatCnae?.esus || d.correspondencias[sub.padStart(7, '0')]?.automatico))
          cnaeTxt = (window.VisatCnae?.sistema || 'Sinan NET') + ' ' + subs[0] + ' · ' + cnaeTxt;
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
        b.addEventListener('click', function (evento) { evento.preventDefault(); selecionar(d, r, rotulo); });
        li.append(b);
        lista.append(li);
      });
      sugestoes.hidden = !campoAtivo || !lista.childElementCount;
      mais.hidden = campoAtivo === c.nome || res.length <= limite;
      mais.textContent = 'Mostrar mais (' + Math.min(MAX_LISTA, res.length - limite) + ' de ' + (res.length - limite).toLocaleString('pt-BR') + ' restantes)';
    }

    function escolherCnpj(cnpj, nome, cadastro) {
      var atual = normalizarCnpj(c.cnpj.value);
      if (atual && !cnpj.startsWith(atual)) {
        avisoMunicipio.textContent = 'Confira o CNPJ já informado antes de selecionar outra empresa.';
        return false;
      }
      aplicando = true;
      try {
        escolhido = cnpj;
        if (nomeRegistro && nome) escrever(nomeRegistro, nome);
        escrever(c.cnpj, fmtCnpj(cnpj));
        c.cnpj.dispatchEvent(new CustomEvent('visat:empresa-selecionada', { detail: cadastro }));
      } finally {
        aplicando = false;
      }
      fecharSugestoes();
      limparLista();
      avisoMunicipio.textContent = '';
      if (!principal && !buscaUnificada) c.cnpj.focus();
      return true;
    }

    for (const entrada of [c.nome,c.cnpj,c.bairro,c.end].filter(Boolean)) {
      entrada.addEventListener('visat:fechar-sugestoes', () => {
        clearTimeout(espera); revisao++; fecharSugestoes(); limparLista();
      });
      if (entrada === c.nome || entrada === c.cnpj) {
        entrada.addEventListener('visat:escolher-empresa', e => {
          const r = e.detail;
          delete c.cnpj.dataset.preenchimentoManual;
          escolherCnpj(String(r[0]), titulo(r[2] || r[1]));
        });
      }
    }
    function selecionar(d, r, nome) {
      escolherCnpj(r[0], nome, doCadastro(d, r));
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
    if (c.bairro && !c.bairro.closest('[data-bloco-empregador]')) (function () {
      var listaB = null, esperaB = null, voltandoB = false;
      function voltarB() {
        voltandoB = true;
        try { c.bairro.focus(); } finally { voltandoB = false; }
      }
      function fechar() { if (listaB) listaB.remove(); listaB = null; }
      function abrir() {
        var termo = norm(c.bairro.value);
        if (!termo) { fechar(); return; }
        garantirBase().then(function (d) {
          if (!d || document.activeElement !== c.bairro || norm(c.bairro.value) !== termo) return;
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
            bt.addEventListener('click', function () { fechar(); escrever(c.bairro, titulo(b)); voltarB(); });
            li.append(bt);
            ul.append(li);
          });
          listaB.append(p, ul);
          listaB.classList.add('visat-bairros');
          listaB.addEventListener('keydown', function (e) {
            if (!['ArrowDown','ArrowUp','Escape'].includes(e.key)) return;
            e.preventDefault();
            const botoes = [...listaB.querySelectorAll('button')];
            const indice = botoes.indexOf(e.target);
            if (e.key === 'Escape') { voltarB(); fechar(); fecharSugestoes(); return; }
            if (!indice && e.key === 'ArrowUp') { voltarB(); return; }
            botoes[indice + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
          });
          c.bairro.after(listaB);
        });
      }
      c.bairro.setAttribute('autocomplete', 'off');
      c.bairro.addEventListener('input', function (e) { if (!e.isTrusted) return; clearTimeout(esperaB); esperaB = setTimeout(abrir, 150); });
      c.bairro.addEventListener('focus', function () { if (!voltandoB && norm(c.bairro.value) && !escolhido) abrir(); });
      c.bairro.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { clearTimeout(esperaB); fechar(); }
        if (e.key === 'ArrowDown' && listaB && !e.defaultPrevented) { e.preventDefault(); var b = listaB.querySelector('button'); if (b) b.focus(); }
      });
      c.bairro.parentElement.addEventListener('focusout', function (e) { if (!c.bairro.parentElement.contains(e.relatedTarget)) fechar(); });
    })();

    mais.addEventListener('pointerdown', function (evento) { evento.preventDefault(); });
    mais.addEventListener('click', function () {
      const teclado = document.activeElement === mais;
      const anterior = lista.children.length;
      if (teclado && campoAtivo) {
        voltandoAoCampo = true;
        try { campoAtivo.focus({preventScroll:true}); } finally { voltandoAoCampo = false; }
      }
      limite += MAX_LISTA;
      const pronto = empresasBrasil ? mostrarEmpresas(empresasBrasil) : executar();
      const origem = campoAtivo, rodada = revisao;
      if (teclado) Promise.resolve(pronto).then(() => {
        if (rodada === revisao && origem && document.activeElement === origem)
          lista.children[anterior]?.querySelector('button')?.focus();
      });
    });
    ['cnpj', 'nome', 'cnae', 'mun', 'cep', 'bairro', 'end', 'num'].forEach(function (k) {
      if (!c[k]) return;
      var input = c[k];
      // Com cidade e UF, o campo de rua tem a própria lista de endereços.
      function buscaEndereco() {
        return input.name === 'logr_emp' && c.mun?.value && c.uf?.value ||
          input.name === 'cep_emp' && digitos(input.value).length === 8;
      }
      input.addEventListener('input', function (evento) {
        if (evento.isTrusted && emModoManual() && (input === c.cnpj || input === c.nome) && !input.value.trim()) {
          delete c.cnpj.dataset.preenchimentoManual;
          c.cnpj.dispatchEvent(new Event('visat:modo-empregador'));
        }
        // Enquanto se digita um município, só a lista de municípios deve abrir.
        if (buscaEndereco() || input.dataset.base === 'municipios' || input.dataset.base === 'cnae') { fecharSugestoes(); return; }
        if (evento.isTrusted && document.activeElement === input && !emModoManual()) abrirNoCampo(input);
        atualizar(evento);
      });
      input.addEventListener('change', function (evento) {
        if (buscaEndereco()) return;
        // A busca já acompanha a digitação. Ao tabular para uma filial, não destrua a lista.
        if (evento.isTrusted && campoAtivo === input && !sugestoes.hidden) return;
        if (input === c.nome && (evento.isTrusted && campoAtivo === c.nome ||
            !pesquisaExterna.hidden && input.value.trim() === termoPesquisa)) return;
        atualizar(evento);
      });
      input.addEventListener('keydown', function (evento) {
        // Esc dispensa as sugestões e preserva a entrada livre até limpar a busca.
        if (evento.key === 'Escape' && (input === c.nome || input === c.cnpj) && c.cnpj.name === 'doc_empresa' && input.value.trim()) {
          c.cnpj.dataset.preenchimentoManual = '1';
          c.cnpj.dispatchEvent(new Event('visat:modo-empregador'));
          fecharSugestoes();
          limparLista();
        } else if (evento.key === 'Escape' && campoAtivo === input) {
          fecharSugestoes();
          pesquisaExterna.hidden = true;
        }
      });
      input.parentElement.addEventListener('focusout', function (evento) {
        if (campoAtivo === input && !input.parentElement.contains(evento.relatedTarget)) {
          fecharSugestoes();
          pesquisaExterna.hidden = true;
        }
      });
    });
    // Carrega a base ao primeiro foco no bloco, antes da digitação.
    c.cnpj.addEventListener('focus', garantirBase, { once: true });
    if (c.nome) c.nome.addEventListener('focus', function () {
      if (voltandoAoCampo || emModoManual()) return;
      carregarReceita('indice.json').catch(() => {});
      carregarPrioridade();
      if (c.nome.value.trim() || c.mun?.value && c.cnae?.value || principal && c.cnae?.value) {
        abrirNoCampo(c.nome);
        executar();
      } else garantirBase();
    });
    ['nome', 'cnae', 'cep', 'bairro', 'end'].forEach(function (k) { if (c[k]) c[k].addEventListener('input', function () { limite = MAX_LISTA; }); });
  }

  window.visatMontarBuscaEmpregador = configurar;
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
