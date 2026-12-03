// VISAT/SMS Florianópolis — módulo de protocolo de notificações.
const PROTO_FUSO = 'America/Sao_Paulo';
const PROTO_CAMPOS = ['Protocolo','Data e hora','Tipo de ficha','Unidade notificadora','CNES','E-mail do notificador','Hash SHA-256 do PDF','Situação','Nº SINAN','Responsável','Data da situação','Observação interna'];
const PROTO_AUDITORIA = ['Protocolo','Campo','Valor anterior','Valor novo','Data e hora'];
const PROTO_SITUACOES = ['Recebida','Em análise','Inserida no SINAN','Em investigação','Encerrada','Duplicada','Devolvida para correção'];
const PROTO_TIPOS = ['Acidente de trabalho','Acidente de trabalho com exposição a material biológico','Óbito por acidente de trabalho','Câncer relacionado ao trabalho','Dermatoses ocupacionais','Distúrbio de voz relacionado ao trabalho','LER/DORT','PAIR — Perda auditiva induzida por ruído','Pneumoconioses','Transtornos mentais relacionados ao trabalho'];

function protoConfig_() {
  const p = PropertiesService.getScriptProperties().getProperties();
  const dono = String(p.CONTA_RESPONSAVEL || '').toLowerCase().trim();
  const destino = String(p.EMAIL_VISAT_DESTINO || '').toLowerCase().trim();
  if (!protoEmail_(destino) || !protoEmail_(dono) || !p.ID_PLANILHA ||
      Session.getEffectiveUser().getEmail().toLowerCase() !== dono) throw Error('Configuração da conta');
  return {dono: dono, destino: destino, id: p.ID_PLANILHA};
}

function protoEmail_(v) {
  if (typeof v !== 'string' || v.length > 254) return false;
  const partes = v.split('@');
  if (partes.length !== 2 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(partes[0])) return false;
  // Mesma sintaxe do input type="email" da ficha, inclusive para subdomínios.
  const rotulo = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
  return partes[1].split('.').every(parte => rotulo.test(parte));
}

function protoAbrir_(config) {
  const ss = SpreadsheetApp.openById(config.id);
  const controle = ss.getSheetByName('Protocolos');
  const historico = ss.getSheetByName('Histórico');
  protoCabecalho_(controle, PROTO_CAMPOS);
  protoCabecalho_(historico, PROTO_AUDITORIA);
  return {ss: ss, controle: controle, historico: historico};
}

function protoCabecalho_(aba, campos) {
  if (!aba || aba.getRange(1, 1, 1, campos.length).getDisplayValues()[0].join('\n') !== campos.join('\n')) {
    throw Error('Estrutura de controle');
  }
}

function protoCriarAba_(ss, nome, campos) {
  const aba = ss.getSheetByName(nome) || ss.insertSheet(nome);
  if (!aba.getLastRow()) aba.getRange(1, 1, 1, campos.length).setValues([campos]);
  protoCabecalho_(aba, campos);
  aba.setFrozenRows(1);
  return aba;
}

function protoProteger_(aba, dono, editavel) {
  const etiqueta = 'VISAT — controle de protocolos';
  const protecoes = aba.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  const protecao = protecoes.find(p => p.getDescription() === etiqueta) || aba.protect().setDescription(etiqueta);
  protecao.setWarningOnly(false);
  protecao.addEditor(dono);
  const remover = protecao.getEditors().filter(u => u.getEmail() !== dono);
  if (remover.length) protecao.removeEditors(remover);
  if (protecao.canDomainEdit()) protecao.setDomainEdit(false);
  protecao.setUnprotectedRanges(editavel ? [aba.getRange('H2:L')] : []);
}

// Executar pelo editor somente na planilha dedicada à VISAT.
function configurarProtocolos() {
  const config = protoConfig_();
  const ss = SpreadsheetApp.openById(config.id);
  ss.setSpreadsheetTimeZone(PROTO_FUSO);
  const controle = protoCriarAba_(ss, 'Protocolos', PROTO_CAMPOS);
  const historico = protoCriarAba_(ss, 'Histórico', PROTO_AUDITORIA);
  controle.getRange('E2:E').setNumberFormat('@');
  controle.getRange('G2:G').setNumberFormat('@');
  controle.getRange('I2:I').setNumberFormat('@');
  controle.getRange('B2:B').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  controle.getRange('K2:K').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  historico.getRange('E2:E').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  controle.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(PROTO_SITUACOES, true).setAllowInvalid(false).build());
  protoProteger_(controle, config.dono, true);
  protoProteger_(historico, config.dono, false);
  const existe = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'aoEditarControleVisat' && t.getTriggerSourceId() === config.id);
  if (!existe) ScriptApp.newTrigger('aoEditarControleVisat').forSpreadsheet(ss).onEdit().create();
}

