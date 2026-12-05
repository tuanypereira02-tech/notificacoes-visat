// Apps Script V8, projeto EXISTENTE da planilha de observações da réplica.
// Conservar as funções originais sob os nomes obsAnteriorGet_ e obsAnteriorPost_.
// Ativar o serviço avançado Google Sheets. Ler observacoes-implantacao.md.
const OBS_COLUNAS = ['sugestao_de', 'origem_sugestao', 'historico_edicoes', 'numero_global', 'situacao_editora'];
const OBS_ORIGENS = [
  'Réplica (digitada pela pessoa)', 'Entregue impressa ou à mão',
  'Documento de mapeamento', 'Reunião', 'Mensagem (WhatsApp ou e-mail)'
];
const OBS_CAMPOS = ['sugestaoDe', 'origem', 'texto'];
const OBS_SITUACOES = ['revisao', 'deferido', 'parcial', 'ajuste', 'feito', 'aprovado', 'verificado', 'pendente'];
const OBS_VERSAO = 3;
const OBS_PREFIXO = /^\[Sugestão de: ([^\]|\n]+) \| Origem: ([^\]|\n]+)\]\s*/u;

function obsSaida_(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}
function obsErro_(mensagem) {
  const erro = new Error(mensagem);
  erro.publicoObs = true;
  throw erro;
}
function obsComTrava_(acao) {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(15000)) obsErro_('Há outra atualização em andamento. Tente novamente.');
  try { return acao(); } finally { trava.releaseLock(); }
}
function obsAba_() {
  const id = PropertiesService.getScriptProperties().getProperty('ID_PLANILHA_OBSERVACOES');
  if (!id) obsErro_('A planilha de observações ainda não foi configurada.');
  const aba = SpreadsheetApp.openById(id).getSheetByName('Observacoes');
  if (!aba) obsErro_('A aba Observacoes não foi localizada.');
  return aba;
}
function obsTabela_(aba, instalando) {
  const dados = aba.getDataRange().getValues();
  const campos = dados.shift().map(v => String(v).trim().toLowerCase());
  const camposObrigatorios = ['id', 'pagina', 'titulo', 'xr', 'y', 'texto', 'criado', 'editado', 'excluido', 'chave_movimento_hash'];
  for (const nome of camposObrigatorios.concat(instalando ? [] : OBS_COLUNAS)) {
    if (campos.indexOf(nome) < 0 || campos.indexOf(nome) !== campos.lastIndexOf(nome))
      obsErro_('Verifique o cabeçalho da aba Observacoes e execute prepararObservacoes.');
  }
  const indice = new Map();
  dados.forEach((valores, i) => {
    const id = String(valores[campos.indexOf('id')]);
    if (!id) return;
    if (indice.has(id)) obsErro_('Há identificadores repetidos na planilha. Confira as linhas antes de prosseguir.');
    const obj = Object.fromEntries(campos.map((campo, c) => [campo, valores[c]]));
    indice.set(id, { obj: obj, linha: i + 2 });
  });
  return { campos: campos, indice: indice };
}
function obsLegadas_() {
  const r = JSON.parse(obsAnteriorGet_({parameter:{}, parameters:{}}).getContent());
  if (!r.ok || !Array.isArray(r.obs)) obsErro_('Não foi possível ler a lista atual de observações.');
  return r.obs;
}
// Grava as células indicadas em uma operação atômica, sem interpretar texto como fórmula.
function obsGravar_(aba, campos, alteracoes) {
  if (!alteracoes.length) return;
  const requests = [];
  for (const {linha, valores} of alteracoes) {
    for (const [campo, valor] of Object.entries(valores)) {
      const coluna = campos.indexOf(campo);
      if (coluna < 0) throw new Error('Cabeçalho ausente');
      requests.push({updateCells:{
        start:{sheetId:aba.getSheetId(), rowIndex:linha - 1, columnIndex:coluna},
        rows:[{values:[{userEnteredValue: typeof valor === 'number' ? {numberValue:valor} : {stringValue:String(valor)}}]}],
        fields:'userEnteredValue'
      }});
    }
  }
  const ultima = Math.max(...alteracoes.map(item => item.linha));
  if (ultima > aba.getMaxRows()) requests.unshift({appendDimension:{
    sheetId:aba.getSheetId(), dimension:'ROWS', length:ultima - aba.getMaxRows()
  }});
  Sheets.Spreadsheets.batchUpdate({requests:requests}, aba.getParent().getId());
}
function prepararObservacoes() {
  obsComTrava_(() => {
    const aba = obsAba_();
    let tabela = obsTabela_(aba, true);
    const antigos = obsLegadas_();
    const faltam = OBS_COLUNAS.filter(c => !tabela.campos.includes(c));
    if (faltam.length) {
      const ultimo = tabela.campos.length;
      const extra = ultimo + faltam.length - aba.getMaxColumns();
      if (extra > 0) aba.insertColumnsAfter(aba.getMaxColumns(), extra);
      aba.getRange(1, ultimo + 1, 1, faltam.length).setValues([faltam]);
      SpreadsheetApp.flush();
      tabela = obsTabela_(aba);
    }
    const props = PropertiesService.getScriptProperties();
    let maior = Number(props.getProperty('OBS_ULTIMO_NUMERO') || 0);
    const ocupados = new Set();
    for (const {obj} of tabela.indice.values()) {
      const n = Number(obj.numero_global || 0);
      if (n && (!Number.isSafeInteger(n) || n < 1 || ocupados.has(n))) obsErro_('Confira a coluna numero_global.');
      if (n) { ocupados.add(n); maior = Math.max(maior, n); }
    }
    const alteracoes = [];
    antigos.forEach(o => {
      const registro = tabela.indice.get(String(o.id));
      if (!registro) obsErro_('O /exec anterior e a aba Observacoes não apontam para a mesma lista.');
      if (!registro.obj.numero_global) alteracoes.push({linha:registro.linha, valores:{numero_global:++maior}});
    });
    obsGravar_(aba, tabela.campos, alteracoes);
    props.setProperty('OBS_ULTIMO_NUMERO', String(maior));
  });
}
function obsOrigem_(valor) {
  const fonte = String(valor || '').trim();
  if (fonte === 'Réplica') return OBS_ORIGENS[0];
  if (['Entregue impressa', 'Entregue impressa/à mão'].includes(fonte)) return OBS_ORIGENS[1];
  return OBS_ORIGENS.includes(fonte) ? fonte : '';
}
function obsMetadados_(registro) {
  const texto = String(registro.texto || '');
  const prefixo = texto.match(OBS_PREFIXO);
  return {
    sugestaoDe: String(registro.sugestao_de || (prefixo && prefixo[1]) || ''),
    origem: obsOrigem_(registro.origem_sugestao || (prefixo && prefixo[2])),
    texto: prefixo ? texto.slice(prefixo[0].length) : texto
  };
}
function obsHistorico_(valor) {
  if (!valor) return [];
  const itens = JSON.parse(String(valor));
  if (!Array.isArray(itens)) throw new Error('Histórico inválido');
  return itens.filter(e => e && (e.campo === 'situacao' || OBS_CAMPOS.includes(e.campo)) && typeof e.data === 'string')
    .map(e => ({campo:e.campo, data:e.data}));
}
function obsData_(valor) {
  if (!valor) return '';
  const ms = new Date(valor).getTime();
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}
function obsPublicas_() {
  const t = obsTabela_(obsAba_());
  return obsLegadas_().map(o => {
    const registro = t.indice.get(String(o.id));
    if (!registro || !registro.obj.numero_global) obsErro_('Execute prepararObservacoes para atribuir a numeração.');
    const r = registro.obj;
    const meta = obsMetadados_(r);
    // Somente campos expressamente públicos. "autor" é um campo privado do sistema anterior.
    return {id:String(o.id), pagina:o.pagina, titulo:o.titulo, xr:Number(o.xr), y:Number(o.y),
      texto:String(r.texto || ''), situacao:o.situacao || '',
      situacaoEditora:OBS_SITUACOES.includes(r.situacao_editora) ? r.situacao_editora : '', posicaoManual:!!o.posicaoManual,
      criado:obsData_(r.criado), editado:obsData_(r.editado), numero:Number(r.numero_global),
      sugestaoDe:meta.sugestaoDe, origem:meta.origem, historico:obsHistorico_(r.historico_edicoes)};
  }).sort((a,b) => a.numero - b.numero);
}
function obsChave_(chave) {
  if (typeof chave !== 'string' || !/^[\da-f]{64}$/i.test(chave)) return [];
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, chave, Utilities.Charset.UTF_8);
  const hex = bytes.map(v => ('0' + ((v + 256) % 256).toString(16)).slice(-2)).join('');
  const b64 = Utilities.base64Encode(bytes), web = Utilities.base64EncodeWebSafe(bytes);
  return [hex, b64, web, b64.replace(/=+$/,''), web.replace(/=+$/,'')];
}
function obsIgual_(a,b) {
  let dif = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return dif === 0;
}
function obsPossuiChave_(registro, chave) {
  const gravada = String(registro.chave_movimento_hash || '');
  return !!gravada && obsChave_(chave).some(hash => obsIgual_(hash, gravada));
}
// Chamar dentro da trava. O limite é do projeto; nenhum endereço IP ou identificador pessoal é armazenado.
function obsResponsavel_(codigo) {
  const props = PropertiesService.getScriptProperties();
  const esperado = props.getProperty('CODIGO_EDICAO');
  if (!esperado) obsErro_('Modo responsável indisponível. Confira a configuração do servidor.');
  const janela = 10 * 60 * 1000;
  let tentativas = JSON.parse(props.getProperty('OBS_TENTATIVAS') || '{}');
  if (!(tentativas.ate > Date.now())) tentativas = {n:0, ate:Date.now() + janela};
  if (tentativas.n >= 8) obsErro_('Aguarde o término do intervalo de dez minutos para tentar novamente.');
  if (typeof codigo !== 'string' || codigo.length > 256 || !obsIgual_(esperado,codigo)) {
    tentativas.n++;
    props.setProperty('OBS_TENTATIVAS', JSON.stringify(tentativas));
    obsErro_('O código de edição não foi aceito.');
  }
  props.deleteProperty('OBS_TENTATIVAS');
}
function obsEntrada_(d) {
  const r = obsMetadados_({texto:d.texto, sugestao_de:d.sugestaoDe, origem_sugestao:d.origem});
  r.sugestaoDe = r.sugestaoDe.trim().replace(/\s+/gu, ' ');
  // Nomes compostos, partículas, hífen e apóstrofo. Não aceitar números, endereço eletrônico ou telefone.
  if (r.sugestaoDe.length > 100 || !/^[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*(?: [\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*)+$/u.test(r.sugestaoDe))
    obsErro_('Informe o nome e o sobrenome de quem sugeriu.');
  if (!r.origem) obsErro_('Selecione a origem da sugestão.');
  r.texto = r.texto.trim();
  if (!r.texto || r.texto.length > 5000) obsErro_('Informe uma observação de até 5.000 caracteres.');
  return r;
}
function obsSalvar_(d) {
  const aba = obsAba_(), t = obsTabela_(aba), existe = t.indice.get(d.id);
  const dados = obsEntrada_(d);
  const agora = new Date().toISOString();
  const prefixo = '[Sugestão de: ' + dados.sugestaoDe + ' | Origem: ' + dados.origem + ']\n';
  const valores = {sugestao_de:dados.sugestaoDe, origem_sugestao:dados.origem, texto:prefixo + dados.texto};
  if (d.acao === 'criar') {
    if (existe) {
      if (existe.obj.pagina !== d.pagina || !obsPossuiChave_(existe.obj,d.chaveMovimento)) obsErro_('Identificador já utilizado.');
      return;
    }
    if (!/^\d{13}-[a-z\d-]{3,64}$/i.test(d.id) ||
        !/^(?:[a-z\d_-]+\/)*[a-z\d_-]+\.html$/i.test(d.pagina || '') ||
        !Number.isFinite(d.xr) || d.xr < 0 || d.xr > 1 || !Number.isFinite(d.y) || d.y < 0 || d.y > 100000)
      obsErro_('A página ou a posição informada é inválida.');
    const hashes = obsChave_(d.chaveMovimento);
    if (!hashes.length) obsErro_('Não foi possível validar a chave deste navegador.');
    const props = PropertiesService.getScriptProperties();
    let maior = Number(props.getProperty('OBS_ULTIMO_NUMERO') || 0);
    for (const {obj} of t.indice.values()) maior = Math.max(maior,Number(obj.numero_global || 0));
    Object.assign(valores, {id:d.id, pagina:d.pagina, titulo:String(d.titulo || '').slice(0,180),
      xr:d.xr, y:d.y, criado:agora, chave_movimento_hash:hashes[0], numero_global:maior + 1});
    obsGravar_(aba, t.campos, [{linha:aba.getLastRow()+1, valores:valores}]);
    props.setProperty('OBS_ULTIMO_NUMERO', String(maior + 1));
    return;
  }
  if (!existe || existe.obj.pagina !== d.pagina || !obsLegadas_().some(o => o.id === d.id)) obsErro_('Observação indisponível.');
  if (!obsPossuiChave_(existe.obj,d.chaveMovimento)) obsResponsavel_(d.codigoEdicao);
  if (typeof d.esperadoEditado === 'string' && d.esperadoEditado !== obsData_(existe.obj.editado))
    obsErro_('A observação mudou durante a edição. Reabra o cartão para conferir.');
  const anteriores = obsMetadados_(existe.obj);
  const mudancas = OBS_CAMPOS.filter(c => anteriores[c] !== dados[c]);
  if (!mudancas.length) return;
  valores.editado = agora;
  const h = obsHistorico_(existe.obj.historico_edicoes);
  mudancas.forEach(c => h.push({campo:c, data:agora}));
  valores.historico_edicoes = JSON.stringify(h);
  if (valores.historico_edicoes.length > 49000) obsErro_('O histórico atingiu o limite desta célula. A responsável deve arquivá-lo antes de continuar.');
  obsGravar_(aba, t.campos, [{linha:existe.linha, valores:valores}]);
}
function obsSalvarSituacao_(d) {
  obsResponsavel_(d.codigoEdicao);
  if (!OBS_SITUACOES.includes(d.situacao)) obsErro_('Selecione uma situação válida.');
  const aba = obsAba_(), tabela = obsTabela_(aba), registro = tabela.indice.get(d.id);
  if (!registro || registro.obj.pagina !== d.pagina ||
      !obsLegadas_().some(o => String(o.id) === d.id)) obsErro_('Observação indisponível.');
  const r = registro.obj;
  if (r.situacao_editora === d.situacao) return;
  if (d.esperadoEditado !== obsData_(r.editado))
    obsErro_('A observação mudou durante a edição. Reabra o cartão para conferir.');
  const agora = new Date().toISOString();
  const historico = obsHistorico_(r.historico_edicoes);
  historico.push({campo:'situacao', data:agora});
  const historicoEditado = JSON.stringify(historico);
  if (historicoEditado.length > 49000) obsErro_('O histórico atingiu o limite desta célula.');
  obsGravar_(aba, tabela.campos, [{linha:registro.linha,
    valores:{situacao_editora:d.situacao, editado:agora, historico_edicoes:historicoEditado}}]);
}
function doGet() {
  try { return obsSaida_({ok:true, versaoObservacoes:OBS_VERSAO, obs:obsPublicas_()}); }
  catch (e) { return obsSaida_({ok:false, erro:e.publicoObs ? e.message : 'Falha na leitura das observações.'}); }
}
function doPost(e) {
  try {
    const corpo = e.postData && e.postData.contents;
    if (!corpo || corpo.length > 60000) obsErro_('Solicitação inválida.');
    const d = JSON.parse(corpo);
    if (d.acao === 'validarResponsavel') {
      obsComTrava_(() => obsResponsavel_(d.codigoEdicao));
      return obsSaida_({ok:true, autorizado:true, versaoObservacoes:OBS_VERSAO});
    }
    if (d.acao === 'mover') {
      // A implantação anterior conserva a regra de movimento da equipe. Nenhuma outra ação é delegada.
      const seguro = {acao:'mover', id:d.id, pagina:d.pagina, xr:d.xr, y:d.y, chaveMovimento:d.chaveMovimento};
      const resposta = JSON.parse(obsAnteriorPost_({postData:{contents:JSON.stringify(seguro)}}).getContent());
      if (!resposta.ok) obsErro_('Não foi possível confirmar a posição do marcador.');
    } else if (d.acao === 'minhas') {
      if (!Array.isArray(d.provas) || d.provas.length > 200) obsErro_('Solicitação inválida.');
      const t = obsTabela_(obsAba_()), permitidos = new Set();
      for (const p of d.provas) {
        const r = t.indice.get(p.id);
        if (r && obsPossuiChave_(r.obj,p.chaveMovimento)) permitidos.add(p.id);
      }
      return obsSaida_({ok:true, versaoObservacoes:OBS_VERSAO, obs:obsPublicas_().filter(o => permitidos.has(o.id))});
    } else if (d.acao === 'atualizarSituacao') {
      obsComTrava_(() => obsSalvarSituacao_(d));
    } else if (d.acao === 'criar' || d.acao === 'editar') {
      obsComTrava_(() => obsSalvar_(d));
    } else { obsErro_('Ação indisponível.'); }
    return obsSaida_({ok:true, versaoObservacoes:OBS_VERSAO, obs:obsPublicas_()});
  } catch (err) {
    return obsSaida_({ok:false, erro:err.publicoObs ? err.message : 'Falha no servidor das observações.'});
  }
}
