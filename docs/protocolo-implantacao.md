# Recebimento de fichas com protocolo na réplica VISAT

## Configurar a conta e a planilha

1. Entre na conta provisória **saudetrab.sms.pmf@gmail.com**. Localize a planilha de protocolos. Se ainda precisar criá-la, crie uma planilha Google exclusiva para esse fim. Copie o identificador situado entre `/d/` e `/edit` no endereço.
2. No Drive, em **Compartilhar**, escolha **Acesso geral → Restrito**. Acrescente como editores apenas as contas da equipe responsáveis por situações. As demais contas autorizadas podem ser leitoras. Na engrenagem, desative a possibilidade de os editores alterarem permissões e compartilharem. Em **Quem pode fazer download, copiar e imprimir**, desmarque leitores e comentadores. Confira as permissões herdadas da pasta. Valide o acesso com uma conta de leitura. [Ajuda do Google Drive](https://support.google.com/drive/answer/2494893)
3. Na conta provisória, abra o projeto Apps Script de **envio de fichas** em **Meus projetos**. Confira o proprietário e o identificador de implantação contra o endereço de envio atual. O projeto de observações é independente. Se for necessário criar o projeto de envio, crie um projeto autônomo em **script.google.com → Novo projeto**, com edição restrita à responsável. Em projeto vinculado a uma planilha, quem tem acesso de edição à planilha também pode editar o código. Use um projeto autônomo se a equipe de atualização da situação precisar ter acesso somente à planilha.
4. Em **Configurações do projeto → Propriedades do script**, cadastre os três valores abaixo. Confira o destino diretamente na configuração do serviço que hoje envia as fichas. A interface do portal exibe `saudetrab.sms.pmf@gmail.com` como destino atual. O endereço institucional informado no comprovante é um contato da VISAT. [Configuração de propriedades](https://developers.google.com/apps-script/guides/properties)

| Propriedade | Valor |
|---|---|
| `CONTA_RESPONSAVEL` | `saudetrab.sms.pmf@gmail.com` |
| `EMAIL_VISAT_DESTINO` | O destinatário efetivamente configurado no serviço atual |
| `ID_PLANILHA` | Identificador da planilha restrita de protocolos |

## Instalar o código

1. No editor, adicione um arquivo chamado **Protocolos.gs** e cole nele todo o conteúdo de [protocolo-apps-script.gs](protocolo-apps-script.gs).
2. Se já existir um `doPost(e)` que envia as fichas atuais, renomeie **somente a declaração** para `doPostFichaAtual(e)`. Preserve todas as instruções da função. Cole o despachante abaixo. Ele encaminha os pedidos com a ação `enviarProtocolo` ao novo módulo. Os pedidos feitos pela página oficial continuam chegando à função de envio atual.

```js
function doPost(e) {
  let acao = '';
  try { acao = JSON.parse(e.postData.contents).acao; } catch (erro) {}
  if (acao === 'enviarProtocolo') return doPostProtocolo(e);
  return doPostFichaAtual(e);
}
```

3. Em um projeto novo, exclusivo para protocolos, use esta única função de entrada.

```js
function doPost(e) {
  return doPostProtocolo(e);
}
```

4. No editor, selecione **configurarProtocolos → Executar** e autorize com a conta provisória. O módulo usa Gmail para criar e enviar duas mensagens distintas, Planilhas Google para o controle e um acionador instalável **Ao editar** para o histórico. Em **Acionadores**, confirme uma entrada para `aoEditarControleVisat` vinculada à planilha certa.
5. Na planilha, confira as abas **Protocolos** e **Histórico**, o menu de situações e a proteção das colunas A–G e do Histórico. Apenas a conta proprietária que executa o script mantém permissão sobre essas células. Ela deve reservar essa permissão para manutenção do serviço. Os editores trabalham nas colunas H–L. Use as observações internas para acompanhamento administrativo do protocolo. Dados de identificação do paciente, diagnóstico e conteúdo da ficha pertencem exclusivamente ao PDF institucional. As notas técnicas da coluna G registram o estado das duas mensagens. As da coluna A servem à conferência de edições múltiplas.
6. Se o projeto já atender o endereço de produção, abra **Implantar → Gerenciar implantações → Editar (lápis) → Versão → Nova versão → Implantar**. Confira que o identificador e o endereço **/exec** continuam iguais. No projeto exclusivo novo, use **Implantar → Nova implantação → Aplicativo da Web**. Execute como proprietária e selecione o público que permite aos notificadores usar a réplica sem autenticação Google, conforme a política da conta. A planilha e o projeto permanecem restritos. Apenas o aplicativo recebe as requisições de envio. [Implantações do Apps Script](https://developers.google.com/apps-script/concepts/deployments)
7. Depois de habilitada a implantação, configure o valor **exec** na linha 2 de **site-visat/data/protocolo-replica.json** no branch **previa**. Cole o URL que termina em `/exec`. Para implantação existente, cole o mesmo endereço conferido no passo anterior. Execute `python3 ferramentas/preparar-replica.py` antes das verificações e da publicação dessa configuração. O endereço em `site-visat/js/envio-ficha.js` pertence ao fluxo oficial legado.
8. Na réplica, use dados fictícios, a unidade identificada com **[TESTE]** e o endereço do notificador fornecido pela responsável. Confira recebimento e anexos nas duas caixas e altere uma situação para conferir o Histórico. No portal em `?modo=oficial`, confira os controles do fluxo vigente sem enviar ficha.

## Controle do envio

O notificador informa duas vezes o e-mail em que deseja receber o comprovante. Pode usar endereço pessoal ou institucional de qualquer domínio. O e-mail escolhido para os ensaios serve apenas para conferir o recebimento dos testes.

O módulo calcula o SHA-256 dos bytes recebidos, reserva um protocolo sob trava do projeto e associa o hash a uma única linha. O número reúne a data de notificação da ficha (DDMMAAAA), os seis algarismos do município de residência (000000 para exterior) e uma sequência comum a todas as fichas daquele ano de notificação. O sufixo começa em 01 e cresce para 100 após 99. Exemplo: `0312202642054001`. As colunas de protocolo usam texto para preservar todos os dígitos. Os protocolos do formato antigo continuam válidos para reenvio e histórico.

O PDF segue para o destino fixado na configuração. O comprovante segue separadamente, em texto simples. Uma resposta de sucesso registra o aceite dos dois envios pelo Gmail. A conferência das caixas de entrada confirma a entrega. A planilha conserva o hash e os campos administrativos. O documento fica com o e-mail institucional. Durante um envio interrompido, pode permanecer temporariamente nos rascunhos da conta responsável.

Se a tela informar que o envio aguarda confirmação, mantenha-a aberta e repita a operação. Para o mesmo PDF e metadados, o script reutiliza o número e retoma a etapa pendente. A etapa usa o mesmo identificador de rascunho do Gmail. Se o Gmail já consumiu o rascunho, a confirmação usa o protocolo, o destinatário e o assunto em **Enviados**. Se a confirmação ficar inconclusiva, a responsável deve conferir as mensagens correspondentes antes de intervir. Preserve as linhas de protocolo, as notas técnicas e os rascunhos de envios pendentes. [Comportamento dos rascunhos do Gmail](https://developers.google.com/workspace/gmail/api/guides/drafts)

Use uma linha por protocolo e registre a evolução em **Situação**. Quando houver correção, preserve o registro original. O Histórico acompanha edições de célula e compara as colagens em bloco com os campos já registrados. Para reconstruir a sequência de intervenções de pessoas diferentes sobre os mesmos campos, prefira edições de uma célula por vez. O Google disponibiliza o valor anterior no evento unitário. [Eventos de edição](https://developers.google.com/apps-script/guides/triggers/events)

Antes da ativação no oficial, restringir o acesso geral da pasta SITE VISAT OFICIAL – Google Sites (Projeto) e da planilha de controle às contas autorizadas da equipe. Durante a homologação, manter o compartilhamento atual. A coluna de e-mail guarda o endereço completo para reenvio do comprovante.
