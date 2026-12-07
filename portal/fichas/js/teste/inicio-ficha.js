(() => {
  function rotular() {
    for (const linha of document.querySelectorAll(".acidente-inline .unit-row")) {
      const campo = linha.querySelector("input");
      const unidade = linha.querySelector("select");
      const titulo = linha.dataset.summary || linha.parentElement.querySelector(".field-label")?.textContent.trim();
      if (!campo || !unidade || !titulo) continue;
      if (!campo.labels?.length && !campo.hasAttribute("aria-label")) campo.setAttribute("aria-label", titulo);
      if (!unidade.labels?.length && !unidade.hasAttribute("aria-label")) unidade.setAttribute("aria-label", "Unidade de " + titulo.toLocaleLowerCase("pt-BR"));
    }
  }
  let pendente = false;
  new MutationObserver(() => {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => { pendente = false; rotular(); });
  }).observe(document.body, {childList: true, subtree: true});
  rotular();
})();

;
/* Ficha institucional anexada ao protocolo da réplica. */
(() => {
  'use strict';

  // Ordem e rótulos da ficha aprovada. Campos próprios dos outros agravos também são incluídos.
  const modelos = {
    "Dados da notificação": [
      ["Data notificação", "Data da notificação"],
      ["Data acidente", "Data do acidente"],
      ["Tipo notificação", "Tipo de notificação"],
      ["Agravo / doença", "Agravo ou doença"],
      ["CID-10 agravo", "CID-10 do agravo"],
      ["Código unidade (CNES)", "CNES da unidade notificadora"],
      ["Unidade ou fonte notificadora"],
      ["Município / UF notificação", "Município de notificação"],
      ["UF notificação", "UF de notificação"],
      ["Código IBGE", "Código IBGE do município de notificação"],
      ["CID lesão (S00–T98)", "CID-10 da lesão (S00–T98)"],
    ],
    "Pessoa notificada": [
      ["Nome completo"],
      ["CPF"],
      ["Data nascimento", "Data de nascimento"],
      ["Idade atual"],
      ["Sexo"],
      ["Gestante"],
      ["Raça/Cor", "Raça/cor"],
      ["Escolaridade"],
      ["Nome da mãe"],
    ],
    "Residência": [
      ["País residência", "País de residência"],
      ["Município / UF residência", "Município de residência"],
      ["UF residência", "UF de residência"],
      ["Código IBGE", "Código IBGE do município de residência"],
      ["Logradouro"],
      ["Número"],
      ["Complemento"],
      ["Bairro"],
      ["CEP"],
      ["Zona"],
      ["(DDD) Telefone", "Telefone com DDD"],
    ],
    "Trabalho da pessoa notificada": [
      ["Ocupação (CBO)"],
      ["Ocupação anterior (CBO)"],
      ["Situação mercado de trabalho", "Situação no mercado de trabalho"],
      ["Tempo na ocupação"],
      ["Trabalha por aplicativo?"],
      ["Local de atuação (unidade, setor ou órgão)"],
    ],
    "Circunstâncias do acidente": [
      ["Tipo acidente", "Tipo de acidente"],
      ["Hora acidente", "Hora do acidente"],
      ["Município / UF ocorrência", "Município de ocorrência"],
      ["UF ocorrência", "UF de ocorrência"],
      ["Código IBGE ocorrência", "Código IBGE do município de ocorrência"],
      ["Local ocorrência", "Local de ocorrência"],
      ["Forma", "Forma de ocorrência"],
      ["Detalhe de como ocorreu", "Como ocorreu o acidente"],
      ["Na hora do acidente, a pessoa era", "Condição da pessoa no momento do acidente"],
      ["Outros trabalhadores atingidos?", "Outros trabalhadores atingidos?"],
      ["CID-10 da causa"],
    ],
    "Atendimento, lesão e evolução": [
      ["Atendimento médico?", "Houve atendimento médico?"],
      ["Data atendimento médico", "Data do atendimento médico"],
      ["Estabelecimento atendimento", "Estabelecimento de atendimento"],
      ["Código CNES estabelecimento", "CNES do estabelecimento"],
      ["Município / UF atendimento", "Município de atendimento"],
      ["UF atendimento", "UF de atendimento"],
      ["Código IBGE atendimento", "Código IBGE do município de atendimento"],
      ["Parte do corpo atingida"],
      ["Regime tratamento", "Regime de tratamento"],
      ["Evolução"],
      ["CAT emitida?"],
    ],
    "Informações complementares": [
      ["Descrição sumária do acidente e observações", "Descrição do acidente e observações"],
    ],
    "Empresa ou empregador": [
      ["Empresa ou empregador", "Nome da empresa ou do empregador"],
      ["CNPJ ou CPF empregador", "CNPJ ou CPF do empregador"],
      ["Atividade econômica (CNAE)"],
      ["Empregador terceirizado?"],
      ["Endereço empresa", "Endereço da empresa"],
      ["Número"],
      ["Bairro empresa", "Bairro"],
      ["CEP da empresa"],
      ["Município / UF empresa", "Município da empresa"],
      ["UF empresa", "UF da empresa"],
      ["Código IBGE empresa", "Código IBGE do município da empresa"],
    ],
  };

  const nomesSecoes = {
    'Dados gerais': 'Dados da notificação', 'Dados de residência': 'Residência',
    'O acidente': 'Circunstâncias do acidente',
    'Informações complementares e observações': 'Informações complementares',
    'Dados da empresa contratante': 'Empresa ou empregador'
  };
  const titulosLegiveis = new Map();
  const posicoes = new Map();
  for (const [secao, campos] of Object.entries(modelos)) {
    posicoes.set(secao, new Map(campos.map(([campo], indice) => [campo, indice])));
    for (const [campo, rotulo] of campos) {
      if (campo !== 'Código IBGE') titulosLegiveis.set(campo, rotulo || campo);
    }
  }
  const nomeEmpresa = 'Empresa ou empregador';
  const trabalho = 'Trabalho da pessoa notificada';
  const atendimento = 'Atendimento, lesão e evolução';
  const ordemEmpresaExtensa = ['Empresa ou empregador','CNPJ ou CPF empregador','Empregador terceirizado?',
    'Atividade econômica (CNAE)','CEP da empresa','Endereço empresa','Número','Bairro empresa',
    'Município / UF empresa','UF empresa','Código IBGE empresa'];

  function lerSecoes(area, tipo) {
    const secoes = new Map();
    const acidente = ['Acidente de trabalho', 'Óbito por acidente de trabalho'].includes(tipo);
    const curtos = typeof VISAT_ROTULOS === 'object' ? VISAT_ROTULOS : {};
    const extensos = new Map(Object.entries(curtos).map(([longo, curto]) => [curto, longo]));
    for (const bloco of area.querySelectorAll('.pf-block')) {
      const original = bloco.querySelector('h3').textContent.trim();
      for (const campo of bloco.querySelectorAll('.pf-field')) {
        const nome = campo.querySelector('h4').textContent.trim();
        const valor = campo.querySelector('.pf-answer').textContent.trim();
        if (!valor) continue;
        let chave = curtos[nome] || nome;
        if (/^(nome da )?empresa ou (do )?empregador( \(nome\))?$/i.test(nome)) chave = nomeEmpresa;
        let secao = nomesSecoes[original] || original;
        if (original === 'Trabalho e empregador') {
          const grupo = campo.dataset.grupo;
          const daEmpresa = /empresa|empregador/i.test(grupo || '') || posicoes.get(nomeEmpresa).has(chave);
          secao = daEmpresa ? nomeEmpresa : trabalho;
        }
        if (acidente && (original === 'A lesão' || original === 'Fechamento' ||
            (original === 'O acidente' && posicoes.get(atendimento).has(chave)))) secao = atendimento;
        let rotulo = titulosLegiveis.get(chave) || extensos.get(chave) || nome;
        if (chave === 'Código IBGE') {
          if (secao === 'Residência') rotulo = 'Código IBGE do município de residência';
          if (secao === 'Dados da notificação') rotulo = 'Código IBGE do município de notificação';
        }
        if (!secoes.has(secao)) secoes.set(secao, []);
        secoes.get(secao).push({ id: campo.dataset.chave, chave, rotulo, valor, longo: campo.dataset.narrativa === 'true' });
      }
    }
    // A seção de atendimento pode começar dentro da tela do acidente.
    if (acidente && secoes.has(atendimento)) {
      const dados = secoes.get(atendimento);
      const finais = secoes.get('Informações complementares');
      secoes.delete(atendimento);
      secoes.delete('Informações complementares');
      secoes.set(atendimento, dados);
      if (finais) secoes.set('Informações complementares', finais);
    }
    return secoes;
  }

  // As fontes são locais e só são carregadas ao abrir a revisão da ficha.
  let fontes;
  function carregarFontes() {
    if (!fontes) {
      fontes = Promise.all(['Regular','Bold'].map(async peso => {
        const resposta = await fetch('assets/fontes/OpenSans-' + peso + '.ttf', {credentials:'omit'});
        if (!resposta.ok) throw Error('Fonte do PDF indisponível');
        return resposta.arrayBuffer();
      })).catch(erro => { fontes = null; throw erro; });
    }
    return fontes;
  }

  function quebrar(texto, fonte, tamanho, limite) {
    const linhas = [];
    const cabe = trecho => fonte.widthOfTextAtSize(trecho, tamanho) <= limite;
    for (const paragrafo of texto.replace(/\r\n?/g, '\n').split('\n')) {
      let linha = '';
      for (const palavra of paragrafo.trim().split(/\s+/)) {
        const proposta = linha ? linha + ' ' + palavra : palavra;
        if (cabe(proposta)) { linha = proposta; continue; }
        if (linha) linhas.push(linha);
        linha = '';
        if (cabe(palavra)) { linha = palavra; continue; }
        for (const letra of palavra) {
          if (linha && !cabe(linha + letra)) { linhas.push(linha); linha = ''; }
          linha += letra;
        }
      }
      linhas.push(linha);
    }
    return linhas;
  }

  async function gerar(area, tipo, cid) {
    if (!window.PDFLib || !window.fontkit) await window.visatCarregarBibliotecasPdf(true);
    const { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, translate, drawObject } = window.PDFLib;
    const pdf = await PDFDocument.create({updateMetadata:false});
    pdf.registerFontkit(window.fontkit);
    const [regular, bold] = await carregarFontes();
    const opcoes = {subset:true, features:{liga:false, clig:false}};
    const normal = await pdf.embedFont(regular, opcoes);
    const negrito = await pdf.embedFont(bold, opcoes);
    const titulo = 'NOTIFICAÇÃO INDIVIDUAL – ' + tipo + ' (CID-10 ' + cid + ')';
    pdf.setTitle(titulo);
    pdf.setAuthor('VISAT/SMS Florianópolis');
    const largura = 595.28, altura = 841.89, margem = 33, vao = 16;
    const folha = largura - 2*margem, coluna = (folha-vao)/2;
    const azul = rgb(21/255,47/255,70/255), tinta = rgb(.145,.204,.247), cinza = rgb(.25,.33,.41);
    const fundo = rgb(.918,.941,.953), laranja = rgb(.70,.36,.14), branco = rgb(1,1,1);
    const espaco = 4.3, passoRotulo = 11.8, passoValor = 12, limiteRodape = 47;
    const data = area.querySelector('#pfDataImpressao')?.textContent.trim() || '';
    const nomesAgravo = {
      'LER/DORT':'Lesões por esforços repetitivos (LER) e distúrbios osteomusculares relacionados ao trabalho (DORT)',
      'PAIR — Perda auditiva induzida por ruído':'Perda auditiva relacionada ao trabalho (PAIR)',
      'Pneumoconioses':'Pneumoconioses relacionadas ao trabalho'
    };
    const linhasTitulo = quebrar(((nomesAgravo[tipo] || tipo)+' (CID-10 '+cid+')').toUpperCase(),negrito,13,folha);
    // Um único objeto PDF, desenhado em todas as páginas. O servidor preenche os
    // 20 bytes reservados antes de calcular o hash do anexo e enviá-lo à equipe.
    const fonteNumero = await pdf.embedFont(StandardFonts.HelveticaBold);
    const objetoNumero = pdf.context.register(pdf.context.stream(
      'BT /Numero 16.5 Tf 1 1 1 rg 0 0 Td\n%VISAT-PROTOCOLO-V1\n(                    ) Tj\nET',
      {Type:'XObject', Subtype:'Form', BBox:[0,-5,195,20], Resources:{Font:{Numero:fonteNumero.ref}}}
    ));
    const larguraNumero = fonteNumero.widthOfTextAtSize('0'.repeat(20),16.5);
    let pagina, y, numeroSecao = 0, continuacao = false;

    function texto(valor, x, pos, tam, fonte, cor) {
      if (valor) pagina.drawText(valor, {x, y:pos, size:tam, font:fonte, color:cor});
    }
    function direita(valor, pos, tam, fonte, cor) {
      texto(valor, largura-margem-fonte.widthOfTextAtSize(valor,tam), pos, tam, fonte, cor);
    }
    function linha(pos, cor, thickness) {
      pagina.drawLine({start:{x:margem,y:pos},end:{x:largura-margem,y:pos},color:cor,thickness});
    }
    function novaPagina() {
      pagina = pdf.addPage([largura, altura]);
      pagina.drawRectangle({x:margem,y:altura-64,width:folha,height:41,color:azul});
      texto('VISAT · Vigilância em Saúde do Trabalhador',margem+11,altura-40,10.6,negrito,branco);
      texto('Secretaria Municipal de Saúde · Prefeitura de Florianópolis',margem+11,altura-54,8.1,normal,branco);
      const xNumero = largura-margem-11-larguraNumero;
      texto('PROTOCOLO DE NOTIFICAÇÃO',xNumero,altura-36.8,9.5,negrito,branco);
      const nomeObjeto = pagina.node.newXObject('ProtocoloVISAT', objetoNumero);
      pagina.pushOperators(pushGraphicsState(),translate(xNumero,altura-56.2),drawObject(nomeObjeto),popGraphicsState());
      texto('NOTIFICAÇÃO INDIVIDUAL',margem,altura-82,9,negrito,laranja);
      y = altura-100;
      for (const trecho of linhasTitulo) { texto(trecho,margem,y,13,negrito,azul); y-=15.9; }
      texto('Notificação compulsória · Ficha enviada exclusivamente ao e-mail institucional da VISAT',margem,y+3,8,normal,cinza);
      y-=7;
    }
    function faixa(secao) {
      pagina.drawRectangle({x:margem,y:y-17.6,width:folha,height:17.6,color:fundo});
      pagina.drawRectangle({x:margem,y:y-17.6,width:2.5,height:17.6,color:laranja});
      texto(String(numeroSecao).padStart(2,'0'),margem+9,y-12.5,9.3,negrito,laranja);
      texto(secao.toUpperCase()+(continuacao ? ' (CONTINUAÇÃO)' : ''),margem+29,y-12.5,10,negrito,azul);
      continuacao = true;
      y-=21;
    }
    function prepararCampo(campo, larguraCampo) {
      return {
        nomes:quebrar(campo.rotulo.toUpperCase(), normal, 9.35, larguraCampo-3),
        valores:quebrar(campo.valor, normal, 9.05, larguraCampo-3)
      };
    }
    function prepararLinhas(secao, campos) {
      let ordem = posicoes.get(secao);
      const nome = campos.find(c => c.chave === nomeEmpresa);
      if (secao === nomeEmpresa && nome && normal.widthOfTextAtSize(nome.valor,9.05)>coluna-3) {
        ordem = new Map(ordemEmpresaExtensa.map((campo,i)=>[campo,i]));
      }
      if (ordem) campos.sort((a,b)=>(ordem.get(a.chave) ?? Infinity)-(ordem.get(b.chave) ?? Infinity));
      const linhas = [];
      let par = [];
      for (const campo of campos) {
        const extensa = campo.longo || /^(?:CID(?:-10)? (?:da causa|(?:da )?lesão)|Descriç[ãa]o)/i.test(campo.rotulo) ||
          normal.widthOfTextAtSize(campo.rotulo.toUpperCase(),9.35)>coluna-3 ||
          /outros trabalhadores com a mesma doença/i.test(campo.rotulo) ||
          normal.widthOfTextAtSize(campo.valor,9.05)>coluna-3 || campo.valor.includes('\n');
        if (extensa) {
          if (par.length) linhas.push(par);
          linhas.push([prepararCampo(campo,folha-3)]);
          par = [];
        } else {
          par.push(prepararCampo(campo,coluna));
          if (par.length === 2) { linhas.push(par); par=[]; }
        }
      }
      if (par.length) linhas.push(par);
      return linhas;
    }
    function alturaNomes(campos) { return Math.max(...campos.map(c=>c.nomes.length))*passoRotulo; }
    function alturaLinha(campos) {
      return alturaNomes(campos) + Math.max(...campos.map(c=>c.valores.length))*passoValor;
    }
    function desenharLinha(campos, secao) {
      // Uma resposta pode ultrapassar uma página inteira. Continuar na página seguinte
      // com os rótulos, sem truncar texto nem invadir o rodapé.
      const alturaRotulo = alturaNomes(campos);
      let inicio = 0;
      const total = Math.max(...campos.map(c=>c.valores.length));
      while (inicio < total) {
        const disponivel = Math.floor((y-limiteRodape-alturaRotulo)/passoValor);
        if (disponivel<1) { novaPagina(); faixa(secao); continue; }
        const fim = Math.min(inicio+disponivel,total);
        campos.forEach((campo,i) => {
          if (inicio >= campo.valores.length) return;
          const x = i ? margem+coluna+vao : margem+3;
          campo.nomes.forEach((nome,j)=>texto(nome,x,y-8.3-j*passoRotulo,9.35,normal,azul));
          for (let j=inicio;j<Math.min(fim,campo.valores.length);j++) {
            texto(campo.valores[j],x,y-alturaRotulo-8.3-(j-inicio)*passoValor,9.05,normal,tinta);
          }
        });
        y-=alturaRotulo+(fim-inicio)*passoValor+espaco;
        inicio=fim;
        if (inicio<total) { novaPagina(); faixa(secao); }
      }
    }
    function quadroDeExames(campos) {
      const resultados = new Map(campos.map(campo => [campo.id, campo.valor]));
      const usados = new Set();
      const linhas = [];
      for (const [nome, acidentada, fonte] of [
        ['Anti-HIV', 'sorAntiHIV', 'fonteAntiHIV'],
        ['HBsAg', 'sorHBsAg', 'fonteHBsAg'],
        ['Anti-HBs', 'sorAntiHBs', 'fonteAntiHBs'],
        ['Anti-HBc', 'sorAntiHBc', 'fonteAntiHBc'],
        ['Anti-HCV', 'sorAntiHCV', 'fonteAntiHCV']
      ]) {
        if (!resultados.has(acidentada) && !resultados.has(fonte)) continue;
        linhas.push([nome, resultados.get(acidentada) || '—', resultados.get(fonte) || '—']);
        usados.add(acidentada);
        usados.add(fonte);
      }
      return {
        linhas,
        fonte: campos.filter(c => c.id === 'fonte'),
        demais: campos.filter(c => c.id !== 'fonte' && !usados.has(c.id))
      };
    }

    const alturaCabecalhoExames = 20, alturaResultado = 17, alturaLegenda = 16;
    function desenharExames(linhas, legenda) {
      const colunas = [margem+7, margem+folha*.28, margem+folha*.70];
      pagina.drawRectangle({x:margem,y:y-alturaCabecalhoExames,width:folha,height:alturaCabecalhoExames,color:fundo});
      ['Exame', 'Pessoa acidentada (data zero)', 'Pessoa-fonte'].forEach((nome,i) => {
        texto(nome,colunas[i],y-13,9.35,normal,azul);
      });
      y-=alturaCabecalhoExames;
      for (const valores of linhas) {
        valores.forEach((valor,i) => texto(valor,colunas[i],y-11.5,9.05,normal,tinta));
        y-=alturaResultado;
        linha(y,fundo,.7);
      }
      if (legenda) {
        texto('— Sem resultado registrado na ficha.',margem+7,y-11,8,normal,cinza);
        y-=alturaLegenda;
      }
      y-=espaco;
    }

    function desenharCampos(linhas,secao) {
      for (const camposLinha of linhas) {
        const necessario = alturaLinha(camposLinha);
        if (necessario <= 600 && y-limiteRodape < necessario) { novaPagina(); faixa(secao); }
        desenharLinha(camposLinha,secao);
      }
    }

    novaPagina();
    for (const [secao, campos] of lerSecoes(area,tipo)) {
      numeroSecao++;
      continuacao = false;
      const biologico = secao === 'Pessoa-fonte, exames e conduta';
      const quadro = biologico && quadroDeExames(campos);
      const linhas = prepararLinhas(secao, biologico ? quadro.demais.map(c => ({...c, longo:true})) : campos);
      const fonte = biologico ? prepararLinhas(secao, quadro.fonte) : [];
      const temExames = biologico && quadro.linhas.length > 0;
      const legenda = temExames && quadro.linhas.some(valores => valores.includes('—'));
      // A identificação da fonte e o quadro (até cinco exames) ficam juntos na página.
      let inicio = fonte.reduce((h,camposLinha) => h+alturaLinha(camposLinha)+espaco,0);
      if (temExames) {
        inicio+=alturaCabecalhoExames+quadro.linhas.length*alturaResultado+(legenda ? alturaLegenda : 0)+espaco;
      } else if (!inicio && linhas.length) {
        const primeira = alturaLinha(linhas[0]);
        inicio = primeira <= 600 ? primeira : alturaNomes(linhas[0])+passoValor;
      }
      if (y-limiteRodape < 21+inicio) novaPagina();
      faixa(secao);
      desenharCampos(fonte,secao);
      if (temExames) desenharExames(quadro.linhas,legenda);
      desenharCampos(linhas,secao);
      y-=3.4;
    }
    const paginas = pdf.getPages();
    paginas.forEach((p,i)=>{
      pagina=p;
      linha(38,rgb(.81,.84,.85),.45);
      texto(data ? 'Data de impressão: '+data : '',margem,24,8.1,normal,cinza);
      direita((i+1)+' / '+paginas.length,24,8.1,normal,cinza);
    });
    return pdf.save();
  }

  window.VisatPdfProtocolo = Object.freeze({gerar, formato:'visat-protocolo-v1'});
})();

