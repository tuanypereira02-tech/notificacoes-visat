/* Campos de empregador comuns aos modelos do SINAN. O estado existe só na ficha aberta. */
(() => {
  'use strict';
  const baseDados = new URL('../../data/', document.currentScript.src);
  const arquivos = new Map();
  const ufs = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
  const regiao = ['Florianópolis', 'São José', 'Palhoça', 'Biguaçu', 'Santo Amaro da Imperatriz',
    'Governador Celso Ramos', 'Antônio Carlos', 'Águas Mornas', 'São Pedro de Alcântara'];
  const aliases = {
    empresa: ['empresaNome', 'razao'], ufEmp: ['uf'], munEmp: ['municipio'], bairroEmp: ['bairro'],
    endEmp: ['endereco'], numEmp: ['numero'], telEmp: ['telefone'], empresaPrincipal: ['razaoPrincipal', 'razaoPrinc'],
    cnpjPrincipal: ['cnpjPrinc'], cnaePrincipal: ['cnaePrinc']
  };
  const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const digitos = valor => String(valor ?? '').replace(/\D/g, '');
  const validadores = new WeakMap();

  function dados(arquivo) {
    if (!arquivos.has(arquivo)) {
      arquivos.set(arquivo, fetch(new URL(arquivo, baseDados)).then(r => {
        if (!r.ok) throw new Error('Lista local indisponível');
        return r.json();
      }).catch(erro => { arquivos.delete(arquivo); throw erro; }));
    }
    return arquivos.get(arquivo);
  }

  // Receita Federal: gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/cadastros/caepf
  // Algoritmo oficial, seção 8: https://www.gov.br/ans/pt-br/arquivos/assuntos/espaco-da-operadora-de-plano-de-saude/aplicativos-ans/sib/sib-algoritmos-xml10-17012019.pdf
  function caepfValido(n) {
    if (!/^\d{14}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
    function dv(base) {
      const soma = [...base].reverse().reduce((total, v, i) => total + Number(v) * (2 + i % 8), 0);
      return (11 - soma % 11) % 11 % 10;
    }
    const base = n.slice(0,12);
    const primeiro = dv(base);
    return Number(n.slice(-2)) === (10 * primeiro + dv(base + primeiro) + 12) % 100;
  }

  function identificar(valor) {
    const original = valor.trim().toUpperCase();
    const n = original.replace(/[.\s/\-]/g, '');
    if (!n) return {modo:'vazio'};
    const pessoal = /^\d+$/.test(n);
    const mascaraCnpj = /^[A-Z0-9]{2}\.[A-Z0-9]{3}\.[A-Z0-9]{3}\/[A-Z0-9]{4}-\d{2}$/.test(original);
    const mascaraCaepf = /^\d{3}\.\d{3}\.\d{3}\/\d{3}-\d{2}$/.test(original);
    if (pessoal && n.length === 11) return documentoValido(n,'CPF') ? {modo:'CPF',n} : {modo:'invalido'};
    if (n.length === 14 && /^[A-Z0-9]{12}\d{2}$/.test(n)) {
      const tipos = ['CNPJ','CAEPF'].filter(t => documentoValido(n,t));
      if (tipos.length > 1 || tipos.length && (mascaraCaepf && !tipos.includes('CAEPF') || mascaraCnpj && !tipos.includes('CNPJ')))
        return {modo:'confirmar',n,tipos};
      if (tipos.length) return {modo:tipos[0],n};
      if (pessoal || mascaraCnpj || mascaraCaepf) return {modo:'invalido'};
    }
    if (pessoal) return {modo:n.length < 14 ? 'incompleto' : 'invalido'};
    return {modo:'nome'};
  }

  function documentoValido(valor, tipo) {
    const texto = String(valor ?? '').trim().toUpperCase().replace(/[.\s/\-]/g, '');
    if (tipo.toUpperCase() === 'CAEPF') return caepfValido(texto);
    if (String(tipo).toUpperCase() === 'CNPJ') return window.visatCnpjValido(texto);
    if (!/^\d{11}$/.test(texto) || /^(\d)\1+$/.test(texto)) return false;
    for (const n of [9, 10]) {
      let soma = 0;
      for (let i = 0; i < n; i++) soma += Number(texto[i]) * (n + 1 - i);
      if (((soma * 10) % 11) % 10 !== Number(texto[n])) return false;
    }
    return true;
  }

  function mascara(valor, tipo) {
    const raw = valor.toUpperCase().replace(/[.\s/\-]/g, '');
    if (tipo === 'CAEPF') return raw.replace(/^(\d{3})(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3/$4-$5');
    if (tipo === 'CPF') {
      if (!/^\d{0,11}$/.test(raw)) return valor;
      return raw.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
        .replace(/(\.\d{3})(\d{1,2})$/, '$1-$2');
    }
    if (!/^[A-Z0-9]{0,14}$/.test(raw)) return valor;
    return raw.replace(/^(..)(.)/, '$1.$2').replace(/^(..\....)(.)/, '$1.$2')
      .replace(/^(..\....\....)(.)/, '$1/$2').replace(/(\/....)(.)/, '$1-$2');
  }

  function criarSecao(grupo, papel, titulo, condicao) {
    const secao = document.createElement('section');
    secao.className = 'visat-sequencia';
    secao.dataset.blocoEmpregador = papel;
    secao.dataset.visatTituloPdf = titulo;
    if (condicao) { secao.dataset.showWhen = condicao; secao.hidden = true; }
    const heading = document.createElement('h3');
    heading.className = 'visat-sequencia-titulo';
    heading.textContent = titulo;
    const grade = document.createElement('div');
    grade.className = 'field-group visat-grade-empregador';
    secao.append(heading, grade);
    grupo.append(secao);
    return grade;
  }

  function criarCampo(area, grade, chave, rotulo, opcoes, pdf) {
    const entrada = document.createElement(opcoes ? 'select' : 'input');
    if (opcoes) {
      entrada.add(new Option('Selecione', ''));
      for (const valor of opcoes) entrada.add(new Option(valor, valor));
    } else entrada.type = 'text';
    const caixa = document.createElement('div');
    const label = document.createElement('label');
    entrada.id = 'visat-' + chave;
    entrada.name = chave;
    entrada.dataset.key = chave;
    entrada.dataset.visatEmpregador = '1';
    entrada.className = 'input input-lg';
    label.htmlFor = entrada.id;
    label.className = 'field-label';
    label.textContent = rotulo;
    if (pdf) label.dataset.visatRotuloPdf = pdf;
    // Migração dos identificadores dos modelos durante a montagem, antes de vincular o estado.
    for (const legada of [chave, ...(aliases[chave] || [])]) {
      const antiga = area.querySelector('[data-key="' + legada + '"], [data-chips="' + legada + '"]');
      if (!antiga) continue;
      if (antiga.value) entrada.value = antiga.value;
      antiga.parentElement.remove();
    }
    caixa.dataset.visatOpcional = '';
    caixa.append(label, entrada);
    grade.append(caixa);
    return entrada;
  }

  function avisar(campo, atributo) {
    const aviso = document.createElement('small');
    aviso.id = campo.id + '-aviso-' + atributo;
    aviso.dataset[atributo] = '';
    aviso.className = 'visat-aviso-empregador';
    aviso.setAttribute('aria-live', 'polite');
    campo.setAttribute('aria-describedby', [campo.getAttribute('aria-describedby'), aviso.id].filter(Boolean).join(' '));
    campo.parentElement.append(aviso);
    return aviso;
  }

  function atualizar(campo, valor) {
    if (campo.value === valor) return;
    campo.value = valor;
    campo.dispatchEvent(new Event('input', {bubbles: true}));
    campo.dispatchEvent(new Event('change', {bubbles: true}));
  }

  // A lista é criada com os resultados visíveis, sem duplicar toda a base para cada instância.
  function lista(campo, procurar, escolher) {
    const opcoes = document.createElement('div');
    opcoes.id = campo.id + '-opcoes';
    opcoes.className = 'visat-opcoes-empregador';
    opcoes.hidden = true;
    opcoes.setAttribute('role', 'listbox');
    opcoes.setAttribute('aria-label', campo.parentElement.querySelector('label')?.textContent || 'Sugestões');
    campo.parentElement.append(opcoes);
    campo.setAttribute('role', 'combobox');
    campo.setAttribute('aria-autocomplete', 'list');
    campo.setAttribute('aria-controls', opcoes.id);
    let chamada = 0;
    let ativo = -1;
    function fechar() {
      chamada++;
      ativo = -1;
      opcoes.hidden = true;
      opcoes.replaceChildren();
      campo.setAttribute('aria-expanded','false');
      campo.removeAttribute('aria-activedescendant');
    }
    async function abrir() {
      fechar();
      const req = chamada;
      let escolhas;
      try { escolhas = await procurar(campo.value.trim()); }
      catch { return; }
      if (req !== chamada || document.activeElement !== campo) return;
      for (const item of escolhas) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.tabIndex = -1;
        botao.id = opcoes.id + '-' + opcoes.childElementCount;
        botao.setAttribute('role', 'option');
        botao.setAttribute('aria-selected','false');
        botao.textContent = item.rotulo;
        botao.addEventListener('pointerdown', e => e.preventDefault());
        botao.addEventListener('click', () => { escolher(item); fechar(); });
        opcoes.append(botao);
      }
      opcoes.hidden = !opcoes.childElementCount;
      campo.setAttribute('aria-expanded', String(!opcoes.hidden));
    }
    campo.addEventListener('focus', abrir);
    campo.addEventListener('input', abrir);
    campo.addEventListener('blur', fechar);
    campo.addEventListener('keydown', e => {
      if (e.key === 'Escape') { fechar(); return; }
      if (opcoes.hidden) return;
      if (e.key === 'Enter' && ativo >= 0) { e.preventDefault(); opcoes.children[ativo].click(); return; }
      if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const n = opcoes.childElementCount;
      if (ativo >= 0) opcoes.children[ativo].setAttribute('aria-selected','false');
      ativo = ativo < 0 ? (e.key === 'ArrowDown' ? 0 : n-1) : (ativo + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      const corrente = opcoes.children[ativo];
      corrente.setAttribute('aria-selected','true');
      campo.setAttribute('aria-activedescendant', corrente.id);
      corrente.scrollIntoView({block:'nearest'});
    });
    campo.addEventListener('visat:reiniciar', fechar);
    fechar();
    return fechar;
  }

  function documento(area, grade, principal) {
    const tipo = criarCampo(area, grade, principal ? 'tipoDocumentoPrincipal' : 'tipoDocumentoEmp',
      'Tipo de documento', ['CNPJ','CPF','CAEPF']);
    tipo.options[0].remove();
    tipo.options[1].text = 'CPF (empregador pessoa física)';
    tipo.parentElement.classList.add('visat-dado-interno');
    const doc = criarCampo(area, grade, principal ? 'cnpjPrincipal' : 'cnpj', 'CNPJ');
    const aviso = avisar(doc, 'avisoDocumento');
    function checar() {
      const rotulo = tipo.value || 'CNPJ';
      const erro = doc.value.trim() && !documentoValido(doc.value, rotulo) ? rotulo + ' inválido. Confira o documento informado.' : '';
      aviso.textContent = erro;
      doc.setAttribute('aria-invalid', String(Boolean(erro)));
      return erro;
    }
    function formatar() {
      const antigo = doc.value;
      const posicao = doc.selectionStart;
      const novo = mascara(antigo, tipo.value);
      if (antigo !== novo) {
        doc.value = novo;
        if (posicao !== null && posicao < antigo.length) {
          const manter = antigo.slice(0,posicao).replace(/[^A-Za-z0-9]/g,'').length;
          let i = 0, letras = 0;
          while (i < novo.length && letras < manter) if (/[A-Za-z0-9]/.test(novo[i++])) letras++;
          doc.setSelectionRange(i, i);
        }
      }
    }
    function refletirTipo() {
      const cpf = tipo.value === 'CPF';
      doc.dataset.tipoDocumento = tipo.value.toLowerCase();
      doc.placeholder = cpf ? '000.000.000-00' : '00.000.000/0000-00';
      doc.inputMode = cpf ? 'numeric' : 'text';
      doc.parentElement.querySelector('label').textContent = cpf ? 'CPF do empregador pessoa física' : tipo.value;
      formatar();
      checar();
    }
    tipo.addEventListener('visat:reiniciar', refletirTipo);
    refletirTipo();
    tipo.addEventListener('change', () => {
      refletirTipo();
      doc.dispatchEvent(new Event('visat:trocar-empresa'));
      doc.dispatchEvent(new Event('input', {bubbles: true}));
    });
    doc.addEventListener('input', () => { formatar(); checar(); });
    doc.addEventListener('blur', checar);
    validadores.set(doc, checar);
    return doc;
  }

  let municipios;
  function localidades() {
    if (!municipios) municipios = dados('municipios.json').then(linhas => {
      const itens = linhas.map(([ibge,nome,uf]) => {
        const posicao = uf === 'SC' ? regiao.indexOf(nome) : -1;
        return {ibge,nome,uf,prioridade: posicao >= 0 ? posicao : uf === 'SC' ? 9 : 10, busca:normalizar(nome)};
      });
      return itens.sort((a,b) => a.prioridade-b.prioridade || a.nome.localeCompare(b.nome,'pt-BR') || a.uf.localeCompare(b.uf));
    }).catch(e => { municipios = null; throw e; });
    return municipios;
  }

  function endereco(area, grade, sufixo, descricao, complementos = grade) {
    const campo = (chave, rotulo, destino, opcoes) => criarCampo(area, destino, chave+sufixo, rotulo, opcoes, rotulo + ' ' + descricao);
    const uf = campo('uf','UF',grade,ufs);
    uf.value = 'SC';
    uf.dataset.visatPadrao = '1';
    const mun = campo('mun','Município',grade);
    const combinado = grade !== complementos;
    const sigla = document.createElement('span');
    if (combinado) {
      uf.parentElement.classList.add('visat-dado-interno');
      mun.parentElement.querySelector('label').textContent = 'Município – UF';
      mun.parentElement.classList.add('visat-municipio-uf');
      sigla.className = 'visat-uf-atual';
      mun.after(sigla);
      const mostrarUf = () => { sigla.textContent = mun.value ? uf.value : ''; };
      for (const ev of ['input','change','visat:restaurar']) {
        mun.addEventListener(ev,mostrarUf);
        uf.addEventListener(ev,mostrarUf);
      }
    }
    const ibge = campo('ibge','Código IBGE (SINAN)',complementos);
    if (combinado) ibge.parentElement.classList.add('visat-dado-interno');
    ibge.inputMode = 'numeric';
    ibge.placeholder = 'Código de 6 dígitos';
    ibge.parentElement.classList.add('visat-codigo-derivado');
    const cep = campo('cep','CEP',complementos);
    if (combinado) complementos.prepend(cep.parentElement);
    const rua = campo('end','Logradouro',complementos);
    const numero = campo('num','Número',complementos);
    numero.dataset.enderecoNumero = '';
    const bairro = campo('bairro','Bairro',complementos);
    const aviso = avisar(cep, 'avisoCep');
    const avisoMun = avisar(mun, 'avisoMunicipio');
    let cepLocalizado;
    let listaMunicipios;
    let mapaBairros;
    let textoLivre = false;
    let codigoDigitado = false;

    function diagnostico() {
      const m = normalizar(mun.value);
      const b = normalizar(bairro.value);
      const mesmoCep = cepLocalizado && digitos(cepLocalizado.cep) === digitos(cep.value);
      const cidadeCep = mesmoCep && cepLocalizado.localidade;
      const cidadeDiverge = cidadeCep && ((m && normalizar(cidadeCep) !== m) ||
        (uf.value && uf.value !== cepLocalizado.uf));
      if (cidadeDiverge) {
        aviso.textContent = 'Confira o município: o bairro/CEP informado pertence a ' + cidadeCep + ' (' + cepLocalizado.uf + ').';
        return;
      }
      if (mesmoCep && b && cepLocalizado.bairro && normalizar(cepLocalizado.bairro) !== b) {
        aviso.textContent = 'Confira o bairro: o CEP informado corresponde a ' + cepLocalizado.bairro + ', ' + cidadeCep + '.';
        return;
      }
      const bairrosDaCidade = mapaBairros?.[ibge.value];
      if (b && bairrosDaCidade && !bairrosDaCidade.some(x => normalizar(x) === b)) {
        const outros = Object.keys(mapaBairros).filter(id => mapaBairros[id].some(x => normalizar(x) === b));
        if (outros.length === 1) {
          const outro = listaMunicipios?.find(x => x.ibge === outros[0]);
          if (outro) {
            aviso.textContent = 'Confira o município: o bairro informado consta na lista oficial de ' + outro.nome + '.';
            return;
          }
        }
      }
      aviso.textContent = '';
    }

    function obterMunicipio() {
      if (!listaMunicipios || !mun.value.trim()) return;
      const termo = normalizar(mun.value);
      const exatos = listaMunicipios.filter(x => x.busca === termo || x.ibge === termo);
      return exatos.find(x => x.uf === uf.value) || ((uf.dataset.visatPadrao || !uf.value) && exatos.length === 1 && exatos[0]);
    }

    function conferirMunicipio() {
      const selecionado = obterMunicipio();
      if (selecionado && uf.value !== selecionado.uf) atualizar(uf, selecionado.uf);
      if (!codigoDigitado || !ibge.value) atualizar(ibge, selecionado ? selecionado.ibge : '');
      diagnostico();
    }

    function erroMunicipio() {
      if (!mun.value.trim()) return '';
      if (listaMunicipios && !obterMunicipio()) return 'Selecione um município da lista do IBGE compatível com a UF.';
      return '';
    }
    validadores.set(mun, erroMunicipio);
    function erroCodigo() {
      const valor = ibge.value.trim();
      if (!valor) return '';
      const item = listaMunicipios?.find(x => x.ibge === valor);
      if (!/^\d{6}$/.test(valor) || (listaMunicipios && !item))
        return 'Confira o código IBGE de 6 dígitos usado pelo SINAN.';
      if (item && ((mun.value.trim() && normalizar(mun.value) !== item.busca) ||
                   (uf.value && uf.value !== item.uf))) return 'O código IBGE informado corresponde a ' + item.nome + ' (' + item.uf + ').';
      return '';
    }
    validadores.set(ibge, erroCodigo);
    ibge.addEventListener('input', e => { if (e.isTrusted) codigoDigitado = Boolean(ibge.value); });
    ibge.addEventListener('change', async e => {
      if (!e.isTrusted) return;
      if (!listaMunicipios && ibge.value) await carregarMunicipios();
      const item = listaMunicipios?.find(x => x.ibge === ibge.value);
      if (item && !mun.value.trim() && (!uf.value || uf.dataset.visatPadrao || uf.value === item.uf)) {
        atualizar(uf,item.uf);
        atualizar(mun,item.nome);
      }
      avisoMun.textContent = erroCodigo();
    });
    function carregarMunicipios() {
      return localidades().then(itens => {
        if (!listaMunicipios) {
          listaMunicipios = itens;
          if (mun.value.trim()) conferirMunicipio();
        }
        return itens;
      }).catch(() => {
        avisoMun.textContent = 'Lista de municípios indisponível. Digite o município e a UF.';
        return [];
      });
    }
    ibge.addEventListener('focus', carregarMunicipios);
    if (mun.value || ibge.value) carregarMunicipios();
    function escolherMunicipio(item) {
      // A UF e o código se referem à cidade que a pessoa escolheu nesta lista.
      delete uf.dataset.visatPadrao;
      atualizar(uf, item.uf);
      atualizar(mun, item.nome);
      if (!codigoDigitado || !ibge.value) atualizar(ibge, item.ibge);
      avisoMun.textContent = erroCodigo();
      mun.dispatchEvent(new Event('visat:escolha-manual'));
      diagnostico();
    }
    lista(mun, async texto => {
      const termo = normalizar(texto);
      const itens = await carregarMunicipios();
      return itens.filter(x => (combinado || !uf.value || uf.dataset.visatPadrao || x.uf === uf.value) &&
          ((x.busca + ' ' + x.uf.toLowerCase()).includes(termo.replace(/\s*[–/\-]\s*/g,' ')) || x.ibge.startsWith(termo)))
        .slice(0,40).map(x => ({...x, rotulo:x.nome + ' – ' + x.uf}));
    }, escolherMunicipio);
    mun.addEventListener('input', () => {
      textoLivre = false;
      avisoMun.textContent = '';
      if (listaMunicipios) conferirMunicipio();
      else if (mun.value.trim()) carregarMunicipios();
    });
    mun.addEventListener('blur', () => {
      const item = obterMunicipio();
      if (item) atualizar(mun, item.nome);
      avisoMun.textContent = erroMunicipio();
    });
    uf.addEventListener('input', e => {
      if (e.isTrusted) delete uf.dataset.visatPadrao;
      if (listaMunicipios) conferirMunicipio();
    });
    uf.addEventListener('change', e => {
      if (e.isTrusted) delete uf.dataset.visatPadrao;
      if (listaMunicipios) conferirMunicipio();
    });
    lista(bairro, async texto => {
      const data = await dados('bairros.json');
      mapaBairros = data.municipios;
      const nomes = mapaBairros[ibge.value];
      if (!nomes || textoLivre) return [];
      const termo = normalizar(texto);
      const itens = nomes.filter(b => normalizar(b).includes(termo)).slice(0,40).map(nome => ({rotulo:nome}));
      return itens.concat({rotulo:'Outro (digitar)', outro:true});
    }, item => {
      textoLivre = !!item.outro;
      if (!item.outro) atualizar(bairro,item.rotulo);
      else bairro.select();
      bairro.dispatchEvent(new Event('visat:escolha-manual'));
    });
    bairro.addEventListener('input', diagnostico);
    bairro.addEventListener('blur', () => { textoLivre = false; diagnostico(); });
    cep.addEventListener('visat:reiniciar', () => {
      textoLivre = false;
      codigoDigitado = false;
      cepLocalizado = null;
      cep.dispatchEvent(new Event('visat:trocar-empresa'));
    });
    cep.addEventListener('input', diagnostico);
    cep.addEventListener('visat:cep-localizado', e => { cepLocalizado = e.detail; diagnostico(); });
    const chaves = {uf,localidade:mun,ibge,bairro,logradouro:rua};
    const destinos = Object.fromEntries(Object.entries(chaves).map(([key,input]) => [key,[input.dataset.key]]));
    window.visatConfigurarCep(grade.closest('[data-bloco-empregador]'), cep.dataset.key, destinos);
  }

  // Setores priorizados pela VISAT para busca por palavra na tabela CONCLA.
  const setoresCnae = [
    ['41204', 'construcao de edificios'], ['43304', 'obras de acabamento'],
    ['5611201', 'restaurantes'], ['47', 'comercio varejista'],
    ['812', 'limpeza'], ['86', 'saude']
  ];

  function atividade(area, grade, complementos, principal, doc) {
    const sufixo = principal ? 'Principal' : '';
    const sub = criarCampo(area, grade, 'cnaeSubclasse'+sufixo, 'Atividade econômica (CNAE)');
    const sinan = criarCampo(area, complementos, 'cnae'+sufixo, 'CNAE da ficha SINAN');
    sinan.parentElement.classList.add('visat-dado-interno');
    sub.placeholder = 'Código ou palavra da atividade';
    const aviso = avisar(sub,'avisoCnae');
    const correspondencias = document.createElement('div');
    correspondencias.className = 'visat-opcoes-empregador';
    correspondencias.setAttribute('role','group');
    correspondencias.setAttribute('aria-label','Correspondências na ficha SINAN');
    correspondencias.hidden = true;
    aviso.after(correspondencias);
    let itens;
    let consulta = 0;
    let ultimoAutomatico = '';
    let documentoAnterior = '';
    let ultimoSinan = '';
    const formatar = (codigo, descricao) => codigo.slice(0,4) + '-' + codigo[4] + '/' + codigo.slice(5) + ' – ' + descricao;
    async function tabela() {
      if (!itens) {
        const json = await dados('cnae-subclasses.json');
        itens = json.subclasses.map(([codigo,descricao]) => {
          const busca = normalizar(descricao);
          const setor = setoresCnae.find(([prefixo]) => codigo.startsWith(prefixo));
          return {codigo, busca, termos: setor ? busca + ' ' + setor[1] : busca,
            prioritario: Boolean(setor), rotulo: formatar(codigo,descricao)};
        });
      }
      return itens;
    }
    function escolhido() {
      const termo = sub.value.trim();
      if (!termo) return null;
      return itens?.find(x => x.rotulo === termo || x.codigo === termo.replace(/[./-]/g,''));
    }
    async function aplicarCorrespondencia(item) {
      const pedido = ++consulta;
      try {
        const [conversao, base] = await Promise.all([dados('cnae-correspondencias.json'),window.visatCarregarCnae()]);
        if (pedido !== consulta || escolhido()?.codigo !== item.codigo) return;
        const registro = conversao.subclasses[item.codigo];
        const cls = registro?.automatico && registro.codigos.length === 1 && base.classes.find(x => x[0] === registro.codigos[0]);
        correspondencias.replaceChildren();
        correspondencias.hidden = true;
        if (!cls) {
          const codigos = registro?.codigos || [];
          if (sinan.value && codigos.includes(sinan.value.split(' ')[0])) {
            aviso.textContent = '';
            return;
          }
          if (sinan.value === ultimoSinan) atualizar(sinan,'');
          ultimoSinan = '';
          for (const [codigo,,descricao] of base.classes.filter(x => codigos.includes(x[0]))) {
            const opcao = document.createElement('button');
            opcao.type = 'button';
            opcao.textContent = codigo + ' – ' + (window.visatTitulo?.(descricao) || descricao);
            opcao.addEventListener('click', () => {
              ultimoSinan = opcao.textContent;
              atualizar(sinan,ultimoSinan);
              correspondencias.hidden = true;
              aviso.textContent = '';
              sub.focus();
            });
            correspondencias.append(opcao);
          }
          correspondencias.hidden = !correspondencias.childElementCount;
          aviso.textContent = correspondencias.hidden ? 'Sem correspondência na tabela SINAN disponível.' :
            'Selecione a atividade correspondente na ficha SINAN.';
          return;
        }
        const novo = cls[0] + ' – ' + (window.visatTitulo?.(cls[2]) || cls[2]);
        if (sinan.value && sinan.value !== ultimoSinan && sinan.value !== novo) {
          aviso.textContent = 'Confira o CNAE da ficha SINAN. A subclasse escolhida corresponde a ' + novo + '.';
          return;
        }
        atualizar(sinan, novo);
        ultimoSinan = novo;
        aviso.textContent = '';
      } catch { if (pedido === consulta) aviso.textContent = 'Confira a atividade na lista do CNAE da ficha SINAN.'; }
    }
    function selecionar(item) {
      atualizar(sub,item.rotulo);
      aplicarCorrespondencia(item);
    }
    lista(sub, async texto => {
      const termo = normalizar(texto);
      const partes = termo.split(/\s+/);
      const codigo = texto.replace(/[./-]/g,'');
      const atividades = await tabela();
      if (/^\d+$/.test(codigo)) return atividades.filter(x => x.codigo.startsWith(codigo)).slice(0,30);
      return atividades.filter(x => partes.every(p => x.termos.includes(p)))
        .sort((a,b) => Number(b.busca === termo) - Number(a.busca === termo) ||
          Number(b.prioritario) - Number(a.prioritario) ||
          Number(b.busca.startsWith(termo)) - Number(a.busca.startsWith(termo)) ||
          Number(b.busca.includes(termo)) - Number(a.busca.includes(termo)) ||
          a.codigo.localeCompare(b.codigo))
        .slice(0,30);
    }, selecionar);
    sub.addEventListener('input', e => {
      consulta++;
      correspondencias.hidden = true;
      aviso.textContent = '';
      if (e.isTrusted) {
        ultimoAutomatico = '';
        if (!sub.value && sinan.value === ultimoSinan) { atualizar(sinan,''); ultimoSinan = ''; }
      }
    });
    sub.addEventListener('blur', async () => {
      if (!sub.value.trim()) return;
      try { await tabela(); } catch { aviso.textContent = 'Lista CONCLA indisponível.'; return; }
      const item = escolhido();
      if (item) selecionar(item);
      else aviso.textContent = 'Selecione uma subclasse da tabela CNAE 2.3.';
    });
    validadores.set(sub, () => sub.value.trim() && itens && !escolhido() ? 'Selecione uma subclasse da tabela CNAE 2.3.' : '');
    sub.addEventListener('visat:reiniciar', () => { consulta++; ultimoSinan = ''; ultimoAutomatico = ''; });
    function limparSubclasseAutomatica() {
      if (ultimoAutomatico && sub.value === ultimoAutomatico) atualizar(sub,'');
      ultimoAutomatico = '';
    }
    doc.addEventListener('visat:atividade-secundaria', async e => {
      const identidade = doc.value;
      const item = (await tabela()).find(x => x.codigo === e.detail);
      if (item && identidade === doc.value) {
        atualizar(sinan,'');
        selecionar(item);
        ultimoAutomatico = item.rotulo;
      }
    });
    doc.addEventListener('visat:trocar-empresa', limparSubclasseAutomatica);
    doc.addEventListener('input', () => {
      const identidade = doc.dataset.tipoDocumento + ':' + doc.value;
      if (identidade !== documentoAnterior) limparSubclasseAutomatica();
      documentoAnterior = identidade;
    });
    doc.addEventListener('visat:cadastro-empregador', async evento => {
      const recebido = evento.detail;
      const codigo = digitos(recebido?.cnae).padStart(7,'0');
      const cnpj = doc.value;
      let atividades;
      try { atividades = await tabela(); } catch { return; }
      if (doc.value !== cnpj || doc.dataset.tipoDocumento === 'cpf') return;
      const item = atividades.find(x => x.codigo === codigo);
      if (!item || (sub.value && sub.value !== ultimoAutomatico)) return;
      selecionar(item);
      ultimoAutomatico = item.rotulo;
    });
  }

  function botoesVinculo(campo) {
    campo.classList.add('visat-dado-interno');
    const grupo = document.createElement('div');
    grupo.className = 'visat-vinculo';
    grupo.setAttribute('role','group');
    grupo.setAttribute('aria-label',campo.parentElement.querySelector('label').textContent);
    campo.after(grupo);
    for (const valor of ['Sim','Não']) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.textContent = valor;
      botao.addEventListener('click', () => atualizar(campo, campo.value === valor ? '' : valor));
      grupo.append(botao);
    }
    const refletir = () => {
      for (const b of grupo.children) b.setAttribute('aria-pressed',String(campo.value === b.textContent));
    };
    for (const ev of ['input','change','visat:restaurar']) campo.addEventListener(ev,refletir);
    refletir();
  }

  function buscaUnificada(grade, doc, nome, detalhes, principal) {
    const secao = grade.parentElement;
    const tipo = secao.querySelector('[data-key^="tipoDocumento"]');
    const caixa = document.createElement('div');
    const busca = document.createElement('input');
    busca.id = doc.id + '-busca';
    busca.dataset.buscaUnificada = '';
    busca.className = 'input input-lg';
    busca.autocomplete = 'off';
    busca.placeholder = 'Digite o nome ou o documento';
    const rotulo = document.createElement('label');
    rotulo.htmlFor = busca.id;
    rotulo.className = 'field-label';
    rotulo.textContent = 'Empresa: nome, CNPJ, CPF ou CAEPF';
    caixa.append(rotulo,busca);
    grade.prepend(caixa);
    const estado = avisar(busca,'estadoBusca');
    const escolhas = document.createElement('div');
    escolhas.setAttribute('role','group');
    escolhas.setAttribute('aria-label','Confirmar tipo de documento');
    escolhas.hidden = true;
    caixa.append(escolhas);
    const cartao = document.createElement('div');
    cartao.className = 'visat-resumo-empresa';
    cartao.setAttribute('role','status');
    cartao.setAttribute('aria-live','polite');
    cartao.setAttribute('aria-atomic','true');
    cartao.hidden = true;
    detalhes.before(cartao);
    const acao = detalhes.querySelector('summary');
    let selecionada = false;
    let manualAutomatico = false;
    let pendencia = '';
    let fantasia = '';
    const valor = k => secao.querySelector('[data-key="'+k+'"]')?.value?.trim() || '';
    function resumo() {
      const sufixo = principal ? 'Principal' : 'Emp';
      const endereco = ['end','num','bairro','cep'].map(k=>valor(k+sufixo)).filter(Boolean).join(', ');
      const itens = [fantasia, nome.value, doc.value && tipo.value+' '+doc.value,
        valor('cnaeSubclasse'+(principal?'Principal':'')) || valor(principal?'cnaePrincipal':'cnae'),
        [valor('mun'+sufixo),valor('uf'+sufixo)].filter(Boolean).join(' – '),
        endereco, valor('tel'+sufixo)].filter(Boolean);
      cartao.hidden = !selecionada;
      const texto = [...new Set(itens)].join(' · ');
      if (cartao.textContent !== texto) cartao.textContent = texto;
      acao.textContent = selecionada ? 'Corrigir dados' : 'Preencher manualmente';
    }
    function selecionar(dados) {
      if (dados?.fantasia) fantasia = dados.fantasia;
      const primeira = !selecionada;
      selecionada = true;
      busca.value = busca.dataset.modoBusca === 'CNPJ' ? doc.value : nome.value || doc.value;
      resumo();
      if (primeira && secao.contains(document.activeElement) && !detalhes.open) acao.focus();
    }
    doc.addEventListener('visat:empresa-selecionada',()=>selecionar());
    doc.addEventListener('visat:cadastro-empregador',e=>selecionar(e.detail));
    secao.addEventListener('input', () => { if (selecionada) resumo(); });
    secao.addEventListener('change', () => { if (selecionada) resumo(); });
    detalhes.addEventListener('toggle', () => {
      if (!detalhes.open && nome.value && !pendencia) {
        selecionada = true;
        busca.value = doc.value || nome.value;
        resumo();
      }
    });
    function gravar(n,t) {
      doc.value = n;
      if (tipo.value !== t) atualizar(tipo,t);
      else doc.dispatchEvent(new Event('input',{bubbles:true}));
    }
    function tratar(escolha) {
      const id = identificar(busca.value);
      if (escolha && !id.tipos?.includes(escolha)) {
        estado.textContent = 'Número inválido para o tipo escolhido. Confira os dígitos.';
        return;
      }
      const modo = escolha || id.modo;
      busca.dataset.modoBusca = modo;
      selecionada = false;
      fantasia = '';
      escolhas.hidden = modo !== 'confirmar';
      pendencia = modo === 'invalido' ? 'Número inválido. Confira os dígitos.' :
        modo === 'incompleto' ? 'Documento incompleto' :
        modo === 'confirmar' ? 'Confirme o tipo do documento.' : '';
      estado.textContent = pendencia;
      busca.setAttribute('aria-invalid',String(Boolean(pendencia)));
      if (modo === 'CPF' || modo === 'CAEPF' || modo === 'CNPJ') {
        gravar(id.n,modo);
        busca.value = doc.value;
        if (modo !== 'CNPJ') { detalhes.open = true; manualAutomatico = true; }
      } else {
        if (doc.value) gravar('','CNPJ');
        if (modo === 'nome') atualizar(nome,busca.value.trim());
        else if (!detalhes.open || manualAutomatico) atualizar(nome,'');
      }
      if (manualAutomatico && modo !== 'CPF' && modo !== 'CAEPF') {
        detalhes.open = false;
        manualAutomatico = false;
      }
      resumo();
    }
    for (const t of ['CNPJ','CAEPF']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.addEventListener('click',()=>tratar(t));
      escolhas.append(b);
    }
    busca.addEventListener('input',()=>tratar());
    busca.addEventListener('blur',()=>{
      if (!pendencia && !selecionada && doc.value) busca.value = doc.value;
    });
    validadores.set(busca,()=>pendencia);
    busca.dataset.visatEmpregador = '1';
    secao.addEventListener('visat:restaurar-bloco',()=>{
      pendencia = '';
      estado.textContent = '';
      escolhas.hidden = true;
      busca.removeAttribute('aria-invalid');
      tipo.dispatchEvent(new Event('visat:reiniciar'));
      busca.value = nome.value || doc.value;
      busca.dataset.modoBusca = doc.value ? tipo.value : 'nome';
      selecionada = Boolean(busca.value);
      fantasia = '';
      detalhes.open = false;
      resumo();
    });
    return busca;
  }

  function empresa(area, grade, principal) {
    const detalhes = document.createElement('details');
    detalhes.className = 'visat-detalhes-empregador';
    const resumo = document.createElement('summary');
    resumo.textContent = 'Preencher manualmente';
    const complementos = document.createElement('div');
    complementos.className = grade.className;
    detalhes.append(resumo, complementos);
    grade.after(detalhes);

    const nome = criarCampo(area, complementos, principal ? 'empresaPrincipal' : 'empresa', 'Nome do empregador');
    nome.placeholder = 'Nome fantasia ou razão social';
    const doc = documento(area, complementos, principal);
    doc.parentElement.classList.add('visat-documento-armazenado');
    buscaUnificada(grade,doc,nome,detalhes,principal);
    atividade(area, grade, complementos, principal, doc);
    if (!principal) {
      const secundario = criarCampo(area, complementos, 'cnaeSecundario', 'Atividades secundárias do CNPJ', []);
      secundario.options[0].text = 'Usar se a atividade da pessoa for outra';
      secundario.disabled = true;
      secundario.parentElement.dataset.visatSomenteTela = '';
      const outras = document.createElement('details');
      outras.className = 'visat-outras-atividades visat-detalhes-empregador';
      const titulo = document.createElement('summary');
      titulo.textContent = 'A pessoa trabalha em outra atividade desta empresa?';
      outras.append(titulo,secundario.parentElement);
      detalhes.before(outras);
      function mostrarOutras() {
        outras.hidden = secundario.disabled || secundario.options.length < 2;
        if (outras.hidden) outras.open = false;
      }
      new MutationObserver(mostrarOutras).observe(secundario,{childList:true,attributes:true,attributeFilter:['disabled']});
      mostrarOutras();
      for (const [key,label] of [['situacaoCadastral','Situação cadastral'],['matrizFilial','Matriz ou filial']]) {
        const info = criarCampo(area, complementos, key, label);
        info.readOnly = true;
        info.parentElement.hidden = true;
        doc.addEventListener('visat:cadastro-empregador', () => { info.parentElement.hidden = !info.value; });
      }
    }
    endereco(area, grade, principal ? 'Principal' : 'Emp', principal ? 'da empresa principal' : 'da empresa', complementos);
    const tel = criarCampo(area, complementos, principal ? 'telPrincipal' : 'telEmp','Telefone da empresa');
    tel.type = 'tel';
    return complementos;
  }

  function montar(area, grupo) {
    const empregador = criarSecao(grupo, 'empregador', 'Empresa ou empregador');
    const complementos = empresa(area, empregador, false);
    const terceirizada = criarCampo(area, complementos, 'terceirizada','Empregador terceirizado?', ['Sim','Não','Não se aplica','Ignorado']);
    const principal = criarSecao(grupo, 'principal', 'Empresa principal (contratante)', 'terceirizada=Sim');
    empresa(area, principal, true);
    const pergunta = criarCampo(area, complementos, 'localTrabalhoDiferente',
      'O local de trabalho é diferente do endereço da empresa? (obra, posto de serviço, filial)', ['Sim','Não']);
    botoesVinculo(terceirizada);
    botoesVinculo(pergunta);
    const local = criarSecao(grupo, 'local', 'Local efetivo de trabalho', 'localTrabalhoDiferente=Sim');
    endereco(area, local, 'LocalTrabalho', 'do local efetivo de trabalho');
    for (const [seletor, grade] of [[terceirizada, principal],[pergunta,local]]) {
      seletor.addEventListener('change', () => {
        if (seletor.value !== 'Sim') return;
        const uf = grade.querySelector('select[data-key^="uf"]');
        if (uf && !uf.value) { uf.dataset.visatPadrao = '1'; atualizar(uf,'SC'); }
        const tipo = grade.querySelector('select[data-key^="tipoDocumento"]');
        if (tipo && !tipo.value) atualizar(tipo,'CNPJ');
      });
    }
  }

  function validar(raiz) {
    const erros = [];
    for (const campo of raiz.querySelectorAll('[data-visat-empregador]')) {
      if (campo.closest('[hidden]')) continue;
      const mensagem = validadores.get(campo)?.();
      if (mensagem) erros.push({campo,mensagem});
    }
    return erros;
  }
  function mostrarPendencia(campo) {
    const secao = campo?.closest('[data-bloco-empregador]');
    if (!secao) return campo;
    const chave = campo.dataset.key || '';
    const detalhes = secao.querySelector('.visat-detalhes-empregador:not(.visat-outras-atividades)');
    if (detalhes) detalhes.open = true;
    let alvo = campo;
    if (/^(cnpj|tipoDocumento)/.test(chave)) alvo = secao.querySelector('[data-busca-unificada]') || campo;
    else if (/^(ibge|uf)/.test(chave)) alvo = secao.querySelector('[data-key^="mun"]') || campo;
    else if (chave === 'cnae' || chave === 'cnaePrincipal') alvo = secao.querySelector('[data-key^="cnaeSubclasse"]') || campo;
    alvo.setAttribute('aria-invalid','true');
    alvo.addEventListener('input', () => alvo.removeAttribute('aria-invalid'), {once:true});
    return alvo;
  }
  function resetar(secao) {
    const uf = secao.querySelector('select[data-key^="uf"]');
    if (uf) { uf.value = 'SC'; uf.dataset.visatPadrao = '1'; }
    const tipo = secao.querySelector('select[data-key^="tipoDocumento"]');
    if (tipo) tipo.value = 'CNPJ';
    const doc = secao.querySelector('[data-tipo-documento]');
    doc?.dispatchEvent(new Event('visat:trocar-empresa'));
    for (const campo of secao.querySelectorAll('[data-visat-empregador]')) {
      campo.dispatchEvent(new Event('visat:reiniciar'));
    }
    for (const aviso of secao.querySelectorAll('.visat-aviso-empregador')) aviso.textContent = '';
    secao.dispatchEvent(new Event('visat:restaurar-bloco'));
  }
  window.visatBlocoEmpregador = {montar, validar, documentoValido, mostrarPendencia, resetar};
})();
