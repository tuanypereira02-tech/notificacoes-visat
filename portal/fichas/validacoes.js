// Regras de validação da Ficha Digital v2 — escritas a partir das definições oficiais
// (algoritmos públicos de CPF/CNPJ/CNS da Receita Federal e do Ministério da Saúde; capítulos da CID-10).
(function () {
  const soDigitos = s => (s || "").replace(/\D/g, "");

  function cpfValido(v) {
    const d = soDigitos(v);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (let t = 9; t < 11; t++) {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += +d[i] * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== +d[t]) return false;
    }
    return true;
  }

  function cnpjValido(v) {
    const d = soDigitos(v);
    if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
    const dv = n => {
      const pesos = n === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
      const r = pesos.reduce((s, p, i) => s + p * +d[i], 0) % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv(12) === +d[12] && dv(13) === +d[13];
  }

  function cnsValido(v) {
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

  const regras = {
    cpf: v => !v || cpfValido(v) || "CPF inválido.",
    cnpj: v => !v || cnpjValido(v) || "CNPJ inválido.",
    cpfcnpj: v => !v || (soDigitos(v).length === 11 ? cpfValido(v) : cnpjValido(v)) || "CPF ou CNPJ inválido.",
    documento: v => { const d = soDigitos(v); return !v || (d.length === 11 ? cpfValido(v) : d.length === 14 ? (cnpjValido(v) || true) : d.length === 12) || "Documento inválido. Confira os dígitos."; },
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

  window.Validacoes = { soDigitos, cpfValido, cnpjValido, cnsValido, cidNoIntervalo, regras, idadeEmAnos };
})();