;
/* Incluído exclusivamente no pacote gerado para a réplica. */
(() => {
  'use strict';
  const modo = document.documentElement.dataset.envioProtocolo;
  const script = document.currentScript;
  if (!['replica', 'oficial'].includes(modo) || !script?.hasAttribute('data-envio-protocolo')) return;

  const endpoint = script.dataset.envioProtocolo;
  // Faixa "Rascunho para testes" retirada (05/12/2026).
  if (modo === 'oficial') document.title = 'Notificação individual | VISAT';

  function base64(bytes) {
    const partes = [];
    for (let i = 0; i < bytes.length; i += 8192) {
      partes.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    }
    return btoa(partes.join(''));
  }

  function abrir({ raiz, areaPdf, tipo, cid, unidade, cnes, dataNotificacao, ibgeResidencia, residenciaExterior, concluir, voltar }) {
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
        <fieldset><legend>Recebimento do protocolo</legend>
          <label>E-mail do profissional ou da unidade notificadora<input name="email" required maxlength="254" type="email" autocomplete="off" spellcheck="false"></label>
          <label>Repita o e-mail<input name="email2" required maxlength="254" type="email" autocomplete="off" spellcheck="false"></label>
        </fieldset>
        <p class="protocolo-lgpd">Os dados desta ficha são enviados somente à VISAT/SMS Florianópolis, para fins de vigilância em saúde (notificação compulsória – Lei nº 6.259/1975 e LGPD, art. 7º, II, e art. 11, II, b). O endereço informado recebe um comprovante por e-mail com o número do protocolo, sem a ficha em anexo.</p>
        <p class="protocolo-estado" role="status" aria-live="polite"></p>
        <div class="protocolo-acoes"><button type="button" class="protocolo-secundario">Corrigir</button>
        <button type="submit">Confirmar envio</button></div>
      </form>`;
    const form = dialogo.querySelector('form');
    if (modo === 'oficial') {
      form.querySelector('.protocolo-lgpd').textContent =
        'Neste rascunho, use somente dados fictícios. A VISAT recebe a ficha em PDF. O protocolo, a unidade, o tipo de ficha e o e-mail informado ficam na planilha de controle, acessível a quem tiver o link. O profissional recebe o comprovante por e-mail.';
    }
    const email = form.elements.email;
    const email2 = form.elements.email2;
    const confirmar = form.querySelector('[type=submit]');
    const corrigir = form.querySelector('.protocolo-secundario');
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
      email.value = email2.value = '';
      dialogo.replaceChildren();
    }
    function corrigirFicha() {
      if (enviando || email.disabled) return;
      fechar();
      if (acionador?.isConnected) acionador.focus();
    }
    corrigir.onclick = corrigirFicha;
    dialogo.oncancel = evento => { evento.preventDefault(); corrigirFicha(); };
    form.onsubmit = async evento => {
      evento.preventDefault();
      if (!endpoint || !pdf || enviando || !dialogo.open) return;
      const endereco = email.value.trim();
      const repeticao = email2.value.trim();
      email.setCustomValidity(/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(endereco)
        ? '' : 'Informe um endereço de e-mail válido.');
      email2.setCustomValidity(repeticao.toLowerCase() === endereco.toLowerCase()
        ? '' : 'Os dois endereços de e-mail não são iguais. Confira a digitação.');
      if (!form.reportValidity()) return;
      enviando = true;
      confirmar.disabled = corrigir.disabled = email.disabled = email2.disabled = true;
      status.textContent = 'Enviando a notificação. Aguarde.';
      const controle = new AbortController();
      const tempo = setTimeout(() => controle.abort(), 90000);
      let dados;
      try {
        const resposta = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controle.signal,
          body: JSON.stringify({ acao: 'enviarProtocolo', tipo, unidade, cnes, dataNotificacao, ibgeResidencia, residenciaExterior,
            email: endereco, confirmacaoEmail: endereco, formatoPdf: window.VisatPdfProtocolo.formato, pdf: base64(pdf) })
        });
        dados = await resposta.json();
        if (!resposta.ok || dados.ok !== true || typeof dados.protocolo !== 'string' || !/^(?:\d{16,20}|VISAT-\d{4}-\d{6}-\d)$/.test(dados.protocolo) ||
            typeof dados.emailMascarado !== 'string' || !dados.emailMascarado.includes('*')) throw Error();
      } catch {
        status.textContent = 'O envio à VISAT não foi confirmado. Não feche esta tela; tente novamente.';
        enviando = false;
        confirmar.disabled = false;
        confirmar.textContent = 'Tentar novamente';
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
      recibo.querySelector('p').textContent = 'Protocolo ' + dados.protocolo + '. O comprovante foi enviado para ' + endereco + '.';
      recibo.querySelector('button').onclick = voltar;
      raiz.replaceChildren(recibo);
      recibo.querySelector('h2').focus();
    };
    email.oninput = () => email.setCustomValidity('');
    email2.oninput = () => email2.setCustomValidity('');
    document.body.append(dialogo);
    document.documentElement.classList.add('protocolo-aberto');
    dialogo.showModal();
    window.VisatPdfProtocolo.gerar(areaPdf, tipo, cid).then(bytes => {
      if (!dialogo.open) return;
      pdf = bytes;
      confirmar.disabled = !endpoint;
    }).catch(() => {
      status.textContent = 'Não foi possível gerar a ficha em PDF. Clique em Corrigir e abra a revisão novamente.';
    });
    form.querySelector('h2').focus();
  }

  window.VisatProtocolo = Object.freeze({ abrir });
})();

;
/* Dependências locais do PDF, compartilhadas pelas fichas abertas nesta página. */
(() => {
  'use strict';
  const pendentes = new Map();
  function carregar(nome, caminho) {
    if (window[nome]) return Promise.resolve();
    if (pendentes.has(nome)) return pendentes.get(nome);
    const script = document.createElement('script');
    const pronto = new Promise((resolve, reject) => {
      script.onload = () => window[nome] ? resolve() : reject(new Error('Biblioteca PDF indisponível.'));
      script.onerror = () => reject(new Error('Falha ao carregar a biblioteca PDF.'));
    }).catch(erro => {
      script.remove();
      pendentes.delete(nome);
      throw erro;
    });
    pendentes.set(nome, pronto);
    script.src = caminho;
    document.head.append(script);
    return pronto;
  }
  window.visatCarregarBibliotecasPdf = function (comFontes) {
    const bibliotecas = [carregar('PDFLib', 'js/vendor/pdf-lib.min.js?v=1.17.1')];
    if (comFontes) bibliotecas.push(carregar('fontkit', 'js/vendor/fontkit-1.1.1.min.js'));
    return Promise.all(bibliotecas);
  };
})();

;
/* Gerado de site-visat/js/envio-ficha.js: somente PDF local; envio indisponível. */
(function () {
  'use strict';
  const DESTINO_EXIBIDO = 'Envio desativado na réplica';
  const PREFIXO_ASSUNTO = '[HOMOLOGAÇÃO VISAT]';
  async function gerarPdf(area, rodape) {
    rodape = 'HOMOLOGAÇÃO — RÉPLICA PARA TESTES';
    if (!window.PDFLib) await window.visatCarregarBibliotecasPdf(false);
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const pdf = await PDFDocument.create({ updateMetadata: !window.VisatProtocolo });
    const normal = await pdf.embedFont(StandardFonts.Helvetica);
    const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
    const margem = 44;
    const largura = 595.28;
    const altura = 841.89;
    const maximo = largura - margem * 2;
    let pagina;
    let y;

    function novaPagina() {
      pagina = pdf.addPage([largura, altura]);
      y = altura - margem;
      escreverEm(rodape, margem, 27, 8, negrito);
    }

    function seguro(texto, fonte) {
      const caracteres = new Set(fonte.getCharacterSet());
      return Array.from(String(texto).normalize('NFC'), letra =>
        letra === '\n' || caracteres.has(letra.codePointAt(0)) ? letra : '?').join('');
    }

    function escreverEm(texto, x, posY, tamanho, fonte) {
      pagina.drawText(seguro(texto, fonte), { x, y: posY, size: tamanho, font: fonte, color: rgb(0.07, 0.17, 0.27) });
    }

    function paragrafo(texto, tamanho, fonte) {
      for (const trecho of seguro(texto, fonte).split('\n')) {
        let linha = '';
        for (const palavra of trecho.trim().split(/\s+/)) {
          const proposta = linha ? linha + ' ' + palavra : palavra;
          if (fonte.widthOfTextAtSize(proposta, tamanho) <= maximo) {
            linha = proposta;
            continue;
          }
          if (linha) escrever(linha);
          linha = '';
          for (const letra of palavra) {
            if (fonte.widthOfTextAtSize(linha + letra, tamanho) > maximo) {
              escrever(linha);
              linha = '';
            }
            linha += letra;
          }
        }
        escrever(linha);
      }
      function escrever(linha) {
        if (y < margem) novaPagina();
        escreverEm(linha, margem, y, tamanho, fonte);
        y -= tamanho + 4;
      }
    }

    novaPagina();
    const titulo = area.querySelector('.pf-title')?.textContent || 'Ficha de notificação';
    pdf.setTitle('HOMOLOGAÇÃO — ' + titulo);
    paragrafo(titulo, 16, negrito);
    if (area.dataset.marca) paragrafo(area.dataset.marca, 11, negrito);
    const nota = area.querySelector('.pf-note');
    if (nota) paragrafo(nota.textContent, 10, normal);
    const data = area.querySelector('#pfDataImpressao');
    if (data) paragrafo('Data de impressão: ' + data.textContent, 9, normal);
    for (const bloco of area.querySelectorAll('.pf-block')) {
      y -= 10;
      if (y < margem + 44) novaPagina();
      paragrafo(bloco.querySelector('h3')?.textContent || '', 13, negrito);
      for (const campo of bloco.querySelectorAll('.pf-field')) {
        if (y < margem + 28) novaPagina();
        paragrafo(campo.querySelector('h4')?.textContent || '', 10, negrito);
        paragrafo(campo.querySelector('.pf-answer')?.textContent || '', 10, normal);
      }
    }
    y -= 18;
    const assinatura = area.querySelector('.pf-sign');
    if (assinatura && !assinatura.hidden) {
      paragrafo('Assinatura do profissional responsável __________________    Data __________', 10, normal);
    }
    return pdf.save();
  }

  function montarAssunto(agravo, unidade, cnes) {
    const nomeUnidade = String(unidade || '').replace(/\s+/g, ' ').trim();
    const codigo = String(cnes || '').replace(/\D/g, '');
    const origem = nomeUnidade
      ? ' — ' + nomeUnidade + (codigo ? ' (CNES ' + codigo + ')' : '')
      : (codigo ? ' — CNES ' + codigo : '');
    return (PREFIXO_ASSUNTO + ' ' + agravo + origem).slice(0, 200);
  }

  function abrirJanela({ retorno } = {}) {
    const mensagem = "Esta réplica não envia fichas por e-mail. Use somente dados fictícios; o PDF é de homologação.";
    if (retorno) { retorno.textContent = mensagem; retorno.hidden = false; }
    return false;
  }
  window.VisatEnvio = { gerarPdf, abrirJanela, montarAssunto, DESTINO_EXIBIDO, PREFIXO_ASSUNTO };
})();

;
/* Página de teste VISAT (notificacao-teste.html): versão do rascunho v22 levada ao repositório. */
const parametrosLayoutVisat = new URLSearchParams(window.location.search);
if (parametrosLayoutVisat.get('rodapeInterno') === '0') {
  document.querySelector('[data-visat-moldura="rodape"]')?.remove();
}
// Apenas quadros de altura fixa precisam de rolagem no contêiner da ficha.
if (window.self !== window.top) {
  const paginaInteira = parametrosLayoutVisat.get('paginaInteira') === '1';
  document.documentElement.classList.add(paginaInteira ? 'visat-incorporacao-integral' : 'visat-em-quadro');
}
// Guarda a altura (no quadro) do botão "Abrir formulário" clicado, para a ficha abrir nessa altura.
document.addEventListener('click', evento => {
  const botao = evento.target instanceof Element && evento.target.closest('button, a');
  if (botao && /Abrir formul/i.test(botao.textContent || '')) window.visatAlturaAbertura = botao.getBoundingClientRect().top;
}, true);
// Sem preenchimento automático do navegador (Edge/Chrome: "As informações foram salvas", "Usado pela última vez").
// O valor "off" é ignorado pelo navegador nos campos de nome e endereço; um valor não reconhecido suprime as sugestões.
// As listas próprias da ficha (CBO, CNAE, município, rua) continuam funcionando.
window.VISAT_SEM_PREENCHIMENTO = 'visat-sem-preenchimento';
window.visatSemPreenchimento = function(raiz) {
  (raiz || document).querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="date"]):not([type="time"]), textarea, select')
    .forEach(campo => {
      campo.setAttribute('autocomplete', window.VISAT_SEM_PREENCHIMENTO);
      campo.setAttribute('data-form-type', 'other');
      campo.setAttribute('data-lpignore', 'true');
    });
};
document.addEventListener('focusin', evento => {
  const campo = evento.target;
  if (campo instanceof Element && campo.matches('input, textarea, select') && campo.getAttribute('autocomplete') !== window.VISAT_SEM_PREENCHIMENTO
      && !campo.matches('[type="hidden"], [type="checkbox"], [type="radio"], [type="date"], [type="time"]')) {
    campo.setAttribute('autocomplete', window.VISAT_SEM_PREENCHIMENTO);
  }
}, true);
// Nome completo e nome da mãe sempre em CAIXA ALTA (também no PDF e no e-mail), mantendo a posição do cursor.
const VISAT_CAMPOS_MAIUSCULOS = '[data-key="nome"], [data-key="nomeMae"]';
function visatMaiusculas(campo) {
  const maiusculo = campo.value.toLocaleUpperCase('pt-BR');
  if (maiusculo === campo.value) return;
  const inicio = campo.selectionStart, fim = campo.selectionEnd;
  campo.value = maiusculo;
  try { campo.setSelectionRange(inicio, fim); } catch (erro) { /* campo sem seleção */ }
}
['input', 'change', 'blur'].forEach(tipo => document.addEventListener(tipo, evento => {
  if (evento.target instanceof Element && evento.target.matches(VISAT_CAMPOS_MAIUSCULOS)) visatMaiusculas(evento.target);
}, true));
// Caixas do tamanho do conteúdo, sem diminuir a letra: numa linha em que algum texto (rótulo, opção escolhida
// ou valor) não cabe na caixa, as larguras da linha são redistribuídas conforme o que cada campo precisa
// (ex.: Agravo maior e CID-10 menor). Linhas em que tudo cabe ficam como estão.
(function () {
  const regua = document.createElement('canvas').getContext('2d');
  function medir(texto, el) {
    const e = getComputedStyle(el);
    regua.font = e.fontWeight + ' ' + e.fontSize + ' ' + e.fontFamily;
    return regua.measureText(texto || '').width;
  }
  function campoDe(item) { return item.querySelector('select, input:not([type="hidden"]), textarea'); }
  function precisa(item) {
    const rotulo = item.querySelector(':scope > .field-label, :scope > label');
    const campo = campoDe(item);
    let largura = rotulo ? medir(rotulo.textContent.replace(/\s+/g, ' ').trim(), rotulo) + 4 : 0;
    if (campo && !campo.closest('[data-chips]')) {
      const e = getComputedStyle(campo);
      const folga = parseFloat(e.paddingLeft) + parseFloat(e.paddingRight) + (campo.tagName === 'SELECT' ? 26 : 6);
      let texto = '';
      if (campo.tagName === 'SELECT') texto = [...campo.options].reduce((m, o) => o.text.length > m.length ? o.text : m, '');
      else if (/^(date|time)$/.test(campo.type)) texto = '00/00/0000';
      else texto = campo.value || campo.placeholder || '0000';
      const unidade = item.querySelector('.unit-row select');
      const extra = unidade && unidade !== campo ? 100 : 0;
      largura = Math.max(largura, medir(texto, campo) + folga + extra);
    }
    return Math.ceil(largura);
  }
  function transborda(item) {
    const campo = campoDe(item);
    const rotulo = item.querySelector(':scope > .field-label, :scope > label');
    if (rotulo && rotulo.scrollWidth > rotulo.clientWidth + 1) return true;
    if (!campo || campo.closest('[data-chips]') || campo.tagName === 'TEXTAREA') return false;
    return precisa(item) > item.getBoundingClientRect().width + 1;
  }
  // Linha própria (Dados gerais): colunas proporcionais ao conteúdo.
  function ajustarGradePropria(linha) {
    const itens = [...linha.children].filter(el => el.offsetParent);
    if (itens.length < 2) return;
    if (!linha.dataset.visatConteudo && !itens.some(transborda)) return;
    const gap = parseFloat(getComputedStyle(linha).columnGap) || 0;
    const total = linha.clientWidth - gap * (itens.length - 1);
    const necessidades = itens.map(precisa);
    const soma = necessidades.reduce((a, b) => a + b, 0);
    // Sobra repartida igualmente, para nenhuma caixa ficar justa demais.
    const sobra = Math.max(0, total - soma) / itens.length;
    const colunas = necessidades.map(n => 'minmax(0, ' + Math.round(n + sobra) + 'fr)').join(' ');
    linha.dataset.visatConteudo = '1';
    if (linha.style.gridTemplateColumns !== colunas) {
      linha.style.gridTemplateColumns = colunas;
      itens.forEach(el => { el.style.gridColumn = 'auto'; });
    }
  }
  // Linhas da grade comum (12 colunas): spans conforme o conteúdo, somando 12.
  function ajustarLinhaComum(itens, grade) {
    if (itens.length < 2 || !itens.some(transborda)) return;
    const gap = parseFloat(getComputedStyle(grade).columnGap) || 0;
    const coluna = (grade.clientWidth - 11 * gap) / 12;
    const necessidades = itens.map(precisa);
    const minimos = necessidades.map(n => Math.max(2, Math.ceil((n + gap) / (coluna + gap))));
    let soma = minimos.reduce((a, b) => a + b, 0);
    if (soma > 12) return; // não cabe em uma linha: mantém a distribuição atual
    const spans = minimos.slice();
    while (soma < 12) {
      // Coluna extra para o campo que fica mais apertado em relação ao que precisa.
      let k = 0;
      spans.forEach((s, i) => { if (necessidades[i] / s > necessidades[k] / spans[k]) k = i; });
      spans[k]++; soma++;
    }
    itens.forEach((el, i) => {
      if (el.style.getPropertyValue('--visat-span') !== String(spans[i])) {
        el.setAttribute('data-visat-span', String(spans[i]));
        el.style.setProperty('--visat-span', String(spans[i]));
      }
    });
  }
  function ajustarTodos() {
    if (window.innerWidth < 561) return;
    document.querySelectorAll('.acidente-inline .draft-row.draft-grid-12').forEach(ajustarGradePropria);
    document.querySelectorAll('.acidente-inline .field-group').forEach(grade => {
      const itens = [...grade.querySelectorAll('[data-visat-span]')].filter(el => el.offsetParent && el.closest('.field-group') === grade);
      const linhas = new Map();
      itens.forEach(el => {
        const topo = Math.round(el.getBoundingClientRect().top);
        if (!linhas.has(topo)) linhas.set(topo, []);
        linhas.get(topo).push(el);
      });
      linhas.forEach(linha => ajustarLinhaComum(linha, grade));
    });
  }
  // Valores preenchidos automaticamente (CNPJ, CEP, CBO) não disparam eventos: revisão leve enquanto a ficha está aberta.
  setInterval(() => { if (document.body.classList.contains('modo-formulario-acidente')) { window.visatRotulosCurtos(); ajustarTodos(); } }, 700);
  window.addEventListener('resize', () => setTimeout(ajustarTodos, 300));
})();
// Rótulos curtos em todas as fichas (sem "da/do/de" quando o sentido se mantém).
const VISAT_ROTULOS = {
"Data da notificação": "Data notificação",
"Data de nascimento": "Data nascimento",
"Data do acidente": "Data acidente",
"Data do atendimento": "Data atendimento",
"Data do diagnóstico": "Data diagnóstico",
"Data do óbito": "Data óbito",
"Data de início dos sintomas": "Início sintomas",
"Hora do acidente": "Hora acidente",
"Tipo de notificação": "Tipo notificação",
"Tipo de acidente": "Tipo acidente",
"Tipo de exposição": "Tipo exposição",
"Tipo de ruído predominante": "Ruído predominante",
"Município de notificação": "Município notificação",
"Município de residência": "Município residência",
"Município de ocorrência do acidente": "Município ocorrência",
"Município do atendimento": "Município atendimento",
"Município do local de trabalho": "Município local trabalho",
"UF de notificação": "UF notificação",
"UF de residência": "UF residência",
"UF da ocorrência": "UF ocorrência",
"UF do atendimento": "UF atendimento",
"UF do local de trabalho": "UF local trabalho",
"UF da empresa": "UF empresa",
"Município da empresa": "Município empresa",
"Código IBGE da empresa": "Código IBGE empresa",
"Bairro da empresa": "Bairro empresa",
"Endereço da empresa": "Endereço empresa",
"(DDD) Telefone da empresa": "Telefone empresa",
"Código IBGE da ocorrência": "Código IBGE ocorrência",
"Código IBGE do atendimento": "Código IBGE atendimento",
"Código IBGE do local de trabalho": "Código IBGE local trabalho",
"Código CNES do estabelecimento": "Código CNES estabelecimento",
"Código da unidade": "Código unidade",
"País de residência": "País residência",
"Nome do país de residência": "Nome país residência",
"CEP do local de trabalho": "CEP local trabalho",
"Logradouro do local de trabalho": "Logradouro local trabalho",
"CNPJ ou CPF do empregador": "CNPJ ou CPF empregador",
"Telefone do empregador": "Telefone empregador",
"Empresa ou empregador (nome)": "Empresa ou empregador",
"CNAE da empresa principal": "CNAE empresa principal",
"CNPJ da empresa principal (contratante)": "CNPJ empresa principal (contratante)",
"Nome da empresa principal (contratante)": "Nome empresa principal (contratante)",
"O empregador é empresa terceirizada?": "Empregador terceirizado?",
"Trabalha com plataformas digitais (aplicativos)?": "Trabalha por aplicativo?",
"Unidade de saúde ou fonte notificadora": "Unidade ou fonte notificadora",
"Estabelecimento de saúde do atendimento": "Estabelecimento atendimento",
"Tempo de trabalho na ocupação": "Tempo na ocupação",
"Tempo de exercício na ocupação": "Tempo na ocupação",
"Situação no mercado de trabalho": "Situação mercado de trabalho",
"Tempo de afastamento do trabalho para tratamento": "Tempo afastamento para tratamento",
"Houve afastamento do trabalho para tratamento?": "Houve afastamento para tratamento?",
"Tempo de exposição ao agente de risco": "Tempo exposição ao agente",
"Tempo de exposição ao tabaco": "Tempo exposição ao tabaco",
"Tempo de exposição às situações de risco": "Tempo exposição às situações de risco",
"Tempo desde o início da jornada (horas e minutos)": "Horas após início da jornada",
"Evolução do caso": "Evolução",
"Regime de tratamento": "Regime tratamento",
"Hábito de fumar": "Tabagismo",
"Uso de EPI no momento do acidente": "Uso EPI no acidente",
"Conduta no momento do acidente": "Conduta no acidente",
"Circunstância do acidente": "Circunstância",
"Localização da lesão (parte do corpo atingida)": "Localização lesão",
"Especifique a parte do corpo atingida": "Outra parte do corpo",
"Principal agente causador da dermatose": "Agente causador principal",
"Resultado da avaliação funcional": "Resultado avaliação funcional",
"Avaliação funcional (prova de função pulmonar)": "Prova de função pulmonar",
"Situação vacinal do acidentado para hepatite B (3 doses)": "Vacina hepatite B (3 doses)",
"Município/Unidade de saúde investigadora": "Município/unidade investigadora",
"Nome do investigador": "Nome investigador",
"Número da Declaração de Óbito, se disponível": "Número DO, se disponível",
"Descrição do acidente / exposição": "Descrição acidente/exposição",
"Há ou houve outros trabalhadores com a mesma doença no local de trabalho?": "Outros trabalhadores com a mesma doença?",
"Houve exposição, durante toda a vida profissional, a algum dos agentes abaixo?": "Exposição na vida profissional a algum agente abaixo?",
"A exposição a poeiras e minerais ocorreu em um ou mais vínculos distintos da empresa?": "Exposição em mais de um vínculo?",
"O paciente foi encaminhado a um Centro de Atenção Psicossocial (CAPS) no SUS ou outro serviço especializado em tratamento de transtornos mentais?": "Encaminhado ao CAPS ou serviço especializado?",
"O paciente está exposto em seu local de trabalho a": "Exposto no trabalho a",
"Limitação e incapacidade para o exercício de tarefas": "Limitação para tarefas",
"Com afastamento do trabalho, o quadro": "Com afastamento, o quadro",
"Com afastamento do trabalho": "Com afastamento, o quadro",
"Histórico de saúde vocal e tratamentos": "Histórico vocal e tratamentos",
"Agentes aos quais houve exposição": "Agentes de exposição",
"Se alta com conversão sorológica, qual vírus": "Vírus da soroconversão",
"Local onde ocorreu": "Local ocorrência",
"Diagnóstico específico — CID-10": "CID-10 diagnóstico",
"CID da causa externa (cap. XX — V01 a Y98)": "CID causa externa (V01–Y98)",
"CID da lesão (cap. XIX — S00 a T98)": "CID lesão (S00–T98)"
};
window.visatRotulosCurtos = function (raiz) {
  (raiz || document).querySelectorAll('.acidente-inline .field-label, .acidente-inline label').forEach(rotulo => {
    if (rotulo.closest('[data-bloco-empregador]')) return;
    for (const no of rotulo.childNodes) {
      if (no.nodeType !== 3 || !no.textContent.trim()) continue;
      const texto = no.textContent.replace(/\s+/g, ' ').trim().replace(/\s*\*$/, '');
      const novo = VISAT_ROTULOS[texto];
      if (novo) no.textContent = no.textContent.replace(/\S[\s\S]*?(?=\s*\*?\s*$)/, novo);
      break;
    }
  });
};
window.aplicarLayoutRascunho = function(root) {
  window.visatRotulosCurtos(root);
  if (root.hasAttribute('data-visat-ficha-digital')) {
    const rotuloUnidade = root.querySelector('label[for="sinan-unid"]');
    rotuloUnidade.dataset.visatRotuloPdf ||= rotuloUnidade.textContent;
    rotuloUnidade.textContent = 'Serviço notificador';
  }
  window.visatSemPreenchimento(root);
  // CNAE: descrição longa ("72400 – Atividades de banco de dados...") ocupa meia linha, como os nomes de empresa.
  root.querySelectorAll('[data-key="cnae"], [data-key="cnaePrincipal"], #visat-cnae').forEach(campo => {
    if (campo.closest('[data-bloco-empregador]')) return;
    let caixa = campo;
    while (caixa.parentElement && !caixa.parentElement.matches('.field-group, .draft-row, .visat-linha-campos, .pair-row')) caixa = caixa.parentElement;
    caixa.setAttribute('data-visat-peso', '2');
  });
  root.querySelectorAll(VISAT_CAMPOS_MAIUSCULOS).forEach(visatMaiusculas);
  function campoDaGrade(grade, chaves) {
    if (!chaves) return null;
    for (const chave of chaves.split('|')) {
      const campo = grade.querySelector('#' + chave + ', [data-key="' + chave + '"], [data-chips="' + chave + '"]');
      if (campo) return campo;
    }
    return null;
  }

  function organizar(grade, linhas) {
    if (!grade) return;
    const novasLinhas = document.createDocumentFragment();
    for (const chaves of linhas) {
      const campos = chaves.map(chave => campoDaGrade(grade, chave));
      const linha = document.createElement('div');
      linha.className = 'draft-row draft-cols-' + chaves.length;
      for (const campo of campos) {
        if (!campo) continue;
        const caixa = campo.closest('.unit-row')?.parentElement || campo.parentElement;
        linha.append(caixa);
      }
      if (linha.childElementCount) novasLinhas.append(linha);
    }
    grade.prepend(novasLinhas);
    grade.querySelectorAll('.visat-linha-campos').forEach(linha => {
      if (!linha.childElementCount && !linha.textContent.trim()) linha.remove();
    });
  }

  const gerais = root.querySelector('.screen[data-screen="1"]');
  // Dados gerais em grade de 12 colunas: largura de cada campo proporcional ao conteúdo esperado.
  (function organizarDadosGerais(grade) {
    if (!grade) return;
    const caixa = id => {
      const campo = grade.querySelector('#' + id);
      return campo ? (campo.closest('.unit-row')?.parentElement || campo.parentElement) : null;
    };
    const datasEvento = [...grade.querySelectorAll(':scope > div > input[type="date"]')]
      .filter(campo => campo.id !== 'sinan-data-notif' && !['dataObito'].includes(campo.dataset.key))
      .map(campo => campo.parentElement);
    const linha = itens => {
      const elemento = document.createElement('div');
      elemento.className = 'draft-row draft-grid-12';
      for (const [bloco, colunas] of itens) {
        if (!bloco) continue;
        bloco.classList.add('draft-span-' + colunas);
        elemento.append(bloco);
      }
      return elemento;
    };
    // Ordem da ficha do SINAN: 1 tipo, 2 agravo/CID, 3 data, 4 UF, 5 município, 6 unidade, 7 data do evento.
    const linhas = [
      // Caixas do mesmo tamanho: 4 por linha (3 colunas cada) ou 3 por linha (4 colunas cada).
      linha([[caixa('sinan-tipo'), 4], [caixa('sinan-agravo'), 4], [caixa('sinan-cidAgravo'), 4]]),
      linha([[caixa('sinan-data-notif'), 3], [caixa('sinan-uf-notif'), 3], [caixa('sinan-mun-notif'), 3], [caixa('sinan-ibge-notif'), 3]])
    ];
    const unidade = caixa('sinan-unid');
    const cnes = caixa('sinan-cod-unid');
    // A orientação sobre a lista de unidades refere-se ao nome da unidade, não ao código.
    const ajudaCnes = cnes?.querySelector(':scope > .field-help');
    if (unidade && ajudaCnes) unidade.append(ajudaCnes);
    // Ficha com um único CID do caso: o campo entra na grade, sem seção própria com um campo sozinho.
    const blocoCid = gerais.querySelector('.draft-cid');
    const camposCid = blocoCid ? [...blocoCid.querySelectorAll(':scope > .field-group > div')] : [];
    const extras = datasEvento.concat(camposCid.length === 1 ? camposCid : []);
    if (camposCid.length === 1) blocoCid.remove();
    // Linha da unidade na mesma grade de 4 colunas: unidade e CID ocupam metade; código e datas, um quarto.
    if (unidade) unidade.setAttribute('data-visat-peso', '2');
    camposCid.forEach(bloco => bloco.setAttribute('data-visat-peso', '2'));
    const itensUnidade = [unidade, cnes, ...extras].filter(Boolean);
    const empacotadas = window.visatEmpacotarLinhas ? window.visatEmpacotarLinhas(itensUnidade)
      : [{ itens: itensUnidade, celulas: itensUnidade.map(() => 4 / itensUnidade.length) }];
    empacotadas.forEach(({ itens, celulas }) => linhas.push(linha(itens.map((bloco, k) => [bloco, celulas[k] * 3]))));
    grade.prepend(...linhas);
    grade.querySelectorAll('input[readonly]').forEach(campo => { campo.title = campo.title || 'Preenchido automaticamente'; });
  })(gerais.querySelector('.field-group'));
  // Etapa do acidente na ordem do SINAN: 34 local, 50 hora, 51 horas após a jornada, 52 UF, 53 município,
  // 55 tipo, 56 e 57 outros trabalhadores atingidos, 58 atendimento médico.
  (function ordenarAcidente() {
    const tipo = root.querySelector('[data-chips="tipoAcidente"]');
    const grade = tipo?.closest('.field-group');
    if (!grade) return;
    const bloco = seletor => {
      const el = grade.querySelector(seletor);
      if (!el) return null;
      let caixa = el;
      while (caixa.parentElement && caixa.parentElement !== grade) caixa = caixa.parentElement;
      return caixa.parentElement === grade ? caixa : null;
    };
    const ordem = ['[data-chips="local"]', '[data-key="horaAcidente"]', '[data-key="tempoJornada"]', '[data-key="ufOcorrencia"]',
      '[data-key="munOcorrencia"]', '[data-key="ibgeOcorrencia"]', '[data-chips="tipoAcidente"]', '[data-key="outrosAtingidos"], [data-chips="outrosAtingidos"]']
      .map(bloco).filter((caixa, i, todos) => caixa && todos.indexOf(caixa) === i);
    if (ordem.length < 2) return;
    const primeiro = ordem.slice().sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)[0];
    const marca = document.createComment('ordem SINAN');
    primeiro.before(marca);
    marca.replaceWith(...ordem);
    // "Quantos trabalhadores?" logo depois de "Houve outros trabalhadores atingidos?".
    const quantos = grade.querySelector('[data-key="outrosAtingidosQuantidade"]')?.parentElement;
    const outros = grade.querySelector('[data-key="outrosAtingidos"], [data-chips="outrosAtingidos"]');
    let caixaOutros = outros;
    while (caixaOutros && caixaOutros.parentElement && !caixaOutros.parentElement.matches('.visat-linha-campos, .field-group')) caixaOutros = caixaOutros.parentElement;
    if (quantos && caixaOutros && caixaOutros !== quantos) caixaOutros.after(quantos);
  })();
  // Painel "Como ocorreu" (rascunho VISAT aprovado em 17/11/2026): forma, detalhe, local onde ocorreu e CID-10 da causa
  // (campo 54) juntos, logo depois do tipo de acidente.
  (function painelComoOcorreu() {
    const como = root.querySelector('[data-chips="comoOcorreu"]');
    const causa = root.querySelector('[data-key="cidCausa"]');
    const tipo = root.querySelector('[data-chips="tipoAcidente"]');
    if (!como || !causa || !tipo) return;
    const caixaDe = el => {
      let caixa = el;
      while (caixa?.parentElement && !caixa.parentElement.matches('.field-group, .draft-row, .visat-linha-campos')) caixa = caixa.parentElement;
      return caixa;
    };
    const painel = document.createElement('section');
    painel.className = 'visat-painel-causa';
    painel.setAttribute('aria-labelledby', 'visat-painel-causa-titulo');
    painel.innerHTML = '<div class="visat-painel-causa-cabecalho"><h3 id="visat-painel-causa-titulo">Como ocorreu <span class="visat-obrigatorio" aria-hidden="true">*</span></h3>' +
      '<span class="visat-etiqueta">Gera o CID da causa</span></div>' +
      '<div class="visat-painel-causa-grade"></div>';
    const grade = painel.querySelector('.visat-painel-causa-grade');
    const caixaComo = como.parentElement;
    const rotuloComo = caixaComo.querySelector('.field-label');
    if (rotuloComo) rotuloComo.textContent = 'Forma';
    const pegar = seletor => { const el = root.querySelector(seletor); return el ? caixaDe(el) : null; };
    const itens = [caixaComo, pegar('[data-key="detalheCausa"]'), pegar('[data-chips="local"]'),
      pegar('[data-key="tipoLocalInstalacoes"]'), pegar('[data-key="vitimaVeiculo"]')].filter(Boolean);
    const caixaCausa = caixaDe(causa);
    const rotuloCausa = caixaCausa.querySelector('.field-label');
    if (rotuloCausa) rotuloCausa.textContent = 'CID-10 da causa';
    caixaCausa.classList.add('visat-painel-causa-resultado');
    const destino = caixaDe(tipo);
    const linhaTipo = destino.closest('.draft-row, .visat-linha-campos') || destino;
    const atendimento = root.querySelector('[data-key="dataAtendimento"]')?.closest('[data-show-when="atendimentoMedico=Sim"]');
    (atendimento || linhaTipo).after(painel);
    grade.append(...itens);
    painel.append(caixaCausa);
  })();
  // CAT emitida? fica na Conclusão, logo depois de Evolução do caso, como na ficha do SINAN.
  (function moverCat() {
    const caixaDe = el => {
      let caixa = el;
      while (caixa?.parentElement && !caixa.parentElement.matches('.field-group, .draft-row, .visat-linha-campos')) caixa = caixa.parentElement;
      return caixa;
    };
    const cat = root.querySelector('[data-chips="cat"]');
    const evolucao = root.querySelector('[data-chips="evolucao"]');
    if (!cat || !evolucao) return;
    const caixaCat = caixaDe(cat), caixaEvolucao = caixaDe(evolucao);
    if (caixaCat && caixaEvolucao && !caixaCat.contains(evolucao)) {
      const cias = root.querySelector('[data-key="cias"]')?.parentElement;
      const aviso = root.querySelector('[data-visat-aviso-cat]');
      caixaEvolucao.after(...[caixaCat, cias, aviso].filter(Boolean));
    }
  })();
  // Pesos de largura: campos de texto longo ganham mais espaço na linha.
  [['[data-key="ocupacao"]', 2], ['[data-key="ocupacaoAnterior"]', 2], ['#sinan-nome', 2], ['#sinan-mae', 2], ['#sinan-logr', 2],
   ['[data-key="endEmp"], [data-key="endereco"]', 2], ['[data-key="empresa"], [data-key="empresaNome"], [data-key="razao"]', 2],
   ['[data-key="munEmp"]', 2], ['#sinan-mun-res', 2], ['[data-key="munOcorrencia"]', 2], ['[data-key="munAtendimento"]', 2],
   ['[data-key="unidAtendimento"]', 2], ['#profissional, #can-prof, #der-profissional, [id$="-prof"], [id$="-profissional"]', 2],
   ['[data-key="empresaPrincipal"], [data-key="razaoPrincipal"], [data-key="razaoPrinc"]', 2]]
    .forEach(([seletor, peso]) => root.querySelectorAll(seletor).forEach(campo => {
      if (campo.closest('[data-bloco-empregador]')) return;
      let caixa = campo;
      while (caixa.parentElement && !caixa.parentElement.matches('.field-group, .draft-row, .visat-linha-campos, .pair-row')) caixa = caixa.parentElement;
      caixa.setAttribute('data-visat-peso', String(peso));
    }));
  const agravo = gerais.querySelector('#sinan-agravo');
  agravo.title = agravo.value;

  const pessoa = root.querySelector('.screen[data-screen="2"]');
  pessoa.querySelector('.screen-title').textContent = 'Pessoa notificada';
  // Ordem da ficha do SINAN (campos 8 a 16). O telefone (campo 28) fica nos dados de residência.
  organizar(pessoa.querySelector('.field-group'), [
    ['sinan-nome', 'sinan-nasc', 'sinan-idade'],
    ['sexo', 'gestante', 'raca'],
    ['sinan-esc', 'sinan-cpf', 'sinan-sus'],
    ['sinan-mae']
  ]);

  const residencia = root.querySelector('#sinan-residencia');
  organizar(residencia.querySelector(':scope > .field-group'), [
    ['sinan-residencia-pais', 'sinan-pais']
  ]);
  const gradeEndereco = residencia.querySelector('.visat-endereco-residencia');
  // País de residência entra na grade do endereço, para não ficar sozinho numa linha.
  const linhaPais = residencia.querySelector('#sinan-residencia-pais')?.closest('.draft-row');
  gradeEndereco.append(residencia.querySelector('[data-chips="zona"]').parentElement);
  // Ordem da ficha do SINAN (campos 17 a 29). O país fica no início porque define quais campos aparecem.
  const telefone = root.querySelector('#sinan-tel');
  if (telefone) gradeEndereco.append(telefone.closest('.unit-row')?.parentElement || telefone.parentElement);
  // Geo campo 1 e 2 retirados da ficha (decisão VISAT 17/11/2026: uso interno da digitação).
  organizar(gradeEndereco, [
    ['sinan-uf-res', 'sinan-mun-res', 'sinan-ibge-res'],
    ['sinan-bairro', 'sinan-logr', 'sinan-num'],
    ['sinan-comp', 'sinan-cep', 'sinan-tel'],
    ['zona']
  ]);
  if (linhaPais && gradeEndereco) gradeEndereco.prepend(linhaPais);

  const emprego = [...root.querySelectorAll('.screen')].find(tela =>
    tela.querySelector('.screen-title')?.textContent === 'Trabalho e empregador');
  const trabalho = emprego.querySelector(':scope > .field-group > .visat-sequencia > .field-group');
  const descricaoTrabalho = document.createElement('p');
  descricaoTrabalho.className = 'screen-sub';
  descricaoTrabalho.textContent = root.hasAttribute('data-visat-ficha-digital')
    ? 'Ocupação, empresa ou empregador e endereço da empresa'
    : 'Ocupação, empresa ou empregador e endereço da empresa, como na ficha do Sinan.';
  emprego.querySelector('.screen-title').after(descricaoTrabalho);
  organizar(trabalho, [
    ['ocupacao', 'situacao'],
    ['tempoNum|tempoValor|tempoOcupacao|tempoOcup', 'ocupacaoAnterior']
  ]);
  // Responsável pela notificação (rascunho VISAT): nome, função, e-mail e data juntos, no fim da ficha.
  (function grupoResponsavel() {
    const nome = root.querySelector('[data-key="profissional"], [data-key="investigador"]');
    if (!nome) return;
    const caixa = el => el ? (el.closest('.unit-row')?.parentElement || el.parentElement) : null;
    // Última etapa preenchível (a tela de conclusão, com o resumo, fica de fora).
    const telas = [...root.querySelectorAll('.screen[data-screen]')].filter(t => !t.querySelector('#summaryGrid'));
    const ultima = telas[telas.length - 1];
    const grade = ultima?.querySelector(':scope > .field-group') || ultima;
    if (!grade) return;
    const secao = document.createElement('section');
    secao.className = 'visat-sequencia';
    secao.dataset.visatResponsavel = '';
    secao.innerHTML = '<h3 class="visat-sequencia-titulo">Responsável pela notificação</h3><div class="field-group"></div>';
    const campos = secao.querySelector('.field-group');
    const origens = new Set();
    const linha = document.createElement('div');
    linha.className = 'draft-row draft-cols-3';
    [nome, root.querySelector('[data-key="funcaoProfissional"], [data-key="funcao"], [data-key="funcaoInvestigador"]'),
      root.querySelector('[data-key="emailProfissional"]')].forEach(el => {
      const c = caixa(el);
      if (!c) return;
      origens.add(c.parentElement);
      linha.append(c);
    });
    campos.append(linha);
    const data = root.querySelector('[data-key="dataFechamento"]');
    if (data && caixa(data)) {
      const c = caixa(data);
      origens.add(c.parentElement);
      const rotulo = c.querySelector('.field-label');
      if (rotulo && rotulo.textContent.trim() === 'Data') rotulo.textContent = 'Data do preenchimento';
      const linhaData = document.createElement('div');
      linhaData.className = 'draft-row draft-cols-3';
      linhaData.append(c);
      campos.append(linhaData);
    }
    grade.append(secao);
    origens.forEach(o => {
      if (o && o !== linha && o.matches('.pair-row, .draft-row, .visat-linha-campos') && !o.querySelector('input, select, textarea, [data-chips]')) o.remove();
    });
  })();

// Reuse original chip events and state while presenting the approved dropdowns.
// Também em lista: "Há ou houve outros trabalhadores com a mesma doença no local de trabalho?" (rótulo longo, opções curtas).
const chavesEmLista = new Set(['zona', 'sexo', 'gestante', 'raca', 'comoOcorreu', 'local', 'tipoRuido', 'regime']);
const resultadosExame = new Set(['sorAntiHIV', 'sorHBsAg', 'sorAntiHBs', 'sorAntiHCV',
  'fonteHBsAg', 'fonteAntiHBc', 'fonteAntiHBs', 'fonteAntiHIV', 'fonteAntiHCV']);
const respostasPadrao = new Set(['sim', 'não', 'ignorado', 'não se aplica']);
for (const grupo of root.querySelectorAll('[data-chips]')) {
  const chave = grupo.dataset.chips;
  const rotulo = grupo.previousElementSibling?.textContent.trim();
  const chips = [...grupo.querySelectorAll('.chip')];
  const respostas = [...new Set(chips.map(chip => chip.dataset.value?.trim().toLowerCase()))];
  const listaPadrao = grupo.dataset.single === 'true' && respostas.length >= 2 &&
    (respostas.length <= 3 || respostas.every(resposta => respostasPadrao.has(resposta)));
  if (!chavesEmLista.has(chave) && !resultadosExame.has(chave) && !/^Há ou houve outros trabalhadores/i.test(rotulo || '') && !listaPadrao) continue;

  const select = document.createElement('select');
  select.className = 'input';
  select.setAttribute('aria-label', { sexo: 'Sexo', gestante: 'Gestante', raca: 'Raça/cor' }[chave] || rotulo || chave);
  select.add(new Option('Selecione', ''));
  select.options[0].disabled = true;
  const opcoes = new Map();
  for (const chip of chips) {
    if (opcoes.has(chip.dataset.value)) continue;
    opcoes.set(chip.dataset.value, chip);
    select.add(new Option(chip.textContent.trim(), chip.dataset.value));
  }
  select.addEventListener('change', () => opcoes.get(select.value)?.click());
  grupo.after(select);
  grupo.style.display = 'none';

  function sincronizar() {
    select.value = chips.find(chip => chip.classList.contains('selected'))?.dataset.value || '';
    for (const opcao of [...select.options].slice(1)) {
      opcao.disabled = opcoes.get(opcao.value).disabled;
    }
    select.disabled = chips.every(chip => chip.disabled);
  }
  new MutationObserver(sincronizar).observe(grupo, {
    attributes: true, subtree: true, attributeFilter: ['class', 'disabled', 'aria-pressed']
  });
  sincronizar();
}
for (const secao of root.querySelectorAll('[data-visat-secao-complementar]')) {
  const titulo = secao.querySelector(':scope > .screen-title');
  if (!titulo) continue;
  const subtitulo = document.createElement('h3');
  subtitulo.className = 'screen-title draft-subtitulo';
  subtitulo.textContent = titulo.textContent;
  titulo.replaceWith(subtitulo);
}
for (const [indice, opcoes] of [...root.querySelectorAll('[data-chips]')].entries()) {
  if (opcoes.querySelectorAll('.chip').length > 4) opcoes.classList.add('draft-opcoes');
  const rotulo = opcoes.previousElementSibling;
  if (rotulo?.classList.contains('field-label')) {
    if (!rotulo.id) rotulo.id = 'opcoes-visat-' + indice;
    opcoes.setAttribute('role', 'group');
    opcoes.setAttribute('aria-labelledby', rotulo.id);
  }
}
root.querySelectorAll('details:not(.visat-detalhes-empregador)').forEach(d=>d.open=true);
for (const tela of root.querySelectorAll('.screen:not(.visat-tela-final)')) {
  const titulo = tela.querySelector(':scope > .screen-title');
  if (!titulo) continue;
  const cabecalho = document.createElement('header');
  cabecalho.className = 'draft-card-head';
  const numero = document.createElement('span');
  numero.className = 'draft-card-number';
  numero.setAttribute('aria-hidden', 'true');
  numero.textContent = tela.dataset.screen.padStart(2, '0');
  const texto = document.createElement('div');
  const subtitulo = tela.querySelector(':scope > .screen-sub');
  titulo.before(cabecalho);
  cabecalho.append(numero, texto);
  texto.append(titulo);
  if (subtitulo) texto.append(subtitulo);
}
};
(function () {
  const original = window.aplicarLayoutRascunho;
  window.aplicarLayoutRascunho = function (root) {
    original(root);
    for (const aviso of root.querySelectorAll('.top-bar .hospital-alert-container')) {
      if (aviso.textContent.trim().startsWith('Ao concluir,')) aviso.remove();
    }
  };
})();

// ===== Fim da ficha "congelado" no Google Sites =====
// Ao chegar ao fim da ficha, ela não se move mais: a rolagem passa para a página do Sites (só o rodapé sobe e desce).
// Na volta, a página desce primeiro até a borda inferior do quadro sair da tela; só então a ficha volta a rolar.
// O quadro é de outro domínio: a posição do quadro na tela vem de um IntersectionObserver em uma marca fixa
// na borda inferior do quadro (visível = rodapé do Sites aparecendo abaixo da ficha).
(function congelarFimDaFicha() {
  if (!document.documentElement.classList.contains('visat-em-quadro') || !('IntersectionObserver' in window)) return;
  let bordaVisivel = false;
  let marca;
  function rolagem() {
    return document.body && document.body.classList.contains('modo-formulario-acidente') ? document.getElementById('principal') : null;
  }
  function atualizar() {
    const el = rolagem();
    if (!el) return;
    const noFim = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    el.classList.toggle('visat-fim-congelado', bordaVisivel && noFim);
  }
  function iniciar() {
    if (marca) return;
    marca = document.createElement('div');
    marca.setAttribute('aria-hidden', 'true');
    marca.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:2px;pointer-events:none;opacity:0;';
    document.body.appendChild(marca);
    new IntersectionObserver(entradas => {
      bordaVisivel = entradas.some(e => e.isIntersecting && e.intersectionRatio > 0);
      atualizar();
    }, { threshold: [0, 0.5, 1] }).observe(marca);
    document.addEventListener('scroll', atualizar, true);
    ['click', 'change', 'input', 'keyup'].forEach(tipo => document.addEventListener(tipo, () => requestAnimationFrame(atualizar), true));
    window.addEventListener('resize', atualizar);
    if ('ResizeObserver' in window) {
      new ResizeObserver(atualizar).observe(document.body);
    }
    if ('MutationObserver' in window) {
      new MutationObserver(atualizar).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
  }
  if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
})();

;
/* Tabela "Como ocorreu" × CID-10 da causa do acidente (campo 54 da ficha do Sinan).
 * Fonte: planilha VISAT "Tabela Como ocorreu × CID-10 da causa do acidente" (aba Causas, 17/11/2026).
 * Cada linha: [forma, detalhe, CID de 3 caracteres, título oficial da CID-10]. "Outro" = A revisar (a VISAT codifica). */
window.VISAT_CAUSAS = [["Queda","No mesmo nível – escorregão ou tropeção","W01","Queda no mesmo nível por escorregão, tropeção ou passos em falsos [traspés]"],["Queda","No mesmo nível – outra forma","W18","Outras quedas no mesmo nível"],["Queda","Em ou de escada ou degrau","W10","Queda em ou de escadas ou degraus"],["Queda","Em ou de escada de mão","W11","Queda em ou de escadas de mão"],["Queda","De andaime","W12","Queda em ou de um andaime"],["Queda","De telhado, laje, edifício ou outra estrutura","W13","Queda de ou para fora de edifícios ou outras estruturas"],["Queda","De outro nível (veículo parado, máquina, plataforma, vala)","W17","Outras quedas de um nível a outro"],["Queda","Não sabe informar","W19","Queda sem especificação"],["Corte ou perfuração","Vidro","W25","Contato com vidro cortante"],["Corte ou perfuração","Faca","W26","Contato com faca, espada e punhal"],["Corte ou perfuração","Ferramenta manual sem motor (estilete, tesoura, serrote)","W27","Contato com ferramentas manuais sem motor"],["Corte ou perfuração","Ferramenta manual com motor (serra, esmerilhadeira, furadeira)","W29","Contato com outros utensílios manuais e aparelhos domésticos equipados com motor"],["Corte ou perfuração","Roçadeira ou cortador de grama motorizado","W28","Contato com segadeira motorizada para cortar ou aparar a grama"],["Corte ou perfuração","Prego, farpa ou objeto que penetrou na pele","W45","Penetração de corpo ou objeto estranho através da pele"],["Corpo estranho no olho","Partícula, cavaco, poeira ou fragmento no olho","W44","Penetração de corpo estranho no ou através de olho ou orifício natural"],["Prensamento ou esmagamento","Entre objetos (porta, carga, peças)","W23","Apertado, colhido, comprimido ou esmagado dentro de ou entre objetos"],["Prensamento ou esmagamento","Em máquina (prensa, cilindro, misturador, serra fita)","W31","Contato com outras máquinas e com as não especificadas"],["Prensamento ou esmagamento","Em máquina agrícola","W30","Contato com maquinaria agrícola"],["Prensamento ou esmagamento","Em elevador, polia, correia ou esteira","W24","Contato com elevadores e instrumentos de transmissão, não classificados em outra parte"],["Impacto","Atingido por objeto que caiu, foi lançado ou projetado","W20","Impacto causado por objeto lançado, projetado ou em queda"],["Impacto","Bateu contra objeto, estrutura ou equipamento","W22","Impacto acidental ativo ou passivo causado por outros objetos"],["Impacto","Soterramento ou desmoronamento de terra","W77","Risco a respiração devido a desmoronamento, queda de terra e de outras substâncias"],["Esforço excessivo","Levantamento ou movimentação de peso, movimento brusco","X50","Excesso de exercícios e movimentos vigorosos ou repetitivos"],["Queimadura","Incêndio em edificação","X00","Exposição a fogo não-controlado em um edifício ou outro tipo de construção"],["Queimadura","Combustão de produto inflamável (álcool, gasolina, solvente)","X04","Exposição a combustão de substância muito inflamável"],["Queimadura","Outro fogo ou chama","X08","Exposição a outro tipo especificado de fumaça, fogo ou chamas"],["Queimadura","Óleo, gordura ou alimento quente","X10","Contato com bebidas, alimentos, gordura e óleo de cozinha quentes"],["Queimadura","Outro líquido quente","X12","Contato com outros líquidos quentes"],["Queimadura","Vapor ou gás quente","X13","Contato com vapor d'água e com vapores quentes"],["Queimadura","Motor, máquina ou ferramenta quente","X17","Contato com motores, máquinas e ferramentas quentes"],["Queimadura","Metal quente (solda, fundição)","X18","Contato com outros metais quentes"],["Explosão","Caldeira","W35","Explosão ou ruptura de caldeira"],["Explosão","Cilindro de gás","W36","Explosão ou ruptura de cilindro de gás"],["Explosão","Pneu, tubulação ou mangueira pressurizados","W37","Explosão ou ruptura de pneumático, tubulação ou mangueira, pressurizados"],["Explosão","Outros materiais","W40","Explosão de outros materiais"],["Exposição química","Contato com produto corrosivo (ácido, soda, cal) – queimadura química","X49","Envenenamento [intoxicação] acidental por e exposição a outras substâncias químicas nocivas e às não especificadas"],["Choque elétrico","Rede ou linha de transmissão de energia","W85","Exposição a linhas de transmissão de corrente elétrica"],["Choque elétrico","Equipamento, tomada ou instalação elétrica","W86","Exposição a outra corrente elétrica especificada"],["Choque elétrico","Não sabe informar","W87","Exposição a corrente elétrica não especificada"],["Choque elétrico","Raio","X33","Vítima de raio"],["Trânsito ou atropelamento","A pé – atropelado por moto","V02","Pedestre traumatizado em colisão com um veículo a motor de duas ou três rodas"],["Trânsito ou atropelamento","A pé – atropelado por carro","V03","Pedestre traumatizado em colisão com um automóvel [carro], \"pick up\" ou caminhonete"],["Trânsito ou atropelamento","A pé – atropelado por caminhão ou ônibus","V04","Pedestre traumatizado em colisão com um veículo de transporte pesado ou com um ônibus"],["Trânsito ou atropelamento","Moto – colisão com carro","V23","Motociclista traumatizado em colisão com um automóvel [carro], \"pick up\" ou caminhonete"],["Trânsito ou atropelamento","Moto – colisão com caminhão ou ônibus","V24","Motociclista traumatizado em colisão com um veículo de transporte pesado ou um ônibus"],["Trânsito ou atropelamento","Moto – colisão com objeto fixo ou parado","V27","Motociclista traumatizado em colisão com um objeto fixo ou parado"],["Trânsito ou atropelamento","Moto – queda ou acidente sem colisão","V28","Motociclista traumatizado em um acidente de transporte sem colisão"],["Trânsito ou atropelamento","Moto – outro ou não especificado","V29","Motociclista traumatizado em outros acidentes de transporte e em acidentes de transporte não especificados"],["Trânsito ou atropelamento","Bicicleta – queda ou acidente sem colisão","V18","Ciclista traumatizado em um acidente de transporte sem colisão"],["Trânsito ou atropelamento","Bicicleta – outro ou não especificado","V19","Ciclista traumatizado em outros acidentes de transporte e em acidentes de transporte não especificados"],["Trânsito ou atropelamento","Carro – colisão com carro","V43","Ocupante de um automóvel [carro] traumatizado em colisão com um automóvel [carro], \"pick up\" ou caminhonete"],["Trânsito ou atropelamento","Carro – outro ou não especificado","V49","Ocupante de um automóvel [carro] traumatizado em outros acidentes de transporte e em acidentes de transporte não especificados"],["Trânsito ou atropelamento","Caminhão – outro ou não especificado","V69","Ocupante de um veículo de transporte pesado traumatizado em outros acidentes de transporte não especificados"],["Trânsito ou atropelamento","Ônibus – outro ou não especificado","V79","Ocupante de um ônibus traumatizado em outros acidentes de transporte e em acidentes de transporte não especificados"],["Trânsito ou atropelamento","Empilhadeira ou outro veículo industrial","V83","Ocupante de um veículo especial a motor usado principalmente em áreas industriais traumatizado em um acidente de transporte"],["Trânsito ou atropelamento","Tipo de veículo não informado","V89","Acidente com um veículo a motor ou não-motorizado, tipo(s) de veículo(s) não especificado(s)"],["Agressão","Força corporal (soco, empurrão, chute)","Y04","Agressão por meio de força corporal"],["Agressão","Objeto cortante ou penetrante","X99","Agressão por meio de objeto cortante ou penetrante"],["Agressão","Objeto contundente","Y00","Agressão por meio de um objeto contundente"],["Agressão","Arma de fogo","X95","Agressão por meio de disparo de outra arma de fogo ou de arma não especificada"],["Agressão","Outro meio ou não especificado","Y09","Agressão por meios não especificados"],["Animal","Mordedura ou golpe de cão","W54","Mordedura ou golpe provocado por cão"],["Animal","Outro mamífero (cavalo, gado, gato)","W55","Mordedura ou golpe provocado por outros animais mamíferos"],["Animal","Serpente","X20","Contato com serpentes e lagartos venenosos"],["Animal","Aranha","X21","Contato com aranhas venenosas"],["Animal","Escorpião","X22","Contato com escorpiões"],["Animal","Abelha ou vespa","X23","Contato com abelhas, vespas e vespões"],["Calor ou frio excessivo","Calor do sol ou do ambiente natural","X30","Exposição a calor natural excessivo"],["Calor ou frio excessivo","Calor de fonte artificial (forno, câmara quente)","W92","Exposição a um calor excessivo de origem artificial"],["Calor ou frio excessivo","Frio de fonte artificial (câmara fria)","W93","Exposição a um frio excessivo de origem artificial"],["Outro","Descrever no campo de texto (a VISAT recodifica)","X58","Exposição a outros fatores especificados"]];

;
// Regras de conferência das fichas da réplica privada.
const revisaoVisat = (() => {
  const diaMs = 86400000;
  function tempoEntre(inicio, fim, unidade) {
    const dias = (fim - inicio) / diaMs;
    if (unidade === 'Dia') return dias;
    if (unidade === 'Hora') return (dias + 1) * 24 - 1; // Os campos de data não informam a hora.
    const anos = fim.getUTCFullYear() - inicio.getUTCFullYear();
    const meses = anos * 12 + fim.getUTCMonth() - inicio.getUTCMonth()
      - Number(fim.getUTCDate() < inicio.getUTCDate());
    return unidade === 'Mês' ? meses : Math.floor(meses / 12);
  }

  // Sem nascimento, a idade manual representa unidades completas. Use o
  // limite superior desse intervalo para evitar um bloqueio por arredondamento.
  function limiteManual(idade, origem, unidade, referencia) {
    if (origem === unidade) return idade;
    const fim = new Date(referencia);
    if (!Number.isFinite(fim.getTime())) return undefined;
    let primeiroDia;
    if (origem === 'Ano' || origem === 'Mês') {
      const meses = (idade + 1) * (origem === 'Ano' ? 12 : 1);
      const mesLimite = fim.getUTCMonth() - meses;
      const ultimoDia = new Date(Date.UTC(fim.getUTCFullYear(), mesLimite + 1, 0)).getUTCDate();
      primeiroDia = new Date(Date.UTC(fim.getUTCFullYear(), mesLimite,
        Math.min(fim.getUTCDate(), ultimoDia) + 1));
    } else {
      const dias = origem === 'Hora' ? Math.floor(idade / 24) : idade;
      primeiroDia = new Date(fim.getTime() - dias * diaMs);
    }
    return tempoEntre(primeiroDia, fim, unidade);
  }

  function exposicoes(root, referencia) {
    const nascimento = root.querySelector('#sinan-nasc').value;
    const idade = root.querySelector('#sinan-idade');
    const unidadeIdade = root.querySelector('#sinan-idade-un').value;
    const erros = [];
    const avisos = [];
    const campos = root.querySelectorAll('input:is([data-key="tempoTabaco"], [data-key="tabacoValor"], [data-key="expTempo"], [data-key="tempoExp"], [data-key="agenteValor"], [data-key="tempoExposicao"])');
    for (const campo of campos) {
      const tabaco = /tabaco/i.test(campo.dataset.key);
      const nome = tabaco ? 'Tempo de exposição ao tabaco' : 'Tempo de exposição ao fator de risco no trabalho';
      const unidade = campo.closest('.unit-row')?.querySelector('select')?.value;
      if (!unidade) continue;
      const temDatas = nascimento >= '1900-01-01' && referencia >= nascimento;
      let max;
      if (temDatas) {
        max = tempoEntre(new Date(nascimento), new Date(referencia), unidade);
      } else if (!nascimento && idade.value && idade.validity.valid) {
        max = limiteManual(Number(idade.value), unidadeIdade, unidade, referencia);
      }
      if (max === undefined) campo.removeAttribute('max');
      else campo.max = max;
      let mensagem = '';
      const n = campo.valueAsNumber;
      if (!campo.closest('[hidden]') && (campo.value || campo.validity.badInput)) {
        if (!Number.isInteger(n) || n < 0) mensagem = nome + ' deve ser um número inteiro igual ou superior a zero.';
        else if (n > max) mensagem = nome + ' ultrapassa a idade da pessoa. Confira o valor e a unidade.';
        else if (temDatas && max > 0 && n > 0 && n === max) avisos.push({campo, mensagem: nome + ' corresponde à idade inteira da pessoa. Confira o início da exposição e a unidade.'});
      }
      campo.setCustomValidity(mensagem);
      campo.setAttribute('aria-invalid', String(Boolean(mensagem)));
      let ajuda = campo.parentElement.parentElement.querySelector('[data-aviso-exposicao]');
      if (!ajuda && mensagem) {
        ajuda = document.createElement('small');
        ajuda.dataset.avisoExposicao = '';
        ajuda.className = 'field-help';
        ajuda.setAttribute('role','status');
        campo.parentElement.after(ajuda);
      }
      if (ajuda && ajuda.textContent !== mensagem) ajuda.textContent = mensagem;
      if (mensagem) erros.push({campo, rotulo: mensagem, tela: Number(campo.closest('.screen').dataset.screen)});
    }
    return {erros, avisos};
  }

  function avisosCaso(root, valores) {
    const avisos = [];
    const ocupacao = root.querySelector('[data-key="ocupacao"]');
    // Famílias selecionadas de profissões de nível superior da CBO.
    const graduacao = /^(?:223[2456789]|225[123]|214[1-9]|2410|234[1-9]|2515|2516)\s*-?\s*\d{2}\b/;
    if (graduacao.test(ocupacao?.value.trim() || '') &&
        /^(Analfabeto|[145]ª|Ensino fundamental|Ensino médio|Ensino superior incompleto)/i.test(valores.escolaridade || '')) {
      avisos.push({campo: ocupacao, mensagem: 'Confira a ocupação (CBO) e a escolaridade. A família ocupacional indicada é de nível superior.'});
    }
    if (!root.querySelector('[data-chips="parteCorpo"]')) return avisos;
    const cid = root.querySelector('[data-key="cid"]');
    const codigo = cid?.value.toUpperCase().trim().match(/^([ST]\d{2})/);
    if (!codigo) return avisos;
    const grupos = { S0:'cabeça', S1:'pescoço', S2:'tórax', S3:'abdome', S4:'superior', S5:'superior',
      S6:'superior', S7:'inferior', S8:'inferior', S9:'inferior', T15:'cabeça', T26:'cabeça' };
    const regiao = grupos[codigo[1]] || grupos[codigo[1].slice(0,2)];
    if (!regiao) return avisos;
    const partes = { 'Olho':'cabeça', 'Cabeça':'cabeça', 'Pescoço':'pescoço', 'Tórax':'tórax', 'Abdome':'abdome',
      'Mão':'superior', 'Membro superior':'superior', 'Pé':'inferior', 'Membro inferior':'inferior' };
    const selecionada = partes[valores.parteCorpo];
    if (selecionada && selecionada !== regiao)
      avisos.push({campo: cid, mensagem: 'Confira o CID da lesão ' + codigo[1] + ' e a parte do corpo indicada (' + valores.parteCorpo + '). As regiões registradas são diferentes.'});
    if (valores.comoOcorreu === 'Corpo estranho no olho' && (regiao !== 'cabeça' || selecionada && selecionada !== 'cabeça'))
      avisos.push({campo: root.querySelector('[data-chips="comoOcorreu"]'), mensagem: 'A forma de ocorrência indica corpo estranho no olho. Confira o CID e a parte do corpo atingida.'});
    // Somente expressões inequívocas de lesão num único segmento.
    const texto = (valores.atividade || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const locais = {pe:'inferior', tornozelo:'inferior', joelho:'inferior', perna:'inferior', mao:'superior',
      punho:'superior', braco:'superior', cotovelo:'superior', olho:'cabeça', cabeca:'cabeça'};
    const exp = /\b(?:fratura|ferimento|corte|queimadura|contusao|lesao|amputacao) (?:d[ao]|n[ao]) (pe|tornozelo|joelho|perna|mao|punho|braco|cotovelo|olho|cabeca)\b/g;
    const descritas = new Set(Array.from(texto.matchAll(exp), m => locais[m[1]]));
    if (descritas.size === 1 && !descritas.has(regiao) && !/\b(sem|nao|nega|descartad\w*)\b/.test(texto))
      avisos.push({campo: root.querySelector('[data-key="atividade"]'), mensagem: 'A descrição menciona uma lesão em região diferente daquela indicada pelo CID. Confira os dois campos.'});
    return avisos;
  }
  return {exposicoes, avisosCaso};
})();

;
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
    tipo.options[2].text = 'Cadastro do empregador';
    tipo.parentElement.classList.add('visat-dado-interno');
    const doc = criarCampo(area, grade, principal ? 'cnpjPrincipal' : 'cnpj', 'CNPJ');
    const aviso = avisar(doc, 'avisoDocumento');
    function checar() {
      const rotulo = tipo.value || 'CNPJ';
      const erro = doc.value.trim() && !documentoValido(doc.value, rotulo) ? 'Documento inválido. Confira os dígitos.' : '';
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
      doc.parentElement.querySelector('label').textContent = cpf ? 'CPF do empregador pessoa física' : tipo.value === 'CAEPF' ? 'Documento do empregador' : tipo.value;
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

  function agruparEndereco(destino, rotulo, primeiro, segundo) {
    const grupo = document.createElement('div');
    grupo.className = 'visat-par-endereco';
    grupo.setAttribute('role','group');
    grupo.setAttribute('aria-label', rotulo);
    grupo.append(primeiro.parentElement, segundo.parentElement);
    destino.append(grupo);
  }

  function endereco(area, grade, sufixo, descricao, complementos = grade, rotuloMunicipio = 'Município – UF') {
    const campo = (chave, rotulo, destino, opcoes) => criarCampo(area, destino, chave+sufixo, rotulo, opcoes, rotulo + ' ' + descricao);
    const uf = campo('uf','UF',grade,ufs);
    uf.value = 'SC';
    uf.dataset.visatPadrao = '1';
    const mun = campo('mun','Município',grade);
    const combinado = grade !== complementos;
    const sigla = document.createElement('span');
    if (combinado) {
      uf.parentElement.classList.add('visat-dado-interno');
      mun.parentElement.querySelector('label').textContent = rotuloMunicipio;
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
    const rua = campo('end','Logradouro',complementos);
    const numero = campo('num','Número',complementos);
    numero.dataset.enderecoNumero = '';
    const bairro = campo('bairro','Bairro',complementos);
    if (combinado) {
      agruparEndereco(complementos, 'CEP e bairro', cep, bairro);
      agruparEndereco(complementos, 'Logradouro e número', rua, numero);
    }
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

  function atividade(area, grade, complementos, principal, doc, rotulo) {
    const sufixo = principal ? 'Principal' : '';
    const sub = criarCampo(area, grade, 'cnaeSubclasse'+sufixo, rotulo, null, 'Atividade econômica (CNAE 2.3)');
    const sinan = criarCampo(area, complementos, 'cnae'+sufixo, 'CNAE da ficha SINAN');
    sinan.parentElement.classList.add('visat-dado-interno');
    sub.placeholder = 'Código ou palavra';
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
    validadores.set(sub, () => {
      if (!sub.value.trim()) return 'Informe a atividade econômica (CNAE 2.3).';
      return sub.value.trim() && !escolhido() ? 'Selecione uma subclasse da tabela CNAE 2.3.' : '';
    });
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
    return sub;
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

  function entradaDocumento(grade, doc, titulo) {
    const secao = grade.parentElement;
    const tipo = secao.querySelector('[data-key^="tipoDocumento"]');
    const caixa = document.createElement('div');
    const busca = document.createElement('input');
    busca.id = doc.id + '-busca';
    busca.dataset.buscaUnificada = '';
    busca.className = 'input input-lg';
    busca.autocomplete = 'off';
    busca.placeholder = 'CNPJ ou CPF';
    const rotulo = document.createElement('label');
    rotulo.htmlFor = busca.id;
    rotulo.className = 'field-label';
    rotulo.textContent = titulo;
    caixa.append(rotulo,busca);
    grade.append(caixa);
    const estado = avisar(busca,'estadoBusca');
    const escolhas = document.createElement('div');
    escolhas.setAttribute('role','group');
    escolhas.setAttribute('aria-label','Confirmar tipo de documento');
    escolhas.hidden = true;
    caixa.append(escolhas);
    let pendencia = '';
    doc.addEventListener('input', () => {
      if (document.activeElement !== busca && !pendencia) busca.value = doc.value;
    });
    doc.addEventListener('visat:empresa-selecionada', () => {
      busca.value = doc.value;
      pendencia = '';
      estado.textContent = '';
      escolhas.hidden = true;
      busca.removeAttribute('aria-invalid');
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
      escolhas.hidden = modo !== 'confirmar';
      pendencia = ['invalido','nome'].includes(modo) ? 'Número inválido. Confira os dígitos.' :
        modo === 'incompleto' ? 'Documento incompleto' :
        modo === 'confirmar' ? 'Este documento é um CNPJ?' : '';
      estado.textContent = pendencia;
      busca.setAttribute('aria-invalid',String(Boolean(pendencia)));
      if (modo === 'CPF' || modo === 'CAEPF' || modo === 'CNPJ') {
        gravar(id.n,modo);
        busca.value = doc.value;
      } else if (doc.value) {
        gravar('', 'CNPJ');
      }
    }
    for (const t of ['CNPJ','CAEPF']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t === 'CNPJ' ? 'Sim' : 'Não';
      b.addEventListener('click',()=>tratar(t));
      escolhas.append(b);
    }
    busca.addEventListener('input',()=>tratar());
    busca.addEventListener('blur',()=>{
      if (!pendencia && doc.value) busca.value = doc.value;
    });
    validadores.set(busca,()=>pendencia);
    busca.dataset.visatEmpregador = '1';
    secao.addEventListener('visat:restaurar-bloco',()=>{
      pendencia = '';
      estado.textContent = '';
      escolhas.hidden = true;
      busca.removeAttribute('aria-invalid');
      tipo.dispatchEvent(new Event('visat:reiniciar'));
      busca.value = doc.value;
    });
    return busca;
  }

  function empresa(area, grade, principal) {
    const complementos = document.createElement('div');
    complementos.className = grade.className + ' visat-endereco-empregador';
    grade.classList.add('visat-empregador-linha-principal');
    grade.after(complementos);

    const rotulosFicha = !principal && area.closest('[data-visat-ficha-digital]');
    const nome = criarCampo(area, grade, principal ? 'empresaPrincipal' : 'empresa',
      rotulosFicha ? 'Nome da empresa ou empregador' : 'Nome da empresa ou empregador');
    nome.placeholder = 'Nome fantasia ou razão social';
    const doc = documento(area, complementos, principal);
    doc.parentElement.classList.add('visat-documento-armazenado');
    entradaDocumento(grade, doc, 'CNPJ ou CPF');
    const cnae = atividade(area, grade, complementos, principal, doc, rotulosFicha ? 'Atividade Econômica (CNAE)' : 'CNAE');
    if (!principal) {
      const adicionais = document.createElement('div');
      adicionais.className = 'visat-empregador-adicionais';
      complementos.after(adicionais);
      const secundario = criarCampo(area, complementos, 'cnaeSecundario', 'Atividades secundárias do CNPJ', []);
      secundario.options[0].text = 'Usar se a atividade da pessoa for outra';
      secundario.disabled = true;
      secundario.parentElement.dataset.visatSomenteTela = '';
      const outras = document.createElement('details');
      outras.className = 'visat-outras-atividades visat-detalhes-empregador';
      const titulo = document.createElement('summary');
      titulo.textContent = 'A pessoa trabalha em outra atividade desta empresa?';
      outras.append(titulo,secundario.parentElement);
      cnae.parentElement.append(outras);
      function mostrarOutras() {
        outras.hidden = secundario.disabled || secundario.options.length < 2;
        if (outras.hidden) outras.open = false;
      }
      new MutationObserver(mostrarOutras).observe(secundario,{childList:true,attributes:true,attributeFilter:['disabled']});
      mostrarOutras();
      for (const [key,label] of [['situacaoCadastral','Situação cadastral'],['matrizFilial','Matriz ou filial']]) {
        const info = criarCampo(area, adicionais, key, label);
        info.readOnly = true;
        info.parentElement.hidden = true;
        doc.addEventListener('visat:cadastro-empregador', () => { info.parentElement.hidden = !info.value; });
      }
    }
    if (principal) return;
    endereco(area, grade, 'Emp', 'da empresa',
      complementos, rotulosFicha ? 'Município/UF local de trabalho' : 'Município – UF');
    const tel = criarCampo(area, complementos, 'telEmp','Telefone da empresa');
    tel.type = 'tel';
    return complementos;
  }

  function montar(area, grupo) {
    const empregador = criarSecao(grupo, 'empregador', 'Empresa ou empregador');
    const complementos = empresa(area, empregador, false);
    const terceirizada = criarCampo(area, complementos, 'terceirizada','Empregador terceirizado?', ['Sim','Não','Não se aplica','Ignorado']);
    const principal = criarSecao(grupo, 'principal', 'Empresa principal (contratante)', 'terceirizada=Sim');
    empresa(area, principal, true);
    if (area.closest('[data-visat-ficha-digital]')) {
      const codigos = { Sim: 1, 'Não': 2, 'Não se aplica': 3, Ignorado: 9 };
      for (const opcao of terceirizada.options) {
        if (opcao.value) opcao.textContent = codigos[opcao.value] + ' - ' + opcao.value;
      }
    } else {
      botoesVinculo(terceirizada);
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

;
// Remove somente as chaves de rascunho criadas por versões anteriores do VISAT.
try {
  const chavesLegadas = ['acidente', 'obito', 'biologico', 'cancer', 'dermatose', 'voz', 'lerdort', 'pair', 'pneumo', 'mental']
    .map(agravo => 'notificacao-' + agravo + '-v1-inline');
  chavesLegadas.push('visat-notificante-v1');
  chavesLegadas.forEach(chave => window.localStorage.removeItem(chave));
} catch (erro) {
  // O formulário funciona mesmo quando o navegador bloqueia o armazenamento.
}
window.addEventListener('pageshow', evento => {
  if (evento.persisted) window.location.reload();
});

const VISAT_MODELO = 'Modelo VISAT 2026.11-2';
const VISAT_EMAIL = 'saudetrab.sms.pmf@floripa.sc.gov.br';
const VISAT_HOMOLOGACAO = (() => {
  try { return new URLSearchParams(window.location.search).has('homologacao'); } catch { return false; }
})();

function criarCampo(chave, rotulo, tipo = 'text', opcoes = []) {
  const caixa = document.createElement('div');
  const label = document.createElement('label');
  const campo = document.createElement(opcoes.length ? 'select' : 'input');
  campo.className = 'input input-lg';
  campo.id = 'visat-' + chave;
  campo.dataset.key = chave;
  if (opcoes.length) campo.add(new Option('Selecione', ''));
  opcoes.forEach(opcao => campo.add(new Option(opcao)));
  if (!opcoes.length) campo.type = tipo;
  label.className = 'field-label';
  label.htmlFor = campo.id;
  label.textContent = rotulo;
  caixa.append(label, campo);
  return caixa;
}

// Ajustes do modelo único VISAT (decisões de 17/11/2026), comuns a todas as fichas.
function aplicarAjustesVisat(root, options) {
  const caixaDe = el => el ? (el.closest('.unit-row')?.parentElement || el.parentElement) : null;
  function novoBloco(html) {
    const div = document.createElement('div');
    div.innerHTML = html.trim();
    return div.firstElementChild;
  }
  // 1. Aplicativo: só em Acidente de trabalho (inclui óbito), LER/DORT e Transtornos mentais.
  const comAplicativo = ['form-acidente-template', 'form-lerdort-template', 'form-mental-template'];
  const plataforma = root.querySelector('[data-key="plataformaDigital"]');
  if (plataforma) {
    const caixa = caixaDe(plataforma);
    if (!comAplicativo.includes(options.templateId)) {
      caixa.remove();
    } else if (!root.querySelector('[data-chips="tipoAplicativo"]')) {
      caixa.querySelector('.field-label').textContent = 'Trabalha por aplicativo?';
      const tipo = novoBloco(`<div data-show-when="plataformaDigital=Sim" data-visat-peso="4" hidden>
        <span class="field-label">Tipo de aplicativo</span>
        <div class="chip-grid" data-chips="tipoAplicativo" data-multi="true" data-summary="Tipo de aplicativo">
          <button type="button" class="chip" data-value="Transporte de passageiros">Transporte de passageiros</button>
          <button type="button" class="chip" data-value="Táxi por aplicativo">Táxi por aplicativo</button>
          <button type="button" class="chip" data-value="Entrega de comida ou produtos">Entrega de comida ou produtos</button>
          <button type="button" class="chip" data-value="Serviços gerais ou profissionais">Serviços gerais ou profissionais</button>
        </div>
      </div>`);
      const qual = novoBloco(`<div data-show-when="plataformaDigital=Sim" data-visat-peso="2" hidden data-visat-opcional>
        <label class="field-label" for="visat-qualAplicativo">Qual aplicativo?</label>
        <input class="input input-lg" id="visat-qualAplicativo" type="text" data-key="qualAplicativo" placeholder="Ex.: Uber, 99, iFood, Rappi, Keeta, Lalamove, Loggi">
      </div>`);
      caixa.after(tipo, qual);
    }
  }
  // 2. Servidor público: local de atuação, com CEP e endereço (o CNPJ e o endereço da empresa continuam os do órgão).
  const situacao = root.querySelector('[data-key="situacao"]');
  if (situacao && !root.querySelector('[data-key="localAtuacao"]')) {
    const servidor = 'situacao=Servidor público estatutário|Servidor público celetista';
    caixaDe(situacao).after(
      novoBloco(`<div data-show-in="${servidor}" hidden data-visat-opcional>
        <label class="field-label" for="visat-localAtuacao">Local de atuação (unidade, setor ou órgão)</label>
        <input class="input input-lg" id="visat-localAtuacao" type="text" data-key="localAtuacao" placeholder="Ex.: CS Tapera – sala de vacina">
      </div>`),
      novoBloco(`<div data-show-in="${servidor}" hidden data-visat-opcional>
        <label class="field-label" for="visat-cepAtuacao">CEP do local de atuação</label>
        <input class="input input-lg" id="visat-cepAtuacao" type="text" inputmode="numeric" maxlength="9" data-key="cepAtuacao" placeholder="00000-000">
      </div>`),
      novoBloco(`<div data-show-in="${servidor}" hidden data-visat-opcional>
        <label class="field-label" for="visat-enderecoAtuacao">Endereço do local de atuação</label>
        <input class="input input-lg" id="visat-enderecoAtuacao" type="text" data-key="enderecoAtuacao" placeholder="Rua, número, bairro, município">
      </div>`)
    );
    // CEP do local de atuação completa o endereço (ViaCEP).
    const cepAtuacao = root.querySelector('#visat-cepAtuacao');
    const endAtuacao = root.querySelector('#visat-enderecoAtuacao');
    let consultaCep = 0;
    cepAtuacao.addEventListener('input', async () => {
      const numero = cepAtuacao.value.replace(/\D/g, '').slice(0, 8);
      cepAtuacao.value = numero.length > 5 ? numero.slice(0, 5) + '-' + numero.slice(5) : numero;
      const atual = ++consultaCep;
      if (numero.length !== 8) return;
      try {
        const resposta = await fetch('https://viacep.com.br/ws/' + numero + '/json/', { credentials: 'omit', referrerPolicy: 'no-referrer' });
        const d = await resposta.json();
        if (atual !== consultaCep || d.erro) return;
        endAtuacao.value = [d.logradouro, d.bairro, [d.localidade, d.uf].filter(Boolean).join('/')].filter(Boolean).join(', ');
        endAtuacao.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (erro) { /* preenchimento manual */ }
    });
  }
  // 3a. Ficha de distúrbio de voz: CAT emitida? (decisão VISAT 17/11/2026), antes das informações complementares.
  if (options.templateId === 'form-voz-template' && !root.querySelector('[data-chips="cat"]')) {
    const catVoz = novoBloco(`<div>
      <span class="field-label">CAT emitida?</span>
      <div class="chip-grid" data-chips="cat" data-single="true" data-summary="CAT emitida?">
        <button type="button" class="chip" data-value="Sim">Sim</button>
        <button type="button" class="chip" data-value="Não">Não</button>
        <button type="button" class="chip" data-value="Não se aplica">Não se aplica</button>
        <button type="button" class="chip" data-value="Ignorado">Ignorado</button>
      </div>
    </div>`);
    const referencia = caixaDe(root.querySelector('[data-key="observacoes"]')) || caixaDe(root.querySelector('[data-key="relacaoTrabalho"]'));
    if (referencia) referencia.before(catVoz);
  }
  // 3. CAT = Não: orientação com o caminho oficial.
  root.querySelectorAll('[data-chips="cat"]').forEach(grupo => {
    const caixa = grupo.parentElement;
    const cias = criarCampo('cias', 'CIAS emitida? (estatutário da PMF)', 'text', ['Sim', 'Não', 'Não se aplica', 'Ignorado']);
    cias.dataset.visatOpcional = '';
    cias.dataset.showIn = 'situacao=Servidor público estatutário|Ignorado';
    cias.hidden = true;
    cias.querySelector('select').dataset.summary = 'CIAS emitida (PMF)';
    caixa.after(cias);
    caixa.after(novoBloco(`<div data-show-when="cat=Não" hidden data-visat-aviso-cat class="highlight-box">
      <p><strong>A CAT ainda pode ser feita.</strong> Se a empresa não registrou, o próprio trabalhador, um familiar, o sindicato, o médico ou uma autoridade pública podem registrar. Nesses casos não há prazo, e o serviço é gratuito.</p>
      <details><summary>Saiba mais</summary><p>A CAT registra o acidente ou a doença do trabalho no INSS. A empresa deve comunicar até o dia útil seguinte (imediatamente em caso de óbito). Na falta da empresa, outras pessoas podem registrar, sem prazo (Lei 8.213/1991, art. 22, § 2º). Canais: Meu INSS (gov.br/meuinss) e telefone 135. Vale para segurados do INSS (empregado, avulso, doméstico); servidor estatutário segue o regime próprio (“Não se aplica”).</p></details>
    </div>`));
  });
  // 5. "Como ocorreu" sugere o CID-10 da causa (campo 54), com 4 caracteres (decisão VISAT 17/11/2026).
  //    Forma → detalhe → código de 3 caracteres (tabela VISAT); 4º caractere pelo local (W, X, Y) ou,
  //    em transporte (V), pela condição da vítima e por ser ou não acidente de trânsito. Sempre editável.
  const grupoComo = root.querySelector('[data-chips="comoOcorreu"]');
  const cidCausa = root.querySelector('[data-key="cidCausa"]');
  if (grupoComo && cidCausa && Array.isArray(window.VISAT_CAUSAS) && !root.querySelector('[data-key="detalheCausa"]')) {
    const CAUSAS = window.VISAT_CAUSAS;
    const selecao = (chave, rotulo, opcoes) => {
      const caixa = criarCampo(chave, rotulo, 'text');
      const antigo = caixa.querySelector('input');
      const sel = document.createElement('select');
      sel.className = 'input input-lg';
      sel.id = antigo.id;
      sel.dataset.key = chave;
      antigo.replaceWith(sel);
      const preencher = lista => {
        sel.replaceChildren(new Option('Selecione', ''));
        lista.forEach(([valor, texto]) => sel.add(new Option(texto, valor)));
      };
      preencher(opcoes);
      sel.visatPreencher = preencher;
      caixa.hidden = true;
      return caixa;
    };
    const caixaDetalhe = selecao('detalheCausa', 'Detalhe de como ocorreu', []);
    const caixaPapel = selecao('vitimaVeiculo', 'Na hora do acidente, a pessoa era', [
      ['Condutor', 'Condutor'], ['Passageiro', 'Passageiro'],
      ['Subindo ou descendo do veículo', 'Subindo ou descendo do veículo'], ['Não informado', 'Não informado']]);
    // Local de ocorrência da CID-10 (4º caractere dos códigos W, X e Y).
    const TIPOS_LOCAL = {
      'Escola, hospital, unidade de saúde ou órgão público': '2', 'Comércio ou serviços': '5',
      'Indústria ou construção': '6', 'Fazenda ou área rural produtiva': '7',
      'Condomínio, alojamento ou habitação coletiva': '1', 'Área esportiva': '3', 'Outro': '8'
    };
    const caixaTipoLocal = selecao('tipoLocalInstalacoes', 'Tipo de local', Object.keys(TIPOS_LOCAL).map(t => [t, t]));
    const detalhe = caixaDetalhe.querySelector('select');
    const papel = caixaPapel.querySelector('select');
    const tipoLocal = caixaTipoLocal.querySelector('select');
    grupoComo.parentElement.after(caixaDetalhe, caixaPapel);
    const grupoLocal = root.querySelector('[data-chips="local"]');
    grupoLocal?.parentElement.after(caixaTipoLocal);
    const ajudaCausa = document.createElement('p');
    ajudaCausa.className = 'field-help';
    ajudaCausa.dataset.visatCausaSugerida = '';
    ajudaCausa.setAttribute('role', 'status');
    cidCausa.insertAdjacentElement('afterend', ajudaCausa);

    const valorChip = grupo => grupo?.querySelector('.chip.selected')?.dataset.value || '';
    // 4º caractere dos códigos V01–V89 (CID-10, cap. XX). transito: true, false ou null (não informado).
    function quartoV(codigo, condicao, transito) {
      const n = Number(codigo.slice(1));
      const t = transito !== false;
      const c = { Condutor: 'c', Passageiro: 'p', 'Subindo ou descendo do veículo': 's' }[condicao] || 'n';
      if (n <= 9) return transito === null ? '9' : (t ? '1' : '0');
      if (n <= 29) return c === 's' ? '3' : c === 'c' ? (t ? '4' : '0') : c === 'p' ? (t ? '5' : '1') : (t ? '9' : '2');
      if (n <= 79) return c === 's' ? '4' : c === 'c' ? (t ? '5' : '0') : c === 'p' ? (t ? '6' : '1') : (t ? '9' : '3');
      if (n >= 83 && n <= 86) return c === 's' ? '4' : c === 'c' ? (t ? '0' : '5') : c === 'p' ? (t ? '1' : '6') : (t ? '3' : '9');
      if (n === 89) return transito === null ? '9' : (t ? '2' : '0');
      return '9';
    }
    let ultimaSugestao = '';
    function mostrar(caixa, visivel) {
      if (caixa.hidden === !visivel) return;
      caixa.hidden = !visivel;
      if (!visivel) {
        const sel = caixa.querySelector('select');
        if (sel.value) { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    }
    function sugerir() {
      const forma = valorChip(grupoComo);
      const local = valorChip(grupoLocal);
      const instalacoes = local.startsWith('Instalações');
      mostrar(caixaTipoLocal, instalacoes);
      const linhas = CAUSAS.filter(linha => linha[0] === forma).map(linha => [linha[1], linha]);
      const chaveDetalhes = forma;
      if (detalhe.dataset.forma !== chaveDetalhes) {
        detalhe.dataset.forma = chaveDetalhes;
        const anterior = detalhe.value;
        detalhe.visatPreencher(linhas.map(([texto]) => [texto, texto]));
        detalhe.value = linhas.some(([i]) => i === anterior) ? anterior : '';
        if (detalhe.value !== anterior) detalhe.dispatchEvent(new Event('change', { bubbles: true }));
      }
      mostrar(caixaDetalhe, !!forma && forma !== 'Outro' && linhas.length > 1);
      if (linhas.length === 1 && detalhe.value !== linhas[0][0]) detalhe.value = linhas[0][0];
      const linha = (linhas.find(([texto]) => texto === detalhe.value) || (linhas.length === 1 ? linhas[0] : null))?.[1] || null;
      const codigo3 = linha ? linha[2] : '';
      const n = Number(codigo3.slice(1));
      const ehV = codigo3[0] === 'V';
      mostrar(caixaPapel, ehV && n >= 10 && n <= 86);
      let sugestao = '';
      let texto = '';
      if (forma === 'Outro') {
        sugestao = 'A revisar';
        texto = 'A revisar: descreva como ocorreu nas informações complementares. A VISAT atribui o código na revisão.';
      } else if (linha) {
        let quarto;
        let nota = '';
        if (ehV) {
          const transito = local === 'Via pública' ? true : (local && local !== 'Ignorado' ? false : null);
          quarto = quartoV(codigo3, papel.value, transito);
          nota = transito === false ? ' · acidente não de trânsito' : ' · acidente de trânsito';
          if (transito === null || (caixaPapel.hidden === false && (!papel.value || papel.value === 'Não informado'))) nota += ' · a conferir';
        } else {
          quarto = local === 'Via pública' ? '4' : local === 'Domicílio próprio' ? '0' : instalacoes ? (TIPOS_LOCAL[tipoLocal.value] || '9') : '9';
          if (quarto === '9') nota = ' · local não especificado, a conferir';
        }
        sugestao = codigo3 + '.' + quarto;
        texto = 'Código sugerido pela forma, pelo detalhe e pelo local' + nota + '. Pode ser corrigido.';
      }
      ajudaCausa.textContent = texto;
      // Só substitui o CID quando ele está vazio ou ainda é a sugestão anterior (correção manual é mantida).
      const atual = cidCausa.value.trim();
      if (sugestao && (atual === '' || atual === ultimaSugestao || atual.startsWith(ultimaSugestao + ' '))) {
        if (atual !== sugestao) {
          cidCausa.value = sugestao;
          cidCausa.dispatchEvent(new Event('input', { bubbles: true }));
          cidCausa.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else if (!sugestao && ultimaSugestao && (atual === ultimaSugestao || atual.startsWith(ultimaSugestao + ' '))) {
        cidCausa.value = '';
        cidCausa.dispatchEvent(new Event('input', { bubbles: true }));
        cidCausa.dispatchEvent(new Event('change', { bubbles: true }));
      }
      ultimaSugestao = sugestao;
    }
    // Depois do clique do próprio botão (bolha): a seleção já está aplicada.
    [grupoComo, grupoLocal].filter(Boolean).forEach(grupo => grupo.addEventListener('click', () => setTimeout(sugerir)));
    [detalhe, papel, tipoLocal].forEach(sel => sel.addEventListener('change', () => setTimeout(sugerir)));
    root.addEventListener('visat:restaurado', () => setTimeout(sugerir));
  }
  // 4. Responsável pela notificação em todas as fichas: nome, função e e-mail (o e-mail preenche "Seu e-mail" no envio).
  //    Ficha de voz (e-SUS Sinan) não tem o campo: entra depois das observações. Material biológico usa o investigador.
  let profissional = root.querySelector('[data-key="profissional"], [data-key="investigador"]');
  if (!profissional) {
    const observacoes = caixaDe(root.querySelector('[data-key="observacoes"]'));
    const nome = criarCampo('profissional', 'Profissional responsável');
    nome.dataset.visatResponsavel = '';
    if (observacoes) observacoes.after(nome);
    else root.querySelector('.screen:last-of-type .field-group')?.append(nome);
    profissional = nome.querySelector('input');
  }
  if (profissional && profissional.isConnected) {
    const caixa = caixaDe(profissional);
    const extras = [];
    if (!root.querySelector('[data-key="funcaoProfissional"], [data-key="funcao"], [data-key="funcaoInvestigador"]')) {
      extras.push(novoBloco(`<div><label class="field-label" for="visat-funcaoProfissional">Função</label>
        <input class="input input-lg" id="visat-funcaoProfissional" type="text" data-key="funcaoProfissional" placeholder="Ex.: enfermeira, médico"></div>`));
    }
    if (!root.querySelector('[data-key="emailProfissional"]')) {
      extras.push(novoBloco(`<div><label class="field-label" for="visat-emailProfissional">E-mail do profissional</label>
        <input class="input input-lg" id="visat-emailProfissional" type="email" data-key="emailProfissional" placeholder="nome@exemplo.com"></div>`));
    }
    const linha = caixa.parentElement?.classList.contains('pair-row') ? caixa.parentElement : caixa;
    linha.after(...extras);
  }
}

function criarEtapa(titulo) {
  const etapa = document.createElement('section');
  etapa.className = 'screen';
  const cabecalho = document.createElement('h1');
  cabecalho.className = 'screen-title';
  cabecalho.textContent = titulo;
  const campos = document.createElement('div');
  campos.className = 'field-group';
  campos.dataset.visatComplementares = '';
  etapa.append(cabecalho, campos);
  return etapa;
}

function montarEmpregador(area) {
  const etapa = criarEtapa('Trabalho e empregador');
  const grupo = etapa.querySelector('.field-group');
  const opcoes = ['Sim', 'Não', 'Não se aplica', 'Ignorado'];

  function bloco(titulo) {
    const secao = document.createElement('section');
    secao.className = 'visat-sequencia';
    const cabecalho = document.createElement('h3');
    cabecalho.className = 'visat-sequencia-titulo';
    cabecalho.textContent = titulo;
    secao.append(cabecalho);
    const campos = document.createElement('div');
    campos.className = 'field-group';
    secao.append(campos);
    grupo.append(secao);
    return campos;
  }
  function incluir(destino, [chaves, rotulo, tipo, lista]) {
    const campo = area.querySelector(chaves.map(chave => '[data-key="' + chave + '"], [data-chips="' + chave + '"]').join(', '));
    const caixa = campo?.closest('.unit-row')?.parentElement || campo?.parentElement ||
      criarCampo(chaves[0], rotulo, tipo, lista);
    caixa.querySelector('.field-label').textContent = rotulo;
    destino.append(caixa);
    return caixa;
  }

  const trabalho = bloco('Trabalho da pessoa notificada');
  [
    [['ocupacao'], 'Ocupação (CBO)'],
    [['situacao'], 'Situação no mercado de trabalho'],
    [['tempoNum', 'tempoValor', 'tempoOcupacao', 'tempoOcup'], 'Tempo de trabalho na ocupação'],
    [['ocupacaoAnterior'], 'Ocupação anterior (CBO)'],
    [['plataformaDigital'], 'Trabalha com plataformas digitais (aplicativos)?', 'text', opcoes]
  ].forEach(item => incluir(trabalho, item));
  const avisoSemVinculo = document.createElement('p');
  avisoSemVinculo.className = 'field-help';
  avisoSemVinculo.dataset.visatSemVinculo = '';
  avisoSemVinculo.hidden = true;
  avisoSemVinculo.textContent = 'Sem vínculo atual: informe o empregador da época do agravo, se conhecido.';
  trabalho.append(avisoSemVinculo);

  window.visatBlocoEmpregador.montar(area, grupo);

  const cat = area.querySelector('[data-chips="cat"]');
  if (cat) grupo.append(cat.parentElement);
  return etapa;
}

function criarLinhaCampos(...campos) {
  const linha = document.createElement('div');
  linha.className = 'visat-linha-campos';
  linha.append(...campos);
  return linha;
}

function montarAtendimentoAcidente(detalhes) {
  const ocorrencia = detalhes.querySelector('[data-chips="tipoAcidente"]').closest('[data-visat-secao-complementar]');
  const campos = ocorrencia.querySelector('.field-group');
  const opcoes = ['Sim', 'Não', 'Ignorado'];
  const codigoLocal = criarCampo('ibgeOcorrencia', 'Código IBGE da ocorrência');
  codigoLocal.classList.add('visat-codigo-derivado');
  const quantidade = criarCampo('outrosAtingidosQuantidade', 'Quantos trabalhadores?', 'number');
  quantidade.dataset.showWhen = 'outrosAtingidos=Sim';
  quantidade.querySelector('input').min = 1;
  campos.append(
    criarCampo('tempoJornada', 'Tempo desde o início da jornada (horas e minutos)'),
    criarCampo('munOcorrencia', 'Município de ocorrência do acidente'), codigoLocal,
    criarCampo('ufOcorrencia', 'UF da ocorrência'),
    criarLinhaCampos(
      criarCampo('outrosAtingidos', 'Outros trabalhadores atingidos?', 'text', opcoes),
      quantidade,
      criarCampo('atendimentoMedico', 'Atendimento médico?', 'text', opcoes)
    )
  );
  const atendimento = document.createElement('div');
  atendimento.className = 'field-group';
  atendimento.dataset.showWhen = 'atendimentoMedico=Sim';
  atendimento.hidden = true;
  const codigoAtendimento = criarCampo('ibgeAtendimento', 'Código IBGE do atendimento');
  codigoAtendimento.classList.add('visat-codigo-derivado');
  const localAtendimento = criarLinhaCampos(
    criarCampo('ufAtendimento', 'UF do atendimento'),
    criarCampo('munAtendimento', 'Município do atendimento'),
    codigoAtendimento
  );
  localAtendimento.classList.add('draft-cols-3');
  const estabelecimento = criarLinhaCampos(
    criarCampo('unidAtendimento', 'Estabelecimento atendimento'),
    criarCampo('cnesAtendimento', 'Código CNES do estabelecimento')
  );
  const parteCorpo = detalhes.querySelector('[data-chips="parteCorpo"]').parentElement;
  const regime = detalhes.querySelector('[data-chips="regime"]').parentElement;
  const lesao = parteCorpo.closest('[data-visat-secao-complementar]');
  const outraParte = criarCampo('parteCorpoOutra', 'Especifique a parte do corpo atingida');
  outraParte.dataset.showWhen = 'parteCorpo=Outro';
  lesao.querySelector('.field-group').append(outraParte);
  const dataAtendimento = criarCampo('dataAtendimento', 'Data atendimento médico', 'date');
  atendimento.append(dataAtendimento, localAtendimento, estabelecimento);
  // Sequência do SINAN: 58 atendimento médico; 59 a 62 dados do atendimento; 63 partes do corpo; 65 regime de tratamento.
  regime.dataset.showWhen = 'atendimentoMedico=Sim';
  lesao.querySelector('.field-group').append(regime);
  campos.append(atendimento);
}

const blocosSinan = {
  "form-acidente-template": {
    "aliases": {},
    "agravo": "Acidente de trabalho",
    "cid": "Y96",
    "event": "dataAcidente"
  },
  "form-biologico-template": {
    "aliases": {},
    "agravo": "Acidente de trabalho com exposição a material biológico",
    "cid": "Z20.9",
    "event": "dataAcidente"
  },
  "form-cancer-template": {
    "aliases": {
      "tipoNotif": "tipoNotificacao",
      "ufNotif": "ufNotificacao",
      "munNotif": "municipioNotificacao",
      "unidNotif": "unidadeNotificadora",
      "cidAgravo": "cid10Notif"
    },
    "agravo": "Câncer relacionado ao trabalho",
    "cid": "C80",
    "event": "dataDiagnostico"
  },
  "form-dermatose-template": {
    "aliases": {
      "tipoNotif": "tipo",
      "dataNotificacao": "dataNotif",
      "ufNotif": "uf",
      "munNotif": "municipioNotif",
      "unidNotif": "unidade",
      "cidAgravo": "cidFixo"
    },
    "agravo": "Dermatoses ocupacionais",
    "cid": "L98.9",
    "event": "dataDiag"
  },
  "form-lerdort-template": {
    "aliases": {
      "tipoNotif": "tipo",
      "dataNotificacao": "dataNotif",
      "ufNotif": "uf",
      "munNotif": "municipio",
      "unidNotif": "unidade",
      "cidAgravo": "cidFixo"
    },
    "agravo": "LER/DORT",
    "cid": "Z57.9",
    "event": "dataDiag"
  },
  "form-pair-template": {
    "aliases": {
      "tipoNotif": "tipo",
      "dataNotificacao": "dataNotif",
      "ufNotif": "uf",
      "munNotif": "municipio",
      "unidNotif": "unidade",
      "cidAgravo": "cidFixo"
    },
    "agravo": "PAIR — Perda auditiva induzida por ruído",
    "cid": "H83.3",
    "event": "dataDiag"
  },
  "form-pneumo-template": {
    "aliases": {
      "tipoNotif": "tipo",
      "dataNotificacao": "dataNotif",
      "ufNotif": "uf",
      "munNotif": "municipio",
      "unidNotif": "unidade",
      "cidAgravo": "cidFixo"
    },
    "agravo": "Pneumoconioses",
    "cid": "J64",
    "event": "dataDiag"
  },
  "form-mental-template": {
    "aliases": {
      "tipoNotif": "tipo",
      "dataNotificacao": "dataNotif",
      "ufNotif": "uf",
      "munNotif": "municipio",
      "unidNotif": "unidade",
      "cidAgravo": "cidFixo"
    },
    "agravo": "Transtornos mentais relacionados ao trabalho",
    "cid": "F99",
    "event": "dataDiagnostico"
  },
  "form-voz-template": {
    "aliases": {},
    "agravo": "Distúrbio de voz relacionado ao trabalho",
    "cid": "R49",
    "event": "inicioSintomas"
  }
};

function criarComplementares(titulo, recolhivel = true) {
  const secao = document.createElement(recolhivel ? 'details' : 'section');
  secao.className = 'visat-sequencia';
  secao.dataset.visatComplementares = '';
  const cabecalho = document.createElement(recolhivel ? 'summary' : 'h3');
  cabecalho.className = 'visat-sequencia-titulo';
  cabecalho.textContent = titulo;
  secao.append(cabecalho);
  return secao;
}

function organizarCamposComplementares(secao, obrigatorios) { /* Campos visíveis na grade do rascunho. */ }

function montarEnderecoResidencial(residencia) {
  const campo = id => residencia.querySelector('#sinan-' + id).parentElement;
  const municipioUf = criarLinhaCampos(campo('mun-res'), campo('uf-res'));
  municipioUf.dataset.showWhen = 'residencia=BR';
  const logradouro = campo('logr');
  const bairro = campo('bairro');
  const numero = campo('num');
  const complemento = campo('comp');
  [logradouro, bairro, numero, complemento].forEach(bloco => { bloco.dataset.visatOpcional = ''; });
  const endereco = document.createElement('div');
  endereco.className = 'field-group visat-endereco-residencia';
  endereco.append(municipioUf, criarLinhaCampos(logradouro, campo('cep')),
    criarLinhaCampos(bairro, numero), complemento, campo('ibge-res'));
  residencia.querySelector('.field-group').append(endereco);
}

function montarBlocoSinan(root, options) {
  const config = blocosSinan[options.templateId];
  const area = root.querySelector('#mainArea');
  const bloco = document.getElementById('form-sinan-comum-template').content.cloneNode(true);
  bloco.querySelector('[data-key="agravo"]').value = config.agravo;
  bloco.querySelector('[data-key="cidAgravo"]').value = config.cid;
  const data = config.event && area.querySelector('[data-key="' + config.event + '"]');
  if (data) bloco.querySelector('.field-group').append(data.parentElement);
  for (const [key, alias] of Object.entries(config.aliases)) {
    bloco.querySelector('[data-key="' + key + '"]').dataset.key = alias;
  }
  const [gerais, individual, residencia] = bloco.querySelectorAll('.screen');
  if (options.obito) {
    root.querySelector('.pill').textContent = 'Óbito por acidente de trabalho';
    const evolucao = root.querySelector('[data-chips="evolucao"]');
    evolucao.querySelectorAll('.chip').forEach(chip => {
      if (chip.dataset.value !== 'Óbito por acidente de trabalho') chip.remove();
    });
    const grupoGeral = gerais.querySelector('.field-group');
    grupoGeral.append(evolucao.parentElement);
    grupoGeral.insertAdjacentHTML('beforeend',
      '<div><label class="field-label" for="dataObito">Data do óbito</label><input class="input" id="dataObito" data-key="dataObito" type="date"></div>' +
      '<div><label class="field-label" for="numeroDO">Número da Declaração de Óbito, se disponível</label><input class="input" id="numeroDO" data-key="numeroDO" type="text"></div>');
  }

  const etapasDoAgravo = [...area.querySelectorAll('.screen')].slice(0, -1);
  const empregador = montarEmpregador(area);
  if (options.templateId === 'form-voz-template') {
    etapasDoAgravo[0].querySelector('.field-group').append(criarCampo('cid', 'Diagnóstico específico — CID-10'));
  }
  const cidDoCaso = [...area.querySelectorAll('[data-key="cid"], [data-key="cid10"], [data-key="cidCod"], [data-key="cidDiag"], [data-key="cidCausa"]')];
  if (cidDoCaso.length) {
    const blocoCid = criarComplementares('CID-10 do caso', false);
    blocoCid.classList.add('draft-cid');
    const gradeCid = document.createElement('div');
    gradeCid.className = 'field-group';
    cidDoCaso.forEach(campo => gradeCid.append(campo.parentElement));
    blocoCid.append(gradeCid);

    gerais.append(blocoCid);
  }
  if (data && !['dataAcidente', 'inicioSintomas'].includes(config.event)) {
    data.parentElement.before(criarCampo('inicioSintomas', 'Data primeiros sintomas', 'date'));
  }
  const detalhesAgravo = document.createDocumentFragment();
  for (const etapa of etapasDoAgravo) {
    if (!etapa.querySelector('[data-key], [data-chips]')) {
      etapa.remove();
      continue;
    }
    etapa.classList.remove('screen', 'active');
    etapa.removeAttribute('data-screen');
    etapa.dataset.visatSecaoComplementar = '';
    detalhesAgravo.append(etapa);
  }

  // O código segue no PDF como dado derivado do município.
  bloco.querySelectorAll('[data-key="ibgeNotif"], [data-key="ibgeRes"]').forEach(codigo => {
    codigo.parentElement.classList.add('visat-codigo-derivado');
  });
  organizarCamposComplementares(gerais, [
    'sinan-tipo', 'sinan-agravo', 'sinan-cidAgravo', 'sinan-data-notif', 'sinan-uf-notif',
    'sinan-mun-notif', 'sinan-unid', 'sinan-cod-unid', 'visat-inicioSintomas', data?.id, 'dataObito', 'evolucao'
  ]);
  organizarCamposComplementares(individual, ['sinan-nome', 'sinan-tel', 'sinan-nasc', 'sinan-idade', 'sexo', 'gestante']);
  montarEnderecoResidencial(residencia);
  organizarCamposComplementares(residencia, ['sinan-residencia-pais', 'sinan-pais', 'sinan-mun-res']);
  if (options.templateId === 'form-acidente-template') montarAtendimentoAcidente(detalhesAgravo);
  bloco.append(empregador);
  if (detalhesAgravo.childElementCount) {
    const dadosDoAgravo = criarEtapa('Dados do agravo');
    const complemento = document.createElement('div');
    complemento.className = 'draft-detalhes';
    complemento.append(detalhesAgravo);
    dadosDoAgravo.querySelector('.field-group').append(complemento);
    bloco.append(dadosDoAgravo);
  }
  const orientacao = document.createElement('p');
  orientacao.className = 'field-help';
  orientacao.textContent = 'Ficha de notificação inicial. Investigação e encerramento: no instrumento oficial.';
  bloco.lastElementChild.append(orientacao);
  area.prepend(bloco);
  // Fim da ficha como no SINAN: "Informações complementares e observações", com dois espaços —
  // a descrição sumária de como ocorreu e as outras informações.
  const acidenteComDescricaoEspecifica = options.templateId === 'form-acidente-template';
  const textos = criarEtapa('Informações complementares e observações');
  const textosGrupo = textos.querySelector('.field-group');
  const caixaTexto = (chave, rotulo, dica, linhas) => {
    const caixa = criarCampo(chave, rotulo);
    const entrada = caixa.querySelector('input');
    const texto = document.createElement('textarea');
    texto.id = entrada.id; texto.dataset.key = chave; texto.className = 'input'; texto.rows = linhas; texto.placeholder = dica;
    entrada.replaceWith(texto);
    return caixa;
  };
  const atividade = acidenteComDescricaoEspecifica && area.querySelector('#atividade');
  if (atividade) {
    // A atividade, a máquina/equipamento/substância e as causas entram na descrição sumária, como no SINAN.
    const caixaAtividade = atividade.parentElement;
    const etapaOrigem = caixaAtividade.closest('section, [data-visat-secao-complementar]');
    caixaAtividade.querySelector('label').textContent = 'Descrição sumária do acidente';
    atividade.rows = 3;
    atividade.placeholder = 'Atividade, causas, objeto ou agente.';
    atividade.dataset.required = 'Descreva como ocorreu o acidente';
    const erro = caixaAtividade.querySelector('[data-err="atividade"]');
    if (erro) erro.textContent = 'Descreva como ocorreu o acidente';
    area.querySelector('#maquina')?.parentElement.remove();
    textosGrupo.append(caixaAtividade);
    // O bloco de origem fica só com os fatores que contribuíram.
    if (etapaOrigem) {
      const titulo = etapaOrigem.querySelector('h1, h2, h3');
      if (titulo) titulo.textContent = 'Fatores que contribuíram';
      etapaOrigem.querySelector('.screen-sub')?.remove();
      const rotuloFatores = etapaOrigem.querySelector('[data-chips="fatores"]')?.parentElement.querySelector(':scope > .field-label');
      if (rotuloFatores && titulo) rotuloFatores.remove();
    }
  } else if (!acidenteComDescricaoEspecifica) {
    textosGrupo.append(caixaTexto('descricaoRascunho', 'Descrição do acidente / exposição',
      'Circunstâncias, atividade e exposição.', 3));
  }
  textosGrupo.append(caixaTexto('observacoesRascunho', 'Outras informações', '', 3));
  area.insertBefore(textos,area.querySelector('.screen:last-child'));
  const screens = area.querySelectorAll('.screen');
  const total = screens.length - 1;
  screens.forEach((screen, index) => {
    screen.dataset.screen = index + 1;
    screen.classList.toggle('active', index === 0);
    screen.classList.toggle('visat-tela-final', index === total);
  });
  const track = root.querySelector('.progress-track');
  track.replaceChildren();
  track.style.gridTemplateColumns = 'repeat(' + total + ', 1fr)';
  for (let index = 1; index <= total; index++) {
    const segment = document.createElement('div');
    segment.className = 'progress-seg';
    segment.dataset.seg = index;
    track.append(segment);
  }
  return total;
}

window.montarFormularioAcidente = function montarFormularioAcidente(container, onVoltar, obito = false) {
  return window.montarFormulario(container, onVoltar, {
    templateId: 'form-acidente-template',
    obito,
    defaults: { tempoUnidade: 'Anos', ...(obito ? { evolucao: 'Óbito por acidente de trabalho' } : {}) }
  });
};

window.montarFormulario = function montarFormulario(container, onVoltar, options) {
const template = document.getElementById(options.templateId);
if (!template) throw new Error('Modelo do formulario nao encontrado.');
container.replaceChildren(template.content.cloneNode(true));
const root = container.querySelector('.acidente-inline');
root.toggleAttribute('data-visat-ficha-digital', document.documentElement.hasAttribute('data-visat-visual'));
const usarProtocolo = document.documentElement.dataset.envioProtocolo === 'replica' || document.documentElement.dataset.envioProtocolo === 'oficial';
root.querySelectorAll('[data-key="refEmp"], [data-key="refRes"]').forEach(campo => campo.parentElement.remove());
const TOTAL = montarBlocoSinan(root, options);
for (const grupo of root.querySelectorAll('[data-chips="regime"]')) {
  for (const valor of ['Ambulatorial', 'Hospitalar', 'Ambos']) {
    const opcao = [...grupo.querySelectorAll('.chip')].find(chip => chip.dataset.value === valor) ||
      grupo.querySelector('.chip').cloneNode(false);
    opcao.dataset.value = valor;
    opcao.textContent = valor;
    grupo.append(opcao);
  }
}
if (root.querySelector('[data-chips="afastamento"], [data-key="afastamento"]')) {
  const tempo = root.querySelector('[data-key="afastTempo"], [data-key="tempoAfast"]');
  const quadro = root.querySelector('[data-chips="comAfast"], [data-chips="evolAfast"]');
  [tempo?.closest('.unit-row')?.parentElement, quadro?.parentElement].filter(Boolean).forEach(caixa => {
    caixa.dataset.showWhen = 'afastamento=Sim';
    caixa.hidden = true;
  });
}
// Os modelos trazem textos fixos junto aos campos. Preserve os atalhos de consulta.
root.querySelectorAll('p.field-help, p.hint-line').forEach(aviso => {
  if (aviso.closest('[data-bloco-empregador]') || aviso.querySelector('a')) return;
  if (aviso.id) root.querySelectorAll('[aria-describedby]').forEach(campo => {
    const ids = campo.getAttribute('aria-describedby').split(/\s+/).filter(id => id !== aviso.id);
    if (ids.length) campo.setAttribute('aria-describedby', ids.join(' '));
    else campo.removeAttribute('aria-describedby');
  });
  aviso.remove();
});
const config = blocosSinan[options.templateId];
aplicarAjustesVisat(root, options);
const today = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const defaults = {
  residencia: 'BR',
  [config.aliases.dataNotificacao || 'dataNotificacao']: today,
  ...options.defaults
};
const state = { screen: 1, values: { ...defaults } };
root.querySelectorAll('input[data-key], textarea[data-key]').forEach(campo => {
  campo.setAttribute('autocomplete', 'visat-sem-preenchimento');
});
if (root.querySelector('[data-key="dataFechamento"]') && !state.values.dataFechamento) {
  state.values.dataFechamento = today;
}

const area = root.querySelector('#mainArea');
// Faixa de homologação retirada da tela (05/12/2026); o PDF de teste continua marcado.
const counter = root.querySelector('#stepCounter');
const btnVoltar = root.querySelector('#btnVoltar');
const btnContinuar = root.querySelector('#btnContinuar');
if (usarProtocolo) {
  root.querySelector('#btnImprimir')?.remove();
  root.querySelectorAll('.hospital-alert p').forEach(p => {
    if (/PDF|baixar|baix[e]/i.test(p.textContent)) p.textContent = 'Ao concluir, revise a ficha e confirme o envio para receber o protocolo.';
  });
}
const bottomBar = root.querySelector('#bottomBar');
const progSegs = root.querySelectorAll('.progress-seg');
const campoEvento = root.querySelector('[data-key="' + config.event + '"]');
campoEvento.dataset.visatDataReferencia = '';
const residencia = root.querySelector('#sinan-residencia-pais');
const endereco = residencia.closest('.screen');
const gestante = root.querySelector('[data-chips="gestante"]');


function getScreens() { return Array.from(root.querySelectorAll('.screen')); }

function persistInputs() {
root.querySelectorAll('[data-key]').forEach(el => {
state.values[el.dataset.key] = el.value;
});
root.querySelectorAll('[data-chips]').forEach(group => {
const key = group.dataset.chips;
group.querySelectorAll('.chip').forEach(chip => chip.setAttribute('aria-pressed', String(chip.classList.contains('selected'))));
const selected = Array.from(group.querySelectorAll('.chip.selected')).map(c => c.dataset.value);
if (group.dataset.multi) state.values[key] = selected;
else state.values[key] = selected[0] || '';
});
aplicarCondicoes();
}

function restoreInputs() {
root.querySelectorAll('[data-key]').forEach(el => {
const v = state.values[el.dataset.key];
if (v !== undefined) el.value = v;
});
root.querySelectorAll('[data-chips]').forEach(group => {
const key = group.dataset.chips;
const v = state.values[key];
group.querySelectorAll('.chip').forEach(chip => {
const on = group.dataset.multi ? Array.isArray(v) && v.includes(chip.dataset.value) : v === chip.dataset.value;
chip.classList.toggle('selected', !!on);
chip.setAttribute('aria-pressed', String(!!on));
});
});
root.querySelectorAll('[data-bloco-empregador]').forEach(secao => {
  secao.dispatchEvent(new Event('visat:restaurar-bloco'));
  secao.querySelectorAll('[data-key]').forEach(campo => campo.dispatchEvent(new Event('visat:restaurar')));
});
aplicarCondicoes();
}

// Campo que some perde o valor (decisão VISAT 17/11/2026): resposta de pergunta oculta nunca vai para a ficha.
function limparBlocoOculto(bloco) {
  let mudou = false;
  bloco.querySelectorAll('[data-key]').forEach(el => {
    // Lista de unidade (Anos, Meses…) volta à opção padrão, não fica em branco.
    const padrao = el.tagName === 'SELECT' ? ([...el.options].find(o => o.defaultSelected)?.value ?? '') : '';
    const unidade = el.tagName === 'SELECT' && el.closest('.unit-row');
    const alvo = unidade ? padrao : '';
    if (el.value !== alvo) { el.value = alvo; mudou = true; }
    if (state.values[el.dataset.key] !== undefined && state.values[el.dataset.key] !== alvo) { state.values[el.dataset.key] = alvo; mudou = true; }
  });
  bloco.querySelectorAll('[data-chips]').forEach(grupo => {
    grupo.querySelectorAll('.chip.selected').forEach(chip => {
      chip.classList.remove('selected');
      chip.setAttribute('aria-pressed', 'false');
      mudou = true;
    });
    const chave = grupo.dataset.chips;
    const vazio = grupo.dataset.multi ? [] : '';
    const atual = state.values[chave];
    if (atual !== undefined && (Array.isArray(atual) ? atual.length : atual !== '')) { state.values[chave] = vazio; mudou = true; }
  });
  if (mudou) {
    bloco.querySelectorAll('select[data-visat-lista-chips], select').forEach(sel => {
      if (!sel.dataset.key && sel.selectedIndex > 0) sel.selectedIndex = 0;
    });
  }
  if (bloco.hasAttribute('data-bloco-empregador')) {
    window.visatBlocoEmpregador.resetar(bloco);
    bloco.querySelectorAll('[data-key]').forEach(el => { state.values[el.dataset.key] = el.value; });
  }
  return mudou;
}

let profundidadeCondicoes = 0;
function aplicarCondicoes() {
  let limpou = false;
  function atualizarVisibilidade(bloco, oculto) {
    if (bloco.hidden === oculto) return;
    bloco.hidden = oculto;
    if (oculto && limparBlocoOculto(bloco)) limpou = true;
  }
  atualizarGestante();
  const semVinculo = root.querySelector('[data-visat-sem-vinculo]');
  if (semVinculo) atualizarVisibilidade(semVinculo, !['Aposentado', 'Desempregado'].includes(state.values.situacao));
  const noBrasil = residencia.value === 'BR';
  marcarObrigatorio(root.querySelector('#sinan-uf-res'), noBrasil);
  marcarObrigatorio(root.querySelector('#sinan-mun-res'), noBrasil);
  marcarObrigatorio(root.querySelector('#sinan-pais'), !noBrasil);

  root.querySelectorAll('[data-show-when]').forEach((el) => {
    const separador = el.dataset.showWhen.indexOf('=');
    const key = el.dataset.showWhen.slice(0, separador);
    const esperado = el.dataset.showWhen.slice(separador + 1);
    atualizarVisibilidade(el, state.values[key] !== esperado);
  });
  root.querySelectorAll('[data-show-in]').forEach((el) => {
    const separador = el.dataset.showIn.indexOf('=');
    const key = el.dataset.showIn.slice(0, separador);
    const esperados = el.dataset.showIn.slice(separador + 1).split('|');
    atualizarVisibilidade(el, !esperados.includes(state.values[key]));
  });
  root.querySelectorAll('[data-show-includes]').forEach((el) => {
    const separador = el.dataset.showIncludes.indexOf('=');
    const key = el.dataset.showIncludes.slice(0, separador);
    const esperado = el.dataset.showIncludes.slice(separador + 1);
    const valor = state.values[key];
    atualizarVisibilidade(el, !(Array.isArray(valor) && valor.includes(esperado)));
  });
  root.querySelectorAll('[data-show-contains]').forEach((el) => {
    const separador = el.dataset.showContains.indexOf('=');
    const key = el.dataset.showContains.slice(0, separador);
    const esperado = el.dataset.showContains.slice(separador + 1);
    const valor = state.values[key];
    const texto = Array.isArray(valor) ? valor.join(' ') : String(valor || '');
    atualizarVisibilidade(el, !texto.includes(esperado));
  });
  for (const { chave, modelo } of regrasCondicionais) {
    if (modelo && modelo !== options.templateId || options.obito && chave === 'dataObito') continue;
    const campo = root.querySelector('[data-key="' + chave + '"], [data-chips="' + chave + '"]');
    if (campo) marcarObrigatorio(campo, !campo.closest('[hidden]') && !campo.disabled);
  }
  // Uma limpeza pode ocultar outros blocos que dependiam do valor apagado.
  if (limpou && profundidadeCondicoes < 3) {
    profundidadeCondicoes++;
    try { aplicarCondicoes(); } finally { profundidadeCondicoes--; }
  }
}

function marcarObrigatorio(campo, ativo = true) {
  const rotulo = campo.labels?.[0] || campo.previousElementSibling;
  rotulo?.toggleAttribute('data-visat-obrigatorio', ativo);
  if (campo.matches('input, select')) {
    if (ativo) campo.setAttribute('aria-required', 'true');
    else campo.removeAttribute('aria-required');
  }
}

function idadeEmAnos() {
  const nascimento = root.querySelector('#sinan-nasc').value;
  const referencia = campoEvento.value || root.querySelector('#sinan-data-notif').value;
  if (nascimento) {
    if (!referencia || nascimento > referencia) return null;
    const ano = Number(referencia.slice(0, 4)) - Number(nascimento.slice(0, 4));
    return ano - Number(referencia.slice(5) < nascimento.slice(5));
  }
  const idade = root.querySelector('#sinan-idade');
  const unidade = root.querySelector('#sinan-idade-un').value;
  const unidadesPorAno = { Hora: 365.25 * 24, Dia: 365.25, 'Mês': 12, Ano: 1 };
  if (!idade.value || !idade.validity.valid || !unidadesPorAno[unidade]) return null;
  return Math.floor(Number(idade.value) / unidadesPorAno[unidade]);
}

function atualizarGestante() {
  const idade = idadeEmAnos();
  const feminino = state.values.sexo === 'Feminino';
  const automatico = state.values.sexo === 'Masculino' || (feminino && idade !== null && idade <= 10);
  if (automatico) state.values.gestante = 'Não se aplica';
  else if (gestante.hasAttribute('data-automatico')) state.values.gestante = '';
  gestante.toggleAttribute('data-automatico', automatico);
  gestante.querySelectorAll('.chip').forEach(chip => {
    const selecionado = chip.dataset.value === state.values.gestante;
    chip.disabled = automatico;
    chip.classList.toggle('selected', selecionado);
    chip.setAttribute('aria-pressed', String(selecionado));
  });
  marcarObrigatorio(gestante, feminino && !automatico);
}

residencia.addEventListener('change', () => {
  endereco.querySelectorAll('[data-key]').forEach(campo => {
    if (campo.dataset.key !== 'residencia') campo.value = '';
  });
  endereco.querySelectorAll('[data-chips="zona"] .selected').forEach(chip => chip.classList.remove('selected'));
  // Invalida inclusive uma consulta de CEP que ainda esteja em andamento.
  endereco.querySelector('#sinan-cep').dispatchEvent(new Event('input', { bubbles: true }));
});

[
  '#sinan-tipo', '#sinan-agravo', '#sinan-data-notif', '#sinan-uf-notif',
  '#sinan-mun-notif', '#sinan-unid', '#sinan-nome', '[data-chips="sexo"]'
].map(seletor => root.querySelector(seletor)).concat(campoEvento)
  .forEach(campo => marcarObrigatorio(campo));
if (options.obito) marcarObrigatorio(root.querySelector('#dataObito'));


// Chip interactions
root.querySelectorAll('[data-chips]').forEach(group => {
group.querySelectorAll('.chip').forEach(chip => {
chip.addEventListener('click', () => {
if (group.dataset.chips === 'sexo' && state.values.sexo !== chip.dataset.value) {
  gestante.querySelector('.chip.selected')?.classList.remove('selected');
}
if (group.dataset.multi) {
chip.classList.toggle('selected');
} else {
group.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
chip.classList.add('selected');
}
clearErrorFor(group.dataset.chips);
persistInputs();
if (group.dataset.dynamic) applyDynamic();
});
});
});

function applyDynamic() {
// Tipo de acidente influences nothing structural in this prototype beyond saving;
// kept as hook for conditional requirements.
}

// Input listeners
root.querySelectorAll('[data-key]').forEach(el => {
const evt = el.tagName === 'SELECT' ? 'change' : 'input';
el.addEventListener(evt, () => {
clearErrorFor(el.dataset.key);
persistInputs();

});
if (el.type === 'date') el.addEventListener('change', persistInputs);
});

// Cartão SUS só quando não há CPF (o valor já digitado é mantido e o campo continua visível).
{
  const cpf = root.querySelector('#sinan-cpf');
  const sus = root.querySelector('#sinan-sus');
  const caixaSus = sus?.parentElement;
  const atualizarSus = () => {
    if (!cpf || !caixaSus) return;
    caixaSus.hidden = cpf.value.replace(/\D/g, '').length === 11 && !sus.value.trim();
  };
  cpf?.addEventListener('input', atualizarSus);
  sus?.addEventListener('input', atualizarSus);
  root.addEventListener('visat:restaurado', atualizarSus);
  atualizarSus();
}

// P16: retorno imediato no campo de nome, ao sair do campo.
{
  const campoNome = root.querySelector('#sinan-nome');
  const retorno = document.createElement('p');
  retorno.className = 'field-help';
  retorno.dataset.visatNome = '1';
  retorno.setAttribute('role', 'status');
  (root.querySelector('#sinan-nome-ajuda') || campoNome).insertAdjacentElement('afterend', retorno);
  const conferirNome = () => {
    const valor = campoNome.value.trim();
    const problema = valor ? problemaNome(valor) : '';
    const aviso = valor ? avisoNome(valor) : '';
    retorno.textContent = problema ? problema + '.' : aviso;
    retorno.style.color = problema ? '#B3261E' : '#0A1F5C';
    campoNome.toggleAttribute('aria-invalid', !!problema);
  };
  campoNome.addEventListener('blur', conferirNome);
  campoNome.addEventListener('input', () => { if (retorno.textContent) conferirNome(); });
}

// Masks
function mascaraCpf(valor) {
  const d = String(valor).replace(/\D/g, '').slice(0, 11);
  return d.replace(/^(\d{3})(\d{0,3})(\d{0,3})(\d{0,2}).*/, (m, a, b, c, e) =>
    [a, b, c].filter(Boolean).join('.') + (e ? '-' + e : ''));
}
root.querySelectorAll('[data-mask="cpf"], #cpf').forEach((campo) => {
  campo.addEventListener('input', () => {
    campo.value = mascaraCpf(campo.value);
  });
});
function clearErrorFor(key) {
const err = root.querySelector('[data-err="' + key + '"]');
if (err) err.classList.remove('show');
const input = root.querySelector('[data-key="' + key + '"]');
if (input) input.classList.remove('invalid');
}

// P16: nome da pessoa notificada. Bloqueia apenas entradas sem conteúdo útil; nomes curtos,
// compostos, com partículas, apóstrofo, hífen ou acentos de outras línguas continuam aceitos.
const NOMES_GENERICOS = /^(teste|testes|ignorado|ignorada|nao informado|nao informada|desconhecido|desconhecida|paciente|fulano|fulana|fulano de tal|sem nome|nome|nenhum|xxx+|n ?a|n ?d|s ?n|anonimo|anonima)$/;
function problemaNome(valor) {
  const texto = String(valor || '').trim().replace(/\s+/g, ' ');
  if (!/\p{L}/u.test(texto)) return 'Nome completo: informe o nome da pessoa notificada';
  if (/[^\p{L}\p{M} '’.-]/u.test(texto)) return 'Nome completo: retire números e símbolos';
  const letras = texto.replace(/[^\p{L}]/gu, '');
  if (letras.length < 2) return 'Nome completo: "' + texto + '" é uma abreviação. Informe o nome sem abreviações';
  const partes = texto.split(' ').map(parte => parte.replace(/[^\p{L}]/gu, '')).filter(Boolean);
  if (partes.every(parte => parte.length === 1)) return 'Nome completo: informe o nome por extenso, não apenas as iniciais';
  if (/^(.)\1+$/u.test(letras.toLowerCase())) return 'Nome completo: o texto informado não é um nome';
  const normal = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’-]/g, '');
  if (NOMES_GENERICOS.test(normal)) return 'Nome completo: informe o nome da pessoa, não um termo genérico';
  return '';
}
function avisoNome(valor) {
  const texto = String(valor || '').trim().replace(/\s+/g, ' ');
  if (!texto || problemaNome(texto)) return '';
  if (texto.split(' ').length === 1) return 'O nome tem uma só palavra. Confirme se é o nome completo da pessoa, sem abreviações.';
  if (/(^|\s)\p{L}\.(\s|$)/u.test(texto)) return 'O nome parece conter abreviação (letra seguida de ponto). Confirme se é possível escrevê-lo por extenso.';
  return '';
}

function preenchidoComLetras(campo) {
  return /\p{L}/u.test(campo.value);
}

// A ficha só exige os complementos previstos para o agravo e visíveis na resposta atual.
const regrasCondicionais = [
  { chave: 'dataAtendimento', rotulo: 'Houve atendimento médico. Informe a data do atendimento.' },
  { chave: 'virusConversao', rotulo: 'Foi registrada conversão sorológica. Informe o vírus.' },
  { chave: 'agentes', modelo: 'form-cancer-template', rotulo: 'Foi informada exposição. Informe o agente.' },
  { chave: 'afastTempo', unidade: 'afastUnid', rotulo: 'Houve afastamento. Informe a duração e a unidade.' },
  { chave: 'tempoAfast', unidade: 'tempoAfastUnid', rotulo: 'Houve afastamento. Informe a duração e a unidade.' },
  { chave: 'dataObito', rotulo: 'Foi registrada evolução por óbito. Informe a data do óbito.' }
];

function avaliarComplementos() {
  return regrasCondicionais.flatMap(({ chave, modelo, unidade, rotulo }) => {
    if (modelo && modelo !== options.templateId || options.obito && chave === 'dataObito') return [];
    const campo = root.querySelector('[data-key="' + chave + '"], [data-chips="' + chave + '"]');
    if (!campo || campo.closest('[hidden]') || campo.disabled) return [];
    const valor = state.values[chave];
    const preenchido = Array.isArray(valor) ? valor.length > 0 : Boolean(String(valor ?? '').trim());
    const duracaoValida = !unidade || Number(valor) > 0 && campo.validity.valid && Boolean(state.values[unidade]);
    return [{ campo, rotulo, falta: !preenchido || !duracaoValida }];
  });
}

function conferirExposicoes() {
  return revisaoVisat.exposicoes(root, campoEvento.value || root.querySelector('#sinan-data-notif').value);
}
const camposDeTempo = '[type="date"], .unit-row input, .unit-row select';
for (const evento of ['input','change']) root.addEventListener(evento, e => {
  if (e.target.matches(camposDeTempo)) conferirExposicoes();
});
function pendenciasParaFinalizar() {
  const complementos = avaliarComplementos().filter(regra => regra.falta).map(({ campo, rotulo }) => ({
    campo, rotulo, tela: Number(campo.closest('.screen').dataset.screen)
  }));
  return camposBasicosPendentes().concat(documentosPendentes(), complementos, conferirExposicoes().erros);
}

function camposBasicosPendentes() {
  const notificacao = root.querySelector('#sinan-data-notif');
  const nascimento = root.querySelector('#sinan-nasc');
  const dataEvento = campoEvento.value;
  const rotuloEvento = campoEvento.labels[0].textContent.trim();
  const faltaNome = seletor => !preenchidoComLetras(root.querySelector(seletor));
  const regras = [
    ['#sinan-tipo', 'Tipo de notificação: 2 – Individual', root.querySelector('#sinan-tipo').value !== '2 – Individual'],
    ['#sinan-agravo', 'Agravo ou doença', !root.querySelector('#sinan-agravo').value],
    ['#sinan-data-notif', 'Data da notificação', !notificacao.value],
    ['#sinan-data-notif', 'A data da notificação deve ser igual ou anterior à data de hoje', notificacao.value > today],
    ['#sinan-uf-notif', 'UF de notificação', !root.querySelector('#sinan-uf-notif').value],
    ['#sinan-mun-notif', 'Nome do município de notificação', faltaNome('#sinan-mun-notif')],
    ['#sinan-unid', 'Nome da unidade de saúde ou fonte notificadora', faltaNome('#sinan-unid')],
    ['#' + campoEvento.id, rotuloEvento, !dataEvento],
    ['#' + campoEvento.id, 'A data de referência do agravo deve ser igual ou anterior à notificação', dataEvento && notificacao.value && dataEvento > notificacao.value],
    ['#sinan-nome', problemaNome(root.querySelector('#sinan-nome').value) || 'Nome completo, sem abreviações',
      !!problemaNome(root.querySelector('#sinan-nome').value)],
    ['#sinan-nasc', 'Data de nascimento ou idade com unidade', !nascimento.value && idadeEmAnos() === null],
    ['#sinan-nasc', 'A data de nascimento deve ser igual ou anterior à data de referência do agravo', nascimento.value && dataEvento && nascimento.value > dataEvento],
    ['[data-chips="sexo"]', 'Sexo', !state.values.sexo],
    ['[data-chips="gestante"]', 'Situação gestacional', state.values.sexo === 'Feminino' && !state.values.gestante]
  ];
  if (options.obito) {
    regras.push(['#dataObito', 'Data do óbito', !root.querySelector('#dataObito').value]);
  }
  const agravoCampo = root.querySelector('#sinan-agravo');
  const cidAgravoCampo = root.querySelector('#sinan-cidAgravo');
  regras.push(['#sinan-agravo', 'Agravo incompatível com esta ficha',
    agravoCampo.value !== config.agravo || cidAgravoCampo.value.trim().toUpperCase() !== config.cid]);
  // Datas impossíveis ou incoerentes impedem o PDF final.
  root.querySelectorAll('input[type="date"][data-key]').forEach((campo, indice) => {
    if (!campo.value || campo.closest('[hidden]') || campo.id === 'sinan-data-notif') return;
    if (!campo.id) campo.id = 'visat-data-' + indice;
    const rotulo = (campo.labels?.[0]?.textContent || 'Data').trim();
    if (!campo.validity.valid || campo.value < '1900-01-01') regras.push(['#' + campo.id, rotulo + ': data impossível', true]);
    else if (campo.value > today) regras.push(['#' + campo.id, rotulo + ': a data não pode ser posterior a hoje', true]);
  });
  if (nascimento.value && notificacao.value && nascimento.value > notificacao.value) {
    regras.push(['#sinan-nasc', 'A data de nascimento deve ser igual ou anterior à data da notificação', true]);
  }
  const idadeAnos = idadeEmAnos();
  if (idadeAnos !== null && idadeAnos > 120) regras.push(['#sinan-nasc', 'Idade acima de 120 anos: confira o nascimento ou a idade', true]);
  for (const { campo, mensagem } of datasIncoerentes()) {
    if (!campo.id) campo.id = 'visat-' + (campo.dataset.key || 'campo');
    regras.push(['#' + campo.id, mensagem, true]);
  }
  if (residencia.value === 'BR') {
    regras.push(['#sinan-uf-res', 'UF de residência', !root.querySelector('#sinan-uf-res').value],
      ['#sinan-mun-res', 'Nome do município de residência', faltaNome('#sinan-mun-res')]);
  } else {
    const pais = root.querySelector('#sinan-pais');
    regras.push(['#sinan-pais', 'Nome do país de residência fora do Brasil',
      !preenchidoComLetras(pais) || /^bra[sz]il$/i.test(pais.value.trim())]);
  }
  const pendentes = regras.filter(([, , pendente]) => pendente).map(([seletor, rotulo]) => {
    const campo = root.querySelector(seletor);
    return { tela: Number(campo.closest('.screen').dataset.screen), rotulo, campo };
  });
  for (const { campo, rotulo } of window.visatPendenciasCid?.(root) || []) {
    pendentes.push({ tela: Number(campo.closest('.screen').dataset.screen), rotulo, campo });
  }
  return pendentes;
}

function documentosPendentes() {
  const erros = window.visatBlocoEmpregador.validar(root);
  const cpf = root.querySelector('#sinan-cpf');
  if (cpf.value.trim() && !cpf.closest('[hidden]') && !window.visatBlocoEmpregador.documentoValido(cpf.value, 'cpf')) {
    erros.push({ campo: cpf, mensagem: 'CPF da pessoa notificada inválido. Corrija ou deixe em branco.' });
  }
  return erros.map(({campo, mensagem}) => ({
    campo, rotulo: mensagem, tela: Number(campo.closest('.screen').dataset.screen)
  }));
}

function campoPorChave(chave) { return root.querySelector('[data-key="' + chave + '"]'); }

// Datas incoerentes entre si impedem o PDF final.
function datasIncoerentes() {
  const erros = [];
  const nascimento = campoPorChave('nascimento');
  const notificacao = campoPorChave('dataNotificacao') || campoPorChave('dataNotif');
  const evento = config.event && campoPorChave(config.event);
  const sintomas = campoPorChave('inicioSintomas');
  if (sintomas?.value && (nascimento?.value && sintomas.value < nascimento.value ||
      evento?.value && sintomas.value > evento.value)) {
    erros.push({ campo: sintomas, mensagem: 'Confira a data dos primeiros sintomas em relação ao nascimento e à data de referência do agravo' });
  }
  const atendimento = campoPorChave('dataAtendimento');
  if (atendimento?.value && !atendimento.closest('[hidden]') && evento?.value && atendimento.value < evento.value) {
    erros.push({ campo: atendimento, mensagem: 'A data do atendimento está antes da data do acidente' });
  }
  const fechamento = ['dataFechamento', 'dataFinal', 'data'].map(campoPorChave).find(campo => campo?.type === 'date');
  const obito = campoPorChave('dataObito');
  if (fechamento?.value && notificacao?.value && fechamento.value < notificacao.value) {
    erros.push({ campo: fechamento, mensagem: 'A data de encerramento está antes da notificação' });
  }
  if (obito?.value && [nascimento, config.event === 'dataAcidente' ? evento : null]
      .some(campo => campo?.value && obito.value < campo.value)) {
    erros.push({ campo: obito, mensagem: 'A data do óbito está antes do nascimento ou do acidente' });
  }
  return erros;
}

function checarDadosDigitados() {
  const avisos = [];
  const input = campoPorChave;
  const campoNome = root.querySelector('#sinan-nome');
  const aviso = avisoNome(campoNome.value);
  if (aviso) avisos.push({ campo: campoNome, mensagem: aviso });
  const complementosParaConferir = [
    ['qualAplicativo', 'Foi informado trabalho por plataforma digital. Confira o aplicativo, se conhecido.'],
    ['outrosAtingidosQuantidade', 'Foi informado que outros trabalhadores foram atingidos. Confira a quantidade, se conhecida.'],
    ['fonteAntiHIV', 'A pessoa-fonte é conhecida. Confira os resultados disponíveis.'],
    ['tempoTabaco', 'Confira o tempo de tabagismo, se conhecido.'],
    ['tabacoValor', 'Confira o tempo de tabagismo, se conhecido.']
  ];
  complementosParaConferir.forEach(([chave, mensagem]) => {
    const campo = root.querySelector('[data-key="' + chave + '"], [data-chips="' + chave + '"]');
    if (campo && !campo.closest('[hidden]') && !state.values[chave]) avisos.push({ campo, mensagem });
  });
  const fechamento = ['dataFechamento', 'dataFinal', 'data'].map(input).find(campo => campo?.type === 'date');
  const obito = input('dataObito');
  if (obito?.value && fechamento?.value && fechamento.value < obito.value &&
      /^óbito/i.test(String(state.values.evolucao || ''))) {
    avisos.push({ campo: fechamento, mensagem: 'Confira o encerramento: a evolução por óbito foi registrada com data posterior ao encerramento.' });
  }
  return avisos;
}

let conferindoCoerencia = false;
async function verificarCoerencia() {
  const avisos = checarDadosDigitados().concat(revisaoVisat.avisosCaso(root, state.values), conferirExposicoes().avisos, window.visatConferirEmpresas?.(root) || [], window.visatAvisosCid?.(root) || []);
  if (!window.visatConferirTabelas) return avisos;
  let temporizador;
  try {
    const conferencias = await Promise.race([
      window.visatConferirTabelas(root),
      new Promise(resolve => {
        temporizador = setTimeout(() => resolve([{ mensagem: 'A consulta às tabelas ainda não respondeu. Confira os códigos antes do envio.' }]), 2500);
      })
    ]);
    return avisos.concat(conferencias);
  } catch {
    return avisos.concat({ mensagem: 'A conferência automática dos códigos ficou indisponível.' });
  } finally {
    clearTimeout(temporizador);
  }
}

function focarCampo(campo) {
  campo = window.visatBlocoEmpregador.mostrarPendencia(campo);
  const municipioPorCodigo = {
    ibgeNotif: '#sinan-mun-notif',
    ibgeRes: '#sinan-mun-res',
    ibgeEmp: '[data-key="munEmp"]',
    ibgeOcorrencia: '[data-key="munOcorrencia"]',
    ibgeAtendimento: '[data-key="munAtendimento"]'
  };
  const seletor = municipioPorCodigo[campo.dataset.key];
  if (seletor) campo = root.querySelector(seletor) || campo;
  for (let grupo = campo.closest('details'); grupo; grupo = grupo.parentElement.closest('details')) {
    grupo.open = true;
  }
  const seguinte = campo.nextElementSibling;
  const controle = campo.matches('input:not([type="hidden"]), select, textarea') ? campo
    : campo.matches('[data-chips]') && seguinte?.matches('select') ? seguinte
    : campo.querySelector('button') || seguinte?.querySelector('button');
  controle?.focus();
}

function mostrarRevisaoAntesDoPdf(pendencias, avisos) {
  root.querySelector('[data-visat-pendencias]')?.remove();
  const caixa = document.createElement('section');
  caixa.className = 'highlight-box';
  caixa.dataset.visatPendencias = '1';
  const titulo = document.createElement('h2');
  titulo.textContent = usarProtocolo ? 'Conferir antes do envio' : 'Revisão antes do PDF';
  titulo.tabIndex = -1;
  caixa.append(titulo);

  const camposListados = new Set();
  const mensagensGerais = new Set();
  function listar(rotulo, itens) {
    const lista = document.createElement('ul');
    for (const { campo, mensagem } of itens) {
      if (campo ? camposListados.has(campo) : mensagensGerais.has(mensagem)) continue;
      if (campo) camposListados.add(campo);
      else mensagensGerais.add(mensagem);
      const item = document.createElement('li');
      item.textContent = mensagem;
      if (campo?.closest('.screen') && !campo.closest('[hidden]') && !campo.readOnly && !campo.disabled) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn';
        botao.dataset.variant = 'outline';
        botao.textContent = 'Ir ao campo';
        botao.setAttribute('aria-label', 'Ir ao campo: ' + mensagem);
        botao.addEventListener('click', () => {
          showScreen(Number(campo.closest('.screen').dataset.screen));
          focarCampo(campo);
        });
        item.append(' ', botao);
      }
      lista.append(item);
    }
    if (!lista.childElementCount) return;
    const cabecalho = document.createElement('h3');
    cabecalho.textContent = rotulo;
    caixa.append(cabecalho, lista);
  }
  listar('Corrigir', pendencias.map(({ campo, rotulo }) => ({ campo, mensagem: rotulo })));
  listar('Conferir', avisos);

  if (!pendencias.length) {
    const continuar = document.createElement('button');
    continuar.type = 'button';
    continuar.className = 'btn';
    continuar.textContent = 'Conferi os avisos e quero continuar';
    continuar.addEventListener('click', () => finalizarFicha(true));
    caixa.append(continuar);
  }
  getScreens()[state.screen - 1].prepend(caixa);
  titulo.focus();
}

async function finalizarFicha(confirmou = false) {
  if (conferindoCoerencia) return;
  persistInputs();
  const pendencias = pendenciasParaFinalizar();
  conferindoCoerencia = true;
  btnContinuar.disabled = true;
  btnVoltar.disabled = true;
  area.inert = true;
  let avisos;
  try {
    if (usarProtocolo && residencia.value === 'BR' && !await window.visatConferirMunicipioResidencia?.(root)) {
      const campo = root.querySelector('#sinan-mun-res');
      pendencias.push({ campo, tela: Number(campo.closest('.screen').dataset.screen),
        rotulo: 'Selecione o município de residência na lista para vincular a UF e o código IBGE ao protocolo.' });
    }
    avisos = confirmou ? [] : await verificarCoerencia();
  } finally {
    conferindoCoerencia = false;
    btnContinuar.disabled = false;
    btnVoltar.disabled = false;
    area.inert = false;
  }
  if (!root.isConnected) return;
  pendencias.forEach(({campo}) => window.visatBlocoEmpregador.mostrarPendencia(campo));
  if (pendencias.length || avisos.length) mostrarRevisaoAntesDoPdf(pendencias, avisos);
  else showScreen(TOTAL + 1);
}

function renderProgress() {
progSegs.forEach((seg, i) => {
seg.classList.toggle('done', i < state.screen);
});
}

// No rascunho, todas as seções de preenchimento fazem parte da mesma página.
let indiceFicha;
function showScreen(n) {
  root.querySelector('[data-visat-pendencias]')?.remove();
  const revisao = n === TOTAL + 1;
  if (revisao && usarProtocolo) {
    if (!window.VisatProtocolo) {
      const mensagem = root.querySelector('#form-status');
      if (mensagem) mensagem.textContent = 'A revisão está indisponível. Os dados permanecem nesta tela.';
      return;
    }
    buildPrint();
    window.VisatProtocolo.abrir({
      raiz: root, areaPdf: root.querySelector('#printArea'), tipo: agravoDaFicha(), cid: config.cid, nomePdf: nomePdfFinal(),
      dataNotificacao: root.querySelector('#sinan-data-notif').value,
      residenciaExterior: residencia.value === 'exterior',
      ibgeResidencia: residencia.value === 'exterior' ? '000000' : root.querySelector('#sinan-ibge-res').value,
      unidade: root.querySelector('#sinan-unid').value, cnes: root.querySelector('#sinan-cod-unid').value,
      voltar: onVoltar, concluir() {
        state.values = {};
        valoresIniciais = '';
        root.querySelectorAll('input, select, textarea').forEach(campo => { campo.value = ''; });
        root.querySelectorAll('.chip.selected').forEach(chip => chip.classList.remove('selected'));
        root.querySelector('#printArea').replaceChildren();
        root.replaceChildren();
      }
    });
    return;
  }
  state.screen = revisao ? n : 1;
  bottomBar.style.display = revisao ? 'none' : 'block';
  for (const tela of getScreens()) {
    const final = Number(tela.dataset.screen) === TOTAL + 1;
    tela.classList.toggle('active', final === revisao);
  }
  renderProgress();
  counter.textContent = revisao ? 'Ficha concluída' : 'Ficha de notificação';
  btnVoltar.hidden = true;
  btnContinuar.textContent = usarProtocolo ? 'Revisar notificação e enviar' : 'Finalizar ficha';
  if (indiceFicha) indiceFicha.hidden = revisao;
  if (revisao) buildSummary();
  const destino = revisao
    ? root.querySelector('.visat-tela-final')
    : root.querySelector('.screen[data-screen="' + n + '"]');
  if (n !== 1) destino?.scrollIntoView({ block: 'start' });
}

function buildPrint(paraConferencia = false) {
const tituloAgravo = options.obito ? 'Óbito por acidente de trabalho' : config.agravo;
const area_impressao = root.querySelector('#printArea');
area_impressao.classList.toggle('pf-preliminar', paraConferencia);
area_impressao.classList.toggle('pf-homologacao', VISAT_HOMOLOGACAO);
area_impressao.dataset.marca = paraConferencia ? 'PRÉVIA — NÃO ENCAMINHAR' : VISAT_HOMOLOGACAO ? 'HOMOLOGAÇÃO' : '';
const tituloImpressao = root.querySelector('.pf-title');
if (tituloImpressao) tituloImpressao.textContent = (VISAT_HOMOLOGACAO ? 'HOMOLOGAÇÃO — ' : '') + (paraConferencia
  ? 'PRÉVIA PARA CONFERÊNCIA — ' + tituloAgravo
  : 'NOTIFICAÇÃO INDIVIDUAL — ' + tituloAgravo.toUpperCase() + ' (CID-10 ' + config.cid + ')');
root.querySelector('.pf-note').textContent = paraConferencia
  ? 'Prévia da ficha em preenchimento, sem validade como notificação. Não encaminhe este arquivo: finalize a ficha e gere o PDF final.'
  : (VISAT_HOMOLOGACAO ? 'Teste de homologação com dados fictícios. ' : '') +
    'Cada campo mostra somente o valor informado. PDF de homologação; não encaminhar como notificação.';
if (usarProtocolo) root.querySelector('.pf-note').textContent = 'Ficha de teste com dados fictícios, encaminhada à VISAT.';
root.querySelector('.pf-sign').hidden = paraConferencia;
root.querySelector('#pfDataImpressao').textContent = formatDate(today) + ' · ' + VISAT_MODELO;
const blocks = root.querySelector('#pfBlocks');
blocks.replaceChildren();

function addField(block, labelText, opcional, origem) {
  const field = document.createElement('div');
  field.className = 'pf-field';
  if (usarProtocolo) {
    const chave = origem.nextElementSibling?.dataset.chips || origem.control?.dataset.key;
    if (chave) field.dataset.chave = chave;
    const grupo = origem.closest('.visat-sequencia')?.querySelector(':scope > .visat-sequencia-titulo');
    if (grupo) field.dataset.grupo = grupo.textContent.trim();
    if (origem.control?.tagName === 'TEXTAREA') field.dataset.narrativa = 'true';
  }
  field.toggleAttribute('data-visat-opcional', opcional);
  const label = document.createElement('h4');
  label.textContent = labelText;
  field.appendChild(label);
  block.appendChild(field);
  return field;
}

function addChoices(field, choices, selectedValues) {
  const labels = choices
    .filter((choice) => selectedValues.includes(choice.value))
    .map((choice) => choice.label);
  addAnswer(field, labels.join('; '));
}

function addAnswer(field, value) {
  // Regra única (decisão VISAT 17/11/2026): campo sem valor não sai na ficha.
  if (!String(value || '').trim()) {
    field.remove();
    return;
  }
  const answer = document.createElement('p');
  answer.className = 'pf-answer';
  answer.textContent = value;
  field.appendChild(answer);
}

root.querySelectorAll('.screen[data-screen], [data-visat-secao-complementar]').forEach((screen) => {
  if (Number(screen.dataset.screen) > TOTAL) return;

  const blocosDaTela = new Map();
  function blocoDoCampo(origem) {
    const secao = origem.closest('[data-bloco-empregador]') || screen;
    if (!blocosDaTela.has(secao)) {
      const block = document.createElement('section');
      block.className = 'pf-block';
      const title = document.createElement('h3');
      title.textContent = secao.dataset.visatTituloPdf || secao.querySelector('h1, h2, h3, legend').textContent;
      block.append(title);
      blocosDaTela.set(secao, block);
    }
    return blocosDaTela.get(secao);
  }

  screen.querySelectorAll('.field-label').forEach((fieldLabel) => {
    const secaoComplementar = fieldLabel.closest('[data-visat-secao-complementar]');
    if ((secaoComplementar && secaoComplementar !== screen) ||
        fieldLabel.closest('[hidden], [data-visat-somente-tela]')) return;
    const identificador = fieldLabel.control;
    if (identificador?.matches('[data-busca-unificada]')) return;
    if (identificador?.dataset.key?.startsWith('tipoDocumento') &&
        !identificador.closest('[data-bloco-empregador]').querySelector('[data-tipo-documento]').value) return;
    const opcional = Boolean(fieldLabel.closest('[data-visat-complementares], [data-visat-opcional]')) ||
      ['visat-inicioSintomas', 'sinan-cep', 'sinan-cod-unid'].includes(fieldLabel.htmlFor);
    const labelText = fieldLabel.dataset.visatRotuloPdf || fieldLabel.textContent.trim();
    const following = fieldLabel.nextElementSibling;
    if (!following) return;
    const block = blocoDoCampo(fieldLabel);

    if (following.matches('[data-chips]')) {
      const field = addField(block, labelText, opcional, fieldLabel);
      const choices = Array.from(following.querySelectorAll('.chip')).map((chip) => ({
        value: chip.dataset.value,
        label: chip.textContent.trim()
      }));
      const selected = choices.filter((choice) =>
        following.dataset.multi
          ? Array.isArray(state.values[following.dataset.chips]) && state.values[following.dataset.chips].includes(choice.value)
          : state.values[following.dataset.chips] === choice.value
      ).map((choice) => choice.value);
      addChoices(field, choices, selected);
      return;
    }

    if (following.matches('.unit-row')) {
      const quantity = following.querySelector('[data-key]');
      const unit = following.querySelector('select[data-key]');
      const field = addField(block, labelText, opcional, fieldLabel);
      addAnswer(field, quantity.value ? quantidadeComUnidade(quantity.value, unit.value) : '');
      return;
    }

    if (fieldLabel instanceof HTMLLabelElement && fieldLabel.htmlFor) {
      const control = root.querySelector(`#${fieldLabel.htmlFor}`);
      if (!control || control.closest('[hidden]')) return;
      if (control.dataset.visatPadrao === '1') {
        const municipio = control.closest('[data-bloco-empregador]')?.querySelector('[data-key^="mun"]');
        if (!municipio?.value.trim()) return;
      }
      const field = addField(block, labelText, opcional, fieldLabel);
      if (control instanceof HTMLSelectElement) {
        const selected = control.value
          ? Array.from(control.selectedOptions).map((option) => option.textContent.trim())
          : [];
        addAnswer(field, selected.join('; '));
      } else {
        const value = control.type === 'date' && control.value
          ? formatDate(control.value)
          : control.value;
        addAnswer(field, value);
      }
    }
  });

  for (const block of blocosDaTela.values()) {
    if (block.children.length > 1) blocks.append(block);
  }
});
}