// Pesos 2 a 9 a partir da direita; complementos 10 e 11 resultam em zero.
function digitoProtocolo(anoSequencial) {
  if (!/^\d{10}$/.test(anoSequencial)) throw Error('Ano e sequencial inválidos');
  let soma = 0;
  for (let i = 0; i < 10; i++) soma += Number(anoSequencial[9-i]) * (2 + i % 8);
  const complemento = 11 - soma % 11;
  return complemento > 9 ? 0 : complemento;
}

function protoDataNotificacaoValida_(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < '1900-01-01') return false;
  const data = new Date(iso+'T12:00:00Z');
  return !isNaN(data.getTime()) && data.toISOString().slice(0,10) === iso;
}

// O formato anterior continua legível para histórico e reenvio.
function protoPartesNumero_(numero) {
  const antigo = /^VISAT-(\d{4})-(\d{6})-(\d)$/.exec(numero);
  if (antigo && Number(antigo[2]) > 0 && digitoProtocolo(antigo[1]+antigo[2]) === Number(antigo[3])) {
    return {ano:antigo[1], sequencia:Number(antigo[2])};
  }
  const m = /^(\d{2})(\d{2})(\d{4})(\d{6})(0[1-9]|[1-9]\d{1,5})$/.exec(numero);
  if (!m || !protoDataNotificacaoValida_(m[3]+'-'+m[2]+'-'+m[1])) return null;
  return {ano:m[3], sequencia:Number(m[5])};
}

function conferirProtocolo(numero) {
  return typeof numero === 'string' && Boolean(protoPartesNumero_(numero));
}

function protoReservarNumero_(aba, dados, props) {
  const [ano,mes,dia] = dados.dataNotificacao.split('-');
  const chave = 'VISAT_SEQUENCIA_' + ano;
  let maior = Number(props.getProperty(chave) || 0);
  if (!Number.isInteger(maior) || maior < 0) throw Error('Sequência inválida');
  const linhas = aba.getLastRow()-1;
  if (linhas > 0) {
    for (const [numero] of aba.getRange(2,1,linhas,1).getDisplayValues()) {
      if (!numero) continue;
      const partes = protoPartesNumero_(numero);
      if (!partes) throw Error('Sequência inconsistente');
      if (partes.ano === ano) maior = Math.max(maior, partes.sequencia);
    }
  }
  if (maior >= 999999) throw Error('Sequência anual esgotada');
  const proximo = maior+1;
  props.setProperty(chave, String(proximo));
  return dia+mes+ano+dados.ibgeResidencia+String(proximo).padStart(2,'0');
}

function protoHashPdf_(bytes) {
  const resumo = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return resumo.map(b => (b & 255).toString(16).padStart(2,'0')).join('');
}

// O gerador cria um único objeto de texto compartilhado pelas páginas. Alterar
// somente a reserva de largura fixa mantém os comprimentos e o índice do PDF.
function protoPosicaoNumero_(bytes) {
  const prefixo = '%VISAT-PROTOCOLO-V1\n(';
  const molde = prefixo + ' '.repeat(20) + ') Tj\nET';
  let posicao = -1;
  for (let i=bytes.indexOf(37); i>=0; i=bytes.indexOf(37,i+1)) {
    if (bytes[i+1] !== 86 || !prefixo.split('').every((c,j)=>bytes[i+j]===c.charCodeAt(0))) continue;
    if (posicao !== -1 || !molde.split('').every((c,j)=>bytes[i+j]===c.charCodeAt(0))) throw Error('Cabeçalho de protocolo inválido');
    posicao = i+prefixo.length;
  }
  return posicao;
}

function protoNumerarAnexo_(dados, numero) {
  if (dados.posicaoNumero < 0) return;
  if (!/^\d{16,20}$/.test(numero)) throw Error('Número incompatível com o PDF');
  for (let i=0; i<numero.length; i++) dados.bytes[dados.posicaoNumero+i] = numero.charCodeAt(i);
  dados.hash = protoHashPdf_(dados.bytes);
}

