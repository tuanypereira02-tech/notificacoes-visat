/* Dependências locais do PDF, compartilhadas pelas fichas abertas nesta página. */
(() => {
  'use strict';
  const pendentes = new Map();
  function carregar(nome, caminho) {
    if (window[nome]) return Promise.resolve();
    if (pendentes.has(nome)) return pendentes.get(nome);
    const script = document.createElement('script');
    const pronto = new Promise((resolve, reject) => {
      script.onload = () => window[nome] ? resolve() : reject(new Error('Biblioteca PDF indisponível.'));
      script.onerror = () => reject(new Error('Falha ao carregar a biblioteca PDF.'));
    }).catch(erro => {
      script.remove();
      pendentes.delete(nome);
      throw erro;
    });
    pendentes.set(nome, pronto);
    script.src = caminho;
    document.head.append(script);
    return pronto;
  }
  window.visatCarregarBibliotecasPdf = function (comFontes) {
    const bibliotecas = [carregar('PDFLib', 'js/vendor/pdf-lib.min.js?v=1.17.1')];
    if (comFontes) bibliotecas.push(carregar('fontkit', 'js/vendor/fontkit-1.1.1.min.js'));
    return Promise.all(bibliotecas);
  };
})();
