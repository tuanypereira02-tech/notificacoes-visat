# Atualização conjunta do Portal VISAT

## Homologação e futura transferência institucional

**Decisão da responsável pelo projeto, Tuany Flesch Pereira, em 03/12/2026.** Enquanto o Google Sites estiver em rascunho, a equipe continuará a edição e a implementação de funcionalidades, a homologação das dez fichas e os testes de qualidade com dados fictícios. Isso inclui o envio do PDF à VISAT, a entrega do comprovante ao notificador e o registro na planilha de controle.

Durante essa etapa, será usada a conta histórica da VISAT, **saudetrab.sms.pmf@gmail.com**, com os links públicos existentes e as permissões de edição já concedidas. A desenvolvedora, a equipe, as chefias e as ferramentas de apoio à edição seguirão com os acessos correspondentes às suas atividades. Os arquivos de trabalho, cópias e envios de teste ficam no ambiente de homologação para preservar o e-mail e o Drive da conta institucional atual.

**A transferência será iniciada após a publicação oficial da Portaria da SMS pelo Secretário de Saúde, com o endereço do Google Sites da VISAT (`visat-sms-pmf`), e o aviso de Tuany à equipe do projeto nesta conversa.** A publicação da Portaria ainda não tem data prevista.

Quando esse marco ocorrer, a titularidade ou administração do Google Sites, da hospedagem, do repositório, do Drive e de suas pastas, documentos, planilhas, scripts e serviços de envio passará para **saudetrab.sms.pmf@floripa.sc.gov.br**. Nessa ocasião, a equipe revisará os links de acesso público e as contas com permissão de edição, adequando os acessos à função de cada pessoa. Para migrar o envio de fichas e preservar o histórico e a sequência anual, seguir o [roteiro de migração dos protocolos](protocolo-migracao.md).

## Fonte editável

O repositório tem duas linhas de publicação. A branch `previa` reúne os ajustes em homologação na réplica com as observações da equipe. A branch `main` alimenta os arquivos no GitHub Pages usados nas incorporações do Google Sites. O próprio documento do Sites continua com edição e publicação pelo Google Sites. Compare as duas branches antes de transferir uma alteração.