function protoValidar_(d) {
  const email = typeof d.email === 'string' ? d.email.trim() : '';
  const confirmacao = typeof d.confirmacaoEmail === 'string' ? d.confirmacaoEmail.trim() : '';
  if (d.acao !== 'enviarProtocolo' || !PROTO_TIPOS.includes(d.tipo) ||
      typeof d.unidade !== 'string' || !d.unidade.trim() || d.unidade.length > 180 ||
      /[\u0000-\u001f\u007f]/.test(d.unidade) ||
      !/^(?:\d{7})?$/.test(d.cnes) || typeof d.cnes !== 'string' ||
      !protoEmail_(email) || email !== confirmacao ||
      typeof d.pdf !== 'string' || d.pdf.length > 12*1024*1024 || !d.pdf.startsWith('JVBERi0')) throw Error('Dados inválidos');
  const bytes = Utilities.base64Decode(d.pdf);
  if (bytes.length < 10 || bytes.slice(0,5).map(n => String.fromCharCode(n)).join('') !== '%PDF-') throw Error('PDF inválido');
  const posicaoNumero = protoPosicaoNumero_(bytes);
  if (d.formatoPdf !== undefined && (d.formatoPdf !== 'visat-protocolo-v1' || posicaoNumero < 0)) throw Error('Modelo de PDF inválido');
  const hash = protoHashPdf_(bytes);
  // Abas antigas ainda podem repetir a entrega de uma ficha já registrada pelo hash.
  const temFormatoNovo = d.dataNotificacao !== undefined || d.ibgeResidencia !== undefined || d.residenciaExterior !== undefined;
  if (temFormatoNovo && (!protoDataNotificacaoValida_(d.dataNotificacao) ||
      d.dataNotificacao > protoData_(new Date(),'yyyy-MM-dd') || typeof d.ibgeResidencia !== 'string' ||
      typeof d.residenciaExterior !== 'boolean' || !(d.residenciaExterior ? d.ibgeResidencia === '000000' :
        /^[1-5]\d{5}$/.test(d.ibgeResidencia)))) throw Error('Data ou IBGE de residência inválido');
  return {dataNotificacao:d.dataNotificacao, ibgeResidencia:d.ibgeResidencia, tipo:d.tipo, unidade:d.unidade.trim(), cnes:d.cnes, email:email, bytes:bytes, hash:hash, posicaoNumero:posicaoNumero};
}

function protoCelula_(valor) {
  return typeof valor === 'string' && /^[\s]*[=+@\-']/.test(valor) ? "'"+valor : valor;
}

function protoData_(data, formato) {
  return Utilities.formatDate(data, PROTO_FUSO, formato);
}

function protoJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Pode ser chamado pelo despachante do /exec existente. Consulte o guia de implantação.
function doPostProtocolo(e) {
  let dados;
  try {
    const post = e.postData;
    if (!post || post.contents.length > 13*1024*1024) throw Error('Tamanho inválido');
    dados = protoValidar_(JSON.parse(post.contents));
  } catch (erro) {
    return protoJson_({ok:false,erro:'Confira a data da notificação, a residência, a unidade, o CNES, o PDF e o e-mail.'});
  }
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(25000)) return protoJson_({ok:false,erro:'Há um recebimento em andamento. Aguarde e tente novamente nesta tela.'});
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('VISAT_PAUSADO') === '1') {
      return protoJson_({ok:false,erro:'Recebimento pausado para manutenção. Mantenha a ficha aberta e tente novamente.'});
    }
    const config = protoConfig_();
    const controle = protoAbrir_(config).controle;
    const linha = protoObterRegistro_(controle, dados, props);
    protoEntregar_(controle, linha, dados, config);
    const numero = controle.getRange(linha,1).getDisplayValue();
    const partes = dados.email.split('@');
    return protoJson_({ok:true, protocolo:numero, emailMascarado:partes[0][0]+'***@'+partes[1]});
  } catch (erro) {
    // Nunca incluir conteúdo recebido, endereço, registro ou exceção na resposta ou nos logs.
    return protoJson_({ok:false,erro:'Envio ainda sem confirmação. Mantenha a ficha aberta e tente novamente. Se persistir, contate a VISAT.'});
  } finally {
    trava.releaseLock();
  }
}

