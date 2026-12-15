// Notifica VISAT – Ficha Digital v2 · Motor das fichas
// Monta a ficha a partir de fichas.js, aplica as regras de preenchimento e validação, gera o PDF e envia.
(function () {
  const CFG = window.NOTIFICA_CONFIG, V = window.Validacoes;
  // Canal de envio (serviço de protocolo): ativo no site oficial (GitHub Pages) e na réplica do Posit Connect; desativado em outros endereços
  const params = new URLSearchParams(location.search);
  const oficial = (["tuanypereira02-tech.github.io", "visat-floripa.github.io"].includes(location.hostname) && (params.get("modo") === "oficial" || location.pathname.includes("/site-visat/v2/"))) ||
    location.hostname === "01a21622-b3d6-40e8-d434-347e3a615066.share.connect.posit.cloud";
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!oficial && !local) CFG.urlEnvio = "";
  const chave = new URLSearchParams(location.search).get("agravo") || "at";
  const FICHA = window.FICHAS[chave] || window.FICHAS.at;
  const $ = s => document.querySelector(s);
  const form = $("#ficha"), avisos = $("#avisos");
  const el = (tag, attrs = {}, ...filhos) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
    filhos.flat().forEach(f => e.append(f));
    return e;
  };
  let pdfFinal = null;
  const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  // ---------------- Bases de dados (carregadas sob demanda) ----------------
  const BASES = {};
  const carregar = async nome => {
    if (BASES[nome]) return BASES[nome];
    const arq = { cnesrede: "cnes-florianopolis", cnes: "cnes-atendimento", municipios: "municipios", cbo: "cbo-ocupacoes", cnae: "cnae-sinan", subclasses: "cnae-subclasses", correspondencias: "cnae-correspondencias", cidat: "cid-at", ciddrt: "cid-dart", empresas: "empresas-visat" }[nome];
    try { BASES[nome] = await (await fetch(`${CFG.dados || "data"}/${arq}.json`)).json(); } catch (_) { BASES[nome] = null; }
    return BASES[nome];
  };
  // Converte cada base em pares [código, descrição]
  const frase = s => { const t = String(s || "").toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
  window.VisatFrase = frase;
  const PARES = {
    municipios: b => b.map(r => [r[0], `${r[1]} – ${r[2]}`]),
    cbo: b => b.ocupacoes
  };

  // O campo 26 do e-SUS Sinan usa a classe CNAE 2.0 (NT 21/2025, item 2.27).
  // No Sinan NET, a TB_CNAE fornecida exige a correspondência histórica.
  const esus = FICHA.cnae === "2.0";
  const sistema = esus ? "e-SUS Sinan" : "Sinan NET";
  const prefixoSinan = new RegExp("^" + sistema + " (\\d{5})(?: |$)");
  const codigoSinan = valor => valor.match(prefixoSinan)?.[1] || "";
  const formatarSubclasse = cod => cod.replace(/^(\d{4})(\d)(\d{2})$/, "$1-$2/$3");
  const subclasseCnae = valor => valor.match(/(?:^| · )CNAE (\d{4})-(\d)\/(\d{2})(?: |$)/)?.slice(1).join("") || "";
  const codigosSinan = (sub, corr) => esus ? [sub.slice(0, 5)] : corr?.[sub]?.codigos || [];
  function montarCnae(fiscal, corr, tab) {
    const nomes = new Map(fiscal?.subclasses || []);
    const classes = new Map((tab?.classes || []).map(([c, , d]) => [c, frase(d)]));
    const porCodigo = new Map(), pares = [];
    // A classificação estatística tem duas classes sem subclasse fiscal na base 2.3.
    if (esus) {
      classes.set("47903", "Comércio ambulante e outros tipos de comércio varejista");
      classes.set("70107", "Sedes de empresas e unidades administrativas locais");
    }
    for (const [sub, descricao] of nomes) {
      const principal = "CNAE " + formatarSubclasse(sub) + " – " + descricao;
      const classe = corr?.subclasses?.[sub];
      const codigos = codigosSinan(sub, corr?.subclasses).filter(c => esus || classes.has(c));
      const unica = esus || (classe?.automatico && classe.codigos.length === 1 && codigos.length === 1);
      const opcoes = codigos.map(c => sistema + " " + c + (unica ? "" : " – " + classes.get(c)) + " · " + principal);
      if (!opcoes.length) opcoes.push(principal);
      porCodigo.set(sub, { opcoes, automatica: unica ? opcoes[0] : "" });
      for (const valor of opcoes) pares.push([sub, descricao, codigoSinan(valor), valor]);
      if (esus) {
        const id = sub.slice(0, 5);
        const atividade = sub.endsWith("00") ? " – " + descricao : "";
        porCodigo.set(id, { automatica: sistema + " " + id + atividade });
      }
    }
    // Um código do NET pode representar muitas atividades. Nunca faça a conversão inversa.
    for (const [c, descricao] of classes) {
      const valor = sistema + " " + c + " – " + descricao;
      pares.push([c, descricao, c, valor]);
      porCodigo.set(c, { opcoes: [valor], automatica: valor });
    }
    return { porCodigo, pares };
  }
  let catalogoCnae;
  function carregarCnae() {
    return catalogoCnae ??= Promise.all([carregar("subclasses"), esus ? null : carregar("correspondencias"), esus ? null : carregar("cnae")])
      .then(([fiscal, corr, tab]) => {
        if (!fiscal || (!esus && (!corr || !tab))) catalogoCnae = null;
        return montarCnae(fiscal, corr, tab);
      });
  }
  window.VisatCnae = { carregar: carregarCnae, codigoSinan, formatarSubclasse, subclasseCnae, codigosSinan, sistema, esus };

  // ---------------- Montagem ----------------
  document.title = FICHA.titulo;
  $("#titulo-agravo").textContent = FICHA.titulo.toUpperCase();
  $("#cid-agravo").textContent = `Notificação individual · CID-10 ${FICHA.cid}`;

  function rotulo(c) { return el("span", { class: "rot" }, c.rotulo); }

  // As abreviações são só para leitura. Valores, regras de seleção e PDF usam a opção integral.
  const opcoesCurtas = new Map([
    ["Tomografia de tórax de alta resolução", "TC de tórax de alta resolução"],
    ["Afastamento do agente de risco com mudança de função e/ou posto de trabalho", "Afastamento do risco (troca de posto/função)"],
    ["Adoção de mudança na organização do trabalho", "Mudança na organização do trabalho"],
    ["Adoção de proteção individual", "Proteção individual"],
    ["Adoção de proteção coletiva", "Proteção coletiva"],
    ["Imunoglobulina humana contra hepatite B (HBIG)", "Imunoglobulina anti-hepatite B (HBIG)"],
    ["Jornada de trabalho de mais de 6 horas", "Jornada acima de 6 h"],
    ["Dificuldade para compreensão da fala", "Dificuldade compreensão da fala"],
    ["Sem evidência da doença (remissão completa)", "Remissão completa"],
    ["Sílica livre, arsênico e compostos arsenicais", "Sílica livre, arsênico e seus compostos"],
    ["Alcatrão, breu, betume, hulha mineral, parafina e resíduos", "Alcatrão, breu, betume, hulha, parafina e resíduos"],
    ["Hidrocarbonetos alifáticos ou aromáticos (derivados halogenados tóxicos)", "Hidrocarbonetos halogenados tóxicos"]
  ]);
  function montarOpcao(c, valor, tipo) {
    const curto = opcoesCurtas.get(valor);
    const original = curto ? valor : undefined;
    return el("label", { class: "chip" },
      el("input", { type: tipo, name: c.nome, value: valor, checked: tipo === "radio" && c.valor === valor, "aria-description": original }),
      el("span", { title: original }, curto || valor));
  }

  function montarCampo(c) {
    if (c.tipo === "nada" || (c.fichas && !c.fichas.includes(chave))) return null;
    const attrs = { name: c.nome, required: c.obrig && !c.oculto, maxlength: c.max, inputmode: c.num ? "numeric" : undefined, "data-regra": c.regra, "data-cep": c.cep, "data-caixa-alta": c.caixaAlta, "data-tel": c.tel, "data-causas": c.causas, placeholder: c.placeholder, readonly: c.somenteLeitura, "data-somente-tela": c.somenteTela, autocomplete: "off" };
    let controle;
    switch (c.tipo) {
      case "data": controle = el("input", { ...attrs, type: "date" }); if (c.hoje) controle.value = hojeLocal(); break;
      case "hora": controle = el("input", { ...attrs, type: "time" }); break;
      case "num": controle = el("input", { ...attrs, type: "number", min: c.nome === "quantos" ? 1 : 0 }); break;
      case "area": controle = el("textarea", { ...attrs, rows: 3 }); break;
      case "idade": controle = el("output", { name: c.nome, class: "calc" }, "—"); break;
      case "sel":
        controle = el("select", attrs, el("option", { value: "" }, c.vazio || "Selecione"), c.op.map(o => el("option", {}, o)));
        if (c.valor) controle.value = c.valor; break;
      case "tempo":
        controle = el("div", { class: "tempo" },
          el("input", { name: c.nome, type: "number", min: 0, inputmode: "numeric" }),
          el("select", { name: c.nome + "_un", "data-unidade": "" }, el("option", { value: "" }), (c.un || ["Hora", "Dia", "Mês", "Ano"]).map(u => el("option", { value: u }, u))));
        break;
      case "lista":
        controle = el("input", { ...attrs, value: c.valor, list: "dl-" + c.nome, "data-base": c.base, "data-alvo": c.alvo, "data-uf": c.uf, autocomplete: "off", placeholder: "Digite para buscar" });
        controle.after; break;
      case "cid":
        controle = el("div", { class: "cid" },
          el("input", { ...attrs, "data-cid": c.at || c.ficha || "livre", list: "dl-" + c.nome, autocomplete: "off", placeholder: "Código ou nome" }),
          el("small", { class: "cid-info", id: "info-" + c.nome }));
        break;
      case "marcar":
      case "itens": {
        // Seleção por botões marcáveis (padrão visual do portal VISAT)
        const ops = c.itens || c.op;
        const botoes = ops.map(o => montarOpcao(c, o, "checkbox"));
        if (c.outro) botoes.push(el("label", { class: "chip" }, el("input", { type: "checkbox", name: c.nome, value: "Outro", "data-outro": c.nome }), el("span", {}, "Outro")));
        const fs = el("fieldset", { class: `c${c.larg || 12} chips`, "data-max": c.max, "data-nome": c.nome, "data-se": c.se && c.se.join("=") },
          el("legend", {}, c.rotulo), el("div", { class: "grade-chips" }, botoes));
        if (c.outro) fs.append(el("input", { name: c.nome + "__outro", class: "outro", placeholder: "Especificar outro", hidden: true }));
        if (c.op && c.itens) { // itens com resultado (ex.: exames): uma escolha por item
          fs.replaceChildren(el("legend", {}, c.rotulo), ...c.itens.map((it, i) => el("div", { class: "linha-res" }, el("span", {}, it),
            el("select", { name: `${c.nome}__${i}`, "data-item": it }, el("option", { value: "" }), c.op.map(o => el("option", {}, o))))));
        }
        return fs;
      }
      case "chips1":
        if (c.causas && window.VISAT_CAUSAS) c.op = [...new Set([...window.VISAT_CAUSAS.map(l => l[0]), "Outro"])];
        if (!c.botoes) { // escolha única em lista suspensa, como nas fichas aprovadas
          controle = el("select", attrs, el("option", { value: "" }, "Selecione"), c.op.map(o => el("option", {}, o)));
          if (c.valor) controle.value = c.valor; break;
        }
        return el("fieldset", { class: `c${c.larg || 12} chips`, "data-nome": c.nome, "data-se": c.se && c.se.join("=") }, el("legend", {}, c.rotulo),
          el("div", { class: "grade-chips" }, c.op.map(o => montarOpcao(c, o, "radio"))));
      default: controle = el("input", attrs);
        if (c.valor) controle.value = c.valor;
    }
    const lab = el("label", { class: `c${c.larg || 12}${c.oculto ? " oculto" : ""}`, "data-se-marcado": c.seMarcado && c.seMarcado.join("="), "data-se": c.se && c.se.join("="), "data-se-inicio": c.seInicio && c.seInicio.join("="), "data-se-em": c.seEm && `${c.seEm[0]}=${c.seEm[1].join("|")}` }, rotulo(c), controle);
    // O modelo do PDF usa os rótulos originais para identificar os campos de município.
    if (c.rotuloPdf) lab.dataset.rotuloPdf = c.rotuloPdf;
    if (c.tipo === "lista" || c.tipo === "cid") lab.append(el("datalist", { id: "dl-" + c.nome }));
    return lab;
  }

  FICHA.blocos.forEach(b => {
    const grade = el("div", { class: "grade" }, b.campos.map(montarCampo).filter(Boolean));
    // Na tela, a contratante continua na mesma grade do empregador.
    const vinculo = form.elements.terceirizada;
    if (vinculo && b.se?.[0] === "terceirizada" && grade.querySelector('[name="nome_principal"]')) {
      const rotulos = {nome_principal:"Nome da contratante", cnpj_principal:"CNPJ da contratante", cnae_principal:"CNAE da contratante"};
      const destino = vinculo.closest(".grade");
      for (const campo of [...grade.children]) {
        const nome = campo.querySelector("input").name;
        const rot = campo.querySelector(".rot");
        campo.dataset.se = b.se.join("=");
        campo.dataset.grupoPdf = b.titulo;
        campo.dataset.rotuloPdf = rot.textContent;
        rot.textContent = rotulos[nome] || rot.textContent;
        destino.append(campo);
      }
      return;
    }
    const cns = grade.querySelector('input[name="cns"]');
    if (cns) {
      const consulta = el("a", {
        class: "consulta-cadsus", href: "https://cadastro.saude.gov.br/", target: "_blank", rel: "noopener noreferrer"
      }, "Consultar CADSUS");
      const mae = grade.querySelector('input[name="nome_mae"]');
      (mae || cns).closest("label").after(consulta);
    }
    // O PDF identifica a seção pelo nome original da ficha.
    const tituloTela = b.titulo === "Exames do acidentado (data zero)" ? "Exames do acidentado" : b.titulo;
    form.insertBefore(el("section", { class: "bloco", "data-se": b.se && b.se.join("="), "data-titulo-pdf": b.titulo }, el("h2", {}, tituloTela), grade), $("#avisos"));
  });

  // Blocos da ficha: índice horizontal com atalhos para as seções visíveis.
  const indice = el("nav", { class: "indice-blocos", "aria-label": "Blocos da ficha" },
    el("strong", { class: "indice-titulo" }, "Blocos da ficha"));
  const alternarIndice = el("button", {
    type: "button", class: "indice-alternar", "aria-controls": "indice-lista", "aria-expanded": "false"
  }, "Ver todos");
  const listaIndice = el("div", { id: "indice-lista", class: "indice-lista" });
  indice.append(alternarIndice, listaIndice);
  form.before(indice);

  function expandirIndice(aberto) {
    alternarIndice.setAttribute("aria-expanded", String(aberto));
    alternarIndice.textContent = aberto ? "Recolher" : "Ver todos";
  }
  alternarIndice.addEventListener("click", () => expandirIndice(alternarIndice.getAttribute("aria-expanded") !== "true"));

  const secoes = [...form.querySelectorAll("section.bloco")];
  const atalhos = new Map();
  function marcarSecao(secao) {
    const atalho = atalhos.get(secao);
    if (!atalho || atalho.hidden) return;
    listaIndice.querySelector("[aria-current]")?.removeAttribute("aria-current");
    atalho.setAttribute("aria-current", "location");
  }
  // Manter a descrição completa no bloco e encurtar apenas os atalhos sem espaço.
  const nomesCurtos = {
    "Pessoa notificada": "Pessoa",
    "Dados de residência": "Residência",
    "Trabalho da pessoa notificada": "Trabalho",
    "Empresa ou empregador": "Empregador",
    "Fatores que contribuíram": "Fatores",
    "Proteção e vacinação": "EPI e vacinas",
    "Exames do acidentado": "Exames iniciais",
    "Pessoa-fonte, exames e conduta": "Pessoa-fonte",
    "Sinais, sintomas e diagnóstico": "Sinais e sintomas",
    "Exposição no trabalho e agravos": "Exposição",
    "Conduta e fechamento": "Fechamento",
    "A exposição ao ruído": "Ruído",
    "Sintomas, agravos e afastamento": "Sintomas",
    "Hábitos e diagnóstico": "Hábitos",
    "Conduta e encaminhamento": "Conduta",
    "Agravos associados e afastamento": "Agravos",
    "Agentes de exposição": "Agentes",
    "Confirmação diagnóstica": "Confirmação",
    "Agravos e afastamento": "Agravos",
    "Exposição ao longo da vida profissional": "Exposição",
    "Tabagismo e outros trabalhadores": "Tabagismo",
    "Sinais, sintomas e histórico vocal": "Sinais e sintomas",
    "Exposição no trabalho": "Exposição"
  };
  const nomesIndice = {
    "Exames do acidentado": "Exames acidentado",
    "A lesão": "Lesão",
    "O acidente": "Acidente",
    "Fatores que contribuíram": "Fatores contribuintes",
    "Dados de residência": "Dados residência",
    "Trabalho da pessoa notificada": "Trabalho pessoa notificada"
  };
  function ajustarNomes(botoes) {
    const visiveis = botoes.filter(b => b.clientWidth && b.title);
    for (const b of visiveis) {
      const nome = nomesIndice[b.title] || b.title;
      if (b.textContent !== nome) b.textContent = nome;
    }
    const longos = visiveis.filter(b => b.scrollWidth > b.clientWidth);
    for (const b of longos) b.textContent = nomesCurtos[b.title];
  }
  const larguraAtalhos = new ResizeObserver(entradas => ajustarNomes(entradas.map(e => e.target)));
  document.fonts.ready.then(() => ajustarNomes([...atalhos.values()]));
  secoes.forEach(secao => {
    const titulo = secao.querySelector("h2");
    const atalho = el("button", { type: "button" }, nomesIndice[titulo.textContent] || titulo.textContent);
    atalho.addEventListener("click", () => {
      marcarSecao(secao);
      expandirIndice(false);
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
      secao.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    atalhos.set(secao, atalho);
    listaIndice.append(atalho);
    if (nomesCurtos[titulo.textContent]) {
      atalho.title = titulo.textContent;
      larguraAtalhos.observe(atalho);
    }
  });

  // Em celulares, encurte só os títulos longos. A coleta continua usando o texto original.
  const textosMoveis = new Map([
    ["Trabalho da pessoa notificada", "Trabalho"],
    ["Exposição ao longo da vida profissional", "Exposição profissional"],
    ["Tabagismo e outros trabalhadores", "Tabagismo e equipe"],
    ["Fatores que contribuíram", "Fatores contribuintes"],
    ["Exposição no trabalho e agravos", "Exposição e agravos"],
    ["Agravos associados e afastamento", "Agravos e afastamento"],
    ["Sintomas, agravos e afastamento", "Sintomas e afastamento"],
    ["Sinais, sintomas e diagnóstico", "Sintomas e diagnóstico"],
    ["Sinais, sintomas e histórico vocal", "Histórico vocal e sintomas"],
    ["Pessoa-fonte, exames e conduta", "Pessoa-fonte e conduta"],
    ["Situações de risco na organização do trabalho", "Riscos na organização do trabalho"],
    ["Exposição na vida profissional a algum agente abaixo?", "Exposição ocupacional a estes agentes?"],
    ["Tempo em funções anteriores com uso intenso da voz", "Tempo de uso vocal intenso em cargos anteriores"],
    ["Tempo de exposição ao fator de risco no trabalho", "Tempo de exposição ao risco ocupacional"],
    ["Descrição sumária do acidente e observações", "Resumo do acidente e observações"],
    ["Local de atuação (unidade, setor ou órgão)", "Unidade, setor ou órgão de atuação"],
    ["Outros trabalhadores com a mesma doença?", "Colegas com a mesma doença?"],
    ["Especifique a outra situação no ambiente", "Outro risco no ambiente"],
    ["Especifique a outra situação na organização", "Outro risco na organização"]
  ]);
  const celular = matchMedia("(max-width: 540px)");
  const abreviar = [];
  for (const item of form.querySelectorAll(".bloco > h2, .rot, legend")) {
    const nome = item.textContent, curto = textosMoveis.get(nome);
    if (!curto) continue;
    if (!item.matches("h2")) item.parentElement.dataset.rotuloPdf ||= nome;
    abreviar.push(() => {
      item.textContent = celular.matches ? curto : nome;
      if (celular.matches) item.title = nome;
      else item.removeAttribute("title");
    });
  }
  const ajustarTitulos = () => abreviar.forEach(fn => fn());
  celular.addEventListener?.("change", ajustarTitulos);
  ajustarTitulos();

  function atualizarIndice() {
    for (const [secao, atalho] of atalhos) atalho.hidden = secao.hidden;
    const visiveis = secoes.filter(secao => !secao.hidden);
    visiveis.forEach((secao, i) => { atalhos.get(secao).dataset.ordem = i + 1; });
    if (!listaIndice.querySelector("[aria-current]:not([hidden])")) marcarSecao(visiveis[0]);
  }

  // Na abertura, a altura da tela não determina qual bloco fica marcado.
  atualizarIndice();
  let quadroIndice = 0;
  function acompanharRolagem() {
    quadroIndice = 0;
    if (form.hidden) return;
    const visiveis = secoes.filter(secao => !secao.hidden);
    let atual = visiveis[0];
    if (window.scrollY > 0) {
      const referencia = Math.min(120, window.innerHeight * 0.15);
      for (const secao of visiveis) {
        if (secao.getBoundingClientRect().top > referencia) break;
        atual = secao;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        atual = visiveis[visiveis.length - 1];
      }
    }
    marcarSecao(atual);
  }
  window.addEventListener("scroll", () => {
    if (!quadroIndice) quadroIndice = requestAnimationFrame(acompanharRolagem);
  }, { passive: true });
  form.addEventListener("change", () => setTimeout(atualizarIndice, 0));
  setTimeout(atualizarIndice, 0);

  // ---------------- Condicionais ----------------
  function valor(nome) { const c = form.elements[nome]; return c ? (c.value || "") : ""; }
  form.addEventListener("change", e => { const o = e.target.dataset.outro; if (o) { const t = form.elements[o + "__outro"]; t.hidden = !e.target.checked; if (!e.target.checked) t.value = ""; } });
  // “Nenhum” exclui outras condutas. Vale sempre a última escolha antes de atualizar os campos dependentes.
  form.addEventListener("change", ({ target }) => {
    if (target.name !== "conduta" || target.type !== "checkbox" || !target.checked) return;
    for (const item of form.querySelectorAll('input[name="conduta"]:checked')) {
      if (item !== target && (item.value === "Nenhum" || target.value === "Nenhum")) item.checked = false;
    }
  });
  if (form.elements.expos_vida) {
    const exposicao = form.elements.expos_vida;
    const agentes = form.querySelectorAll('input[name="expos_cancer"]');
    form.addEventListener("change", ({ target }) => {
      if (target.name === "expos_cancer" && target.checked) exposicao.value = "Sim";
      if (target === exposicao && exposicao.value !== "Sim") {
        agentes.forEach(agente => { agente.checked = false; });
      }
    });
  }

  function condicionais() {
    form.querySelectorAll("[data-se],[data-se-inicio],[data-se-em],[data-se-marcado]").forEach(b => {
      let mostra = true;
      if (b.dataset.seMarcado) { const [n, v] = b.dataset.seMarcado.split("="); mostra = !!form.querySelector(`input[name="${n}"][value="${v}"]:checked`); }
      if (b.dataset.se) { const [n, v] = b.dataset.se.split("="); mostra = valor(n) === v; }
      if (b.dataset.seInicio) { const [n, v] = b.dataset.seInicio.split("="); mostra = valor(n).startsWith(v); }
      if (b.dataset.seEm) { const [n, v] = b.dataset.seEm.split("="); mostra = v.split("|").includes(valor(n)); }
      if (b.hidden === !mostra) return;
      b.hidden = !mostra;
      if (mostra) {
        // Ao reabrir um campo de tempo, restaurar o padrão sem reaproveitar a duração anterior.
        const unidade = b.querySelector("select[data-unidade]");
        if (unidade && !unidade.value && unidade.querySelector('option[value="Ano"]')) {
          unidade.value = "Ano";
          b.querySelector(".tempo input").dispatchEvent(new Event("input"));
        }
        return;
      }
      for (const x of b.querySelectorAll("input,select,textarea")) {
        if (x.type === "radio" || x.type === "checkbox") x.checked = false;
        else x.value = "";
        marcar(x, "");
        delete x.dataset.codigo;
        for (const nome of [x.dataset.alvo, x.dataset.uf]) {
          if (nome && form.elements[nome]) form.elements[nome].value = "";
        }
        if (x.dataset.base) {
          x.dispatchEvent(new Event("visat:fechar-sugestoes"));
          x.dispatchEvent(new Event("input"));
        }
      }
    });
  }
  // Distribui os campos visíveis respeitando os grupos que devem ficar juntos.
  const medida = document.createElement("canvas").getContext("2d");
  const fixos = {cpf:3,cns:3,nome_mae:6,tipo:3,mun_ocor:6,quantos:3,dt_atendimento:3,mun_atend:4,us_atendimento:5};
  function textoSelecionado(c) {
    if (!c?.value) return "";
    if (c.tagName === "SELECT") return c.selectedOptions[0]?.textContent || "";
    return c.matches("input[data-base],input[data-cid],input[role=combobox],input[name=nome_empresa],input[name=nome_principal]") ? c.value : "";
  }
  function larguraTexto(c, valor) {
    if (!valor) return 0;
    const estilo = getComputedStyle(c);
    medida.font = estilo.fontWeight+" "+estilo.fontSize+" "+estilo.fontFamily;
    return Math.ceil(medida.measureText(estilo.textTransform === "uppercase" ? valor.toUpperCase() : valor).width) + 46;
  }
  function balancear() {
    const grande = matchMedia("(min-width:900px)").matches;
    const colunas = grande ? 12 : matchMedia("(min-width:560px)").matches ? 2 : 1;
    const planos = [];
    for (const g of form.querySelectorAll(".grade")) {
      if (!g.clientWidth) continue;
      const estilo = getComputedStyle(g), espaco = parseFloat(estilo.columnGap) || 0;
      const unidade = (g.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight) + espaco) / colunas;
      const bio = !!g.querySelector('[data-nome="tipo_exp"]');
      const acidente = !!g.querySelector('input[name="mun_ocor"]');
      let usados = 0, anterior;
      function fechar() {
        if (anterior) anterior.n += colunas - usados;
        usados = 0; anterior = null;
      }
      for (const x of g.children) {
        if (x.hidden || x.classList.contains("oculto") || getComputedStyle(x).display === "none") continue;
        const c = x.matches("label") ? x.querySelector("input,select") : null;
        const nome = c?.name;
        const base = Number(x.className.match(/\bc(\d+)\b/)?.[1] || 12);
        const texto = textoSelecionado(c), largura = larguraTexto(c, texto);
        const fixo = grande && (nome === "hora_acidente" ? (bio ? 4 : 3) :
          bio && nome === "local" ? 8 : nome === "tipo" && !acidente ? 0 : fixos[nome]);
        const minimo = grande ? base : base <= 4 ? 1 : colunas;
        const n = fixo || Math.min(colunas, Math.max(minimo, Math.ceil((largura+espaco)/unidade)));
        if (usados+n>colunas || ["cpf","hora_acidente","dt_atendimento","nome_principal"].includes(nome)) fechar();
        anterior = {x,n};
        planos.push(anterior);
        usados += n;
        if (usados === colunas) fechar();
      }
      fechar();
    }
    for (const {x,n} of planos) {
      const span = "span "+(n*12/colunas);
      if (x.style.gridColumn !== span) x.style.gridColumn = span;
    }
  }
  let reb = 0;
  function reagendar() {
    cancelAnimationFrame(reb);
    reb = requestAnimationFrame(balancear);
  }
  form.addEventListener("change", () => { condicionais(); reagendar(); });
  form.addEventListener("input", e => {
    if (!e.isTrusted || !e.target.value) reagendar();
  });
  form.addEventListener("focusout", reagendar);
  condicionais(); balancear();
  addEventListener("resize", reagendar);
  document.fonts.ready.then(reagendar);
  new MutationObserver(registros => {
    if (registros.some(r => r.target.matches(".bloco,.grade > *,input[data-cid]"))) reagendar();
  }).observe(form, {subtree:true, attributes:true, attributeFilter:["class","hidden","data-cid-ok"]});

  // ---------------- Idade ----------------
  function idade() {
    // O rótulo pede a idade de hoje. A comparação das durações usa a data do evento.
    const nasc = form.elements.dt_nascimento;
    const i = nasc?.value && !erroData(nasc) ? V.idadeEmAnos(nasc.value) : null;
    if (form.elements.idade) form.elements.idade.value = i === null ? "—" : i + (i === 1 ? " Ano" : " Anos");
  }
  form.elements.dt_nascimento?.addEventListener("input", idade);

  // O clique no rótulo precede a ativação nativa do botão de escolha única.
  function desmarcarOpcao(e, opcao) {
    if (!opcao?.checked || opcao.disabled) return;
    // Na ficha de óbito, a evolução já vem definida e é a única opção.
    if (opcao.defaultChecked && form.elements[opcao.name] === opcao) return;
    e.preventDefault();
    opcao.focus({preventScroll:true});
    opcao.checked = false;
    opcao.dispatchEvent(new Event("input", {bubbles:true}));
    opcao.dispatchEvent(new Event("change", {bubbles:true}));
  }
  form.addEventListener("click", e => {
    if (e.target.matches("input")) return;
    desmarcarOpcao(e, e.target.closest("label.chip")?.querySelector('input[type="radio"]'));
  });
  form.addEventListener("keydown", e => {
    if (e.key === " " && !e.repeat && e.target.matches('.chip input[type="radio"]')) {
      desmarcarOpcao(e, e.target);
    }
  });

  // A seta direita percorre a ficha sem alterar datas nem escolher opções.
  // No meio de um texto, a seta continua movendo o cursor.
  const camposDaGrade = ".bloco .grade :is(input,select,textarea)[name]";
  form.addEventListener("keydown", e => {
    if (e.key !== "ArrowRight" || e.defaultPrevented || e.isComposing ||
        e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const origem = e.target;
    if (!origem.matches(camposDaGrade)) return;
    if (origem.selectionStart != null && origem.selectionStart < origem.value.length) return;
    e.preventDefault();
    const campos = [...form.querySelectorAll(camposDaGrade)];
    const proximo = campos.slice(campos.indexOf(origem) + 1).find(c =>
      c.tabIndex >= 0 && !c.matches(":disabled,[readonly],[type=hidden]") &&
      !c.closest("[hidden],.oculto,[inert]") && c.getClientRects().length &&
      getComputedStyle(c).visibility === "visible");
    if (!proximo) return;
    origem.dispatchEvent(new Event("visat:fechar-sugestoes"));
    proximo.focus();
    if (proximo.selectionStart != null) proximo.setSelectionRange(proximo.value.length, proximo.value.length);
  });

  // ---------------- Limite de marcações ----------------
  form.querySelectorAll("fieldset[data-max]").forEach(f => f.addEventListener("change", e => {
    if (f.querySelectorAll("input:checked").length > +f.dataset.max) e.target.checked = false;
  }));

  // ---------------- Listas (CNES, municípios, CBO, CNAE) ----------------
  const normal = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const ordemAlfabetica = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
  // Os mesmos nove municípios da base regional do portal, em códigos de seis dígitos.
  const entorno = new Set(["421660","421190","420230","421570","420600","420120","420060","421725"]);
  function prioridadeMunicipio(codigo) {
    if (codigo === "420540") return 0;
    if (entorno.has(codigo)) return 1;
    return codigo.startsWith("42") ? 2 : 3;
  }
  // O CNES identifica o serviço. Guarde também o IBGE para ordenar a cada busca.
  let listaServicos;
  function servicos() {
    return listaServicos ??= Promise.all([carregar("cnes"), carregar("cnesrede")]).then(([geral, rede]) => {
      const porCodigo = new Map((geral || []).map(([id,nome,ibge]) => [id, [id,nome,ibge]]));
      for (const [id,nome] of rede || []) porCodigo.set(id, [id, nome.split(" · ")[0], "420540"]);
      return [...porCodigo.values()];
    });
  }
  const cidadeDoCnes = c => c.name === "unidade" ? form.elements.mun_notif : form.elements.mun_atend;
  // O nome digitado à mão só identifica o município se não houver homônimos.
  function municipioManual(texto) {
    const codigo = texto.match(/^(\d{6})\d?$/)?.[1];
    if (codigo) return BASES.municipios?.find(([id]) => id === codigo);
    if (!texto) return;
    const [, nome, uf] = texto.match(/^(.+?)(?:\s*[-–/]\s*([a-z]{2}))?$/);
    const cidades = BASES.municipios?.filter(([,n,u]) => normal(n) === nome && (!uf || normal(u) === uf));
    if (cidades?.length === 1) return cidades[0];
  }
  function municipioDoServico(campo) {
    if (campo.dataset.base !== "cnes") return "";
    const texto = normal(cidadeDoCnes(campo)?.value).trim();
    return texto.match(/\((\d{6})\d?\)$/)?.[1] || municipioManual(texto)?.[0] || "";
  }
  function compararLocal(municipio, a, b) {
    return municipio ? Number(b === municipio) - Number(a === municipio) : 0;
  }
  const siglaCentro = s => s.replace(/^(centro de saude|posto de saude|unidade basica de saude|ubs)\b/, "cs");
  const codigoCnes = valor => /^\d{7}$/.test(valor.trim()) ? valor.trim() : valor.match(/\S\s+\((\d{7})\)\s*$/)?.[1] || "";
  const buscaLista = (base, valor) => {
    const termo = normal(valor).trim();
    if (base === "cnae" && /^[\d./\s-]+$/.test(termo)) return V.soDigitos(termo);
    return base === "cbo" && /^[\d.\s-]+$/.test(termo) ? V.soDigitos(termo) : termo;
  };
  form.querySelectorAll("input[data-base]").forEach(inp => {
    const dl = document.getElementById(inp.getAttribute("list"));
    const base = inp.dataset.base, ehMunicipio = base === "municipios", ehCnes = base === "cnes";
    const alvo = inp.dataset.alvo && form.elements[inp.dataset.alvo];
    let pares = null, revisao = 0;
    function gravarCodigo(codigo) {
      inp.dataset.codigo = codigo;
      if (alvo) alvo.value = codigo;
    }
    function avisoLista(texto) {
      const lab = inp.closest("label");
      let aviso = lab.querySelector(".aviso-lista");
      if (!texto) { aviso?.remove(); return; }
      if (!aviso) { aviso = el("small",{class:"aviso-auto aviso-lista",role:"status"}); lab.append(aviso); }
      aviso.textContent = texto;
    }
    if (ehCnes) {
      const cidade = cidadeDoCnes(inp);
      const chaveCidade = () => municipioDoServico(inp) || normal(cidade.value).trim();
      let anterior = chaveCidade();
      cidade.addEventListener("change", async () => {
        const atual = chaveCidade();
        if (anterior === atual) return;
        const pedido = ++revisao, valor = inp.value;
        anterior = atual;
        dl.replaceChildren();
        inp.dispatchEvent(new Event("visat:fechar-sugestoes"));
        const codigo = codigoCnes(valor);
        if (!codigo) return;
        const registro = (pares || await servicos()).find(([id]) => id === codigo);
        if (pedido !== revisao || inp.value !== valor) return;
        const municipio = municipioDoServico(inp);
        if (!atual || (registro && municipio && registro[2] !== municipio)) {
          inp.value = "";
          gravarCodigo("");
          avisoLista("");
          inp.dispatchEvent(new Event("change", {bubbles:true}));
        } else if (registro) avisoLista("");
      });
    }
    inp.addEventListener("input", async () => {
      const pedido = ++revisao;
      if (base === "cnae") gravarCodigo(codigoSinan(inp.value));
      if (ehCnes) gravarCodigo(codigoCnes(inp.value));
      if (inp.name === "mun_ocor" && !inp.value) gravarCodigo("");
      if (inp.dataset.abrindo !== "1") avisoLista("");
      let t = buscaLista(base, inp.dataset.busca || inp.value); delete inp.dataset.busca;
      if (t.length < (ehMunicipio || ehCnes ? 1 : 2)) { dl.replaceChildren(); return; }
      if (base === "cnae" && !pares) pares = (await carregarCnae()).pares;
      if (!pares) {
        const dados = base === "cnes" ? await servicos() : await carregar(base);
        if (!dados) return;
        pares = base === "cnes" ? dados : PARES[base](dados);
      }
      if (pedido !== revisao) return;
      const municipio = municipioDoServico(inp);
      const inicio = t.replace(/\s+/g, " ");
      if (base === "cnes") t = siglaCentro(t);
      // Busca pelo início das palavras (ex.: "ner" → NEREU RAMOS)
      const termos = t.split(/[^a-z0-9]+/).filter(Boolean);
      if (!termos.length) { dl.replaceChildren(); return; }
      const casa = d => {
        const nome = normal(d), p = nome.split(/[^a-z0-9]+/);
        if (base === "cnes" && siglaCentro(nome) !== nome) p.push("cs");
        return termos.every(x => p.some(w => w.startsWith(x)));
      };
      // Dentro do município, o início do nome vem antes de palavras no meio dele.
      const prefixo = base === "cbo" || ehMunicipio || ehCnes ? inicio : "";
      const prioridade = nome => prefixo && normal(nome).startsWith(prefixo) ? 1 : 0;
      const compativel = codigo => inp.visatCnaes?.has(codigo) ? 2 :
        base === "cnae" && codigo.length === 5 ? 1 : 0;
      const porCnes = ehCnes && /^\d+$/.test(t);
      const achados = pares.filter(([c, d, classe]) => c.startsWith(t) ||
        (base === "cnae" && classe === t && inp.visatCnaes?.has(c)) || (!porCnes && casa(d)))
        .sort(([ca, a, ma], [cb, b, mb]) =>
          compararLocal(municipio, ma, mb) || compativel(cb) - compativel(ca) ||
          (ehMunicipio ? prioridadeMunicipio(ca) - prioridadeMunicipio(cb) : 0) ||
          prioridade(b) - prioridade(a) || ordemAlfabetica.compare(a, b) || ordemAlfabetica.compare(ca, cb))
        .slice(0, prefixo.length >= 4 ? 100 : 30);
      dl.replaceChildren(...achados.map(([c, d, , rotulo]) => el("option", { value: base === "cnae" ? rotulo : `${d} (${c})` })));
    });
    inp.addEventListener("change", async () => {
      const valor = inp.value, pedido = revisao;
      avisoLista("");
      if (ehCnes) {
        const codigo = codigoCnes(valor);
        gravarCodigo(codigo);
        if (!codigo) return;
        const registro = (pares || await servicos()).find(([id]) => id === codigo);
        if (pedido !== revisao || inp.value !== valor) return;
        if (!registro) { avisoLista("CNES ausente da lista local. Confira o código informado."); return; }
        inp.value = registro[1] + " (" + codigo + ")";
        const municipio = municipioDoServico(inp);
        if (municipio && registro[2] !== municipio) avisoLista("Este serviço pertence a outro município. Confira a seleção.");
        return;
      }
      if (base === "cnae") {
        const termo = buscaLista(base, valor);
        gravarCodigo(codigoSinan(valor));
        if (!/^(?:\d{5}|\d{7})$/.test(termo)) return;
        const item = (await carregarCnae()).porCodigo.get(termo);
        if (pedido !== revisao || inp.value !== valor) return;
        if (!item) { avisoLista("Confira o código ou escolha uma atividade na lista."); return; }
        if (!item.automatica) { avisoLista("Confira a correspondência do CNAE na lista."); return; }
        inp.value = item.automatica;
        gravarCodigo(codigoSinan(inp.value));
        return;
      }
      const m = valor.match(/\((\d+)\)\s*$/);
      gravarCodigo(m ? m[1] : "");
      if (m && inp.dataset.uf && form.elements[inp.dataset.uf]) { const uf = inp.value.match(/–\s*([A-Z]{2})\s*\(/); if (uf) form.elements[inp.dataset.uf].value = uf[1]; }
      if (m || !valor.trim()) return;
      const termo = buscaLista(base, valor);
      if (ehMunicipio && inp.name !== "mun_emp") {
        if (!BASES.municipios) await carregar(base);
        if (pedido !== revisao || inp.value !== valor || !BASES.municipios) return;
        const cidade = municipioManual(termo);
        if (!cidade) { avisoLista("Confira o município e a UF ou selecione uma opção da lista."); return; }
        gravarCodigo(cidade[0]);
        if (inp.dataset.uf) form.elements[inp.dataset.uf].value = cidade[2];
      } else if (base === "cbo" && /^\d{6}$/.test(termo)) {
        const ocupacoes = pares || (await carregar(base))?.ocupacoes;
        if (pedido !== revisao || inp.value !== valor || !ocupacoes) return;
        const ocupacao = ocupacoes.find(([id]) => id === termo);
        if (!ocupacao) { avisoLista("CBO ausente da lista local. Confira o código informado."); return; }
        inp.value = ocupacao[1] + " (" + termo + ")";
        gravarCodigo(termo);
      }
    });
  });

  // ---------------- CID-10 (tabela DATASUS e base LDRT/CELK da VISAT) ----------------
  const faixa = (cod, ini, fim) => { const c = cod.replace(".", ""); return c.slice(0, ini.length) >= ini && c.slice(0, fim.length) <= fim; };
  // Aceita a subcategoria com ou sem ponto, sem descartar dígitos a mais.
  const normalizarCid = texto => texto.trim().replace(/^([a-z]\d{2})(\d)(?=\s|$)/i, "$1.$2");
  async function listaCid(tipo) {
    if (tipo === "causa" || tipo === "lesao") { const b = await carregar("cidat"); return b ? b[tipo].map(([c, d]) => ({ c, d })) : []; }
    const b = await carregar("ciddrt"); if (!b) return [];
    if (tipo === "livre") return b.cid;
    return b.cid.filter(r => (r.f || []).includes(tipo));
  }
  async function checarCid(inp) {
    const tipo = inp.dataset.cid, info = document.getElementById("info-" + inp.name);
    const valorInicial = inp.value;
    const texto = normalizarCid(valorInicial);
    const cod = texto.match(/^[a-z]\d{2}(?:\.\d)?(?=\s|$)/i)?.[0].toUpperCase();
    info.textContent = ""; inp.dataset.cidOk = "";
    if (!cod) return;
    const lista = await listaCid(tipo);
    if (inp.value !== valorInicial) return;
    const r = lista.find(x => x.c === cod);
    inp.value = r ? cod + " " + r.d : cod + texto.slice(cod.length);
    if (tipo === "causa" || tipo === "lesao") {
      inp.dataset.cidOk = r ? "1" : "";
      info.textContent = r ? "" : "Código não encontrado na CID-10 para este campo.";
      return;
    }
    if (tipo === "livre") { inp.dataset.cidOk = "1"; return; }
    const b = BASES.ciddrt, faixas = b?.fichas[tipo]?.faixas;
    if (!faixas) { info.textContent = "Lista de CID indisponível. Tente novamente."; return; }
    const noEscopo = faixas.some(([i, f]) => faixa(cod, i, f));
    if (!noEscopo) { info.textContent = `CID fora do escopo desta ficha (${faixas.map(f => f[0] === f[1] ? f[0] : f.join("–")).join(", ")}).`; return; }
    inp.dataset.cidOk = "1";
    if (!r) { info.textContent = "Código ausente da lista local. Confira o CID informado."; return; }
    if (r.l) {
      const ag = (r.a || []).map(i => b.agentes[i]).slice(0, 3).join("; ");
      info.textContent = `Consta da LDRT (cap. ${r.cap}, p. ${r.p})${ag ? " · Agentes: " + ag : ""}`;
    } else if (tipo === "voz") {
      // A NT 21/2025 define o R49 e remete o agravo à LDRT (Lista B, cap. X): o aviso de fora da LDRT não se aplica.
      info.textContent = r.d + " · CID do escopo, conforme a Nota Técnica nº 21/2025 (MS).";
    } else info.textContent = r.d + " · Atenção: CID do escopo, mas fora da LDRT.";
  }
  const checarEMarcar = async inp => { await checarCid(inp); marcar(inp, erroDoCampo(inp)); };
  form.querySelectorAll("input[data-cid]").forEach(inp => {
    const dl = document.getElementById(inp.getAttribute("list"));
    const info = document.getElementById("info-" + inp.name);
    inp.addEventListener("input", async () => {
      // Ao reabrir as sugestões sem editar, a explicação ainda é do CID selecionado.
      if (inp.dataset.abrindo !== "1") {
        info.textContent = "";
        inp.dataset.cidOk = "";
      }
      const t = normal(normalizarCid(inp.value));
      if (t.length < 2) { dl.replaceChildren(); return; }
      const lista = await listaCid(inp.dataset.cid);
      if (inp.dataset.listaCompleta === "1" || t !== normal(normalizarCid(inp.value))) return;
      const porCodigo = /^[a-z]\d/.test(t);
      const achados = lista.filter(x => normal(x.c).startsWith(t) || normal(x.d).includes(t))
        .sort((a, b) => (porCodigo ? Number(normal(b.c).startsWith(t)) - Number(normal(a.c).startsWith(t)) : 0)
          || ordemAlfabetica.compare(a.c, b.c));
      dl.replaceChildren(...achados.slice(0, 30).map(x => el("option", { value: `${x.c} ${x.d}` })));
    });
    if (inp.name === "cid_diag") inp.addEventListener("visat:abrir-cid", async () => {
      const lista = await listaCid(inp.dataset.cid);
      if (inp.dataset.listaCompleta !== "1") return;
      const ordenada = [...lista].sort((a, b) => ordemAlfabetica.compare(a.c, b.c));
      dl.replaceChildren(...ordenada.map(x => el("option", { value: `${x.c} ${x.d}` })));
    });
    inp.addEventListener("change", async () => { await checarEMarcar(inp); reagendar(); });
  });

  // ---------------- Máscaras e validação ----------------
  function mascarar(c) {
    const r = c.dataset.regra || (c.dataset.cep ? "cep" : "");
    if (!["cpf","cpfcnpj","cnpj","documento","cep"].includes(r)) return;
    // Preserve entradas inválidas para que possam ser corrigidas, sem descartar caracteres.
    const v = c.value.trim(), d = V.soDigitos(v);
    if (r === "cep" && /^\d{5}-?\d{3}$/.test(v)) c.value = d.replace(/(\d{5})(\d{3})$/, "$1-$2");
    else if ((r === "cpf" || r === "cpfcnpj" || r === "documento") && /^[\d.\s-]+$/.test(v) && d.length === 11)
      c.value = d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
    else if (["cpfcnpj","cnpj","documento"].includes(r) && V.cnpjValido(v))
      c.value = v.toUpperCase().replace(/[.\s/\-]/g, "").replace(/^(.{2})(.{3})(.{3})(.{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }
  function erroDoCampo(c) {
    if (c.closest("[hidden]") || c.type === "radio" || c.type === "checkbox") return "";
    if (c.validity.badInput) return c.type === "date" ? "Confira a data informada." : c.type === "time" ? "Confira a hora informada." : "Informe um número válido.";
    // O usuário corrige o serviço no campo visível, não no código auxiliar.
    if (c.name === "cnes") return "";
    if (c.name === "pais" && valor("pais_res") === "Outro país") {
      if (!c.value.trim()) return "Informe o país de residência.";
      if (normal(c.value.trim()) === "brasil") return "Selecione Brasil em País residência.";
    }
    if (c.required && !c.value.trim()) return "Campo obrigatório.";
    if (c.dataset.base === "cnes" && c.value.trim() && !codigoCnes(c.value) &&
        (c.name === "unidade" || /^[\d.\s-]+$/.test(c.value))) {
      return "Selecione o serviço na lista ou informe os 7 dígitos do CNES.";
    }
    if (c.type === "date" && c.value) return erroData(c);
    if (c.type === "number" && c.value) {
      if (c.validity.rangeUnderflow) return "O valor mínimo é " + c.min + ".";
      if (c.name === "quantos" && !Number.isInteger(c.valueAsNumber)) return "Informe uma quantidade inteira de trabalhadores.";
      const unidade = c.closest(".tempo")?.querySelector("select");
      if (unidade && !unidade.value) return "Selecione a unidade de tempo.";
    }
    const regra = V.regras[c.dataset.regra || (c.dataset.cep ? "cep" : "")]; if (regra && c.value) { const r = regra(c.value.trim()); if (r !== true) return r; }
    if (c.dataset.cid && c.value && !c.dataset.cidOk) return "CID inválido ou fora do escopo desta ficha.";
    return "";
  }
  function marcar(c, msg) {
    // O número e a unidade compartilham o rótulo. Só o número recebe a validação do par.
    if (c.hasAttribute("data-unidade")) return;
    c.classList.toggle("invalido", !!msg);
    const lab = c.closest("label"); if (!lab) return;
    let m = lab.querySelector(".msg-campo");
    if (msg && !m) { m = el("span", { class: "msg-campo" }); lab.append(m); }
    if (m) m.textContent = msg;
  }
  form.addEventListener("focusout", e => { if (e.target.matches("input,select,textarea")) { mascarar(e.target); setTimeout(() => marcar(e.target, erroDoCampo(e.target)), 50); } });
  form.addEventListener("input", e => { if (e.target.classList.contains("invalido")) marcar(e.target, erroDoCampo(e.target)); }, true);
  form.addEventListener("change", e => { const t = e.target; if (t.dataset && t.dataset.alvo) setTimeout(() => { const c = form.elements[t.dataset.alvo]; if (c) marcar(c, erroDoCampo(c)); marcar(t, erroDoCampo(t)); }, 0); });

  form.querySelectorAll('input[type=date]').forEach(d => { d.min = "1900-01-01"; d.max = hojeLocal(); });
  function erroData(c) {
    if (c.validity.rangeUnderflow || c.validity.rangeOverflow) return "Informe uma data entre 01/01/1900 e hoje.";
    const evento = valor("dt_evento"), nascimento = valor("dt_nascimento");
    if (evento && c.name === "dt_nascimento" && c.value >= evento)
      return "A data de nascimento deve ser anterior à data do evento.";
    if (nascimento && c.name !== "dt_evento" && c.value < nascimento)
      return "A data não pode ser anterior ao nascimento.";
    if (evento && c.name === "dt_notificacao" && ["at","obito","biologico"].includes(chave) && c.value < evento)
      return "A notificação não pode ser anterior ao acidente.";
    if (evento && c.name === "dt_atendimento" && c.value < evento)
      return "O atendimento não pode ser anterior ao acidente.";
    if (evento && c.name === "dt_obito" && c.value < evento)
      return "O óbito não pode ser anterior ao evento.";
    return "";
  }

  form.addEventListener("change", e => {
    if (e.target.hasAttribute("data-unidade")) {
      const numero = e.target.closest(".tempo").querySelector("input");
      marcar(numero, erroDoCampo(numero));
    }
    if (e.target.type !== "date") return;
    idade();
    form.querySelectorAll('input[type=date]').forEach(campo => {
      if (campo.value || campo.classList.contains("invalido")) marcar(campo, erroDoCampo(campo));
    });
  });

  function validar() {
    const erros = [];
    form.querySelectorAll("input,select,textarea").forEach(campo => {
      const aviso = erroDoCampo(campo);
      marcar(campo, aviso);
      if (aviso) {
        const rotulo = campo.closest("label")?.querySelector(".rot")?.textContent || campo.name;
        erros.push({ campo, texto: `${rotulo}: ${aviso}` });
      }
    });
    return erros.concat(window.VisatCoerencia?.erros() || []);
  }

  function mostrarErros(erros) {
    avisos.replaceChildren(
      el("strong", {}, "Revise antes de finalizar:"),
      el("ul", {}, erros.map(({ campo, texto }) => {
        const atalho = el("button", { type: "button", class: "atalho-erro" }, texto);
        atalho.addEventListener("click", () => {
          const alvo = campo.closest("label");
          const controle = campo.getClientRects().length ? campo : form.querySelector(`[data-alvo="${campo.name}"]`);
          controle?.focus({ preventScroll: true });
          (controle || alvo)?.scrollIntoView({ block: "center" });
        });
        return el("li", {}, atalho);
      }))
    );
    avisos.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ---------------- Coleta, PDF e protocolo ----------------
  function coletar() {
    const out = [];
    form.querySelectorAll("section.bloco").forEach(sec => {
      const itens = [], gruposPdf = new Map();
      sec.querySelectorAll(".grade > label, .grade > fieldset").forEach(b => {
        if (b.hidden) return;
        if (b.querySelector(".linha-res")) {
          const r = [...b.querySelectorAll("select")].filter(x => x.value).map(x => `${x.dataset.item}: ${x.value}`);
          if (r.length) itens.push([b.dataset.rotuloPdf || b.querySelector("legend").textContent, r.join("; ")]); return;
        }
        if (b.tagName === "FIELDSET") {
          let v = [...b.querySelectorAll("input:checked")].map(c => c.value).join(", ");
          const ot = b.querySelector("input.outro")?.value; if (ot) v += ` (${ot})`;
          if (v) itens.push([b.dataset.rotuloPdf || b.querySelector("legend").textContent, v]); return;
        }
        if (b.querySelector("[data-somente-tela]")) return;
        const rot = b.dataset.rotuloPdf || b.querySelector(".rot")?.textContent;
        const cs = b.querySelectorAll("input:not([type=radio]):not([type=checkbox]),select,textarea,output");
        let v = [...cs].map(c => c.type === "date" && c.value ? c.value.split("-").reverse().join("/") : c.value).filter(x => x && x !== "—").join(" ");
        const un = b.querySelector("[data-unidade]");
        if (un && un.value) {
          const valorTempo = b.querySelector(".tempo input").value;
          const n = Number(valorTempo);
          v = valorTempo === "" ? "" : `${n} ${plural(un.value, n)}`;
        }
        if (v && b.dataset.grupoPdf) {
          const grupo = b.dataset.grupoPdf;
          if (!gruposPdf.has(grupo)) gruposPdf.set(grupo, []);
          gruposPdf.get(grupo).push([rot, v]);
        } else if (v) itens.push([rot, v]);
      });
      if (itens.length) out.push([sec.dataset.tituloPdf || sec.querySelector("h2").textContent, itens]);
      out.push(...gruposPdf);
    });
    return out;
  }
  const z = n => String(n).padStart(2, "0");
  const plural = (u, n) => n === 1 ? u.toLowerCase() : ({ Hora: "horas", Dia: "dias", "Mês": "meses", Ano: "anos" })[u];

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const erros = validar();
    if (erros.length) { mostrarErros(erros); return; }
    avisos.replaceChildren();
    const conf = window.VisatCoerencia ? window.VisatCoerencia.avisos() : [];
    if (conf.length && !form.dataset.conferido) { form.dataset.conferido = "1";
      avisos.innerHTML = `<strong>Confira antes de finalizar (clique em Finalizar novamente para manter):</strong><ul>${conf.map(x => `<li>${x}</li>`).join("")}</ul>`;
      avisos.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    try { pdfFinal = await window.VisatPdfFicha.gerar(coletar(), FICHA.titulo, FICHA.cid); }
    catch (err) { avisos.innerHTML = "<strong>Não foi possível montar a ficha em PDF. Recarregue a página (Ctrl+F5) e tente novamente.</strong>"; return; }
    form.hidden = true; $("#concluida").hidden = false;
    $("#protocolo-texto").textContent = `A ficha será enviada para ${CFG.emailDestino}. Informe seu e-mail abaixo para receber o protocolo.`;
    $("#concluida").scrollIntoView({ behavior: "smooth" });
  });

  // Visualização somente na tela (sem arquivo para baixar), com o mesmo conteúdo do PDF enviado à VISAT
  $("#btn-ver").addEventListener("click", () => {
    const alvo = $("#conteudo-ver");
    alvo.replaceChildren(el("div", { class: "folha-topo" }, el("strong", {}, `FICHA DE NOTIFICAÇÃO — ${FICHA.titulo.toUpperCase()}`), el("span", {}, `CID-10 ${FICHA.cid} · Protocolo: atribuído no envio`)),
      ...coletar().map(([t, itens]) => el("section", {}, el("h3", {}, t.toUpperCase()), el("dl", {}, itens.flatMap(([r, v]) => [el("dt", {}, r), el("dd", {}, v)])))));
    $("#visualizacao").hidden = false; $("#fechar-ver").focus();
  });
  function fecharVisualizacao() {
    $("#visualizacao").hidden = true;
    $("#btn-ver").focus();
  }
  $("#fechar-ver").addEventListener("click", fecharVisualizacao);
  $("#visualizacao").addEventListener("click", e => {
    if (e.target === e.currentTarget) fecharVisualizacao();
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || $("#visualizacao").hidden || e.defaultPrevented) return;
    e.preventDefault();
    fecharVisualizacao();
  });
  $("#visualizacao").addEventListener("contextmenu", e => e.preventDefault());

  // Envio pelo serviço de protocolo da VISAT (Apps Script + planilha de controle)
  const TIPOS = { at: "Acidente de trabalho", biologico: "Acidente de trabalho com exposição a material biológico", obito: "Óbito por acidente de trabalho",
    cancer: "Câncer relacionado ao trabalho", dermatose: "Dermatoses ocupacionais", voz: "Distúrbio de voz relacionado ao trabalho", lerdort: "LER/DORT",
    pair: "PAIR — Perda auditiva induzida por ruído", pneumo: "Pneumoconioses", mental: "Transtornos mentais relacionados ao trabalho" };
  $("#btn-enviar").addEventListener("click", async ev => {
    const b = ev.currentTarget, st = $("#protocolo-texto");
    if (!CFG.urlEnvio) { st.textContent = "Envio indisponível neste endereço. Use o portal da VISAT."; return; }
    b.disabled = true; b.textContent = "Enviando…"; st.textContent = "Enviando a notificação. Aguarde.";
    const exterior = valor("pais_res") === "Outro país";
    const email = ($("#email-envio").value || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { st.textContent = "Informe um e-mail válido para receber o comprovante."; b.disabled = false; b.textContent = "Enviar à VISAT"; $("#email-envio").focus(); return; }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
    try {
      const r = await fetch(CFG.urlEnvio, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, cache: "no-store",
        credentials: "omit", referrerPolicy: "no-referrer", signal: ctl.signal,
        body: JSON.stringify({ acao: "enviarProtocolo", tipo: TIPOS[chave], unidade: valor("unidade").replace(/\s*\(\d{7}\)\s*$/, "").slice(0, 180),
          cnes: V.soDigitos(valor("cnes")), dataNotificacao: valor("dt_notificacao"),
          ibgeResidencia: exterior ? "000000" : V.soDigitos(valor("ibge_res")).slice(0, 6), residenciaExterior: exterior,
          email, confirmacaoEmail: email, formatoPdf: "visat-protocolo-v1", pdf: (() => { let s = ""; for (let i = 0; i < pdfFinal.length; i += 0x8000) s += String.fromCharCode.apply(null, pdfFinal.subarray(i, i + 0x8000)); return btoa(s); })() }) });
      const d = await r.json();
      if (!r.ok || d.ok !== true || typeof d.protocolo !== "string") throw Error(d.erro || "");
      b.textContent = "Enviado ✓";
      st.textContent = `Notificação enviada. Protocolo ${d.protocolo}. O comprovante foi enviado para ${d.emailMascarado || email}.`;
    } catch (e) {
      b.disabled = false; b.textContent = "Tentar novamente";
      st.textContent = (e && e.message) || "O envio à VISAT não foi confirmado. Não feche esta tela; tente novamente.";
    } finally { clearTimeout(t); }
  });

  // Lista de consulta sem inserir espaços no valor enviado pelo formulário.
  const aux = el("ul", { id:"visat-opcoes", role:"listbox", class:"sugestoes", hidden:true });
  document.body.append(aux);
  let atual = null, espacos = 0;
  const empresa = /^(nome_empresa|nome_principal|doc_empresa|cnpj_principal|bairro_emp|logr_emp)$/;
  const atende = c => c.matches("select,input[data-base],input[data-cid]") || empresa.test(c.name);
  const comparar = (a,b) => ordemAlfabetica.compare(a.texto,b.texto);
  async function opcoes(c) {
    if (c.options) return [...c.options].filter(o=>o.value && !o.disabled && !o.hidden)
      .map(o=>({texto:o.text,valor:o.value})).sort(comparar);
    if (c.dataset.cid) return (await listaCid(c.dataset.cid)).map(({c,d})=>({texto:c+" "+d, codigo:c}))
      .sort((a,b)=>ordemAlfabetica.compare(a.codigo,b.codigo));
    const base = c.dataset.base;
    if (base === "cnae" && c.visatAtividades) {
      const opcoes = await c.visatAtividades();
      if (opcoes.length) return opcoes.map(valor => ({valor, texto:valor.replace(/\s*\((\d+)\)$/, " · $1")}));
    }
    if (base === "cnae") {
      return (await carregarCnae()).pares.slice().sort((a,b) => ordemAlfabetica.compare(a[1],b[1]))
        .map(([, , , valor]) => ({texto:valor, valor}));
    }
    if (base === "cnes") {
      const municipio = municipioDoServico(c);
      return [...await servicos()]
        .sort(([ca,a,ma],[cb,b,mb]) => compararLocal(municipio, ma, mb) ||
          ordemAlfabetica.compare(a,b) || ordemAlfabetica.compare(ca,cb))
        .map(([id,nome]) => ({texto:nome+" · "+id, valor:nome+" ("+id+")"}));
    }
    if (base) {
      const dados = await carregar(base);
      if (!dados) return [];
      const pares = PARES[base](dados);
      return pares.map(([id,nome])=>({texto:nome+" · "+id,valor:nome+" ("+id+")"})).sort(comparar);
    }
    const dados = await window.visatEmpresasLista?.() || await carregar("empresas") || [];
    if (["bairro_emp","logr_emp"].includes(c.name)) {
      const mun=normal(form.elements.mun_emp?.value.split(" – ")[0]);
      const uf=form.elements.uf_emp?.value;
      const itens=new Set();
      for (const r of dados) {
        if ((mun && normal(r[4])!==mun) || (uf && r[5]!==uf)) continue;
        if (c.name==="bairro_emp") {
          if (r[11]) itens.add(r[11]);
        } else if (r[8]) {
          const cep=V.soDigitos(String(r[12]||""));
          itens.add(mun && uf && cep.length===8 && r[11]
            ? `${r[8]} · ${r[11]} · ${cep.slice(0,5)}-${cep.slice(5)}` : r[8]);
        }
      }
      return [...itens].map(texto=>({texto})).sort(comparar);
    }
    // O atalho segue a identificação já digitada e a cidade do próprio empregador.
    const contratante = c.name.endsWith("_principal");
    const cidade = contratante ? "" : normal(form.elements.mun_emp?.value.split(" – ")[0]).trim();
    const uf = contratante ? "" : form.elements.uf_emp?.value;
    const documento = form.elements[contratante ? "cnpj_principal" : "doc_empresa"];
    const prefixo = documento.value.toUpperCase().replace(/[.\s/\-]/g, "");
    const nome = form.elements[contratante ? "nome_principal" : "nome_empresa"];
    const palavras = normal(nome.value).split(/\s+/).filter(Boolean);
    return dados.filter(r=>r[0] && (r[1]||r[2]) && (!uf || r[5]===uf) &&
      (!cidade || normal(r[4]).startsWith(cidade)) && (!prefixo || r[0].startsWith(prefixo)) &&
      palavras.every(p=>normal(r[1]+" "+r[2]).includes(p))).map(r=>({
      texto:[r[1],r[2] !== r[1] && r[2],r[4],r[0]].filter(Boolean).join(" · "), empresa:r
    })).sort(comparar);
  }
  function encerrar() {
    espacos=0;
    if (!atual) return;
    const {campo,antes} = atual;
    atual=null;
    aux.hidden=true;
    aux.replaceChildren();
    for (const [attr,v] of antes) v===null ? campo.removeAttribute(attr) : campo.setAttribute(attr,v);
  }
  function posicionar() {
    if (!atual || aux.hidden) return;
    const b=atual.campo.getBoundingClientRect();
    const largura=Math.min(innerWidth-28,Math.max(300,b.width));
    aux.style.width=largura+"px";
    aux.style.left=Math.max(6,Math.min(b.left,innerWidth-largura-22))+"px";
    aux.style.top=(b.bottom+3)+"px";
  }
  function mostrarAbaixo() {
    if (!atual || aux.hidden) return;
    const tela=window.visualViewport;
    const topo=tela?.offsetTop ?? 0;
    const altura=tela?.height ?? innerHeight;
    const campo=atual.campo.getBoundingClientRect();
    aux.style.maxHeight=Math.max(44,altura-campo.height-24)+"px";
    const falta=campo.bottom+3+aux.offsetHeight+8-(topo+altura);
    if (falta>0) window.scrollBy({top:Math.min(falta,Math.max(0,campo.top-topo-8)),behavior:"instant"});
    posicionar();
  }
  function escolherAux(item) {
    const c=atual.campo;
    encerrar();
    if (item.empresa) {
      c.dispatchEvent(new CustomEvent("visat:escolher-empresa",{detail:item.empresa}));
      return;
    }
    c.value=item.valor ?? item.texto;
    c.dispatchEvent(new Event("visat:sugestao-selecionada"));
    c.dispatchEvent(new Event("input",{bubbles:true}));
    c.dispatchEvent(new Event("change",{bubbles:true}));
  }
  function desenharAux() {
    const {campo,lista,inicio,ativo}=atual;
    aux.replaceChildren();
    campo.removeAttribute("aria-activedescendant");
    lista.slice(inicio,inicio+4).forEach((item,i)=>{
      const indice=i+inicio;
      const li=el("li",{id:"visat-op-"+indice,role:"option","aria-selected":String(indice===ativo),
        "aria-posinset":indice+1,"aria-setsize":lista.length,class:indice===ativo?"ativo":""},item.texto);
      li.addEventListener("mousedown",e=>e.preventDefault());
      li.addEventListener("click",()=>{if(atual?.campo===campo) escolherAux(item)});
      aux.append(li);
      if(indice===ativo) campo.setAttribute("aria-activedescendant",li.id);
    });
    if (!lista.length) aux.append(el("li",{role:"status"},"Sem sugestões disponíveis."));
    aux.hidden=false;
    campo.setAttribute("aria-expanded","true");
    mostrarAbaixo();
  }
  function filtrarAux() {
    const a=atual, termo=normal(a.termo);
    a.lista=a.todas.filter(x=>normal(x.texto).includes(termo));
    if(termo) a.lista.sort((x,y)=>Number(normal(y.texto).startsWith(termo))-Number(normal(x.texto).startsWith(termo)));
    a.inicio=0; a.ativo=-1;
    desenharAux();
  }
  async function abrirAux(c,termo="") {
    encerrar();
    c.dispatchEvent(new Event("visat:fechar-sugestoes"));
    const antes=["aria-controls","aria-expanded","aria-activedescendant"].map(a=>[a,c.getAttribute(a)]);
    const pedido=atual={campo:c,antes,termo,lista:[],todas:[],inicio:0,ativo:-1};
    c.setAttribute("aria-controls",aux.id);
    const dados=await opcoes(c).catch(()=>[]);
    if(atual!==pedido) return;
    if(document.activeElement!==c){encerrar();return}
    pedido.todas=dados;
    filtrarAux();
  }
  function moverAux(delta) {
    const a=atual,n=a.lista.length;
    if(!n) return;
    a.ativo=a.ativo<0?(delta>0?0:n-1):Math.max(0,Math.min(n-1,a.ativo+delta));
    a.inicio=Math.max(0,Math.min(a.ativo,Math.max(a.inicio,a.ativo-3)));
    desenharAux();
  }
  aux.addEventListener("wheel",e=>{
    if(!atual || atual.lista.length<=4 || !e.deltaY) return;
    e.preventDefault();
    const a=atual;
    a.inicio=Math.max(0,Math.min(a.lista.length-4,a.inicio+Math.sign(e.deltaY)));
    a.ativo=-1; desenharAux();
  },{passive:false});
  let toqueY;
  aux.addEventListener("touchstart",e=>{toqueY=e.touches[0].clientY},{passive:true});
  aux.addEventListener("touchmove",e=>{
    if(!atual || atual.lista.length<=4 || aux.scrollHeight>aux.clientHeight) return;
    const y=e.touches[0].clientY;
    if(Math.abs(toqueY-y)<25) return;
    e.preventDefault();
    atual.inicio=Math.max(0,Math.min(atual.lista.length-4,atual.inicio+Math.sign(toqueY-y)));
    atual.ativo=-1;toqueY=y;desenharAux();
  },{passive:false});
  function contar(c,e) {
    e.preventDefault(); e.stopPropagation();
    if(!e.repeat && ++espacos===3) abrirAux(c);
  }
  form.addEventListener("keydown",e=>{
    const c=e.target;
    if(!atende(c)||c.disabled||c.readOnly||e.isComposing||e.ctrlKey||e.metaKey||e.altKey) return;
    const k=e.key;
    if(k===" " && !c.value && !atual){contar(c,e);return}
    if(atual?.campo===c && k===" " && !atual.termo){e.preventDefault();e.stopPropagation();return}
    espacos=0;
    if(atual?.campo===c) {
      if(k==="Tab"){encerrar();return}
      if(["Escape","ArrowDown","ArrowUp","Enter","PageDown","PageUp"].includes(k)){
        e.preventDefault();e.stopPropagation();
        if(k==="Escape") encerrar();
        else if(k==="Enter"){if(atual.ativo>=0) escolherAux(atual.lista[atual.ativo]); else if(atual.termo && atual.lista.length) escolherAux(atual.lista[0]);}
        else moverAux(({ArrowDown:1,ArrowUp:-1,PageDown:4,PageUp:-4})[k]);
        return;
      }
      if(c.options && (k.length===1 || k==="Backspace")) {
        e.preventDefault();e.stopPropagation();
        atual.termo=k==="Backspace"?atual.termo.slice(0,-1):atual.termo+k;
        filtrarAux();return;
      }
      if(!c.options && (k.length===1||k==="Backspace"||k==="Delete")) encerrar();
    } else if(c.options && k.length===1 && k!==" ") {
      e.preventDefault();e.stopPropagation();abrirAux(c,k);
    }
  },true);
  form.addEventListener("beforeinput",e=>{
    if(e.data===" " && e.cancelable && !atual && !e.target.value && atende(e.target)) contar(e.target,e);
  },true);
  form.addEventListener("input", e => {
    // A consulta do CNPJ pode completar outro campo enquanto o atalho está aberto.
    if (e.isTrusted || atual?.campo === e.target) encerrar();
  },true);
  form.addEventListener("focusout",encerrar,true);
  document.addEventListener("pointerdown",e=>{if(!aux.contains(e.target)) encerrar()},true);
  window.addEventListener("resize",mostrarAbaixo);
  window.visualViewport?.addEventListener("resize",mostrarAbaixo);
  window.addEventListener("scroll",posicionar,true);

})();
