/* Resumo público de revisão da réplica. */
(() => {
  'use strict';
  const css = new URL('resumo-observacoes.css?v=2', document.currentScript.src).href;
  const registros = [
    [1, '[data-visat-cid]', 'Consulta à CID-10', 'ajuste', 'Réplica · Campos de CID da ficha', 'A ficha carrega a tabela do agravo para conferir o código e mostrar sua descrição.'],
    [2, '#sinan-unid', 'Unidade notificadora e CNES', 'ajuste', 'Réplica e Google Site VISAT · Identificação da unidade notificadora', 'Ao mudar o município, a unidade anterior é limpa. Escolha novamente uma unidade da localidade informada.'],
    [3, '#sinan-cep', 'CEP de residência', 'ajuste', 'Réplica e Google Site VISAT · Endereço de residência', 'A ficha também consulta o CEP ao sair do campo e preenche os dados de endereço disponíveis.'],
    [4, '#sinan-nasc', 'Nascimento e idade', 'ajuste', 'Réplica e Google Site VISAT · Identificação da pessoa e data do agravo', 'A identificação mostra a idade atual. A idade na data do acidente, do diagnóstico ou dos primeiros sintomas tem rótulo próprio e segue para o PDF.'],
    [5, '#btnImprimir', 'PDF final das dez fichas', 'conferido', 'Homologação das fichas de profissional externo · Revisão e impressão', 'Os PDFs com dados fictícios foram conferidos quanto a idade, endereço, CNES, CBO, CNAE, CNPJ e CID, conforme os campos de cada ficha.'],
    [6, '[data-key="cnpj"], [data-key="cnpjEmp"]', 'Mensagem para CNPJ inválido', 'conferido', 'Réplica e Google Site VISAT · Identificação do empregador', 'Testado nas duas versões. Ao sair do campo com 14 algarismos iguais, a ficha informa “CNPJ inválido. Confira o número informado.”'],
    [7, null, 'Rolagem no celular', 'pendente', 'Google Site VISAT · Material Biológico', 'O formulário incorporado apresenta rolagem dentro da página. Falta qualificar a navegação no celular.'],
    [8, null, 'Observações de Como notificar', 'ajuste', 'Réplica · abertura e fechamento de formulários', 'Os números e balões da página ficam ocultos durante o preenchimento e reaparecem ao voltar à consulta.'],
    [9, '[data-visat-cid="mental"]', 'Edição da CID-10 do Sinan Net', 'concluido', 'Transtornos mentais · Campo CID-10 do diagnóstico', 'O Ministério da Saúde disponibiliza o Sinan Net em âmbito nacional. A instalação local utiliza a classificação nacional da CID-10. F90 e suas subcategorias F90.0, F90.1, F90.8 e F90.9 conferem com a tabela nacional da RNDS.']
  ].map(([numero,seletor,titulo,situacao,local,texto]) => ({numero,seletor,titulo,situacao,local,texto}));
  const nomes = {
    'index':'Início','doencas':'Doenças relacionadas ao trabalho','acidentes':'Acidentes de trabalho',
    'como-notificar':'Como notificar','notificacao':'Como notificar','consulta-sites':'Como notificar',
    'denuncias':'Denúncias','inspecoes':'Inspeções','legislacao':'Legislação','materiais':'Materiais e cursos',
    'contatos':'Contatos','dados':'Dados e indicadores','conheca':'Conheça a VISAT'
  };
  const status = {
    feito:['✅','Feito'],aprovado:['✅','Aprovado'],verificado:['✅','Conferido'],concluido:['✅','Concluído'],
    ajuste:['✅','Implementado'],conferido:['✅','Conferido em homologação'],parcial:['🟡','Implementado parcialmente'],
    deferido:['🟡','Deferido, aguardando aplicação'],pendente:['❌','Precisa de qualificação'],revisao:['🟡','Em revisão']
  };
  function elemento(tag,texto,classe) {
    const el = document.createElement(tag);
    if (texto) el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  }
  function estilo(pai) {
    const link = document.createElement('link');link.rel='stylesheet';link.href=css;pai.append(link);
  }
  function filtro(rotulo,opcoes) {
    const label=elemento('label',rotulo),select=elemento('select');
    for (const [valor,texto] of opcoes) select.add(new Option(texto,valor));
    label.append(select);return [label,select];
  }
  const cabecalho=document.querySelector('[data-visat-moldura="cabecalho"]')?.shadowRoot;
  const faixa=cabecalho?.querySelector('.notice');
  if (!faixa) return;
  estilo(cabecalho);estilo(document.head);
  const abrir=elemento('button','☷','visat-resumo-abrir');abrir.type='button';
  abrir.title='Lista de observações e ajustes';abrir.setAttribute('aria-label',abrir.title);abrir.setAttribute('aria-haspopup','dialog');
  faixa.append(abrir);
  const dialog=elemento('dialog',null,'visat-resumo-dialog');
  const topo=elemento('div',null,'vr-topo'), linha=elemento('div',null,'vr-titulo');
  const titulo=elemento('h2','Observações e ajustes');titulo.id='visat-titulo-resumo';
  dialog.setAttribute('aria-labelledby',titulo.id);
  const fechar=elemento('button','Fechar','vr-fechar');fechar.type='button';linha.append(titulo,fechar);
  const filtros=elemento('div',null,'vr-filtros');
  const [labelEscopo,escopo]=filtro('Exibir',[['todos','Todas as páginas'],['ficha','Esta ficha']]);
  const [labelEstado,estado]=filtro('Situação',[['todos','Todas'],['ok','✅ Aprovado, feito ou conferido'],['pendente','❌ Precisa de qualificação'],['revisao','🟡 Em revisão, parcial ou deferido']]);
  filtros.append(labelEscopo,labelEstado);topo.append(linha,filtros);
  const corpo=elemento('div',null,'vr-corpo');dialog.append(topo,corpo);document.body.append(dialog);
  let equipe=[],mensagem='';
  const destinosConsolidados = new Map();
  let casoSelecionado = '', origem = null;
  function paginaDe(pagina) {
    const arquivo=String(pagina||'').split('/').pop().replace(/\.html$/,'');
    return nomes[arquivo] || arquivo || 'Início';
  }
  function render() {
    if (!dialog.open) return;
    const ficha=document.querySelector('#resultado .acidente-inline');
    const restrito=escopo.value==='ficha' && !!ficha;
    const rows=registros.filter(r=>!restrito || (r.seletor && ficha.querySelector(r.seletor)) || r.numero===8)
      .map(r=>({...r,grupo:'Qualificação das fichas',prefixo:'Ajuste'}));
    if (!restrito) rows.push(...equipe);
    const quais=rows.filter(r=>estado.value==='todos' ||
      (estado.value==='ok' && ['ajuste','conferido','aprovado','concluido','verificado','feito'].includes(r.situacao)) ||
      (estado.value==='revisao' && ['revisao','parcial','deferido'].includes(r.situacao)) || r.situacao===estado.value);
    const frag=document.createDocumentFragment();
    const contagem=elemento('p',quais.length+' '+(quais.length===1?'item':'itens')+(mensagem&&!restrito?' · '+mensagem:''),'vr-contagem');
    contagem.setAttribute('role','status');frag.append(contagem);
    const grupos=new Map();
    const manterFoco = corpo.contains(document.activeElement);
    for (const r of quais) {
      if (!grupos.has(r.grupo)) {
        const sec=elemento('section');sec.append(elemento('h3',r.grupo));const ol=elemento('ol');sec.append(ol);frag.append(sec);grupos.set(r.grupo,ol);
      }
      const li=elemento('li'), [simbolo,nome]=status[r.situacao];
      li.id = r.idCaso || 'ajuste-' + r.numero;
      li.tabIndex = -1;
      if (li.id === casoSelecionado) li.classList.add('vr-selecionado');
      li.append(elemento('strong',r.prefixo+' Nº '+r.numero+' · '+simbolo+' '+nome+(r.titulo?' · '+r.titulo:'')+(r.proprio?' · Minha':'')));
      if(r.local) li.append(elemento('p',r.local,'vr-local'));
      li.append(elemento('p',r.texto));grupos.get(r.grupo).append(li);
    }
    if (!quais.length) frag.append(elemento('p','Nenhum item para esta seleção.'));
    corpo.replaceChildren(frag);
    if (manterFoco) (document.getElementById(casoSelecionado) || fechar).focus({preventScroll:true});
  }
  function abrirLista(idCaso, acionador) {
    const temFicha = !!document.querySelector('#resultado .acidente-inline');
    escopo.options[1].disabled = !temFicha;
    escopo.value = temFicha && !idCaso.startsWith('observacao-') ? 'ficha' : 'todos';
    estado.value = 'todos';
    idCaso = destinosConsolidados.get(idCaso) || idCaso;
    casoSelecionado = idCaso;
    origem = acionador;
    dialog.showModal();
    render();
    const caso = idCaso && document.getElementById(idCaso);
    if (caso) {
      caso.focus({preventScroll:true});
      const deslocamento = caso.getBoundingClientRect().top - topo.getBoundingClientRect().bottom - 12;
      dialog.scrollTop += deslocamento;
    } else {
      dialog.scrollTop = 0;
      fechar.focus();
    }
  }
  abrir.addEventListener('click', () => abrirLista('', abrir));
  fechar.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    const obsId = origem?.dataset.obsId;
    const alvo = origem?.isConnected ? origem :
      obsId && document.querySelector('.vo-pin[data-obs-id="' + CSS.escape(obsId) + '"]');
    (alvo || abrir).focus({preventScroll:true});
    origem = null;
    casoSelecionado = '';
  });
  escopo.addEventListener('change',render);estado.addEventListener('change',render);
  window.visatResumoPublico = {
    registros, status, abrirLista,
    atualizar(lista, classificar, textoAplicacao, estadoDaLista, obterRegistro, deMinhaAutoria, rotuloDataDeAjuste) {
      destinosConsolidados.clear();
      const ativos = new Set(lista.map(o => o.id));
      equipe = lista.flatMap((o, indice) => {
        const registro = obterRegistro(o);
        if (registro.registroPrincipal && ativos.has(registro.registroPrincipal)) {
          destinosConsolidados.set('observacao-' + o.id, 'observacao-' + registro.registroPrincipal);
          return [];
        }
        const pagina = paginaDe(o.pagina);
        const aplicacao = textoAplicacao(o);
        return {idCaso:'observacao-' + o.id, grupo:'Observações da equipe',
          numero:indice + 1, prefixo:'Observação', proprio:deMinhaAutoria(o.id),
          situacao:classificar(o), titulo:registro.titulo || '',
          local:[registro.local || pagina+(aplicacao?' · '+aplicacao:''), rotuloDataDeAjuste(registro)].filter(Boolean).join(' · '),
          texto:[registro.resolucao || String(o.texto || ''), registro.notaRevisao].filter(Boolean).join(' — ')};
      });
      mensagem=/Sem conexão|Carregando/.test(estadoDaLista)?estadoDaLista:'';
      render();
    }
  };
  document.dispatchEvent(new Event('visat:resumo-disponivel'));
})();
/* Observações de revisão (réplica VISAT): clique duas vezes com o botão direito para incluir uma observação. Salvas na planilha da réplica (Apps Script). */ (function () { if (window.__visatObs) return; window.__visatObs = true; var API = 'https://script.google.com/macros/s/AKfycbxuPlbBKq-vBFRcdhX5B3IH2SE1Jv6W-pa_-nnUuk2D4RsyjL4FQzPfUe6mB2qqcEEc/exec'; var CACHE = 'visat-replica-observacoes-publicas';
  try {
    localStorage.removeItem('visat-replica-observacoes-cache');
    localStorage.removeItem('visat-replica-observacoes-autor');
  } catch (e) {} var pagina = location.pathname.replace(/^\/+/, '') || 'index.html'; var titulo = document.title || pagina; var lista = [], estado = 'Carregando…', gravando = false, revisao = 0; function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } } try { lista = JSON.parse(ls(CACHE) || '[]'); } catch (e) { lista = []; } function guardar(l) { lista = l || []; ls(CACHE, JSON.stringify(lista)); desenhar(); } function receber(r) { return r.json().then(function (j) { if (!r.ok || !j.ok || !Array.isArray(j.obs)) throw new Error(j.erro || 'erro'); return j.obs.map(function (registro) {
        var publico = Object.assign({}, registro);
        delete publico.autor;
        return publico;
      }); }); } function falhou() { estado = 'Sem conexão com a planilha. Tente de novo em instantes.'; desenhar(); } function carregar() {
    if (gravando) return;
    var atual = ++revisao;
    var observacoes = fetch(API, { cache: 'no-store' }).then(receber);
    var situacoes = fetch(enderecoSituacoes, { cache: 'no-store' }).then(function (resposta) {
      if (!resposta.ok) throw new Error('Situações indisponíveis.');
      return resposta.json();
    }).catch(function () { return situacoesObservacoes; });
    Promise.all([observacoes, situacoes]).then(function (resultados) {
      if (atual !== revisao) return;
      var obs = resultados[0];
      situacoesObservacoes = resultados[1] || {};
      if (!estado.startsWith('Observação ')) estado = 'Observações atualizadas.';
      guardar(obs);
    }).catch(function () { if (atual === revisao) falhou(); });
  } function novaChaveMovimento() {
    var bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
  }

  var chavesMovimento = Object.create(null);
  function guardarChaveMovimento(id, chave) {
    chavesMovimento[id] = chave;
    ls('visat-mover-' + id, chave);
  }
  function chaveGuardada(id) {
    return chavesMovimento[id] || ls('visat-mover-' + id) || '';
  }

  function enviar(d, caixa) {
    if (gravando) return;
    gravando = true;
    revisao++;
    var aviso = caixa.querySelector('.vo-aviso');
    var controles = caixa.querySelectorAll('button, input, textarea');
    controles.forEach(function (el) { el.disabled = true; });
    aviso.textContent = 'Salvando…';
    guardarChaveMovimento(d.id, d.chaveMovimento);
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(d)
    }).then(receber).then(function (obs) {
      var registro = obs.find(function (o) { return String(o.id) === String(d.id) && o.pagina === d.pagina; });
      if (!registro) throw new Error('Gravação não confirmada');
      if (d.acao === 'editar' && registro.texto !== d.texto) throw new Error('Edição não confirmada');
      var numero = obs.indexOf(registro) + 1;
      estado = registro.texto === d.texto ? 'Observação nº ' + numero + ' salva nesta página.' : 'Observação já salva com o texto do primeiro envio.';
      gravando = false;
      fecharCaixa();
      if (painel) painel.hidden = false;
      guardar(obs);
      var adicionar = painel && painel.querySelector('[data-a="adicionar"]');
      if (adicionar) adicionar.focus();
    }).catch(function () {
      aviso.textContent = 'Não foi possível confirmar o salvamento. Seu texto continua aqui. Tente novamente.';
      controles.forEach(function (el) { el.disabled = false; });
      gravando = false;
    });
  }

  var estilo = document.createElement('link');
  estilo.rel = 'stylesheet';
  // O arquivo de situações publica só o grau de aplicação por destino, sem dados de autoria.
  var enderecoSituacoes = new URL('observacoes-status.json', document.currentScript.src);
  var situacoesObservacoes = {};
  var enderecoEstilo = new URL('observacoes.css', document.currentScript.src);
  enderecoEstilo.search = new URL(document.currentScript.src).search;
  estilo.href = enderecoEstilo.href;
  document.head.appendChild(estilo); var camada = document.createElement('div'); camada.setAttribute('data-vo', ''); camada.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;'; document.body.appendChild(camada); var caixaAberta = null; function fecharCaixa() { if (gravando) return; if (caixaAberta) { caixaAberta.remove(); caixaAberta = null; } } function daPagina() { return lista.filter(function (o) { return o.pagina === pagina; }); } function largura() { return Math.max(document.documentElement.scrollWidth, 1); } function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); } function avisarMovimento(mensagem) {
    if (!retornoMovimento) return;
    retornoMovimento.textContent = mensagem;
    retornoMovimento.hidden = false;
    clearTimeout(prazoRetorno);
    if (mensagem !== 'Salvando posição…') {
      prazoRetorno = setTimeout(function () { retornoMovimento.hidden = true; }, 4500);
    }
  }

  function moverObservacao(obs, xr, y) {
    gravando = true;
    revisao++;
    avisarMovimento('Salvando posição…');
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao: 'mover', id: obs.id, pagina: obs.pagina, xr: xr, y: y, chaveMovimento: chaveGuardada(obs.id) })
    }).then(receber).then(function (dados) {
      var registro = dados.find(function (o) { return String(o.id) === String(obs.id); });
      if (!registro || Math.abs(registro.xr - xr) > 0.000001 || Number(registro.y) !== y) {
        throw new Error('Posição não confirmada');
      }
      estado = 'Posição da observação salva.';
      guardar(dados);
      avisarMovimento(estado);
    }).catch(function () {
      estado = 'Não foi possível confirmar a nova posição.';
      avisarMovimento(estado + ' Arraste o número para tentar novamente.');
    }).finally(function () {
      gravando = false;
      pinoEmMovimento = null;
      desenhar();
    });
  }

  function prepararMarcador(pino, obs) {
    var gesto = null;
    var ignorarClique = false;
    var quadroRolagem = 0;

    function atualizarPosicao() {
      var w = largura();
      var h = document.documentElement.scrollHeight;
      var dx = gesto.x - gesto.inicioX + window.scrollX - gesto.scrollX;
      var dy = gesto.y - gesto.inicioY + window.scrollY - gesto.scrollY;
      gesto.posX = Math.min(Math.max(gesto.baseX + dx, 16), Math.max(16, w - 16));
      gesto.posY = Math.min(Math.max(gesto.baseY + dy, 16), Math.max(16, h - 16));
      pino.style.left = gesto.posX + 'px';
      pino.style.top = gesto.posY + 'px';
    }

    function rolarNasBordas() {
      if (!gesto || !gesto.movido) return;
      var altura = window.innerHeight;
      var faixa = Math.min(64, altura / 4);
      var passo = 0;
      if (gesto.y < faixa) passo = -Math.ceil(Math.min(faixa, faixa - gesto.y) / 4);
      if (gesto.y > altura - faixa) passo = Math.ceil(Math.min(faixa, gesto.y - altura + faixa) / 4);
      if (passo) {
        var antes = window.scrollY;
        document.scrollingElement.scrollTop += passo;
        if (antes !== window.scrollY) atualizarPosicao();
      }
      quadroRolagem = requestAnimationFrame(rolarNasBordas);
    }

    pino.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || gravando || caixaAberta || pinoEmMovimento) return;
      e.preventDefault();
      esconderLeitura();
      pino.focus({ preventScroll: true });
      ignorarClique = false;
      gesto = {
        id: e.pointerId, inicioX: e.clientX, inicioY: e.clientY, baseX: parseFloat(pino.style.left), baseY: parseFloat(pino.style.top),
        x: e.clientX, y: e.clientY, scrollX: window.scrollX, scrollY: window.scrollY, movido: false
      };
      pinoEmMovimento = pino;
      pino.setPointerCapture(e.pointerId);
      document.addEventListener('keydown', cancelarComEscape, true);
    });

    pino.addEventListener('pointermove', function (e) {
      if (!gesto || gesto.id !== e.pointerId) return;
      gesto.x = e.clientX;
      gesto.y = e.clientY;
      if (!gesto.movido) {
        if (Math.hypot(gesto.x - gesto.inicioX, gesto.y - gesto.inicioY) < 4) return;
        gesto.movido = true;
        pino.classList.add('vo-arrastando');
        document.documentElement.classList.add('vo-movendo-observacao');
        quadroRolagem = requestAnimationFrame(rolarNasBordas);
      }
      atualizarPosicao();
    });

    function cancelarComEscape(e) {
      if (e.key !== 'Escape' || !gesto) return;
      e.preventDefault();
      e.stopPropagation();
      concluir(gesto.id, false);
    }

    function concluir(id, soltar) {
      if (!gesto || gesto.id !== id) return;
      var atual = gesto;
      gesto = null;
      cancelAnimationFrame(quadroRolagem);
      document.removeEventListener('keydown', cancelarComEscape, true);
      document.documentElement.classList.remove('vo-movendo-observacao');
      pino.classList.remove('vo-arrastando');
      if (pino.hasPointerCapture(id)) pino.releasePointerCapture(id);
      ignorarClique = atual.movido;
      if (soltar && atual.movido) {
        moverObservacao(obs, Number((atual.posX / largura()).toFixed(6)), Math.round(atual.posY));
      } else {
        pinoEmMovimento = null;
        if (atual.movido) desenhar();
      }
    }

    pino.addEventListener('pointerup', function (e) { concluir(e.pointerId, true); });
    pino.addEventListener('pointercancel', function (e) { concluir(e.pointerId, false); });
    pino.addEventListener('lostpointercapture', function (e) { concluir(e.pointerId, false); });
    pino.addEventListener('click', function (e) {
      e.stopPropagation();
      if ((ignorarClique && e.detail !== 0) || gravando) return;
      if (!chaveGuardada(obs.id) && window.visatResumoPublico) {
        esconderLeitura();
        window.visatResumoPublico.abrirLista('observacao-' + obs.id, pino);
        return;
      }
      abrirCaixa(obs.xr * largura(), obs.y, obs);
    });
  }

  var locaisObservacoes = {
  "inicio-acesso": [
    ["#acesso"]
  ],
  "acidentes-referencia": [
    ["main summary","Acidente de trabalho com exposição a material biológico"]
  ],
  "contatos-dados-funcionais": [
    ["#equipe"]
  ],
  "material-biologico-link-secao": [
    ["main summary","Acidente de trabalho com exposição a material biológico"]
  ],
  "contatos-presencial": [
    ["#presencial"]
  ],
  "notificacao-celk-ocupacao-cnae": [
    ["label[for='perfil-municipal']"],
    ["#h-perfil"],
    ["button[data-id^='1-b-acidente']"]
  ],
  "acidentes-cat-acesso": [
    [
      ".context a[href*='registrar-comunicacao-de-acidente']",
      null,
      null,
      true
    ]
  ],
  "material-biologico-pack": [
    ["h2","Orientação e protocolo","Acidente de trabalho com exposição a material biológico"],
    ["main summary","Acidente de trabalho com exposição a material biológico"]
  ],
  "doencas-disturbio-voz-esus": [
    [".content p","Obs.","Distúrbio de voz relacionado ao trabalho"],
    ["main summary","Distúrbio de voz relacionado ao trabalho"]
  ],
  "doencas-intoxicacao-notificacao": [
    [
      "main p:has(a[href*='/view/gerve/'])",
      null,
      "Intoxicação exógena relacionada ao trabalho"
    ],
    ["main summary","Intoxicação exógena relacionada ao trabalho"]
  ],
  "legislacao-todas-nrs": [
    ["main summary","NR-1 e NR-17"]
  ],
  "contatos-identificacao-equipe": [
    ["#equipe"]
  ],
  "materiais-guia-at-pqa": [
    ["main h2","Materiais de apoio"]
  ],
  "materiais-minutas-validacao": [
    ["main h2","Materiais de apoio"]
  ],
  "acidentes-cias-floripa-on": [
    [
      ".context a[href*='servicos.floripa.sc.gov.br']",
      null,
      null,
      true
    ]
  ],
  "dados-paineis-acesso": [
    ["main a","Abrir painel de acidentes de trabalho","Painéis da VISAT"],
    ["main summary","Painéis da VISAT"]
  ],
  "material-biologico-f02": [
    ["h2","Orientação e protocolo","Acidente de trabalho com exposição a material biológico"],
    ["main summary","Acidente de trabalho com exposição a material biológico"]
  ],
  "doencas-pair-pack": [
    ["main summary","Perda auditiva relacionada ao trabalho e PAIR"]
  ],
  "doencas-pneumoconioses-pack": [
    ["main summary","Pneumoconioses relacionadas ao trabalho"]
  ],
  "doencas-tmrt-pack": [
    ["main summary","Transtornos mentais relacionados ao trabalho"]
  ]
};
  var pinosAncorados = [];
  var alvosReservados = new Map();
  var quadroPosicao = 0;

  function alvoVisivel(alvo) {
    var fechado = alvo.closest('details:not([open])');
    if (fechado && !fechado.querySelector('summary').contains(alvo)) return false;
    var area = alvo.getBoundingClientRect();
    return area.width > 0 && area.height > 0;
  }

  function buscarAlvo(opcoes) {
    for (var opcao of opcoes) {
      var [seletor, trecho, grupo, externo] = opcao;
      var alvo = Array.from(document.querySelectorAll(seletor)).find(function (el) {
        if (trecho && !el.textContent.trim().startsWith(trecho)) return false;
        if (grupo && el.closest('details')?.querySelector('summary')?.textContent.trim() !== grupo) return false;
        return alvoVisivel(el);
      });
      if (alvo) return { elemento: alvo, externo: externo };
    }
    return null;
  }

  function agendarPosicao() {
    if (!quadroPosicao) quadroPosicao = requestAnimationFrame(posicionarAncorados);
  }

  function posicionarAncorados() {
    quadroPosicao = 0;
    if (pinoEmMovimento) return;
    var grupos = new Map();
    pinosAncorados.forEach(function (entrada) {
      var alvo = buscarAlvo(entrada.opcoes);
      if (!alvo) {
        entrada.pino.style.left = (entrada.obs.xr * largura()) + 'px';
        entrada.pino.style.top = entrada.obs.y + 'px';
        return;
      }
      if (!grupos.has(alvo.elemento)) grupos.set(alvo.elemento, { externo: alvo.externo, pinos: [] });
      grupos.get(alvo.elemento).pinos.push(entrada.pino);
    });

    alvosReservados.forEach(function (reserva, el) {
      if (grupos.has(el)) return;
      el.classList.remove('vo-alvo-marcador', 'vo-alvo-marcador-externo');
      el.style.removeProperty('--vo-largura-grupo');
      el.style.removeProperty('--vo-altura-grupo');
      alvosReservados.delete(el);
    });
    grupos.forEach(function (grupo, el) {
      var colunas = Math.min(2, grupo.pinos.length);
      var linhas = Math.ceil(grupo.pinos.length / colunas);
      var reserva = [colunas, linhas, !!grupo.externo].join('/');
      if (alvosReservados.get(el) === reserva) return;
      el.style.setProperty('--vo-largura-grupo', (colunas * 42 + 12) + 'px');
      el.style.setProperty('--vo-altura-grupo', (linhas * 40 + 8) + 'px');
      el.classList.toggle('vo-alvo-marcador', !grupo.externo);
      el.classList.toggle('vo-alvo-marcador-externo', !!grupo.externo);
      alvosReservados.set(el, reserva);
    });

    grupos.forEach(function (grupo, el) {
      var area = el.getBoundingClientRect();
      var colunas = Math.min(2, grupo.pinos.length);
      var linhas = Math.ceil(grupo.pinos.length / colunas);
      var direita = Math.min(area.right + (grupo.externo ? 26 : -23), document.documentElement.clientWidth - 24);
      var meio = area.top + area.height / 2;
      grupo.pinos.forEach(function (pino, i) {
        pino.style.left = (window.scrollX + direita - (colunas - 1 - i % colunas) * 42) + 'px';
        pino.style.top = (window.scrollY + meio + (Math.floor(i / colunas) - (linhas - 1) / 2) * 40) + 'px';
      });
    });
  }

  function registroObservacao(obs) {
    var dados = situacoesObservacoes || {};
    var item = dados[obs.id] || {};
    if (item.registroPrincipal && Object.hasOwn(dados, item.registroPrincipal)) {
      return Object.assign({}, dados[item.registroPrincipal], item);
    }
    return item;
  }

  function classificarObservacao(obs) {
    var st = registroObservacao(obs);
    if (['feito','aprovado'].includes(obs.situacao)) return obs.situacao;
    if (obs.situacao === 'revisao' && st.replica !== 'parcial') return 'revisao';
    if (st.resultado === 'aprovado' || st.resultado === 'verificado') return st.resultado;
    if (st.replica === 'parcial' || st.site === 'parcial') return 'parcial';
    if (st.replica === 'integral' || st.site === 'integral') return 'ajuste';
    return st.deferida ? 'deferido' : 'revisao';
  }

  var formatoDataObservacao = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit'
  });

  function instanteObservacao(obs) {
    // Os registros criados no portal usam Date.now() no início do identificador.
    var partes = /^(\d{13})-/.exec(obs.id);
    return partes ? Number(partes[1]) : null;
  }

  function dataObservacao(obs) {
    var instante = instanteObservacao(obs);
    return instante === null ? '' : formatoDataObservacao.format(instante);
  }

  function textoAplicacao(obs) {
    var situacao = registroObservacao(obs);
    if (!situacao || typeof situacao !== 'object') return '';
    var avisos = [];
    if (situacao.deferida === true) avisos.push('Observação deferida.');
    var graus = { parcial: 'parcialmente', integral: 'integralmente' };
    var replica = graus[situacao.replica];
    var site = graus[situacao.site];
    if (Object.hasOwn(graus, situacao.replica)) avisos.push('Aplicada ' + replica + ' na réplica.');
    if (Object.hasOwn(graus, situacao.site)) avisos.push('Aplicada ' + site + ' no Portal VISAT (Google Sites).');
    return avisos.join('\n');
  }

  function rotuloDataDeAjuste(registro) {
    var data = registro.dataAjuste || registro.dataConferencia;
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return '';
    return (registro.dataAjuste ? 'Ajuste registrado em ' : 'Conferido em ') +
      data.slice(8, 10) + '/' + data.slice(5, 7) + '/' + data.slice(2, 4);
  }

  function desenhar() {
    window.visatResumoPublico?.atualizar(lista, classificarObservacao, textoAplicacao, estado, registroObservacao, function (id) { return Boolean(chaveGuardada(id)); }, rotuloDataDeAjuste);
    if (caixaAberta || pinoEmMovimento) { atualizarBotao(); return; }
    esconderLeitura();
    camada.innerHTML = '';
    pinosAncorados = [];
    daPagina().forEach(function (obs) {
      var registro = registroObservacao(obs);
      if (registro.registroPrincipal && lista.some(function (o) { return o.id === registro.registroPrincipal; })) return;
      var numero = lista.indexOf(obs) + 1;
      var pino = document.createElement('button');
      pino.type = 'button';
      pino.className = 'vo-pin';
      pino.dataset.obsId = obs.id;
      pino.textContent = numero;
      var proprio = Boolean(chaveGuardada(obs.id));
      var situacao = classificarObservacao(obs);
      var leitura = registro.resolucao ? (window.visatResumoPublico?.status[situacao]?.[1] || '') + ' · ' + registro.titulo + '\n' + registro.local + '\n' + registro.resolucao : (obs.situacao ? (window.visatResumoPublico?.status[situacao]?.join(' ') || '') + ' · ' : '') + obs.texto;
      var data = dataObservacao(obs);
      if (data) leitura = data + ' · ' + leitura;
      var ajuste = rotuloDataDeAjuste(registro);
      if (ajuste) leitura += '\n' + ajuste;
      if (registro.resultado) pino.dataset.revisaoEquipe = registro.resultado;
      var rotulo = (proprio ? 'Sua observação ' : 'Ler observação ') + numero;
      pino.classList.toggle('vo-proprio', proprio);
      var resolvida = ['ajuste','aprovado','verificado','feito'].includes(situacao);
      pino.classList.toggle('vo-implementada', resolvida);
      if (resolvida) {
        var marca = document.createElement('span');
        marca.className = 'vo-verificado';
        marca.setAttribute('aria-hidden', 'true');
        marca.textContent = '✓';
        pino.appendChild(marca);
      }
      var nomeSituacao = window.visatResumoPublico?.status[situacao][1];
      pino.setAttribute('aria-label', rotulo + (nomeSituacao ? ' · ' + nomeSituacao : '') + (ajuste ? ' · ' + ajuste : ''));
      if (proprio) {
        var selo = document.createElement('span');
        selo.className = 'vo-selo-proprio';
        selo.setAttribute('aria-hidden', 'true');
        selo.textContent = 'Minha';
        pino.appendChild(selo);
        pino.title = 'Sua observação nº ' + numero + '\n' + leitura + '\nClique para ler ou arraste para mover.';
      } else {
        pino.addEventListener('mouseenter', function () { mostrarLeitura(pino, leitura); });
        pino.addEventListener('mouseleave', esconderLeitura);
      }
      pino.style.left = (obs.xr * largura()) + 'px';
      pino.style.top = obs.y + 'px';
      var prefixo = 'docs-mapeamento-visat-';
      var chave = obs.id.startsWith(prefixo) ? obs.id.slice(prefixo.length) : '';
      var opcoes = Object.hasOwn(locaisObservacoes, chave) ? locaisObservacoes[chave] : null;
      if (registro.alvo) opcoes = [[registro.alvo]];
      if (opcoes && !proprio && !obs.posicaoManual) pinosAncorados.push({ pino: pino, obs: obs, opcoes: opcoes });
      prepararMarcador(pino, obs);
      camada.appendChild(pino);
    });
    posicionarAncorados();
    atualizarBotao();
  }

  function abrirCaixa(x, y, obs, editar) { if (document.body.classList.contains('modo-formulario-acidente')) return;
    esconderLeitura();
    if (caixaAberta) {
      if (caixaAberta.classList.contains('vo-leitura')) fecharCaixa();
      if (caixaAberta) {
        caixaAberta.querySelector('textarea,button').focus();
        return;
      }
    }
    if (painel) painel.hidden = true;
    var chave = obs ? chaveGuardada(obs.id) : novaChaveMovimento();
    var somenteLeitura = Boolean(obs && !editar);
    var caixa = document.createElement('div');
    caixa.className = somenteLeitura ? 'vo-caixa vo-leitura' : 'vo-caixa';
    caixa.setAttribute('role', 'dialog');
    if (obs) caixa.dataset.obsId = obs.id;
    caixa.setAttribute('aria-label', somenteLeitura ? (chave ? 'Sua observação' : 'Observação de revisão') : obs ? 'Editar sua observação' : 'Nova observação');
    caixa.addEventListener('click', function (e) { e.stopPropagation(); });
    caixa.addEventListener('contextmenu', function (e) { e.stopPropagation(); });
    function fechar() { fecharCaixa(); desenhar(); }

    if (somenteLeitura) {
      caixa.innerHTML = '<strong>' + (chave ? 'Sua observação' : 'Observação de revisão') + '</strong>' +
        '<p class="vo-texto-leitura"></p>' +
        '<div class="vo-acoes"><button type="button" class="vo-cancel">Fechar</button>' +
        (chave ? '<button type="button" class="vo-ok">Editar</button>' : '') +
        '</div>';
      var data = dataObservacao(obs);
      var ajuste = rotuloDataDeAjuste(registroObservacao(obs));
      caixa.querySelector('.vo-texto-leitura').textContent =
        [data ? data + ' · ' + obs.texto : obs.texto, ajuste].filter(Boolean).join('\n');
      caixa.querySelector('.vo-cancel').addEventListener('click', fechar);
      if (chave) {
        caixa.querySelector('.vo-ok').addEventListener('click', function () {
          fecharCaixa();
          abrirCaixa(x, y, obs, true);
        });
      }
    } else {
      var id = obs ? obs.id : Date.now() + '-' + Math.random().toString(36).slice(2, 10);
      caixa.innerHTML = '<strong>' + (obs ? 'Editar sua observação' : 'Incluir observação') + '</strong>' +
        '<label>Observação<textarea required maxlength="5000" aria-label="Observação" placeholder="Escreva sua observação sobre esta página"></textarea></label>' +
        '<p class="vo-aviso" role="status" aria-live="polite"></p>' +
        (obs ? '' : '<input type="text" aria-label="Seu nome" aria-describedby="vo-autor-privado" placeholder="Seu nome (opcional)">' +
          '<small id="vo-autor-privado">Visível apenas para a responsável pela revisão.</small>') +
        '<div class="vo-acoes"><button type="button" class="vo-cancel">Cancelar</button>' +
        '<button type="button" class="vo-ok">Salvar</button></div>';
      var texto = caixa.querySelector('textarea');
      if (obs) texto.value = obs.texto;
      caixa.querySelector('.vo-cancel').addEventListener('click', fechar);
      caixa.querySelector('.vo-ok').addEventListener('click', function () {
        var comentario = texto.value.trim();
        if (!comentario) {
          caixa.querySelector('.vo-aviso').textContent = 'Escreva uma observação para salvar.';
          texto.focus();
          return;
        }
        var dados = { id: id, pagina: pagina, texto: comentario, chaveMovimento: chave };
        if (obs) {
          dados.acao = 'editar';
        } else {
          dados.acao = 'criar';
          dados.titulo = titulo;
          dados.xr = x / largura();
          dados.y = y;
          dados.autor = caixa.querySelector('input').value.trim();
        }
        enviar(dados, caixa);
      });
    }
    camada.appendChild(caixa);
    caixaAberta = caixa;
    caixa.querySelector('textarea,button').focus();
  }

  var ultimo = 0, ux = 0, uy = 0; document.addEventListener('contextmenu', function (e) { var agora = Date.now(); if (agora - ultimo < 900 && Math.abs(e.pageX - ux) < 30 && Math.abs(e.pageY - uy) < 30) { e.preventDefault(); ultimo = 0; abrirCaixa(e.pageX, e.pageY, null); return; } ultimo = agora; ux = e.pageX; uy = e.pageY; }, true);  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return;
    if (!caixaAberta) { if (painel) painel.hidden = true; return; }
    var id = caixaAberta.dataset.obsId;
    fecharCaixa();
    if (id && !caixaAberta) Array.from(camada.querySelectorAll('.vo-pin')).find(function (pino) {
      return pino.dataset.obsId === id;
    })?.focus(); }); var botao = null, painel = null, atalhos = null;
  var pinoEmMovimento = null, retornoMovimento = null, prazoRetorno; var leituraHover;
  function esconderLeitura() {
    if (leituraHover) leituraHover.hidden = true;
  }
  function mostrarLeitura(pino, texto) {
    if (caixaAberta) return;
    if (!leituraHover) {
      leituraHover = document.createElement('div');
      leituraHover.className = 'vo-leitura-hover';
      leituraHover.setAttribute('role', 'tooltip');
      document.body.appendChild(leituraHover);
    }
    leituraHover.textContent = texto;
    leituraHover.hidden = false;
    var ponto = pino.getBoundingClientRect();
    var esquerda = Math.max(8, Math.min(ponto.left, window.innerWidth - leituraHover.offsetWidth - 8));
    var topo = ponto.bottom + 8;
    if (topo + leituraHover.offsetHeight > window.innerHeight - 8) topo = ponto.top - leituraHover.offsetHeight - 8;
    leituraHover.style.left = esquerda + 'px';
    leituraHover.style.top = Math.max(8, topo) + 'px';
  }

  function minhasObservacoes() {
    return lista.filter(function (o) { return Boolean(chaveGuardada(o.id)); });
  }

  function consultarMinhas() {
    var provas = minhasObservacoes().map(function (o) {
      return { id: o.id, chaveMovimento: chaveGuardada(o.id) };
    });
    var consultas = [];
    for (var i = 0; i < provas.length; i += 200) {
      consultas.push(fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ acao: 'minhas', provas: provas.slice(i, i + 200) })
      }).then(receber));
    }
    return Promise.all(consultas).then(function (lotes) { return [].concat.apply([], lotes); });
  }

  function textoObservacoes(observacoes) {
    var por = Object.create(null);
    observacoes.forEach(function (o) {
      var k = o.titulo + ' (' + o.pagina + ')';
      (por[k] = por[k] || []).push(o);
    });
    var s = 'Minhas observações sobre a réplica do Portal VISAT\n';
    Object.keys(por).forEach(function (k) {
      s += '\n' + k + '\n';
      por[k].forEach(function (o, i) { s += ' ' + numero + '. ' + o.texto.replace(/\n/g, '\n ') + '\n'; });
    });
    return s;
  }

  function exportarMinhas(acao, controle) {
    controle.disabled = true;
    consultarMinhas().then(function (observacoes) {
      if (!observacoes.length) {
        painel.querySelector('.vo-estado').textContent = 'Nenhuma observação própria disponível para exportar.';
        return;
      }
      var texto = textoObservacoes(observacoes);
      if (acao === 'copiar') {
        return (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject()).then(function () {
          painel.querySelector('.vo-estado').textContent = 'Suas observações foram copiadas.';
        }, function () { window.prompt('Copie o texto:', texto); });
      }
      var url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
      var link = document.createElement('a');
      link.href = url;
      link.download = 'minhas-observacoes-visat.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }).catch(function () {
      painel.querySelector('.vo-estado').textContent = 'Não foi possível confirmar suas observações. Tente novamente.';
    }).finally(function () {
      controle.disabled = !minhasObservacoes().length;
    });
  }

  function atualizarBotao() { if (botao) botao.textContent = 'Minhas observações (' + minhasObservacoes().length + ')'; if (painel && !painel.hidden) montarPainel(); } function montarPainel() {
    var minhas = minhasObservacoes();
    painel.querySelector('.vo-estado').textContent = estado;
    painel.querySelectorAll('[data-a="baixar"],[data-a="copiar"]').forEach(function (controle) {
      controle.disabled = !minhas.length;
    });
    var html = '<p>Nenhuma observação criada neste navegador.</p>';
    if (minhas.length) {
      html = '<ol class="vo-numeros-globais">';
      minhas.forEach(function (o) {
        html += '<li><small>' + esc(o.titulo) + ' · nº ' + (lista.indexOf(o) + 1) +
          '</small><br>' + esc(o.texto) + '</li>';
      });
      html += '</ol>';
    }
    var conteudo = painel.querySelector('.vo-lista');
    if (conteudo.dataset.conteudo !== html) {
      conteudo.innerHTML = html;
      conteudo.dataset.conteudo = html;
    }
  }

  function abrirNovaObservacao() {
    abrirCaixa(Math.round(largura() / 2), Math.round(window.scrollY + Math.min(120, window.innerHeight / 3)), null);
  }

  if (window.top === window.self) { botao = document.createElement('button'); botao.type = 'button'; botao.className = 'vo-botao'; atalhos = document.createElement('div');
    atalhos.className = 'vo-atalhos';
    var nova = document.createElement('button');
    nova.type = 'button';
    nova.className = 'vo-nova';
    nova.textContent = 'Nova observação';
    nova.addEventListener('click', abrirNovaObservacao);
    atalhos.append(botao, nova);
    retornoMovimento = document.createElement('div');
    retornoMovimento.className = 'vo-retorno-movimento';
    retornoMovimento.setAttribute('role', 'status');
    retornoMovimento.hidden = true;
    atalhos.appendChild(retornoMovimento);
    painel = document.createElement('div'); painel.className = 'vo-painel';
    painel.innerHTML = '<p class="vo-cabecalho"><strong>Minhas observações</strong><button type="button" data-a="fechar">Fechar</button></p>' +
      '<p><small>Passe o mouse sobre o número para ler a observação. Consulte os ajustes na lista do cabeçalho. Arraste qualquer número com o botão esquerdo para mudar a posição. Suas observações têm a etiqueta “Minha”. Clique para ler ou editar.</small></p>' +
      '<p><button type="button" class="vo-ok" data-a="adicionar">Adicionar observação</button></p>' +
      '<p role="status"><small class="vo-estado"></small></p><div class="vo-lista"></div>' +
      '<div class="vo-acoes"><button type="button" data-a="atualizar">Atualizar</button><button type="button" data-a="baixar">Baixar minhas (.txt)</button><button type="button" class="vo-ok" data-a="copiar">Copiar minhas</button></div>'; painel.hidden = true; botao.onclick = function (e) { e.stopPropagation(); painel.hidden = !painel.hidden; if (!painel.hidden) { montarPainel(); carregar(); } }; painel.addEventListener('click', function (e) { e.stopPropagation(); var a = e.target.getAttribute('data-a'); if (!a) return; if (a === 'adicionar') abrirNovaObservacao(); if (a === 'fechar') painel.hidden = true; if (a === 'atualizar') carregar(); if (a === 'copiar' || a === 'baixar') exportarMinhas(a, e.target); }); document.body.appendChild(painel); document.body.appendChild(atalhos); } document.addEventListener('click', function (evento) {
    if (caixaAberta) {
      if (caixaAberta.dataset.obsId && !evento.composedPath().includes(caixaAberta)) fecharCaixa();
      return;
    }
    if (!painel || painel.hidden) return;
    if (painel.contains(evento.target) || atalhos.contains(evento.target)) return;
    painel.hidden = true;
  }, true);
  document.addEventListener('toggle', agendarPosicao, true);
  document.addEventListener('input', agendarPosicao);
  document.addEventListener('change', agendarPosicao);
  var principal = document.querySelector('main');
  if (principal && window.ResizeObserver) new ResizeObserver(agendarPosicao).observe(principal);
  window.addEventListener('resize', desenhar);
  window.addEventListener('scroll', esconderLeitura, { passive: true }); window.addEventListener('focus', carregar); setInterval(function () { if (!document.hidden) carregar(); }, 30000); desenhar(); carregar(); })();