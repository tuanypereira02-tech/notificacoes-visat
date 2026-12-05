(() => {
  'use strict';

  // Perfis definidos pelo usuário. Não alterar sem nova validação.
  const PERFIS = [
    {
      id: 'municipal',
      rotulo: 'Profissional de saúde da rede municipal de Florianópolis',
      descricao: 'Rede municipal de Florianópolis'
    },
    {
      id: 'nao_municipal',
      rotulo: 'Profissional de saúde externo à rede municipal',
      descricao: 'Outros serviços e municípios'
    },
    {
      id: 'nao_profissional',
      rotulo: 'Pessoa sem vínculo profissional com a área da saúde',
      descricao: 'Cidadão em geral'
    }
  ];

  const PERFIS_REPLICA = {
    municipal: {
      titulo: 'Profissional da rede municipal',
      descricao: 'Unidades e serviços da SMS Florianópolis',
      icone: 'M2 8 12 3l10 5H2Zm2 12h16M6 10v7m4-7v7m4-7v7m4-7v7'
    },
    nao_municipal: {
      titulo: 'Profissional externo',
      descricao: 'Serviço privado, conveniado ou de outro ente',
      icone: 'M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Zm3-2v4m8-4v4m-4 3v6m-3-3h6'
    },
    nao_profissional: {
      titulo: 'Sem vínculo com serviço de saúde',
      descricao: 'Trabalhador, empresa ou cidadão',
      icone: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 21v-2a7 7 0 0 1 14 0v2'
    }
  };

  // Total de agravos selecionáveis da versão auditada do catálogo (P01). A interface usa o total calculado da lista;
  // este valor serve apenas à conferência de integridade registrada no console.
  const TOTAL_AUDITADO = 106;
  const grupoVisatId = '1-doencas-relacionadas-ao-trabalho';
  const escopoVisat = new URLSearchParams(window.location.search).get('escopo') === 'visat';

  const hojeIso = new Date().toISOString().slice(0, 10);

  const FORMULARIOS_INLINE = {
    '1-a-acidente-de-trabalho': {
      titulo: '1.a - Acidente de trabalho',
      montar: (caixa, voltar) => window.montarFormularioAcidente(caixa, voltar)
    },
    '1-b-acidente-de-trabalho-com-exposicao-a-material-biologico': {
      titulo: '1.b - Acidente de trabalho com exposição a material biológico',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-biologico-template',

        defaults: { tempoUnidade: 'Ano' }
      })
    },
    '1-c-cancer-relacionado-ao-trabalho': {
      titulo: '1.c - Câncer relacionado ao trabalho',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-cancer-template',

        defaults: {
          data: hojeIso,
          tempoOcupacaoUn: 'Ano',
          tempoExposicaoUn: 'Ano',
          tempoTabacoUn: 'Ano'
        }
      })
    },
    '1-d-dermatose-ocupacionais': {
      titulo: '1.d - Dermatoses ocupacionais',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-dermatose-template',

        defaults: { dataFinal: hojeIso, tempoOcupUnid: 'Ano', expUnid: 'Ano', afastUnid: 'Ano' }
      })
    },
    '1-e-disturbio-de-voz-relacionado-ao-trabalho': {
      titulo: '1.e - Distúrbio de voz relacionado ao trabalho',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-voz-template',

      })
    },
    '1-j-obito-por-acidente-de-trabalho': {
      titulo: '1.j - Óbito por acidente de trabalho',
      montar: (caixa, voltar) => window.montarFormularioAcidente(caixa, voltar, true)
    },
    '1-f-lesoes-por-esforcos-repetitivos-dort': {
      titulo: '1.f - Lesões por Esforços Repetitivos (LER) e Distúrbios Osteomusculares (DORT)',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-lerdort-template',

        defaults: { dataFinal: hojeIso, tempoOcupUnid: 'Ano', tempoExpUnid: 'Ano', tempoAfastUnid: 'Ano' }
      })
    },
    '1-g-perda-auditiva-relacionada-ao-trabalho': {
      titulo: '1.g - Perda Auditiva relacionada ao trabalho',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-pair-template',

        defaults: { dataFinal: hojeIso, tempoOcupUnid: 'Ano', tempoExpUnid: 'Ano', tempoAfastUnid: 'Ano' }
      })
    },
    '1-h-pneumoconioses-relacionadas-ao-trabalho': {
      titulo: '1.h - Pneumoconioses relacionadas ao trabalho',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-pneumo-template',

        defaults: { dataFinal: hojeIso, tempoOcupUnid: 'Ano', tempoExpUnid: 'Ano', tempoTabacoUnid: 'Ano' }
      })
    },
    '1-i-transtornos-mentais-relacionados-ao-trabalho': {
      titulo: '1.i - Transtornos mentais relacionados ao trabalho',
      montar: (caixa, voltar) => window.montarFormulario(caixa, voltar, {
        templateId: 'form-mental-template',

        defaults: { dataFinal: hojeIso, tempoOcupUnid: 'Ano', tabacoUnidade: 'Ano', agenteUnidade: 'Ano' }
      })
    }
  };

  const estado = {
    agravos: [],
    direcionamentos: {},
    agravoId: null,
    perfilId: null,
    termo: ''
  };
  let formularioAcidenteAberto = false;

  const $ = (seletor) => document.querySelector(seletor);

  const normalizar = (texto) =>
    String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const termosDeBuscaVisat = {
    '1.a': ['acidente laboral', 'acidente ocupacional', 'acidente de trajeto'],
    '1.b': ['exposição ocupacional a material biológico', 'acidente com material biológico', 'acidente com perfurocortante'],
    '1.c': ['câncer ocupacional'],
    '1.d': ['dermatose ocupacional', 'dermatoses ocupacionais', 'dermatite ocupacional'],
    '1.e': ['DVRT', 'distúrbio vocal ocupacional'],
    '1.f': ['LER', 'DORT', 'LER DORT', 'lesões por esforços repetitivos', 'distúrbios osteomusculares relacionados ao trabalho'],
    '1.g': ['PAIR', 'perda auditiva induzida por ruído', 'perda auditiva ocupacional'],
    '1.h': ['pneumoconiose ocupacional'],
    '1.i': ['TMRT', 'transtorno mental relacionado ao trabalho'],
    '1.j': ['acidente de trabalho fatal', 'morte por acidente de trabalho']
  };

  // Catálogo exclusivo da VISAT (?escopo=visat): numeração própria 1 a 10; o código da lista geral (1.a…) fica como referência.
  // Lista da VISAT (05/12/2026): ordem e nomes definidos pela equipe; a definição continua a do catálogo.
  const AGRAVOS_VISAT = [
    ['1-a-acidente-de-trabalho', 'Acidente de trabalho'],
    ['1-b-acidente-de-trabalho-com-exposicao-a-material-biologico', 'Acidente de trabalho com exposição a material biológico'],
    ['1-f-lesoes-por-esforcos-repetitivos-dort', 'LER/DORT – lesões e distúrbios osteomusculares'],
    ['1-g-perda-auditiva-relacionada-ao-trabalho', 'PAIR – perda auditiva induzida por ruído'],
    ['1-i-transtornos-mentais-relacionados-ao-trabalho', 'Transtorno mental relacionado ao trabalho'],
    ['1-d-dermatose-ocupacionais', 'Dermatose ocupacional'],
    ['1-h-pneumoconioses-relacionadas-ao-trabalho', 'Pneumoconiose'],
    ['1-c-cancer-relacionado-ao-trabalho', 'Câncer relacionado ao trabalho'],
    ['1-e-disturbio-de-voz-relacionado-ao-trabalho', 'Distúrbio de voz relacionado ao trabalho'],
    ['1-j-obito-por-acidente-de-trabalho', 'Óbito relacionado ao trabalho']
  ];
  const posicaoVisat = (id) => AGRAVOS_VISAT.findIndex(([chave]) => chave === id);

  function rotuloAgravo(agravo) {
    if (!agravo) return '';
    if (!escopoVisat) return agravo.nome;
    if (agravo.id === grupoVisatId) return agravo.nome.replace(/^\s*\d+\.\s*/, '');
    const posicao = posicaoVisat(agravo.id);
    if (posicao >= 0) return AGRAVOS_VISAT[posicao][1];
    const codigo = codigoDoAgravo(agravo.nome);
    if (agravo.grupoId !== grupoVisatId || !codigo || !codigo.includes('.')) return agravo.nome;
    const numero = codigo.charCodeAt(codigo.length - 1) - 96;
    return numero + '. ' + agravo.nome.replace(/^\s*\d+\.[a-z]\s*[-–—]?\s*/i, '');
  }

  function codigoDoAgravo(nome) {
    return normalizar(nome).match(/^(\d+(?:\.[a-z])?)(?=[.\s–—-]|$)/)?.[1];
  }

  function buscarAgravos(agravos, consulta) {
    const termo = normalizar(consulta);
    const selecionaveis = agravos.filter((agravo) => agravo.selecionavel !== false);
    if (!termo) return selecionaveis;

    const idExato = agravos.find((agravo) => agravo.id === termo);
    const partes = termo.match(/^(\d+)(?:[.\s-]*([a-z]))?\.?$/);
    if (idExato || partes) {
      let codigo = partes && (partes[2] ? partes[1] + '.' + partes[2] : partes[1]);
      // No catálogo da VISAT, "3" corresponde ao 3º agravo da lista (1.c na lista geral).
      const visatPorNumero = escopoVisat && partes && !partes[2] && AGRAVOS_VISAT[Number(partes[1]) - 1];
      const agravo = idExato || (visatPorNumero ? agravos.find((item) => item.id === visatPorNumero[0])
        : agravos.find((item) => codigoDoAgravo(item.nome) === codigo));
      if (!agravo) return [];
      return agravo.selecionavel === false ? agravo.subitens : [agravo];
    }

    return selecionaveis.filter((agravo) => {
      const sinonimos = termosDeBuscaVisat[codigoDoAgravo(agravo.nome)] || [];
      const nomeVisat = escopoVisat ? AGRAVOS_VISAT[posicaoVisat(agravo.id)]?.[1] : '';
      return [agravo.nome, nomeVisat || '', ...sinonimos].some((texto) => normalizar(texto).includes(termo));
    });
  }

  function numeroDoAgravo(texto) {
    const valor = String(texto || '').match(/(\d+)/);
    return valor ? Number(valor[1]) : Number.MAX_SAFE_INTEGER;
  }

  // Lista vazia => placeholders explícitos, nunca nomes inventados.
  function montarAgravos(dados) {
    if (Array.isArray(dados) && dados.length > 0) {
      const itens = [];

      dados.forEach((item) => {
        if (!item || !item.id) return;

        const subitens = Array.isArray(item.subitens)
          ? item.subitens.filter((sub) => sub && sub.id && sub.nome)
          : [];

        if (subitens.length > 0) {
          const grupo = {
            id: String(item.id),
            nome: String(item.nome || item.id),
            conceito: typeof item.conceito === 'string' ? item.conceito.trim() : '',
            tipo: 'grupo',
            selecionavel: false,
            subitens: subitens.map((sub) => ({
              id: String(sub.id),
              nome: String(sub.nome),
              conceito: typeof sub.conceito === 'string' ? sub.conceito.trim() : '',
              tipo: 'subitem',
              selecionavel: true,
              grupoId: String(item.id),
              grupoNome: String(item.nome || item.id)
            }))
          };
          itens.push(grupo, ...grupo.subitens);
          return;
        }

        if (item.nome) {
          itens.push({
            id: String(item.id),
            nome: String(item.nome),
            conceito: typeof item.conceito === 'string' ? item.conceito.trim() : '',
            tipo: 'item',
            selecionavel: true,
            placeholder: false
          });
        }
      });

      if (itens.length > 0) {
        return itens.sort((a, b) => {
          const numeroA = numeroDoAgravo(a.nome);
          const numeroB = numeroDoAgravo(b.nome);
          if (numeroA !== numeroB) return numeroA - numeroB;
          return String(a.nome).localeCompare(String(b.nome), 'pt-BR');
        });
      }
    }

    return [];
  }

  async function carregarJSON(caminho) {
    const local = document.getElementById(caminho);
    if (local) return JSON.parse(local.content.textContent);
    const resposta = await fetch(caminho, { credentials: 'same-origin' });
    if (!resposta.ok) throw new Error(`Falha ao carregar ${caminho}`);
    return resposta.json();
  }

  let tituloComConceito = null;
  let posicaoDoMouse = null;

  function ocultarConceito() {
    const balão = $('#conceito-agravo');
    balão.hidden = true;
    tituloComConceito?.removeAttribute('aria-describedby');
    tituloComConceito = null;
    posicaoDoMouse = null;
  }

  function posicionarConceito() {
    if (!tituloComConceito) return;

    const balão = $('#conceito-agravo');
    const margem = 12;
    const limiteLargura = window.innerWidth;
    const limiteAltura = window.innerHeight;
    const caixa = balão.getBoundingClientRect();
    let esquerda;
    let topo;

    if (posicaoDoMouse) {
      const espacamento = 12;
      esquerda = posicaoDoMouse.x + espacamento;
      if (esquerda + caixa.width > limiteLargura - margem) {
        esquerda = posicaoDoMouse.x - caixa.width - espacamento;
      }
      topo = posicaoDoMouse.y + espacamento;
      if (topo + caixa.height > limiteAltura - margem) {
        topo = posicaoDoMouse.y - caixa.height - espacamento;
      }
      esquerda = Math.max(margem, Math.min(esquerda, limiteLargura - caixa.width - margem));
      topo = Math.max(margem, Math.min(topo, limiteAltura - caixa.height - margem));
    } else {
      const titulo = tituloComConceito.getBoundingClientRect();
      esquerda = Math.max(margem, Math.min(
        titulo.left,
        limiteLargura - caixa.width - margem
      ));
      const abaixo = titulo.bottom + margem;
      const acima = titulo.top - caixa.height - margem;
      topo = abaixo + caixa.height <= limiteAltura - margem
        ? abaixo
        : Math.max(margem, acima);
    }

    balão.style.left = `${esquerda}px`;
    balão.style.top = `${topo}px`;
  }

  function mostrarConceito(titulo, evento) {
    const balão = $('#conceito-agravo');
    if (tituloComConceito && tituloComConceito !== titulo) {
      tituloComConceito.removeAttribute('aria-describedby');
    }
    tituloComConceito = titulo;
    posicaoDoMouse = evento && evento.pointerType === 'mouse'
      ? { x: evento.clientX, y: evento.clientY }
      : null;
    balão.textContent = titulo.dataset.conceito || 'Definição não disponível na lista enviada.';
    balão.hidden = false;
    titulo.setAttribute('aria-describedby', balão.id);
    posicionarConceito();
  }

  function configurarConceito(titulo, conceito) {
    titulo.dataset.conceito = conceito || '';
    titulo.addEventListener('pointerenter', (evento) => {
      if (evento.pointerType === 'mouse') mostrarConceito(titulo, evento);
    });
    titulo.addEventListener('pointerleave', (evento) => {
      if (evento.pointerType === 'mouse' && tituloComConceito === titulo) ocultarConceito();
    });
    titulo.addEventListener('focus', () => mostrarConceito(titulo));
    titulo.addEventListener('blur', ocultarConceito);
  }

  function adicionarOpcaoAgravo(item, botao, agravo) {
    item.appendChild(botao);
    if (!document.documentElement.hasAttribute('data-visat-visual') || !agravo.conceito) {
      configurarConceito(botao, agravo.conceito);
      return;
    }
    const definicao = document.createElement('details');
    definicao.className = 'definicao-agravo';
    definicao.append(criarLinha('summary', 'Definição'), criarLinha('p', agravo.conceito));
    item.appendChild(definicao);
  }

  function renderizarListaAgravos() {
    const encontrados = buscarAgravos(estado.agravos, estado.termo);
    const idsEncontrados = new Set(encontrados.map((agravo) => agravo.id));
    const lista = $('#lista-agravos');
    const status = $('#busca-status');
    ocultarConceito();
    lista.textContent = '';

    const grupos = estado.agravos.filter((a) => a.tipo === 'grupo')
      .sort((a, b) => numeroDoAgravo(a.nome) - numeroDoAgravo(b.nome));
    const itensSimples = estado.agravos.filter((a) => a.tipo === 'item' && idsEncontrados.has(a.id))
      .sort((a, b) => numeroDoAgravo(a.nome) - numeroDoAgravo(b.nome));

    const gruposVisiveis = grupos
      .map((grupo) => ({
        ...grupo,
        subitens: (grupo.subitens || [])
          .filter((sub) => idsEncontrados.has(sub.id))
          .sort((a, b) => (escopoVisat ? posicaoVisat(a.id) - posicaoVisat(b.id) : 0)
            || numeroDoAgravo(a.nome) - numeroDoAgravo(b.nome) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
      }))
      .filter((grupo) => grupo.subitens.length > 0);

    const totalExibidos = encontrados.length;

    if (totalExibidos === 0) {
      status.textContent = 'Nenhum resultado. Revise o termo digitado.';
      return;
    }

    const blocos = [];

    itensSimples.forEach((agravo) => {
      blocos.push({ tipo: 'item', agravo });
    });

    gruposVisiveis.forEach((grupo) => {
      blocos.push({ tipo: 'grupo', grupo });
    });

    blocos.sort((a, b) => {
      const numeroA = numeroDoAgravo(a.tipo === 'item' ? a.agravo.nome : a.grupo.nome);
      const numeroB = numeroDoAgravo(b.tipo === 'item' ? b.agravo.nome : b.grupo.nome);
      if (numeroA !== numeroB) return numeroA - numeroB;
      return String(a.tipo === 'item' ? a.agravo.nome : a.grupo.nome).localeCompare(
        String(b.tipo === 'item' ? b.agravo.nome : b.grupo.nome),
        'pt-BR'
      );
    });

    blocos.forEach((bloco) => {
      if (bloco.tipo === 'item') {
        const li = document.createElement('li');
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'item-agravo';
        botao.dataset.id = bloco.agravo.id;
        botao.textContent = rotuloAgravo(bloco.agravo);
        botao.setAttribute('aria-pressed', String(bloco.agravo.id === estado.agravoId));
        adicionarOpcaoAgravo(li, botao, bloco.agravo);
        lista.appendChild(li);
        return;
      }

      const liGrupo = document.createElement('li');
      liGrupo.className = 'grupo-agravo';

      const titulo = document.createElement('div');
      titulo.className = 'grupo-agravo-titulo';
      if (escopoVisat && bloco.grupo.id === grupoVisatId) titulo.hidden = true;
      titulo.textContent = rotuloAgravo(bloco.grupo);
      titulo.tabIndex = 0;
      configurarConceito(titulo, bloco.grupo.conceito);
      liGrupo.appendChild(titulo);

      const subLista = document.createElement('ul');
      subLista.className = 'sublista-agravos';

      bloco.grupo.subitens.forEach((subitem) => {
        const itemLi = document.createElement('li');
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'item-agravo item-subitem';
        botao.dataset.id = subitem.id;
        botao.textContent = rotuloAgravo(subitem);
        botao.setAttribute('aria-pressed', String(subitem.id === estado.agravoId));
        adicionarOpcaoAgravo(itemLi, botao, subitem);
        subLista.appendChild(itemLi);
      });

      liGrupo.appendChild(subLista);
      lista.appendChild(liGrupo);
    });

    if (escopoVisat) {
      const fontes = document.createElement('li');
      fontes.className = 'fontes-agravos';
      fontes.textContent = 'Fontes: Lista Nacional de Notificação Compulsória vigente (Ministério da Saúde); '
        + 'Lista de Doenças Relacionadas ao Trabalho – LDRT (Portaria GM/MS nº 5.674/2024); fichas de notificação do SINAN.';
      lista.appendChild(fontes);
    }

    const totalSelecionavel = estado.agravos.filter((a) => a.selecionavel !== false).length;
    const descricao = totalExibidos === 1 ? 'agravo exibido' : 'agravos exibidos';
    status.textContent = `${totalExibidos} ${descricao} de ${totalSelecionavel}.`;
  }

  function renderizarPerfis() {
    const container = $('#perfis');
    const replica = document.documentElement.hasAttribute('data-visat-visual');
    if (replica) {
      $('#h-perfil').textContent = 'Quem está notificando?';
      container.parentElement.setAttribute('aria-labelledby', 'h-perfil');
    }
    PERFIS.forEach((perfil) => {
      const visual = replica ? PERFIS_REPLICA[perfil.id] : null;
      const rotulo = document.createElement('label');
      rotulo.className = 'opcao';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'perfil';
      radio.value = perfil.id;
      radio.id = `perfil-${perfil.id}`;
      const texto = document.createElement('span');
      texto.className = 'opcao-texto';
      const titulo = document.createElement('strong');
      titulo.className = 'opcao-titulo';
      titulo.textContent = visual?.titulo ?? perfil.rotulo;
      const descricao = document.createElement('small');
      descricao.className = 'opcao-descricao';
      descricao.textContent = visual?.descricao ?? perfil.descricao;
      rotulo.setAttribute('for', radio.id);
      rotulo.appendChild(radio);
      texto.appendChild(titulo);
      texto.appendChild(descricao);
      rotulo.appendChild(texto);
      if (visual) {
        const namespace = 'http://www.w3.org/2000/svg';
        const icone = document.createElementNS(namespace, 'svg');
        icone.classList.add('opcao-icone');
        icone.setAttribute('viewBox', '0 0 24 24');
        icone.setAttribute('aria-hidden', 'true');
        const desenho = document.createElementNS(namespace, 'path');
        desenho.setAttribute('d', visual.icone);
        icone.append(desenho);
        const indicador = document.createElement('span');
        indicador.className = 'opcao-indicador';
        indicador.setAttribute('aria-hidden', 'true');
        rotulo.append(icone, indicador);
      }
      container.appendChild(rotulo);
    });
  }

  function criarLinha(tag, texto, classe) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    el.textContent = texto;
    return el;
  }

  function criarCampoResultado(rotulo, valor) {
    const campo = document.createElement('div');
    campo.className = 'resultado-campo';
    campo.appendChild(criarLinha('span', rotulo, 'resultado-rotulo'));
    campo.appendChild(criarLinha('strong', valor, 'resultado-valor'));
    return campo;
  }

  function criarAvisoHospitalar(replica) {
    const hospitais = [
      ['Hospital Florianópolis', '(48) 3380-8700'],
      ['Hospital Governador Celso Ramos', '(48) 3664-3600'],
      ['Hospital Infantil Joana de Gusmão', '(48) 3664-3200'],
      ['Hospital Nereu Ramos', '(48) 3665-9401'],
      ['Hospital Universitário', '(48) 3721-2067']
    ];
    if (!replica) {
      const linhas = hospitais.map(([nome, telefone]) => nome + ' – ' + telefone);
      return criarLinha('p', ['Se você estiver em Hospital com Núcleo de Vigilância Hospitalar, comunique-o imediatamente:', ...linhas].join('\n'), 'resultado-painel-texto');
    }
    const aviso = document.createElement('div');
    aviso.className = 'resultado-hospitais';
    const texto = document.createElement('p');
    texto.append(criarLinha('strong', 'Atendimento em hospital com Núcleo de Vigilância Hospitalar:'),
      ' o núcleo deve ser comunicado imediatamente.');
    const lista = document.createElement('ul');
    for (const [nome, telefone] of hospitais) {
      const item = document.createElement('li');
      const contato = criarLinha('a', telefone);
      contato.href = 'tel:+55' + telefone.replace(/\D/g, '');
      contato.setAttribute('aria-label', 'Ligar para ' + nome + ', ' + telefone);
      item.append(criarLinha('span', nome), contato);
      lista.append(item);
    }
    aviso.append(texto, lista);
    return aviso;
  }

  function renderizarResultado() {
    const caixa = $('#resultado');
    caixa.textContent = '';

    const agravo = estado.agravos.find((a) => a.id === estado.agravoId);
    const perfil = PERFIS.find((p) => p.id === estado.perfilId);

    const formularioInline = agravo && FORMULARIOS_INLINE[agravo.id];
    if (perfil && perfil.id === 'nao_municipal' && formularioInline && formularioAcidenteAberto) {
      document.body.classList.add('modo-formulario-acidente');
      formularioInline.montar(caixa, () => {
        formularioAcidenteAberto = false;
        document.body.classList.remove('modo-formulario-acidente');
        renderizarResultado();
        const botoesAgravos = $('#lista-agravos').querySelectorAll('button[data-id]');
        const botaoSelecionado = Array.from(botoesAgravos).find((botao) => botao.dataset.id === estado.agravoId);
        if (botaoSelecionado) botaoSelecionado.focus();
      });
      return;
    }

    document.body.classList.remove('modo-formulario-acidente');

    const contexto = document.createElement('div');
    contexto.className = 'resultado-contexto';
    contexto.appendChild(criarCampoResultado('Agravo', agravo ? rotuloAgravo(agravo) : 'Selecione um agravo'));
    contexto.appendChild(criarCampoResultado('Perfil', perfil ? perfil.rotulo : 'Selecione um perfil'));
    caixa.appendChild(contexto);

    const conteudo = document.createElement('div');
    conteudo.className = 'resultado-conteudo';
    caixa.appendChild(conteudo);

    if (!agravo) {
      conteudo.appendChild(criarLinha('p', 'Selecione um agravo para ver o direcionamento.', 'resultado-mensagem'));
      return;
    }

    if (!perfil) {
      conteudo.appendChild(criarLinha('p', 'Selecione um perfil para ver o direcionamento.', 'resultado-mensagem'));
      return;
    }

    if (perfil && perfil.id === 'municipal') {
      const painel = document.createElement('section');
      painel.className = 'resultado-contato resultado-celk';
      painel.setAttribute('aria-labelledby', 'resultado-celk-titulo');
      painel.appendChild(criarLinha('p', 'Acesse o sistema de registro de agravos', 'resultado-contato-rotulo'));
      const tituloCelk = criarLinha('h3', 'Celk Saúde', 'resultado-contato-titulo');
      tituloCelk.id = 'resultado-celk-titulo';
      painel.appendChild(tituloCelk);

      const linkCelk = document.createElement('a');
      linkCelk.className = 'botao-celk';
      linkCelk.href = 'https://florianopolis.celk.com.br/vigilancia/registroagravo/cadastroRegistroAgravo';
      linkCelk.target = '_blank';
      linkCelk.rel = 'noopener noreferrer';
      linkCelk.appendChild(document.createTextNode('Acessar Celk Saúde'));
      const iconeCelk = criarLinha('span', '↗', 'botao-celk-icone');
      iconeCelk.setAttribute('aria-hidden', 'true');
      linkCelk.appendChild(iconeCelk);
      if (agravo.id === '1-b-acidente-de-trabalho-com-exposicao-a-material-biologico') {
        painel.appendChild(criarLinha('p', 'No CELK, o cadastro não tem campos de ocupação e empresa. Escreva no campo Observação: ocupação, nome da empresa e CNPJ. Esses dados são necessários para o SINAN e o PQA-VS.', 'resultado-mensagem'));
      }
      painel.appendChild(linkCelk);
      conteudo.appendChild(painel);
      return;
    }

    const item1 = /^1(?:-|$)/.test(agravo.grupoId || agravo.id);
    if (perfil.id === 'nao_profissional') {
      const contato = document.createElement('section');
      contato.className = 'resultado-contato';
      contato.setAttribute('aria-labelledby', 'resultado-cievs-titulo');
      contato.appendChild(criarLinha('p', 'Entre em contato com o', 'resultado-contato-rotulo'));
      const tituloContato = criarLinha('h3', 'CIEVS Florianópolis', 'resultado-contato-titulo');
      tituloContato.id = 'resultado-cievs-titulo';
      contato.appendChild(tituloContato);

      const acoes = document.createElement('div');
      acoes.className = 'resultado-contato-acoes';
      const telefone = document.createElement('a');
      telefone.className = 'resultado-telefone';
      telefone.href = 'tel:+5548933009983';
      telefone.textContent = '+55 (48) 93300-9983';
      telefone.setAttribute('aria-label', 'Ligar para CIEVS Florianópolis no número +55 (48) 93300-9983');
      acoes.appendChild(telefone);

      const ligar = document.createElement('a');
      ligar.className = 'botao-ligar';
      ligar.href = 'tel:+5548933009983';
      ligar.appendChild(criarLinha('span', '☎', 'botao-ligar-icone'));
      ligar.appendChild(document.createTextNode('Ligar agora'));
      acoes.appendChild(ligar);
      contato.appendChild(acoes);

      const copiar = document.createElement('button');
      copiar.className = 'botao-copiar';
      copiar.type = 'button';
      copiar.dataset.copiarTelefone = '+5548933009983';
      copiar.textContent = 'Copiar número';
      contato.appendChild(copiar);
      contato.appendChild(criarLinha('p', '', 'resultado-status-copia'));
      conteudo.appendChild(contato);
      return;
    }

    if (perfil.id === 'nao_municipal' && agravo.grupoId === grupoVisatId) {
      const painel = document.createElement('section');
      painel.className = 'resultado-painel';
      const replica = document.documentElement.hasAttribute('data-visat-visual');
      const envioReplica = document.documentElement.dataset.envioProtocolo === 'replica';
      if (!replica) painel.appendChild(criarLinha('p', `Direcionamento para ${rotuloAgravo(agravo)}`, 'resultado-painel-titulo'));
      const instrucao = criarLinha('p', '', 'resultado-painel-texto');
      if (replica || envioReplica) {
        instrucao.textContent = 'Ao concluir, revise os dados e confirme o envio para receber o protocolo.';
      } else if (window.VisatProtocolo) {
        instrucao.textContent = 'Preencha a ficha com dados fictícios. Ao concluir, revise os dados e confirme o envio para receber o protocolo.';
      } else {
        const email = criarLinha('a', 'saudetrab.sms.pmf@floripa.sc.gov.br');
        email.href = 'mailto:saudetrab.sms.pmf@floripa.sc.gov.br';
        instrucao.append('Para registrar a notificação, preencha o formulário abaixo. Ao concluir, baixe o arquivo em PDF e encaminhe-o para o e-mail ', email, '.');
      }
      painel.appendChild(instrucao);
      if (formularioInline) {
        const botaoFormulario = document.createElement('button');
        botaoFormulario.type = 'button';
        botaoFormulario.className = 'botao-celk';
        botaoFormulario.dataset.formAcidente = 'abrir';
        botaoFormulario.textContent = 'Abrir formulário';
        painel.appendChild(botaoFormulario);
        painel.appendChild(criarAvisoHospitalar(replica));
      }
      conteudo.appendChild(painel);
      return;
    }

    if (perfil.id === 'nao_municipal' && !item1) {
      const painel = document.createElement('section');
      painel.className = 'resultado-contato resultado-vigilancia';
      painel.setAttribute('aria-labelledby', 'resultado-vigilancia-titulo');
      painel.appendChild(criarLinha('p', 'Acesse o site da', 'resultado-contato-rotulo'));
      const tituloVigilancia = criarLinha(
        'h3',
        'Vigilância Epidemiológica',
        'resultado-contato-titulo'
      );
      tituloVigilancia.id = 'resultado-vigilancia-titulo';
      painel.appendChild(tituloVigilancia);

      const linkVigilancia = document.createElement('a');
      linkVigilancia.className = 'botao-celk';
      linkVigilancia.href = 'https://sites.google.com/view/gerve/notifica%C3%A7%C3%A3o-compuls%C3%B3ria';
      linkVigilancia.target = '_blank';
      linkVigilancia.rel = 'noopener noreferrer';
      linkVigilancia.appendChild(document.createTextNode('Acessar Vigilância Epidemiológica'));
      const iconeVigilancia = criarLinha('span', '↗', 'botao-celk-icone');
      iconeVigilancia.setAttribute('aria-hidden', 'true');
      linkVigilancia.appendChild(iconeVigilancia);
      painel.appendChild(linkVigilancia);
      conteudo.appendChild(painel);
      return;
    }

    const dados = estado.direcionamentos[agravo.id] && estado.direcionamentos[agravo.id][perfil.id];
    const valido = dados && typeof dados.texto === 'string' && dados.texto.trim() !== '';

    if (!valido) {
      conteudo.appendChild(criarLinha('p', 'Não há direcionamento oficial confirmado para esta combinação.', 'resultado-mensagem'));
      return;
    }

    const painel = document.createElement('section');
    painel.className = 'resultado-painel';
    painel.appendChild(criarLinha('p', dados.titulo || 'Direcionamento', 'resultado-painel-titulo'));
    painel.appendChild(criarLinha('p', dados.texto, 'resultado-painel-texto'));
    if (dados.orgao) painel.appendChild(criarLinha('p', `Órgão: ${dados.orgao}`, 'resultado-painel-orgao'));
    // Somente links https são aceitos.
    if (typeof dados.link === 'string' && /^https:\/\//.test(dados.link)) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = dados.link;
      a.rel = 'noopener noreferrer';
      a.textContent = 'Acessar a referência oficial';
      p.appendChild(a);
      painel.appendChild(p);
    }
    conteudo.appendChild(painel);
  }

  function configurarEventos() {
    window.addEventListener('resize', posicionarConceito);
    window.addEventListener('scroll', posicionarConceito, true);

    $('#resultado').addEventListener('click', async (evento) => {
      const botaoFormulario = evento.target.closest('button[data-form-acidente]');
      if (botaoFormulario) {
        carregarFormulariosInline(estado.agravoId)
          .then(() => {
            formularioAcidenteAberto = true;
            renderizarResultado();
          })
          .catch(() => {
            $('#resultado .resultado-conteudo').textContent = '';
            const aviso = document.createElement('p');
            aviso.className = 'resultado-mensagem';
            aviso.textContent = 'Não foi possível abrir o formulário. Atualize a página e tente novamente.';
            $('#resultado').appendChild(aviso);
          });
        return;
      }

      const botao = evento.target.closest('button[data-copiar-telefone]');
      if (!botao) return;

      const status = $('#resultado .resultado-status-copia');
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          status.textContent = 'A cópia automática não está disponível neste navegador. Selecione o número para copiá-lo.';
          return;
        }
        await navigator.clipboard.writeText(botao.dataset.copiarTelefone);
        status.textContent = 'Número copiado.';
      } catch (erro) {
        status.textContent = 'Não foi possível copiar o número. Selecione o telefone e copie manualmente.';
      }
    });

    $('#busca').addEventListener('input', (evento) => {
      estado.termo = evento.target.value;
      renderizarListaAgravos();
    });

    $('#lista-agravos').addEventListener('click', (evento) => {
      const botao = evento.target.closest('button[data-id]');
      if (!botao) return;
      estado.agravoId = botao.dataset.id;
      formularioAcidenteAberto = false;
      renderizarListaAgravos();
      renderizarResultado();
    });

    $('#perfis').addEventListener('change', (evento) => {
      if (evento.target.name === 'perfil') {
        estado.perfilId = evento.target.value;
        formularioAcidenteAberto = false;
        renderizarResultado();
      }
    });
  }

  let formulariosExtraProntos = null;

  function carregarFormulariosInline(idFicha) {
    // Acidente, óbito e voz usam modelos que já estão na página-fonte.
    if (/^1-(a|e|j)-/.test(idFicha)) return Promise.resolve();
    if (document.getElementById('form-dermatose-template') && document.getElementById('form-mental-template')) {
      return Promise.resolve();
    }
    if (!formulariosExtraProntos) {
      formulariosExtraProntos = fetch('formularios-inline-teste.html', { credentials: 'same-origin' })
        .then((resposta) => {
          if (!resposta.ok) throw new Error('Falha ao carregar os formulários.');
          return resposta.text();
        })
        .then((html) => {
          const suporte = document.createElement('div');
          suporte.innerHTML = html;
          document.body.append(suporte);
        })
        .catch((erro) => {
          formulariosExtraProntos = null;
          throw erro;
        });
    }
    return formulariosExtraProntos;
  }

  document.addEventListener('click', evento => {
    if (evento.defaultPrevented || evento.button || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    const link = evento.composedPath().find(el => el.matches?.('a[href]'));
    if (!link || link.target === '_blank' || !link.closest('.nv-topo') && !evento.composedPath().some(el => el.matches?.('[data-visat-moldura="rodape"]'))) return;
    const ficha = document.querySelector('#resultado .acidente-inline');
    if (!ficha) return;
    const sair = () => {
      if (link.target === '_top') window.open(link.href, '_top');
      else window.location.assign(link.href);
    };
    const consultar = new CustomEvent('visat:antes-de-sair', {cancelable: true, detail: sair});
    if (!ficha.dispatchEvent(consultar)) evento.preventDefault();
  }, true);

  async function iniciar() {
    renderizarPerfis();
    configurarEventos();
    try {
      const fichaPedida = new URLSearchParams(window.location.search).get('ficha');
      const idFicha = Object.keys(FORMULARIOS_INLINE).find(id =>
        fichaPedida === id || fichaPedida === '1' + id.split('-')[1]);
      const [agravos, direcionamentos] = await Promise.all([
        carregarJSON('data/agravos.json'),
        carregarJSON('data/direcionamentos.json'),
        idFicha && carregarFormulariosInline(idFicha)
      ]);
      const catalogo = montarAgravos(agravos);
      estado.agravos = escopoVisat
        ? catalogo.filter((agravo) => agravo.id === grupoVisatId || agravo.grupoId === grupoVisatId)
        : catalogo;
      const notaFluxoVe = $('#nota-fluxo-ve');
      // Lista "Fichas do Sinan" retirada desta página (05/12/2026); o lugar dela será definido depois.
      if (notaFluxoVe) notaFluxoVe.hidden = true;
      estado.direcionamentos = direcionamentos && typeof direcionamentos === 'object' ? direcionamentos : {};
      // Ficha em página própria do Google Sites (rolagem única): ?ficha=1a abre direto o formulário,
      // sem a consulta e sem rolagem dentro do quadro (o quadro do Sites tem a altura da ficha).
      if (idFicha && estado.agravos.some((a) => a.id === idFicha)) {
        document.documentElement.classList.add('visat-pagina-ficha');
        estado.agravoId = idFicha;
        estado.perfilId = 'nao_municipal';
        const radio = document.getElementById('perfil-nao_municipal');
        if (radio) radio.checked = true;
        formularioAcidenteAberto = true;
      }
      renderizarListaAgravos();
      renderizarResultado();
      const totalSelecionavel = catalogo.filter((a) => a.selecionavel !== false).length;
      if (totalSelecionavel !== TOTAL_AUDITADO) {
        console.warn(`[VISAT] Catálogo: ${totalSelecionavel} agravos selecionáveis; a versão auditada tem ${TOTAL_AUDITADO}.`);
      }
    } catch (erro) {
      $('#busca-status').textContent = 'Não foi possível carregar os dados. Tente novamente mais tarde.';
    }
  }

  // O rodapé começa logo abaixo da consulta vazia. Observe sua posição somente
  // depois de montar a ficha para a foto não disputar a conexão com a abertura.
  function observarImagemRodape() {
    const moldura = document.querySelector('[data-visat-moldura="rodape"]');
    const imagem = moldura?.shadowRoot?.querySelector('[data-imagem-rodape]');
    if (!imagem) return;
    function carregar() { imagem.src = imagem.dataset.imagemRodape; }
    if (!window.IntersectionObserver) { carregar(); return; }
    const observador = new IntersectionObserver(entradas => {
      if (entradas.some(entrada => entrada.isIntersecting)) {
        carregar();
        observador.disconnect();
      }
    }, { rootMargin: '100px' });
    observador.observe(moldura);
  }

  iniciar().finally(observarImagemRodape);

  // Tela de consulta: a lista de agravos cresce até o rodapé ocupar o fim do quadro,
  // sem deixar espaço vazio (ex.: quadro alto no Google Sites). Refeito quando o conteúdo muda.
  (function encherAlturaDaConsulta() {
    const lista = document.getElementById('lista-agravos');
    const rodape = document.querySelector('footer.rodape');
    if (!lista || !rodape || !window.ResizeObserver) return;
    const BASE = parseFloat(getComputedStyle(lista).maxHeight) || 340;
    if (!document.documentElement.classList.contains('visat-em-quadro')) return;
    const cartao = document.querySelector('#principal > section[aria-labelledby="h-resultado"]');
    let ajustando = false;
    function ajustar() {
      if (ajustando) return;
      ajustando = true;
      requestAnimationFrame(() => {
        if (document.body.classList.contains('modo-formulario-acidente')) { ajustando = false; return; }
        lista.style.maxHeight = '';
        if (cartao) cartao.style.minHeight = '';
        const fimRodape = () => rodape.getBoundingClientRect().bottom + (window.scrollY || 0);
        let folga = Math.floor(window.innerHeight - fimRodape());
        // Conteúdo maior que o quadro: a lista de agravos encolhe (até um mínimo) para nada ficar cortado
        // e não haver rolagem da página dentro do quadro; só a página do Sites rola.
        if (folga < 0) {
          const MINIMO = 200;
          const atual = Math.min(BASE, lista.scrollHeight + 2);
          lista.style.maxHeight = Math.max(MINIMO, atual + folga) + 'px';
        }
        if (folga > 0) {
          // Primeiro a lista mostra mais agravos; o que ainda sobrar estende o cartão do direcionamento.
          const extraLista = Math.max(0, Math.min(folga, lista.scrollHeight + 2 - BASE));
          if (extraLista) lista.style.maxHeight = (BASE + extraLista) + 'px';
          folga = Math.floor(window.innerHeight - fimRodape());
          if (folga > 0 && cartao) cartao.style.minHeight = (cartao.getBoundingClientRect().height + folga) + 'px';
        }
        requestAnimationFrame(() => { ajustando = false; });
      });
    }
    const observador = new ResizeObserver(ajustar);
    const principal = document.getElementById('principal');
    if (principal) [...principal.children].filter(el => !el.contains(lista) && el !== cartao).forEach(el => observador.observe(el));
    if (cartao) [...cartao.children].forEach(el => observador.observe(el));
    window.addEventListener('resize', ajustar);
    window.addEventListener('load', ajustar);
    new MutationObserver(ajustar).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    ajustar();
  })();
})();