// Unidade de tempo por extenso e no plural correto: "37 anos", "1 ano", "11 meses".
function quantidadeComUnidade(quantidade, unidade) {
  // "1 ano", "37 anos", "1 mês", "11 meses" (aceita Hora/Dia/Mês/Ano no singular ou no plural).
  const formas = { hora: ['hora', 'horas'], horas: ['hora', 'horas'], dia: ['dia', 'dias'], dias: ['dia', 'dias'],
    mes: ['mês', 'meses'], meses: ['mês', 'meses'], ano: ['ano', 'anos'], anos: ['ano', 'anos'] };
  const chave = String(unidade || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const forma = formas[chave];
  if (!forma) return [quantidade, unidade].filter(v => v !== null && v !== undefined && v !== '').join(' ');
  return quantidade + ' ' + forma[Number(quantidade) === 1 ? 0 : 1];
}

// PDF final da ficha (pdf-lib), usado para baixar e para anexar ao e-mail.
function agravoDaFicha() {
  return options.obito ? 'Óbito por acidente de trabalho' : config.agravo;
}

function nomePdfFinal() {
  const slug = agravoDaFicha().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
  return 'VISAT_' + slug + '_' + today + (VISAT_HOMOLOGACAO ? '_HOMOLOGACAO' : '') + '.pdf';
}

function rotuloResumo(el) {
  return el.dataset.summary;
}

function valorResumo(el) {
  const key = el.dataset.key || el.dataset.chips;
  let valor = state.values[key];
  if (Array.isArray(valor)) return valor.join('; ');
  if (el.type === 'date' && valor) return formatDate(valor);
  if (el.classList && el.classList.contains('unit-row')) {
    const quantidade = el.querySelector('input[data-key]');
    const unidade = el.querySelector('select[data-key]');
    return quantidade && quantidade.value ? quantidadeComUnidade(quantidade.value, unidade.value) : '';
  }
  return valor || '';
}

function mostrarRevisaoDeCampos() {
  const resumo = root.querySelector('#summaryGrid');
  root.querySelector('[data-visat-revisao]')?.remove();
  const grupos = [
    { tela: 1, campos: [
      [['codUnidNotif'], 'Código CNES'],
      [['cid', 'cid10', 'cidCod', 'cidDiag'], 'CID-10 do caso'],
      [['cidCausa'], 'Causa do acidente — CID-10']
    ] },
    { tela: 2, campos: [
      [['raca'], 'Raça/cor'],
      [['escolaridade'], 'Escolaridade']
    ] }
  ];
  const secaoEvolucao = root.querySelector('[data-chips="evolucao"]')?.closest('.screen');
  if (secaoEvolucao) grupos.push({ tela: Number(secaoEvolucao.dataset.screen), campos: [[['evolucao'], 'Evolução do caso']] });
  const secaoOcupacao = root.querySelector('[data-key="ocupacao"]')?.closest('.screen');
  if (secaoOcupacao) grupos.push({
    tela: Number(secaoOcupacao.dataset.screen),
    campos: [[['ocupacao'], 'Ocupação (CBO)'], [['cnae'], 'Atividade econômica (CNAE)']]
  });

  const caixa = document.createElement('section');
  caixa.dataset.visatRevisao = '1';
  caixa.className = 'highlight-box';
  const titulo = document.createElement('h3');
  titulo.className = 'visat-sequencia-titulo';
  titulo.textContent = 'Conferir campos complementares';
  const texto = document.createElement('p');
  const lista = document.createElement('ul');
  let total = 0;
  let preenchidos = 0;
  let revisar = 0;
  const semInformacao = /^(ignorado|não informado|desconhecido)$/i;
  for (const grupo of grupos) {
    for (const [chaves, rotulo] of grupo.campos) {
      const secao = getScreens()[grupo.tela - 1];
      const valores = chaves.filter(chave => secao.querySelector(
        '[data-key="' + chave + '"], [data-chips="' + chave + '"]'
      )).map(chave => String(state.values[chave] ?? '').trim());
      if (!valores.length) continue;
      total++;
      if (valores.some(v => v && !semInformacao.test(v))) {
        preenchidos++;
        continue;
      }
      revisar++;
      const item = document.createElement('li');
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'btn';
      botao.dataset.variant = 'outline';
      botao.textContent = rotulo + (valores.some(v => semInformacao.test(v)) ? ' · ignorado' : ' · em branco');
      botao.addEventListener('click', () => {
        showScreen(grupo.tela);
        const campo = chaves.map(chave => secao.querySelector(
          '[data-key="' + chave + '"], [data-chips="' + chave + '"]'
        )).find(Boolean);
        if (campo) focarCampo(campo);
      });
      item.append(botao);
      lista.append(item);
    }
  }
  texto.textContent = preenchidos + ' de ' + total + ' itens prioritários com informação. ' +
    (revisar ? 'Selecione um item para conferir na etapa correspondente.' : 'Confira também os dados específicos do agravo.');
  caixa.append(titulo, texto);
  if (revisar) caixa.append(lista);
  resumo.before(caixa);
}

function buildSummary() {
mostrarRevisaoDeCampos();
const marcados = root.querySelectorAll('[data-summary]');
const items = marcados.length
  ? Array.from(marcados).filter(el => !el.closest('[hidden]')).map((el) => [rotuloResumo(el), valorResumo(el)])
  : [
['Nome', state.values.nome],
['Data do acidente', state.values.dataAcidente ? formatDate(state.values.dataAcidente) : ''],
['Tipo de acidente', state.values.tipoAcidente],
['Parte do corpo', state.values.parteCorpo],
['Evolução', state.values.evolucao],
['CAT emitida', state.values.cat]
];
// Mesma regra do PDF: campo vazio ou oculto não aparece no resumo.
root.querySelector('#summaryGrid').innerHTML = items
  .filter(([, val]) => String(val ?? '').trim())
  .map(([k, val]) => '<div class="summary-item"><span>' + escapeHtml(k) + '</span><strong>' + escapeHtml(val) + '</strong></div>')
  .join('');
}

function formatDate(iso) {
const [y, m, d] = iso.split('-');
return d + '/' + m + '/' + y;
}

function escapeHtml(s) {
return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

btnContinuar.addEventListener('click', () => finalizarFicha());
area.addEventListener('input', evento => {
  if (evento.isTrusted) root.querySelector('[data-visat-pendencias]')?.remove();
});
area.addEventListener('change', evento => {
  if (evento.isTrusted) root.querySelector('[data-visat-pendencias]')?.remove();
});


root.querySelector('#btnRevisar').addEventListener('click', () => {
showScreen(1);
root.querySelector('.top-bar')?.scrollIntoView({ block: 'start' });
});

const dlg = root.querySelector('#dlgNova');
root.querySelector('[data-dialog-close]').addEventListener('click', () => dlg.close());
const voltarConsulta = root.querySelector('[data-voltar-consulta]');
const confirmarSaida = dlg.cloneNode(true);
confirmarSaida.id = 'dlgVoltarConsulta';
const tituloSaida = confirmarSaida.querySelector('h2');
tituloSaida.id = 'visat-titulo-voltar';
tituloSaida.textContent = 'Descartar o preenchimento?';
confirmarSaida.setAttribute('aria-labelledby', tituloSaida.id);
confirmarSaida.querySelector('p').textContent = 'Ao sair, os dados digitados nesta ficha serão descartados.';
const continuarPreenchendo = confirmarSaida.querySelector('[data-dialog-close]');
continuarPreenchendo.textContent = 'Continuar preenchendo';
continuarPreenchendo.autofocus = true;
continuarPreenchendo.addEventListener('click', () => confirmarSaida.close());
const descartar = confirmarSaida.querySelector('#btnConfirmaNova');
descartar.removeAttribute('id');
descartar.textContent = 'Descartar e voltar';
let destinoSaida = onVoltar;
descartar.addEventListener('click', () => {
  confirmarSaida.close();
  destinoSaida();
});
dlg.after(confirmarSaida);
let valoresIniciais;
function confirmarDescarte(destino) {
  persistInputs();
  if (JSON.stringify(state.values) === valoresIniciais) return false;
  destinoSaida = destino;
  confirmarSaida.showModal();
  return true;
}
root.addEventListener('visat:antes-de-sair', evento => {
  if (confirmarDescarte(evento.detail)) evento.preventDefault();
});
voltarConsulta.addEventListener('click', () => {
  if (!confirmarDescarte(onVoltar)) onVoltar();
});
root.querySelector('#btnNova').addEventListener('click', () => dlg.showModal());
root.querySelector('#btnConfirmaNova').addEventListener('click', () => {
  dlg.close();
  window.montarFormulario(container, onVoltar, options);
});

// Init
window.aplicarLayoutRascunho(root);
indiceFicha = document.createElement('nav');
indiceFicha.className = 'visat-indice-ficha';
indiceFicha.setAttribute('aria-label', 'Seções da ficha');
const indiceLateralReplica = document.documentElement.hasAttribute('data-visat-visual');
if (indiceLateralReplica) {
  indiceFicha.setAttribute('aria-label', 'Blocos da ficha');
  const cabecalhoIndice = document.createElement('strong');
  cabecalhoIndice.className = 'visat-indice-titulo';
  cabecalhoIndice.textContent = 'Blocos da ficha';
  const alternar = document.createElement('button');
  alternar.type = 'button';
  alternar.className = 'visat-indice-alternar';
  alternar.textContent = cabecalhoIndice.textContent;
  alternar.setAttribute('aria-expanded', 'false');
  alternar.addEventListener('click', () => {
    alternar.setAttribute('aria-expanded', String(alternar.getAttribute('aria-expanded') !== 'true'));
  });
  indiceFicha.append(cabecalhoIndice, alternar);
}

const nomesSecoes = ['Dados gerais', 'Pessoa', 'Residência', 'Trabalho'];
function adicionarAtalho(rotulo, destino) {
  const atalho = document.createElement('button');
  atalho.type = 'button';
  atalho.className = 'btn';
  atalho.dataset.variant = 'ghost';
  atalho.textContent = rotulo;
  atalho.addEventListener('click', () => {
    if (indiceLateralReplica) {
      indiceFicha.querySelector('[aria-current]')?.removeAttribute('aria-current');
      atalho.setAttribute('aria-current', 'location');
      indiceFicha.querySelector('.visat-indice-alternar').setAttribute('aria-expanded', 'false');
    }
    if (!destino.matches('button')) destino.tabIndex = -1;
    destino.focus({ preventScroll: true });
    destino.scrollIntoView({ block: 'start' });
  });
  indiceFicha.append(atalho);
}
getScreens().slice(0, TOTAL).forEach((tela, indice) => {
  const titulo = tela.querySelector('h1');
  if (titulo) adicionarAtalho(indiceLateralReplica ? titulo.textContent.trim() : (nomesSecoes[indice] || titulo.textContent.trim()), titulo);
});
adicionarAtalho('Conclusão', btnContinuar);
if (indiceLateralReplica) indiceFicha.querySelector('.btn')?.setAttribute('aria-current', 'location');
voltarConsulta.textContent = '← Voltar à seleção de agravos';
area.before(voltarConsulta, indiceFicha);
restoreInputs();
// A primeira digitação já precisa encontrar os ouvintes da busca, mesmo antes do observador da página.
window.visatMontarCadastroEmpregador?.(root);
window.visatMontarBuscaEmpregador?.(root);
window.visatMontarBuscaEmpregador?.(root, true);
window.visatConfigurarIdade(root);
persistInputs();
valoresIniciais = JSON.stringify(state.values);
showScreen(1);
const activeHeading = root.querySelector('.screen.active h1');
if (activeHeading) {
  activeHeading.tabIndex = -1;
  activeHeading.focus({ preventScroll: true });
}
// Ao abrir a ficha, a tela começa no início do formulário, com "Dados gerais" visível.
// No Google Sites o quadro é alto e quem rola é a página do Sites: scrollIntoView rola também a página que incorpora a ficha.
requestAnimationFrame(() => {
  const topo = root.getBoundingClientRect().top + window.scrollY - 8;
  window.scrollTo({ top: Math.max(0, topo), behavior: 'auto' });
  try { root.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (erro) { /* navegador sem suporte */ }
  const rolagem = document.querySelector('html.visat-em-quadro #principal');
  if (rolagem) {
    rolagem.style.removeProperty('--visat-espaco-topo');
    rolagem.scrollTop = 0;
  }
});
return root;
};


;
/*
 * ajustes-replica.js — Modelo final das fichas da página "Como notificar" (VISAT Florianópolis).
 * Página oficial do Google Sites (notificacao.html): itens comuns e ajustes específicos em todas as fichas (18/11/2026).
 * Réplica para testes (replica-como-notificar.html): aplicado às 10 fichas.
 * Aplica os ajustes da "versão qualificada" das 10 fichas (17/11/2026), depois de cada ficha ser montada:
 *  - 1b: subtítulo da etapa; retira distrito, unidade investigadora e Anti-HBs do paciente-fonte (ficha oficial);
 *        vírus da conversão e data do óbito só quando cabem.
 *  - 1c: lista de agentes só com "Sim"; data do óbito só com evolução = óbito.
 *  - 1c, 1h, 1i: tempo de exposição ao tabaco só com "Sim" ou "Ex-fumante".
 *  - 1b a 1i: texto final "Descrição do caso".
 * Reduções aprovadas pela usuária em 17/11/2026 (todas as fichas):
 *  - Tipo de notificação, agravo e CID-10 do agravo viram uma linha de título (continuam no PDF).
 *  - Município e UF no mesmo quadro, com o código IBGE dentro; CNES dentro do quadro da unidade (continuam no PDF).
 *  - Situação cadastral e matriz/filial viram um aviso curto embaixo do CNPJ (só na tela).
 *  - Local de atuação do servidor sem CEP e endereço.
 *  - Sem "Data do preenchimento" (repete a data da notificação).
 *  - "Descrição do caso" e "Outras informações" num campo só.
 *  - Gestante só com sexo feminino; dois espaços no CID da lesão abrem os grupos da CID-10 (cid-qualificado.js).
 *  - Sem o bloco "Responsável pela notificação" (nome, função e e-mail).
 *  - 1a e 1j: sem "Horas após o início da jornada"; "Fatores que contribuíram" mantido.
 *  - 1e: sinais e sintomas com orientação; sem texto livre repetido no meio da ficha.
 *  - 1h: agravos associados sem "Nenhum" (ficha oficial); resultado da prova funcional só com "Sim".
 */
(function () {
  'use strict';
  if (typeof window.montarFormulario !== 'function') return;
  const original = window.montarFormulario;

  const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  function caixa(el) {
    if (!el) return null;
    let c = el.closest('.unit-row')?.parentElement || el;
    while (c.parentElement && !c.parentElement.matches('.field-group, .draft-row, .visat-linha-campos, .pair-row')) c = c.parentElement;
    return c;
  }
  const campo = (root, chave) => root.querySelector('[data-key="' + chave + '"], [data-chips="' + chave + '"]');
  function condicao(root, chave, atributo, valor) {
    const c = caixa(campo(root, chave));
    if (!c) return;
    c.setAttribute(atributo, valor);
    c.hidden = true; // começa vazio: a condição ainda não se aplica
  }
  function remover(root, chave) {
    const c = caixa(campo(root, chave));
    if (!c) return;
    const linha = c.parentElement;
    c.remove();
    if (linha && linha.matches('.draft-row, .visat-linha-campos, .pair-row') && !linha.querySelector('[data-key], [data-chips]')) linha.remove();
  }
  function rotulo(root, chave, texto, dica) {
    const el = campo(root, chave);
    const c = caixa(el);
    const l = c?.querySelector('.field-label');
    if (l) l.textContent = texto;
    if (dica !== undefined && el && 'placeholder' in el) el.placeholder = dica;
  }
  function tirarOpcao(root, chave, valor) {
    root.querySelector('[data-chips="' + chave + '"] .chip[data-value="' + valor + '"]')?.remove();
    // Lista suspensa equivalente (quando o grupo é exibido como lista)
    const grupo = root.querySelector('[data-chips="' + chave + '"]');
    const lista = grupo?.nextElementSibling;
    if (lista && lista.tagName === 'SELECT') [...lista.options].filter(o => o.value === valor).forEach(o => o.remove());
  }


  // ---------- Reduções comuns (aprovadas em 17/11/2026) ----------
  // Some da tela, mas continua no PDF (o PDF ignora só blocos com o atributo hidden).
  function soNoPdf(el) {
    const c = caixa(el);
    if (!c) return null;
    c.dataset.visatSoPdf = '';
    c.style.setProperty('display', 'none', 'important');
    return c;
  }
  // codigo: campo (ou lista de campos) que alimenta o texto; prefixo: texto fixo ou função que monta o texto.
  function textoDoCodigo(codigo, ancora, prefixo, dentro) {
    if (!codigo || !ancora) return;
    const fontes = Array.isArray(codigo) ? codigo.filter(Boolean) : [codigo];
    const montar = typeof prefixo === 'function' ? prefixo
      : () => { const v = String(fontes[0].value || '').trim(); return v ? prefixo + ' ' + v : ''; };
    const caixaAncora = caixa(ancora) || ancora.parentElement;
    const nota = document.createElement(dentro ? 'span' : 'small');
    nota.dataset.visatCodigoTexto = '';
    let posicionar = () => {};
    if (dentro) {
      // Texto dentro do quadro, logo depois do que foi digitado (ex.: "Florianópolis – SC · 420540").
      caixaAncora.style.position = 'relative';
      const cs = getComputedStyle(ancora);
      Object.assign(nota.style, {
        position: 'absolute', transform: 'translateY(-50%)', pointerEvents: 'none', whiteSpace: 'nowrap',
        font: cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, color: '#5b6b80', overflow: 'hidden', textOverflow: 'ellipsis'
      });
      nota.setAttribute('aria-hidden', 'true');
      const medidor = document.createElement('canvas').getContext('2d');
      const padraoPadding = cs.paddingRight;
      posicionar = () => {
        if (nota.hidden || !ancora.value) { nota.hidden = true; ancora.style.paddingRight = padraoPadding; return; }
        const st = getComputedStyle(ancora);
        medidor.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily;
        const esquerda = ancora.offsetLeft + parseFloat(st.paddingLeft) + parseFloat(st.borderLeftWidth) + medidor.measureText(ancora.value).width + 4;
        const limite = ancora.offsetLeft + ancora.offsetWidth - 10;
        nota.style.top = (ancora.offsetTop + ancora.offsetHeight / 2) + 'px';
        nota.style.left = esquerda + 'px';
        nota.style.maxWidth = Math.max(0, limite - esquerda) + 'px';
        ancora.style.paddingRight = Math.min(nota.offsetWidth + 14, ancora.offsetWidth / 2) + 'px';
      };
      if ('ResizeObserver' in window) new ResizeObserver(() => posicionar()).observe(ancora);
      ancora.addEventListener('input', () => posicionar());
    } else {
      nota.className = 'field-help';
    }
    const atualizar = () => {
      const t = montar();
      nota.textContent = t;
      nota.hidden = !t;
      if (dentro) ancora.setAttribute('aria-description', t);
      posicionar();
    };
    fontes.forEach(f => ['input', 'change'].forEach(t => f.addEventListener(t, atualizar)));
    // O preenchimento automático pode gravar o código sem disparar evento: confere também ao sair do campo.
    ancora.addEventListener('blur', () => setTimeout(atualizar, 300));
    ancora.addEventListener('change', () => setTimeout(atualizar, 300));
    ancora.addEventListener('input', () => setTimeout(atualizar, 300));
    caixaAncora.append(nota);
    atualizar();
  }
  function reducoesComuns(root, options) {
    const porId = id => root.querySelector('#' + id);
    // 1. Linha de título no lugar de tipo, agravo e CID-10 do agravo.
    const tipo = porId('sinan-tipo'), agravo = porId('sinan-agravo'), cid = porId('sinan-cidAgravo');
    const gerais = (agravo || tipo)?.closest('.screen');
    if (root.hasAttribute('data-visat-ficha-digital') && gerais) {
      const cabecalho = document.getElementById('identificacao-ficha-digital').content.cloneNode(true);
      cabecalho.querySelector('[data-agravo]').textContent = options.obito ? root.querySelector('.pill').textContent : agravo.value;
      if (options.templateId !== 'form-acidente-template') {
        cabecalho.querySelector('[data-tipo]').textContent = tipo.value.replace(/^2 – Individual$/, 'Notificação individual');
      }
      cabecalho.querySelector('[data-cid]').textContent = cid.value;
      gerais.before(cabecalho);
    } else if (gerais && !gerais.querySelector('[data-visat-titulo-agravo]')) {
      const linha = document.createElement('p');
      linha.className = 'visat-titulo-agravo';
      linha.dataset.visatTituloAgravo = '';
      linha.textContent = [tipo?.value.replace(/^2 – Individual/, 'Notificação individual'), agravo?.value, cid?.value ? 'CID-10 ' + cid.value : '']
        .filter(Boolean).join(' · ');
      Object.assign(linha.style, { margin: '0 0 12px', padding: '8px 12px', borderRadius: '8px', background: '#f3f8fc',
        border: '1px solid #c9dcec', fontWeight: '700', color: '#112C45', fontSize: '14px' });
      const grade = gerais.querySelector('.field-group');
      (grade || gerais).before(linha);
    }
    [tipo, agravo, cid].forEach(soNoPdf);
    // 2. Município e UF no mesmo quadro, com o código IBGE dentro (UF e código continuam no PDF).
    //    A UF aparece separada só se ficar vazia com o município preenchido (digitado sem escolher na lista).
    const juntar = (uf, mun, ibge) => {
      if (!uf || !mun) return;
      const caixaUf = soNoPdf(uf);
      if (ibge) soNoPdf(ibge);
      const rot = caixa(mun)?.querySelector('.field-label');
      if (rot && !/UF/.test(rot.textContent)) rot.textContent = rot.textContent.replace(/^Município/, 'Município / UF');
      textoDoCodigo([uf, ibge, mun], mun, () => {
        const u = String(uf.value || '').trim(), c = ibge ? String(ibge.value || '').trim() : '';
        if (!String(mun.value || '').trim() || (!u && !c)) return '';
        return (u ? '– ' + u : '') + (c ? ' · ' + c : '');
      }, true);
      const reserva = () => {
        const mostrar = !!String(mun.value || '').trim() && !String(uf.value || '').trim();
        if (caixaUf) caixaUf.style.setProperty('display', mostrar ? '' : 'none', mostrar ? '' : 'important');
        window.visatBalancearLinhas?.();
      };
      ['input', 'change', 'blur'].forEach(t => { mun.addEventListener(t, () => setTimeout(reserva, 350)); uf.addEventListener(t, reserva); });
    };
    juntar(porId('sinan-uf-notif'), porId('sinan-mun-notif'), porId('sinan-ibge-notif'));
    juntar(porId('sinan-uf-res'), porId('sinan-mun-res'), porId('sinan-ibge-res'));
    [['ufOcorrencia', 'munOcorrencia', 'ibgeOcorrencia'], ['ufAtendimento', 'munAtendimento', 'ibgeAtendimento']]
      .forEach(([u, m, c]) => juntar(campo(root, u), campo(root, m), campo(root, c)));
    [['sinan-cod-unid', 'sinan-unid', true], ['cnesAtendimento', 'unidAtendimento', false]].forEach(([cod, uni, id]) => {
      const c = id ? porId(cod) : campo(root, cod), u = id ? porId(uni) : campo(root, uni);
      if (c && u && soNoPdf(c)) textoDoCodigo(c, u, () => (String(c.value || '').trim() ? '· CNES ' + c.value.trim() : ''), true);
    });
    // Dados gerais (grade de 12 colunas): linha vazia some; a coluna que sobrou vai para o campo mais largo.
    root.querySelectorAll('.draft-grid-12').forEach(linha => {
      const visiveis = [...linha.children].filter(c => !c.hidden && c.style.display !== 'none');
      if (!visiveis.length) { linha.style.setProperty('display', 'none', 'important'); return; }
      const span = c => Number(([...c.classList].find(x => /^draft-span-\d+$/.test(x)) || 'draft-span-0').split('-').pop());
      const sobra = 12 - visiveis.reduce((t, c) => t + span(c), 0);
      if (sobra <= 0 || sobra >= 12) return;
      const maior = visiveis.reduce((a, b) => (span(b) > span(a) ? b : a));
      const atual = span(maior);
      maior.classList.remove('draft-span-' + atual);
      maior.classList.add('draft-span-' + (atual + sobra));
    });
    // Gestante só aparece com sexo feminino (masculino segue "Não se aplica" no registro, fora da tela).
    const gestante = root.querySelector('[data-chips="gestante"]');
    const caixaGestante = gestante && caixa(gestante);
    if (caixaGestante) {
      const sexo = root.querySelector('[data-chips="sexo"]');
      const aplicar = () => {
        const fem = sexo?.querySelector('.chip.selected')?.dataset.value === 'Feminino';
        if (caixaGestante.hidden === !fem) return;
        caixaGestante.hidden = !fem;
        window.visatBalancearLinhas?.();
      };
      aplicar();
      if (sexo) new MutationObserver(aplicar).observe(sexo, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    // Número e complemento no mesmo quadro (cada valor continua em seu campo no PDF).
    const combinar = (a, b, titulo, larguraA) => {
      const ca = caixa(a), cb = caixa(b);
      if (!ca || !cb || ca.closest('[data-visat-combo]')) return;
      const combo = document.createElement('div');
      combo.dataset.visatCombo = '';
      const rot = document.createElement('label');
      rot.className = 'field-label';
      rot.htmlFor = a.id;
      rot.dataset.visatSomenteTela = '';
      rot.textContent = titulo;
      const linha = document.createElement('div');
      linha.style.display = 'flex';
      ca.before(combo);
      combo.append(rot, linha);
      linha.append(ca, cb);
      [ca, cb].forEach(c => { const l = c.querySelector('.field-label'); if (l) l.style.setProperty('display', 'none', 'important'); });
      ca.style.flex = '0 0 ' + larguraA;
      cb.style.flex = '1 1 auto';
      cb.style.minWidth = '0';
      Object.assign(a.style, { borderTopRightRadius: '0', borderBottomRightRadius: '0' });
      Object.assign(b.style, { borderTopLeftRadius: '0', borderBottomLeftRadius: '0', marginLeft: '-1px' });
      if (!a.placeholder) a.placeholder = 'Nº';
      if (!b.placeholder) b.placeholder = 'Complemento (apto., bloco…)';
      setTimeout(() => window.visatBalancearLinhas?.(), 0);
    };
    combinar(porId('sinan-num'), porId('sinan-comp'), 'Número e complemento', '32%');
    // Aplicativo: sem "Tipo de aplicativo"; fica só "Qual aplicativo?" (texto), quando a resposta é Sim.
    remover(root, 'tipoAplicativo');
    // Link do CADSUS com texto curto.
    root.querySelectorAll('a[href*="cadastro.saude.gov.br"]').forEach(a => {
      a.textContent = 'Consultar CADSUS';
      a.title = 'Acesso restrito a operadores autorizados';
    });
    // Confirmações ("Unidade identificada.", "Município identificado.") aparecem e somem depois de 2,5 s.
    const temporizadores = new WeakMap();
    const avisarESair = el => {
      clearTimeout(temporizadores.get(el));
      el.style.removeProperty('display');
      el.style.opacity = '1';
      el.style.transition = 'opacity .4s';
      if (el.dataset.estado !== 'validado' || !el.textContent.trim()) return;
      temporizadores.set(el, setTimeout(() => {
        el.style.opacity = '0';
        temporizadores.set(el, setTimeout(() => el.style.setProperty('display', 'none'), 420));
      }, 2500));
    };
    new MutationObserver(mudancas => {
      const vistos = new Set();
      mudancas.forEach(m => {
        const alvo = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest?.('.visat-estado-codigo');
        if (alvo && !vistos.has(alvo)) { vistos.add(alvo); avisarESair(alvo); }
        m.addedNodes?.forEach(n => { if (n.nodeType === 1 && n.matches('.visat-estado-codigo')) avisarESair(n); });
      });
    }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-estado'] });
    // Opção repetida no mesmo grupo (ex.: "Ignorado" duas vezes em Agente, ficha 1b) aparece uma vez só.
    root.querySelectorAll('[data-chips]').forEach(g => {
      const vistos = new Set();
      g.querySelectorAll('.chip').forEach(c => { if (vistos.has(c.dataset.value)) c.remove(); else vistos.add(c.dataset.value); });
    });
    // CEP no padrão 00000-000.
    root.querySelectorAll('#sinan-cep, [data-bloco-empregador] input[data-key^="cep"]').forEach(cep => {
      if (cep.dataset.visatMascaraCep) return;
      cep.dataset.visatMascaraCep = '1';
      cep.setAttribute('inputmode', 'numeric');
      cep.maxLength = 9;
      const aplicar = () => {
        const d = cep.value.replace(/\D/g, '').slice(0, 8);
        const f = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
        if (f !== cep.value) cep.value = f;
      };
      cep.addEventListener('input', aplicar);
      cep.addEventListener('change', aplicar);
      aplicar();
    });
    // Unidades de tempo conforme o número: 1 → Hora, Dia, Mês, Ano; demais → Horas, Dias, Meses, Anos.
    // O valor gravado continua o mesmo.
    const UNIDADES = {
      hora: ['Hora', 'Horas'], horas: ['Hora', 'Horas'], dia: ['Dia', 'Dias'], dias: ['Dia', 'Dias'],
      'mês': ['Mês', 'Meses'], mes: ['Mês', 'Meses'], meses: ['Mês', 'Meses'], ano: ['Ano', 'Anos'], anos: ['Ano', 'Anos']
    };
    const camposNumero = [...root.querySelectorAll('input[data-key]')];
    root.querySelectorAll('.unit-row select, select[data-key$="Unidade"], select[data-key$="Un"], select[data-key$="Unid"]').forEach(sel => {
      const opcoes = [...sel.options].filter(o => UNIDADES[o.text.trim().toLowerCase()]);
      if (!opcoes.length) return;
      opcoes.forEach(o => {
        const formas = UNIDADES[o.text.trim().toLowerCase()];
        if (!o.hasAttribute('value')) o.value = o.text.trim();
        o.dataset.visatFormas = formas.join('|');
      });
      // Tempo na ocupação: Meses e Anos. Tempo de exposição ao agente: Dias, Meses e Anos.
      const chave = sel.dataset.key || '';
      const tirar = /^tempoOcup|^tempoUnidade$/.test(chave) ? /^(Hora|Dia)/
        : /^(tempoExposicao|tempoExp|exp|agente)Un/.test(chave) ? /^Hora/ : null;
      if (tirar) {
        opcoes.filter(o => tirar.test(o.dataset.visatFormas)).forEach(o => {
          if (o.selected) { const ano = opcoes.find(x => /^Ano/.test(x.dataset.visatFormas)); if (ano) ano.selected = true; }
          o.remove();
        });
      }
      const numero = camposNumero.filter(i => i.compareDocumentPosition(sel) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
      const atualizar = () => {
        const n = Number(String(numero?.value || '').replace(',', '.'));
        const singular = n === 1;
        [...sel.options].forEach(o => {
          if (!o.dataset.visatFormas) return;
          const [um, varios] = o.dataset.visatFormas.split('|');
          o.text = singular ? um : varios;
        });
      };
      if (numero) { numero.addEventListener('input', atualizar); numero.addEventListener('change', atualizar); }
      atualizar();
    });
    // Telefone no padrão (DD) 99999-9999 ou (DD) 9999-9999: só números, DDD de 2 dígitos sem o zero,
    // no máximo 11 dígitos. Incompleto: aviso ao sair do campo.
    const formatarTelefone = v => {
      let d = String(v || '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
      if (!d) return '';
      if (d.length <= 2) return '(' + d;
      const ddd = d.slice(0, 2), n = d.slice(2);
      if (n.length <= 4) return '(' + ddd + ') ' + n;
      const corte = n.length === 9 ? 5 : 4;
      return '(' + ddd + ') ' + n.slice(0, corte) + '-' + n.slice(corte);
    };
    root.querySelectorAll('#sinan-tel, input[type="tel"], [data-key="telEmp"], [data-key="telefone"], [data-key="telefoneRes"]').forEach(tel => {
      if (tel.dataset.visatMascaraTel || tel.tagName !== 'INPUT') return;
      tel.dataset.visatMascaraTel = '1';
      tel.setAttribute('inputmode', 'tel');
      tel.maxLength = 15;
      tel.placeholder = '(48) 99999-9999';
      const aviso = document.createElement('small');
      aviso.className = 'field-help';
      aviso.style.color = '#B3261E';
      aviso.hidden = true;
      tel.parentElement.append(aviso);
      const aplicar = () => {
        const f = formatarTelefone(tel.value);
        if (f !== tel.value) tel.value = f;
      };
      tel.addEventListener('input', aplicar);
      tel.addEventListener('change', aplicar);
      tel.addEventListener('blur', () => {
        aplicar();
        const n = tel.value.replace(/\D/g, '').length;
        const ruim = n > 0 && n < 10;
        aviso.textContent = ruim ? 'Telefone incompleto: informe DDD + número, ex.: (48) 99142-6513.' : '';
        aviso.hidden = !ruim;
        tel.toggleAttribute('aria-invalid', ruim);
      });
      aplicar();
    });
    // 4. Local de atuação do servidor sem CEP e endereço.
    remover(root, 'cepAtuacao');
    remover(root, 'enderecoAtuacao');
    // 5. Sem data do preenchimento (repete a data da notificação).
    ['dataFechamento', 'data', 'dataFinal'].forEach(k => {
      const el = campo(root, k);
      if (el && el.type === 'date') remover(root, k);
    });
    setTimeout(() => window.visatBalancearLinhas?.(), 0);
    // 8. Sem o bloco "Responsável pela notificação" (decisão da usuária em 17/11/2026):
    //    quem notifica fica identificado pelo "Seu e-mail" da janela de envio e pela assinatura no PDF.
    root.querySelectorAll('[data-visat-responsavel]').forEach(secao => secao.remove());
    ['profissional', 'investigador', 'funcao', 'funcaoProfissional', 'funcaoInvestigador', 'emailProfissional'].forEach(k => remover(root, k));
    // 7. Sem "Horas após o início da jornada" (decisão da usuária em 17/11/2026; campo 51 da ficha do Sinan).
    remover(root, 'tempoJornada');
    // 6. Descrição e outras informações num campo só.
    remover(root, 'observacoesRascunho');
    const acidente = options && options.templateId === 'form-acidente-template';
    if (acidente) rotulo(root, 'atividade', 'Descrição sumária do acidente e observações');
    else rotulo(root, 'descricaoRascunho', 'Descrição do caso e observações');
  }


  // ---------- Layout da ficha 1a: grade de 4 colunas, caixas do mesmo tamanho ----------
  // Cada linha: [chave, colunas]. Campos condicionais ficam na mesma linha e só ocupam espaço quando aparecem.
  // Blocos comuns a todas as fichas (mesma posição e tamanho em todas).
  const LAYOUT_COMUM = [
    [['#sinan-nome', 2], ['#sinan-nasc', 1], ['#sinan-idade', 1]],
    [['sexo', 1], ['gestante', 1], ['raca', 1], ['#sinan-esc', 1]],
    [['#sinan-cpf', 1], ['#sinan-sus', 1], ['#sinan-mae', 3]],
    [['#sinan-residencia-pais', 1], ['#sinan-pais', 3], ['#sinan-mun-res', 3]],
    [['#sinan-cep', 1], ['#sinan-logr', 2], ['#sinan-num', 1]],
    [['#sinan-bairro', 1], ['#sinan-tel', 1], ['zona', 2]],
    [['ocupacao', 2], ['situacao', 2]],
    [['tempoNum|tempoValor|tempoOcupacao|tempoOcup', 1], ['plataformaDigital', 1], ['qualAplicativo', 2]],
    [['ocupacaoAnterior', 2], ['localAtuacao', 2]]
  ];
  const LAYOUT_ACIDENTE = [
    [['horaAcidente', 1], ['tipoAcidente', 1], ['munOcorrencia', 2]],
    [['outrosAtingidos', 1], ['outrosAtingidosQuantidade', 1], ['atendimentoMedico', 1]],
    [['dataAtendimento', 1], ['munAtendimento', 1], ['unidAtendimento', 2]],
    [['parteCorpo', 4]],
    [['parteCorpoOutra', 2], ['regime', 2]],
    [['fatores', 4]],
    [['evolucao', 4]],
    [['cat', 4]],
    [['atividade', 4]]
  ];
  // Demais campos (dados do agravo das doenças, 1b, 1e, 1j): grade de 4 colunas na ordem da ficha,
  // com largura padronizada pelo tipo de campo.
  function larguraPadrao(c) {
    if (c.querySelector('[data-chips="sintomas"], [data-chips="agravos"], [data-chips="condutas"]')) return 4;
    if (c.querySelector('[data-chips="afastamento"], [data-chips="outrosTrab"], [data-chips="caps"], [data-chips="outrosTrabalhadores"]')) return 2;
    if (c.querySelector('textarea') || c.matches('.highlight-box, [data-visat-aviso-cat]')) return 4;
    const chips = [...c.querySelectorAll('[data-chips]:not([style*="display: none"]) .chip')];
    if (chips.length) {
      const texto = chips.reduce((t, x) => t + x.textContent.trim().length, 0);
      if (chips.length > 6 || texto > 70) return 4;
      if (chips.length <= 3 && texto <= 26) return 1;
      return 2;
    }
    const sel = c.querySelector('select');
    if (sel && !c.querySelector('.unit-row')) {
      const maior = Math.max(0, ...[...sel.options].map(o => o.text.trim().length));
      if (maior > 34) return 4;
      return maior > 18 ? 2 : 1;
    }
    if (c.querySelector('.unit-row, input[type="date"], input[type="time"], input[type="number"]')) return 1;
    const rotulo = c.querySelector('.field-label')?.textContent.trim() || '';
    const chave = c.querySelector('[data-key]')?.dataset.key || '';
    if (/nome|endere|logr|empresa|ocupa|mun|unid|estabelec|descr|especif|outr|qual|cid|agente|vínculo|vinculo/i.test(chave + ' ' + rotulo) || rotulo.length > 30) return 2;
    return 1;
  }
  function larguraNaGrade(caixa, colunas) {
    if (document.documentElement.classList.contains('visat-teste-compacto')) {
      caixa.dataset.visatColunas = String(colunas);
      caixa.style.setProperty('--visat-colunas-previstas', String(colunas));
      return;
    }
    caixa.style.setProperty('grid-column', 'span ' + colunas, 'important');
  }
  function gradeAutomatica(root) {
    const ESTRUTURA = 'section, details, .field-group, .draft-detalhes, .visat-sequencia, [data-visat-secao-complementar], .visat-painel-causa';
    const ehCampo = el => el.nodeType === 1 && !el.matches(ESTRUTURA + ', .visat-titulo-agravo, h1, h2, h3, p, .screen-title, .screen-sub')
      && !el.querySelector(ESTRUTURA) && !!el.querySelector('.field-label, [data-chips]');
    const ehLinha = el => el.matches('.draft-row, .visat-linha-campos, .pair-row');
    root.querySelectorAll('.screen .field-group').forEach(grupo => {
      if (grupo.closest('section.visat-r, .visat-painel-causa, [data-bloco-empregador]')) return;
      let secao = null;
      [...grupo.children].forEach(filho => {
        const caixas = ehLinha(filho) ? [...filho.children].filter(ehCampo) : (ehCampo(filho) ? [filho] : []);
        if (!caixas.length) { if (!filho.matches('section.visat-r')) secao = null; return; }
        if (!secao) {
          secao = document.createElement('section');
          secao.className = 'visat-r';
          secao.style.setProperty('grid-column', '1 / -1', 'important');
          filho.before(secao);
        }
        caixas.forEach(c => {
          larguraNaGrade(c, larguraPadrao(c));
          c.removeAttribute('data-visat-span');
          secao.append(c);
        });
        if (ehLinha(filho) && !filho.querySelector('[data-key], [data-chips]')) filho.remove();
      });
    });
  }

  function caixaLayout(root, chave) {
    const el = /^[#\[]/.test(chave) ? root.querySelector(chave)
      : chave.split('|').map(k => campo(root, k)).find(Boolean);
    if (!el) return null;
    const combo = el.closest('[data-visat-combo]');
    if (combo) return combo;
    return caixa(el);
  }
  function aplicarLayout(root, linhas) {
    const antigas = new Set();
    let anterior = null;
    const grupoDe = el => el.closest('.field-group');
    linhas.forEach(linha => {
      const itens = linha.map(([k, n]) => [caixaLayout(root, k), n]).filter(([c]) => c && !c.closest('section.visat-r'));
      if (!itens.length) return;
      let ref = itens[0][0];
      while (ref.parentElement && ref.parentElement.matches('.draft-row, .visat-linha-campos, .pair-row')) ref = ref.parentElement;
      // Linhas do mesmo bloco ficam numa só grade: campo oculto não deixa buraco, os seguintes sobem.
      let secao;
      if (anterior && grupoDe(anterior) && grupoDe(anterior) === grupoDe(ref)) secao = anterior;
      else {
        secao = document.createElement('section'); // <section>: o balanceador de linhas não mexe nela
        secao.className = 'visat-r';
        secao.style.setProperty('grid-column', '1 / -1', 'important');
        ref.before(secao);
      }
      anterior = secao;
      itens.forEach(([c, n]) => {
        const pai = c.parentElement;
        if (pai && pai.matches('.draft-row, .visat-linha-campos, .pair-row')) antigas.add(pai);
        larguraNaGrade(c, n);
        c.removeAttribute('data-visat-span');
        c.style.removeProperty('--visat-span');
        secao.append(c);
      });
    });
    // Linhas antigas que ficaram só com campos fora da tela (UF, códigos) não ocupam espaço.
    antigas.forEach(l => {
      const restam = [...l.children].some(c => !c.hidden && c.style.display !== 'none');
      if (!restam) l.style.setProperty('display', 'none', 'important');
    });
    root.querySelectorAll('.draft-row, .visat-linha-campos, .pair-row').forEach(l => {
      if (l.closest('section.visat-r')) return;
      const visiveis = [...l.children].filter(c => !c.hidden && c.style.display !== 'none' && !c.hasAttribute('data-visat-so-pdf'));
      if (!visiveis.length && !l.querySelector('[data-show-when],[data-show-in],[data-show-includes],[data-show-contains]')) l.style.setProperty('display', 'none', 'important');
    });
    root.dataset.visatLayoutReplica = '1';
    // Índice de etapas: destaca a etapa que está na tela (útil no quadro do Sites, onde a ficha rola por dentro).
    const indice = root.querySelector('.visat-indice-ficha');
    if (indice && 'IntersectionObserver' in window && !indice.dataset.visatEtapaAtual) {
      indice.dataset.visatEtapaAtual = '1';
      const botoes = [...indice.querySelectorAll('.btn')];
      const telas = [...root.querySelectorAll('.screen[data-screen]')].filter(t => !t.querySelector('#summaryGrid'));
      const marcar = i => botoes.forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      const visiveis = new Map();
      const obs = new IntersectionObserver(entradas => {
        entradas.forEach(e => visiveis.set(e.target, e.isIntersecting ? e.intersectionRatio : 0));
        let melhor = -1, maior = 0;
        telas.forEach((t, i) => { const r = visiveis.get(t) || 0; if (r > maior) { maior = r; melhor = i; } });
        if (melhor >= 0) marcar(melhor);
      }, { threshold: [0, .15, .35, .6, .9] });
      telas.forEach(t => obs.observe(t));
    }
    // Primeiro bloco de cada etapa sem linha separadora nem espaço vazio no topo.
    root.querySelectorAll('.screen').forEach(tela => {
      const primeiro = tela.querySelector('[data-visat-secao-complementar], .visat-sequencia');
      if (!primeiro) return;
      const antes = [...tela.querySelectorAll('section.visat-r, .visat-titulo-agravo')].some(el =>
        (el.compareDocumentPosition(primeiro) & Node.DOCUMENT_POSITION_FOLLOWING) && !primeiro.contains(el));
      if (antes) return;
      ['border-top', 'margin-top', 'padding-top'].forEach(p => primeiro.style.setProperty(p, p === 'border-top' ? '0' : '0', 'important'));
    });
    setTimeout(() => window.visatBalancearLinhas?.(), 0);
  }

  function organizarResultadosBiologico(root) {
    const referencia = caixa(campo(root, 'fonte'));
    if (!referencia) return;
    const mostrarPessoaNoRotulo = new URLSearchParams(location.search).get('rotulosExames') === '1';
    const resultados = document.createElement('section');
    resultados.className = 'visat-resultados-biologico';
    const grupos = [
      ['Resultados da pessoa acidentada (data zero)', 'Acidentado', [
        ['sorAntiHIV', 'Anti-HIV'], ['sorHBsAg', 'HBsAg'],
        ['sorAntiHBs', 'Anti-HBs'], ['sorAntiHCV', 'Anti-HCV']
      ]],
      ['Resultados da pessoa-fonte', 'Pessoa-fonte', [
        ['fonteAntiHIV', 'Anti-HIV'], ['fonteHBsAg', 'HBsAg'],
        ['fonteAntiHBc', 'Anti-HBc'], ['fonteAntiHCV', 'Anti-HCV']
      ]]
    ];
    for (const [titulo, pessoa, exames] of grupos) {
      const coluna = document.createElement('div');
      coluna.className = 'visat-coluna-resultados';
      const cabecalho = document.createElement('h4');
      cabecalho.textContent = titulo;
      coluna.append(cabecalho);
      for (const [chave, exame] of exames) {
        const grupo = campo(root, chave);
        const bloco = caixa(grupo);
        if (!bloco) continue;
        const rotulo = bloco.querySelector('.field-label');
        const rotuloCompleto = titulo + ' — ' + exame;
        rotulo.textContent = mostrarPessoaNoRotulo ? exame + ' (' + pessoa + ')' : exame;
        rotulo.dataset.visatRotuloPdf = rotuloCompleto;
        grupo.dataset.summary = rotuloCompleto;
        bloco.querySelector('select')?.setAttribute('aria-label', mostrarPessoaNoRotulo ? rotulo.textContent : rotuloCompleto);
        coluna.append(bloco);
      }
      resultados.append(coluna);
    }
    referencia.after(resultados);
  }

  const AJUSTES = {
    'form-biologico-template'(root) {
      const etapa = campo(root, 'evolucao')?.closest('.screen');
      const sub = etapa?.querySelector('.screen-sub');
      if (sub) sub.textContent = 'Exposição, situação sorológica, conduta e conclusão.';
      ['distEmp', 'munInvestigadora', 'codUnidInv', 'fonteAntiHBs'].forEach(k => remover(root, k));
      root.querySelectorAll('[data-show-when="terceirizada=Sim"]').forEach(bloco => {
        if (!bloco.querySelector('[data-key], [data-chips], button, a')) bloco.remove();
      });
      organizarResultadosBiologico(root);
      condicao(root, 'virusConversao', 'data-show-when', 'evolucao=Alta com conversão sorológica');
      rotulo(root, 'virusConversao', 'Vírus da conversão sorológica');
      condicao(root, 'dataObito', 'data-show-contains', 'evolucao=Óbito');
      const d = campo(root, 'descricaoRascunho'); if (d) d.placeholder = 'Circunstâncias do acidente, da exposição e do atendimento, e outras informações.';
    },
    'form-cancer-template'(root) {
      condicao(root, 'agentes', 'data-show-when', 'exposicao=Sim');
      condicao(root, 'dataObito', 'data-show-contains', 'evolucao=Óbito');
      condicao(root, 'tempoTabaco', 'data-show-in', 'fumo=Sim|Ex-fumante');

    },
    'form-pneumo-template'(root) {
      tirarOpcao(root, 'agravosAssoc', 'Nenhum');
      condicao(root, 'resultadoFunc', 'data-show-when', 'funcional=Sim');
      condicao(root, 'tempoTabaco', 'data-show-in', 'fumo=Sim|Ex-fumante');

    },
    'form-mental-template'(root) {
      rotulo(root, 'agenteValor', 'Tempo de exposição ao fator de risco no trabalho');
      condicao(root, 'tabacoValor', 'data-show-in', 'fumar=Sim|Ex-fumante');

    },
    'form-voz-template'(root) {
      for (const chave of ['sintomas', 'historicoVocal', 'exposicaoVocal', 'observacoes']) remover(root, chave);
    }
  };

  window.montarFormulario = function montarFormularioReplica(container, onVoltar, options) {
    const resultado = original.apply(this, arguments);
    // Itens comuns (dados gerais, pessoa, residência, trabalho, empresa, máscaras, unidades de tempo, grade e margens):
    // todas as fichas, na página oficial e na réplica, desde 18/11/2026 — padrão da ficha 1a.
    // Ajustes específicos de cada agravo (AJUSTES): todas as fichas, na página oficial e na réplica (18/11/2026).
    const especificos = true;
    const root = container.querySelector('.acidente-inline') || container;
    root.classList.add('visat-modelo-final');
    const ajuste = especificos ? AJUSTES[options && options.templateId] : null;
    try {
      if (ajuste) ajuste(root);
      reducoesComuns(root, options);
      const dicas = {
        'form-acidente-template': 'Descreva a atividade, o que ocorreu e o objeto ou agente envolvido.',
        'form-biologico-template': 'Como ocorreu a exposição? Acrescente detalhes do material e do atendimento.',
        'form-cancer-template': 'Descreva as atividades, os agentes de exposição e a história do caso.',
        'form-dermatose-template': 'Descreva as lesões, os produtos utilizados e as tarefas relacionadas.',
        'form-voz-template': 'Descreva a queixa vocal, o uso da voz no trabalho e os tratamentos realizados.',
        'form-lerdort-template': 'Descreva os sintomas e as tarefas ou movimentos relacionados.',
        'form-pair-template': 'Descreva a exposição a ruído e as alterações auditivas relatadas.',
        'form-pneumo-template': 'Descreva a exposição a poeiras e a evolução dos sintomas.',
        'form-mental-template': 'Descreva a queixa, as condições de trabalho e a evolução do caso.'
      };
      const acidente = options?.templateId === 'form-acidente-template';
      const descricao = campo(root, acidente ? 'atividade' : 'descricaoRascunho');
      if (descricao) descricao.placeholder = options?.obito ? 'Descreva o acidente, as circunstâncias do óbito e o atendimento recebido.' : dicas[options?.templateId] || '';
      // Layout em grade de 4 colunas: blocos comuns, 1a e, nos demais campos, largura padronizada.
      const inicioSintomas = root.querySelector('[data-key="inicioSintomas"]:not([data-visat-data-referencia])');
      const datas = [['#sinan-data-notif', 1], ['[data-visat-data-referencia]', 1]];
      if (inicioSintomas) datas.splice(1, 0, ['[data-key="inicioSintomas"]:not([data-visat-data-referencia])', 1]);
      const local = ['#sinan-mun-notif', inicioSintomas ? 1 : 2];
      aplicarLayout(root, [
        [...datas, local],
        [['#sinan-unid', 4]],
        [['cid|cid10|cidCod|cidDiag', 4]],
        ...LAYOUT_COMUM
      ]);
      if (options && options.templateId === 'form-acidente-template') aplicarLayout(root, LAYOUT_ACIDENTE);
      if (options?.templateId === 'form-biologico-template') aplicarLayout(root, [
        [['tipoExposicao', 4], ['tipoExposicaoOutro', 4]],
        [['horaAcidente', 1], ['local', 3]],
        [['fonte', 4]]
      ]);
      if (options?.templateId === 'form-cancer-template') aplicarLayout(root, [
        [['regime', 2], ['tempoExposicao', 2]],
        [['exposicao', 2], ['agentes', 4]]
      ]);
      gradeAutomatica(root);
    } catch (erro) {
      console.warn('[VISAT réplica] ajuste não aplicado:', erro);
    }
    return resultado;
  };
  window.VISAT_REPLICA = window.VISAT_MODELO_FINAL_TODAS === true;
})();

;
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



;
/*
 * datas-limite.js — Limites das datas das fichas (VISAT/SMS Florianópolis)
 * Todas as datas das fichas são de fatos já ocorridos (nascimento, acidente, sintomas, diagnóstico, notificação,
 * óbito, encerramento): mínimo 01/01/1900 e máximo hoje. Com min e max de 4 dígitos, o navegador deixa digitar
 * só 4 dígitos no ano (antes aceitava 6, ex.: 198743). O aviso aparece ao sair do campo, não durante a digitação.
 */
(function () {
  'use strict';
  var MIN = '1900-01-01';
  function hoje() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function aviso(campo, texto) {
    var id = (campo.id || campo.dataset.key || 'data') + '-limite';
    var el = document.getElementById(id);
    if (!el && texto) {
      el = document.createElement('small');
      el.id = id;
      el.className = 'field-help';
      el.setAttribute('role', 'alert');
      el.style.color = '#B3261E';
      el.style.display = 'block';
      campo.insertAdjacentElement('afterend', el);
    }
    if (el) { el.textContent = texto || ''; el.hidden = !texto; }
  }
  function conferir(campo) {
    var v = campo.value;
    var max = hoje();
    campo.max = max;
    var texto = '';
    if (v && (v < MIN || v > max || !/^\d{4}-\d{2}-\d{2}$/.test(v))) {
      texto = 'Data inválida (de 01/01/1900 até hoje).';
    }
    campo.setCustomValidity(texto);
    aviso(campo, texto);
  }
  function preparar(raiz) {
    (raiz || document).querySelectorAll('input[type="date"]:not([data-visat-limite])').forEach(function (campo) {
      campo.dataset.visatLimite = '1';
      campo.min = MIN;
      campo.max = hoje();
      // Enquanto digita, o ano passa por 0002, 0020, 0202...: não avisa; confere ao sair do campo.
      campo.addEventListener('input', function () {
        if (document.activeElement === campo) { campo.setCustomValidity(''); aviso(campo, ''); } else conferir(campo);
      });
      // O controle nativo permite selecionar dia, mês ou ano com o mouse ou com as setas.
      campo.addEventListener('blur', function () { conferir(campo); });
      if (campo.value) conferir(campo);
    });
  }
  var agendado = null;
  function iniciar() {
    preparar();
    new MutationObserver(function () { clearTimeout(agendado); agendado = setTimeout(preparar, 150); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

;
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
    if (VISAT_SCRIPT_SRC) {
      var peloScript = new URL('../../data/' + arquivo, VISAT_SCRIPT_SRC);
      if (versao) peloScript.searchParams.set('v', versao);
      urls.push(peloScript.href);
    }
    var pelaPagina = new URL('data/' + arquivo, document.baseURI);
    if (versao) pelaPagina.searchParams.set('v', versao);
    if (urls.indexOf(pelaPagina.href) < 0) urls.push(pelaPagina.href);

    // Em um checkout local do portal a base grande fica apenas na pasta fonte.
    const espelhoComFonte = /^(localhost|127\.0\.0\.1|\[::1\]|tuanypereira02-tech\.github\.io)$/.test(location.hostname);
    if (remoto && espelhoComFonte && new URL(document.baseURI).pathname.includes('/portal/fichas/')) {
      const fonte = new URL('../../site-visat/data/' + arquivo, document.baseURI);
      if (versao) fonte.searchParams.set('v', versao);
      urls.unshift(fonte.href);
    }

    return (async function () {
      var ultimoErro = null;
      for (var i = 0; i < urls.length; i++) {
        try {
          var resposta = await fetch(urls[i], {
            cache: versao ? 'default' : 'no-cache',
            credentials: 'same-origin'
          });
          if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
          if (!arquivo.endsWith('.jsonl')) return await resposta.json();
          const texto = (await resposta.text()).trimEnd();
          return texto ? texto.split('\n').map(linha => JSON.parse(linha)) : [];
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

  const MUNICIPIOS = {
    '4205407': 'Florianópolis', '4216602': 'São José', '4211900': 'Palhoça',
    '4202305': 'Biguaçu', '4215703': 'Santo Amaro da Imperatriz',
    '4206009': 'Governador Celso Ramos', '4201208': 'Antônio Carlos',
    '4200606': 'Águas Mornas', '4217253': 'São Pedro de Alcântara'
  };
  const regiao = new Map(Object.values(MUNICIPIOS).map(nome => [norm(nome), nome]));

  function regional(r) {
    return norm(r.uf) === 'SC' && regiao.has(norm(r.mu)) && (!window.visatCnpjValido || window.visatCnpjValido(r.c));
  }
  function atendeEndereco(r, f) {
    return (!f.cnpj || r.c.startsWith(f.cnpj)) && (!f.uf || norm(r.uf) === f.uf) &&
      (!f.mun || norm(r.mu) === f.mun) && (!f.bairro || norm(r.ba).includes(f.bairro));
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
      const registros = await carregarReceita(arquivo, indice.gerado_em);
      const linha = registros[inicioCnpj(registros, cnpj)];
      if (linha?.[0] === cnpj) return doBloco(linha);
    }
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
      if (regional(item) && !porCnpj.has(item.c)) porCnpj.set(item.c, item);
    });
    Object.entries(prioridade.cadastro).forEach(function ([cnpj, r]) {
      const item = { ...r, c: cnpj };
      if (!regional(item) || !atendeEndereco(item, f)) return;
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
      if (fantasia.includes(termo)) return 1;
      if (razao.includes(termo)) return 2;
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
        pa[0] - pb[0] || pa[1] - pb[1] || relevancia(a) - relevancia(b) ||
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
    [['HU','EBSERH'],'EMPRESA BRASILEIRA DE SERVICOS HOSPITALARES','15126437','15126437003401']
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
    const porArquivo = new Map();
    for (const id of conjuntos[0]) {
      if (!conjuntos.every(c => c.has(id)) || filtros.cnpj && !id.startsWith(filtros.cnpj.slice(0, id.length))) continue;
      const arquivo = arquivoCnpj(indice, id);
      if (!arquivo) continue;
      if (!porArquivo.has(arquivo)) porArquivo.set(arquivo, new Set());
      porArquivo.get(arquivo).add(id.slice(0, 8));
    }
    const arquivos = [...porArquivo.keys()].sort();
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

  async function buscarReceita(f, ativa) {
    if (f.mun && !regiao.has(f.mun) || f.uf && f.uf !== 'SC') return [];
    const termo = f.nome.join(' '), orgao = orgaoBuscado(termo);
    const palavras = (orgao ? orgao[1] : termo).split(' ').filter(p => !VAZIAS[p]);
    if (!palavras.length) return [];
    const indice = await carregarReceita('indice.json');
    if (indice.formato !== 3) throw new Error('Formato do índice regional incompatível.');
    return ativa() ? buscarPalavras(indice, palavras, f, ativa) : [];
  }

  async function buscarEmpregadores(termo, filtros = {}, aoEncontrar, ativa = () => true) {
    const nome = norm(termo);
    if (nome.length < 3 && !orgaoBuscado(nome)) return { empresas: [], falhaIndice: false };
    const f = { ...filtros, nome: nome.split(' ') };
    let falhaIndice = false;
    const consultaReceita = buscarReceita(f, ativa).catch(() => { falhaIndice = true; return []; });
    const [prioridade, d] = await Promise.all([carregarPrioridade(), carregarBase()]);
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

  // O visualizador público pesquisa uma cópia nacional dos dados abertos da Receita.
  // Envie somente o nome comercial, após a pessoa acionar a busca ampliada.
  const baseBrasil = 'leorochasf/cnpj-receita';
  async function buscarNoBrasil(nome, signal) {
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
      if (correspondeAoNome(empresa, palavras)) empresas.set(cnpj, empresa);
    }
    return [...empresas.values()];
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
    const ampliar = el('button', 'btn', 'Buscar no Brasil');
    ampliar.type = 'button';
    const manual = el('button', 'btn', 'Preencher manualmente');
    manual.type = 'button';
    manual.dataset.variant = 'outline';
    const fonte = el('a', 'visat-loc-fonte-brasil', 'Dados abertos da Receita Federal · índice nacional parcial');
    fonte.href = 'https://huggingface.co/datasets/' + baseBrasil;
    fonte.target = '_blank';
    fonte.rel = 'noopener noreferrer';
    const acoesExternas = el('div', 'visat-loc-pesquisa-botoes');
    acoesExternas.append(google, casa);
    botoesPesquisa.append(ampliar, manual);
    pesquisaExterna.append(orientacao, botoesPesquisa, acoesExternas, fonte, avisoCopia);
    if (c.nome) c.nome.after(pesquisaExterna);
    let consultaBrasil = null, empresasBrasil = null;
    function cancelarBrasil() {
      consultaBrasil?.abort();
      consultaBrasil = null;
      empresasBrasil = null;
      ampliar.removeAttribute('aria-disabled');
    }
    manual.addEventListener('click', () => {
      fecharSugestoes();
      limparLista();
      (buscaUnificada || c.cnpj).focus();
    });
    ampliar.addEventListener('click', async () => {
      const nome = c.nome.value.trim();
      if (consultaBrasil || nome !== termoPesquisa || !nome || ampliar.hidden) return;
      const control = new AbortController();
      consultaBrasil = control;
      const timer = setTimeout(() => control.abort(), 30000);
      ampliar.setAttribute('aria-disabled', 'true');
      orientacao.textContent = 'Buscando empresas pelo nome no Brasil…';
      fonte.hidden = false;
      avisoCopia.textContent = '';
      const atual = () => consultaBrasil === control && c.nome.isConnected && c.nome.value.trim() === nome;
      try {
        const empresas = await buscarNoBrasil(nome, control.signal);
        if (!atual()) return;
        empresasBrasil = empresas;
        limite = MAX_LISTA;
        mostrarEmpresas(empresas);
        orientacao.textContent = empresas.length
          ? 'Selecione a empresa pelo CNPJ e município.'
          : 'Nenhuma correspondência neste índice. Pesquise em outro site ou preencha os campos.';
        acoesExternas.hidden = empresas.length > 0;
        if (document.activeElement === ampliar) {
          const proximo = empresas.length ? lista.querySelector('button') : manual;
          proximo.focus({preventScroll: true});
        }
        ampliar.hidden = true;
      } catch {
        if (!atual()) return;
        orientacao.textContent = 'A busca no Brasil está indisponível. Tente novamente ou preencha os campos.';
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
        if (res.length) desenhar(d, res.filter(item => regional(doCadastro(d, d.registros[item.i]))));
        return;
      }
      const ativa = () => consulta === revisao && campoAtivo === c.nome && c.nome.isConnected;
      const { empresas, falhaIndice } = await buscarEmpregadores(f.nome.join(' '), f, primeiras => {
        if (ativa()) mostrarEmpresas(primeiras);
      }, ativa);
      if (!ativa()) return;
      // Uma pessoa que já está escolhendo uma filial mantém o foco e a seleção.
      if (!lista.contains(document.activeElement) && !lista.querySelector('details[open]')) {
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
        : falhaIndice ? 'A busca regional está indisponível. Busque no Brasil ou preencha os campos.'
        : 'Empresa não encontrada na Grande Florianópolis. Busque no Brasil ou preencha os campos.';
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
        b.append(el('span', 'visat-loc-linha', [tipo, titulo(r.ba), [regiao.get(norm(r.mu)) || titulo(r.mu), r.uf].filter(Boolean).join(' – '), fmtCnpj(r.c)].filter(Boolean).join(' · ')));
        b.addEventListener('pointerdown', ev => ev.preventDefault());
        b.addEventListener('click', () => {
          if (escolherCnpj(r.c, titulo(r.rs || r.nf)) && r.ba)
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
        if (nomeRegistro && nome) escrever(nomeRegistro, nome);
        escrever(c.cnpj, fmtCnpj(cnpj));
        c.cnpj.dispatchEvent(new Event('visat:empresa-selecionada'));
      } finally {
        aplicando = false;
      }
      fecharSugestoes();
      limparLista();
      avisoMunicipio.textContent = '';
      if (!buscaUnificada) c.cnpj.focus();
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
    if (c.bairro && !c.bairro.closest('[data-bloco-empregador]')) (function () {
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
    mais.addEventListener('click', function () {
      limite += MAX_LISTA;
      if (empresasBrasil) mostrarEmpresas(empresasBrasil);
      else executar();
    });
    ['cnpj', 'nome', 'cnae', 'mun', 'cep', 'bairro', 'end', 'num'].forEach(function (k) {
      if (!c[k]) return;
      var input = c[k];
      input.addEventListener('input', function (evento) {
        if (evento.isTrusted && document.activeElement === input) abrirNoCampo(input);
        atualizar(evento);
      });
      input.addEventListener('change', function (evento) {
        // A busca já acompanha a digitação. Ao tabular para uma filial, não destrua a lista.
        if (input === c.nome && (evento.isTrusted && campoAtivo === c.nome ||
            !pesquisaExterna.hidden && input.value.trim() === termoPesquisa)) return;
        atualizar(evento);
      });
      input.addEventListener('keydown', function (evento) {
        if (evento.key === 'Escape' && campoAtivo === input) {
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

;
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


;
/*
 * cid-qualificado.js — CID-10 qualificado nos formulários de Saúde do Trabalhador
 * VISAT / SMS Florianópolis
 *
 * Doenças relacionadas ao trabalho (câncer, dermatose, LER/DORT, PAIR, pneumoconiose, transtorno mental):
 *   - o campo "Diagnóstico específico — CID-10" aceita somente CID do escopo da ficha;
 *   - CID do escopo que consta da LDRT (Portaria GM/MS nº 5.674/2024) mostra capítulo, página e agentes;
 *   - CID do escopo que não consta da LDRT é aceito com aviso;
 *   - CID fora do escopo impede o PDF final e indica a ficha adequada, quando houver.
 * Acidente de trabalho: lesão pela CID-10 cap. XIX (S00–T98) e causa externa pelo cap. XX (V01–Y98).
 * Dados: data/cid-dart.json e data/cid-at.json (gerados da lista-base da VISAT e da tabela CID-10 do DATASUS).
 */
(function () {
  'use strict';

  var FICHA_POR_AGRAVO = { 'C80': 'cancer', 'L98.9': 'dermatose', 'Z57.9': 'lerdort', 'H83.3': 'pair', 'J64': 'pneumo', 'F99': 'mental', 'Y96': 'at', 'Z20.9': 'biologico', 'R49': 'voz' };
  var CAMPO_DIAGNOSTICO = { cancer: 'cid', dermatose: 'cid10', lerdort: 'cidCod', pair: 'cid', pneumo: 'cidDiag', mental: 'cid', voz: 'cid', at: 'cid' };
  var FAIXAS = {
    cancer: [['C00', 'C97'], ['D00', 'D48']],
    dermatose: [['L00', 'L99']],
    lerdort: [['M00', 'M99'], ['G50', 'G59'], ['G90', 'G99']],
    pair: [['H833'], ['H90', 'H91'], ['H93', 'H93']],
    pneumo: [['J60', 'J65'], ['J92', 'J92']],
    mental: [['F00', 'F99'], ['Z730'], ['Y90', 'Y91'], ['R40', 'R46'], ['Z55', 'Z65'], ['Y96', 'Y96'], ['X60', 'X84']],
    voz: [['J371'], ['J38', 'J38'], ['R49', 'R49']],
    lesao: [['S00', 'T98']],
    causa: [['V01', 'Y95'], ['Y97', 'Y98']]
  };
  var NOMES = {
    cancer: 'Câncer relacionado ao trabalho', dermatose: 'Dermatoses ocupacionais', lerdort: 'LER/DORT',
    pair: 'PAIR', pneumo: 'Pneumoconioses', mental: 'Transtornos mentais relacionados ao trabalho',
    voz: 'Distúrbio de voz relacionado ao trabalho',
    lesao: 'lesão do acidente de trabalho, cap. XIX', causa: 'causa externa do acidente, cap. XX'
  };
  var DESCRICAO_FAIXA = {
    cancer: 'C00 a C97 e D00 a D48', dermatose: 'L00 a L99', lerdort: 'M00 a M99, G50 a G59 e G90 a G99',
    pair: 'H83.3, H90, H91 e H93', pneumo: 'J60 a J65 e J92', mental: 'F00 a F99, Z73.0, Y90 a Y91, R40 a R46, Z55 a Z65, Y96 e X60 a X84',
    voz: 'J37.1, J38 e R49',
    lesao: 'S00 a T98', causa: 'V01 a Y98, exceto Y96'
  };

  /* ---------- dados ---------- */
  var dados = { dart: null, at: null };
  var promessas = {};
  // Portaria GM/MS nº 5.674/2024, Anexo LXXX.
  var cidVozLdrt = [
    { c: 'J37.1', d: 'Laringotraqueíte crônica' },
    { c: 'J38', d: 'Doenças das cordas vocais e da laringe não classificadas em outra parte' },
    { c: 'J38.2', d: 'Nódulos das cordas vocais' },
    { c: 'R49', d: 'Distúrbios da voz', busca: 'disfonia rouquidão' }
  ];
  function carregar(qual) {
    if (!promessas[qual]) {
      promessas[qual] = fetch('data/cid-' + qual + '.json?v=20261117-faixas-sinan', { credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) {
          var mapa = {};
          if (qual === 'dart') {
            cidVozLdrt.forEach(function (e) {
              j.cid.push(Object.assign({ f: ['voz'], l: 1 }, e));
            });
            j.cid.forEach(function (e) { mapa[e.c.replace('.', '')] = e; });
          } else {
            ['lesao', 'causa'].forEach(function (k) {
              j[k] = j[k].filter(function (p) { return naFaixa(p[0], k); }).map(function (p) {
                var e = { c: p[0], d: p[1], f: [k] }; mapa[p[0].replace('.', '')] = e; return e;
              });
            });
          }
          j.mapa = mapa;
          dados[qual] = j;
          return j;
        })
        .catch(function (e) { delete promessas[qual]; throw e; });
    }
    return promessas[qual];
  }

  /* ---------- regras ---------- */
  function codigoDe(valor) {
    var m = String(valor || '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z])(\d{2})(?:\.?(\d))?(?=$|[^0-9A-Z])/);
    return m ? m[1] + m[2] + (m[3] || '') : null;
  }
  function formatar(c) { return c.length > 3 ? c.slice(0, 3) + '.' + c.slice(3) : c; }
  function naFaixa(c, escopo) {
    return FAIXAS[escopo].some(function (f) {
      if (f.length === 1) return c.indexOf(f[0]) === 0;
      return c.slice(0, 3) >= f[0] && c.slice(0, 3) <= f[1];
    });
  }
  function escopoDoCampo(el) { return el.dataset.visatCid; }
  function outrasFichas(c) {
    return ['cancer', 'dermatose', 'lerdort', 'pair', 'pneumo', 'mental', 'voz', 'lesao', 'causa'].filter(function (e) { return naFaixa(c, e); });
  }
  function tabelaDo(escopo) { return escopo === 'lesao' || escopo === 'causa' ? dados.at : dados.dart; }

  /* estado: vazio | invalido | fora | inexistente | ldrt | foraLdrt | valido */
  function classificar(el) {
    var escopo = escopoDoCampo(el);
    var bruto = String(el.value || '').trim();
    if (!bruto) return { estado: 'vazio' };
    // Causa "Outro" em Como ocorreu: a VISAT atribui o código na revisão (campo 54 = A revisar).
    if (escopo === 'causa' && /^a revisar$/i.test(bruto)) return { estado: 'revisar' };
    var c = codigoDe(bruto);
    if (!c) return { estado: 'invalido', mensagem: 'CID-10 em formato inválido. Informe letra e números (ex.: ' + (escopo === 'causa' ? 'W23.9' : escopo === 'lesao' ? 'S61.0' : 'G56.0') + ').' };
    if (!naFaixa(c, escopo)) {
      // Y96 identifica o agravo (campo 2 da ficha); não é causa nem lesão.
      if (c.slice(0, 3) === 'Y96' && (escopo === 'lesao' || escopo === 'causa')) {
        return { estado: 'fora', codigo: c, mensagem: 'Y96 já identifica o agravo no campo 2. ' +
          (escopo === 'lesao' ? 'Informe o diagnóstico da lesão (S00 a T98).' : 'Informe a causa externa do acidente (campo 54).') };
      }
      var outras = outrasFichas(c);
      var texto = 'O CID ' + formatar(c) + ' está fora do escopo ' + (escopo === 'lesao' || escopo === 'causa' ? 'do campo de ' : 'da ficha de ') +
        NOMES[escopo] + ' (' + DESCRICAO_FAIXA[escopo] + ').';
      if (outras.length) texto += ' Corresponde a: ' + outras.map(function (o) { return NOMES[o]; }).join('; ') + '.';
      else texto += ' Não corresponde a uma ficha de Saúde do Trabalhador deste site.';
      return { estado: 'fora', codigo: c, mensagem: texto };
    }
    var tabela = tabelaDo(escopo);
    if (!tabela) return { estado: 'valido', codigo: c };
    var item = tabela.mapa[c];
    if (!item) return { estado: 'inexistente', codigo: c, mensagem: 'O CID ' + formatar(c) + ' não existe na tabela CID-10. Confira o código.' };
    if (escopo === 'lesao' || escopo === 'causa') return { estado: 'valido', codigo: c, item: item };
    return { estado: item.l ? 'ldrt' : 'foraLdrt', codigo: c, item: item };
  }

  function avisosDoCodigo(escopo, r) {
    var a = [];
    var c = r.codigo;
    if (r.estado === 'foraLdrt') a.push('Fora da LDRT: descreva a relação com o trabalho.');
    if (r.item && r.item.ast) a.push('Código asterisco: prefira o código da doença de base.');
    if (escopo === 'lesao' && c >= 'T36' && c < 'T66') a.push('Efeito tóxico/intoxicação: a Intoxicação Exógena é notificada à Vigilância Epidemiológica. Confirme se o caso é acidente de trabalho.');
    if (escopo === 'causa' && c >= 'X60' && c < 'X85') a.push('Lesão autoprovocada: notificar também à Vigilância Epidemiológica (violência).');
    return a;
  }

  /* ---------- interface ---------- */
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  function mostrar(el, r) {
    var caixa = el.parentNode.querySelector('[data-visat-cid-info]');
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.dataset.visatCidInfo = '1';
      caixa.setAttribute('aria-live', 'polite');
      caixa.className = 'visat-cid-info';
      var depois = el.parentNode.querySelector('[data-visat-cid-lista]') || el;
      depois.insertAdjacentElement('afterend', caixa);
    }
    caixa.replaceChildren();
    caixa.dataset.estado = r.estado;
    if (r.estado === 'vazio' || r.estado === 'revisar') return;
    function linha(t, classe) { var p = document.createElement('p'); if (classe) p.className = classe; p.textContent = t; caixa.append(p); return p; }
    if (r.mensagem) { linha(r.mensagem, 'visat-cid-erro'); return; }
    var escopo = escopoDoCampo(el);
    var avisos = avisosDoCodigo(escopo, r);
    var correto = (r.estado === 'ldrt' || r.estado === 'valido') && !avisos.length;
    // Mensagem curta: o código e o nome já aparecem no campo; a referência completa fica no title.
    if (r.item && !/ – /.test(el.value)) linha(formatar(r.codigo) + ' — ' + (window.visatTitulo?.(r.item.d) ?? r.item.d), 'visat-cid-titulo');
    if (r.estado === 'ldrt') {
      // Sem linha verde: a informação da LDRT fica no próprio resumo dos agentes.
      var fonte = 'Portaria GM/MS nº 5.674/2024, Anexo LXXX, Lista B' + (r.item.cap ? ', cap. ' + r.item.cap : '') + (r.item.p ? ', p. ' + r.item.p : '') + '.';
      var ags = (r.item.a || []).map(function (i) { return dados.dart.agentes[i]; });
      if (ags.length) {
        var det = document.createElement('details');
        det.className = 'visat-cid-agentes';
        var s = document.createElement('summary');
        s.textContent = 'Consta na Lista de Doenças Relacionadas ao Trabalho (LDRT) · ' + (ags.length === 1 ? 'ver agente relacionado' : 'ver ' + ags.length + ' agentes relacionados');
        s.title = fonte;
        var ul = document.createElement('ul');
        ags.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.append(li); });
        det.append(s, ul);
        caixa.append(det);
      } else {
        linha('Consta na Lista de Doenças Relacionadas ao Trabalho (LDRT)', 'visat-cid-ldrt').title = fonte;
      }
    }
    avisos.forEach(function (t) { linha(t, 'visat-cid-aviso'); });
  }

  function anexar(el, escopo) {
    if (!el || el.dataset.visatCid) return;
    el.dataset.visatCid = escopo;
    el.removeAttribute('maxlength');
    el.removeAttribute('list');
    el.setAttribute('autocomplete', 'visat-sem-preenchimento');
    el.setAttribute('aria-describedby', (el.getAttribute('aria-describedby') || '') + ' ' + el.id + '-cid-ajuda');
    var ajuda = document.createElement('p');
    ajuda.className = 'field-help';
    ajuda.id = el.id + '-cid-ajuda';
    ajuda.textContent = '';
    ajuda.hidden = true;
    el.placeholder = 'Código ou nome (' + DESCRICAO_FAIXA[escopo] + ')';
    el.insertAdjacentElement('afterend', ajuda);
    var lista = document.createElement('ul');
    lista.className = 'visat-cid-lista';
    lista.dataset.visatCidLista = '1';
    lista.hidden = true;
    lista.setAttribute('aria-label', 'Sugestões de CID-10');
    ajuda.insertAdjacentElement('afterend', lista);
    var qual = escopo === 'lesao' || escopo === 'causa' ? 'at' : 'dart';

    function itensDoEscopo(t) {
      if (qual === 'at') return t[escopo];
      return t.cid.filter(function (e) { return e.f.indexOf(escopo) >= 0; });
    }
    var solicitacao = 0;
    function fecharLista() {
      solicitacao++;
      lista.hidden = true;
      el.setAttribute('aria-expanded', 'false');
      el.removeAttribute('aria-activedescendant');
    }
    // Réplica para testes: dois espaços no CID da lesão abrem os grupos da CID-10 (região do corpo e tipo de lesão).
    var GRUPOS_LESAO = [['S00', 'S09', 'Cabeça'], ['S10', 'S19', 'Pescoço'], ['S20', 'S29', 'Tórax'],
      ['S30', 'S39', 'Abdome, dorso, coluna lombar e pelve'], ['S40', 'S49', 'Ombro e braço'], ['S50', 'S59', 'Cotovelo e antebraço'],
      ['S60', 'S69', 'Punho e mão'], ['S70', 'S79', 'Quadril e coxa'], ['S80', 'S89', 'Joelho e perna'], ['S90', 'S99', 'Tornozelo e pé'],
      ['T00', 'T07', 'Várias regiões do corpo'], ['T08', 'T14', 'Parte do corpo não especificada'], ['T15', 'T19', 'Corpo estranho por orifício natural'],
      ['T20', 'T32', 'Queimaduras e corrosões'], ['T33', 'T35', 'Geladuras'], ['T36', 'T50', 'Intoxicação por medicamentos e substâncias biológicas'],
      ['T51', 'T65', 'Efeitos tóxicos de outras substâncias'], ['T66', 'T78', 'Outros efeitos de causas externas'],
      ['T79', 'T79', 'Complicações precoces de traumatismo'], ['T80', 'T88', 'Complicações de cuidados médicos e cirúrgicos'], ['T90', 'T98', 'Sequelas']];
    function botaoLista(texto, aoEscolher) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.dataset.variant = 'outline';
      b.textContent = texto;
      b.addEventListener('click', aoEscolher);
      li.append(b);
      lista.append(li);
    }
    function mostrarGrupos() {
      solicitacao++;
      lista.replaceChildren();
      lista.dataset.visatSemJanela = '1';
      GRUPOS_LESAO.forEach(function (g) {
        botaoLista(g[0] + (g[1] !== g[0] ? '–' + g[1] : '') + ' · ' + g[2], function () {
          carregar(qual).then(function (t) {
            lista.replaceChildren();
            itensDoEscopo(t).filter(function (e) { return e.c.length === 3 && e.c >= g[0] && e.c <= g[1]; }).forEach(function (e) {
              botaoLista(e.c + ' · ' + (window.visatTitulo?.(e.d) ?? e.d), function () {
                el.value = e.c;
                el.focus();
                sugerir();
              });
            });
            lista.hidden = false;
          }).catch(function () {});
        });
      });
      lista.hidden = false;
      el.setAttribute('aria-expanded', 'true');
    }
    function sugerir() {
      if (el.closest('.visat-modelo-final') && escopo === 'lesao' && /^\s{2,}$/.test(el.value)) { mostrarGrupos(); return; }
      delete lista.dataset.visatSemJanela;
      var atual = ++solicitacao;
      var termo = norm(el.value.trim());
      // Campo vazio: nas doenças, mostra os CIDs da LDRT da ficha; nos campos do acidente, espera a primeira letra.
      if (!termo && qual === 'at' || codigoDe(el.value) && / – /.test(el.value)) { fecharLista(); return; }
      carregar(qual).then(function (t) {
        if (atual !== solicitacao || !el.isConnected || norm(el.value.trim()) !== termo) return;
        var cod = termo.toUpperCase().replace('.', '');
        var palavras = termo.split(/\s+/).filter(Boolean);
        var achados = itensDoEscopo(t).filter(function (e) {
          if (!termo) return !!e.l;
          if (e.c.replace('.', '').indexOf(cod) === 0) return true;
          var alvo = norm(e.c + ' ' + e.d + ' ' + (e.busca || ''));
          return palavras.every(function (p) { return alvo.indexOf(p) >= 0; });
        });
        function relevancia(item) {
          var codigo = item.c.replace('.', '');
          var descricao = norm(item.d);
          if (termo && codigo === cod) return 0;
          if (codigo.startsWith(cod) || descricao.startsWith(termo)) return 1;
          if (descricao.includes(termo)) return 2;
          return 3;
        }
        achados.sort(function (a, b) {
          return relevancia(a) - relevancia(b) || Number(Boolean(b.l)) - Number(Boolean(a.l)) ||
            a.c.localeCompare(b.c);
        });
        lista.replaceChildren();
        achados.slice(0, 12).forEach(function (e) {
          var li = document.createElement('li');
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn';
          b.dataset.variant = 'outline';
          b.textContent = e.c + ' · ' + (window.visatTitulo?.(e.d) ?? e.d) + (e.l ? ' · LDRT' : '');
          b.addEventListener('click', function () {
            el.value = e.c + ' – ' + e.d;
            fecharLista();
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            el.focus();
          });
          li.append(b);
          lista.append(li);
        });
        if (!achados.length) {
          var li = document.createElement('li');
          li.textContent = 'Nenhum CID do escopo (' + DESCRICAO_FAIXA[escopo] + ') para esta busca.';
          lista.append(li);
        }
        lista.hidden = false;
        el.setAttribute('aria-expanded', 'true');
      }).catch(function () {
        if (atual !== solicitacao || !el.isConnected) return;
        lista.replaceChildren();
        var li = document.createElement('li');
        li.textContent = 'A tabela de CID não carregou agora. Digite o código (ex.: ' + (escopo === 'causa' ? 'W23.9' : escopo === 'lesao' ? 'S61.0' : 'G56.0') +
          '): a regra de escopo da ficha continua valendo e a descrição é conferida quando a tabela voltar.';
        lista.append(li);
        lista.hidden = false;
        el.setAttribute('aria-expanded', 'true');
      });
    }
    function conferir() {
      var r = classificar(el);
      mostrar(el, r);
      if (!tabelaDo(escopo) && r.estado !== 'vazio') carregar(qual).then(function () { if (el.isConnected) mostrar(el, classificar(el)); }).catch(function () {});
    }
    el.addEventListener('click', sugerir);
    el.addEventListener('input', function (evento) {
      fecharLista();
      if (evento.isTrusted && el.value.trim()) sugerir();
      conferir();
    });
    function fecharAoSair(evento) {
      if (evento.relatedTarget !== el && !lista.contains(evento.relatedTarget)) fecharLista();
    }
    el.addEventListener('focusout', fecharAoSair);
    lista.addEventListener('focusout', fecharAoSair);
    el.addEventListener('change', function () {
      var digitado = el.value.trim();
      var codigo = codigoDe(digitado);
      // Formato da ficha oficial (decisão VISAT 17/11/2026): letra, dois números, ponto e 4º caractere (ex.: Z57.9).
      if (codigo && !digitado.includes(' – ') && /^[A-Za-z]\d{2}\.?\d?$/.test(digitado.replace(/\s+/g, ''))) {
        el.value = formatar(codigo);
        digitado = el.value;
      }
      if (codigo && !digitado.includes(' – ')) {
        carregar(qual).then(function (tabela) {
          if (!el.isConnected || el.value.trim() !== digitado) return;
          var item = itensDoEscopo(tabela).find(function (registro) {
            return codigoDe(registro.c) === codigo;
          });
          if (!item) return;
          el.value = item.c + ' – ' + (window.visatTitulo?.(item.d) ?? item.d);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }).catch(function () {});
      }
      conferir();
    });
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') fecharLista();
      if (ev.key === 'ArrowDown' && lista.hidden && !ev.defaultPrevented) {
        ev.preventDefault();
        sugerir();
      }
    });
    lista.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { fecharLista(); el.focus(); }
    });
    if (el.value) conferir();
  }

  function fichaDe(raiz) {
    var agravo = raiz.querySelector('#sinan-cidAgravo');
    return agravo ? FICHA_POR_AGRAVO[String(agravo.value).trim().toUpperCase()] : null;
  }

  function configurar(raiz) {
    var ficha = fichaDe(raiz);
    if (!ficha) return;
    var campo = raiz.querySelector('[data-key="' + CAMPO_DIAGNOSTICO[ficha] + '"]');
    if (!CAMPO_DIAGNOSTICO[ficha]) return; // A ficha de material biológico usa somente o CID do agravo.
    if (ficha === 'at') {
      anexar(campo, 'lesao');
      anexar(raiz.querySelector('[data-key="cidCausa"]'), 'causa');
    } else {
      anexar(campo, ficha);
    }
  }

  function camposCid(raiz) { return Array.prototype.slice.call(raiz.querySelectorAll('[data-visat-cid]')); }

  /* Pendências que impedem o PDF final (usadas por formulario-acidente.js). */
  window.visatPendenciasCid = function (raiz) {
    var p = [];
    var ficha = fichaDe(raiz);
    var agravo = raiz.querySelector('#sinan-cidAgravo');
    if (agravo && !ficha) p.push({ campo: agravo, rotulo: 'Código do agravo incompatível com a ficha' });
    camposCid(raiz).forEach(function (el) {
      var r = classificar(el);
      if (r.estado === 'invalido' || r.estado === 'fora' || r.estado === 'inexistente') {
        p.push({ campo: el, rotulo: (el.labels && el.labels[0] ? el.labels[0].textContent.trim() : 'CID-10') + ': ' + r.mensagem });
      }
    });
    return p;
  };

  /* Avisos que não impedem o PDF final. */
  window.visatAvisosCid = function (raiz) {
    var a = [];
    camposCid(raiz).forEach(function (el) {
      var r = classificar(el);
      if (r.codigo) avisosDoCodigo(escopoDoCampo(el), r).forEach(function (t) { a.push({ campo: el, mensagem: formatar(r.codigo) + ': ' + t }); });
      if (!tabelaDo(escopoDoCampo(el)) && r.estado === 'valido') a.push({ campo: el, mensagem: 'A tabela CID-10 não carregou: confira o código ' + formatar(r.codigo) + '.' });
    });
    return a;
  };

  var agendado = null;
  function examinar() {
    clearTimeout(agendado);
    agendado = setTimeout(function () {
      document.querySelectorAll('.acidente-inline').forEach(configurar);
    }, 100);
  }
  function iniciar() {
    if (!document.querySelector('template[id^="form-"]')) return;
    new MutationObserver(examinar).observe(document.body, { childList: true, subtree: true });
    examinar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();


;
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

;

/* Seleção pelo teclado em todas as listas do formulário e da consulta.
   Campo com lista: setas destacam o item sem tirar o cursor do campo; Enter ou Espaço escolhem.
   Com o foco num item da lista (tecla Tab): setas sobem e descem, Home e End vão ao primeiro e ao último item,
   Enter ou Espaço escolhem, Esc fecha a lista e volta ao campo.
   Grupos de opções (botões de escolha): setas movem entre as opções; Enter ou Espaço escolhem. */
(function () {
  var LISTAS = '.visat-lista-apoio, .empresa-resultados, .visat-cid-lista, #lista-agravos';
  var CAMPOS = 'input:not([type="hidden"]):not([type="date"]):not([type="time"]):not([type="radio"]):not([type="checkbox"]), textarea';

  function visivel(el) { return !!el && !el.hidden && el.getClientRects().length > 0; }
  var TAMANHO_JANELA = 4;
  var janelas = new WeakMap();
  function caixaDaOpcao(lista, botao) {
    var item = botao.closest('li');
    return item && lista.contains(item) ? item : botao;
  }
  function itensDe(lista) {
    return Array.prototype.filter.call(lista.querySelectorAll('button:not([disabled])'), function (botao) {
      return visivel(botao) || (lista.id !== 'lista-agravos' &&
        caixaDaOpcao(lista, botao).hasAttribute('data-visat-fora-da-janela') &&
        !botao.closest('[hidden]'));
    });
  }
  function ajustarJanela(lista, itens, indice) {
    if (lista.id === 'lista-agravos' || !itens.length) return;
    if (lista.dataset.visatSemJanela) { // lista curta de grupos: todas as opções à vista
      itens.forEach(function (botao) { caixaDaOpcao(lista, botao).removeAttribute('data-visat-fora-da-janela'); });
      return;
    }
    var estado = janelas.get(lista);
    if (!estado || estado.primeiro !== itens[0] || estado.total !== itens.length) {
      estado = { primeiro: itens[0], total: itens.length, inicio: 0 };
      janelas.set(lista, estado);
    }
    if (indice >= 0) estado.inicio = Math.floor(indice / TAMANHO_JANELA) * TAMANHO_JANELA;
    itens.forEach(function (botao, pos) {
      caixaDaOpcao(lista, botao).toggleAttribute('data-visat-fora-da-janela',
        pos < estado.inicio || pos >= estado.inicio + TAMANHO_JANELA);
    });
  }
  function atualizarJanelas() {
    document.querySelectorAll(LISTAS).forEach(function (lista) {
      if (lista.id !== 'lista-agravos' && visivel(lista)) ajustarJanela(lista, itensDe(lista));
    });
  }
  function listaDoCampo(campo) {
    if (campo.id === 'busca') return document.getElementById('lista-agravos');
    var caixa = campo.parentElement;
    if (!caixa) return null;
    var listas = caixa.querySelectorAll(LISTAS);
    for (var i = 0; i < listas.length; i++) {
      var lista = listas[i];
      if (lista.compareDocumentPosition(campo) & Node.DOCUMENT_POSITION_PRECEDING && visivel(lista) && itensDe(lista).length) return lista;
    }
    return null;
  }
  function campoDaLista(lista) {
    if (lista.id === 'lista-agravos') return document.getElementById('busca');
    var caixa = lista.parentElement;
    if (!caixa) return null;
    var campos = Array.prototype.filter.call(caixa.querySelectorAll(CAMPOS), function (c) {
      return lista.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING;
    });
    return campos[campos.length - 1] || null;
  }
  function focar(item) {
    if (!item) return;
    item.focus();
    try { item.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }

  // Campo com lista: o cursor continua no campo; seta para baixo e para cima destacam o item;
  // Enter ou Espaço escolhem o item destacado; Esc tira o destaque e fecha a lista.
  var ATIVO = 'visat-item-ativo';
  var contador = 0;
  function ativoDe(lista) {
    var atual = lista.querySelector('.' + ATIVO);
    return atual && visivel(atual) ? atual : null;
  }
  function destacar(campo, lista, item) {
    document.querySelectorAll('.' + ATIVO).forEach(function (el) { el.classList.remove(ATIVO); el.removeAttribute('aria-selected'); });
    if (!lista.id) lista.id = 'visat-lista-' + (++contador);
    lista.setAttribute('role', 'listbox');
    itensDe(lista).forEach(function (b) {
      if (!b.id) b.id = lista.id + '-item-' + (++contador);
      b.setAttribute('role', 'option');
      b.tabIndex = -1;
    });
    campo.setAttribute('aria-controls', lista.id);
    campo.setAttribute('aria-expanded', 'true');
    if (!item) { campo.removeAttribute('aria-activedescendant'); return; }
    item.classList.add(ATIVO);
    item.setAttribute('aria-selected', 'true');
    campo.setAttribute('aria-activedescendant', item.id);
    try { item.scrollIntoView({ block: 'nearest' }); } catch (e) {}
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return;
    var campo = ev.target;
    if (!(campo instanceof Element) || !campo.matches(CAMPOS)) return;
    var lista = listaDoCampo(campo);
    if (!lista) { campo.removeAttribute('aria-activedescendant'); return; }
    var itens = itensDe(lista);
    var ativo = ativoDe(lista);
    var pos = ativo ? itens.indexOf(ativo) : -1;
    var tecla = ev.key;
    if (tecla === 'ArrowDown' || tecla === 'ArrowUp' || tecla === 'PageDown' || tecla === 'PageUp') {
      var novo;
      if (tecla === 'ArrowDown') novo = Math.min(pos + 1, itens.length - 1);
      else if (tecla === 'ArrowUp') novo = pos - 1;
      else if (tecla === 'PageDown') novo = Math.min(pos + 5, itens.length - 1);
      else novo = Math.max(pos - 5, 0);
      ev.preventDefault();
      ev.stopPropagation();
      ajustarJanela(lista, itens, novo < 0 ? 0 : novo);
      destacar(campo, lista, novo >= 0 ? itens[novo] : null);
      return;
    }
    if ((tecla === 'Enter' || tecla === ' ' || tecla === 'Spacebar') && ativo) {
      ev.preventDefault();
      ev.stopPropagation();
      campo.removeAttribute('aria-activedescendant');
      campo.setAttribute('aria-expanded', 'false');
      ativo.classList.remove(ATIVO);
      ativo.click();
      if (document.activeElement !== campo && campo.isConnected && lista.id !== 'lista-agravos') campo.focus();
      return;
    }
    if (tecla === 'Escape' && ativo) {
      destacar(campo, lista, null);
    }
  }, true);
  // Digitar outra letra tira o destaque, pois a lista é refeita.
  document.addEventListener('input', function (ev) {
    var campo = ev.target;
    if (campo instanceof Element && campo.hasAttribute('aria-activedescendant')) campo.removeAttribute('aria-activedescendant');
  }, true);

  document.addEventListener('keydown', function (ev) {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var alvo = ev.target;
    if (!(alvo instanceof Element)) return;

    // 2) Item de lista.
    var lista = alvo.closest(LISTAS);
    if (lista && alvo.tagName === 'BUTTON') {
      var itens = itensDe(lista);
      var pos = itens.indexOf(alvo);
      if (pos < 0) return;
      function moverPara(indice) {
        ajustarJanela(lista, itens, indice);
        focar(itens[indice]);
      }
      if (ev.key === 'ArrowDown') { ev.preventDefault(); moverPara(Math.min(pos + 1, itens.length - 1)); }
      else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (pos > 0) moverPara(pos - 1);
        else { var origem = campoDaLista(lista); if (origem) origem.focus(); }
      }
      else if (ev.key === 'Home') { ev.preventDefault(); moverPara(0); }
      else if (ev.key === 'End') { ev.preventDefault(); moverPara(itens.length - 1); }
      else if (ev.key === 'Escape') {
        var campo = campoDaLista(lista);
        if (lista.id !== 'lista-agravos') lista.hidden = true;
        if (campo) { ev.preventDefault(); campo.focus(); }
      }
      return;
    }

    // 3) Grupo de opções em botões (chips).
    var grupo = alvo.closest('[data-chips]');
    if (grupo && alvo.classList.contains('chip')) {
      var opcoes = Array.prototype.filter.call(grupo.querySelectorAll('.chip:not([disabled])'), visivel);
      var i = opcoes.indexOf(alvo);
      if (i < 0) return;
      var destino = null;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') destino = opcoes[(i + 1) % opcoes.length];
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') destino = opcoes[(i - 1 + opcoes.length) % opcoes.length];
      else if (ev.key === 'Home') destino = opcoes[0];
      else if (ev.key === 'End') destino = opcoes[opcoes.length - 1];
      if (destino) { ev.preventDefault(); focar(destino); }
    }
  });

  // Instrução para leitores de tela e para quem navega pelo teclado nos campos com sugestões.
  function anotar(raiz) {
    (raiz || document).querySelectorAll('input[data-visat-lista], input[data-visat-busca-empresa], input[data-visat-cid], #busca').forEach(function (campo) {
      if (campo.dataset.visatDicaTeclado) return;
      campo.dataset.visatDicaTeclado = '1';
      campo.setAttribute('aria-keyshortcuts', 'ArrowDown');
      var dica = document.createElement('span');
      dica.className = 'visat-dica-teclado sr-only-visat';
      dica.id = (campo.id || 'campo-' + Math.random().toString(36).slice(2, 8)) + '-dica-teclado';
      dica.textContent = 'Use as setas para cima e para baixo para destacar uma sugestão e Enter ou Espaço para escolher. Esc fecha a lista.';
      dica.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
      campo.insertAdjacentElement('afterend', dica);
      var atual = campo.getAttribute('aria-describedby');
      campo.setAttribute('aria-describedby', (atual ? atual + ' ' : '') + dica.id);
    });
  }
  var agendado = false;
  new MutationObserver(function () {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(function () { agendado = false; anotar(document); atualizarJanelas(); });
  }).observe(document.body, { childList: true, subtree: true });
  anotar(document);
  atualizarJanelas();
})();

;

/* Balanceamento das linhas do formulário: cada linha com 2 ou 3 campos, sem campo sozinho.
   Grade-base de 6 colunas: 3 campos = 2 colunas cada; 2 campos = 3 colunas cada.
   Recalcula sempre que um campo condicional aparece ou some. */
(function () {
  var ESTRUTURAIS = '.draft-grid-12, .visat-sequencia, .visat-endereco-residencia, [data-visat-complementares], .draft-detalhes, .field-group, section, details';
  var LISTAS = '.visat-lista-apoio:not([hidden]), .empresa-resultados:not([hidden]), .visat-cid-lista:not([hidden])';
  function visivel(el) { return !el.hidden && el.getClientRects().length > 0; }
  function ehLinha(el) { return el.matches('.draft-row:not(.draft-grid-12), .visat-linha-campos, .pair-row'); }
  function limpar(el) { el.removeAttribute('data-visat-span'); el.style.removeProperty('--visat-span'); }
  function largura(el, n) { el.setAttribute('data-visat-span', String(n)); el.style.setProperty('--visat-span', String(n)); }
  function inteira(el) {
    var cs = getComputedStyle(el);
    return cs.gridColumnStart === '1' && cs.gridColumnEnd === '-1';
  }
  // Grade única de 4 colunas (cada coluna = 3 das 12): todas as bordas ficam alinhadas entre as linhas.
  // Campo de texto longo (data-visat-peso >= 1,5) ocupa 2 colunas; os demais, 1. Linha com 2 campos: metade cada;
  // linha com 3 campos: o mais longo ocupa metade. A última linha nunca fica com um campo sozinho.
  function celulasDe(linha) {
    var pesos = linha.map(function (el) { return pesoDe(el); });
    if (linha.length === 1) return [4];
    if (linha.length === 2) return [2, 2];
    if (linha.length === 3) {
      var tamanhos = linha.map(function (el) { return (el.querySelector('.field-label') || el).textContent.trim().length; });
      var maior = 0;
      pesos.forEach(function (p, k) { if (p > pesos[maior] || (p === pesos[maior] && p >= 1.5 && tamanhos[k] > tamanhos[maior])) maior = k; });
      return pesos.map(function (p, k) { return k === maior ? 2 : 1; });
    }
    return linha.map(function () { return 1; });
  }
  // Mede o rótulo: se o texto não cabe numa caixa de 1/4 da linha, o campo ocupa 1/2 (rótulo sempre em uma linha).
  var medidor = document.createElement('canvas').getContext('2d');
  function rotuloLongo(el) {
    var rotulo = el.querySelector('.field-label');
    var grade = el.closest('.field-group');
    if (!rotulo || !grade) return false;
    var cs = getComputedStyle(rotulo);
    medidor.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var texto = rotulo.textContent.replace(/\s+/g, ' ').trim();
    var gap = parseFloat(getComputedStyle(grade).columnGap) || 24;
    var quarto = (grade.getBoundingClientRect().width - 3 * gap) / 4;
    var largura = medidor.measureText(texto).width + 4;
    if (!(quarto > 0) || largura <= quarto) return 0;
    return largura <= 2 * quarto + gap ? 1 : 2;
  }
  function pesoDe(el) {
    var base = pesoBase(el);
    var nivel = rotuloLongo(el);
    if (nivel === 2) return 4;
    return base < 1.5 && nivel === 1 ? 1.5 : base;
  }
  function celulasDesejadas(el) { var p = pesoDe(el); return p >= 4 ? 4 : p >= 1.5 ? 2 : 1; }
  function pesoBase(el) {
    var definido = parseFloat(el.getAttribute('data-visat-peso'));
    if (definido) return definido;
    var campos = el.querySelectorAll('input:not([type="hidden"]), select, textarea');
    if (campos.length === 1 && /^(date|time)$/.test(campos[0].type)) return 0.6;
    // Grupo de opções em botões ocupa metade da linha, para as opções ficarem lado a lado.
    var opcoes = el.querySelector('[data-chips]');
    if (opcoes && opcoes.style.display !== 'none' && opcoes.getClientRects().length && opcoes.querySelectorAll('.chip').length > 2) return 1.5;
    return 1;
  }
  function empacotar(itens) {
    var linhas = [], atual = [], usado = 0;
    itens.forEach(function (el) {
      var d = celulasDesejadas(el);
      if (usado + d > 4) { linhas.push(atual); atual = []; usado = 0; }
      atual.push(el); usado += d;
    });
    if (atual.length) linhas.push(atual);
    // Linha com um campo só: recebe um campo da linha vizinha ou junta-se a ela, se couber;
    // campo de rótulo maior que meia linha ocupa a linha inteira de propósito.
    for (var k = linhas.length - 1; k >= 0; k--) {
      var linha = linhas[k];
      if (linha.length !== 1 || celulasDesejadas(linha[0]) === 4) continue;
      var ant = linhas[k - 1], prox = linhas[k + 1];
      var soma = function (l) { return l.reduce(function (t, el) { return t + celulasDesejadas(el); }, 0); };
      if (ant && ant.length >= 3) { linha.unshift(ant.pop()); continue; }
      if (ant && soma(ant) + celulasDesejadas(linha[0]) <= 4) { linhas[k - 1] = ant.concat(linha); linhas.splice(k, 1); continue; }
      if (prox && prox.length >= 2 && celulasDesejadas(prox[0]) < 4 && soma(prox) + celulasDesejadas(linha[0]) <= 4) { linhas[k + 1] = linha.concat(prox); linhas.splice(k, 1); continue; }
      // Junta-se à linha anterior só se nenhum rótulo precisar quebrar; se não, fica com a linha inteira.
      if (ant && ant.length === 2) {
        var juntos = ant.concat(linha);
        var cel = celulasDe(juntos);
        var cabem = juntos.every(function (el, i) { var nv = rotuloLongo(el); return nv === 0 || (nv === 1 && cel[i] >= 2); });
        if (cabem) { linhas[k - 1] = juntos; linhas.splice(k, 1); continue; }
      }
    }
    return linhas;
  }
  function distribuir(itens) {
    if (itens.length < 2) return;
    empacotar(itens).forEach(function (linha) {
      var celulas = celulasDe(linha);
      linha.forEach(function (el, k) { largura(el, celulas[k] * 3); });
    });
  }
  window.visatEmpacotarLinhas = function (itens) { return empacotar(itens).map(function (l) { return { itens: l, celulas: celulasDe(l) }; }); };

  // Bloco largo que cabe em meia linha: poucas opções curtas ou até dois campos.
  function compacto(el) {
    if (el.tagName !== 'DIV' || el.matches(ESTRUTURAIS) || el.querySelector('textarea, ' + LISTAS)) return false;
    var chips = el.querySelectorAll('.chip');
    if (chips.length) {
      var texto = 0;
      chips.forEach(function (c) { texto += c.textContent.trim().length; });
      return chips.length <= 4 && texto <= 48 && el.querySelectorAll('input, select').length <= 1;
    }
    return el.querySelectorAll('input, select').length <= 2;
  }
  function divisivel(el) {
    return el.tagName === 'DIV' && !el.matches(ESTRUTURAIS) && !el.querySelector('.field-group .field-group, ' + LISTAS);
  }

  function balancear(grade) {
    if (grade.closest('[data-bloco-empregador]')) return;
    var cs = getComputedStyle(grade);
    if (cs.display !== 'grid' || cs.gridTemplateColumns.split(' ').length !== 12) return;
    var filhos = Array.prototype.slice.call(grade.children);
    filhos.forEach(function (f) { limpar(f); if (ehLinha(f)) Array.prototype.forEach.call(f.children, limpar); });

    // Sequência de grupos de campos (seg) e de blocos de linha inteira (bloco).
    var seq = [];
    var solto = null;
    filhos.forEach(function (f) {
      if (ehLinha(f)) {
        solto = null;
        var itens = Array.prototype.filter.call(f.children, visivel);
        if (itens.length) seq.push({ tipo: 'seg', itens: itens });
        return;
      }
      if (!visivel(f)) return;
      if (inteira(f)) { solto = null; seq.push({ tipo: 'bloco', el: f }); return; }
      if (!solto) { solto = { tipo: 'seg', itens: [] }; seq.push(solto); }
      solto.itens.push(f);
    });

    // Bloco curto de opções (ex.: Tipo de acidente, CAT emitida?) completa a linha incompleta do grupo vizinho.
    for (var b = 0; b < seq.length; b++) {
      if (seq[b].tipo !== 'bloco' || !compacto(seq[b].el)) continue;
      var antes = seq[b - 1], depois = seq[b + 1];
      if (antes && antes.tipo === 'seg') { antes.itens.push(seq[b].el); seq.splice(b, 1); b--; continue; }
      if (depois && depois.tipo === 'seg') { depois.itens.unshift(seq[b].el); seq.splice(b, 1); b--; }
    }

    // Um campo sozinho: todos os grupos vizinhos seguidos são redistribuídos juntos (linhas de 3, com 2 no fim).
    for (var i = 0; i < seq.length; i++) {
      if (seq[i].tipo !== 'seg') continue;
      var ini = i, fim = i;
      while (ini > 0 && seq[ini - 1].tipo === 'seg') ini--;
      while (fim < seq.length - 1 && seq[fim + 1].tipo === 'seg') fim++;
      if (ini === fim) continue;
      var juntos = [];
      for (var k = ini; k <= fim; k++) juntos = juntos.concat(seq[k].itens);
      seq.splice(ini, fim - ini + 1, { tipo: 'seg', itens: juntos });
      i = ini;
    }

    var usados = new Set();
    seq.forEach(function (item, j) {
      if (item.tipo !== 'seg') return;
      if (item.itens.length > 1) { distribuir(item.itens); return; }
      var campo = item.itens[0];
      var vizinhos = [seq[j - 1], seq[j + 1]].filter(function (v) { return v && v.tipo === 'bloco' && !usados.has(v.el); });
      var meio = vizinhos.find(function (v) { return compacto(v.el) || (pesoDe(campo) >= 1.5 && divisivel(v.el)); });
      if (meio) { usados.add(meio.el); largura(meio.el, 6); largura(campo, 6); return; }
      var parte = vizinhos.find(function (v) { return divisivel(v.el); });
      if (parte) { usados.add(parte.el); largura(parte.el, 9); largura(campo, 3); return; }
      largura(campo, 12);
    });
  }

  // Colunas dos grupos de opções: até 4 numa linha; acima disso, 4 ou 3 por linha, sem opção sozinha.
  function colunasOpcoes(n) {
    if (n <= 4) return n;
    if (n % 4 !== 1) return 4;
    if (n % 3 !== 1) return 3;
    return 2;
  }
  function organizarOpcoes() {
    document.querySelectorAll('.acidente-inline [data-chips]').forEach(function (grupo) {
      if (grupo.style.display === 'none') { grupo.removeAttribute('data-visat-opcoes'); return; }
      var n = Array.prototype.filter.call(grupo.children, function (c) { return c.classList.contains('chip') && !c.hidden; }).length;
      if (n < 2) { grupo.removeAttribute('data-visat-opcoes'); return; }
      grupo.setAttribute('data-visat-opcoes', String(n));
      // Menos colunas quando a palavra mais longa não cabe na caixa; nunca uma opção sozinha na última linha.
      var maiorPalavra = 0;
      Array.prototype.forEach.call(grupo.querySelectorAll('.chip'), function (c) {
        c.textContent.trim().split(/\s+/).forEach(function (p) { maiorPalavra = Math.max(maiorPalavra, p.length); });
      });
      var minimo = maiorPalavra * 8 + 30;
      var largura = grupo.getBoundingClientRect().width;
      var colunas = colunasOpcoes(n);
      while (colunas > 1 && largura && (largura - 8 * (colunas - 1)) / colunas < minimo) {
        colunas--;
        while (colunas > 1 && n % colunas === 1) colunas--;
      }
      grupo.style.setProperty('--visat-opcoes', String(Math.max(colunas, 1)));
      // Grupo na largura total: mesmo espaçamento das colunas de campos, para as caixas ficarem alinhadas.
      var item = grupo;
      while (item.parentElement && !item.parentElement.matches('.field-group')) item = item.parentElement;
      var grade = item.parentElement;
      var cheia = grade && Math.abs(grupo.getBoundingClientRect().width - grade.getBoundingClientRect().width) < 2;
      grupo.style.columnGap = cheia ? 'var(--draft-gap)' : '';
      grupo.style.setProperty('--visat-opcoes-m', String(n % 2 === 0 ? 2 : n === 3 ? 3 : 1));
    });
  }
  // Instruções curtas passam para dentro do campo (texto de exemplo); a explicação fica só para leitores de tela.
  function enxugar() {
    var raiz = document.querySelector('.acidente-inline');
    if (!raiz) return;
    function ocultar(el) { if (el && !el.hasAttribute('data-visat-oculto')) el.setAttribute('data-visat-oculto', ''); }
    var nome = raiz.querySelector('#sinan-nome');
    if (nome && !nome.placeholder) { nome.placeholder = 'Sem abreviações'; ocultar(raiz.querySelector('#sinan-nome-ajuda')); }
    raiz.querySelectorAll('input[data-visat-cid]').forEach(function (cid) {
      var ajuda = document.getElementById(cid.id + '-cid-ajuda');
      if (!ajuda || ajuda.hasAttribute('data-visat-oculto')) return;
      var faixa = (ajuda.textContent.match(/Aceita (.+?)\.?$/) || [])[1];
      cid.placeholder = 'Código ou nome' + (faixa ? ' (' + faixa + ')' : '');
      ocultar(ajuda);
    });
    raiz.querySelectorAll('input[data-visat-busca-empresa]').forEach(function (empresa) {
      empresa.placeholder = 'Digite e escolha na lista';
      Array.prototype.forEach.call(empresa.parentElement.querySelectorAll(':scope > .field-help:not([role])'), function (p) {
        if (/escolha na lista/i.test(p.textContent)) ocultar(p);
      });
    });
    raiz.querySelectorAll('.visat-sequencia > .field-help, .visat-sequencia > .screen-sub').forEach(function (p) {
      if (/^Busque pelo CNPJ/i.test(p.textContent.trim())) ocultar(p);
    });
  }
  var agendado = false;
  function balancearTudo() {
    agendado = false;
    enxugar();
    document.querySelectorAll('.acidente-inline .field-group').forEach(balancear);
    organizarOpcoes();
  }
  function agendar() {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(balancearTudo);
  }
  new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', agendar);
  agendar();
  window.visatBalancearLinhas = balancearTudo;
})();