// A coluna G identifica os bytes efetivamente anexados. A nota técnica também
// guarda o hash anterior à numeração, para reencontrar o protocolo numa repetição.
function protoLinhaDaFicha_(aba, total, dados) {
  if (total <= 1) return 0;
  const hashes = aba.getRange(2,7,total-1,1);
  if (dados.posicaoNumero < 0) {
    const celula = hashes.createTextFinder(dados.hash).matchEntireCell(true).findNext();
    return celula ? celula.getRow() : 0;
  }
  const notas = hashes.getNotes();
  for (let i=0; i<notas.length; i++) {
    const nota = notas[i][0];
    if (!nota || !nota.includes(dados.hash)) continue;
    const estado = JSON.parse(nota);
    if (estado.hashOrigem !== dados.hash) continue;
    const linha = i+2;
    const numero = aba.getRange(linha,1).getDisplayValue();
    if (!numero) continue; // A planilha pode conservar a nota de uma linha limpa.
    if (estado.protocolo !== numero) throw Error('Identidade do registro divergente');
    return linha;
  }
  return 0;
}

function protoObterRegistro_(aba, dados, props) {
  const total = aba.getLastRow();
  const anterior = protoLinhaDaFicha_(aba,total,dados);
  if (anterior) {
    const linha = anterior;
    const numero = aba.getRange(linha,1).getDisplayValue();
    if (dados.dataNotificacao && !numero.startsWith('VISAT-')) {
      const prefixo = dados.dataNotificacao.split('-').reverse().join('') + dados.ibgeResidencia;
      if (!numero.startsWith(prefixo)) throw Error('Dados do protocolo divergentes');
    }
    const [tipo,unidade,cnes,email] = aba.getRange(linha,3,1,4).getDisplayValues()[0];
    if (protoEndereco_(email) !== protoEndereco_(dados.email) || tipo !== dados.tipo || cnes !== dados.cnes || unidade !== dados.unidade) throw Error('Divergência no reenvio');
    protoNumerarAnexo_(dados,numero);
    if (dados.hash !== aba.getRange(linha,7).getDisplayValue()) throw Error('Hash do anexo divergente');
    return linha;
  }
  if (!dados.dataNotificacao) throw Error('Atualize a ficha da réplica');
  const agora = new Date();
  const numero = protoReservarNumero_(aba, dados, props);
  const hashOrigem = dados.hash;
  protoNumerarAnexo_(dados,numero);
  const linha = total+1;
  if (linha > aba.getMaxRows()) aba.insertRowsAfter(aba.getMaxRows(), 100);
  const registro = [numero,agora,dados.tipo,protoCelula_(dados.unidade),dados.cnes,protoCelula_(dados.email),dados.hash,'Recebida','','',agora,''];
  // Limpar valores no Sheets preserva notas. Inicializar a nova identidade antes de gravar a linha.
  aba.getRange(linha,1).setNumberFormat('@');
  aba.getRange(linha,1).setNote('');
  const estado = {protocolo:numero, hash:dados.hash};
  if (dados.posicaoNumero >= 0) estado.hashOrigem = hashOrigem;
  protoGuardarNota_(aba.getRange(linha,7), estado);
  aba.getRange(linha,1,1,registro.length).setValues([registro]);
  SpreadsheetApp.flush();
  return linha;
}

function protoLerNota_(celula) {
  const nota = celula.getNote();
  return nota ? JSON.parse(nota) : {};
}

function protoGuardarNota_(celula, estado) {
  celula.setNote(JSON.stringify(estado));
  SpreadsheetApp.flush();
}

function protoMensagemEnviada_(para, assunto, dono) {
  const numero = assunto.split(' ')[1];
  const conversas = GmailApp.search('in:sent subject:"'+numero+'"',0,30);
  return conversas.some(c => c.getMessages().some(m =>
    !m.isDraft() && m.getSubject() === assunto && protoEndereco_(m.getTo()) === protoEndereco_(para) &&
    protoEndereco_(m.getFrom()).toLowerCase() === dono));
}

