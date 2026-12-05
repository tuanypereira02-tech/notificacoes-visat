/* A consulta habitual abre em página inteira. O link de uma observação preserva o marcador. */
(() => {
  'use strict';
  const oficial = window.VisatModo === 'oficial';
  const link = document.querySelector(oficial ? '[data-fichas-oficial]' : '[data-fichas-replica]');
  if (!link) return;
  const destino = new URL(link.getAttribute('href'), document.baseURI);
  // Os parâmetros do fluxo atual são preservados. A cópia de teste impõe
  // homologação e remove o envio independentemente da query string.
  if (!oficial) destino.searchParams.set('homologacao', '1');
  if (!oficial && /^#obs-\d+$/.test(location.hash)) {
    destino.hash = location.hash;
  }
  location.replace(destino.href);
})();
