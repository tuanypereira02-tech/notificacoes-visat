/* Resumo público de revisão da réplica. */
(() => {
  'use strict';
  if (window.VisatModo === 'oficial' || location.hostname.endsWith('.github.io')) return;
  const css = new URL('resumo-observacoes.css?v=4', document.currentScript.src).href;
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
  const status = {
    processando:['◷','Processando'],
    ...Object.fromEntries(['feito','aprovado','verificado','concluido','ajuste','conferido'].map(k=>[k,['✓','Implementado']])),
    ...Object.fromEntries(['parcial','deferido','pendente','revisao'].map(k=>[k,['!','Pendente']]))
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
  if (!faixa && !document.querySelector('.visat-aviso-replica') && !document.documentElement.classList.contains('visat-fichas')) return;
  if (faixa) estilo(cabecalho);
  estilo(document.head);
  const abrir=elemento('button','Lista de observações e ajustes','visat-resumo-abrir');abrir.type='button';
  abrir.title='Lista de observações e ajustes';abrir.setAttribute('aria-label',abrir.title);abrir.setAttribute('aria-haspopup','dialog');
  faixa?.append(abrir);
  const dialog=elemento('dialog',null,'visat-resumo-dialog');
  const topo=elemento('div',null,'vr-topo'), linha=elemento('div',null,'vr-titulo');
  const titulo=elemento('h2','Observações e ajustes');titulo.id='visat-titulo-resumo';
  dialog.setAttribute('aria-labelledby',titulo.id);
  const fechar=elemento('button','Fechar','vr-fechar');fechar.type='button';linha.append(titulo,fechar);
  const filtros=elemento('div',null,'vr-filtros');
  const [labelEscopo,escopo]=filtro('Exibir',[['todos','Todas as páginas'],['ficha','Esta ficha']]);
  const [labelEstado,estado]=filtro('Situação',[['todos','Todas'],['ok','✓ Implementado'],['processando','◷ Processando'],['pendente','! Pendente']]);
  filtros.append(labelEscopo,labelEstado);topo.append(linha,filtros);
  const corpo=elemento('div',null,'vr-corpo');dialog.append(topo,corpo);document.body.append(dialog);
  const mensagem='';
  let casoSelecionado = '', origem = null;
  function render() {
    if (!dialog.open) return;
    const ficha=document.querySelector('#resultado .acidente-inline');
    const restrito=escopo.value==='ficha' && !!ficha;
    const rows=registros.filter(r=>!restrito || (r.seletor && ficha.querySelector(r.seletor)) || r.numero===8)
      .map(r=>({...r,grupo:'Qualificação das fichas',prefixo:'Ajuste'}));
    // O painel da equipe organiza as sugestões; esta lista preserva os ajustes técnicos.
    const quais=rows.filter(r=>estado.value==='todos' || (r.situacao==='processando'?'processando':status[r.situacao][0]==='✓'?'ok':'pendente')===estado.value);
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
      li.append(elemento('strong',r.prefixo+' Nº '+r.numero+' · '+simbolo+' '+nome+(r.titulo?' · '+r.titulo:'')));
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
  abrir.addEventListener('click', () => document.dispatchEvent(new Event('visat:abrir-observacoes')));
  fechar.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    const obsId = origem?.dataset.obsId;
    const alvo = origem?.isConnected ? origem :
      obsId && document.querySelector('.vo-pin[data-obs-id="' + CSS.escape(obsId) + '"]');
    (alvo || (faixa ? abrir : document.querySelector('.vo-botao')))?.focus({preventScroll:true});
    origem = null;
    casoSelecionado = '';
  });
  escopo.addEventListener('change',render);estado.addEventListener('change',render);
  window.visatResumoPublico = {
    registros, status, abrirLista,
    atualizar() { render(); }
  };
  document.dispatchEvent(new Event('visat:resumo-disponivel'));
})();
/* Observações de revisão (réplica VISAT): clique duas vezes com o botão direito para incluir uma observação. Salvas na planilha da réplica (Apps Script). */ (function () { if (window.__visatObs || window.VisatModo === 'oficial' || location.hostname.endsWith('.github.io')) return; window.__visatObs = true; var API = 'https://script.google.com/macros/s/AKfycbxuPlbBKq-vBFRcdhX5B3IH2SE1Jv6W-pa_-nnUuk2D4RsyjL4FQzPfUe6mB2qqcEEc/exec'; var CACHE = 'visat-replica-observacoes-publicas';
  try {
    localStorage.removeItem('visat-replica-observacoes-cache');
    localStorage.removeItem('visat-replica-observacoes-autor');
  } catch (e) {} var pagina = location.pathname.replace(/^\/+/, '') || 'index.html'; var titulo = document.title || pagina; var lista = [], estado = 'Carregando…', gravando = false, revisao = 0; function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } } try { lista = JSON.parse(ls(CACHE) || '[]'); } catch (e) { lista = []; } function guardar(l) { lista = l || []; ls(CACHE, JSON.stringify(lista)); desenhar(); } function receber(r) { return r.json().then(function (j) { if (!r.ok || !j.ok || !Array.isArray(j.obs)) {
        const erro = new Error('Resposta inválida do serviço de observações.');
        if (j.ok === false && typeof j.erro === 'string') erro.mensagemObservacoes = j.erro;
        throw erro;
      } servidorAtualizado = [2, 3].includes(j.versaoObservacoes); servidorSituacoes = j.versaoObservacoes === 3; return j.obs.map(function (registro) {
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
    }).catch(function () { return null; });
    Promise.all([observacoes, situacoes]).then(function (resultados) {
      if (atual !== revisao) return;
      var obs = resultados[0];
      if (resultados[1]) {
        situacoesObservacoes = resultados[1];
        leituraCompleta = true;
        ls('visat-replica-mapa-situacoes',JSON.stringify(situacoesObservacoes));
      }
      if (!estado.startsWith('Observação ')) estado = 'Observações atualizadas.';
      acompanharProximaLeitura = Boolean(resultados[1]);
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

  const basePortal = new URL('../', document.currentScript.src);
  const nomesColegas = [
    "Patrícia Vieira Marques",
    "Milena Godinho Sabino",
    "Flávia Soares da Cruz",
    "Mariana Dal Ri",
    "Tuany Flesch Pereira",
    "Kenny Del Hoyo",
    "Ricardo Camargo Vieira",
    "Luana Staack Camargo Vieira"
];
  const nomesAnteriores = new Map([
    ['Luana Vieira','Luana Staack Camargo Vieira'],
    ['Luana Camargo Vieira','Luana Staack Camargo Vieira'],
    ['Ricardo Vieira','Ricardo Camargo Vieira']
  ]);
  const origens = ['Réplica (digitada pela pessoa)', 'Entregue impressa ou à mão', 'Documento de mapeamento', 'Reunião', 'Mensagem (WhatsApp ou e-mail)'];
  const nomesPaginas = {'index':'Início','como-notificar':'Notifica Floripa','notificacao':'Notifica Floripa','consulta-sites':'Notifica Floripa','acidentes':'Acidentes de trabalho','doencas':'Doenças relacionadas ao trabalho','denuncias':'Denúncias','inspecoes':'Inspeções','legislacao':'Legislação','materiais':'Materiais e cursos','contatos':'Contatos','dados':'Dados e indicadores','conheca':'Conheça a VISAT'};
  const resolvidas = new Set(['ajuste','conferido','aprovado','concluido','verificado','feito']);
  const origensAbreviadas = {'Réplica':origens[0], 'Entregue impressa':origens[1]};
  let codigoResponsavel = '', servidorAtualizado = false, servidorSituacoes = false, hashAberto = '';
  let filtroAtual = 'Todas', colegaAtual = '', alteradas = new Set();
  const avisoMudancas = document.createElement('button');
  const painelEquipe = document.createElement('dialog');
  painelEquipe.className = 'vo-equipe';
  painelEquipe.setAttribute('aria-label','Observações da equipe');
  document.body.append(painelEquipe);
  function el(tag, txt, cls) {
    const node = document.createElement(tag);
    if (txt != null) node.textContent = txt;
    if (cls) node.className = cls;
    return node;
  }
  function botaoAcao(txt, fn, cls) {
    const node = el('button',txt,cls);
    node.type = 'button'; node.addEventListener('click',fn); return node;
  }
  function iconeVisual(simbolo) {
    const icone = el('span',simbolo,'vo-simbolo');
    icone.setAttribute('aria-hidden','true');
    return icone;
  }
  function acaoIcone(rotulo, simbolo, acao, classe='') {
    const botao = botaoAcao(null,acao,('vo-icone '+classe).trim());
    botao.title = rotulo;
    botao.setAttribute('aria-label',rotulo);
    botao.append(iconeVisual(simbolo));
    return botao;
  }
  function campo(txt, node) {
    const label = el('label',txt); label.append(node); return label;
  }
  function numeroDe(o) { return Number(o.numero) || lista.findIndex(row=>row.id===o.id)+1; }
  function slug(o) {
    const f = String(o.pagina || '').split('/').pop().replace(/\.html$/,'');
    return ['notificacao','consulta-sites'].includes(f) ? 'como-notificar' : f;
  }
  function nomePagina(o) { return nomesPaginas[slug(o)] || 'Página da réplica'; }
  function dadosPublicos(o) {
    const texto = String(o.texto || '');
    const m = /^\[Sugestão de: ([^|\]\r\n]+) \| Origem: ([^\]\r\n]+)\]\s*/u.exec(texto);
    const origem = String(o.origem || m?.[2] || '').trim();
    const nome = String(o.sugestaoDe || m?.[1] || '').trim();
    return {nome:nomesAnteriores.get(nome) || nome, origem:origensAbreviadas[origem] || origem,
      texto:m ? texto.slice(m[0].length) : texto};
  }
  function principalDe(o) {
    const id = registroObservacao(o).registroPrincipal;
    return (id && lista.find(row=>row.id===id)) || o;
  }
  function endereco(o) {
    const s = slug(o);
    if (!Object.hasOwn(nomesPaginas,s)) return null;
    return new URL('conteudo/'+s+'.html#obs-'+numeroDe(o),basePortal);
  }
  function pinoDe(o) { return document.getElementById('obs-'+numeroDe(o)); }
  function mostrarNoLocal(o, abrir) {
    const pino = pinoDe(o);
    if (!pino) return;
    pino.scrollIntoView({block:'center',behavior:'instant'});
    pino.focus({preventScroll:true});
    pino.classList.add('vo-destaque');
    setTimeout(()=>pino.classList.remove('vo-destaque'),2000);
    if (abrir) abrirCaixa(0,0,o);
  }
  function localizar(o) {
    if (!leituraCompleta) {
      const url=endereco(o);
      if (url) history.replaceState(null,'',url.hash);
      hashAberto=''; avisarMovimento('Carregando a situação da observação…'); carregar(); return;
    }
    o = principalDe(o);
    if (resolvidas.has(classificarObservacao(o))) {
      abrirCaixa(0, 0, o);
      return;
    }
    const url = endereco(o);
    if (!url) return;
    if (painelEquipe.open) painelEquipe.close();
    fecharCaixa();
    if (slug(o)!==slug({pagina})) { location.assign(url.href); return; }
    history.replaceState(null,'',url.hash);
    hashAberto = url.hash;
    mostrarNoLocal(o,true);
  }
  function lerHash() {
    const m = /^#obs-(\d+)$/.exec(location.hash);
    if (!leituraCompleta || !m || hashAberto===location.hash || caixaAberta || painelEquipe.open) return;
    const o = lista.find(o=>numeroDe(o)===Number(m[1]));
    if (o) localizar(o);
  }
  window.addEventListener('hashchange',()=>{hashAberto='';lerHash();});
  const situacoesEditora = {ajuste:'Implementado',processando:'Processando',pendente:'Pendente'};
  function situacao(o) {
    return situacoesEditora[opcaoSituacao(o)];
  }
  function opcaoSituacao(o) {
    const codigo=classificarObservacao(o);
    return resolvidas.has(codigo)?'ajuste':codigo==='processando'?'processando':'pendente';
  }
  function estiloSituacao(codigo) {
    if (codigo==='processando') return ['◷','processando'];
    return resolvidas.has(codigo) ? ['✓','concluida'] : ['!','pendente'];
  }
  function acompanharSituacoes() {
    let anterior = {};
    try { anterior=JSON.parse(ls('visat-situacoes-anteriores') || '{}') || {}; } catch {}
    try { alteradas=new Set(JSON.parse(ls('visat-situacoes-alteradas') || '[]')); } catch {}
    const atual = {};
    lista.forEach(o=>{
      atual[o.id]=classificarObservacao(o);
      if (Object.hasOwn(anterior,o.id) && anterior[o.id]!==atual[o.id]) alteradas.add(principalDe(o).id);
    });
    alteradas=new Set([...alteradas].filter(id=>lista.some(o=>o.id===id)));
    ls('visat-situacoes-anteriores',JSON.stringify(atual));
    ls('visat-situacoes-alteradas',JSON.stringify([...alteradas]));
    avisoMudancas.hidden=!alteradas.size;
    avisoMudancas.textContent=alteradas.size===1 ? '1 observação mudou de situação desde a última visita' : alteradas.size+' observações mudaram de situação desde a última visita';
  }
  function abrirPainel(filtro='Todas') {
    if (document.body.classList.contains('modo-formulario-acidente')) return;
    fecharCaixa();
    filtroAtual=filtro; colegaAtual='';
    if (!painelEquipe.open) painelEquipe.showModal();
    montarEquipe();
    painelEquipe.querySelector('button')?.focus();
  }
  function montarEquipe() {
    if (!painelEquipe.open) return;
    const foco=document.activeElement?.dataset?.foco;
    const scroll=painelEquipe.scrollTop;
    const numeroDigitado=painelEquipe.querySelector('[data-foco=numero]')?.value || '';
    const principais=lista.filter(o=>principalDe(o)===o);
    const abertas=principais.filter(o=>!resolvidas.has(classificarObservacao(o)));
    const andamento=abertas.filter(o=>opcaoSituacao(o)==='processando');
    const pendentes=abertas.filter(o=>opcaoSituacao(o)==='pendente');
    const colegas=new Map(nomesColegas.map(nome=>[nome,{total:0,abertas:0,processando:0}]));
    for (const o of lista) {
      const nome=dadosPublicos(o).nome || 'Não informado';
      if (!colegas.has(nome)) colegas.set(nome,{total:0,abertas:0,processando:0});
      const c=colegas.get(nome);
      c.total++;
      const categoria=opcaoSituacao(principalDe(o));
      if (categoria==='pendente') c.abertas++;
      if (categoria==='processando') c.processando++;
    }
    const topo=el('header'), filtros=el('div',null,'vo-filtros'), corpo=el('div',null,'vo-corpo');
    topo.append(el('h2','Observações da equipe'),acaoIcone('Fechar','×',()=>painelEquipe.close()));
    const opcoesFiltro = [
      ['Todas','☷',principais.length], ['Por colega','👥',lista.length],
      ['Pendentes','!',pendentes.length], ['Processando','◷',andamento.length], ['Implementados','✓',principais.length-abertas.length]
    ];
    for (const [rotulo,simbolo,n] of opcoesFiltro) {
      const b=acaoIcone(rotulo+' ('+n+')',simbolo,()=>{filtroAtual=rotulo;montarEquipe();},'vo-filtro');
      if (simbolo==='◷') b.firstElementChild.classList.add('vo-selo','vo-processando');
      if (simbolo==='!' || simbolo==='✓') b.firstElementChild.classList.add('vo-selo',simbolo==='!'?'vo-pendente':'vo-concluida');
      b.append(el('span',String(n)));
      b.dataset.foco=rotulo; b.setAttribute('aria-pressed',String(rotulo===filtroAtual)); filtros.append(b);
    }
    const form=el('form',null,'vo-ir'),num=el('input'),ir=el('button'),aviso=el('span');
    num.type='number';num.min='1';num.step='1';num.required=true;num.inputMode='numeric';
    num.dataset.foco='numero';num.value=numeroDigitado;num.placeholder='Nº';
    num.setAttribute('aria-label','Número da observação');
    ir.className='vo-icone';ir.type='submit';ir.title='Localizar observação';
    ir.setAttribute('aria-label',ir.title);ir.append(iconeVisual('🔍'));
    form.append(num,ir,aviso);aviso.setAttribute('role','status');
    const ferramentas=el('div',null,'vo-ferramentas');
    ferramentas.append(filtros,form);
    const legenda=el('p',null,'vo-legenda');
    for (const [simbolo,classe,rotulo] of [['✓','concluida','Implementado'],['◷','processando','Processando'],['!','pendente','Pendente']]) {
      const chave=el('span',null,'vo-chave');
      chave.append(el('span',simbolo,'vo-selo vo-'+classe),el('span',rotulo));
      legenda.append(chave);
    }
    form.onsubmit=e=>{e.preventDefault();const o=lista.find(o=>numeroDe(o)===Number(num.value)); if(o)localizar(o);else aviso.textContent='Número não localizado.';};
    const opcoes=el('div',null,'vo-opcoes');
    let exibidas=principais;
    if (filtroAtual==='Pendentes') exibidas=pendentes;
    if (filtroAtual==='Processando') exibidas=andamento;
    if (filtroAtual==='Implementados') exibidas=principais.filter(o=>resolvidas.has(classificarObservacao(o)));
    if (filtroAtual==='Alteradas') {
      exibidas=principais.filter(o=>alteradas.has(o.id));
      opcoes.append(el('strong','Situações alteradas'),botaoAcao('Marcar como vistas',()=>{
        ls('visat-situacoes-alteradas','[]');alteradas.clear();avisoMudancas.hidden=true;abrirPainel();
      }));
    }
    if (filtroAtual==='Por colega') {
      const nomes=[...colegas.keys()];
      const select=el('select');select.add(new Option('Todos os colegas',''));
      nomes.forEach(n=>select.add(new Option(n,n)));select.value=colegaAtual;
      select.dataset.foco='colega';select.onchange=()=>{colegaAtual=select.value;montarEquipe();};
      opcoes.append(campo('Colega',select));
      const sum=el('table'), cap=el('caption','Colaborações por colega'),thead=sum.createTHead().insertRow();
      ['Colega','Enviadas','Pendentes','Processando','Implementados'].forEach(t=>thead.append(el('th',t)));
      sum.prepend(cap);const tbody=sum.createTBody();
      nomes.filter(n=>!colegaAtual||n===colegaAtual).forEach(n=>{const c=colegas.get(n),tr=tbody.insertRow();
        [n,c.total,c.abertas,c.processando,c.total-c.abertas-c.processando].forEach(t=>tr.append(el('td',t)));});opcoes.append(sum);
      exibidas=lista.filter(o=>!colegaAtual||(dadosPublicos(o).nome||'Não informado')===colegaAtual);
    }
    for (const o of exibidas) {
      const d=dadosPublicos(o),item=el('article'),principal=principalDe(o);
      const fila=el('div',null,'vo-linha-observacao'),acoes=el('div',null,'vo-acoes-observacao');
      const [simbolo,classe]=estiloSituacao(classificarObservacao(principal));
      const rotulo=situacao(principal);
      const abrir=acaoIcone('Ir ao comentário','',()=>localizar(o));
      const balao=document.createElementNS('http://www.w3.org/2000/svg','svg');
      balao.setAttribute('viewBox','0 0 24 24');
      balao.setAttribute('width','19');balao.setAttribute('height','19');
      balao.setAttribute('aria-hidden','true');
      const contorno=document.createElementNS(balao.namespaceURI,'path');
      contorno.setAttribute('d','M5 3h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2ZM7 8h10M7 12h7');
      contorno.setAttribute('fill','none');contorno.setAttribute('stroke','currentColor');contorno.setAttribute('stroke-width','1.8');
      balao.append(contorno);abrir.replaceChildren(balao);
      abrir.dataset.foco='ir-'+numeroDe(o);
      if (codigoResponsavel) {
        const editar=acaoIcone('Editar','✎',()=>abrirCaixa(0,0,o,true));
        editar.dataset.foco='editar-'+o.id;
        acoes.append(editar);
      }
      acoes.append(abrir);
      let selo;
      if (codigoResponsavel && servidorSituacoes) {
        selo=acaoIcone('Atualizar situação: '+rotulo,simbolo,()=>abrirCaixa(0,0,principal,'situacao'),'vo-selo vo-'+classe);
        selo.dataset.foco='situacao-'+o.id;
      } else {
        selo=el('span',null,'vo-selo vo-'+classe);
        selo.append(iconeVisual(simbolo),el('span',rotulo,'vo-so-leitor'));
        selo.title=rotulo;
      }
      const identificacao=el('div',null,'vo-identificacao');
      const titulo=el('div',null,'vo-titulo-observacao');
      titulo.append(el('strong','Nº '+numeroDe(o)+' · '+nomePagina(o)),selo);
      identificacao.append(titulo,el('div',d.nome||'Autoria não informada','vo-meta'));
      fila.append(identificacao,acoes);
      item.append(fila,el('p',d.texto));
      corpo.append(item);
    }
    if (!exibidas.length) corpo.append(el('p',estado.includes('conexão') ? estado : 'Nenhuma observação nesta seleção.'));
    const rodape=el('footer');
    const locais=minhasObservacoes();
    if(locais.length){
      const exportar=el('details');exportar.append(el('summary','Exportar observações deste navegador'));
      for(const [acao,rotulo] of [['copiar','Copiar texto'],['baixar','Baixar texto']]) {
        const controle=botaoAcao(rotulo,()=>exportarMinhas(acao,controle));exportar.append(controle);
      }
      rodape.append(exportar);
    }
    const retorno=el('span',null,'vo-estado');retorno.setAttribute('role','status');rodape.append(retorno);
    if(window.visatResumoPublico) rodape.append(botaoAcao('Qualificação das fichas',e=>{painelEquipe.close();window.visatResumoPublico.abrirLista('',e.currentTarget);}));
    rodape.append(botaoAcao(codigoResponsavel?'Sair do modo responsável':'Modo responsável',()=>{
      if(codigoResponsavel){codigoResponsavel='';montarEquipe();return;}
      solicitarResponsavel();
    }));
    painelEquipe.replaceChildren(topo,ferramentas,legenda,opcoes,corpo,rodape);
    if(foco) {
      const alvo=Array.from(painelEquipe.querySelectorAll('[data-foco]')).find(n=>n.dataset.foco===foco);
      (alvo || painelEquipe.querySelector('[aria-pressed="true"]'))?.focus({preventScroll:true});
    }
    painelEquipe.scrollTop=scroll;
  }
  function solicitarResponsavel() {
    const form=el('form'), input=el('input'), aviso=el('p'), entrar=el('button','Validar código');
    input.type='password'; input.autocomplete='off';input.required=true;aviso.setAttribute('role','status');
    form.append(el('h2','Modo responsável'),campo('Código de edição',input),aviso,entrar,botaoAcao('Voltar',montarEquipe));
    painelEquipe.replaceChildren(form);input.focus();
    if (!servidorAtualizado) {entrar.disabled=true;aviso.textContent='Aguardando atualização do serviço de observações pela responsável.';}
    form.onsubmit=async e=>{
      e.preventDefault();if(entrar.disabled)return;entrar.disabled=true;
      const codigo=input.value;input.value='';
      try { const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({acao:'validarResponsavel',codigoEdicao:codigo})});
        const j=await r.json(); if(!r.ok||!j.ok||j.autorizado!==true||![2, 3].includes(j.versaoObservacoes))throw Error();
        if(!form.isConnected||!painelEquipe.open)return;
        codigoResponsavel=codigo;montarEquipe();
      } catch {aviso.textContent='O servidor não confirmou o código.';entrar.disabled=false;input.focus();}
    };
  }
  painelEquipe.addEventListener('close',()=>{if(painelEquipe.querySelector('input[type=password]'))painelEquipe.replaceChildren();});
  painelEquipe.addEventListener('click',e=>{if(e.target!==painelEquipe)return;const r=painelEquipe.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)painelEquipe.close();});
  document.addEventListener('visat:abrir-observacoes',()=>abrirPainel());

  let acompanharProximaLeitura = false, leituraCompleta = false;
  function confirmarGravacao(listaAtual, pedido) {
    const registro = listaAtual.find(o=>String(o.id)===String(pedido.id) && o.pagina===pedido.pagina);
    if (!registro) return null;
    if (pedido.acao === 'atualizarSituacao') return registro.situacaoEditora === pedido.situacao ? registro : null;
    const atual = dadosPublicos(registro), esperado = dadosPublicos(pedido);
    return atual.nome === esperado.nome && atual.origem === esperado.origem &&
      atual.texto.replace(/\r\n/g,'\n').trim() === esperado.texto.replace(/\r\n/g,'\n').trim() ? registro : null;
  }
  function enviar(d, caixa) {
    if (gravando) return;
    gravando = true;
    revisao++;
    var aviso = caixa.querySelector('.vo-aviso');
    var controles = caixa.querySelectorAll('button, input, select, textarea');
    controles.forEach(function (el) { el.disabled = true; });
    aviso.textContent = 'Salvando…';
    if (d.acao === 'criar') guardarChaveMovimento(d.id, d.chaveMovimento);
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(d)
    }).then(receber).then(function (obs) {
      if (confirmarGravacao(obs,d)) return obs;
      // O Apps Script pode ler o cache anterior logo após gravar via Sheets API.
      return fetch(API,{cache:'no-store'}).then(receber);
    }).then(function (obs) {
      var registro = confirmarGravacao(obs,d);
      if (!registro) throw new Error('Gravação não confirmada');
      gravando = false;
      fecharCaixa();
      guardar(obs);
      estado = d.acao === 'atualizarSituacao'
        ? 'Situação da observação nº ' + numeroDe(registro) + ' atualizada.'
        : 'Observação nº ' + numeroDe(registro) + ' salva – sugestão de ' + dadosPublicos(registro).nome;
      if (painelEquipe.open) {
        painelEquipe.querySelector('.vo-estado').textContent=estado;
      } else {
        avisarMovimento(estado);
        mostrarNoLocal(principalDe(registro),false);
      }
    }).catch(function (erro) {
      aviso.textContent = erro.mensagemObservacoes || (d.acao === 'atualizarSituacao'
        ? 'Não foi possível confirmar a situação. Reabra o cartão antes de tentar novamente.'
        : 'Não foi possível confirmar o salvamento. Seu texto continua aqui. Tente novamente.');
      controles.forEach(function (el) { el.disabled = false; });
      gravando = false;
    });
  }

  var estilo = document.createElement('link');
  estilo.rel = 'stylesheet';
  // O arquivo de situações publica só o grau de aplicação por destino, sem dados de autoria.
  var enderecoSituacoes = new URL('observacoes-status.json', document.currentScript.src);
  var situacoesObservacoes = {};
  try { situacoesObservacoes=JSON.parse(ls('visat-replica-mapa-situacoes')||'{}') || {}; } catch {}
  var enderecoEstilo = new URL('observacoes.css', document.currentScript.src);
  enderecoEstilo.search = new URL(document.currentScript.src).search;
  estilo.href = enderecoEstilo.href;
  document.head.appendChild(estilo); var camada = document.createElement('div'); camada.setAttribute('data-vo', ''); camada.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;'; document.body.appendChild(camada); var caixaAberta = null; function daPagina() { return lista.filter(function (o) { return slug(o) === slug({pagina}); }); } function largura() { return Math.max(document.documentElement.scrollWidth, 1); } function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); } function avisarMovimento(mensagem) {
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

  function limitarCentroMarcador(x) {
    // Mantém os 44 px do marcador dentro da tela sem alterar a coordenada salva.
    var margem = 24;
    return Math.max(margem, Math.min(x, document.documentElement.clientWidth - margem));
  }

  function limitarAlturaMarcador(y) {
    var rodape = document.querySelector('body > main + [data-visat-moldura="rodape"]');
    if (!rodape) return y;
    var fim = rodape.getBoundingClientRect().bottom + window.scrollY;
    // Coordenadas antigas podem ficar abaixo do rodapé quando a página é compactada.
    return Math.min(y, Math.max(16, fim - 40));
  }

  function prepararMarcador(pino, obs) {
    var gesto = null;
    var ignorarClique = false;
    var quadroRolagem = 0;

    function atualizarPosicao() {
      var h = document.documentElement.scrollHeight;
      var dx = gesto.x - gesto.inicioX + window.scrollX - gesto.scrollX;
      var dy = gesto.y - gesto.inicioY + window.scrollY - gesto.scrollY;
      gesto.posX = limitarCentroMarcador(gesto.baseX + dx);
      gesto.posY = limitarAlturaMarcador(Math.min(Math.max(gesto.baseY + dy, 16), Math.max(16, h - 16)));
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
      localizar(obs);
    });
  }

  var locaisObservacoes = {
  "inicio-acesso": [
    ["#acesso"]
  ],
  "acidentes-referencia": [
    ["main summary","Acidente de Trabalho com Exposição a Material Biológico"]
  ],
  "contatos-dados-funcionais": [
    ["#equipe"]
  ],
  "material-biologico-link-secao": [
    ["main summary","Acidente de Trabalho com Exposição a Material Biológico"]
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
    ["h2","Orientação e protocolo","Acidente de Trabalho com Exposição a Material Biológico"],
    ["main summary","Acidente de Trabalho com Exposição a Material Biológico"]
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
    ["h2","Orientação e protocolo","Acidente de Trabalho com Exposição a Material Biológico"],
    ["main summary","Acidente de Trabalho com Exposição a Material Biológico"]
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
        entrada.pino.style.left = limitarCentroMarcador(entrada.obs.xr * largura()) + 'px';
        entrada.pino.style.top = limitarAlturaMarcador(entrada.obs.y) + 'px';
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
      el.style.setProperty('--vo-largura-grupo', (colunas * 48 + 12) + 'px');
      el.style.setProperty('--vo-altura-grupo', (linhas * 48 + 8) + 'px');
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
        pino.style.left = (window.scrollX + direita - (colunas - 1 - i % colunas) * 48) + 'px';
        pino.style.top = limitarAlturaMarcador(window.scrollY + meio + (Math.floor(i / colunas) - (linhas - 1) / 2) * 48) + 'px';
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
    // O serviço de observações já aceita "parcial" como estado intermediário.
    if (obs.situacaoEditora==='parcial' || obs.situacaoEditora==='processando') return 'processando';
    if (resolvidas.has(obs.situacaoEditora) || ['pendente','revisao','deferido','parcial'].includes(obs.situacaoEditora)) return obs.situacaoEditora;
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
    const criado = obs.criado ? Date.parse(obs.criado) : NaN;
    return partes ? Number(partes[1]) : Number.isFinite(criado) ? criado : null;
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
    return (registro.dataAjuste ? 'Ajustado em ' : 'Conferido em ') +
      data.slice(8, 10) + '/' + data.slice(5, 7) + '/' + data.slice(2, 4);
  }

  function desenhar() {
    if (acompanharProximaLeitura) { acompanharProximaLeitura=false; acompanharSituacoes(); }
    if (!caixaAberta && !painelEquipe.querySelector('input[type=password]')) montarEquipe();
    if (caixaAberta || pinoEmMovimento) { atualizarBotao(); return; }
    esconderLeitura();
    camada.innerHTML = '';
    pinosAncorados = [];
    daPagina().forEach(function (obs) {
      var registro = registroObservacao(obs);
      if (registro.registroPrincipal && lista.some(function (o) { return o.id === registro.registroPrincipal; })) return;
      var situacao = classificarObservacao(obs);
      if (resolvidas.has(situacao)) return;
      var numero = numeroDe(obs);
      var pino = document.createElement('button');
      pino.type = 'button';
      pino.className = 'vo-pin';
      pino.dataset.obsId = obs.id;
      pino.classList.toggle('vo-processando',situacao==='processando');
      pino.textContent = numero + ' ' + estiloSituacao(situacao)[0];
      pino.id='obs-'+numero;
      var leitura = registro.resolucao ? (window.visatResumoPublico?.status[situacao]?.[1] || '') + ' · ' + registro.titulo + '\n' + registro.local + '\n' + registro.resolucao : ((obs.situacaoEditora || obs.situacao) ? (window.visatResumoPublico?.status[situacao]?.join(' ') || '') + ' · ' : '') + dadosPublicos(obs).texto;
      var data = dataObservacao(obs);
      if (data) leitura = data + ' · ' + leitura;
      var ajuste = rotuloDataDeAjuste(registro);
      if (ajuste) leitura += '\n' + ajuste;
      if (registro.resultado) pino.dataset.revisaoEquipe = registro.resultado;
      var rotulo = 'Ler observação '+numero+' · Sugestão de: '+(dadosPublicos(obs).nome||'não informado');

      var nomeSituacao = window.visatResumoPublico?.status[situacao][1];
      pino.setAttribute('aria-label', rotulo + (nomeSituacao ? ' · ' + nomeSituacao : '') + (ajuste ? ' · ' + ajuste : ''));
      pino.addEventListener('mouseenter', function () { mostrarLeitura(pino, leitura); });
      pino.addEventListener('mouseleave', esconderLeitura);
      pino.style.left = limitarCentroMarcador(obs.xr * largura()) + 'px';
      pino.style.top = limitarAlturaMarcador(obs.y) + 'px';
      var prefixo = 'docs-mapeamento-visat-';
      var chave = obs.id.startsWith(prefixo) ? obs.id.slice(prefixo.length) : '';
      var opcoes = Object.hasOwn(locaisObservacoes, chave) ? locaisObservacoes[chave] : null;
      if (registro.alvo) opcoes = [[registro.alvo]];
      if (opcoes && !obs.posicaoManual) pinosAncorados.push({ pino: pino, obs: obs, opcoes: opcoes });
      prepararMarcador(pino, obs);
      camada.appendChild(pino);
    });
    posicionarAncorados();
    atualizarBotao();
    lerHash();
  }

  function fecharCaixa() {
    if (gravando || !caixaAberta) return;
    const antiga=caixaAberta;caixaAberta=null;
    antiga.close();antiga.remove();
    if (!painelEquipe.open && antiga.dataset.obsId) camada.querySelector('[data-obs-id="'+CSS.escape(antiga.dataset.obsId)+'"]')?.focus({preventScroll:true});
  }
  function abrirCaixa(x,y,obs,editar=false) {
    if(gravando || document.body.classList.contains('modo-formulario-acidente'))return;
    fecharCaixa();esconderLeitura();
    const caixa=el('dialog',null,'vo-cartao');
    caixaAberta=caixa;
    const titulo=obs ? (editar==='situacao'?'Atualizar situação da observação nº ':editar?'Editar observação nº ':'Observação nº ')+numeroDe(obs) : 'Nova observação';
    caixa.setAttribute('aria-label',titulo);
    if(obs) caixa.dataset.obsId=obs.id;
    const header=el('header');
    header.append(el('h2',titulo),botaoAcao('Fechar',fecharCaixa));caixa.append(header);
    caixa.addEventListener('cancel',e=>{e.preventDefault();fecharCaixa();});
    caixa.addEventListener('click',e=>{
      if (e.target!==caixa) return;
      const r=caixa.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)fecharCaixa();
    });
    const chave=obs ? chaveGuardada(obs.id) : novaChaveMovimento();
    const dados=obs ? dadosPublicos(obs) : {nome:'',origem:'',texto:''};
    if (editar === 'situacao') {
      if (!obs || !codigoResponsavel || !servidorSituacoes) { caixaAberta=null;return; }
      const form=el('form'), grupo=el('fieldset',null,'vo-escolha'), aviso=el('p',null,'vo-aviso');
      const salvar=el('button','Salvar situação','vo-primario');salvar.type='submit';
      grupo.append(el('legend','Situação'));
      const atual=opcaoSituacao(obs);
      for (const [valor,rotulo] of Object.entries(situacoesEditora)) {
        const opcao=el('label'), radio=el('input');
        radio.type='radio';radio.name='situacao';radio.value=valor;radio.checked=valor===atual;
        const [simbolo,classe]=estiloSituacao(valor);
        const selo=el('span',simbolo,'vo-selo vo-'+classe);
        selo.setAttribute('aria-hidden','true');
        opcao.append(radio,selo,el('span',rotulo));grupo.append(opcao);
      }
      aviso.setAttribute('role','status');
      form.append(grupo,aviso,salvar);
      form.onsubmit=e=>{
        e.preventDefault();
        const valor=form.elements.namedItem('situacao').value;
        if (!Object.hasOwn(situacoesEditora,valor)) return;
        enviar({acao:'atualizarSituacao',id:obs.id,pagina:obs.pagina,situacao:valor==='processando'?'parcial':valor,
          esperadoEditado:String(obs.editado||''),codigoEdicao:codigoResponsavel},caixa);
      };
      caixa.append(form);
    } else if(obs && !editar) {
      const reg=registroObservacao(obs),corpo=el('div',null,'vo-conteudo'),rodape=el('footer');
      corpo.append(el('div',nomePagina(obs)+' · '+situacao(principalDe(obs)),'vo-situacao'),
        el('p','Sugestão de: '+(dados.nome || 'não informado')),
        el('blockquote',dados.texto));
      const criado=dataObservacao(obs);
      if(criado)corpo.append(el('p','Registrada em '+criado,'vo-meta'));
      if(reg.resolucao)corpo.append(el('p',reg.resolucao));
      const finalizada=resolvidas.has(classificarObservacao(principalDe(obs)));
      const proxima=reg.notaRevisao || (reg.replica==='parcial' && reg.resolucao?.match(/Falta[^.]*\.?/i)?.[0]) ||
        (finalizada?'Acompanhamento concluído.':opcaoSituacao(principalDe(obs))==='processando'?'Concluir o ajuste em andamento.':'Aguardar avaliação da equipe VISAT.');
      corpo.append(el('p','Próxima ação: '+proxima));
      const data=rotuloDataDeAjuste(reg);
      if(finalizada && data)corpo.append(el('p',data,'vo-situacao'));
      for(const original of lista.filter(o=>registroObservacao(o).registroPrincipal===obs.id)){
        const d=el('details'),summary=el('summary','Inclui a observação nº '+numeroDe(original)+' · Ver original');
        const anterior=dadosPublicos(original);
        d.append(summary,el('p',anterior.texto),el('p','Sugestão de: '+(anterior.nome||'não informado')));
        if(chaveGuardada(original.id)||codigoResponsavel)d.append(botaoAcao('Editar original',()=>abrirCaixa(x,y,original,true)));
        corpo.append(d);
      }
      const historico=el('details');historico.append(el('summary','Ver histórico'));
      const campos={sugestaoDe:'Nome do colega ajustado',texto:'Texto ajustado',situacao:'Situação atualizada'};
      for(const h of Array.isArray(obs.historico)?obs.historico:[]) {
        const dt=new Date(h.data);
        if(campos[h.campo]&&!Number.isNaN(dt.getTime()))historico.append(el('p',campos[h.campo]+' em '+dt.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})));
      }
      if(historico.childElementCount===1)historico.append(el('p',servidorAtualizado?'Nenhuma edição registrada.':'Histórico disponível após a atualização do serviço.'));
      corpo.append(historico);
      const retorno=el('p');retorno.setAttribute('role','status');
      rodape.append(botaoAcao('Copiar link',async()=>{
        const url=endereco(principalDe(obs)); if(!url)return;
        try{await navigator.clipboard.writeText(url.href);retorno.textContent='Link copiado.';}
        catch{const link=el('input');link.readOnly=true;link.value=url.href;link.setAttribute('aria-label','Link da observação');retorno.replaceChildren(link);link.focus();link.select();}
      }));
      if(chave||codigoResponsavel)rodape.append(botaoAcao('Editar',()=>abrirCaixa(x,y,obs,true),'vo-primario'));
      if(codigoResponsavel && servidorSituacoes) rodape.append(botaoAcao('Atualizar situação',()=>abrirCaixa(x,y,principalDe(obs),'situacao')));
      caixa.append(corpo,rodape,retorno);
    } else {
      if(obs && !chave && !codigoResponsavel){caixaAberta=null;return;}
      const form=el('form'), colega=el('select'),outro=el('input'),texto=el('textarea'),aviso=el('p',null,'vo-aviso');
      const nomes = new Set(nomesColegas);
      const externo = dados.nome && !nomes.has(dados.nome);
      colega.append(new Option('Selecione',''), ...Array.from(nomes, nome=>new Option(nome,nome)));
      colega.required=true;
      colega.add(new Option('Outro (digitar nome)','outro'));outro.type='text';outro.maxLength=100;
      outro.autocomplete='off';const labelOutro=campo('Nome e sobrenome',outro);labelOutro.hidden=true;
      function exibirOutro(){labelOutro.hidden=colega.value!=='outro';outro.required=!labelOutro.hidden;}
      colega.onchange=exibirOutro;
      colega.value=externo?'outro':dados.nome;
      if (externo) outro.value=dados.nome;
      exibirOutro();
      const origem = dados.origem || origens[0];
      texto.required=true;texto.rows=4;texto.maxLength=4800;texto.value=dados.texto;
      aviso.setAttribute('role','status');
      const salvar=el('button','Salvar','vo-primario');salvar.type='submit';
      const id=obs?.id || Date.now()+'-'+crypto.randomUUID().slice(0,8);
      form.append(campo('Sugestão de',colega),labelOutro,campo('Observação',texto),aviso,salvar);
      form.onsubmit=e=>{
        e.preventDefault();
        const nome=(colega.value==='outro'?outro.value:colega.value).trim().replace(/\s+/g,' ');
        if(!/^[\p{L}\p{M}]+(?:[ ’'\-][\p{L}\p{M}]+)* [\p{L}\p{M}’'\-]+$/u.test(nome)||nome.length>100){
          aviso.textContent='Informe somente nome e sobrenome.';(colega.value==='outro'?outro:colega).focus();return;
        }
        const comentario=texto.value.trim();
        if(!comentario){texto.focus();return;}
        const d={id,pagina:obs?.pagina || pagina,sugestaoDe:nome,origem:origem,texto:'[Sugestão de: '+nome+' | Origem: '+origem+']\n'+comentario};
        if(chave)d.chaveMovimento=chave;
        if(obs){d.acao='editar';d.esperadoEditado=String(obs.editado||'');if(codigoResponsavel)d.codigoEdicao=codigoResponsavel;}
        else {Object.assign(d,{acao:'criar',titulo:document.title,xr:x/largura(),y});}
        enviar(d,caixa);
      };
      caixa.append(form);
    }
    document.body.append(caixa);caixa.showModal();
    (caixa.querySelector('input[type=radio]:checked,select') || header.querySelector('button')).focus({preventScroll:true});
  }

  var ultimo = 0, ux = 0, uy = 0; document.addEventListener('contextmenu', function (e) { var agora = Date.now(); if (agora - ultimo < 900 && Math.abs(e.pageX - ux) < 30 && Math.abs(e.pageY - uy) < 30) { e.preventDefault(); ultimo = 0; abrirCaixa(e.pageX, e.pageY, null); return; } ultimo = agora; ux = e.pageX; uy = e.pageY; }, true);  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return;
    if (!caixaAberta) return;
    var id = caixaAberta.dataset.obsId;
    fecharCaixa();
    if (id && !caixaAberta) Array.from(camada.querySelectorAll('.vo-pin')).find(function (pino) {
      return pino.dataset.obsId === id;
    })?.focus(); }); var botao = null, atalhos = null;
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
      por[k].forEach(function (o, i) { s += ' ' + numeroDe(o) + '. ' + o.texto.replace(/\n/g, '\n ') + '\n'; });
    });
    return s;
  }

  function exportarMinhas(acao, controle) {
    controle.disabled = true;
    consultarMinhas().then(function (observacoes) {
      if (!observacoes.length) {
        painelEquipe.querySelector('.vo-estado').textContent = 'Nenhuma observação própria disponível para exportar.';
        return;
      }
      var texto = textoObservacoes(observacoes);
      if (acao === 'copiar') {
        return (navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject()).then(function () {
          painelEquipe.querySelector('.vo-estado').textContent = 'Suas observações foram copiadas.';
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
      painelEquipe.querySelector('.vo-estado').textContent = 'Não foi possível confirmar suas observações. Tente novamente.';
    }).finally(function () {
      controle.disabled = !minhasObservacoes().length;
    });
  }

  function atualizarBotao() { if (botao) botao.textContent='Observações da equipe'; }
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
    avisoMudancas.type='button';avisoMudancas.className='vo-mudancas';avisoMudancas.hidden=true;
    avisoMudancas.onclick=()=>abrirPainel('Alteradas');
    botao.onclick=()=>abrirPainel();
    atalhos.append(avisoMudancas);
    document.body.appendChild(atalhos);
  }
  document.addEventListener('toggle', agendarPosicao, true);
  document.addEventListener('input', agendarPosicao);
  document.addEventListener('change', agendarPosicao);
  var principal = document.querySelector('main');
  if (principal && window.ResizeObserver) new ResizeObserver(agendarPosicao).observe(principal);
  window.addEventListener('resize', desenhar);
  window.addEventListener('scroll', esconderLeitura, { passive: true }); window.addEventListener('focus', carregar); setInterval(function () { if (!document.hidden) carregar(); }, 30000); desenhar(); carregar(); })();