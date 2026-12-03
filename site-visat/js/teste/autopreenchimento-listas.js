/*
 * autopreenchimento-listas.js — Listas de sugestões e códigos automáticos (complemento do autopreenchimento.js)
 * VISAT / SMS Florianópolis
 *
 * Mesmas fontes e formatos do Sinan usados na "Consulta rápida de códigos" do portal VISAT:
 *   - Unidade de saúde: lista CNES da rede de Florianópolis (data/cnes-florianopolis.json); código CNES com 7 dígitos.
 *   - Município: tabela local de municípios do IBGE; código com 6 dígitos (sem o dígito verificador).
 *   - Ocupação: CBO 2002 (MTE) + códigos adaptados pelo DATASUS (data/cbo-datasus-adicional.json); 6 caracteres.
 *   - CID-10: tratado em js/cid-qualificado.js (escopo por ficha, LDRT e cap. XIX/XX no acidente de trabalho).
 * Ao escolher um item da lista, o campo recebe "código – descrição" (ou o nome, no caso de unidade e município)
 * e o campo de código correspondente é preenchido. Alterações descartam os dados vinculados à seleção anterior.
 */
(function () {
  'use strict';

  var GH = 'https://raw.githubusercontent.com/';
  var cache = {};

  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function csv(url, enc) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (b) {
        return new TextDecoder(enc).decode(b).split(/\r?\n/).slice(1).filter(Boolean).map(function (l) { return l.split(';'); });
      });
  }

  /* Cada fonte devolve [{c: código, d: descrição, v: valor a gravar no campo, uf?}] */
  const redeCnes = new Map();
  var FONTES = {
    redeCnes: async function () {
      const resposta = await fetch('data/cnes-rede-publica.json');
      if (!resposta.ok) throw Error('Classificação CNES indisponível');
      const rede = await resposta.json();
      rede.municipalFlorianopolis.forEach(c => redeCnes.set(c,0));
      rede.demaisPublicos.forEach(c => redeCnes.set(c,1));
    },
    pais: function () {
      const nomes = new Intl.DisplayNames(['pt-BR'], {type: 'region'});
      const codigos = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(' ');
      return Promise.resolve(codigos.map(c => ({ c, d: nomes.of(c), v: nomes.of(c) })));
    },
    cnes: function () {
      return fetch('data/cnes-florianopolis.json').then(function (r) { return r.json(); }).then(function (l) {
        return l.map(function (p) {
          var partes = String(p[1]).split(' · ');
          var nome = (window.visatTitulo?.(partes[0]) ?? partes[0]);
          return { c: p[0], d: [nome].concat(partes.slice(1)).join(' · '), v: nome, uf: 'SC', municipio: 'Florianópolis', ibge: '420540' };
        });
      });
    },
    cnesAtendimento: function () {
      return Promise.all([
        fetch('data/cnes-atendimento.json').then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        }),
        carregar('mun'), carregar('redeCnes')
      ]).then(function (fontes) {
        var municipios = new Map(fontes[1].map(function (item) { return [item.c, item]; }));
        if (!municipios.size) throw new Error('Tabela de municípios indisponível');
        return fontes[0].flatMap(function (linha) {
          var municipio = municipios.get(linha[2]);
          if (!municipio) return [];
          var nome = window.visatTitulo?.(linha[1]) ?? linha[1];
          var tipo = window.visatTitulo?.(linha[3]) ?? linha[3];
          return [{
            c: linha[0], v: nome,
            d: [nome, tipo, municipio.v + '/' + municipio.uf].filter(Boolean).join(' · '),
            municipio: municipio.v, uf: municipio.uf, ibge: municipio.c
          }];
        });
      }).catch(function () {
        delete cache.cnesAtendimento;
        return carregar('cnes');
      });
    },
    // Tabela local (IBGE, 5.571 municípios; código do Sinan com 6 dígitos) — data/municipios.json.
    mun: function () {
      return fetch('data/municipios.json')
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) {
          return j.map(function (x) { return { c: x[0], d: x[1] + ' – ' + x[2], v: x[1], uf: x[2] }; });
        });
    },
    cbo: function () {
      return Promise.all([
        fetch('data/cbo-ocupacoes.json').then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        }).then(function (tabela) { return tabela.ocupacoes; }),
        fetch('data/cbo-datasus-adicional.json').then(function (r) { return r.json(); }).catch(function () { return []; })
      ]).then(function (a) {
        var l = a[0].map(function (p) { return { c: p[0].trim(), d: p[1].trim() }; });
        const oficiais = new Map();
        for (const item of l.concat(a[1].map(([c,d]) => ({c:String(c).trim(),d})))) {
          if (!oficiais.has(item.c)) oficiais.set(item.c,item);
        }
        l = Array.from(oficiais.values());
        l.forEach(function (x) { x.v = x.c + ' – ' + x.d; });
        return l;
      });
    },
    // Códigos e descrições da carga dbsinan.tb_cnae fornecida pela equipe.
    cnae: function () {
      return window.visatCarregarCnae()
        .then(function (j) {
          return j.classes.map(function (x) {
            var descricao = (window.visatTitulo?.(x[2]) ?? x[2]);
            return { c: x[0], d: descricao, v: x[0] + ' – ' + descricao };
          });
        });
    },
    cid: function () {
      var u = GH + 'msrodrigues/cid10/master/data-raw/';
      return Promise.all([csv(u + 'CID-10-CATEGORIAS.CSV', 'iso-8859-1'), csv(u + 'CID-10-SUBCATEGORIAS.CSV', 'iso-8859-1')])
        .then(function (a) {
          var m = {};
          a[0].forEach(function (p) { m[p[0]] = p[2]; });
          a[1].forEach(function (p) { m[p[0]] = p[4]; });
          return Object.keys(m).sort().map(function (k) { return { c: k, d: m[k], v: k + ' – ' + m[k] }; });
        });
    }
  };

  function carregar(tipo) {
    if (!cache[tipo]) {
      cache[tipo] = FONTES[tipo]().catch(function () { delete cache[tipo]; return []; });
    }
    return cache[tipo];
  }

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
    if (!el || valor === undefined || valor === null || valor === '') return;
    if (!forcar && !vazio(el)) return;
    if (el.tagName === 'SELECT') {
      var alvo = String(valor).toLowerCase();
      var op = Array.prototype.find.call(el.options, function (o) {
        return o.value.toLowerCase() === alvo || o.text.trim().toLowerCase() === alvo;
      });
      if (!op) return;
      el.value = op.value;
    } else {
      el.value = valor;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Sinônimos de unidades de saúde (qualificação 27/11/2026): a lista do CNES usa a sigla "CS",
  // e a busca também aceita "centro de saúde", "posto de saúde", "UBS" e "unidade básica de saúde".
  var SINONIMOS_UNIDADE = [
    [/^(centro de saude|posto de saude|unidade basica de saude|ubs)( |$)/, 'cs$2']
  ];
  function sugerirPorTrechos(lista, termo) {
    var achados = sugerirPorTrechosBase(lista, termo);
    SINONIMOS_UNIDADE.forEach(function (regra) {
      var variante = termo.replace(regra[0], regra[1]).trim();
      if (variante === termo || !variante) return;
      sugerirPorTrechosBase(lista, variante).forEach(function (item) {
        if (achados.indexOf(item) < 0) achados.push(item);
      });
    });
    return achados;
  }

  function sugerirPorTrechosBase(lista, termo) {
    var termos = termo.split(' ');
    return lista.map(function (item) {
      var nome = norm(item.v);
      var codigo = norm(item.c);
      var descricao = norm(item.d);
      if (nome === termo || descricao === termo || codigo === termo) return { item: item, nota: 0 };
      if (nome.startsWith(termo) || descricao.startsWith(termo) || codigo.startsWith(termo)) return { item: item, nota: 1 };
      if (nome.includes(termo)) return { item: item, nota: 2 };
      if (termos.every(function (palavra) { return descricao.includes(palavra); })) {
        return { item: item, nota: 3 };
      }
      return null;
    }).filter(Boolean).sort(function (a, b) {
      return a.nota - b.nota || a.item.v.localeCompare(b.item.v, 'pt-BR', { sensitivity: 'base' }) ||
        String(a.item.c).localeCompare(String(b.item.c));
    }).map(function (resultado) { return resultado.item; });
  }

  function sugerirMunicipios(lista, termo, uf, limite) {
    var palavras = termo.split(' ').filter(Boolean);
    var ufPreferida = norm(uf) || 'sc';
    return lista.map(function (item) {
      var nome = norm(item.v);
      var codigo = String(item.c);
      var alvo = norm(item.d) + ' ' + codigo;
      var codigoCompleto = /^\d{7}$/.test(termo) && codigo === termo.slice(0, 6);
      if (!codigoCompleto && !palavras.every(function (palavra) { return alvo.includes(palavra); })) return null;
      var relevancia = nome === termo || codigo === termo || codigoCompleto ? 0 :
        nome.startsWith(termo) || codigo.startsWith(termo) ? 1 :
        nome.split(/[\s'-]+/).some(function (parte) { return parte.startsWith(termo); }) ? 2 : 3;
      return { item: item, relevancia: relevancia, local: norm(item.uf) === ufPreferida ? 0 : 1 };
    }).filter(Boolean).sort(function (a, b) {
      return a.relevancia - b.relevancia || a.local - b.local ||
        Number(String(b.item.c) === '420540') - Number(String(a.item.c) === '420540') ||
        a.item.v.localeCompare(b.item.v, 'pt-BR') || String(a.item.c).localeCompare(String(b.item.c));
    }).slice(0, limite).map(function (resultado) { return resultado.item; });
  }

  /* Lista de sugestões nativa do navegador (datalist), filtrada enquanto a pessoa digita. */
  function anexarLista(input, tipo, aoEscolher, codigoDerivado, aceitarItem) {
    var fonte = aceitarItem && tipo === 'cnes' ? 'cnesAtendimento' : tipo;
    if (!input || input.tagName !== 'INPUT' || input.dataset.visatLista) return;
    input.dataset.visatLista = tipo;
    var dl = document.createElement('datalist');
    dl.id = 'visat-lista-' + tipo + '-' + Math.random().toString(36).slice(2, 8);
    input.insertAdjacentElement('afterend', dl);
    // Sugestões em lista clicável, inclusive em visualizações incorporadas.
    input.removeAttribute('list');
    input.setAttribute('autocomplete', 'visat-sem-preenchimento');
    input.title = 'Digite o nome ou código e escolha uma sugestão.';
    var listaRapida;
    var abertura = 0;
    var revisao = 0;
    function filtrarContexto(lista) {
      return aceitarItem ? lista.filter(aceitarItem) : lista;
    }

    function sugestoes(lista, termo) {
      const itens = sugerirPorTrechos(lista, termo);
      if (tipo !== 'cnes' || !['unidNotif','unidade','unidadeNotificadora','codUnidNotif'].includes(input.dataset.key)) return itens;
      function prioridade(item) {
        const nome = norm(item.v);
        const inicio = nome.startsWith(termo) || nome.replace(/^(cs|ubs|upa|caps|cerest|policlinica municipal) /,'').startsWith(termo);
        return 2 * (redeCnes.get(item.c) ?? 2) + Number(!inicio);
      }
      return itens.sort((a,b) => prioridade(a)-prioridade(b));
    }

    function fecharListaRapida() {
      abertura++;
      if (listaRapida) listaRapida.remove();
      listaRapida = null;
    }

    function abrirListaRapida() {
      fecharListaRapida();
      var atual = abertura;
      var termo = norm(input.value);
      // CNAE: os outros dados da empresa (nome, CNPJ, município, CEP, bairro, rua) restringem a lista (localizador-empregador.js).
      var restricao = tipo === 'cnae' && window.visatCnaesCompativeis ? window.visatCnaesCompativeis(input) : null;
      if (!termo && !restricao) return;
      Promise.all([carregar(fonte), restricao]).then(function (res) {
        var lista = filtrarContexto(res[0]), compat = res[1];
        if (atual !== abertura || !input.isConnected || norm(input.value) !== termo) return;
        if (!termo && !(compat && compat.total)) return;
        var itens = tipo === 'mun' ? sugerirMunicipios(lista, termo, ufVinculada(input), 12) :
          termo ? sugestoes(lista, termo) : lista;
        // CNAE pela palavra do dia a dia (ex.: "panificadora" -> produtos de padaria).
        if (tipo === 'cnae' && !itens.length && termo.length >= 4 && window.visatAtividadeCombina) {
          itens = lista.filter(function (item) { return window.visatAtividadeCombina(termo, item.d); });
        }
        var filtradoPorEmpresa = false;
        if (compat && compat.total) {
          var restritos = itens.filter(function (item) { return compat.contagem[item.c]; })
            .sort(function (a, b) { return compat.contagem[b.c] - compat.contagem[a.c]; });
          if (restritos.length) { itens = restritos; filtradoPorEmpresa = true; }
        }
        if (tipo !== 'cnes' || termo.length < 3) itens = itens.slice(0, 12);
        else if (aceitarItem) itens = itens.slice(0, 30);
        listaRapida = document.createElement('div');
        listaRapida.className = 'visat-lista-apoio';
        if (tipo === 'cnes') listaRapida.dataset.visatSemJanela = '1';
        var aviso = document.createElement('p');
        aviso.setAttribute('role', 'status');
        aviso.textContent = !itens.length && aceitarItem ?
          'Nenhuma opção para este local e busca. Informe o estabelecimento e o CNES manualmente.' :
          !itens.length ? 'Nenhuma opção disponível para esta busca.' : filtradoPorEmpresa ?
          'Atividades das empresas compatíveis com os dados já preenchidos (' + compat.rotulo + ').' :
          'Lista de apoio. Digite no campo para filtrar.';
        listaRapida.append(aviso);
        var opcoes = document.createElement('ul');
        itens.forEach(function (item) {
          var li = document.createElement('li');
          var botao = document.createElement('button');
          botao.type = 'button';
          botao.className = 'btn';
          botao.dataset.variant = 'outline';
          botao.textContent = item.d + ' · ' + item.c + (filtradoPorEmpresa ? ' · ' + compat.contagem[item.c] + (compat.contagem[item.c] === 1 ? ' empresa' : ' empresas') : '');
          botao.addEventListener('pointerdown',function(e){e.preventDefault();});
          botao.addEventListener('click', function () {
            fecharListaRapida();
            if (aoEscolher) aoEscolher(item, true);
            else definir(input, item.v, true);
            input.focus();
          });
          li.append(botao);
          opcoes.append(li);
        });
        listaRapida.append(opcoes);
        listaRapida.addEventListener('keydown', function (evento) {
          if (evento.key !== 'Escape') return;
          evento.preventDefault();
          fecharListaRapida();
          input.focus();
        });
        dl.after(listaRapida);
      });
    }

    input.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && listaRapida) {
        evento.preventDefault();
        fecharListaRapida();
      }
      if (evento.key !== ' ' || evento.repeat || evento.ctrlKey || evento.altKey || evento.metaKey ||
          input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length ||
          !input.value.endsWith(' ')) return;
      evento.preventDefault();
      input.value = input.value.trimEnd();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      abrirListaRapida();
    });
    var esperaLista;
    input.addEventListener('visat:reiniciar-lista', function () {
      revisao++;
      delete input.dataset.visatConfirmado;
      clearTimeout(esperaLista);
      fecharListaRapida();
      dl.replaceChildren();
      if (aoEscolher) estadoCodigo(input, '', tipo);
    });
    input.addEventListener('input', function(evento){
      clearTimeout(esperaLista);fecharListaRapida();
      // Só reabre a lista quando a pessoa digita; a escolha de uma sugestão fecha a lista.
      if(evento.isTrusted && document.activeElement===input && norm(input.value)){
        esperaLista=setTimeout(abrirListaRapida,180);
      }
    });
    input.addEventListener('keydown',function(evento){
      if(evento.key==='ArrowDown'){
        evento.preventDefault();
        if(listaRapida)listaRapida.querySelector('button')?.focus();
        else abrirListaRapida();
      }
      if(evento.key==='Escape')clearTimeout(esperaLista);
    });
    input.parentElement.addEventListener('focusout',function(evento){
      if(!input.parentElement.contains(evento.relatedTarget)){clearTimeout(esperaLista);fecharListaRapida();}
    });


    function atualizar() {
      var consulta = revisao;
      var termo = norm(input.value);
      dl.replaceChildren();
      if (!termo) return;
      carregar(fonte).then(function (lista) {
        if (consulta !== revisao || !input.isConnected || norm(input.value) !== termo) return;
        lista = filtrarContexto(lista);
        var achados = tipo === 'mun' ? sugerirMunicipios(lista, termo, ufVinculada(input), 30) :
          sugestoes(lista, termo).slice(0, 30);
        dl.textContent = '';
        achados.forEach(function (x) {
          var o = document.createElement('option');
          o.value = tipo === 'mun' ? x.d : tipo === 'cnes' ? x.v + ' – ' + x.c : x.v;
          o.label = x.d + ' (' + x.c + ')';
          dl.appendChild(o);
        });
      });
    }

    // P14: escolha por clique, teclado ou toque na opção nativa, ou texto/código digitado e saída do campo.
    function confirmar(semPreencher) {
      if (!aoEscolher) return;
      var valor = norm(input.value);
      if (!valor) { estadoCodigo(input, ''); return; }
      if (input.dataset.visatConfirmado === valor) return;
      var consulta = revisao;
      carregar(fonte).then(function (lista) {
        if (consulta !== revisao || !input.isConnected || norm(input.value) !== valor) return;
        if (!lista.length) { estadoCodigo(input, 'indisponivel', tipo); return; }
        lista = filtrarContexto(lista);
        var uf = tipo === 'mun' ? ufVinculada(input) : '';
        var exatos = lista.filter(function (x) {
          return norm(x.d) === valor || x.c === valor || norm(x.v + ' – ' + x.c) === valor ||
            (tipo === 'cnae' && /^\d{2}\.\d{2}-\d$/.test(valor) && x.c === valor.replace(/\D/g, '')) ||
            (tipo === 'mun' && /^\d{7}$/.test(valor) && x.c === valor.slice(0, 6));
        });
        if (!exatos.length) exatos = lista.filter(function (x) { return norm(x.v) === valor; });
        if (exatos.length > 1 && uf) exatos = exatos.filter(function (x) { return norm(x.uf) === norm(uf); });
        if (exatos.length === 1) {
          var item = exatos[0];
          // Um evento sintético pode validar a apresentação, mas não pode
          // confirmar outro município enquanto o código antigo estiver no campo.
          if (semPreencher === true && codigoDerivado?.value &&
              norm(codigoDerivado.value) !== norm(item.c)) return;
          if (semPreencher !== true || (codigoDerivado && !codigoDerivado.value)) aoEscolher(item);
          input.dataset.visatConfirmado = norm(input.value);
          estadoCodigo(input, 'validado', tipo, exatos[0].c);
        } else {
          estadoCodigo(input, exatos.length > 1 ? 'varios' : 'manual', tipo, exatos.length);
        }
      });
    }

    input.addEventListener('focus', function () { carregar(fonte); if(norm(input.value) || (tipo === 'cnae' && window.visatCnaesCompativeis)) abrirListaRapida(); });
    input.addEventListener('input', function (evento) {
      revisao++;
      delete input.dataset.visatConfirmado;
      atualizar();
      // Preenchimento feito pelo próprio formulário (escolha no campo vinculado): só registra a validação.
      if (!evento.isTrusted) { if (aoEscolher) confirmar(true); return; }
      // Opção nativa escolhida na lista (clique, teclado ou toque): confirma na hora.
      if (!evento.inputType || evento.inputType === 'insertReplacementText') confirmar();
      else if (aoEscolher) estadoCodigo(input, 'digitando', tipo);
    });
    input.addEventListener('change', function (evento) { if (evento.isTrusted) confirmar(); });
    input.addEventListener('blur', function () { confirmar(); });
  }

  function ufVinculada(input) {
    var raiz = input.closest('.acidente-inline') || document;
    var pares = { munNotif: 'ufNotif', municipioNotif: 'ufNotif', municipioNotificacao: 'ufNotificacao', municipio: 'uf',
      munRes: 'ufRes', munEmp: 'ufEmp', munOcorrencia: 'ufOcorrencia', munAtendimento: 'ufAtendimento', munPrincipal: 'ufPrincipal', ibgeNotif: 'ufNotif', ibgeRes: 'ufRes', ibgeEmp: 'ufEmp', ibgePrincipal: 'ufPrincipal' };
    var chave = pares[input.dataset.key];
    var uf = chave && (raiz.querySelector('[data-key="' + chave + '"]') ||
      (chave === 'ufNotif' && (raiz.querySelector('[data-key="ufNotificacao"]') || raiz.querySelector('[data-key="uf"]'))));
    return uf ? uf.value : '';
  }

  var FONTE_OFICIAL = { mun: 'tabela de municípios do IBGE', cnes: 'CNES/DATASUS', cbo: 'CBO', cnae: 'CNAE do Sinan' };
  function estadoCodigo(input, estado, tipo, extra) {
    var el = input.parentNode.querySelector('[data-visat-estado-codigo="' + input.id + '"]');
    if (!el) {
      el = document.createElement('small');
      el.dataset.visatEstadoCodigo = input.id;
      el.setAttribute('role', 'status');
      el.className = 'visat-estado-codigo';
      (input.parentNode.querySelector('datalist') || input).insertAdjacentElement('afterend', el);
    }
    el.dataset.estado = estado;
    el.textContent = {
      '': '',
      digitando: 'Escolha na lista.',
      validado: { mun: 'IBGE ' + extra + ' vinculado.', cnes: 'CNES ' + extra + ' vinculado.',
        cbo: 'CBO ' + extra + ' vinculado.', cnae: 'CNAE identificado.' }[tipo],
      varios: extra + ' opções. Escolha na lista.',
      manual: 'Código não validado. Escolha na lista.',
      indisponivel: 'Tabela indisponível. Tente novamente.'
    }[estado];
  }

  window.visatConferirMunicipioResidencia = async function (raiz) {
    const municipios = await carregar('mun');
    const nome = norm(campo(raiz, ['munRes']).value);
    const uf = campo(raiz, ['ufRes']).value;
    const ibge = campo(raiz, ['ibgeRes']).value;
    return municipios.some(item => item.c === ibge && item.uf === uf && norm(item.v) === nome);
  };

  window.visatConferirTabelas = async function (raiz) {
    var avisos = [];
    var localizacoes = [
      [['munNotif', 'municipioNotif', 'municipioNotificacao', 'municipio'], ['ibgeNotif'], ['ufNotif', 'ufNotificacao', 'uf']],
      [['munRes'], ['ibgeRes'], ['ufRes']],
      [['munEmp'], ['ibgeEmp'], ['ufEmp']],
      [['munOcorrencia'], ['ibgeOcorrencia'], ['ufOcorrencia']],
      [['munAtendimento'], ['ibgeAtendimento'], ['ufAtendimento']]
    ].map(function (grupo) {
      return grupo.map(function (chaves) { return campo(raiz, chaves); });
    }).filter(function (grupo) { return grupo[1] && !grupo[1].closest('[data-bloco-empregador]') && grupo[1].value.trim(); });
    var ocupacao = campo(raiz, ['ocupacao']);
    var cbo = ocupacao && ocupacao.value.match(/^\s*(\d{4})-?(\d{2})\b/);
    var cnes = campo(raiz, ['codUnidNotif']);
    var camposCnae = ['cnae', 'cnaePrincipal', 'cnaePrinc'].map(function (chave) {
      return campo(raiz, [chave]);
    }).filter(function (el) { return el?.value.trim(); });
    var [municipios, ocupacoes, unidades, atividades] = await Promise.all([
      localizacoes.length ? carregar('mun') : [],
      cbo ? carregar('cbo') : [],
      cnes?.value ? carregar('cnesAtendimento') : [],
      camposCnae.length ? carregar('cnae') : []
    ]);
    localizacoes.forEach(function ([municipio, ibge, uf]) {
      if (!municipios.length) return;
      var codigo = ibge.value.trim();
      var item = /^\d{6,7}$/.test(codigo) && municipios.find(function (x) { return x.c === codigo.slice(0, 6); });
      if (!item || (municipio && municipio.value && norm(municipio.value) !== norm(item.v)) ||
          (uf && uf.value && norm(uf.value) !== norm(item.uf))) {
        avisos.push({ campo: municipio || ibge, mensagem: 'Confira a correspondência entre código IBGE, município e UF nesta etapa.' });
      }
    });
    if (cbo && ocupacoes.length && !ocupacoes.some(function (x) { return x.c === cbo[1] + cbo[2]; })) {
      avisos.push({ campo: ocupacao, mensagem: 'O código CBO informado não foi encontrado na tabela consultada.' });
    }
    if (ocupacao?.value && !cbo) {
      avisos.push({ campo: ocupacao, mensagem: 'A ocupação está em texto livre. Se possível, selecione o código CBO correspondente.' });
    }
    camposCnae.forEach(function (el) {
      var partes = el.value.match(/^\s*(\d{2})\.?(\d{2})-?(\d)(?=\s|$)/);
      var codigo = partes && partes.slice(1).join('');
      if (!codigo || (atividades.length && !atividades.some(function (x) { return x.c === codigo; }))) {
        avisos.push({ campo: el, mensagem: 'O CNAE informado não consta da tabela CNAE do Sinan (classe com 5 dígitos). Confira o código e a versão.' });
      }
    });
    if (cnes?.value) {
      var unidade = unidades.find(function (x) { return x.c === cnes.value.trim(); });
      if (!/^\d{7}$/.test(cnes.value.trim())) {
        avisos.push({ campo: cnes, mensagem: 'Confira o código CNES. Informe sete dígitos.' });
      } else if (unidade) {
        var nome = campo(raiz, ['unidNotif', 'unidade', 'unidadeNotificadora']);
        var cidade = campo(raiz, ['munNotif', 'municipioNotif', 'municipioNotificacao', 'municipio']);
        var uf = campo(raiz, ['ufNotif', 'ufNotificacao', 'uf']);
        if ((nome?.value && norm(nome.value) !== norm(unidade.v)) ||
            (cidade?.value && norm(cidade.value) !== norm(unidade.municipio)) ||
            (uf?.value && norm(uf.value) !== norm(unidade.uf))) {
          avisos.push({ campo: cnes, mensagem: 'Confira unidade, CNES, município e UF da notificação.' });
        }
      }
    }
    if (localizacoes.length && !municipios.length || cbo && !ocupacoes.length || camposCnae.length && !atividades.length) {
      avisos.push({ mensagem: 'Uma tabela de referência está indisponível. Confira os códigos antes do envio.' });
    }
    return avisos;
  };

  /* ---------- configuração por formulário ---------- */

  function configurar(raiz) {
    var nomeUnidade = campo(raiz, ['unidNotif', 'unidade', 'unidadeNotificadora']);
    var cnes = campo(raiz, ['codUnidNotif']);
    var municipioNotif = campo(raiz, ['munNotif', 'municipioNotif', 'municipioNotificacao', 'municipio']);
    var ufNotif = campo(raiz, ['ufNotif', 'ufNotificacao', 'uf']);
    var ibgeNotif = campo(raiz, ['ibgeNotif']);
    function limparCampo(el) {
      if (!el) return;
      el.dispatchEvent(new Event('visat:reiniciar-lista'));
      if (!el.value) return;
      el.value = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function vincularCampos(origens, derivados = []) {
      origens = origens.filter(Boolean);
      derivados = derivados.filter(Boolean);
      var confirmados = new Map();
      var preenchidos = new Map();

      function reiniciar(origem, manterLocal) {
        origens.forEach(function (el) { if (el !== origem) limparCampo(el); });
        preenchidos.forEach(function (valor, el) {
          if (!manterLocal && norm(el.value) === valor) limparCampo(el);
        });
        confirmados.clear();
        preenchidos.clear();
      }

      origens.forEach(function (origem) {
        origem.addEventListener('input', function (evento) {
          if (evento.isTrusted && confirmados.has(origem) &&
              confirmados.get(origem) !== norm(origem.value)) reiniciar(origem);
        });
      });
      return {
        preencher: function (acao) {
          var anteriores = derivados.map(function (el) { return norm(el.value); });
          acao();
          derivados.forEach(function (el, indice) {
            var valor = norm(el.value);
            if (valor !== anteriores[indice]) preenchidos.set(el, valor);
          });
          origens.forEach(function (el) { confirmados.set(el, norm(el.value)); });
        },
        reiniciar: reiniciar
      };
    }
    var grupoUnidade = ![nomeUnidade, cnes].some(el => el?.dataset.visatLista) &&
      vincularCampos([nomeUnidade, cnes], [ibgeNotif, municipioNotif, ufNotif]);
    function pertenceAoLocal(item, municipio, uf, ibge) {
      const codigo = ibge?.value.trim().slice(0, 6);
      return (!codigo || codigo === item.ibge) &&
        (!municipio?.value.trim() || norm(municipio.value) === norm(item.municipio)) &&
        (!uf?.value.trim() || norm(uf.value) === norm(item.uf));
    }
    function unidadeDoMunicipio(item) {
      return pertenceAoLocal(item, municipioNotif, ufNotif, ibgeNotif);
    }
    var unidadeSelecionada = null;
    var preenchendoUnidade = false;
    function preencherUnidade(item) {
      if (!unidadeDoMunicipio(item)) return;
      unidadeSelecionada = item;
      preenchendoUnidade = true;
      grupoUnidade.preencher(function () {
        definir(nomeUnidade, item.v, true);
        definir(cnes, item.c, true);
        definir(ibgeNotif, item.ibge, true);
        definir(municipioNotif, item.municipio, true);
        definir(ufNotif, item.uf, true);
      });
      preenchendoUnidade = false;
    }
    if (grupoUnidade) {
      const verificarLocal = evento => {
        if (preenchendoUnidade || !unidadeSelecionada) return;
        const removido = (evento.target === municipioNotif || evento.target === ufNotif) && !evento.target.value.trim();
        if (!removido && unidadeDoMunicipio(unidadeSelecionada)) return;
        unidadeSelecionada = null;
        grupoUnidade.reiniciar(null, true);
      };
      [municipioNotif, ufNotif, ibgeNotif].filter(Boolean).forEach(el => {
        ['input', 'change', 'blur', 'visat:escolha-manual'].forEach(tipo => el.addEventListener(tipo, verificarLocal));
      });
    }
    anexarLista(nomeUnidade, 'cnes', preencherUnidade, cnes, unidadeDoMunicipio);
    anexarLista(cnes, 'cnes', preencherUnidade, null, unidadeDoMunicipio);
    var unidadeAtendimento = campo(raiz, ['unidAtendimento']);
    var cnesAtendimento = campo(raiz, ['cnesAtendimento']);
    var municipioAtendimento = campo(raiz, ['munAtendimento']);
    var ufAtendimento = campo(raiz, ['ufAtendimento']);
    var ibgeAtendimento = campo(raiz, ['ibgeAtendimento']);
    function estabelecimentoDoMunicipio(item) {
      return pertenceAoLocal(item, municipioAtendimento, ufAtendimento, ibgeAtendimento);
    }
    var grupoAtendimento = ![unidadeAtendimento, cnesAtendimento].some(el => el?.dataset.visatLista) &&
      vincularCampos([unidadeAtendimento, cnesAtendimento], [ibgeAtendimento, municipioAtendimento, ufAtendimento]);
    function preencherUnidadeAtendimento(item) {
      if (!estabelecimentoDoMunicipio(item)) return;
      grupoAtendimento.preencher(function () {
        definir(ibgeAtendimento, item.ibge, true);
        definir(municipioAtendimento, item.municipio, true);
        definir(ufAtendimento, item.uf, true);
        definir(unidadeAtendimento, item.v, true);
        definir(cnesAtendimento, item.c, true);
      });
    }
    function observarLocal(campos, grupo) {
      if (!grupo) return;
      campos.filter(Boolean).forEach(function (el) {
        var anterior = norm(el.value);
        function mudou(evento) {
          var atual = norm(el.value);
          if (evento.isTrusted && anterior !== atual) grupo.reiniciar(null, true);
          anterior = atual;
        }
        el.addEventListener('input', mudou);
        el.addEventListener('visat:escolha-manual', function () {
          // A escolha na lista emite input sintético antes de sinalizar a ação manual.
          grupo.reiniciar(null, true);
        });
      });
    }
    observarLocal([municipioAtendimento, ufAtendimento, ibgeAtendimento], grupoAtendimento);
    observarLocal([municipioNotif, ufNotif, ibgeNotif], grupoUnidade);
    anexarLista(unidadeAtendimento, 'cnes', preencherUnidadeAtendimento, cnesAtendimento, estabelecimentoDoMunicipio);
    anexarLista(cnesAtendimento, 'cnes', preencherUnidadeAtendimento, null, estabelecimentoDoMunicipio);

    var investigadora = campo(raiz, ['munInvestigadora']);
    var cnesInvestigadora = campo(raiz, ['codUnidInv']);
    var grupoInvestigadora = ![investigadora, cnesInvestigadora].some(el => el?.dataset.visatLista) &&
      vincularCampos([investigadora, cnesInvestigadora]);
    function preencherInvestigadora(item) {
      grupoInvestigadora.preencher(function () {
        definir(investigadora, item.v, true);
        definir(cnesInvestigadora, item.c, true);
      });
    }
    anexarLista(investigadora, 'cnes', preencherInvestigadora);
    anexarLista(cnesInvestigadora, 'cnes', preencherInvestigadora);

    // A escolha inclui a UF para distinguir municípios com o mesmo nome.
    [
      [municipioNotif, ibgeNotif, ufNotif],
      [campo(raiz, ['munRes']), campo(raiz, ['ibgeRes']), campo(raiz, ['ufRes'])],
      [campo(raiz, ['munEmp']), campo(raiz, ['ibgeEmp']), campo(raiz, ['ufEmp'])],
      [campo(raiz, ['munOcorrencia']), campo(raiz, ['ibgeOcorrencia']), campo(raiz, ['ufOcorrencia'])],
      [campo(raiz, ['munAtendimento']), campo(raiz, ['ibgeAtendimento']), campo(raiz, ['ufAtendimento'])]
    ].forEach(function (t) {
      var municipio = t[0], ibge = t[1], uf = t[2];
      if (!municipio || !ibge || municipio.closest('[data-bloco-empregador]')) return;
      // Ao editar a localização, descarta o código anterior e resolve a nova combinação.
      if (municipio.dataset.visatLista) return;
      var localEmpresa = municipio.dataset.key === 'munEmp';
      function limparEmpresa() {
        municipio.dispatchEvent(new Event('visat:trocar-local-empresa'));
      }
      [municipio, uf].filter(Boolean).forEach(function (el) {
        var anterior = norm(el.value);
        el.addEventListener('input', function (evento) {
          var atual = norm(el.value);
          var mudou = anterior && anterior !== atual;
          anterior = atual;
          if (!evento.isTrusted) return;
          limparCampo(ibge);
          if (el === uf && mudou && municipio.dataset.key !== 'munRes') {
            limparCampo(municipio);
          }
          if (localEmpresa && mudou) {
            limparEmpresa();
          }
        });
      });
      if (uf) uf.addEventListener('change', function (evento) {
        if (evento.isTrusted) municipio.dispatchEvent(new Event('blur'));
      });
      function preencherMunicipio(item, escolhaManual) {
        var mudouMunicipio = norm(municipio.value) !== norm(item.v) || norm(uf?.value) !== norm(item.uf) ||
          Boolean(ibge.value && ibge.value.slice(0, 6) !== item.c);
        if (localEmpresa && escolhaManual &&
            ((ibge.value && ibge.value !== item.c) ||
             (municipio.value && norm(municipio.value) !== norm(item.v)) ||
             (uf?.value && norm(uf.value) !== norm(item.uf)))) limparEmpresa();
        definir(ibge, item.c, true);
        definir(municipio, item.v, true);
        definir(uf, item.uf, true);
        if (escolhaManual && mudouMunicipio) municipio.dispatchEvent(new Event('visat:escolha-manual'));
      }
      anexarLista(municipio, 'mun', preencherMunicipio, ibge);
    });

    anexarLista(raiz.querySelector('#sinan-pais'), 'pais');
    // Ocupação -> CBO
    var ocupacao = campo(raiz, ['ocupacao']);
    anexarLista(ocupacao, 'cbo', function (item) { definir(ocupacao, item.v, true); });
    // Ocupação anterior -> mesma lista da CBO
    var ocupacaoAnterior = campo(raiz, ['ocupacaoAnterior']);
    anexarLista(ocupacaoAnterior, 'cbo', function (item) { definir(ocupacaoAnterior, item.v, true); });
    ['cnae', 'cnaePrincipal', 'cnaePrinc'].forEach(function (chave) {
      var cnae = campo(raiz, [chave]);
      anexarLista(cnae, 'cnae', function (item) { definir(cnae, item.v, true); });
    });
    // A emissão da CAT é um serviço externo distinto da notificação.
    raiz.querySelectorAll('[data-chips="cat"]').forEach(function (grupo) {
      if (grupo.parentElement.querySelector('[data-visat-link-cat]')) return;
      var opcoes = grupo.nextElementSibling?.matches('select') ? grupo.nextElementSibling : grupo;
      var link = document.createElement('a');
      link.dataset.visatLinkCat = '';
      link.className = 'field-help';
      link.href = 'https://www.gov.br/pt-br/servicos/registrar-comunicacao-de-acidente-de-trabalho-cat';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Cadastrar CAT';
      opcoes.after(link);
    });
    // Diagnóstico -> CID-10: busca restrita ao escopo de cada ficha em js/cid-qualificado.js.
  }

  function raizDoFormulario(el) {
    return el.closest('[class*="inline"]') || el.closest('form') || el.closest('section') || document;
  }

  var agendado = null;
  function examinar() {
    clearTimeout(agendado);
    agendado = setTimeout(function () {
      var raizes = new Set();
      document.querySelectorAll('[data-key]').forEach(function (el) { raizes.add(raizDoFormulario(el)); });
      raizes.forEach(configurar);
    }, 120);
  }

  function iniciar() {
    if (!document.querySelector('template[id^="form-"]') && !document.getElementById('busca')) return;
    new MutationObserver(examinar).observe(document.body, { childList: true, subtree: true });
    examinar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

