// Executa o Apps Script com planilha, relógio, Gmail e trava fictícios em memória.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const dono = 'visat@example.org', destino = 'equipe@example.org', autor = 'teste@example.org';
const notas = new Map(), props = new Map(), rascunhos = new Map(), enviados = [];
let ocupado = false, interceptar, falhaNoRecibo = false, sequenciaRascunho = 0;
const relogio = new Date('2026-12-04T13:00:00-03:00');
function dataExibida(valor) {
  if (!(valor instanceof Date)) return String(valor ?? '');
  return valor.toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'}).replace(',','');
}
class Aba {
  constructor(nome, cabecalho) { this.nome = nome; this.valores = [cabecalho]; }
  getName() { return this.nome; }
  getLastRow() { return this.valores.length; }
  getMaxRows() { return 1000; }
  getRange(l,c,h=1,w=1) {
    const aba=this;
    const id=this.nome+'/'+l+'/'+c;
    const linha = () => this.valores[l-1] || (this.valores[l-1]=[]);
    return {
      getSheet:()=>aba, getRow:()=>l, getColumn:()=>c, getLastColumn:()=>c+w-1, getLastRow:()=>l+h-1,
      getNumRows:()=>h,getNumColumns:()=>w,getNote:()=>notas.get(id),
      getNotes:()=>Array.from({length:h},(_,i)=>[notas.get(aba.nome+'/'+(l+i)+'/'+c)||'']),
      setNumberFormat:f=>assert.equal(f,'@'), setNote:v=>notas.set(id,v),getValue:()=>linha()[c-1],getDisplayValue:()=>dataExibida(linha()[c-1]),
      setValue:v=>{ linha()[c-1]=v; },
      getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>this.valores[l-1+i]?.[c-1+j])),
      getDisplayValues(){return this.getValues().map(r=>r.map(dataExibida));},
      setValues:rows=>rows.forEach((r,i)=>{ const a=this.valores[l-1+i] || (this.valores[l-1+i]=[]); r.forEach((v,j)=>a[c-1+j]=v); }),
      createTextFinder:texto=>({matchEntireCell(){return this;},findNext:()=>{
        const i=this.valores.findIndex((r,j)=>j>=l-1 && j<l-1+h && r[c-1]===texto);
        return i<0?null:this.getRange(i+1,c);
      }})
    };
  }
}
const planilha = {getId:()=> 'teste-id', getSheetByName:nome=>nome==='Protocolos'?controle:historico};
const ambiente = {
  Date: class extends Date { constructor(...args){super(...(args.length?args:[relogio.getTime()]));}},
  SpreadsheetApp:{openById:()=>planilha,flush(){}},
  Session:{getEffectiveUser:()=>({getEmail:()=>dono})},
  PropertiesService:{getScriptProperties:()=>({
    getProperties:()=>({CONTA_RESPONSAVEL:dono,EMAIL_VISAT_DESTINO:destino,ID_PLANILHA:'teste-id'}),
    getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)
  })},
  LockService:{getScriptLock:()=>({
    tryLock(){if(ocupado)return false;ocupado=true;if(interceptar){const f=interceptar;interceptar=null;f();}return true;},
    waitLock(){assert.equal(ocupado,false);ocupado=true;},releaseLock(){ocupado=false;}
  })},
  Utilities:{
    DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(alg,bytes)=>Array.from(crypto.createHash(alg).update(Buffer.from(bytes)).digest()),
    base64Decode:v=>Array.from(Buffer.from(v,'base64')),newBlob:(bytes,tipo,nome)=>({bytes,tipo,nome}),
    formatDate:(d,z,formato)=>formato==='yyyy-MM-dd'?d.toISOString().slice(0,10):formato==='yyyy'?String(d.getUTCFullYear()):formato==='HH:mm'?'13:00':'02/12/'+d.getUTCFullYear()
  },
  ContentService:{MimeType:{JSON:'json'},createTextOutput:json=>({setMimeType:()=>JSON.parse(json)})},
  GmailApp:{
    createDraft(para,assunto,corpo,opts){
      const id=String(++sequenciaRascunho);
      const msg={para,assunto,corpo,html:opts.htmlBody,anexos:opts.attachments || [],getTo:()=>para,getFrom:()=>dono,
        getSubject:()=>assunto,getCc:()=>'',getBcc:()=>'',getAttachments(){return this.anexos;},isDraft:()=>rascunhos.has(id)};
      const draft={getMessage:()=>msg,getId:()=>id,send(){assert.ok(rascunhos.delete(id));enviados.push(msg);
        if(falhaNoRecibo && para===autor){falhaNoRecibo=false;throw Error('Interrupção após aceite');}
      }};
      rascunhos.set(id,draft);
      return draft;
    },
    getDraft:id=>rascunhos.get(id),search:()=>[{getMessages:()=>enviados}]
  }
};
const ctx=vm.createContext(ambiente);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../docs/protocolo-apps-script.gs'),'utf8'), ctx);
const controle=new Aba('Protocolos',vm.runInContext('PROTO_CAMPOS',ctx));
const historico=new Aba('Histórico',vm.runInContext('PROTO_AUDITORIA',ctx));
const notificar=(tipo='Acidente de trabalho')=>({
  acao:'enviarProtocolo',dataNotificacao:'2026-12-03',ibgeResidencia:'420540',residenciaExterior:false,tipo,unidade:'Unidade [TESTE]',cnes:'0123456',email:autor,confirmacaoEmail:autor,
  pdf:Buffer.from('%PDF-1.7\n [TESTE] Conteúdo fictício reservado '+tipo+'\n%%EOF').toString('base64')
});
const enviar=d=>ctx.doPostProtocolo({postData:{contents:JSON.stringify(d)}});
const a=notificar(), b=notificar('Acidente de trabalho com exposição a material biológico'), c=notificar('LER/DORT');
// O operador limpou os valores de uma linha antiga, preservando as notas.
notas.set('Protocolos/2/7', JSON.stringify({visat:{enviado:true}, recibo:{enviado:true}}));
notas.set('Protocolos/2/1', JSON.stringify({campos:['Encerrada']}));
b.dataNotificacao='2026-12-04';
b.ibgeResidencia='421660';
c.residenciaExterior=true;
c.ibgeResidencia='000000';
let concorrente;
interceptar=()=>{concorrente=enviar(b);};
const primeiro=enviar(a);
assert.equal(primeiro.ok,true);
assert.equal(concorrente.ok,false);
assert.equal(enviados.length,2);
assert.equal(notas.get('Protocolos/2/1'),'');
assert.equal(JSON.parse(notas.get('Protocolos/2/7')).protocolo,primeiro.protocolo);
assert.equal(JSON.parse(notas.get('Protocolos/2/7')).hash,controle.valores[1][6]);
const segundo=enviar(b);
falhaNoRecibo=true;
assert.equal(enviar(c).ok,false);
const terceiro=enviar(c);
const respostas=[primeiro,segundo,terceiro];
assert.ok(respostas.every(r=>r.ok));
assert.deepEqual(respostas.map(r=>r.protocolo),['0312202642054001','0412202642166002','0312202600000003']);
notas.set('Protocolos/2/7', JSON.stringify({visat:{enviado:true}, recibo:{enviado:true}}));
assert.equal(enviar(a).protocolo,primeiro.protocolo);
assert.equal(enviados.length,6);
const pesquisar=ambiente.GmailApp.search;
ambiente.GmailApp.search=()=>[];
notas.set('Protocolos/2/7', JSON.stringify({visat:{enviado:true}, recibo:{enviado:true}}));
assert.equal(enviar(a).ok,false);
assert.equal(enviados.length,6);
ambiente.GmailApp.search=pesquisar;
assert.equal(enviar({...a,email:'outra@example.org',confirmacaoEmail:'outra@example.org'}).ok,false);
assert.equal(enviar({...a,confirmacaoEmail:'outra@example.org'}).ok,false);
assert.equal(enviar({...a,tipo:'Outra ficha livre'}).ok,false);
assert.equal(ctx.conferirProtocolo('3102202642054001'),false);
assert.equal(ctx.conferirProtocolo('VISAT-2026-000001-3'),true);
assert.equal(ctx.conferirProtocolo('VISAT-2026-000001-5'),false);
assert.equal(enviar({...a,ibgeResidencia:'421660'}).ok,false);
assert.equal(enviar({...a,ibgeResidencia:'000000'}).ok,false);
assert.equal(enviar({...a,residenciaExterior:true}).ok,false);
assert.equal(enviar({...a,dataNotificacao:'2026-02-30'}).ok,false);
assert.equal(ctx.conferirProtocolo('VISAT-2026-000000-0'),false);
assert.equal(controle.valores.length,4);
assert.equal(enviados.length,6);
for(const [i,obj] of [a,b,c].entries()){
  const institucional=enviados[i*2],recibo=enviados[i*2+1];
  assert.equal(institucional.para,destino);
  assert.equal(institucional.assunto,'[Notificação] '+respostas[i].protocolo+' – '+obj.tipo);
  assert.equal(institucional.anexos.length,1);
  assert.ok(institucional.html.includes('<a href="https://docs.google.com/spreadsheets/d/teste-id/edit">Controle de protocolos de notificação</a>'));
  assert.ok(institucional.html.includes('E-mail informado para comprovante e n.º do protocolo'));
  assert.equal(recibo.html,undefined);
  assert.ok(institucional.corpo.includes(respostas[i].protocolo));
  assert.ok(institucional.corpo.includes(obj.unidade));
  assert.ok(institucional.corpo.includes(obj.email));
  assert.ok(institucional.corpo.includes("https://docs.google.com/spreadsheets/d/teste-id/edit"));
  assert.ok(!recibo.corpo.includes("docs.google.com"));
  assert.equal(recibo.para,autor);
  assert.deepEqual(recibo.anexos,[]);
  assert.ok(!recibo.corpo.includes('Conteúdo fictício reservado'));
  assert.ok(recibo.corpo.includes('Unidade [TESTE]'));
  assert.equal(controle.valores[i+1][6],crypto.createHash('sha256').update(Buffer.from(obj.pdf,'base64')).digest('hex'));
}
assert.ok(!JSON.stringify(controle.valores).includes('Conteúdo fictício reservado'));
const campo=controle.getRange(2,8);
campo.setValue('Em análise');
ctx.aoEditarControleVisat({source:planilha,range:campo,oldValue:'Recebida',value:'Em análise'});
assert.deepEqual(historico.valores[1].slice(0,4),[primeiro.protocolo,'Situação','Recebida','Em análise']);
relogio.setUTCFullYear(2027);
const outro=enviar({...notificar('Dermatoses ocupacionais'),dataNotificacao:'2027-01-01'});
assert.equal(outro.ok,true);
assert.equal(outro.protocolo,'0101202742054001');
props.set('VISAT_SEQUENCIA_2026','99');
assert.equal(enviar(notificar('Pneumoconioses')).protocolo,'03122026420540100');
// A data da ficha pode ser anterior ao ano do recebimento.
assert.equal(enviar(notificar('Câncer relacionado ao trabalho')).protocolo,'03122026420540101');
props.delete('VISAT_SEQUENCIA_2026');
assert.equal(enviar(notificar('Distúrbio de voz relacionado ao trabalho')).protocolo,'03122026420540102');
assert.equal(ctx.conferirProtocolo(outro.protocolo),true);

