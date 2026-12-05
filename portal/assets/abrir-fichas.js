/* A consulta habitual abre em página inteira. O link de uma observação preserva o marcador. */
(() => {
  'use strict';
  const oficial = window.VisatModo === 'oficial';
  const link = document.querySelector(oficial ? '[data-fichas-oficial]' : '[data-fichas-replica]');
  if (!link) return;
  const destino = new URL(link.getAttribute('href'), document.baseURI);
  // O agravo pode vir no link de entrada da página “Como notificar”.
  const ficha = new URLSearchParams(location.search).get('ficha');
  if (ficha) destino.searchParams.set('ficha', ficha);
  if (!oficial) destino.searchParams.set('homologacao', '1');
  if (!oficial && /^#obs-\d+$/.test(location.hash)) {
    destino.hash = location.hash;
  }
  location.replace(destino.href);
})();
