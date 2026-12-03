# Fichas da réplica VISAT

Saída gerada por `python3 ferramentas/preparar-replica.py`. Não editar aqui. A fonte dos formulários e tabelas continua em `site-visat/`.

Preenchimento, validações e PDF funcionam nesta cópia. O modo de homologação é obrigatório. O fluxo de protocolo só está ativo no endereço da réplica do Posit. Configure a implantação em site-visat/data/protocolo-replica.json e gere novamente a cópia. O código de envio oficial, a chave e seu endereço não são copiados. O anexo do protocolo usa o modelo institucional em duas colunas.

Os arquivos de execução locais estão incluídos; isto não é uma aplicação totalmente offline. Dependências externas preservadas:

- GitHub Pages: base CNPJ de Florianópolis.
- Google Fonts: tipografia, com fallback Roboto/Arial/sans-serif.
- raw.githubusercontent.com: CSV de CBO e consulta genérica de CID-10.
- ViaCEP: consulta opcional de CEP/endereço.
- BrasilAPI e Minha Receita: consultas cadastrais opcionais de empresas.
- Links de referência (SINAN, CELK e demais serviços) abrem serviços externos.

A tabela empresarial rastreada é preservada; a geração recusa padrão de CPF nos campos de nome/razão social. Não incluir fichas preenchidas nesta pasta.

Verificação sem alterar arquivos: `python3 ferramentas/preparar-replica.py --check`.