// O ID do rascunho guardado antes do envio permite tentar novamente o mesmo e-mail.
function protoEnviarUmaVez_(celula, estado, chave, para, assunto, corpo, opcoes, dono) {
  const etapa = estado[chave] || {};
  if (etapa.enviado) return;
  let rascunho;
  if (etapa.id) {
    try {
      rascunho = GmailApp.getDraft(etapa.id);
    } catch (erro) {
      rascunho = null;
    }
    if (!rascunho) {
      const enviado = protoMensagemEnviada_(para, assunto, dono);
      if (!enviado) throw Error('Aguardando confirmação da mensagem');
    }
  } else {
    rascunho = GmailApp.createDraft(para, assunto, corpo, opcoes);
    etapa.id = rascunho.getId();
    estado[chave] = etapa;
    protoGuardarNota_(celula, estado);
  }
  if (rascunho) {
    const mensagem = rascunho.getMessage();
    if (protoEndereco_(mensagem.getTo()) !== protoEndereco_(para) || mensagem.getCc() || mensagem.getBcc() ||
        mensagem.getSubject() !== assunto || mensagem.getAttachments().length !== (chave === 'visat' ? 1 : 0)) {
      throw Error('Rascunho requer conferência');
    }
    rascunho.send();
  }
  estado[chave] = {enviado:true};
  protoGuardarNota_(celula, estado);
}

function protoEndereco_(cabecalho) {
  const m = /<([^<>]+)>$/.exec(cabecalho);
  const endereco = (m ? m[1] : cabecalho).trim();
  return endereco.replace(/@[^@]+$/, dominio => dominio.toLowerCase());
}

function protoEntregar_(aba, linha, dados, config) {
  const registro = aba.getRange(linha,1,1,2).getValues()[0];
  const numero = registro[0], data = registro[1];
  if (!conferirProtocolo(numero)) throw Error('Protocolo inconsistente');
  const celula = aba.getRange(linha,7);
  let estado = protoLerNota_(celula);
  const recebido = protoData_(data,'dd/MM/yyyy')+' às '+protoData_(data,'HH:mm');
  const assunto = '[Notificação] '+numero+' – '+dados.tipo;
  if (estado.protocolo !== numero || estado.hash !== dados.hash) {
    // Notas antigas sem identificação exigem evidência do protocolo no Gmail.
    const anterior = estado;
    estado = {protocolo:numero, hash:dados.hash};
    for (const [chave, para, titulo] of [['visat',config.destino,assunto], ['recibo',dados.email,'Comprovante '+numero]]) {
      if (protoMensagemEnviada_(para,titulo,config.dono)) estado[chave] = {enviado:true};
      else if (!anterior.protocolo && anterior[chave]?.id) estado[chave] = {id:anterior[chave].id};
      else if (!anterior.protocolo && anterior[chave]?.enviado) throw Error('Entrega anterior requer conferência');
    }
    protoGuardarNota_(celula, estado);
  }
  const ficha = Utilities.newBlob(dados.bytes, 'application/pdf', numero+'.pdf');
  const urlControle = 'https://docs.google.com/spreadsheets/d/'+encodeURIComponent(config.id)+'/edit';
  const nomeControle = 'Controle de protocolos de notificação';
  const introducao = 'Notificação recebida em '+recebido+'.';
  const campos = [
    ['N.º do protocolo', numero],
    ['Ficha', dados.tipo],
    ['Unidade notificadora', dados.unidade],
    ['E-mail informado para comprovante e n.º do protocolo', dados.email]
  ];
  const anexo = 'Ficha completa anexo em PDF.';
  const acompanhar = 'Para acompanhamento, consulte a planilha ';
  const texto = [introducao, '', ...campos.map(([nome,valor])=>nome+': '+valor),
    '', anexo, acompanhar+nomeControle+': '+urlControle].join('\n');
  const escapar = valor => String(valor).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const html = '<p>'+introducao+'</p><p>'+campos.map(([nome,valor])=>
    '<strong>'+nome+':</strong> '+escapar(valor)).join('<br>')+'</p><p>'+anexo+'<br>'+
    acompanhar+'<a href="'+urlControle+'">'+nomeControle+'</a>.</p>';
  protoEnviarUmaVez_(celula, estado, 'visat', config.destino, assunto, texto,
    {attachments:[ficha], htmlBody:html}, config.dono);
  const recibo = 'Protocolo '+numero+'. Recebida em '+recebido+'. Ficha: '+dados.tipo+
    '. Unidade notificadora: '+dados.unidade+'. Guarde este número para contato com a VISAT: saudetrab.sms.pmf@floripa.sc.gov.br | (48) 3239-1589.';
  protoEnviarUmaVez_(celula, estado, 'recibo', dados.email, 'Comprovante '+numero, recibo, {}, config.dono);
}

function protoFoto_(aba, linha) {
  return aba.getRange(linha,8,1,5).getDisplayValues()[0];
}

