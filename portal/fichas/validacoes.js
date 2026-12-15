// Regras de validação da Ficha Digital v2 — escritas a partir das definições oficiais
// (algoritmos públicos de CPF/CNPJ/CNS da Receita Federal e do Ministério da Saúde; capítulos da CID-10).
(function () {
  const soDigitos = s => (s || "").replace(/\D/g, "");

  function cpfValido(v) {
    if (/[^\d.\s-]/.test(v)) return false;
    const d = soDigitos(v);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (let t = 9; t < 11; t++) {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += +d[i] * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== +d[t]) return false;
    }
    return true;
  }

  const normalizarDocumento = v => v.toUpperCase().replace(/[.\s/\-]/g, "");

  function cnpjValido(v) {
    const d = normalizarDocumento(v);
    if (!/^[A-Z0-9]{12}\d{2}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
    const dv = n => {
      const pesos = n === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
      const r = pesos.reduce((s, p, i) => s + p * (d.charCodeAt(i) - 48), 0) % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv(12) === +d[12] && dv(13) === +d[13];
  }

  function caepfValido(n) {
    if (!/^\d{14}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
    function dv(base) {
      const soma = [...base].reverse().reduce((total, v, i) => total + Number(v) * (2 + i % 8), 0);
      return (11 - soma % 11) % 11 % 10;
    }
    const base = n.slice(0,12);
    const primeiro = dv(base);
    return Number(n.slice(-2)) === (10 * primeiro + dv(base + primeiro) + 12) % 100;
  }

  function documentoEmpregador(v) {
    if (!v) return true;
    const d = normalizarDocumento(v);
    if (!/^[A-Z0-9]+$/.test(d)) return "Informe um documento válido.";
    if (/^\d{11}$/.test(d)) return cpfValido(d) || "CPF inválido.";
    if (d.length < 14) return "Documento incompleto. Confira a quantidade de dígitos.";
    if (d.length === 14 && (cnpjValido(d) || caepfValido(d))) return true;
    return "Documento inválido. Confira os dígitos.";
  }

  function cnsValido(v) {
    if (/[^\d\s]/.test(v)) return false;
    const d = soDigitos(v);
    if (d.length !== 15 || !/^[1-9]/.test(d)) return false;
    const soma = [...d].reduce((s, c, i) => s + +c * (15 - i), 0);
    return soma % 11 === 0;
  }

  // CID-10: letra + 2 dígitos, ponto e subcategoria opcionais.
  function cidNoIntervalo(v, ini, fim) {
    const m = (v || "").toUpperCase().replace(/\s/g, "").match(/^([A-Z])(\d{2})(?:\.?(\d))?$/);
    if (!m) return false;
    const cod = m[1] + m[2];
    return cod >= ini && cod <= fim;
  }

  // O DDD 55 é nacional. Só retire o prefixo internacional explícito ou excedente.
  function telefoneNacional(v) {
    const d = v.replace(/[\s().-]/g, "");
    const nacional = /^\s*\(/.test(v) ? d : d.replace(/^(?:\+55|55(?=\d{10,11}$))/, "");
    return nacional.replace(/^0+/, "");
  }

  const regras = {
    nome: v => !v || (/\p{L}/u.test(v) && !/[\p{N}@]/u.test(v)) || "Confira o nome informado.",
    cep: v => !v || (/^\d{5}-?\d{3}$/.test(v) && soDigitos(v) !== "00000000") || "Informe um CEP válido com 8 dígitos.",
    telefone: v => !v || /^[1-9]\d{9,10}$/.test(telefoneNacional(v)) || "Informe o DDD e o telefone com 10 ou 11 dígitos.",
    cpf: v => !v || cpfValido(v) || "CPF inválido.",
    cnpj: v => !v || cnpjValido(v) || "CNPJ inválido.",
    cpfcnpj: v => !v || (soDigitos(v).length === 11 ? cpfValido(v) : cnpjValido(v)) || "CPF ou CNPJ inválido.",
    documento: documentoEmpregador,
    cns: v => !v || cnsValido(v) || "Cartão SUS inválido.",
    cnes: v => !v || /^\d{7}$/.test(soDigitos(v)) || "CNES deve ter 7 dígitos.",
    "cid-causa": v => !v || cidNoIntervalo(v, "V01", "Y98") || "A causa deve estar entre V01 e Y98 (Capítulo XX).",
    "cid-lesao": v => !v || cidNoIntervalo(v, "S00", "T98") || "A lesão deve estar entre S00 e T98 (Capítulo XIX)."
  };

  function idadeEmAnos(nasc, ref) {
    if (!nasc) return null;
    const n = new Date(nasc + "T00:00"), r = ref ? new Date(ref + "T00:00") : new Date();
    let a = r.getFullYear() - n.getFullYear();
    if (r.getMonth() < n.getMonth() || (r.getMonth() === n.getMonth() && r.getDate() < n.getDate())) a--;
    return a;
  }

  window.Validacoes = { soDigitos, cpfValido, cnpjValido, caepfValido, cnsValido, cidNoIntervalo, regras, idadeEmAnos, telefoneNacional };
})();