// Endereços e anexos fictícios, com entrega apenas no Gmail simulado acima.
for (const email of ['Pessoa.Teste+plantao@gmail.com', 'teste@outlook.com',
                     'Equipe!Teste@unidade.exemplo.gov.br', 'teste@provedor-interno',
                     'notifica@xn--exemplo-2wa.org']) {
  const ficha = {...notificar(), email, confirmacaoEmail:email,
    pdf:Buffer.from('%PDF-1.7\n[TESTE] '+email+'\n%%EOF').toString('base64')};
  assert.equal(enviar(ficha).ok,true);
  const [paraVisat, comprovante] = enviados.slice(-2);
  assert.equal(paraVisat.para,destino);
  assert.equal(comprovante.para,email);
  assert.deepEqual(comprovante.anexos,[]);
}
const quantidade = enviados.length;
for (const email of ['sem-arroba', 'a@-invalido.org', 'a@duplo..org', 'a@teste.org,b@outro.org']) {
  assert.throws(()=>ctx.protoValidar_({...notificar(), email, confirmacaoEmail:email}), /Dados inválidos/);
  assert.equal(enviar({...notificar(), email, confirmacaoEmail:email}).ok,false);
}
assert.equal(enviados.length,quantidade);
console.log('OK — cinco formatos de e-mail para o comprovante, quatro inválidos recusados, destinatário da VISAT conferido.');
console.log('OK — 3 fichas fictícias, série anual, dígito, trava, hash, reenvio após falha, PDF só para a VISAT, comprovante e histórico. Serviços Google simulados.');

