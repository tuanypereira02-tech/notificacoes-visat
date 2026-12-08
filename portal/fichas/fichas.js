// Notifica VISAT – Ficha Digital v2 · Descrição das fichas
// Conteúdo extraído das fichas oficiais do SINAN (MS/SVS). Cada ficha = blocos comuns + blocos próprios do agravo.
// Tipos: txt, data, hora, num, sel (opções), sni (Sim/Não/Ignorado), itens (lista de itens Sim/Não/Ignorado),
//        marcar (várias opções), tempo (número + unidade), cid (faixas), area, lista (autocompletar em base).
(function () {
  const SNI = ["Sim", "Não", "Ignorado"];
  const SNNI = ["Sim", "Não", "Não se aplica", "Ignorado"];
  const UNID = ["Hora", "Dia", "Mês", "Ano"];
  const C = (nome, rotulo, tipo, extra = {}) => Object.assign({ nome, rotulo, tipo }, extra);

  // ---------- Blocos comuns ----------
  const notificacao = { titulo: "Notificação", campos: [
    C("dt_notificacao", "Data da notificação", "data", { obrig: true, larg: 3, hoje: true }),
    C("mun_notif", "Município / UF de notificação", "lista", { base: "municipios", obrig: true, larg: 3, valor: "Florianópolis – SC (420540)" }),
    C("unidade", "Unidade de saúde (ou outra fonte notificadora)", "lista", { base: "cnes", obrig: true, larg: 4, alvo: "cnes" }),
    C("cnes", "CNES", "txt", { obrig: true, larg: 2, regra: "cnes", num: true, max: 7 })
  ]};

  const pessoa = { titulo: "Pessoa notificada", campos: [
    C("nome", "Nome completo", "txt", { obrig: true, larg: 8, caixaAlta: true }),
    C("dt_nascimento", "Data de nascimento", "data", { obrig: true, larg: 2 }),
    C("idade", "Idade", "idade", { larg: 2 }),
    C("sexo", "Sexo", "sel", { op: ["Masculino", "Feminino", "Ignorado"], obrig: true, larg: 3 }),
    C("gestante", "Gestante", "sel", { op: ["1º trimestre", "2º trimestre", "3º trimestre", "Idade gestacional ignorada", "Não", "Ignorado"], larg: 3, se: ["sexo", "Feminino"] }),
    C("raca", "Raça/cor", "sel", { op: ["Branca", "Preta", "Amarela", "Parda", "Indígena", "Ignorado"], obrig: true, larg: 3 }),
    C("escolaridade", "Escolaridade", "sel", { op: ["Analfabeto", "1ª a 4ª série incompleta do EF", "4ª série completa do EF", "5ª à 8ª série incompleta do EF", "Ensino fundamental completo", "Ensino médio incompleto", "Ensino médio completo", "Educação superior incompleta", "Educação superior completa", "Ignorado", "Não se aplica"], larg: 3 }),
    C("cns", "Cartão SUS", "txt", { regra: "cns", num: true, max: 15, larg: 4 }),
    C("cpf", "CPF", "txt", { regra: "cpf", num: true, max: 14, larg: 4 }),
    C("nome_mae", "Nome da mãe", "txt", { larg: 4, caixaAlta: true })
  ]};

  const residencia = { titulo: "Residência", campos: [
    C("cep_res", "CEP", "txt", { cep: "res", num: true, max: 9, larg: 2 }),
    C("mun_res", "Município", "lista", { base: "municipios", obrig: true, larg: 4, alvo: "ibge_res", uf: "uf_res" }),
    C("uf_res", "UF", "txt", { max: 2, larg: 1 }),
    C("ibge_res", "Código IBGE", "txt", { num: true, max: 7, obrig: true, larg: 2 }),
    C("bairro_res", "Bairro", "txt", { larg: 3 }),
    C("logr_res", "Logradouro", "txt", { larg: 6 }),
    C("num_res", "Número", "txt", { larg: 2 }),
    C("compl_res", "Complemento", "txt", { larg: 4 }),
    C("tel_res", "Telefone", "txt", { larg: 3, tel: true, num: true, max: 15 }),
    C("zona", "Zona", "sel", { op: ["Urbana", "Rural", "Periurbana", "Ignorado"], larg: 3 }),
    C("pais", "País (se residente fora do Brasil)", "txt", { larg: 6 })
  ]};

  const trabalho = { titulo: "Trabalho", campos: [
    C("ocupacao", "Ocupação (CBO)", "lista", { base: "cbo", obrig: true, larg: 6 }),
    C("situacao", "Situação no mercado de trabalho", "sel", { op: ["Empregado registrado com carteira assinada", "Empregado não registrado", "Autônomo/conta própria", "Servidor público estatutário", "Servidor público celetista", "Aposentado", "Desempregado", "Trabalho temporário", "Cooperativado", "Trabalhador avulso", "Empregador", "Outros", "Ignorado"], obrig: true, larg: 6 }),
    C("tempo_ocup", "Tempo de trabalho na ocupação", "tempo", { larg: 6, un: ["Mês", "Ano"] }),
    C("ocupacao_ant", "Ocupação anterior (CBO)", "lista", { base: "cbo", larg: 6 }),
    C("local_atuacao", "Local de atuação (unidade, setor ou órgão)", "txt", { larg: 12, seEm: ["situacao", ["Servidor público estatutário", "Servidor público celetista"]] }),
    C("aplicativo", "Trabalha por aplicativo?", "sel", { op: SNI, larg: 6, fichas: ["at", "obito", "lerdort", "mental"] }),
    C("qual_app", "Qual aplicativo?", "txt", { larg: 6, se: ["aplicativo", "Sim"], fichas: ["at", "obito", "lerdort", "mental"] })
  ]};

  const empresa = { titulo: "Empresa contratante", campos: [
    C("busca_empresa", "Localizar empresa (nome, bairro, rua ou CEP)", "txt", { larg: 12, localizador: true }),
    C("doc_empresa", "CNPJ ou CPF", "txt", { regra: "cpfcnpj", num: true, max: 18, larg: 4, cnpj: true }),
    C("nome_empresa", "Nome da empresa ou empregador", "txt", { larg: 8 }),
    C("cnae", "Atividade econômica (CNAE)", "lista", { base: "cnae", larg: 6 }),
    C("cep_emp", "CEP", "txt", { cep: "emp", num: true, max: 9, larg: 2 }),
    C("mun_emp", "Município", "lista", { base: "municipios", larg: 3, alvo: "ibge_emp", uf: "uf_emp" }),
    C("uf_emp", "UF", "txt", { max: 2, larg: 1 }),
    C("ibge_emp", "Código IBGE", "txt", { num: true, max: 7, larg: 2 }),
    C("bairro_emp", "Bairro", "txt", { larg: 4 }),
    C("logr_emp", "Endereço", "txt", { larg: 6 }),
    C("num_emp", "Número", "txt", { larg: 2 }),
    C("tel_emp", "Telefone", "txt", { larg: 4, tel: true, num: true, max: 15 }),
    C("terceirizada", "O empregador é empresa terceirizada?", "sel", { op: SNNI, larg: 6 })
  ]};

  const agravosAssoc = C("agravos_assoc", "Agravos associados", "itens", { itens: ["Hipertensão arterial", "Diabetes mellitus", "Tuberculose", "Asma", "Hanseníase"], outro: true, larg: 12 });
  const tempoExp = C("tempo_exp", "Tempo de exposição ao agente de risco", "tempo", { larg: 6, un: ["Dia", "Mês", "Ano"] });
  const regime = C("regime", "Regime de tratamento", "sel", { op: ["Hospitalar", "Ambulatorial"], larg: 6 });
  const afast = [
    C("afastamento", "Houve afastamento do trabalho para tratamento?", "sel", { op: SNI, larg: 6 }),
    C("tempo_afast", "Tempo de afastamento", "tempo", { larg: 6, se: ["afastamento", "Sim"] }),
    C("com_afast", "Com o afastamento", "sel", { op: ["Melhora", "Piora", "Ignorado"], larg: 6, se: ["afastamento", "Sim"] })
  ];
  const outrosTrab = C("outros_trab", "Há ou houve outros trabalhadores com a mesma doença no local de trabalho?", "sel", { op: SNI, larg: 12 });
  const conduta = (primeiro = "Afastamento do agente de risco com mudança de função e/ou posto de trabalho") =>
    C("conduta", "Conduta geral", "itens", { itens: [primeiro, "Adoção de proteção individual", "Adoção de mudança na organização do trabalho", "Adoção de proteção coletiva", "Afastamento do local de trabalho", "Nenhum"], sn: true, outro: true, larg: 12 });
  const evolucaoDRT = C("evolucao", "Evolução do caso", "chips1", { op: ["Cura", "Cura não confirmada", "Incapacidade temporária", "Incapacidade permanente parcial", "Incapacidade permanente total", "Óbito por doença relacionada ao trabalho", "Óbito por outra causa", "Outro", "Ignorado"], larg: 12 });
  const obito = C("dt_obito", "Data do óbito", "data", { larg: 3, seInicio: ["evolucao", "Óbito"] });
  const cat = C("cat", "Foi emitida a CAT?", "sel", { op: SNNI, larg: 3 });
  const fumo = [
    C("fumo", "Hábito de fumar", "sel", { op: ["Sim", "Não", "Ex-fumante", "Ignorado"], larg: 6 }),
    C("tempo_fumo", "Tempo de exposição ao tabaco", "tempo", { larg: 6, seEm: ["fumo", ["Sim", "Ex-fumante"]] })
  ];
  const cidDRT = ficha => C("cid_diag", "Diagnóstico específico (CID-10)", "cid", { ficha, obrig: true, larg: 6 });

  const conclusao = extra => ({ titulo: "Conclusão", campos: [...extra, C("obs", "Descrição do caso e observações", "area", { larg: 12 })] });
  const comuns = [notificacao, pessoa, residencia, trabalho, empresa];

  // ---------- Fichas ----------
  const F = {};

  F.at = { titulo: "Acidente de trabalho", cid: "Y96", data: "Data do acidente",
    definicao: "Acidente de trabalho por causa não natural (Capítulo XX da CID-10, V01 a Y98), típico ou de trajeto, que provoque lesão corporal ou perturbação funcional.",
    blocos: [...comuns,
      { titulo: "Acidente", campos: [
        C("dt_evento", "Data do acidente", "data", { obrig: true, larg: 3 }),
        C("hora_acidente", "Hora do acidente", "hora", { larg: 3 }),
        C("local", "Local onde ocorreu o acidente", "sel", { op: ["Instalações do contratante", "Via pública", "Instalações de terceiros", "Domicílio próprio", "Ignorado"], obrig: true, larg: 3 }),
        C("mun_ocor", "Município de ocorrência", "lista", { base: "municipios", larg: 6, alvo: "ibge_ocor" }),
        C("ibge_ocor", "Código IBGE", "txt", { num: true, max: 7, larg: 2 }),
        C("tipo", "Tipo de acidente", "sel", { op: ["Típico", "Trajeto", "Ignorado"], obrig: true, larg: 4 }),
        C("tipo_local", "Tipo de local", "sel", { op: ["Escola, hospital, unidade de saúde ou órgão público", "Comércio ou serviços", "Indústria ou construção", "Fazenda ou área rural produtiva", "Condomínio, alojamento ou habitação coletiva", "Área esportiva", "Outro"], larg: 6, seInicio: ["local", "Instalações"] }),
        C("como", "Como ocorreu", "sel", { op: [], larg: 4, causas: true }),
        C("como_detalhe", "Detalhe", "sel", { op: [], larg: 4 }),
        C("papel", "Condição da vítima no veículo", "sel", { op: ["Pedestre", "Condutor", "Passageiro", "Subindo ou descendo do veículo", "Não informado"], larg: 4 }),
        C("cid_causa", "Causa do acidente (CID-10, V01 a Y98)", "cid", { at: "causa", obrig: true, larg: 6 }),
        C("outros", "Houve outros trabalhadores atingidos?", "sel", { op: SNI, larg: 4 }),
        C("quantos", "Quantos", "num", { larg: 2, se: ["outros", "Sim"] }),
        C("atividade", "Atividade que realizava no momento do acidente", "area", { larg: 6 }),
        C("maquina", "Máquina, equipamento ou substância envolvida", "area", { larg: 6 }),
        C("fatores", "Fatores que contribuíram", "marcar", { op: ["Falta de EPI", "EPI inadequado", "Falta de treinamento", "Manutenção deficiente", "Ritmo ou pressão por produtividade", "Organização do trabalho", "Falta de sinalização"], outro: true, larg: 12 })
      ]},
      { titulo: "Atendimento médico", campos: [
        C("atendimento", "Ocorreu atendimento médico?", "sel", { op: SNI, obrig: true, larg: 4 }),
        C("dt_atendimento", "Data do atendimento", "data", { larg: 3, se: ["atendimento", "Sim"] }),
        C("us_atendimento", "Unidade de atendimento", "lista", { base: "cnes", larg: 5, se: ["atendimento", "Sim"] }),
        C("partes", "Partes do corpo atingidas (até 3)", "marcar", { op: ["Olho", "Cabeça", "Pescoço", "Tórax", "Abdome", "Mão", "Membro superior", "Membro inferior", "Pé", "Todo o corpo", "Outro", "Ignorado"], max: 3, larg: 12 }),
        C("cid_lesao", "Diagnóstico da lesão (CID-10, S00 a T98)", "cid", { at: "lesao", obrig: true, larg: 6 }),
        regime
      ]},
      conclusao([
        C("evolucao", "Evolução do caso", "chips1", { op: ["Cura", "Incapacidade temporária", "Incapacidade parcial permanente", "Incapacidade total permanente", "Óbito por acidente de trabalho grave", "Óbito por outras causas", "Outro", "Ignorado"], larg: 12 }),
        obito, cat
      ])
    ]};

  F.biologico = { titulo: "Acidente de trabalho com exposição a material biológico", cid: "Z20.9",
    blocos: [...comuns,
      { titulo: "Acidente com material biológico", campos: [
        C("dt_evento", "Data do acidente", "data", { obrig: true, larg: 3 }),
        C("tipo_exp", "Tipo de exposição", "itens", { itens: ["Percutânea", "Mucosa (oral/ocular)", "Pele íntegra", "Pele não íntegra"], outro: true, larg: 12 }),
        C("material", "Material orgânico", "sel", { op: ["Sangue", "Líquor", "Líquido pleural", "Líquido ascítico", "Líquido amniótico", "Fluido com sangue", "Soro/plasma", "Outros", "Ignorado"], larg: 6 }),
        C("agente", "Agente", "sel", { op: ["Agulha com lúmen (luz)", "Agulha sem lúmen/maciça", "Intracath", "Vidros", "Lâmina/lanceta (qualquer tipo)", "Outros", "Ignorado"], larg: 6 }),
        C("circunstancia", "Circunstância do acidente", "sel", { op: ["Administração de medicação endovenosa", "Administração de medicação intramuscular", "Administração de medicação subcutânea", "Administração de medicação intradérmica", "Punção venosa/arterial para coleta de sangue", "Punção venosa/arterial não especificada", "Descarte inadequado de perfurocortante em saco de lixo", "Descarte inadequado de perfurocortante em bancada, cama, chão etc.", "Lavanderia", "Lavagem de material", "Manipulação de caixa com perfurocortante", "Procedimento cirúrgico", "Procedimento odontológico", "Procedimento laboratorial", "Dextro", "Reencape", "Outros", "Ignorado"], larg: 12 }),
        C("epi", "Uso de EPI", "itens", { itens: ["Luva", "Avental", "Óculos", "Máscara", "Proteção facial", "Bota"], larg: 12 }),
        C("vacina_hb", "Situação vacinal para hepatite B (3 doses)", "sel", { op: ["Vacinado", "Não vacinado", "Ignorado"], larg: 6 }),
        C("exames", "Exames do acidentado (data zero)", "itens", { itens: ["Anti-HIV", "HBsAg", "Anti-HBs", "Anti-HCV"], op: ["Positivo", "Negativo", "Inconclusivo", "Não realizado", "Ignorado"], larg: 12 })
      ]},
      { titulo: "Paciente-fonte", campos: [
        C("fonte_conhecida", "Paciente-fonte conhecido?", "sel", { op: SNI, larg: 6 }),
        C("fonte_exames", "Resultado dos testes do paciente-fonte", "itens", { itens: ["HBsAg", "Anti-HBc", "Anti-HIV", "Anti-HCV"], op: ["Positivo", "Negativo", "Inconclusivo", "Não realizado", "Ignorado"], larg: 12, se: ["fonte_conhecida", "Sim"] })
      ]},
      conclusao([
        C("conduta_bio", "Conduta no momento do acidente", "itens", { itens: ["Sem indicação de quimioprofilaxia", "Recusou quimioprofilaxia indicada", "Esquema TDF/3TC + DTG", "Imunoglobulina humana contra hepatite B (HBIG)", "Vacina contra hepatite B"], outro: true, larg: 12 }),
        C("virus", "Vírus da conversão sorológica", "txt", { larg: 6, se: ["evolucao", "Alta com conversão sorológica"] }),
        C("evolucao", "Evolução do caso", "chips1", { op: ["Alta com conversão sorológica", "Alta sem conversão sorológica", "Alta paciente-fonte negativo", "Abandono", "Óbito por acidente com exposição a material biológico", "Óbito por outra causa", "Ignorado"], larg: 12 }),
        obito, cat
      ])
    ]};

  const drt = (chave, titulo, cid, especificos, concl, data = "Data do diagnóstico") => {
    F[chave] = { titulo, cid, blocos: [...comuns,
      { titulo: "Antecedentes", campos: [C("dt_sintomas", "Data dos primeiros sintomas", "data", { larg: 3 }), C("dt_evento", data, "data", { obrig: true, larg: 3 }), ...especificos.antes] },
      { titulo, campos: especificos.agravo },
      conclusao(concl)
    ]};
  };

  drt("lerdort", "LER/DORT – lesões e distúrbios osteomusculares", "Z57.9", {
    antes: [agravosAssoc, tempoExp, regime],
    agravo: [
      C("sintomas", "Sinais e sintomas", "itens", { itens: ["Dor", "Alteração de sensibilidade", "Diminuição de força muscular", "Diminuição do movimento", "Limitação de movimentos", "Sinais flogísticos"], outro: true, larg: 12 }),
      C("limitacao", "Limitação ou incapacidade para o exercício de tarefas", "sel", { op: SNI, larg: 6 }),
      C("exposicao", "No local de trabalho está exposto a", "itens", { itens: ["Prêmios de produção", "Movimentos repetitivos", "Ambiente estressante", "Há tempo de pausas", "Jornada de trabalho de mais de 6 horas"], larg: 12 }),
      cidDRT("lerdort"), ...afast, outrosTrab
    ]}, [conduta(), evolucaoDRT, obito, cat]);

  drt("pair", "PAIR – perda auditiva induzida por ruído", "H83.3", {
    antes: [agravosAssoc, tempoExp, regime],
    agravo: [
      C("ruido", "Tipo de ruído predominante", "sel", { op: ["Contínuo", "Intermitente", "Ambos", "Ignorado"], larg: 6 }),
      C("concomitante", "Exposição concomitante a ruído e", "itens", { itens: ["Solvente à base de tolueno", "Metais pesados", "Medicamentos ototóxicos", "Gases tóxicos"], outro: true, larg: 12 }),
      C("sintomas", "Sintomas", "itens", { itens: ["Zumbido", "Tontura", "Dificuldade para compreensão da fala", "Cefaleia"], outro: true, larg: 12 }),
      cidDRT("pair"), ...afast, outrosTrab
    ]}, [conduta(), evolucaoDRT, obito, cat]);

  drt("mental", "Transtorno mental relacionado ao trabalho", "F99", {
    antes: [tempoExp, regime],
    agravo: [
      cidDRT("mental"),
      C("habitos", "Hábitos", "itens", { itens: ["Álcool", "Psicofármacos", "Drogas psicoativas"], larg: 12 }),
      ...fumo, outrosTrab,
      C("caps", "Encaminhado a CAPS ou outro serviço especializado em saúde mental?", "sel", { op: SNI, larg: 12 })
    ]}, [conduta("Afastamento da situação de desgaste mental"), evolucaoDRT, obito, cat]);

  drt("dermatose", "Dermatose ocupacional", "L98.9", {
    antes: [agravosAssoc, tempoExp, regime],
    agravo: [
      C("agente_derm", "Principal agente causador", "sel", { op: ["Cimento", "Borracha", "Plástico", "Solventes orgânicos", "Graxas", "Óleo de corte", "Resinas", "Níquel", "Cosméticos", "Madeiras", "Cromo", "Outros", "Ignorado"], larg: 6 }),
      C("teste_epi", "Teste epicutâneo positivo", "sel", { op: SNI, larg: 6 }),
      C("local_lesao", "Localização da lesão", "marcar", { op: ["Mão", "Membro superior", "Cabeça", "Pescoço", "Tórax", "Abdome", "Membro inferior", "Pé", "Todo o corpo", "Outro", "Ignorado"], larg: 12 }),
      cidDRT("dermatose"), ...afast, outrosTrab
    ]}, [conduta(), evolucaoDRT, obito, cat]);

  drt("pneumo", "Pneumoconiose", "J64", {
    antes: [
      C("agravos_assoc", "Agravos associados", "itens", { itens: ["Limitação crônica ao fluxo aéreo", "Tuberculose", "Câncer", "Artrite reumatoide", "Tireoidite"], outro: true, larg: 12 }),
      tempoExp, regime],
    agravo: [
      C("vinculos", "A exposição ocorreu em um ou mais vínculos distintos da empresa?", "sel", { op: SNI, larg: 6 }),
      C("vinculos_quais", "Especificar", "txt", { larg: 6, se: ["vinculos", "Sim"] }),
      C("agentes_pneumo", "Agentes de exposição", "itens", { itens: ["Sílica", "Asbesto", "Poeiras de carvão mineral", "Poeiras mistas (silicatos, talco)", "Metais duros (cobalto, titânio, tungstênio)", "Poeiras de abrasivos", "Berílio", "Poeiras orgânicas"], larg: 12 }),
      ...fumo,
      C("confirmacao", "Confirmação diagnóstica", "itens", { itens: ["Radiografia de tórax", "Biópsia pulmonar", "Tomografia de tórax de alta resolução"], outro: true, larg: 12 }),
      cidDRT("pneumo"), outrosTrab,
      C("funcao_pulm", "Avaliação funcional (prova de função pulmonar)", "sel", { op: SNI, larg: 6 }),
      C("funcao_res", "Resultado da avaliação funcional", "sel", { op: ["Normal", "Alterada"], larg: 6, se: ["funcao_pulm", "Sim"] })
    ]}, [conduta(), evolucaoDRT, obito, cat]);

  drt("cancer", "Câncer relacionado ao trabalho", "C80", {
    antes: [tempoExp, regime],
    agravo: [
      cidDRT("cancer"),
      C("expos_cancer", "Exposição, durante a vida profissional, a", "itens", { itens: ["Asbesto ou amianto", "Sílica livre", "Arsênico e compostos arsenicais", "Aminas aromáticas", "Benzeno ou homólogos tóxicos", "Alcatrão, breu, betume, hulha mineral, parafina e resíduos", "Hidrocarbonetos alifáticos ou aromáticos (derivados halogenados tóxicos)", "Óleos minerais", "Berílio e compostos tóxicos", "Cádmio ou compostos", "Cromo ou compostos tóxicos", "Compostos de níquel", "Radiações ionizantes", "Radiações não ionizantes", "Hormônios", "Antineoplásicos"], outro: true, larg: 12 }),
      ...fumo, outrosTrab
    ]}, [
      C("evolucao", "Evolução do caso", "chips1", { op: ["Sem evidência da doença (remissão completa)", "Remissão parcial", "Doença estável", "Doença em progressão", "Fora de possibilidade terapêutica", "Óbito por câncer relacionado ao trabalho", "Óbito por outras causas", "Não se aplica", "Ignorado"], larg: 12 }),
      obito, cat]);

  // Distúrbio de voz relacionado ao trabalho: sem ficha própria no SINAN; campos da ficha VISAT,
  // com base no Protocolo de Distúrbio de Voz Relacionado ao Trabalho (MS)
  F.voz = { titulo: "Distúrbio de voz relacionado ao trabalho", cid: "R49",
    blocos: [...comuns,
      { titulo: "Distúrbio de voz", campos: [
        C("dt_evento", "Data de início dos sintomas", "data", { obrig: true, larg: 3 }),
        C("dt_diag", "Data do diagnóstico", "data", { larg: 3 }),
        tempoExp,
        C("sintomas_voz", "Sinais e sintomas vocais", "marcar", { op: ["Rouquidão", "Fadiga vocal", "Falhas na voz", "Perda da voz", "Voz fraca", "Esforço ao falar", "Garganta seca", "Pigarro", "Dor ou ardor ao falar", "Tosse seca"], outro: true, larg: 12 }),
        C("riscos_voz", "Situações de risco no trabalho", "marcar", { op: ["Uso intensivo da voz", "Ruído ambiental elevado", "Acústica inadequada", "Ar seco ou poeira", "Ausência de pausas", "Jornada prolongada", "Grande número de pessoas atendidas", "Estresse ou pressão no trabalho", "Ausência de sistema de amplificação"], outro: true, larg: 12 }),
        C("cid_diag", "Diagnóstico específico (CID-10)", "cid", { livre: true, obrig: true, larg: 6 }),
        regime,
        C("historico_voz", "Histórico de saúde vocal e tratamentos", "area", { larg: 12 }),
        C("relacao", "Relação com o trabalho evidenciada?", "sel", { op: SNI, larg: 6 }),
        ...afast, outrosTrab
      ]},
      conclusao([conduta(), evolucaoDRT, obito, cat])
    ]};

  // Óbito relacionado ao trabalho: notificado na ficha de Acidente de Trabalho do SINAN,
  // com a evolução "Óbito por acidente de trabalho grave" já marcada e data do óbito obrigatória
  F.obito = { titulo: "Óbito relacionado ao trabalho", cid: "Y96",
    blocos: F.at.blocos.map(b => b.titulo !== "Conclusão" ? b : conclusao([
      C("evolucao", "Evolução do caso", "chips1", { op: ["Óbito por acidente de trabalho grave"], valor: "Óbito por acidente de trabalho grave", larg: 12 }),
      C("dt_obito", "Data do óbito", "data", { obrig: true, larg: 3 }),
      C("declaracao", "Número da Declaração de Óbito", "txt", { larg: 3 }), cat
    ]))};

  window.FICHAS = F;
})();
