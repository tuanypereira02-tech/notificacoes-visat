# Observações da equipe na réplica

Este procedimento atualiza o projeto que atende às observações no Posit Connect. Use a planilha de controle de observações e a conta que administra a implantação atual. O código para copiar está em [observacoes-apps-script.gs](observacoes-apps-script.gs).

## Preparar

1. Abra a implantação atual a partir do projeto de observações em Apps Script. Em **Implantar › Gerenciar implantações**, anote localmente o número da versão em uso e confira o endereço do aplicativo com a constante `API` de `portal/assets/observacoes.js`.
2. Faça uma cópia restrita da planilha de observações e guarde a versão atual do código. Na aba `Observacoes`, preserve os identificadores, as linhas excluídas, as chaves já gravadas, a situação e a posição de cada registro. A preparação lê esses dados e atribui os números na ordem em que a lista pública atual os exibe.
3. Em **Configurações do projeto › Propriedades do script**, cadastre **ID_PLANILHA_OBSERVACOES** com o ID dessa planilha e **CODIGO_EDICAO** com uma frase secreta, longa e exclusiva escolhida pela responsável. O código é usado apenas em requisições de edição ao servidor. A troca do valor invalida o código anterior para a próxima edição.
4. Em **Serviços › +**, adicione **Google Sheets API**, identificador `Sheets`. Se o projeto usa um projeto do Google Cloud gerenciado pela equipe, habilite também a API Google Sheets nesse projeto. A gravação por lote atualiza somente os campos necessários, incluindo texto e histórico na mesma operação.
5. No código existente, renomeie a declaração `function doGet(e)` para `function obsAnteriorGet_(e)` e `function doPost(e)` para `function obsAnteriorPost_(e)`, conservando seus argumentos originais. Ajuste também as chamadas internas do código antigo a esses dois nomes, caso existam. Deixe disponíveis as funções auxiliares e os gatilhos existentes. O GET anterior deve continuar retornando o objeto JSON com a lista pública `obs`. A ação anterior `mover` continua responsável pela movimentação dos marcadores.
6. Adicione um arquivo de script chamado **ObservacoesReplica** e cole nele todo o conteúdo de `observacoes-apps-script.gs`. Os únicos pontos de entrada chamados `doGet` e `doPost` serão os desse novo arquivo. Salve e execute **prepararObservacoes** no editor. Autorize o acesso à planilha com a conta responsável.

O preparo acrescenta à direita as colunas `sugestao_de`, `origem_sugestao`, `historico_edicoes` `numero_global` e `situacao_editora`. Pode ser repetido. Os ativos conservam o número que tinham no painel no momento da primeira migração, inclusive os consolidados. A propriedade interna `OBS_ULTIMO_NUMERO` reserva a sequência e protege os endereços futuros. Ao retirar um comentário, use o mecanismo de exclusão lógica da planilha e preserve a linha. Ao importar diretamente novas linhas pela planilha, execute novamente **prepararObservacoes** antes de disponibilizá-las.

## Conferir e publicar no mesmo endereço

1. Durante o preparo e a troca da versão, combine com a equipe um breve intervalo nas inclusões. Após a preparação, confira na planilha que os números dos ativos correspondem aos do painel anterior. O histórico começa com as novas edições. O nome privado registrado como digitador no campo antigo `autor` continua reservado. A atribuição de registros antigos requer uma fonte identificada pela equipe.
2. Use **Implantar › Testar implantações** com a conta autorizada a editar o projeto. Abra o endereço de desenvolvimento e confirme `ok: true`, `versaoObservacoes: 3`, `obs`, os números esperados e a ausência de `autor`, `chaveMovimento` e `chave_movimento_hash` na resposta. Use dados fictícios para os testes em uma cópia antes da implantação na planilha da equipe.
3. Em **Implantar › Gerenciar implantações**, selecione a implantação existente pelo mesmo endereço `/exec`, clique no lápis, escolha **Nova versão** e clique em **Implantar**. Mantenha as opções de acesso e de execução que já permitem à réplica usar a planilha.
4. Confira o mesmo `/exec` e o painel da réplica em uma janela comum e em uma janela privada. Crie uma observação fictícia, altere o texto no mesmo navegador e confira a data e o campo em **Ver histórico**. Na janela privada, a tentativa de editar requer o modo responsável e o código do servidor. Confirme também que as pessoas que já movimentavam os marcadores continuam podendo fazê-lo. Remova o registro de ensaio pelo procedimento habitual da equipe.
5. Se for preciso reverter, edite a mesma implantação em **Gerenciar implantações** e selecione a versão anterior. Guarde as novas colunas e mantenha a planilha restrita à equipe.

As observações transitórias com o prefixo `[Sugestão de: Nome | Origem: …]` são reconhecidas sem regravar as linhas. O servidor aceita a prova aleatória que o navegador guardou quando criou cada observação e confere o resumo SHA-256 armazenado na planilha. Os formatos hexadecimal, Base64 e Base64 para URL são aceitos. Antes de promover a nova versão, valide no navegador de criação a edição de um registro anterior de teste. Se a instalação anterior usava um cálculo personalizado para as chaves, confira essa função no código original e adapte `obsChave_` ao mesmo cálculo antes da promoção. Registros sem prova local permanecem editáveis no modo responsável.

Após oito códigos incorretos na mesma janela, o servidor limita novas tentativas de validação por até dez minutos. A contagem é global e expira sozinha. O histórico público traz apenas o campo alterado e a data da edição. O campo de comentário destina-se a sugestões da equipe sobre as páginas.

[Documentação de implantações do Apps Script](https://developers.google.com/apps-script/concepts/deployments) · [Propriedades do script](https://developers.google.com/apps-script/guides/properties) · [Serviços avançados](https://developers.google.com/apps-script/guides/services/advanced)

## Atualizar a situação

No painel **Observações da equipe**, valide o código em **Modo responsável**. Cada comentário passa a exibir **Editar** e **Atualizar situação**. Quando o comentário pertence a um grupo, a situação é registrada na observação principal. A nova situação fica em `situacao_editora`, e a data da alteração aparece em **Ver histórico**.

Com dados fictícios, teste a alteração autorizada, a rejeição de gravação sem código e a persistência após recarregar o painel.
