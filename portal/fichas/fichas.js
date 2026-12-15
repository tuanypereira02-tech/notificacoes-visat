// Notifica VISAT – Ficha Digital v2 · Descrição das fichas
// Campos, ordem, rótulos e opções iguais às fichas VISAT aprovadas (modelo único de 17/11/2026 e ajustes até 07/12/2026),
// a partir das fichas oficiais do SINAN. Tipos: txt, data, hora, num, sel (lista), chips1 (botões, uma escolha),
// marcar (botões, várias escolhas), tempo (número + unidade), cid, area, lista (busca em base), idade.
(function () {
  const SNI = ["Sim", "Não", "Ignorado"];
  const SNNI = ["Sim", "Não", "Não se aplica", "Ignorado"];
  const C = (nome, rotulo, tipo, extra = {}) => Object.assign({ nome, rotulo, tipo }, extra);
  const outro = (nome, rotulo, de, valor = "Outro") => C(nome, rotulo, "txt", { larg: 12, seMarcado: [de, valor] });

  // ---------- Dados gerais (comuns; a data e o CID do caso variam por ficha) ----------
  const gerais = (datas, cidCaso) => ({ titulo: "Dados gerais", campos: [
    C("dt_notificacao", "Data notificação", "data", { obrig: true, larg: 3, hoje: true }),
    ...datas,
    C("mun_notif", "Município / UF notificação", "lista", { base: "municipios", obrig: true, larg: 3, valor: "Florianópolis – SC (420540)" }),
    C("unidade", "Serviço notificador", "lista", { base: "cnes", obrig: true, larg: 9, alvo: "cnes" }),
    C("cnes", "Código unidade (CNES)", "txt", { obrig: true, larg: 3, regra: "cnes", num: true, max: 7, oculto: true }),
    ...(cidCaso ? [cidCaso] : [])
  ]});

  const pessoa = obito => ({ titulo: "Pessoa notificada", campos: [
    C("nome", "Nome completo", "txt", { obrig: true, larg: 6, caixaAlta: true }),
    C("dt_nascimento", "Data nascimento", "data", { obrig: true, larg: 3 }),
    C("idade", obito ? "Idade que teria hoje" : "Idade atual", "idade", { larg: 3 }),
    C("sexo", "Sexo", "chips1", { op: ["Masculino", "Feminino", "Ignorado"], obrig: true, larg: 3 }),
    C("gestante", "Gestante", "chips1", { op: ["1º trimestre", "2º trimestre", "3º trimestre", "Idade gestacional ignorada", "Não", "Não se aplica", "Ignorado"], larg: 3, se: ["sexo", "Feminino"] }),
    C("raca", "Raça/Cor", "chips1", { op: ["Branca", "Preta", "Amarela", "Parda", "Indígena", "Ignorado"], obrig: true, larg: 3 }),
    C("escolaridade", "Escolaridade", "sel", { op: ["Analfabeto", "1ª a 4ª série incompleta do EF", "4ª série completa do EF", "5ª a 8ª série incompleta do EF", "Ensino fundamental completo", "Ensino médio incompleto", "Ensino médio completo", "Educação superior incompleta", "Educação superior completa", "Ignorado", "Não se aplica"], larg: 3 }),
    C("cpf", "CPF", "txt", { regra: "cpf", num: true, max: 14, larg: 4 }),
    C("cns", "Cartão SUS", "txt", { regra: "cns", num: true, max: 15, larg: 4 }),
    C("nome_mae", "Nome da mãe", "txt", { larg: 12, caixaAlta: true })
  ]});

  const residencia = { titulo: "Dados de residência", campos: [
    C("pais_res", "País residência", "sel", { op: ["Brasil", "Outro país"], larg: 3, valor: "Brasil" }),
    C("pais", "Nome país residência", "txt", { larg: 9, se: ["pais_res", "Outro país"] }),
    C("mun_res", "Município residência", "lista", { rotuloPdf: "Município / UF residência", base: "municipios", obrig: true, larg: 6, alvo: "ibge_res", uf: "uf_res", se: ["pais_res", "Brasil"] }),
    C("cep_res", "CEP", "txt", { cep: "res", num: true, max: 9, larg: 3, se: ["pais_res", "Brasil"] }),
    C("logr_res", "Logradouro", "txt", { larg: 6, se: ["pais_res", "Brasil"] }),
    C("num_res", "Número", "txt", { larg: 2, se: ["pais_res", "Brasil"] }),
    C("compl_res", "Complemento", "txt", { larg: 4, se: ["pais_res", "Brasil"] }),
    C("bairro_res", "Bairro", "txt", { larg: 4, se: ["pais_res", "Brasil"] }),
    C("tel_res", "(DDD) Telefone", "txt", { larg: 4, tel: true, num: true, max: 15 }),
    C("zona", "Zona", "chips1", { op: ["Urbana", "Rural", "Periurbana", "Ignorado"], larg: 4 }),
    C("uf_res", "UF residência", "txt", { max: 2, larg: 2, oculto: true }),
    C("ibge_res", "Código IBGE", "txt", { num: true, max: 7, larg: 2, oculto: true })
  ]};

  const APP = ["at", "obito", "lerdort", "mental"];
  const trabalho = () => ({ titulo: "Trabalho da pessoa notificada", campos: [
    C("ocupacao", "Ocupação (CBO)", "lista", { base: "cbo", obrig: true, larg: 6 }),
    C("situacao", "Situação mercado de trabalho", "sel", { op: ["Empregado registrado com carteira assinada", "Empregado não registrado", "Autônomo/conta própria", "Servidor público estatutário", "Servidor público celetista", "Aposentado", "Desempregado", "Trabalho temporário", "Cooperativado", "Trabalhador avulso", "Empregador", "Outros", "Ignorado"], obrig: true, larg: 6 }),
    C("tempo_ocup", "Tempo na ocupação", "tempo", { larg: 4, un: ["Mês", "Ano"] }),
    C("aplicativo", "Trabalha por aplicativo?", "sel", { op: SNNI, larg: 4, fichas: APP }),
    C("qual_app", "Qual aplicativo?", "txt", { larg: 4, placeholder: "iFood, 99, Uber…", se: ["aplicativo", "Sim"], fichas: APP }),
    C("ocupacao_ant", "Ocupação anterior (CBO)", "lista", { base: "cbo", larg: 6 }),
    C("local_atuacao", "Local de atuação (unidade, setor ou órgão)", "txt", { larg: 6, seEm: ["situacao", ["Servidor público estatutário", "Servidor público celetista"]] })
  ]});

  const empresa = { titulo: "Empresa ou empregador", campos: [
    C("nome_empresa", "Nome da empresa ou empregador", "txt", { larg: 9, placeholder: "Nome fantasia ou razão social" }),
    C("doc_empresa", "CNPJ ou CPF", "txt", { regra: "documento", max: 18, larg: 3 }),
    C("cnae", "Atividade Econômica (CNAE)", "lista", { base: "cnae", larg: 12 }),
    C("situacao_cad", "Situação cadastral", "txt", { larg: 3, somenteLeitura: true, oculto: true }),
    C("matriz_filial", "Matriz ou filial", "txt", { larg: 3, somenteLeitura: true, oculto: true }),
    C("mun_emp", "Município local de trabalho", "lista", { rotuloPdf: "Município/UF local de trabalho", base: "municipios", larg: 4, alvo: "ibge_emp", uf: "uf_emp" }),
    C("cep_emp", "CEP", "txt", { cep: "emp", num: true, max: 9, larg: 2 }),
    C("bairro_emp", "Bairro", "txt", { larg: 6 }),
    C("logr_emp", "Logradouro", "txt", { larg: 4 }),
    C("num_emp", "Número", "txt", { larg: 2 }),
    C("tel_emp", "Telefone da empresa", "txt", { larg: 3, tel: true, num: true, max: 15 }),
    C("terceirizada", "Empregador terceirizado?", "sel", { op: ["1 - Sim", "2 - Não", "3 - Não se aplica", "9 - Ignorado"], larg: 3 }),
    C("uf_emp", "UF", "txt", { max: 2, larg: 2, oculto: true }),
    C("ibge_emp", "Código IBGE (SINAN)", "txt", { num: true, max: 7, larg: 2, oculto: true })
  ]};
  const principal = { titulo: "Empresa principal (contratante)", se: ["terceirizada", "1 - Sim"], campos: [
    C("nome_principal", "Nome da empresa ou empregador", "txt", { larg: 6 }),
    C("cnpj_principal", "CNPJ", "txt", { regra: "cnpj", num: true, max: 18, larg: 3 }),
    C("cnae_principal", "CNAE", "lista", { base: "cnae", larg: 3 })
  ]};

  const evolucaoDRT = C("evolucao", "Evolução", "chips1", { botoes: true, op: ["Cura", "Cura não confirmada", "Incapacidade temporária", "Incapacidade permanente parcial", "Incapacidade permanente total", "Óbito por doença relacionada ao trabalho", "Óbito por outra causa", "Outro", "Ignorado"], larg: 12 });
  const seObito = C("dt_obito", "Se óbito, data", "data", { larg: 3, seInicio: ["evolucao", "Óbito"] });
  const cat = C("cat", "CAT emitida?", "chips1", { op: SNNI, larg: 6 });
  const cias = C("cias", "CIAS emitida? (estatutário da PMF)", "sel", { op: SNNI, larg: 6, seEm: ["situacao", ["Servidor público estatutário"]] });
  const descricao = (rot = "Descrição do caso e observações") => C("obs", rot, "area", { larg: 12 });
  const regime = C("regime", "Regime tratamento", "chips1", { op: ["Ambulatorial", "Hospitalar", "Ambos"], larg: 6 });
  const tempoExp = (rot = "Tempo exposição ao agente") => C("tempo_exp", rot, "tempo", { larg: 6, un: ["Dia", "Mês", "Ano"] });
  const afastamento = [
    C("afastamento", "Houve afastamento para tratamento?", "chips1", { op: SNI, larg: 6 }),
    C("tempo_afast", "Tempo afastamento para tratamento", "tempo", { larg: 6, se: ["afastamento", "Sim"] }),
    C("com_afast", "Com afastamento, o quadro", "chips1", { op: ["Melhora", "Piora", "Ignorado"], larg: 6, se: ["afastamento", "Sim"] })
  ];
  const outrosTrab = C("outros_trab", "Outros trabalhadores com a mesma doença?", "chips1", { op: SNI, larg: 6 });
  const agravosAssoc = (esp = "Especifique os outros agravos") => [
    C("agravos_assoc", "Agravos associados", "marcar", { op: ["Hipertensão arterial", "Diabetes mellitus", "Tuberculose", "Hanseníase", "Asma", "Transtorno mental", "Outras"], larg: 12 }),
    outro("agravos_outros", esp, "agravos_assoc", "Outras")
  ];
  const conduta = (primeiro, ult = "Outro", esp = "Especifique a conduta") => [
    C("conduta", "Conduta geral", "marcar", { op: [primeiro || "Afastamento do agente de risco com mudança de função e/ou posto de trabalho", "Adoção de proteção individual", "Adoção de mudança na organização do trabalho", "Adoção de proteção coletiva", "Afastamento do local de trabalho", "Nenhum", ult], larg: 12 }),
    outro("conduta_outro", esp, "conduta", ult)
  ];
  const tabaco = [
    C("fumo", "Tabagismo", "chips1", { botoes: true, op: ["Sim", "Não", "Ex-fumante", "Ignorado"], larg: 6 }),
    C("tempo_fumo", "Tempo exposição ao tabaco", "tempo", { larg: 6, seEm: ["fumo", ["Sim", "Ex-fumante"]] })
  ];
  const datasDRT = [C("dt_sintomas", "Data primeiros sintomas", "data", { larg: 3 }), C("dt_evento", "Data diagnóstico", "data", { obrig: true, larg: 3 })];
  const cidDRT = (ficha, rot = "CID-10 diagnóstico") => C("cid_diag", rot, "cid", { ficha, obrig: true, larg: 6 });
  const comuns = obito => [pessoa(obito), residencia, trabalho(), empresa, principal];

  const F = {};

  // ---------- Acidente de trabalho (e óbito por acidente de trabalho) ----------
  const acidente = obito => [
    gerais(obito ? [C("dt_evento", "Data acidente", "data", { obrig: true, larg: 3 }), C("dt_obito", "Data óbito", "data", { obrig: true, larg: 3 }), C("declaracao", "Número DO, se disponível", "txt", { larg: 3 })]
                 : [C("dt_evento", "Data acidente", "data", { obrig: true, larg: 3 })],
      C("cid_lesao", "CID lesão (S00–T98)", "cid", { at: "lesao", obrig: true, larg: 6 })),
    ...comuns(obito),
    { titulo: "O acidente", campos: [
      C("hora_acidente", "Hora acidente", "hora", { larg: 3 }),
      C("tipo", "Tipo acidente", "chips1", { op: ["Típico", "Trajeto", "Ignorado"], obrig: true, larg: 6 }),
      C("mun_ocor", "Município / UF ocorrência", "lista", { base: "municipios", larg: 6, alvo: "ibge_ocor" }),
      C("ibge_ocor", "Código IBGE ocorrência", "txt", { num: true, max: 7, larg: 2, oculto: true }),
      C("outros", "Outros trabalhadores atingidos?", "sel", { op: SNI, larg: 4 }),
      C("quantos", "Quantos trabalhadores?", "num", { larg: 2, se: ["outros", "Sim"] }),
      C("atendimento", "Atendimento médico?", "sel", { op: SNI, obrig: true, larg: 4 }),
      C("dt_atendimento", "Data atendimento médico", "data", { larg: 3, se: ["atendimento", "Sim"] }),
      C("mun_atend", "Município atendimento", "lista", { rotuloPdf: "Município / UF atendimento", base: "municipios", larg: 4, se: ["atendimento", "Sim"] }),
      C("us_atendimento", "Estabelecimento atendimento", "lista", { base: "cnes", larg: 8, alvo: "cnes_atend", se: ["atendimento", "Sim"] }),
      C("cnes_atend", "Código CNES estabelecimento", "txt", { num: true, max: 7, larg: 3, oculto: true })
    ]},
    { titulo: "Como ocorreu", campos: [
      C("como", "Forma", "chips1", { op: [], causas: true, larg: 6 }),
      C("como_detalhe", "Detalhe de como ocorreu", "sel", { op: [], larg: 6 }),
      C("local", "Local ocorrência", "chips1", { op: ["Instalações do contratante", "Via pública", "Instalações de terceiros", "Domicílio próprio", "Ignorado"], obrig: true, larg: 6 }),
      C("tipo_local", "Tipo de local", "sel", { op: ["Escola, hospital, unidade de saúde ou órgão público", "Comércio ou serviços", "Indústria ou construção", "Fazenda ou área rural produtiva", "Condomínio, alojamento ou habitação coletiva", "Área esportiva", "Outro"], larg: 6, seInicio: ["local", "Instalações"] }),
      C("papel", "Na hora do acidente, a pessoa era", "sel", { op: ["Condutor", "Passageiro", "Subindo ou descendo do veículo", "Não informado"], larg: 6 }),
      C("cid_causa", "CID-10 da causa", "cid", { at: "causa", obrig: true, larg: 12 })
    ]},
    { titulo: "A lesão", campos: [
      C("partes", "Parte do corpo atingida", "chips1", { botoes: true, op: ["Olho", "Cabeça", "Pescoço", "Tórax", "Abdome", "Mão", "Membro superior", "Membro inferior", "Pé", "Todo o corpo", "Outro", "Ignorado"], larg: 12 }),
      outro("partes_outro", "Outra parte do corpo", "partes"),
      regime
    ]},
    { titulo: "Fatores que contribuíram", campos: [
      C("fatores", "Fatores que contribuíram", "marcar", { op: ["Falta de EPI", "EPI inadequado", "Falta de treinamento", "Manutenção deficiente", "Ritmo ou pressão por produtividade", "Organização do trabalho", "Falta de sinalização", "Outro"], larg: 12 })
    ]},
    { titulo: "Fechamento", campos: obito
      ? [C("evolucao", "Evolução", "chips1", { botoes: true, op: ["Óbito por acidente de trabalho"], valor: "Óbito por acidente de trabalho", larg: 12 }), cat, cias, descricao("Descrição sumária do acidente e observações")]
      : [C("evolucao", "Evolução", "chips1", { botoes: true, op: ["Cura", "Incapacidade temporária", "Incapacidade parcial permanente", "Incapacidade total permanente", "Óbito por acidente de trabalho", "Óbito por outras causas", "Outro", "Ignorado"], larg: 12 }), cat, cias, descricao("Descrição sumária do acidente e observações")] }
  ];
  F.at = { titulo: "Acidente de trabalho", cid: "Y96", blocos: acidente(false) };
  F.obito = { titulo: "Óbito por acidente de trabalho", cid: "Y96", blocos: acidente(true) };

  // ---------- Material biológico ----------
  const RES = ["Positivo", "Negativo", "Inconclusivo", "Não realizado", "Ignorado"];
  F.biologico = { titulo: "Acidente de trabalho com exposição a material biológico", cid: "Z20.9", blocos: [
    gerais([C("dt_evento", "Data acidente", "data", { obrig: true, larg: 3 })]),
    ...comuns(false),
    { titulo: "A exposição", campos: [
      C("tipo_exp", "Tipo exposição", "marcar", { op: ["Percutânea", "Mucosa (oral ou ocular)", "Pele íntegra", "Pele não íntegra", "Outros"], larg: 12 }),
      outro("tipo_exp_outro", "Especifique o tipo de exposição", "tipo_exp", "Outros"),
      C("hora_acidente", "Hora acidente", "hora", { larg: 3 }),
      C("local", "Local ocorrência", "chips1", { op: ["Instalações do contratante", "Via pública", "Instalações de terceiros", "Domicílio próprio", "Ignorado"], larg: 12 }),
      C("material", "Material orgânico", "chips1", { botoes: true, op: ["Sangue", "Líquor", "Líquido pleural", "Líquido ascítico", "Líquido amniótico", "Fluido com sangue", "Soro/plasma", "Outros", "Ignorado"], larg: 12 }),
      outro("material_outro", "Especifique o material orgânico", "material", "Outros"),
      C("agente", "Agente", "chips1", { botoes: true, op: ["Agulha com lúmen", "Agulha sem lúmen/maciça", "Intracath", "Vidros", "Lâmina/lanceta", "Outros", "Ignorado"], larg: 12 }),
      outro("agente_outro", "Especifique o agente", "agente", "Outros"),
      C("circunstancia", "Circunstância", "sel", { op: ["Administração de medicação endovenosa", "Administração de medicação subcutânea", "Administração de medicação intramuscular", "Administração de medicação intradérmica", "Punção venosa/arterial para coleta de sangue", "Punção venosa/arterial não especificada", "Descarte inadequado de material perfurocortante em saco de lixo", "Descarte inadequado de material perfurocortante em bancada, cama, chão etc.", "Lavanderia", "Lavagem de material", "Manipulação de caixa com material perfurocortante", "Procedimento cirúrgico", "Procedimento odontológico", "Procedimento laboratorial", "Dextro", "Reencape", "Outros", "Ignorado"], larg: 12 }),
      C("circunstancia_outro", "Especifique a circunstância", "txt", { larg: 12, se: ["circunstancia", "Outros"] })
    ]},
    { titulo: "Proteção e vacinação", campos: [
      C("epi", "Uso EPI no acidente", "marcar", { op: ["Luva", "Avental", "Óculos", "Máscara", "Proteção facial", "Bota", "Outros"], larg: 12 }),
      outro("epi_outro", "Especifique o EPI", "epi", "Outros"),
      C("vacina_hb", "Vacina hepatite B (3 doses)", "chips1", { op: ["Vacinado", "Não vacinado", "Ignorado"], larg: 6 }),
      C("atendimento", "Ocorreu atendimento médico?", "chips1", { op: SNI, larg: 6 })
    ]},
    { titulo: "Exames do acidentado (data zero)", campos: [
      C("ex_hiv", "Anti-HIV", "chips1", { botoes: true, op: RES, larg: 12 }), C("ex_hbsag", "HBsAg", "chips1", { botoes: true, op: RES, larg: 12 }),
      C("ex_antihbs", "Anti-HBs", "chips1", { botoes: true, op: RES, larg: 12 }), C("ex_hcv", "Anti-HCV", "chips1", { botoes: true, op: RES, larg: 12 })
    ]},
    { titulo: "Pessoa-fonte, exames e conduta", campos: [
      C("fonte_conhecida", "Pessoa-fonte conhecida?", "chips1", { botoes: true, op: SNI, larg: 12 }),
      C("f_hbsag", "HBsAg", "chips1", { botoes: true, op: RES, larg: 12, se: ["fonte_conhecida", "Sim"] }),
      C("f_hbc", "Anti-HBc", "chips1", { botoes: true, op: RES, larg: 12, se: ["fonte_conhecida", "Sim"] }),
      C("f_hiv", "Anti-HIV", "chips1", { botoes: true, op: RES, larg: 12, se: ["fonte_conhecida", "Sim"] }),
      C("f_hcv", "Anti-HCV", "chips1", { botoes: true, op: RES, larg: 12, se: ["fonte_conhecida", "Sim"] }),
      C("conduta_bio", "Conduta no acidente", "marcar", { op: ["Sem indicação de quimioprofilaxia", "Recusou quimioprofilaxia indicada", "Imunoglobulina humana contra hepatite B (HBIG)", "Vacina contra hepatite B", "AZT+3TC", "AZT+3TC+Indinavir", "AZT+3TC+Nelfinavir", "TDF/3TC + DTG", "Outro esquema de ARV"], larg: 12 }),
      outro("arv_outro", "Outro esquema de ARV (especificar)", "conduta_bio", "Outro esquema de ARV")
    ]},
    { titulo: "Fechamento", campos: [
      C("evolucao", "Evolução", "chips1", { botoes: true, op: ["Alta com conversão sorológica", "Alta sem conversão sorológica", "Alta paciente fonte negativo", "Abandono", "Óbito por acidente com material biológico", "Óbito por outra causa", "Ignorado"], larg: 12 }),
      C("virus", "Vírus da conversão sorológica", "txt", { larg: 6, se: ["evolucao", "Alta com conversão sorológica"] }),
      seObito, cat, cias, descricao()
    ]}
  ]};

  // ---------- Doenças relacionadas ao trabalho ----------
  F.lerdort = { titulo: "LER/DORT", cid: "Z57.9", blocos: [gerais(datasDRT, cidDRT("lerdort")), ...comuns(false),
    { titulo: "Sinais, sintomas e diagnóstico", campos: [
      C("sintomas", "Sinais e sintomas", "marcar", { op: ["Alteração de sensibilidade", "Diminuição de força muscular", "Diminuição do movimento", "Limitação de movimentos", "Sinais flogísticos", "Dor", "Outro"], larg: 12 }),
      outro("sintomas_outro", "Descreva o outro sinal ou sintoma", "sintomas"),
      C("limitacao", "Limitação para tarefas", "chips1", { op: SNI, larg: 6 }), regime, tempoExp()
    ]},
    { titulo: "Exposição no trabalho e agravos", campos: [
      C("exposicao", "Exposto no trabalho a", "marcar", { op: ["Prêmios de produção", "Movimentos repetitivos", "Ambiente estressante", "Há tempo de pausas", "Jornada de trabalho de mais de 6 horas"], larg: 12 }),
      ...agravosAssoc(), ...afastamento, outrosTrab
    ]},
    { titulo: "Conduta e fechamento", campos: [...conduta(), evolucaoDRT, seObito, cat, cias, descricao()] }
  ]};

  F.pair = { titulo: "PAIR — Perda auditiva induzida por ruído", cid: "H83.3", blocos: [gerais(datasDRT, cidDRT("pair", "CID-10 específico")), ...comuns(false),
    { titulo: "A exposição ao ruído", campos: [
      C("ruido", "Ruído predominante", "chips1", { op: ["Ruído contínuo", "Ruído intermitente", "Ambos", "Ignorado"], larg: 12 }),
      C("concomitante", "Exposição concomitante a ruído e", "marcar", { op: ["Solvente à base de tolueno", "Metais pesados", "Medicamentos ototóxicos", "Gases tóxicos", "Outros"], larg: 12 }),
      outro("concomitante_outro", "Descreva a outra exposição", "concomitante", "Outros"),
      tempoExp(), regime
    ]},
    { titulo: "Sintomas, agravos e afastamento", campos: [
      C("sintomas", "Sintomas", "marcar", { op: ["Zumbido", "Tontura", "Dificuldade para compreensão da fala", "Cefaleia", "Outros"], larg: 12 }),
      outro("sintomas_outro", "Descreva o outro sintoma", "sintomas", "Outros"),
      ...agravosAssoc("Descreva o outro agravo"), ...afastamento, outrosTrab
    ]},
    { titulo: "Conduta e fechamento", campos: [...conduta(null, "Outro", "Descreva a outra conduta"), evolucaoDRT, seObito, cat, cias, descricao()] }
  ]};

  F.mental = { titulo: "Transtornos mentais relacionados ao trabalho", cid: "F99", blocos: [gerais(datasDRT, cidDRT("mental")), ...comuns(false),
    { titulo: "Hábitos e diagnóstico", campos: [
      C("habitos", "Hábitos", "marcar", { op: ["Álcool", "Drogas psicoativas", "Psicofármacos"], larg: 12 }),
      ...tabaco, regime, tempoExp("Tempo de exposição ao fator de risco no trabalho")
    ]},
    { titulo: "Conduta e encaminhamento", campos: [
      ...conduta("Afastamento da situação de desgaste mental", "Outros", "Descreva a conduta"),
      C("caps", "Encaminhado ao CAPS ou serviço especializado?", "chips1", { op: SNI, larg: 6 }), outrosTrab
    ]},
    { titulo: "Fechamento", campos: [evolucaoDRT, seObito, cat, cias, descricao()] }
  ]};

  F.dermatose = { titulo: "Dermatoses ocupacionais", cid: "L98.9", blocos: [gerais(datasDRT, cidDRT("dermatose")), ...comuns(false),
    { titulo: "A dermatose", campos: [
      C("agente_derm", "Agente causador principal", "chips1", { botoes: true, op: ["Cimento", "Borracha", "Plástico", "Solventes orgânicos", "Graxas", "Óleo de corte", "Resinas", "Níquel", "Cosméticos", "Madeiras", "Cromo", "Outros"], larg: 12 }),
      outro("agente_outro", "Especifique o agente", "agente_derm", "Outros"),
      C("local_lesao", "Localização lesão", "marcar", { op: ["Mão", "Membro superior", "Cabeça", "Pescoço", "Tórax", "Abdome", "Membro inferior", "Pé", "Todo o corpo", "Outro"], larg: 12 }),
      outro("local_lesao_outro", "Especifique a localização", "local_lesao"),
      C("teste_epi", "Teste epicutâneo positivo", "chips1", { op: SNI, larg: 6 }), regime, tempoExp()
    ]},
    { titulo: "Agravos associados e afastamento", campos: [...agravosAssoc("Especifique as outras condições"), ...afastamento, outrosTrab] },
    { titulo: "Conduta e fechamento", campos: [...conduta(), evolucaoDRT, seObito, cat, cias, descricao()] }
  ]};

  F.pneumo = { titulo: "Pneumoconioses", cid: "J64", blocos: [gerais(datasDRT, cidDRT("pneumo")), ...comuns(false),
    { titulo: "Agentes de exposição", campos: [
      C("vinculos", "Exposição em mais de um vínculo?", "chips1", { op: SNI, larg: 6 }),
      C("vinculos_quais", "Especificar", "txt", { larg: 6, se: ["vinculos", "Sim"] }),
      C("agentes_pneumo", "Agente de exposição", "chips1", { botoes: true, op: ["Sílica", "Asbesto", "Poeiras de carvão mineral", "Poeiras mistas (silicatos, talco)", "Metais duros (cobalto, titânio, tungstênio)", "Poeiras de abrasivos", "Berílio", "Poeiras orgânicas", "Outro", "Ignorado"], larg: 12 }),
      tempoExp(), regime
    ]},
    { titulo: "Confirmação diagnóstica", campos: [
      C("confirmacao", "Confirmação diagnóstica", "chips1", { botoes: true, op: ["Radiografia de tórax", "Biópsia pulmonar", "Tomografia de tórax de alta resolução", "Outro"], larg: 12 }),
      outro("confirmacao_outro", "Outro exame", "confirmacao"),
      C("funcao_pulm", "Prova de função pulmonar", "chips1", { op: SNI, larg: 6 }),
      C("funcao_res", "Resultado avaliação funcional", "chips1", { op: ["Normal", "Alterada"], larg: 6, se: ["funcao_pulm", "Sim"] }),
      ...tabaco
    ]},
    { titulo: "Agravos e afastamento", campos: [
      C("agravos_assoc", "Agravos associados", "chips1", { botoes: true, op: ["Limitação crônica ao fluxo aéreo", "Tuberculose", "Câncer", "Tireoidite", "Artrite reumatoide", "Outras", "Ignorado"], larg: 12 }),
      outro("agravos_outros", "Outras", "agravos_assoc", "Outras"), outrosTrab
    ]},
    { titulo: "Conduta e fechamento", campos: [
      C("conduta", "Conduta geral", "chips1", { botoes: true, op: ["Nenhum", "Afastamento do agente de risco com mudança de função e/ou posto de trabalho", "Adoção de proteção individual", "Adoção de mudança na organização do trabalho", "Adoção de proteção coletiva", "Afastamento do local de trabalho", "Outro"], larg: 12 }),
      outro("conduta_outro", "Outros", "conduta"), evolucaoDRT, seObito, cat, cias, descricao()
    ]}
  ]};

  F.cancer = { titulo: "Câncer relacionado ao trabalho", cid: "C80", blocos: [gerais(datasDRT, cidDRT("cancer")), ...comuns(false),
    { titulo: "O diagnóstico", campos: [regime, tempoExp()] },
    { titulo: "Exposição ao longo da vida profissional", campos: [
      C("expos_vida", "Exposição na vida profissional a algum agente abaixo?", "chips1", { op: SNI, larg: 12 }),
      C("expos_cancer", "Agentes de exposição", "marcar", { op: ["Asbesto ou amianto", "Sílica livre, arsênico e compostos arsenicais", "Aminas aromáticas", "Benzeno ou seus homólogos tóxicos", "Alcatrão, breu, betume, hulha mineral, parafina e resíduos", "Hidrocarbonetos alifáticos ou aromáticos (derivados halogenados tóxicos)", "Óleos minerais", "Berílio e compostos tóxicos", "Cádmio ou seus compostos", "Cromo ou seus compostos tóxicos", "Compostos de níquel", "Radiações ionizantes", "Radiações não ionizantes", "Hormônios", "Antineoplásicos", "Outros"], larg: 12 }),
      outro("expos_outros", "Especifique outros agentes", "expos_cancer", "Outros")
    ]},
    { titulo: "Tabagismo e outros trabalhadores", campos: [...tabaco, outrosTrab] },
    { titulo: "Fechamento", campos: [
      C("evolucao", "Evolução", "chips1", { botoes: true, op: ["Sem evidência da doença (remissão completa)", "Remissão parcial", "Doença estável", "Doença em progressão", "Fora de possibilidade terapêutica", "Óbito por câncer relacionado ao trabalho", "Óbito por outras causas", "Não se aplica", "Ignorado"], larg: 12 }),
      seObito, cat, cias, descricao()
    ]}
  ]};

  // Distúrbio de voz: Nota Técnica nº 21/2025-CGSAT/DVSAT/SVSA/MS e ficha de notificação/conclusão
  // do e-SUS Sinan 2.5.0 (02/12/2026). As opções atualizadas valem somente para esta ficha.
  const adaptar = (bloco, trocas) => ({ ...bloco, campos: bloco.campos.map(c => trocas[c.nome] ? { ...c, ...trocas[c.nome] } : c) });
  const pessoaVoz = adaptar(pessoa(false), {
    sexo: { op: ["Masculino", "Feminino", "Indeterminado"] },
    gestante: { op: ["1º trimestre", "2º trimestre", "3º trimestre", "Idade gestacional ignorada", "Não", "Não se aplica"] },
    raca: { op: ["Branca", "Preta", "Amarela", "Parda", "Indígena"] },
    escolaridade: { op: ["Pré-escola infantil", "Ensino fundamental incompleto", "Ensino fundamental completo", "Ensino médio incompleto", "Ensino médio completo", "Superior incompleto", "Superior completo", "Não informado", "Não se aplica"] },
    nome_mae: { rotulo: "Nome da filiação 1" }
  });
  pessoaVoz.campos.push(C("nome_filiacao2", "Nome da filiação 2", "txt", { larg: 6, caixaAlta: true }));
  const residenciaVoz = adaptar(residencia, { zona: { op: ["Urbana", "Rural", "Periurbana", "Silvestre"] } });
  const casoVoz = C("caso", "Classificação do caso", "chips1", { op: ["Suspeito", "Confirmado"], obrig: true, larg: 3 });
  const cidVoz = C("cid_diag", "CID-10 específico", "sel", { op: ["R49.0 Disfonia", "R49.1 Afonia", "R49.2 Hipernasalidade e hiponasalidade", "R49.8 Outros distúrbios da voz e os não especificados"], larg: 6 });
  const geraisVoz = gerais([C("dt_evento", "Início sintomas", "data", { obrig: true, larg: 3 })], casoVoz);
  geraisVoz.campos.push(cidVoz);

  F.voz = { titulo: "Distúrbio de voz relacionado ao trabalho", cid: "R49", blocos: [
    geraisVoz, pessoaVoz, residenciaVoz, trabalho(), empresa, principal,
    { titulo: "Sinais, sintomas e histórico vocal", campos: [
      C("sintomas", "Sinais e sintomas", "marcar", { op: ["Rouquidão", "Cansaço ao falar", "Garganta seca", "Esforço para falar", "Falhas na voz", "Perda da voz", "Pigarro", "Instabilidade ou tremor na voz", "Ardor na garganta", "Dor ao falar", "Tensão cervical", "Outro"], larg: 12 }),
      outro("sintomas_outro", "Especifique o outro sinal ou sintoma", "sintomas"),
      C("voz_previos", "Sintomas vocais anteriores?", "chips1", { op: SNI, larg: 4 }),
      C("voz_tratamento", "Tratamento vocal anterior?", "chips1", { op: SNI, larg: 4 }),
      C("voz_reabilitacao", "Reabilitação vocal anterior?", "chips1", { op: SNI, larg: 4 })
    ]},
    { titulo: "Exposição no trabalho", campos: [
      C("risco_ambiente", "Situações de risco no ambiente", "marcar", { op: ["Ruído elevado", "Acústica desfavorável", "Poeira ou fumaça", "Ar seco", "Ventilação inadequada", "Desconforto térmico", "Produtos químicos irritantes", "Outro"], larg: 12 }),
      outro("risco_ambiente_outro", "Especifique a outra situação no ambiente", "risco_ambiente"),
      C("risco_organizacao", "Situações de risco na organização do trabalho", "marcar", { op: ["Sobrecarga vocal", "Jornada prolongada", "Falta de pausas", "Ritmo acelerado ou metas", "Acúmulo de funções", "Postura ou equipamento inadequado", "Difícil acesso à água ou sanitário", "Outro"], larg: 12 }),
      outro("risco_organizacao_outro", "Especifique a outra situação na organização", "risco_organizacao"),
      tempoExp("Tempo exposição às situações de risco"),
      C("tempo_voz_ant", "Tempo em funções anteriores com uso intenso da voz", "tempo", { larg: 6, un: ["Dia", "Mês", "Ano"] })
    ]},
    { titulo: "Relação com o trabalho e fechamento", campos: [
      C("relacao", "Relação com o trabalho evidenciada?", "sel", { op: ["Sim", "Não", "Em investigação"], larg: 6 }),
      cat, cias, descricao()
    ]}
  ]};

  window.FICHAS = F;
})();