// O anexo final, a planilha e o comprovante compartilham o protocolo mesmo após falha no recibo.
const molde = '%PDF-1.7\n%VISAT-PROTOCOLO-V1\n('+' '.repeat(20)+') Tj\nET\n%%EOF';
const numerada = {...notificar(), formatoPdf:'visat-protocolo-v1', pdf:Buffer.from(molde).toString('base64')};
const inicioNumerada = enviados.length;
falhaNoRecibo = true;
assert.equal(enviar(numerada).ok,false);
const entregaNumerada = enviar(numerada);
assert.equal(entregaNumerada.ok,true);
assert.equal(enviar(numerada).protocolo,entregaNumerada.protocolo);
assert.equal(enviados.length,inicioNumerada+2);
const bytesNumerados = Buffer.from(enviados[inicioNumerada].anexos[0].bytes);
assert.equal(bytesNumerados.toString(),molde.replace(' '.repeat(20),entregaNumerada.protocolo.padEnd(20)));
assert.equal(controle.valores.at(-1)[6],crypto.createHash('sha256').update(bytesNumerados).digest('hex'));
assert.equal(enviar({...numerada,pdf:a.pdf}).ok,false);
assert.equal(enviar({...numerada,email:autor+'x',confirmacaoEmail:autor+'x'}).ok,false);
console.log('OK — cabeçalho com o número reservado, hash do anexo numerado e reenvio sem duplicar.');
