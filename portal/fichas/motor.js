// Notifica VISAT – Ficha Digital v2 · Motor das fichas
// Monta a ficha a partir de fichas.js, aplica as regras de preenchimento e validação, gera o PDF e envia.
(function () {
  const CFG = window.NOTIFICA_CONFIG, V = window.Validacoes;
  // Canal de envio (serviço de protocolo): ativo no site oficial (GitHub Pages) e na réplica do Posit Connect; desativado em outros endereços
  const params = new URLSearchParams(location.search);
  const oficial = (location.hostname === "tuanypereira02-tech.github.io" && (params.get("modo") === "oficial" || location.pathname.includes("/site-visat/v2/"))) ||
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
    const arq = { cnesrede: "cnes-florianopolis", cnes: "cnes-atendimento", municipios: "municipios", cbo: "cbo-ocupacoes", cnae: "cnae-sinan", cidat: "cid-at", ciddrt: "cid-dart", empresas: "empresas-visat" }[nome];
    try { BASES[nome] = await (await fetch(`${CFG.dados || "data"}/${arq}.json`)).json(); } catch (_) { BASES[nome] = null; }
    return BASES[nome];
  };
  // Converte cada base em pares [código, descrição]
  const frase = s => { const t = String(s || "").toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
  window.VisatFrase = frase;
  const PARES = {
    cnes: b => b.map(r => [r[0], r[1]]),
    cnesrede: b => b.map(r => [r[0], String(r[1]).split(" · ")[0]]),
    municipios: b => b.map(r => [r[0], `${r[1]} – ${r[2]}`]),
    cbo: b => b.ocupacoes,
    cnae: b => b.classes.map(r => [r[0], frase(r[2])])
  };

  // ---------------- Montagem ----------------
  document.title = `Notifica VISAT – ${FICHA.titulo}`;
  { const p = new URLSearchParams(location.search); p.delete("agravo"); const v = document.getElementById("voltar");
    if (v) v.href = v.getAttribute("href") + (p.toString() ? "?" + p : ""); }
  $("#titulo-agravo").textContent = FICHA.titulo.toUpperCase();
  $("#cid-agravo").textContent = `Notificação individual · CID-10 ${FICHA.cid}`;

  function rotulo(c) { return el("span", { class: "rot" }, c.rotulo); }

  function montarCampo(c) {
    if (c.tipo === "nada" || (c.fichas && !c.fichas.includes(chave))) return null;
    const attrs = { name: c.nome, required: c.obrig, maxlength: c.max, inputmode: c.num ? "numeric" : undefined, "data-regra": c.regra, "data-cep": c.cep, "data-caixa-alta": c.caixaAlta, "data-tel": c.tel, "data-causas": c.causas, placeholder: c.placeholder, readonly: c.somenteLeitura, "data-somente-tela": c.somenteTela, autocomplete: "visat-off" };
    let controle;
    switch (c.tipo) {
      case "data": controle = el("input", { ...attrs, type: "date" }); if (c.hoje) controle.value = hojeLocal(); break;
      case "hora": controle = el("input", { ...attrs, type: "time" }); break;
      case "num": controle = el("input", { ...attrs, type: "number", min: 0 }); break;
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
        const botoes = ops.map(o => el("label", { class: "chip" }, el("input", { type: "checkbox", name: c.nome, value: o }), el("span", {}, o)));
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
        if (c.causas && window.VISAT_CAUSAS) c.op = [...new Set(window.VISAT_CAUSAS.map(l => l[0])), "Outro"];
        if (!c.botoes) { // escolha única em lista suspensa, como nas fichas aprovadas
          controle = el("select", attrs, el("option", { value: "" }, "Selecione"), c.op.map(o => el("option", {}, o)));
          if (c.valor) controle.value = c.valor; break;
        }
        return el("fieldset", { class: `c${c.larg || 12} chips`, "data-nome": c.nome, "data-se": c.se && c.se.join("=") }, el("legend", {}, c.rotulo),
          el("div", { class: "grade-chips" }, c.op.map(o => el("label", { class: "chip" }, el("input", { type: "radio", name: c.nome, value: o, checked: c.valor === o }), el("span", {}, o)))));
      default: controle = el("input", attrs);
        if (c.valor) controle.value = c.valor;
    }
    const lab = el("label", { class: `c${c.larg || 12}${c.oculto ? " oculto" : ""}`, "data-se-marcado": c.seMarcado && c.seMarcado.join("="), "data-se": c.se && c.se.join("="), "data-se-inicio": c.seInicio && c.seInicio.join("="), "data-se-em": c.seEm && `${c.seEm[0]}=${c.seEm[1].join("|")}` }, rotulo(c), controle);
    if (c.tipo === "lista" || c.tipo === "cid") lab.append(el("datalist", { id: "dl-" + c.nome }));
    return lab;
  }

  FICHA.blocos.forEach(b => {
    const grade = el("div", { class: "grade" }, b.campos.map(montarCampo).filter(Boolean));
    form.insertBefore(el("section", { class: "bloco", "data-se": b.se && b.se.join("=") }, el("h2", {}, b.titulo), grade), $("#avisos"));
  });

  // Blocos da ficha: atalhos para cada bloco visível (como nas fichas anteriores)
  const indice = el("nav", { class: "indice-blocos", "aria-label": "Blocos da ficha" }, el("strong", {}, "Blocos da ficha"));
  const alternarIndice = el("button", { type: "button", class: "indice-alternar", "aria-expanded": "false" }, "Blocos da ficha");
  alternarIndice.addEventListener("click", () => alternarIndice.setAttribute("aria-expanded", String(alternarIndice.getAttribute("aria-expanded") !== "true")));
  indice.append(alternarIndice);
  const listaIndice = el("div", { class: "indice-lista" }); indice.append(listaIndice);
  function montarIndice() {
    listaIndice.replaceChildren(...[...form.querySelectorAll("section.bloco")].filter(s => !s.hidden).map(s => {
      const h = s.querySelector("h2"), b = el("button", { type: "button" }, h.textContent);
      b.addEventListener("click", () => { listaIndice.querySelector("[aria-current]")?.removeAttribute("aria-current"); b.setAttribute("aria-current", "location");
        alternarIndice.setAttribute("aria-expanded", "false"); h.tabIndex = -1; h.focus({ preventScroll: true }); s.scrollIntoView({ block: "start", behavior: "smooth" }); });
      return b; }));
  }
  form.before(indice);
  form.addEventListener("change", () => setTimeout(montarIndice, 0));
  setTimeout(montarIndice, 0);


  // ---------------- Condicionais ----------------
  function valor(nome) { const c = form.elements[nome]; return c ? (c.value || "") : ""; }
  form.addEventListener("change", e => { const o = e.target.dataset.outro; if (o) { const t = form.elements[o + "__outro"]; t.hidden = !e.target.checked; if (!e.target.checked) t.value = ""; } });
  function condicionais() {
    form.querySelectorAll("[data-se],[data-se-inicio],[data-se-em],[data-se-marcado]").forEach(b => {
      let mostra = true;
      if (b.dataset.seMarcado) { const [n, v] = b.dataset.seMarcado.split("="); mostra = !!form.querySelector(`input[name="${n}"][value="${v}"]:checked`); }
      if (b.dataset.se) { const [n, v] = b.dataset.se.split("="); mostra = valor(n) === v; }
      if (b.dataset.seInicio) { const [n, v] = b.dataset.seInicio.split("="); mostra = valor(n).startsWith(v); }
      if (b.dataset.seEm) { const [n, v] = b.dataset.seEm.split("="); mostra = v.split("|").includes(valor(n)); }
      if (b.hidden !== !mostra && !mostra) // campo que some perde o valor: resposta oculta não vai para a ficha
        b.querySelectorAll("input,select,textarea").forEach(x => { if (x.type === "radio" || x.type === "checkbox") x.checked = false; else x.value = ""; });
      b.hidden = !mostra;
    });
  }
  // Linhas completas: sem espaço vazio à direita, o último campo de cada linha ocupa a sobra (12 colunas)
  function balancear() {
    if (!matchMedia("(min-width:900px)").matches) { form.querySelectorAll(".grade > *").forEach(x => x.style.gridColumn = ""); return; }
    form.querySelectorAll(".grade").forEach(g => {
      let soma = 0, ultimo = null;
      const fechar = () => { if (ultimo && soma < 12) ultimo.style.gridColumn = `span ${Number(ultimo.dataset.larg) + 12 - soma}`; };
      [...g.children].filter(x => !x.hidden && !x.classList.contains("oculto") && getComputedStyle(x).display !== "none").forEach(x => {
        const n = Number((x.className.match(/\bc(\d+)\b/) || [0, 12])[1]); x.dataset.larg = n; x.style.gridColumn = "";
        if (soma + n > 12) { fechar(); soma = 0; }
        soma += n; ultimo = x;
        if (soma === 12) { soma = 0; ultimo = null; }
      });
      fechar();
    });
  }
  form.addEventListener("change", () => { condicionais(); balancear(); }); condicionais(); balancear();
  addEventListener("resize", balancear);

  // ---------------- Idade ----------------
  function idade() {
    const ref = valor("dt_evento") || valor("dt_notificacao");
    const i = V.idadeEmAnos(valor("dt_nascimento"), ref);
    if (form.elements.idade) form.elements.idade.value = i === null ? "—" : i + (i === 1 ? " Ano" : " Anos");
  }
  form.addEventListener("change", e => { if (["dt_nascimento", "dt_evento", "dt_notificacao"].includes(e.target.name)) idade(); });

  // ---------------- Limite de marcações ----------------
  form.querySelectorAll("fieldset[data-max]").forEach(f => f.addEventListener("change", e => {
    if (f.querySelectorAll("input:checked").length > +f.dataset.max) e.target.checked = false;
  }));

  // ---------------- Listas (CNES, municípios, CBO, CNAE) ----------------
  const normal = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  form.querySelectorAll("input[data-base]").forEach(inp => {
    const dl = document.getElementById(inp.getAttribute("list"));
    let pares = null;
    inp.addEventListener("input", async () => {
      if (!pares) {
        const b = await carregar(inp.dataset.base); pares = b ? PARES[inp.dataset.base](b) : [];
        if (inp.dataset.base === "cnes") { // rede de Florianópolis primeiro, depois os demais estabelecimentos (CNES)
          const r = await carregar("cnesrede"); const rede = r ? PARES.cnesrede(r) : [];
          const ja = new Set(rede.map(x => x[0])); pares = rede.concat(pares.filter(x => !ja.has(x[0])));
        }
      }
      let t = normal(inp.dataset.busca || inp.value); delete inp.dataset.busca; if (t.length < 2) { dl.replaceChildren(); return; }
      if (inp.dataset.base === "cnes") t = t.replace(/^(centro de saude|posto de saude|unidade basica de saude|ubs)\b/, "cs");
      // Busca pelo início das palavras (ex.: "ner" → NEREU RAMOS), com os resultados que começam pelo termo primeiro
      const termos = t.split(/\s+/).filter(Boolean);
      const casa = d => { const p = normal(d).split(/[^a-z0-9]+/); return termos.every(x => p.some(w => w.startsWith(x))); };
      const achados = pares.filter(([c, d]) => c.startsWith(t) || casa(d))
        .slice(0, 30);
      dl.replaceChildren(...achados.map(([c, d]) => el("option", { value: `${d} (${c})` })));
    });
    inp.addEventListener("change", () => {
      const m = inp.value.match(/\((\d+)\)\s*$/);
      inp.dataset.codigo = m ? m[1] : "";
      if (m && inp.dataset.alvo && form.elements[inp.dataset.alvo]) form.elements[inp.dataset.alvo].value = m[1];
      if (m && inp.dataset.uf && form.elements[inp.dataset.uf]) { const uf = inp.value.match(/–\s*([A-Z]{2})\s*\(/); if (uf) form.elements[inp.dataset.uf].value = uf[1]; }
    });
  });

  // ---------------- CID-10 (tabela DATASUS e base LDRT/CELK da VISAT) ----------------
  const faixa = (cod, ini, fim) => { const c = cod.replace(".", ""); return c.slice(0, ini.length) >= ini && c.slice(0, fim.length) <= fim; };
  async function listaCid(tipo) {
    if (tipo === "causa" || tipo === "lesao") { const b = await carregar("cidat"); return b ? b[tipo].map(([c, d]) => ({ c, d })) : []; }
    const b = await carregar("ciddrt"); if (!b) return [];
    if (tipo === "livre") return b.cid;
    return b.cid.filter(r => (r.f || []).includes(tipo));
  }
  async function checarCid(inp) {
    const tipo = inp.dataset.cid, info = document.getElementById("info-" + inp.name);
    const cod = (inp.value.match(/^[A-Za-z]\d{2}(\.\d)?/) || [""])[0].toUpperCase();
    info.textContent = ""; inp.dataset.cidOk = "";
    if (!cod) return;
    const lista = await listaCid(tipo);
    const r = lista.find(x => x.c === cod);
    const completar = d => { if (d && !inp.value.toUpperCase().startsWith(cod + " ")) inp.value = `${cod} ${d}`; };
    if (tipo === "causa" || tipo === "lesao") {
      inp.dataset.cidOk = r ? "1" : "";
      if (r) completar(r.d);
      info.textContent = r ? "" : "Código não encontrado na CID-10 para este campo.";
      return;
    }
    if (tipo === "livre") { inp.dataset.cidOk = "1"; if (r) completar(r.d); info.textContent = ""; return; }
    const b = BASES.ciddrt, faixas = b.fichas[tipo].faixas;
    const noEscopo = faixas.some(([i, f]) => faixa(cod, i, f));
    if (!noEscopo) { info.textContent = `CID fora do escopo desta ficha (${faixas.map(f => f[0] === f[1] ? f[0] : f.join("–")).join(", ")}).`; return; }
    inp.dataset.cidOk = "1"; if (r) completar(r.d);
    if (r && r.l) {
      const ag = (r.a || []).map(i => b.agentes[i]).slice(0, 3).join("; ");
      info.textContent = `Consta da LDRT (cap. ${r.cap}, p. ${r.p})${ag ? " · Agentes: " + ag : ""}`;
    } else info.textContent = `${r ? r.d + " · " : ""}Atenção: CID do escopo, mas fora da LDRT.`;
  }
  const checarEMarcar = async inp => { await checarCid(inp); marcar(inp, erroDoCampo(inp)); };
  form.querySelectorAll("input[data-cid]").forEach(inp => {
    const dl = document.getElementById(inp.getAttribute("list"));
    inp.addEventListener("input", async () => {
      const t = normal(inp.value); if (t.length < 2) return;
      const lista = await listaCid(inp.dataset.cid);
      dl.replaceChildren(...lista.filter(x => normal(x.c).startsWith(t) || normal(x.d).includes(t)).slice(0, 30).map(x => el("option", { value: `${x.c} ${x.d}` })));
    });
    inp.addEventListener("change", () => checarEMarcar(inp));
  });

  // ---------------- CNPJ (base VISAT) e CEP (ViaCEP) ----------------
  form.addEventListener("focusout", async e => {
    const inp = e.target;
    if (inp.dataset.cep && V.soDigitos(inp.value).length === 8) {
      try {
        const r = await (await fetch(`https://viacep.com.br/ws/${V.soDigitos(inp.value)}/json/`)).json();
        if (!r.erro) { const s = inp.dataset.cep, set = (n, v) => { const c = form.elements[`${n}_${s}`]; if (c && !c.value && v) c.value = v; };
          set("uf", r.uf); set("mun", r.localidade); set("ibge", (r.ibge || "").slice(0, 6)); set("bairro", r.bairro); set("logr", r.logradouro); }
      } catch (_) {}
    }
  });

  // ---------------- Máscaras e validação ----------------
  function mascarar(c) {
    const d = V.soDigitos(c.value), r = c.dataset.regra || (c.dataset.cep ? "cep" : "");
    if (r === "cpf" || (r === "cpfcnpj" && d.length === 11)) c.value = d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
    else if ((r === "cpfcnpj" || r === "cnpj") && d.length === 14) c.value = d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
    else if (r === "cep" && d.length === 8) c.value = d.replace(/(\d{5})(\d{3})$/, "$1-$2");
  }
  function erroDoCampo(c) {
    if (c.closest("[hidden]") || c.type === "radio" || c.type === "checkbox") return "";
    if (c.required && !c.value.trim()) return "Campo obrigatório.";
    const regra = V.regras[c.dataset.regra]; if (regra && c.value) { const r = regra(c.value.trim()); if (r !== true) return r; }
    if (c.dataset.cid && c.value && !c.dataset.cidOk) return "CID inválido ou fora do escopo desta ficha.";
    return "";
  }
  function marcar(c, msg) {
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
  function datas() {
    const hoje = hojeLocal(), e = [];
    form.querySelectorAll('input[type=date]').forEach(d => { if (d.value && !d.closest("[hidden]") && (d.value < "1900-01-01" || d.value > hoje))
      e.push(`${d.closest("label")?.querySelector(".rot")?.textContent}: data fora do intervalo (01/01/1900 a hoje).`); });
    const ev = valor("dt_evento"), nasc = valor("dt_nascimento");
    if (ev > hoje) e.push("A data do evento não pode ser futura.");
    if (nasc && ev && nasc >= ev) e.push("A data de nascimento deve ser anterior à data do evento.");
    if (valor("dt_atendimento") && ev && valor("dt_atendimento") < ev) e.push("O atendimento não pode ser anterior ao acidente.");
    if (valor("dt_obito") && ev && valor("dt_obito") < ev) e.push("O óbito não pode ser anterior ao evento.");
    return e;
  }
  function validar() {
    const e = [];
    form.querySelectorAll("input,select,textarea").forEach(c => {
      const m = erroDoCampo(c); marcar(c, m);
      if (m) e.push(`${c.closest("label")?.querySelector(".rot")?.textContent || c.name}: ${m}`);
    });
    return e.concat(datas(), window.VisatCoerencia ? window.VisatCoerencia.erros() : []);
  }

  // ---------------- Coleta, PDF e protocolo ----------------
  function coletar() {
    const out = [];
    form.querySelectorAll("section.bloco").forEach(sec => {
      const itens = [];
      sec.querySelectorAll(".grade > label, .grade > fieldset").forEach(b => {
        if (b.hidden) return;
        if (b.querySelector(".linha-res")) {
          const r = [...b.querySelectorAll("select")].filter(x => x.value).map(x => `${x.dataset.item}: ${x.value}`);
          if (r.length) itens.push([b.querySelector("legend").textContent, r.join("; ")]); return;
        }
        if (b.tagName === "FIELDSET") {
          let v = [...b.querySelectorAll("input:checked")].map(c => c.value).join(", ");
          const ot = b.querySelector("input.outro")?.value; if (ot) v += ` (${ot})`;
          if (v) itens.push([b.querySelector("legend").textContent, v]); return;
        }
        if (b.querySelector("[data-somente-tela]")) return;
        const rot = b.querySelector(".rot")?.textContent;
        const cs = b.querySelectorAll("input:not([type=radio]):not([type=checkbox]),select,textarea,output");
        let v = [...cs].map(c => c.type === "date" && c.value ? c.value.split("-").reverse().join("/") : c.value).filter(x => x && x !== "—").join(" ");
        const un = b.querySelector("[data-unidade]");
        if (un && un.value) { const n = Number(b.querySelector(".tempo input").value); v = n ? `${n} ${plural(un.value, n)}` : ""; }
        if (v) itens.push([rot, v]);
      });
      if (itens.length) out.push([sec.querySelector("h2").textContent, itens]);
    });
    return out;
  }
  const z = n => String(n).padStart(2, "0");
  const plural = (u, n) => n === 1 ? u.toLowerCase() : ({ Hora: "horas", Dia: "dias", "Mês": "meses", Ano: "anos" })[u];

  function pdf(previa) {
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: "mm", format: "a4" });
    const L = 15, W = 180; let y;
    const quebra = h => { if (y + h > 282) { doc.addPage(); y = 16; } };
    doc.setFillColor(10, 31, 92); doc.rect(0, 0, 210, 26, "F");
    doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(12.5);
    doc.text(`FICHA DE NOTIFICAÇÃO — ${FICHA.titulo.toUpperCase()}`.slice(0, 90), L, 12);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    doc.text(`CID-10 ${FICHA.cid} · Modelo ${CFG.versaoModelo}`, L, 19);
    if (!previa) {
      // Espaço reservado para o número do protocolo, preenchido pelo serviço da VISAT no envio
      doc.setFont("helvetica", "bold"); doc.text("Protocolo:", 138, 19);
      const fonte = doc.internal.getFont().id, k = 72 / 25.4;
      doc.internal.write(`BT /${fonte} 9 Tf 1 1 1 rg ${(156 * k).toFixed(2)} ${((297 - 19) * k).toFixed(2)} Td\n%VISAT-PROTOCOLO-V1\n(                    ) Tj\nET`);
      doc.setFont("helvetica", "normal");
    }
    y = 34;
    if (previa) { doc.setTextColor(179, 38, 30); doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text("PRÉVIA — NÃO ENCAMINHAR", L, y); y += 8; }
    coletar().forEach(([t, itens]) => {
      quebra(12); doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(0, 121, 184);
      doc.text(t.toUpperCase(), L, y); y += 2; doc.setDrawColor(216, 227, 237); doc.line(L, y, L + W, y); y += 5;
      doc.setTextColor(29, 39, 51); doc.setFontSize(9.5);
      itens.forEach(([r, v]) => {
        const lr = doc.splitTextToSize(r, 58), lv = doc.splitTextToSize(String(v), W - 62), h = Math.max(lr.length, lv.length) * 4.4 + 1.5;
        quebra(h); doc.setFont("helvetica", "bold"); doc.text(lr, L, y); doc.setFont("helvetica", "normal"); doc.text(lv, L + 62, y); y += h;
      });
      y += 3;
    });
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(74, 93, 112);
      doc.text(`VISAT · SMS Florianópolis · ${new Date().toLocaleString("pt-BR")} · página ${i}/${n}`, 105, 290, { align: "center" }); }
    return doc;
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const erros = validar();
    avisos.innerHTML = erros.length ? `<strong>Revise antes de finalizar:</strong><ul>${erros.map(x => `<li>${x}</li>`).join("")}</ul>` : "";
    if (erros.length) { avisos.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const conf = window.VisatCoerencia ? window.VisatCoerencia.avisos() : [];
    if (conf.length && !form.dataset.conferido) { form.dataset.conferido = "1";
      avisos.innerHTML = `<strong>Confira antes de finalizar (clique em Finalizar novamente para manter):</strong><ul>${conf.map(x => `<li>${x}</li>`).join("")}</ul>`;
      avisos.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    pdfFinal = pdf(false);
    form.hidden = true; $("#concluida").hidden = false;
    $("#protocolo-texto").textContent = "Ficha pronta. Confira o destino e envie para receber o protocolo.";
    $("#destino").textContent = CFG.emailDestino;
    $("#concluida").scrollIntoView({ behavior: "smooth" });
  });

  // Visualização somente na tela (sem arquivo para baixar), com o mesmo conteúdo do PDF enviado à VISAT
  $("#btn-ver").addEventListener("click", () => {
    const alvo = $("#conteudo-ver");
    alvo.replaceChildren(el("div", { class: "folha-topo" }, el("strong", {}, `FICHA DE NOTIFICAÇÃO — ${FICHA.titulo.toUpperCase()}`), el("span", {}, `CID-10 ${FICHA.cid} · Modelo ${CFG.versaoModelo} · Protocolo: atribuído no envio`)),
      ...coletar().map(([t, itens]) => el("section", {}, el("h3", {}, t.toUpperCase()), el("dl", {}, itens.flatMap(([r, v]) => [el("dt", {}, r), el("dd", {}, v)])))));
    $("#visualizacao").hidden = false; $("#fechar-ver").focus();
  });
  $("#fechar-ver").addEventListener("click", () => { $("#visualizacao").hidden = true; $("#btn-ver").focus(); });
  $("#visualizacao").addEventListener("contextmenu", e => e.preventDefault());

  // Envio pelo serviço de protocolo da VISAT (Apps Script + planilha de controle)
  const TIPOS = { at: "Acidente de trabalho", biologico: "Acidente de trabalho com exposição a material biológico", obito: "Óbito por acidente de trabalho",
    cancer: "Câncer relacionado ao trabalho", dermatose: "Dermatoses ocupacionais", voz: "Distúrbio de voz relacionado ao trabalho", lerdort: "LER/DORT",
    pair: "PAIR — Perda auditiva induzida por ruído", pneumo: "Pneumoconioses", mental: "Transtornos mentais relacionados ao trabalho" };
  $("#btn-enviar").addEventListener("click", async ev => {
    const b = ev.currentTarget, st = $("#protocolo-texto");
    if (!CFG.urlEnvio) { st.textContent = "Envio indisponível neste endereço. Use o portal da VISAT."; return; }
    b.disabled = true; b.textContent = "Enviando…"; st.textContent = "Enviando a notificação. Aguarde.";
    const pais = valor("pais").trim(), exterior = !!pais && normal(pais) !== "brasil";
    const email = ($("#email-envio").value || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { st.textContent = "Informe um e-mail válido para receber o comprovante."; b.disabled = false; b.textContent = "Enviar por e-mail à VISAT"; $("#email-envio").focus(); return; }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
    try {
      const r = await fetch(CFG.urlEnvio, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, cache: "no-store",
        credentials: "omit", referrerPolicy: "no-referrer", signal: ctl.signal,
        body: JSON.stringify({ acao: "enviarProtocolo", tipo: TIPOS[chave], unidade: valor("unidade").replace(/\s*\(\d{7}\)\s*$/, "").slice(0, 180),
          cnes: V.soDigitos(valor("cnes")), dataNotificacao: valor("dt_notificacao"),
          ibgeResidencia: exterior ? "000000" : V.soDigitos(valor("ibge_res")).slice(0, 6), residenciaExterior: exterior,
          email, confirmacaoEmail: email, formatoPdf: "visat-protocolo-v1", pdf: pdfFinal.output("datauristring").split(",")[1] }) });
      const d = await r.json();
      if (!r.ok || d.ok !== true || typeof d.protocolo !== "string") throw Error(d.erro || "");
      b.textContent = "Enviado ✓";
      st.textContent = `Notificação enviada. Protocolo ${d.protocolo}. O comprovante foi enviado para ${d.emailMascarado || email}.`;
    } catch (e) {
      b.disabled = false; b.textContent = "Tentar novamente";
      st.textContent = (e && e.message) || "O envio à VISAT não foi confirmado. Não feche esta tela; tente novamente.";
    } finally { clearTimeout(t); }
  });

  // Unidade escolhida na lista preenche o CNES
  form.elements.unidade.addEventListener("change", () => { const m = form.elements.unidade.value.match(/\((\d{7})\)\s*$/); if (m) form.elements.cnes.value = m[1]; });
})();
