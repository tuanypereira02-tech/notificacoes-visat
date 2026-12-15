/* Ficha institucional anexada ao protocolo (mesmo layout aprovado na versão anterior), gerada com pdf-lib. */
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
  // Os rótulos abreviados da empresa não devem alterar os campos de residência.
  const chavesEmpresa = new Map([
    ['Nome da empresa ou empregador', nomeEmpresa], ['CNPJ ou CPF', 'CNPJ ou CPF empregador'],
    ['CEP', 'CEP da empresa'], ['Bairro', 'Bairro empresa'], ['Logradouro', 'Endereço empresa'],
    ['UF', 'UF empresa'], ['Código IBGE (SINAN)', 'Código IBGE empresa']
  ]);
  const atendimento = 'Atendimento, lesão e evolução';
  const ordemEmpresaExtensa = ['Empresa ou empregador','CNPJ ou CPF empregador','Empregador terceirizado?',
    'Atividade econômica (CNAE)','CEP da empresa','Endereço empresa','Número','Bairro empresa',
    'Município / UF empresa','UF empresa','Código IBGE empresa'];

  // Seções da ficha v2 → seções e rótulos da ficha institucional aprovada (mesmo layout do PDF anterior)
  const mapaV2 = { 'Dados gerais':'Dados da notificação', 'Dados de residência':'Residência', 'O acidente':'Circunstâncias do acidente',
    'Como ocorreu':'Circunstâncias do acidente', 'A lesão':atendimento, 'Fatores que contribuíram':atendimento, 'Pessoa':'Pessoa notificada',
    'Empresa principal':nomeEmpresa, 'Informações complementares e observações':'Informações complementares' };
  const normalizar = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?:]/g, '').trim().toLowerCase();
  // Distúrbio de voz (NT nº 21/2025 e e-SUS Sinan 2.5.0): rótulos por extenso, caso e CID junto do agravo
  // e cada "Outro" com a descrição informada. As demais fichas não passam por este ajuste.
  const TIPO_VOZ = 'Distúrbio de voz relacionado ao trabalho';
  const rotulosVoz = {
    'Início sintomas': 'Data de início dos sintomas',
    'Tempo exposição às situações de risco': 'Tempo de exposição às situações de risco'
  };
  const outrosVoz = {
    'Especifique o outro sinal ou sintoma': 'Sinais e sintomas',
    'Especifique a outra situação no ambiente': 'Situações de risco no ambiente',
    'Especifique a outra situação na organização': 'Situações de risco na organização do trabalho'
  };
  const inicioVoz = ['Data notificação', 'Início sintomas', 'Tipo notificação', 'Agravo / doença', 'CID-10 agravo',
    'Classificação do caso', 'CID-10 específico', 'Código unidade (CNES)', 'Unidade ou fonte notificadora'];
  function ajustarVoz(secoes) {
    for (const [secao, campos] of secoes) {
      const ajustados = campos.filter(campo => {
        const principal = campos.find(c => c.chave === outrosVoz[campo.chave]);
        if (!principal) return true;
        principal.valor = principal.valor.replace(/Outro$/, 'Outro: ' + campo.valor.trim());
        return false;
      });
      for (const campo of ajustados) {
        if (Object.values(outrosVoz).includes(campo.chave)) campo.longo = true;
        campo.rotulo = rotulosVoz[campo.chave] || campo.rotulo;
      }
      if (secao === 'Dados da notificação') {
        const posicao = c => inicioVoz.indexOf(c.chave) + 1 || 99;
        ajustados.sort((a, b) => posicao(a) - posicao(b));
        ajustados.ordemPronta = true;
      }
      secoes.set(secao, ajustados);
    }
    return secoes;
  }

  function lerSecoes(secoesFicha, tipo, cidAgravo) {
    const secoes = new Map();
    const acidente = ['Acidente de trabalho', 'Óbito por acidente de trabalho'].includes(tipo);
    secoes.set('Dados da notificação', [
      { id: 'Tipo notificação', chave: 'Tipo notificação', rotulo: 'Tipo de notificação', valor: '2 – Individual' },
      { id: 'Agravo / doença', chave: 'Agravo / doença', rotulo: 'Agravo ou doença', valor: tipo },
      { id: 'CID-10 agravo', chave: 'CID-10 agravo', rotulo: 'CID-10 do agravo', valor: cidAgravo }]);
    // Ficha de material biológico: exames da pessoa acidentada e da pessoa-fonte no quadro do modelo aprovado
    const EXAMES = { 'Anti-HIV': 'AntiHIV', 'HBsAg': 'HBsAg', 'Anti-HBs': 'AntiHBs', 'Anti-HBc': 'AntiHBc', 'Anti-HCV': 'AntiHCV' };
    const BIO = 'Pessoa-fonte, exames e conduta';
    for (const [original, itens] of secoesFicha) {
      // A coleta omite seções vazias. Cada coluna do quadro pode ser a única preenchida.
      const acidentado = original === 'Exames do acidentado (data zero)';
      let secao = acidentado ? BIO : mapaV2[original] || nomesSecoes[original] || original;
      if (acidente && original === 'Fechamento') secao = atendimento;
      for (const [nome, valor] of itens) {
        if (!valor) continue;
        if (secao === BIO && (EXAMES[nome] || /^Pessoa-fonte conhecida/i.test(nome))) {
          const id = EXAMES[nome] ? (acidentado ? 'sor' : 'fonte') + EXAMES[nome] : 'fonte';
          if (!secoes.has(BIO)) secoes.set(BIO, []);
          secoes.get(BIO).push({ id, chave: nome, rotulo: nome, valor });
          continue;
        }
        // Rótulo da v2 → chave da ficha aprovada (pelo rótulo curto ou pelo extenso)
        let chave = nome;
        for (const [s, campos] of Object.entries(modelos)) for (const [curto, longo] of campos)
          if (normalizar(longo || curto) === normalizar(nome) || normalizar(curto) === normalizar(nome)) chave = curto;
        if (secao === nomeEmpresa && chavesEmpresa.has(nome)) chave = chavesEmpresa.get(nome);
        let destino = secao;
        if (acidente && posicoes.get(atendimento).has(chave)) destino = atendimento;
        if (/^Descri/i.test(nome)) destino = 'Informações complementares';
        const rotulo = titulosLegiveis.get(chave) || nome;
        if (!secoes.has(destino)) secoes.set(destino, []);
        const pôr = (ch, rot, v) => secoes.get(destino).some(c => c.rotulo === rot || c.chave === ch && /^UF /.test(ch)) || secoes.get(destino).push({ id: ch, chave: ch, rotulo: rot, valor: String(v), longo: String(v).length > 90 || /descri|observa/i.test(rot) });
        let v = String(valor);
        if (/^Unidade|^Servi[çc]o notificador/i.test(nome)) { pôr('Unidade ou fonte notificadora', 'Unidade ou fonte notificadora', v.replace(/\s*\(\d{7}\)\s*$/, '')); continue; }
        // Município no formato "Nome – UF (IBGE)": município, UF e código IBGE em campos separados, como na ficha aprovada
        const m = /munic[íi]pio/i.test(nome) && v.match(/^(.+?)\s+–\s+([A-Z]{2})\s*\((\d{6,7})\)\s*$/);
        if (m) {
          const suf = { 'Dados da notificação': ['notificação', 'de notificação'], 'Residência': ['residência', 'de residência'], 'Circunstâncias do acidente': ['ocorrência', 'de ocorrência'],
            [atendimento]: ['atendimento', 'de atendimento'], [nomeEmpresa]: ['empresa', 'da empresa'] }[destino];
          if (suf) { pôr(`Município / UF ${suf[0]}`, `Município ${suf[1]}`, m[1]); pôr(`UF ${suf[0]}`, `UF ${suf[1]}`, m[2]);
            const ibge = 'Código IBGE ' + suf[0];
            pôr(posicoes.get(destino)?.has(ibge) ? ibge : 'Código IBGE', `Código IBGE do município ${suf[1]}`, m[3]); continue; }
        }
        if (/^c[óo]digo ibge/i.test(nome) && secoes.get(destino).some(c => /^Código IBGE/.test(c.rotulo))) continue;
        pôr(chave, rotulo, v);
        continue;
        if (!secoes.has(secao)) secoes.set(secao, []);
        secoes.get(secao).push({ id: chave, chave, rotulo, valor: String(valor), longo: String(valor).length > 90 || /descri|observa/i.test(nome) });
      }
    }
    if (acidente) { // ordem das seções da ficha aprovada
      const ordem = Object.keys(modelos), lista = [...secoes].sort((a, b) => (ordem.indexOf(a[0]) + 1 || 99) - (ordem.indexOf(b[0]) + 1 || 99));
      secoes.clear(); lista.forEach(([k, v]) => secoes.set(k, v)); return secoes;
    }
    if (tipo === TIPO_VOZ) return ajustarVoz(secoes);
    if (acidente && secoes.has(atendimento)) {
      const dados = secoes.get(atendimento), finais = secoes.get('Informações complementares');
      secoes.delete(atendimento); secoes.delete('Informações complementares');
      secoes.set(atendimento, dados); if (finais) secoes.set('Informações complementares', finais);
    }
    return secoes;
  }

  // As fontes são locais e só são carregadas ao abrir a revisão da ficha.
  let fontes;
  function carregarFontes() {
    if (!fontes) {
      fontes = Promise.all(['Regular','Bold'].map(async peso => {
        const resposta = await fetch('fontes/OpenSans-' + peso + '.ttf', {credentials:'omit'});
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

  async function gerar(secoesFicha, tipo, cid) {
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
    const data = new Date().toLocaleString('pt-BR');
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
      if (ordem && !campos.ordemPronta) campos.sort((a,b)=>(ordem.get(a.chave) ?? Infinity)-(ordem.get(b.chave) ?? Infinity));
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
    for (const [secao, campos] of lerSecoes(secoesFicha,tipo,cid)) {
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

  window.VisatPdfFicha = Object.freeze({ gerar, formato: 'visat-protocolo-v1' });
})();