// Gatilho instalável "Ao editar", executado pela conta responsável.
function aoEditarControleVisat(e) {
  if (!e || !e.range) return;
  const area = e.range, aba = area.getSheet();
  if (aba.getName() !== 'Protocolos' || area.getLastRow() < 2 || area.getLastColumn() < 8 || area.getColumn() > 12) return;
  const config = protoConfig_();
  if (e.source.getId() !== config.id) return;
  const trava = LockService.getScriptLock();
  trava.waitLock(120000);
  try {
    const hist = protoAbrir_(config).historico;
    const agora = new Date();
    const primeiro = Math.max(2,area.getRow()), ultimo = Math.min(area.getLastRow(),aba.getLastRow());
    const inicio = Math.max(8,area.getColumn()), fim = Math.min(12,area.getLastColumn());
    for (let linha=primeiro; linha<=ultimo; linha++) {
      const celula = aba.getRange(linha,1);
      const numero = celula.getDisplayValue();
      if (!conferirProtocolo(numero)) continue;
      const criacao = aba.getRange(linha,2).getDisplayValue();
      const antes = protoLerNota_(celula).campos || ['Recebida','','',criacao,''];
      const atual = protoFoto_(aba,linha);
      const escreve = [];
      let mudouSituacao = false;
      for (let col=inicio; col<=fim; col++) {
        const i=col-8;
        // Eventos unitários informam os dois valores mesmo quando edições se sucedem rapidamente.
        const unico = area.getNumRows() === 1 && area.getNumColumns() === 1 && col !== 11;
        const velho = unico ? String(e.oldValue == null ? '' : e.oldValue) : antes[i];
        const novo = unico ? String(e.value == null ? '' : e.value) : atual[i];
        if (novo === velho) continue;
        escreve.push([numero,PROTO_CAMPOS[col-1],protoCelula_(velho),protoCelula_(novo),agora]);
        if (col === 8) mudouSituacao = true;
      }
      if (mudouSituacao) {
        const dataAnterior = atual[3];
        aba.getRange(linha,11).setValue(agora);
        atual[3] = aba.getRange(linha,11).getDisplayValue();
        if (atual[3] !== dataAnterior) escreve.push([numero,'Data da situação',dataAnterior,atual[3],agora]);
      }
      if (escreve.length) {
        const destino = hist.getLastRow()+1;
        hist.getRange(destino,1,escreve.length,1).setNumberFormat('@');
        hist.getRange(destino,1,escreve.length,5).setValues(escreve);
      }
      celula.setNote(JSON.stringify({campos:atual}));
    }
    SpreadsheetApp.flush();
  } finally {
    trava.releaseLock();
  }
}

// Executar no editor antes da cópia final; aguarda um envio em andamento terminar.
function pausarProtocolos() {
  protoConfig_();
  const trava = LockService.getScriptLock();
  trava.waitLock(120000);
  try { PropertiesService.getScriptProperties().setProperty('VISAT_PAUSADO','1'); }
  finally { trava.releaseLock(); }
}

function retomarProtocolos() {
  protoConfig_();
  PropertiesService.getScriptProperties().deleteProperty('VISAT_PAUSADO');
}

// Executar no editor, com o recebimento pausado, antes da cópia final.
function conferirEntregasParaMigracao() {
  const aba = protoAbrir_(protoConfig_()).controle;
  const total = aba.getLastRow()-1;
  if (total <= 0) return;
  const hashes = aba.getRange(2,7,total,1);
  const notas = hashes.getNotes();
  const valores = hashes.getDisplayValues();
  for (let i=0; i<total; i++) {
    if (!valores[i][0]) continue;
    const estado = JSON.parse(notas[i][0] || '{}');
    if (!estado.visat || !estado.visat.enviado || !estado.recibo || !estado.recibo.enviado) {
      throw Error('Conferir a entrega da linha '+(i+2)+' antes da migração.');
    }
  }
}

// Executar pelo editor da conta definitiva após a homologação.
function registrarMigracaoProtocolos() {
  const config = protoConfig_();
  const historico = protoAbrir_(config).historico;
  if (config.dono !== 'saudetrab.sms.pmf@floripa.sc.gov.br') throw Error('Conta definitiva necessária.');
  const marca = 'Migração de conta';
  const dados = historico.getDataRange().getDisplayValues();
  if (!dados.some(r => r[1] === marca && r[3] === config.dono)) {
    historico.appendRow(['',marca,'saudetrab.sms.pmf@gmail.com',config.dono,new Date()]);
  }
}