| Item | Fonte de manutenção | Como conferir |
| --- | --- | --- |
| Páginas e navegação | `portal/conteudo/` e `portal/assets/` na branch de destino | Abrir no modo de réplica e com `?modo=oficial`. |
| Entradas `portal/*.html` | Arquivos de entrada e `portal/assets/entrada-visat.js` | Preservar os caminhos. Dez entradas apontam para o conteúdo e Como notificar encaminha para a consulta. |
| Fichas | `site-visat/` e `ferramentas/preparar-replica.py` | Gerar a cópia em `portal/fichas/` e usar `--check`. A antiga pasta `fichas-revisao-9c06dcf21c/` mantém um redirecionamento. |
| Base regional de empregadores | `site-visat/data/cnpj-floripa/` e seu índice | A automação inclui a base no pacote de publicação. Os nomes das partições têm significado dentro do diretório. |
| Materiais em homologação | [Índice de documentos na branch previa](https://github.com/tuanypereira02-tech/notificacoes-visat/tree/previa/docs/materiais) | O índice distingue guias, fichas SINAN, formulários e minutas. Conferir revisão e número de páginas com a fonte no Drive. |
| Entradas antigas na raiz do repositório | `index.html` e `notificacao.html` | Ambas apontam para o endereço público previsto de Como notificar. Validar o acesso sem sessão quando o Sites for publicado. |

Ao comparar nomes repetidos, registre branch, caminho e destino com seus parâmetros. Para arquivos iguais, confira também o objeto Git. Imagem, fonte, tabela ou CSS idêntico pode estar incluído em mais de um pacote com URLs próprias. O histórico de acessos externos e os favoritos não são enumerados pelo repositório.

Fontes do portal:

- portal/conteudo/: páginas do portal. A mesma página atende ao Sites e à réplica.
- portal/assets/: estilos e navegação compartilhados.
- site-visat/: fonte das fichas já utilizadas no Google Sites.
- portal/fichas/: cópia gerada das fichas para teste; não editar diretamente.

As dez páginas de conteúdo partem da réplica com os ajustes visuais recuperados
do Google Sites. “Como notificar” é uma rota para as fichas. O Início conserva os
cartões, logos e seis blocos de ajustes identificados no HTML publicado do Sites.
Os logos foram extraídos para arquivos separados, sem alteração das imagens.

O pacote contém a interface das observações da equipe em `portal/assets/observacoes.js` e arquivos de apoio. O serviço de observações e a planilha de registros têm manutenção própria. Conferir a implantação correspondente antes de substituir um script no Drive. Ver [implantação das observações](observacoes-implantacao.md).

## Implantação inicial

### GitHub Pages

Preservar a publicação existente do repositório inteiro. Não trocar a raiz do
Pages para portal/, pois site-visat/ e os outros endereços existentes precisam
continuar disponíveis.

Base: https://tuanypereira02-tech.github.io/notificacoes-visat/portal/

### Google Sites

Em cada página existente, a incorporação deve apontar para a URL correspondente,
com o parâmetro modo=oficial. Menu, permissões e publicação do Google Sites
continuam próprios do Sites. Conferir a substituição no rascunho.

| Página | Arquivo depois de portal/ |
| --- | --- |
| Início | conteudo/index.html?modo=oficial |
| Como notificar | Manter a incorporação atual de site-visat/consulta-sites.html e seus parâmetros |
| Acidentes de trabalho | conteudo/acidentes.html?modo=oficial |
| Doenças do trabalho | conteudo/doencas.html?modo=oficial |
| Denúncias | conteudo/denuncias.html?modo=oficial |
| Inspeções | conteudo/inspecoes.html?modo=oficial |
| Legislação | conteudo/legislacao.html?modo=oficial |
| Materiais e cursos | conteudo/materiais.html?modo=oficial |
| Contatos | conteudo/contatos.html?modo=oficial |
| Dados e indicadores | conteudo/dados.html?modo=oficial |
| Conheça a VISAT | conteudo/conheca.html?modo=oficial |

O modo oficial oculta o menu e o aviso da réplica. A pesquisa aponta para as
páginas do Google Sites. O parâmetro é de apresentação, não de controle de acesso.

Conferir altura e rodapé no editor. O conteúdo tem um rodapé com a ponte;
conservar apenas um rodapé no resultado. CSS interno não controla a altura
externa do Google Sites. A navegação na mesma aba depende das permissões do
quadro; quando bloqueada, o link oficial deve oferecer abertura em nova aba.

Após substituir a incorporação por URL e publicar, alterações nos arquivos
hospedados passam a aparecer sem nova publicação do Sites. Mudanças na estrutura
do próprio Sites continuam exigindo publicação.

### Posit Connect Cloud

O [workflow da réplica](../.github/workflows/replica-connect.yml) publica a pasta `portal/` com o pacote R `rsconnect`. O arquivo inicial é `index.html` e o item de testes usa o identificador `01a21622-b3d6-40e8-d434-347e3a615066`. O painel do Posit identifica a origem como rsconnect. A rotina é iniciada no GitHub.

Tanto `previa` quanto `main` podem acionar a publicação no **mesmo item**. As condições de caminho estão no workflow da respectiva branch. A última execução bem-sucedida determina a versão disponível. Antes de publicar a partir da main, conferir as diferenças em `portal/`, nas fichas, nos materiais e nas observações com a equipe. O painel de indicadores tem publicação própria.

Para conferir a versão em teste, compare o [manifesto servido no Posit](https://01a21622-b3d6-40e8-d434-347e3a615066.share.connect.posit.cloud/versao.json) com `portal/versao.json` da branch candidata. Confirme também o conteúdo da página alterada e a conclusão da etapa de publicação em Actions. Uma implantação do Pages e uma implantação da réplica têm resultados independentes.

## Atualização cotidiana

### Identidade visual do rascunho

O conteúdo tem fundo branco. Menu e rodapé usam o azul dos títulos do portal
(`--portal-titulo: #003063`), uma escolha visual do projeto, sem substituir os
arquivos originais da marca da Prefeitura. No Google Sites, aplicar a mesma cor
à navegação nativa pelo editor de tema; o CSS das incorporações não a modifica.

O logo VISAT aparece na abertura, com largura máxima de 270 px em telas largas e
200 px em telas estreitas, mantendo a proporção original. A imagem da Ponte
Hercílio Luz permanece no rodapé, junto aos serviços e links institucionais.
O crédito fica no canto inferior direito do rodapé: em repouso, só o ícone (i)
discreto. Ao passar o mouse ou focar com Tab, aparecem “EQUIPE VISAT” ao lado do
ícone e, abaixo, em texto branco pequeno e sem caixa:
“Construção e validação técnica: Flávia Soares da Cruz; Kenny Del Hoyo; Luana
Camargo Vieira; Mariana Dal Ri; Milena Godinho Sabino; Patrícia Vieira Marques;
Ricardo Camargo Vieira.” e “Concepção e desenvolvimento: Tuany Flesch Pereira.”
Fonte do texto: páginas de portal/conteudo/ e site-visat/consulta-sites.html;
estilo: site-visat/assets/rodape-portal.css (copiado para portal/fichas/).

Denúncias oferece somente **SAÚDE DO TRABALHADOR** para copiar. Os outros assuntos
e a justificativa para mantê-los foram retirados. A pesquisa do portal também
usa os termos de saúde do trabalhador para essa página.

### Preparação e envio

Para homologar ajustes da equipe, trabalhe na branch `previa` atualizada. Execute a preparação e os testes abaixo nessa branch e inclua as fontes e o manifesto atualizado no mesmo commit. Um push que corresponda aos filtros do workflow publica a réplica. Confira o resultado no endereço usado pela equipe.

Para publicar alterações já aprovadas na main, comece com a cópia local limpa:

    git switch main
    git pull --ff-only

Editar portal/conteudo/, portal/assets/ ou site-visat/, conforme o componente.
Para preparar a réplica, conferir os arquivos e enviar:

    bash publicar.sh "Descrição da alteração"

Requisitos: Git, Python 3.10 ou superior e, no Windows, Git Bash. Node executa a
verificação adicional de navegação quando instalado. O script não muda horários,
identidades do Git ou configurações de hospedagem. Datas dos commits continuam
fazendo parte do histórico.

O comando exige main e staging inicialmente vazio, recusa envio quando o remoto
tem mudanças ainda não conciliadas e só prepara arquivos já rastreados. Novos
arquivos exigem adição explícita após conferência.

Para conferir sem enviar:

Depois de editar qualquer arquivo de `portal/`, atualizar o manifesto; alterações
em `site-visat/` também exigem regenerar a cópia das fichas antes. A publicação
do Posit recusa um `portal/versao.json` que não corresponda ao conteúdo:

    python3 ferramentas/preparar-replica.py
    python3 ferramentas/verificar-portal.py --atualizar-versao

Em seguida, executar as verificações:

    python3 ferramentas/preparar-replica.py --check
    python3 ferramentas/verificar-portal.py
    node ferramentas/testar-navegacao.cjs
    python3 ferramentas/testar-replica.py

As implantações são independentes; não há garantia de atualização no mesmo
segundo. Conferir o campo versao em:

- Pages: https://tuanypereira02-tech.github.io/notificacoes-visat/portal/versao.json
- Connect: endereço da réplica seguido de /versao.json.

Valores iguais indicam o mesmo conjunto preparado. Também conferir conclusão
da publicação em cada host e eventual cache do navegador.

## Fichas de teste

O gerador parte de `site-visat/` e prepara a cópia de homologação para dados fictícios. No endereço da réplica, o profissional revisa a ficha na tela e informa duas vezes o e-mail do comprovante. Com o serviço de protocolos configurado, a VISAT recebe o PDF e o notificador recebe o comprovante. Enquanto a configuração estiver pendente, o botão de envio informa essa condição. [Implantação do protocolo](protocolo-implantacao.md)

A ficha oficial segue pelo módulo de envio existente. A ativação do protocolo exige o endereço da réplica, a página de consulta gerada e a opção de ambiente presente nessa cópia.

A cópia contém formulários, PDF e tabelas locais, mas ainda depende de serviços
externos para certas consultas opcionais de CBO, CID, CEP e CNPJ, fontes e
referências. Ver portal/fichas/README.md. Não é totalmente offline.


## Referências de configuração

- [Connect — publicação pelo GitHub](https://docs.posit.co/connect-cloud/user/publish/github.html)
- [Connect — Source e configurações](https://docs.posit.co/connect-cloud/user/manage/content_settings.html)
- [Connect — republicação](https://docs.posit.co/connect-cloud/user/manage/portfolio.html)
- [Google Sites — incorporar por URL](https://support.google.com/sites/answer/90569?hl=pt-BR)
