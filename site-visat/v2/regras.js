// Notifica VISAT – Ficha Digital v2 · Regras e preenchimento automático (decisões VISAT 17/11 a 07/12/2026)
(function () {
  const form = document.getElementById("ficha");
  if (!form) return;
  const CFG = window.NOTIFICA_CONFIG, V = window.Validacoes;
  const chave = new URLSearchParams(location.search).get("agravo") || "at";
  const campo = n => form.elements[n];
  const val = n => (campo(n) && campo(n).value) || "";
  const avisar = (inp, texto) => {
    const lab = inp.closest("label"); if (!lab) return;
    let a = lab.querySelector(".aviso-auto");
    if (!a) { a = document.createElement("small"); a.className = "aviso-auto"; lab.append(a); }
    a.textContent = texto || "";
  };
  const dados = {};
  const base = async arq => dados[arq] || (dados[arq] = fetch(`${CFG.dados || "data"}/${arq}.json`).then(r => r.json()).catch(() => null));

  // 1. Nome completo e nome da mãe sempre em CAIXA ALTA (também no PDF), mantendo a posição do cursor
  form.querySelectorAll("[data-caixa-alta]").forEach(inp => inp.addEventListener("input", () => {
    const i = inp.selectionStart, f = inp.selectionEnd, up = inp.value.toLocaleUpperCase("pt-BR");
    if (up !== inp.value) { inp.value = up; try { inp.setSelectionRange(i, f); } catch (_) {} }
  }));
  for (const nome of [campo("nome"), campo("nome_mae")]) {
    if (nome) nome.dataset.regra = "nome";
  }

  // 2. Os 15 caracteres definidos na ficha comportam o DDD, o número e a máscara.
  form.querySelectorAll("[data-tel]").forEach(inp => {
    inp.dataset.regra = "telefone";
    inp.inputMode = "tel";
    // Normalize antes que o maxlength corte o fim de um telefone colado com +55.
    inp.addEventListener("paste", e => {
      if (!e.clipboardData) return;
      e.preventDefault();
      const { value, selectionStart: i, selectionEnd: f } = inp;
      const restantes = V.soDigitos(value.slice(0, i) + value.slice(f));
      const texto = e.clipboardData.getData("text");
      const parte = restantes ? texto.replace(/[\s().-]/g, "") : V.telefoneNacional(texto);
      if (!/^\d+$/.test(parte) || restantes.length + parte.length > 11) return;
      inp.setRangeText(parte, i, f, "end");
      inp.dispatchEvent(new Event("input", { bubbles: true }));
    });
    inp.addEventListener("beforeinput", e => {
      if (e.inputType === "insertText" && e.data && !/^\d+$/.test(e.data)) e.preventDefault();
    });
    inp.addEventListener("input", e => {
      const nacional = V.telefoneNacional(inp.value);
      if (!/^\d*$/.test(nacional)) return;
      const d = nacional.slice(0, 11);
      const depois = V.soDigitos(inp.value.slice(inp.selectionStart)).length;
      inp.value = d.length > 2 ? `(${d.slice(0, 2)}) ${d.length > 10 ? d.slice(2, 7) + "-" + d.slice(7) : d.length > 6 ? d.slice(2, 6) + "-" + d.slice(6) : d.slice(2)}` : d;
      if (depois) {
        let pos = inp.value.length, faltam = depois;
        while (pos && faltam) if (/\d/.test(inp.value[--pos])) faltam--;
        if (e.inputType === "deleteContentBackward") {
          while (pos && !/\d/.test(inp.value[pos - 1])) pos--;
        }
        inp.setSelectionRange(pos, pos);
      }
    });
  });

  // 4. Unidades de tempo no singular/plural conforme o número
  form.querySelectorAll(".tempo").forEach(t => {
    const n = t.querySelector("input"), u = t.querySelector("select");
    const PL = { Hora: "Horas", Dia: "Dias", "Mês": "Meses", Ano: "Anos" };
    const rot = () => [...u.options].forEach(o => { if (o.value) o.textContent = Number(n.value) === 1 ? o.value : PL[o.value]; });
    n.addEventListener("input", rot); rot();
    if (!u.value) u.value = [...u.options].some(o => o.value === "Ano") ? "Ano" : "";
  });

  // 5. A orientação da CIAS acompanha o vínculo, sem solicitar uma segunda resposta.
  form.addEventListener("change", e => {
    if (e.target.name === "situacao" && campo("cat")) {
      const box = campo("cat").closest("label,fieldset");
      box.parentElement.querySelector(".orientacao-cias")?.remove();
      if (val("situacao") === "Servidor público estatutário") {
        const ajuda = document.createElement("div");
        ajuda.className = "orientacao orientacao-cias c12";
        ajuda.innerHTML = '<strong>CIAS — Comunicação Interna de Acidente em Serviço.</strong> Se o vínculo estatutário for com a Prefeitura de Florianópolis, comunique a chefia e consulte o <a href="https://www.floripa.sc.gov.br/arquivos/arquivos/PDF/fcas_acident.pdf" target="_blank" rel="noopener">formulário municipal da CIAS</a>. A CAT é a comunicação ao INSS para vínculos do Regime Geral.';
        (box.parentElement.querySelector(".orientacao-cat") || box).after(ajuda);
      }
    }
    if (e.target.name !== "cat") return;
    const box = e.target.closest("label,fieldset"); let a = box.parentElement.querySelector(".orientacao-cat");
    if (val("cat") === "Não") {
      if (!a) { a = document.createElement("div"); a.className = "orientacao orientacao-cat c12"; box.after(a); }
      a.innerHTML = 'Ainda é possível emitir a CAT. <a href="https://www.gov.br/pt-br/servicos/registrar-comunicacao-de-acidente-de-trabalho-cat" target="_blank" rel="noopener">Registrar CAT</a>';
    } else if (a) a.remove();
  });

  // 6. Município de notificação: Florianópolis por padrão (código Sinan 420540)
  // 7. "Como ocorreu" sugere o CID-10 da causa (4 caracteres): forma → detalhe → código; 4º caractere pelo local
  const como = campo("como"), det = campo("como_detalhe"), papel = campo("papel"), causa = campo("cid_causa");
  if (como && window.VISAT_CAUSAS) {
    const C = window.VISAT_CAUSAS;
    const box = el => el.closest("label");
    const LOCAL = { "Escola, hospital, unidade de saúde ou órgão público": "2", "Comércio ou serviços": "5", "Indústria ou construção": "6",
      "Fazenda ou área rural produtiva": "7", "Condomínio, alojamento ou habitação coletiva": "1", "Área esportiva": "3", "Outro": "8" };
    const quartoV = (cod, cond, transito) => {
      const n = Number(cod.slice(1)), t = transito !== false;
      const c = { Condutor: "c", Passageiro: "p", "Subindo ou descendo do veículo": "s" }[cond] || "n";
      if (n <= 9) return transito === null ? "9" : (t ? "1" : "0");
      if (n <= 29) return c === "s" ? "3" : c === "c" ? (t ? "4" : "0") : c === "p" ? (t ? "5" : "1") : (t ? "9" : "2");
      if (n <= 79) return c === "s" ? "4" : c === "c" ? (t ? "5" : "0") : c === "p" ? (t ? "6" : "1") : (t ? "9" : "3");
      if (n >= 83 && n <= 86) return c === "s" ? "4" : c === "c" ? (t ? "0" : "5") : c === "p" ? (t ? "1" : "6") : (t ? "3" : "9");
      if (n === 89) return transito === null ? "9" : (t ? "2" : "0");
      return "9";
    };
    let ultima = "";
    causa.addEventListener("input", () => {
      if (causa.dataset.abrindo !== "1") { ultima = ""; ajuda.textContent = ""; }
    });
    const ajuda = document.createElement("small"); ajuda.className = "aviso-auto"; causa.closest("label").append(ajuda);
    const sugerir = () => {
      const forma = val("como"), local = val("local");
      const linhas = C.filter(l => l[0] === forma);
      if (det.dataset.forma !== forma) { det.dataset.forma = forma; det.replaceChildren(new Option("", ""), ...linhas.map(l => new Option(l[1], l[1]))); }
      box(det).hidden = !(forma && forma !== "Outro" && linhas.length > 1);
      if (linhas.length === 1) det.value = linhas[0][1];
      const linha = linhas.find(l => l[1] === det.value) || null, cod = linha ? linha[2] : "";
      const ehV = cod[0] === "V", n = Number(cod.slice(1));
      box(papel).hidden = !(ehV && n >= 10 && n <= 86); if (box(papel).hidden) papel.value = "";
      let sug = "", txt = "";
      if (forma === "Outro") { txt = "Informe o CID da causa e descreva como ocorreu o acidente nas observações."; }
      else if (linha) {
        let q, nota = "";
        if (ehV) { const tr = local === "Via pública" ? true : (local && local !== "Ignorado" ? false : null);
          q = quartoV(cod, papel.value, tr); nota = tr === false ? " · acidente não de trânsito" : " · acidente de trânsito"; if (tr === null) nota += " · a conferir"; }
        else { q = local === "Via pública" ? "4" : local === "Domicílio próprio" ? "0" : local.startsWith("Instalações") ? (LOCAL[val("tipo_local")] || "9") : "9";
          if (q === "9") nota = " · local não especificado, a conferir"; }
        sug = `${cod}.${q}`; txt = `Código sugerido pela forma, pelo detalhe e pelo local${nota}. Pode ser corrigido.`;
      }
      const atual = causa.value.trim();
      const automatico = ultima && (atual === ultima || atual.startsWith(ultima + " "));
      ajuda.textContent = !atual || automatico || forma === "Outro" ? txt : "";
      if ((!atual && sug) || automatico) {
        ultima = sug;
        causa.value = sug;
        causa.dispatchEvent(new Event("change", { bubbles: true }));
      }
    };
    sugerir();
    form.addEventListener("change", e => { if (["como", "como_detalhe", "papel", "local", "tipo_local"].includes(e.target.name)) sugerir(); });
  }

  // 7b. Base regional da Receita Federal (Grande Florianópolis), em partes: consulta por CNPJ e por palavras do nome
  const RECEITA = (() => {
    const norm = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const raiz = (CFG.receita || `${CFG.dados || "data"}/cnpj-floripa`).replace(/\/$/, ""), cache = new Map();
    const MUN = { 4205407: "Florianópolis", 4216602: "São José", 4211900: "Palhoça", 4202305: "Biguaçu", 4215703: "Santo Amaro da Imperatriz",
      4206009: "Governador Celso Ramos", 4201208: "Antônio Carlos", 4200606: "Águas Mornas", 4217253: "São Pedro de Alcântara" };
    const carregar = (nome, v) => { if (!cache.has(nome)) cache.set(nome, fetch(`${raiz}/${nome}${v ? "?v=" + encodeURIComponent(v) : ""}`)
      .then(r => { if (!r.ok) throw new Error(r.status); return nome.endsWith(".jsonl") ? r.text().then(t => t.trim() ? t.trim().split("\n").map(l => JSON.parse(l)) : []) : r.json(); })
      .catch(e => { cache.delete(nome); throw e; })); return cache.get(nome); };
    const indice = () => carregar("indice.json").catch(() => null);
    const arquivo = (ind, c) => ind.registros[c.slice(0, 3).toLowerCase()] || ind.registros[c.slice(0, 2)];
    const inicio = (linhas, chave) => { let a = 0, b = linhas.length; while (a < b) { const m = (a + b) >> 1; if (linhas[m][0] < chave) a = m + 1; else b = m; } return a; };
    const obj = l => ({ cnpj: l[0], nome: l[1], fantasia: l[2], bairro: l[3], mun: MUN[l[4]] || "", uf: "SC", tipo: String(l[5]) === "1" ? "Matriz" : "Filial", cnae: l[6], cep: l[7], logr: l[8], num: l[9] });
    async function porCnpj(c) {
      const ind = await indice(); if (!ind || ind.formato !== 3) return null;
      const arq = arquivo(ind, c); if (!arq) return null;
      const linhas = await carregar(arq, ind.gerado_em).catch(() => []); const l = linhas[inicio(linhas, c)];
      return l && l[0] === c ? obj(l) : null;
    }
    async function idsDaPalavra(ind, p) {
      const pre = p.slice(0, 2).toLowerCase(), arq = ind.palavras[pre]; if (!arq) return new Set();
      const ids = new Set();
      for (const [token, deltas] of await carregar(arq, ind.gerado_em)) {
        if (!token.startsWith(p)) continue; let ant = 0;
        for (const v of deltas.split(" ")) { if (v.startsWith("!")) ids.add(v.slice(1)); else { ant += parseInt(v, 36); ids.add(String(ant).padStart(12, "0")); } }
      }
      return ids;
    }
    // Palavras com 3 letras ou mais; todas precisam constar no nome. Devolve até "limite" estabelecimentos.
    async function porNome(texto, limite = 25, ativa = () => true) {
      const palavras = [...new Set(norm(texto).split(/\s+/).filter(p => p.length >= 3 && !/^(DE|DA|DO|DAS|DOS|LTDA|EIRELI|ME|EPP|S\/A|SA)$/.test(p)))];
      if (!palavras.length) return [];
      const ind = await indice(); if (!ind || ind.formato !== 3) return [];
      const conj = await Promise.all(palavras.map(p => idsDaPalavra(ind, p).catch(() => new Set()))); if (!ativa()) return [];
      conj.sort((a, b) => a.size - b.size);
      const porArq = new Map();
      for (const id of conj[0]) { if (!conj.every(c => c.has(id))) continue; const arq = arquivo(ind, id); if (!arq) continue;
        if (!porArq.has(arq)) porArq.set(arq, new Set()); porArq.get(arq).add(id.slice(0, 8)); if (porArq.size > 12) break; }
      const achados = [];
      for (const [arq, raizes] of porArq) {
        if (!ativa() || achados.length >= limite) break;
        const linhas = await carregar(arq, ind.gerado_em).catch(() => []);
        for (const r of raizes) for (let j = inicio(linhas, r); j < linhas.length && linhas[j][0].startsWith(r) && achados.length < limite; j++) {
          const o = obj(linhas[j]); if (palavras.every(p => norm(o.nome + " " + o.fantasia).includes(p))) achados.push(o); }
      }
      return achados;
    }
    return { porCnpj, porNome };
  })();
  window.VisatReceitaRegional = RECEITA;

  // 8. Empregador e contratante consultam as mesmas bases, sempre pelo estabelecimento exato.
  const documento = c => c.value.toUpperCase().replace(/[.\s/\-]/g, "");
  async function cadastroEmpresa(d, cadastro, atual) {
    if (!V.cnpjValido(d)) return null;
    if (cadastro?.c === d && cadastro.cp) {
      return { nome: cadastro.rs || cadastro.nf, cnae: cadastro.cp,
        logr: [cadastro.tl, cadastro.l].filter(Boolean).join(" "), num: cadastro.n,
        bairro: cadastro.ba, cep: cadastro.cep, uf: cadastro.uf, mun: cadastro.mu, tipo: String(cadastro.mf || "") };
    }
    const regional = await RECEITA.porCnpj(d).catch(() => null);
    if (regional || !atual()) return regional;
    const prioridade = await window.visatCadastroPrioritario?.(d);
    if (!atual()) return null;
    if (prioridade?.cp) return cadastroEmpresa(d, { ...prioridade, c: d }, atual);
    const emp = await base("empresas-visat");
    const e = emp?.find(x => x[0] === d);
    if (e) return { nome: e[2] || e[1], cnae: e[7], logr: e[8], num: e[9], bairro: e[11],
      cep: e[12], uf: e[5], mun: e[4], tipo: e[6] };
    if (!atual()) return null;
    try {
      const resposta = await fetch("https://brasilapi.com.br/api/cnpj/v1/" + d);
      const j = resposta.ok && await resposta.json();
      if (j.razao_social) return { nome: j.razao_social, cnae: j.cnae_fiscal,
        logr: [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(" "),
        num: j.numero, bairro: j.bairro, cep: j.cep, uf: j.uf, mun: j.municipio,
        tipo: j.identificador_matriz_filial === 1 ? "Matriz" : "Filial",
        situacao: j.descricao_situacao_cadastral, telefone: j.ddd_telefone_1, brasilApi: true };
    } catch (_) {}
    return null;
  }
  async function atividadesCadastro(sub) {
    const d = V.soDigitos(String(sub || ""));
    if (!/^\d{6,7}$/.test(d)) return { opcoes: [] };
    const codigo = d.padStart(7, "0");
    const catalogo = await window.VisatCnae.carregar();
    return catalogo.porCodigo.get(codigo) || { opcoes: ["CNAE " + window.VisatCnae.formatarSubclasse(codigo)] };
  }

  function priorizarAtividades(campoCnae, opcoes) {
    const { subclasseCnae, codigoSinan } = window.VisatCnae;
    campoCnae.visatCnaes = new Set(opcoes.map(v => subclasseCnae(v) || codigoSinan(v)));
  }
  const doc = campo("doc_empresa");
  let revisaoEmpregador = 0, transferindoFoco = false;
  const chavesEmpregador = ["nome_empresa", "doc_empresa"];
  let edicaoEndereco = 0, edicaoNumero = 0, cadastroAplicado = "";
  doc?.addEventListener("visat:edicao-endereco", () => edicaoEndereco++);
  campo("num_emp")?.addEventListener("input", e => { if (e.isTrusted) edicaoNumero++; });

  function limparCampo(nome) {
    const controle = campo(nome);
    if (!controle) return;
    controle.value = "";
    delete controle.dataset.codigo;
    controle.classList.remove("invalido");
    controle.removeAttribute("aria-invalid");
    const rotulo = controle.closest("label");
    for (const aviso of rotulo.querySelectorAll(".msg-campo, .aviso-auto")) aviso.textContent = "";
    controle.dispatchEvent(new Event("visat:fechar-sugestoes"));
    if (controle.dataset.base === "cnae") {
      delete controle.visatCnaes;
      controle.dispatchEvent(new Event("input"));
    }
    if (["situacao_cad", "matriz_filial"].includes(nome)) rotulo.classList.add("oculto");
  }

  function limparEmpregador(exceto, manterEndereco = false) {
    revisaoEmpregador++;
    cadastroAplicado = "";
    if (!manterEndereco) doc?.dispatchEvent(new Event("visat:endereco-cadastro"));
    for (const nome of [...chavesEmpregador, "cnae", "situacao_cad", "matriz_filial", "tel_emp", "terceirizada"]) {
      if (campo(nome) !== exceto) limparCampo(nome);
    }
    campo("cnae")?.dispatchEvent(new CustomEvent("visat:atividades", {detail:[]}));
    campo("terceirizada")?.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // O bloco de endereço já descartou os dados antigos e preservou a nova cidade ou o novo CEP.
  form.addEventListener("visat:troca-municipio-empresa", () => limparEmpregador(null, true));

  chavesEmpregador.forEach(nome => {
    const controle = campo(nome);
    if (!controle) return;
    const normalizar = () => controle === doc ? documento(doc) : controle.value.trim();
    let original = "";
    controle.addEventListener("focus", () => { original = normalizar(); });
    function aoEditar() {
      if (!original || normalizar() === original) return;
      original = "";
      // Uma correção no nome digitado à mão não invalida o endereço informado.
      if (controle !== doc && (!V.cnpjValido(documento(doc)) || doc.dataset.preenchimentoManual === "1")) return;
      limparEmpregador(controle);
    }
    controle.addEventListener("input", e => {
      if (e.isTrusted) aoEditar();
      else if (document.activeElement === controle) original = normalizar();
    });
    controle.addEventListener("visat:sugestao-selecionada", aoEditar);
  });

  doc?.addEventListener("visat:modo-empregador", () => { revisaoEmpregador++; avisar(doc, ""); });
  async function preencherEmpregador(evento) {
    const d = documento(doc);
    if (d && evento.type === "blur" && d === cadastroAplicado) return;
    const revisao = ++revisaoEmpregador;
    const enderecoInicial = edicaoEndereco, numeroInicial = edicaoNumero;
    const continua = () => revisao === revisaoEmpregador && documento(doc) === d && doc.dataset.preenchimentoManual !== "1";
    avisar(doc, "");
    if (!continua() || !V.cnpjValido(d)) return;
    doc.dispatchEvent(new Event("visat:consulta-cadastro"));
    avisar(doc, "Consultando…");
    const cc = campo("cnae");
    if (evento.type === "visat:empresa-selecionada" && d !== cadastroAplicado && cc?.value) limparCampo("cnae");
    const pedido = cadastroEmpresa(d, evento.detail, continua);
    const atividades = pedido.then(r => atividadesCadastro(r?.cnae));
    if (cc) cc.visatAtividades = async () => {
      const { opcoes } = await atividades;
      return continua() ? opcoes : [];
    };
    const r = await pedido;
    if (!continua()) return;
    if (!r) { avisar(doc, "CNPJ não localizado. Preencha os dados manualmente."); return; }
    const set = (n, v) => { const c = campo(n); if (c && v) { c.value = v; c.dispatchEvent(new Event("input", { bubbles: true })); } };
    set("nome_empresa", r.nome);
    const muns = await base("municipios");
    if (!continua()) return;
    const municipioCadastro = r.uf === "SC" && /^BALNEARIO DE PICARRAS$/i.test(r.mun) ? "Balneário Piçarras" : r.mun;
    const m = muns && muns.find(x => V.soDigitos(x[0]) && x[2] === r.uf && x[1].normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase() === String(municipioCadastro || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase());
    cadastroAplicado = d;
    // Uma consulta de CNPJ pode terminar depois que o usuário já corrigiu o local de trabalho.
    if (enderecoInicial === edicaoEndereco) {
      doc.dispatchEvent(new CustomEvent("visat:endereco-cadastro", {detail:{
        mun: m ? `${m[1]} – ${m[2]} (${m[0]})` : r.mun, uf:r.uf, ibge:m?.[0],
        cep: r.cep && V.soDigitos(r.cep).replace(/(\d{5})(\d{3})/, "$1-$2"),
        bairro:r.bairro, logr:r.logr, num:r.num, preservarNumero:numeroInicial !== edicaoNumero
      }}));
    }
    const { automatica, opcoes } = await atividades;
    if (!continua()) return;
    let msgCnae = "";
    if (cc && opcoes.length) {
      priorizarAtividades(cc, opcoes);
      // A consulta pode terminar depois de uma escolha manual. Preserve essa escolha.
      if (!cc.value && automatica) {
        set("cnae", automatica);
        cc.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (!cc.value && [doc, campo("nome_empresa")].includes(document.activeElement)) {
        transferindoFoco = true;
        try { cc.focus({preventScroll:true}); } finally { transferindoFoco = false; }
      }
      cc.dispatchEvent(new CustomEvent("visat:atividades", {detail:opcoes}));
      if (!cc.value && document.activeElement !== cc) msgCnae = "Escolha o CNAE na lista.";
    }
    // Base local: complementa com a Receita (BrasilAPI) o telefone e a situação cadastral
    const preencherTelefone = telefone => {
      const tel = campo("tel_emp"), t = V.telefoneNacional(String(telefone || ""));
      if (tel && !tel.value && /^[1-9]\d{9,10}$/.test(t)) {
        set("tel_emp", t);
        tel.dispatchEvent(new Event("blur"));
      }
    };
    if (r.brasilApi) preencherTelefone(r.telefone);
    else fetch(`https://brasilapi.com.br/api/cnpj/v1/${d}`).then(x => x.ok ? x.json() : null).then(j => {
      if (!j || !continua()) return;
      if (j.descricao_situacao_cadastral) { const c = campo("situacao_cad"); if (c) { c.value = j.descricao_situacao_cadastral.charAt(0) + j.descricao_situacao_cadastral.slice(1).toLowerCase(); c.closest("label").classList.remove("oculto"); } }
      preencherTelefone(j.ddd_telefone_1);
    }).catch(() => {});
    const mostrar = (n, v) => { const c = campo(n); if (!c) return; c.value = v || ""; c.closest("label").classList.toggle("oculto", !v); };
    mostrar("situacao_cad", r.situacao ? r.situacao.charAt(0) + r.situacao.slice(1).toLowerCase() : ""); mostrar("matriz_filial", r.tipo === "Matriz" || r.tipo === "1" ? "Matriz" : r.tipo === "Filial" || r.tipo === "2" ? "Filial" : r.tipo);
    avisar(doc, msgCnae.trim());
    if (msgCnae) setTimeout(() => { if (continua()) avisar(doc, ""); }, 6000);
  }
  doc?.addEventListener("blur", e => {
    if (e.relatedTarget !== campo("cnae") || !transferindoFoco) preencherEmpregador(e);
  });
  doc?.addEventListener("visat:empresa-selecionada", preencherEmpregador);

  // A contratante é independente da empregadora. Só existe quando há terceirização.
  const cnaePrincipal = campo("cnae_principal"), docPrincipal = campo("cnpj_principal");
  const nomePrincipal = campo("nome_principal"), vinculo = campo("terceirizada");
  if (!cnaePrincipal || !docPrincipal || !nomePrincipal || !vinculo) return;
  let consulta = null, ultimaChave = "";
  const chaveContratante = () => documento(docPrincipal) + "|" + nomePrincipal.value.trim().toUpperCase();
  function invalidarContratante() {
    consulta = null;
    limparCampo("cnae_principal");
    ultimaChave = chaveContratante();
  }
  vinculo.addEventListener("change", () => {
    if (vinculo.value === "1 - Sim") return;
    limparCampo("nome_principal");
    limparCampo("cnpj_principal");
    invalidarContratante();
  });
  for (const entrada of [nomePrincipal, docPrincipal]) {
    let anterior = "";
    entrada.addEventListener("focus", () => { anterior = entrada === docPrincipal ? documento(entrada) : entrada.value.trim(); });
    const editar = e => {
      if (chaveContratante() === ultimaChave) return;
      // Ao substituir um cadastro já identificado, não deixe a outra chave da empresa antiga.
      if (e.isTrusted && anterior && (entrada === docPrincipal ? V.cnpjValido(anterior) : V.cnpjValido(documento(docPrincipal)))) {
        limparCampo(entrada === docPrincipal ? "nome_principal" : "cnpj_principal");
        anterior = "";
      }
      invalidarContratante();
    };
    entrada.addEventListener("input", editar);
    entrada.addEventListener("change", editar);
  }

  async function porNomeContratante(empresa) {
    const termos = empresa.match(/[\p{L}]{4,}/gu) || [];
    if (!termos.length) return [];
    const { pares } = await window.VisatCnae.carregar();
    const ordem = new Intl.Collator("pt-BR", { sensitivity: "base" });
    return pares.filter(([, descricao]) => termos.some(termo => window.visatAtividadeCombina?.(termo, descricao)))
      .sort((a, b) => a[0].length - b[0].length || ordem.compare(a[1], b[1])).slice(0, 30).map(r => r[3]);
  }
  function atividadesContratante(cadastro) {
    const d = documento(docPrincipal), nome = nomePrincipal.value.trim();
    if (vinculo.value !== "1 - Sim" || (!d && !nome)) return Promise.resolve([]);
    if (!cadastro && consulta?.chave === chaveContratante()) return consulta.opcoes;
    const pedido = consulta = { chave: chaveContratante() };
    const atual = () => consulta === pedido && pedido.chave === chaveContratante() && vinculo.value === "1 - Sim";
    pedido.opcoes = (async () => {
      if (!d) return porNomeContratante(nome);
      const r = await cadastroEmpresa(d, cadastro, atual);
      if (!r || !atual()) return [];
      if ((!nome || !cadastro) && r.nome && r.nome !== nome) {
        nomePrincipal.value = r.nome;
        pedido.chave = ultimaChave = chaveContratante();
        nomePrincipal.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const { opcoes } = await atividadesCadastro(r.cnae);
      if (!atual()) return [];
      priorizarAtividades(cnaePrincipal, opcoes);
      return opcoes;
    })();
    return pedido.opcoes;
  }
  cnaePrincipal.visatAtividades = atividadesContratante;
  docPrincipal.addEventListener("blur", () => {
    if (V.cnpjValido(documento(docPrincipal))) atividadesContratante();
  });
  docPrincipal.addEventListener("visat:empresa-selecionada", e => {
    if (vinculo.value !== "1 - Sim") return;
    invalidarContratante();
    atividadesContratante(e.detail);
    cnaePrincipal.focus();
  });
  cnaePrincipal.addEventListener("visat:abrir-cnae", async ({ detail: lista }) => {
    const resultado = atividadesContratante(), pedido = consulta;
    const opcoes = await resultado;
    if (pedido !== consulta || !cnaePrincipal.dataset.listaCompleta || document.activeElement !== cnaePrincipal) return;
    lista.replaceChildren(...opcoes.map(valor => new Option(valor, valor)));
    avisar(cnaePrincipal, opcoes.length ? "" : "Digite o código ou uma palavra para buscar o CNAE.");
  });
  for (const evento of ["input", "blur", "visat:fechar-sugestoes"]) {
    cnaePrincipal.addEventListener(evento, () => avisar(cnaePrincipal, ""));
  }

})();

// ---------- Localizador de empresa, CEP pelo endereço e coerência (VISAT) ----------
(function () {
  const form = document.getElementById("ficha");
  if (!form) return;
  const CFG = window.NOTIFICA_CONFIG, V = window.Validacoes;
  const campo = n => form.elements[n];
  const val = n => (campo(n) && campo(n).value) || "";
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  const lista = (inp, id) => { let dl = document.getElementById(id); if (!dl) { dl = document.createElement("datalist"); dl.id = id; inp.after(dl); inp.setAttribute("list", id); } return dl; };

  // 1. Localizador cruzado da empresa (módulo da versão anterior: localizador-empregador.js).
  //    Os campos recebem as mesmas chaves (data-key) usadas antes; escolher uma empresa preenche o bloco pelo CNPJ.
  const CHAVES = { doc_empresa: "cnpj", nome_empresa: "empresa", cnae: "cnae", mun_emp: "munEmp", ibge_emp: "ibgeEmp", uf_emp: "ufEmp",
    cep_emp: "cepEmp", bairro_emp: "bairroEmp", logr_emp: "endEmp", num_emp: "numEmp",
    cnpj_principal: "cnpjPrincipal", nome_principal: "empresaPrincipal", cnae_principal: "cnaePrincipal" };
  Object.entries(CHAVES).forEach(([n, k]) => { const c = campo(n); if (c) { c.dataset.key = k; c.setAttribute("autocomplete", "off"); } });

  // A consulta alternativa de CEP pode trazer só o nome e a UF do município.
  let municipiosCep;
  async function codigoMunicipioCep(r) {
    const codigo = String(r.ibge || "").match(/^(\d{6})\d?$/)?.[1];
    if (codigo) return codigo;
    municipiosCep ??= fetch(`${CFG.dados || "data"}/municipios.json`)
      .then(res => res.json()).catch(() => { municipiosCep = null; return []; });
    const nome = norm(r.localidade.trim());
    return (await municipiosCep).find(([,cidade, uf]) => uf === r.uf && norm(cidade) === nome)?.[0] || "";
  }

  // 2. Endereço da residência e do empregador. Cada bloco controla suas próprias consultas.
  for (const sufixo of ["res", "emp"]) {
    const empresa = sufixo === "emp";
    const mun = "mun_" + sufixo, uf = "uf_" + sufixo, ibge = "ibge_" + sufixo;
    const cep = "cep_" + sufixo, logr = "logr_" + sufixo, bairro = "bairro_" + sufixo;
    const numero = "num_" + sufixo;
    const rua = campo(logr), municipio = campo(mun);
    if (!rua || !municipio || !campo(cep)) continue;
    const dl = lista(rua, "dl-rua-" + sufixo);
    const doc = empresa ? campo("doc_empresa") : null;
    const detalhes = empresa ? [numero] : [numero, "compl_res", "zona"];
    const dependentes = {
      [mun]: [uf, ibge, cep, logr, bairro, ...detalhes, ...(empresa ? [] : ["tel_res"])],
      [cep]: [logr, bairro, ...detalhes],
      [logr]: [cep, bairro, ...detalhes],
      [bairro]: [cep, logr, ...detalhes]
    };
    const chave = nome => nome === cep ? val(nome).trim().replace(/^(\d{5})-(\d{3})$/, "$1$2") : norm(val(nome).trim());
    const anteriores = {}, iniciais = {};
    const memorizar = nome => { iniciais[nome] = anteriores[nome] = chave(nome); };
    let revisao = 0, tempoRua, consulta, cidadeDoCep = false, ibgeAnterior = "";
    function cancelarConsultas() {
      ++revisao;
      clearTimeout(tempoRua);
      consulta?.abort();
      consulta = null;
      dl.replaceChildren();
      rua.dispatchEvent(new Event("visat:fechar-sugestoes"));
    }
    function definir(nome, valor = "") {
      const c = campo(nome);
      if (!c) return;
      c.value = valor;
      delete c.dataset.codigo;
      c.classList.remove("invalido");
      c.removeAttribute("aria-invalid");
      c.closest("label")?.querySelectorAll(".msg-campo,.aviso-auto").forEach(x => x.textContent = "");
      if (nome in dependentes) memorizar(nome);
    }
    function limpar(nomes) {
      for (const nome of nomes) definir(nome);
    }
    function atualizarMunicipio(texto, estado, codigo) {
      definir(mun, texto);
      definir(uf, estado);
      definir(ibge, codigo);
      if (codigo) municipio.dataset.codigo = codigo;
      municipio.dispatchEvent(new Event("change", {bubbles:true}));
    }
    async function consultarCep(url) {
      const controle = consulta = new AbortController();
      const prazo = setTimeout(() => controle.abort(), 4000);
      try {
        const resposta = await fetch(url, {signal:controle.signal, credentials:"omit", referrerPolicy:"no-referrer"});
        return resposta.ok ? await resposta.json() : null;
      } catch (_) {
        return null;
      } finally {
        clearTimeout(prazo);
        if (consulta === controle) consulta = null;
      }
    }
    async function pesquisarCep(digitos) {
      const pedido = revisao;
      const atual = () => pedido === revisao && chave(cep) === digitos && (empresa || val("pais_res") === "Brasil");
      const confere = r => r && !r.erro && r.localidade && r.uf && V.soDigitos(String(r.cep || "")) === digitos;
      let r = await consultarCep(`https://viacep.com.br/ws/${digitos}/json/`);
      if (!atual()) return;
      if (!confere(r)) {
        const b = await consultarCep(`https://brasilapi.com.br/api/cep/v1/${digitos}`);
        if (!atual() || !b) return;
        r = {cep:b.cep, localidade:b.city, uf:b.state, logradouro:b.street, bairro:b.neighborhood};
        if (!confere(r)) return;
      }
      const codigo = await codigoMunicipioCep(r);
      if (!atual()) return;
      const anterior = val(ibge) || ibgeAnterior;
      const mudou = anterior && codigo ? anterior !== codigo :
        municipio.value && (norm(municipio.value.split(" – ")[0].trim()) !== norm(r.localidade) || (val(uf) && val(uf) !== r.uf));
      ibgeAnterior = "";
      if (mudou && empresa) {
        definir(numero);
        form.dispatchEvent(new Event("visat:troca-municipio-empresa"));
      } else if (mudou) limpar(["tel_res", "zona"]);
      cidadeDoCep = !municipio.value || !!mudou;
      if (r.logradouro || mudou) definir(logr, r.logradouro || "");
      if (r.bairro || mudou) definir(bairro, r.bairro || "");
      atualizarMunicipio(`${r.localidade} – ${r.uf}${codigo ? " ("+codigo+")" : ""}`, r.uf, codigo);
    }
    for (const [nome, campos] of Object.entries(dependentes)) {
      const c = campo(nome);
      if (!c) continue;
      memorizar(nome);
      function editar() {
        const atual = chave(nome);
        if (atual === anteriores[nome]) return;
        cancelarConsultas();
        doc?.dispatchEvent(new Event("visat:edicao-endereco"));
        delete c.dataset.codigo;
        if (nome === mun) { cidadeDoCep = false; ibgeAnterior = ""; }
        if (iniciais[nome] && atual !== iniciais[nome]) {
          limpar(campos);
          iniciais[nome] = "";
          if (nome === cep && cidadeDoCep) {
            // Ao corrigir o CEP, só descarte a empresa se a nova cidade for diferente.
            ibgeAnterior = val(ibge);
            limpar([mun, uf, ibge]);
            cidadeDoCep = false;
          }
          if (empresa && nome === mun) form.dispatchEvent(new Event("visat:troca-municipio-empresa"));
        }
        anteriores[nome] = atual;
        if (nome === cep && /^\d{8}$/.test(atual) && atual !== "00000000" && (empresa || val("pais_res") === "Brasil")) {
          if (!c.value.includes("-")) {
            const pos = c.selectionStart;
            c.value = atual.slice(0, 5) + "-" + atual.slice(5);
            const cursor = pos > 5 ? pos + 1 : pos;
            c.setSelectionRange(cursor, cursor);
          }
          memorizar(cep);
          pesquisarCep(atual);
        }
      }
      c.addEventListener("focus", () => memorizar(nome));
      c.addEventListener("input", e => { if (e.isTrusted || nome === cep) editar(); });
      c.addEventListener("visat:sugestao-selecionada", editar);
      c.addEventListener("change", () => {
        editar();
        memorizar(nome);
        // Apagar e digitar outro CEP no mesmo campo ainda é uma correção.
        // Só confirme a exclusão do município ao sair com o CEP vazio.
        if (nome === cep && !chave(cep) && ibgeAnterior) {
          ibgeAnterior = "";
          if (empresa) form.dispatchEvent(new Event("visat:troca-municipio-empresa"));
        }
      }, true);
    }
    if (empresa) {
      // Uma seleção de CNPJ substitui o endereço de uma só vez, sem consultas parciais.
      doc?.addEventListener("visat:endereco-cadastro", e => {
        cancelarConsultas();
        cidadeDoCep = false;
        ibgeAnterior = "";
        const r = e.detail;
        if (!r) { limpar([mun, ...dependentes[mun]]); return; }
        definir(cep, r.cep || "");
        definir(bairro, r.bairro || "");
        definir(logr, r.logr || "");
        if (!r.preservarNumero) definir(numero, r.num || "");
        atualizarMunicipio(r.mun || "", r.uf || "", r.ibge || "");
      });
      doc?.addEventListener("visat:consulta-cadastro", cancelarConsultas);
    } else {
      campo("pais_res")?.addEventListener("change", () => {
        cancelarConsultas();
        cidadeDoCep = false;
        ibgeAnterior = "";
        if (val("pais_res") !== "Brasil") limpar([mun, ...dependentes[mun]]);
      });
    }
    rua.addEventListener("input", () => {
      clearTimeout(tempoRua);
      const pedido = revisao;
      const m = municipio.value.match(/^(.+?)\s+–\s+([A-Z]{2})/);
      const [cidade, estado] = m ? [m[1],m[2]] : [municipio.value,val(uf)];
      const trecho = rua.value.trim();
      if (!cidade || !estado || trecho.length < 3 || trecho.includes(" · ")) return;
      tempoRua = setTimeout(async () => {
        const controle = consulta = new AbortController();
        try {
          const url = `https://viacep.com.br/ws/${estado}/${encodeURIComponent(cidade)}/${encodeURIComponent(trecho)}/json/`;
          const r = await (await fetch(url, {signal:controle.signal})).json();
          if (pedido === revisao && rua.value.trim() === trecho && Array.isArray(r)) dl.replaceChildren(...r.filter(x => x.logradouro && !x.unidade).slice(0, 25)
            .map(x => new Option(`${x.logradouro} · ${x.bairro} · ${x.cep}${x.complemento ? " (" + x.complemento + ")" : ""}`)));
        } catch (_) {
          // Permitir que o usuário termine de digitar mesmo sem resposta.
        } finally {
          if (consulta === controle) consulta = null;
        }
      }, 350);
    });
    rua.addEventListener("change", () => {
      const m = rua.value.match(/^(.+?) · (.*?) · (\d{5}-\d{3})/);
      if (!m) return;
      cancelarConsultas();
      definir(logr, m[1]);
      definir(bairro, m[2]);
      definir(cep, m[3]);
    });
  }

  // 3. Coerência da ficha (decisões VISAT)
  // Compare na unidade informada, sem descartar os meses e dias após o último aniversário.
  function limitesTempo(de, ate) {
    if (!de || !ate || de >= ate) return null;
    const a = new Date(de + "T00:00Z"), b = new Date(ate + "T00:00Z");
    const dias = (b - a) / 86400000;
    let meses = 12 * (b.getUTCFullYear() - a.getUTCFullYear()) + b.getUTCMonth() - a.getUTCMonth();
    const fimMes = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
    if (b.getUTCDate() < Math.min(a.getUTCDate(), fimMes)) meses--;
    return { Hora: dias * 24, Dia: dias, "Mês": meses, Ano: meses / 12 };
  }
  window.VisatCoerencia = {
    // Bloqueantes: tempo de exposição (agente ou tabaco) maior que a idade da pessoa
    erros() {
      const e = [], limites = limitesTempo(val("dt_nascimento"), val("dt_evento") || val("dt_notificacao"));
      if (!limites) return e;
      [["tempo_exp", "Tempo de exposição ao agente de risco"], ["tempo_fumo", "Tempo de exposição ao tabaco"], ["tempo_ocup", "Tempo de trabalho na ocupação"], ["tempo_voz_ant", "Tempo em funções anteriores com uso intenso da voz"]].forEach(([n, r]) => {
        const c = campo(n); if (!c || c.closest("[hidden]") || !c.value) return;
        const limite = limites[val(n + "_un")];
        if (limite !== undefined && Number(c.value) > limite) e.push({ campo: c, texto: `${r} ultrapassa a idade da pessoa. Confira o valor e a unidade.` });
      });
      return e;
    },
    // Avisos de conferência (não bloqueiam)
    avisos() {
      const a = [];
      if (/\((223[2-9]|225[123]|214[1-9]|2410|234[1-9]|2515|2516)\d{2}\)\s*$/.test(val("ocupacao")) &&
          /^(Analfabeto|[145]ª|Ensino fundamental|Ensino médio|Educação superior incompleta|Pré-escola|Superior incompleto)/i.test(val("escolaridade")))
        a.push("Confira a ocupação (CBO) e a escolaridade: a família ocupacional indicada é de nível superior.");
      const cid = val("cid_lesao").toUpperCase().match(/^([ST]\d{2})/);
      if (cid) {
        const g = { S0: "cabeça", S1: "pescoço", S2: "tórax", S3: "abdome", S4: "superior", S5: "superior", S6: "superior", S7: "inferior", S8: "inferior", S9: "inferior", T15: "cabeça", T26: "cabeça" };
        const reg = g[cid[1]] || g[cid[1].slice(0, 2)];
        const P = { Olho: "cabeça", Cabeça: "cabeça", Pescoço: "pescoço", Tórax: "tórax", Abdome: "abdome", Mão: "superior", "Membro superior": "superior", Pé: "inferior", "Membro inferior": "inferior" };
        const partes = [...form.querySelectorAll('input[name="partes"]:checked')].map(x => P[x.value]).filter(Boolean);
        if (reg && partes.length && !partes.includes(reg)) a.push(`Confira o CID da lesão ${cid[1]} e as partes do corpo indicadas: as regiões são diferentes.`);
        const txt = norm(val("atividade") + " " + val("obs")).toLowerCase();
        const L = { pe: "inferior", tornozelo: "inferior", joelho: "inferior", perna: "inferior", mao: "superior", punho: "superior", braco: "superior", cotovelo: "superior", olho: "cabeça", cabeca: "cabeça" };
        const desc = new Set([...txt.matchAll(/\b(?:fratura|ferimento|corte|queimadura|contusao|lesao|amputacao) (?:d[ao]|n[ao]) (pe|tornozelo|joelho|perna|mao|punho|braco|cotovelo|olho|cabeca)\b/g)].map(m => L[m[1]]));
        if (reg && desc.size === 1 && !desc.has(reg) && !/\b(sem|nao|nega|descartad\w*)\b/.test(txt)) a.push("A descrição menciona lesão em região diferente da indicada pelo CID. Confira os dois campos.");
      }
      return a;
    }
  };
  form.addEventListener("change", () => { delete form.dataset.conferido; });
})();

// ---------- Sem sugestões de valores digitados antes (preenchimento automático do navegador) ----------
(function () {
  const form = document.getElementById("ficha"); if (!form) return;
  form.setAttribute("autocomplete", "off");
  form.querySelectorAll("input,textarea,select").forEach(i => {
    i.setAttribute("autocomplete", "off");
    i.setAttribute("data-lpignore", "true"); i.setAttribute("data-form-type", "other");
  });
  const email = document.getElementById("email-envio"); if (email) email.setAttribute("autocomplete", "off");
})();

// ---------- Lista de sugestões abaixo do campo (como nas fichas aprovadas), com mouse, toque e teclado ----------
(function () {
  const form = document.getElementById("ficha"); if (!form) return;
  const mostrarTexto = v => v.replace(/\s*\(([\dA-Z.\-]+)\)\s*$/, " · $1");
  form.querySelectorAll("input[list]").forEach(inp => {
    const dl = document.getElementById(inp.getAttribute("list")); if (!dl) return;
    inp.removeAttribute("list");
    const caixa = inp.closest("label") || inp.parentElement; caixa.classList.add("tem-sugestoes");
    const ul = document.createElement("ul"); ul.className = "sugestoes"; ul.setAttribute("role", "listbox"); ul.hidden = true;
    inp.after(ul); inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list");
    let ativo = -1, porDigitacao = false;
    const ehMunicipio = inp.dataset.base === "municipios";
    if (ehMunicipio) inp.setAttribute("autocomplete", "off");
    const ehCnaePrincipal = inp.name === "cnae_principal";
    const botao = inp.name === "cid_diag" || ehCnaePrincipal ? document.createElement("button") : null;
    ul.id = `sugestoes-${inp.name}`;
    inp.setAttribute("aria-controls", ul.id);
    function mostrar(aberta) {
      ul.hidden = !aberta;
      inp.setAttribute("aria-expanded", String(aberta));
      botao?.setAttribute("aria-expanded", String(aberta));
    }
    const fechar = () => {
      mostrar(false);
      ativo = -1;
      porDigitacao = false;
      delete inp.dataset.listaCompleta;
      inp.removeAttribute("aria-activedescendant");
    };
    inp.addEventListener("visat:fechar-sugestoes", fechar);
    const abrirOpcoes = () => {
      inp.dataset.listaCompleta = "1";
      inp.focus();
      porDigitacao = true;
      inp.dispatchEvent(ehCnaePrincipal
        ? new CustomEvent("visat:abrir-cnae", { detail: dl })
        : new Event("visat:abrir-cid"));
    };
    if (ehCnaePrincipal) {
      inp.addEventListener("focus", () => {
        if (!inp.value && !inp.dataset.listaCompleta &&
            (form.elements.cnpj_principal.value || form.elements.nome_principal.value)) abrirOpcoes();
      });
    }
    if (botao) {
      botao.type = "button";
      botao.className = ehCnaePrincipal ? "cid-abrir cnae-abrir" : "cid-abrir";
      botao.setAttribute("aria-label", ehCnaePrincipal ? "Abrir sugestões de CNAE" : "Abrir opções de CID-10");
      botao.setAttribute("aria-controls", ul.id);
      botao.addEventListener("mousedown", e => e.preventDefault());
      botao.addEventListener("click", () => {
        if (ul.hidden) abrirOpcoes();
        else { fechar(); inp.focus(); }
      });
      inp.after(botao);
    }
    mostrar(false);
    const escolher = li => {
      inp.value = li.dataset.valor;
      fechar();
      inp.dispatchEvent(new Event("visat:sugestao-selecionada"));
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    };
    let atividades = [], usandoAtividades = false;
    const desenhar = () => {
      const ops = usandoAtividades ? atividades : [...dl.options].map(o => o.value).filter(Boolean);
      ul.replaceChildren(...ops.map((v, i) => { const li = document.createElement("li"); li.setAttribute("role", "option"); li.id = `${inp.name}-op-${i}`;
        li.dataset.valor = v; li.textContent = mostrarTexto(v); li.addEventListener("mousedown", e => { e.preventDefault(); escolher(li); }); return li; }));
      ativo = -1;
      inp.removeAttribute("aria-activedescendant");
      mostrar(Boolean(ops.length && porDigitacao && document.activeElement === inp));
      if (!ul.hidden) {
        ul.scrollTop = 0;
        // Respeita nomes com mais de uma linha na largura disponível.
        ul.style.maxHeight = ops.length > 4 ? (ul.children[4].offsetTop + 2) + "px" : "none";
      }
    };
    if (inp.name === "cnae") {
      const abrirAtividades = () => {
        if (!atividades.length) return;
        usandoAtividades = porDigitacao = true;
        desenhar();
        if (!ul.hidden) ul.scrollIntoView({block:"nearest", inline:"nearest"});
      };
      inp.addEventListener("visat:atividades", e => {
        atividades = e.detail;
        if (inp.value && !usandoAtividades) return;
        usandoAtividades = false;
        fechar();
        if (!inp.value && document.activeElement === inp && inp.getAttribute("aria-controls") === ul.id) abrirAtividades();
      });
      inp.addEventListener("focus", () => { if (!inp.value) abrirAtividades(); });
      inp.addEventListener("click", abrirAtividades);
      inp.addEventListener("keydown", e => {
        if (ul.hidden && e.key === "ArrowDown" && !e.isComposing) abrirAtividades();
      });
    }
    // Uma colagem pode atualizar a lista em cache antes da fase de propagação do input.
    if (inp.dataset.base === "cnae") inp.addEventListener("input", e => {
      usandoAtividades = false;
      porDigitacao = e.isTrusted || inp.dataset.abrindo === "1";
    }, true);
    new MutationObserver(desenhar).observe(dl, { childList: true });
    inp.addEventListener("input", e => { delete inp.dataset.listaCompleta; porDigitacao = e.isTrusted || inp.dataset.abrindo === "1"; delete inp.dataset.abrindo; if (!porDigitacao) fechar(); });
    // Clique no campo já preenchido: abre a lista de opções parecidas para trocar a escolha
    inp.addEventListener("click", () => {
      if (!ul.hidden) return;
      if (ehCnaePrincipal) { abrirOpcoes(); return; }
      if (!inp.value) return;
      const base = inp.value.replace(/\s*\([^)]*\)\s*$/, "").split(/[\s,–-]+/).filter(w => w.length > 2).slice(0, 2).join(" ");
      if (!base) return;
      inp.dataset.busca = base; inp.dataset.abrindo = "1";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
    });
    inp.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== inp) fechar(); }, 100));
    inp.addEventListener("keydown", e => {
      if (ul.hidden) {
        if (e.key === "Escape" && inp.dataset.listaCompleta) { e.preventDefault(); fechar(); return; }
        if (ehCnaePrincipal && e.key === "ArrowDown" && (!inp.value || inp.dataset.codigo)) {
          e.preventDefault(); abrirOpcoes(); return;
        }
        if (e.key === "ArrowDown" && inp.value.trim() && (dl.options.length || ehMunicipio)) {
          e.preventDefault();
          if (dl.options.length) {
            porDigitacao = true;
            desenhar();
          } else {
            inp.dataset.abrindo = "1";
            inp.dispatchEvent(new Event("input"));
            return;
          }
        } else if (botao && e.key === "ArrowDown") { e.preventDefault(); abrirOpcoes(); }
        if (ul.hidden) return;
      }
      const n = ul.children.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault();
        if (ativo >= 0) { ul.children[ativo].classList.remove("ativo"); ul.children[ativo].setAttribute("aria-selected","false"); }
        ativo = ativo < 0 ? (e.key === "ArrowDown" ? 0 : n - 1) : (ativo + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
        ul.children[ativo].setAttribute("aria-selected","true"); ul.children[ativo].classList.add("ativo"); ul.children[ativo].scrollIntoView({ block: "nearest" }); inp.setAttribute("aria-activedescendant", ul.children[ativo].id); }
      else if ((e.key === "Enter" || e.key === " ") && ativo >= 0) { e.preventDefault(); escolher(ul.children[ativo]); }
      else if (e.key === "Escape") { e.preventDefault(); fechar(); }
    });
  });
})();

// ---------- Textos de ajuda dos campos (iguais às fichas aprovadas) ----------
(function () {
  const form = document.getElementById("ficha"); if (!form) return;
  const P = { ocupacao: "Digite a ocupação ou o cargo", ocupacao_ant: "Digite a ocupação ou o cargo", cep_res: "00000-000", cep_emp: "00000-000",
    tel_res: "(48) 99999-9999", tel_emp: "(48) 99999-9999", cnae: "Código ou palavra", cnae_principal: "Código ou palavra", num_res: "Nº",
    compl_res: "Complemento (apto., bloco…)", doc_empresa: "CNPJ ou CPF", cpf: "000.000.000-00", nome: "Sem abreviações",
    unidade: "Nome da unidade ou CNES", mun_res: "Digite o município", mun_emp: "Digite o município" };
  for (const [n, t] of Object.entries(P)) { const c = form.elements[n]; if (c && c.setAttribute) c.setAttribute("placeholder", t); }
})();
